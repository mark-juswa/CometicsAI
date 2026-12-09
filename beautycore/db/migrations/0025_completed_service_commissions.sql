-- Commission is earned on completed, assigned, priced services regardless of receipts.
-- Preserve the old derived snapshots before applying the clarified business rule.
CREATE TABLE IF NOT EXISTS appointment_commission_rule_history (
 appointment_id uuid PRIMARY KEY REFERENCES appointments(id) ON DELETE RESTRICT,
 previous_snapshot jsonb NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION beautycore_refresh_appointment_commission(p_appointment uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE a appointments%ROWTYPE;eligible integer;commission numeric(14,2);original_amount integer;discount integer;
BEGIN
 SELECT * INTO a FROM appointments WHERE id=p_appointment FOR UPDATE;
 IF NOT FOUND THEN RETURN;END IF;
 IF a.status<>'completed' OR a.stylist_id IS NULL OR a.total_price IS NULL OR a.completed_at IS NULL THEN
  UPDATE appointment_commissions SET is_eligible=false,updated_at=clock_timestamp() WHERE appointment_id=p_appointment AND is_eligible;
  RETURN;
 END IF;
 SELECT p.original_amount,p.discount_amount INTO original_amount,discount FROM appointment_pricing p WHERE p.appointment_id=p_appointment AND p.original_amount-p.discount_amount=a.total_price;
 original_amount:=coalesce(original_amount,a.total_price);discount:=coalesce(discount,0);
 eligible:=a.total_price;commission:=round(eligible*0.30,2);
 INSERT INTO appointment_commissions AS c(appointment_id,stylist_id,original_service_amount,discount_amount,eligible_service_amount,commission_rate,commission_amount,company_share,completed_at,earned_at)
 VALUES(p_appointment,a.stylist_id,original_amount,discount,eligible,0.3000,commission,eligible-commission,a.completed_at,a.completed_at)
 ON CONFLICT(appointment_id) DO UPDATE SET
  is_eligible=true,earned_at=EXCLUDED.earned_at,stylist_id=EXCLUDED.stylist_id,
  original_service_amount=EXCLUDED.original_service_amount,discount_amount=EXCLUDED.discount_amount,
  eligible_service_amount=EXCLUDED.eligible_service_amount,commission_amount=EXCLUDED.commission_amount,
  company_share=EXCLUDED.company_share,completed_at=EXCLUDED.completed_at,updated_at=clock_timestamp()
 WHERE (c.is_eligible,c.earned_at,c.stylist_id,c.original_service_amount,c.discount_amount,c.eligible_service_amount,c.commission_amount,c.company_share,c.completed_at)
 IS DISTINCT FROM (true,EXCLUDED.earned_at,EXCLUDED.stylist_id,EXCLUDED.original_service_amount,EXCLUDED.discount_amount,EXCLUDED.eligible_service_amount,EXCLUDED.commission_amount,EXCLUDED.company_share,EXCLUDED.completed_at);
END $$;
--> statement-breakpoint
INSERT INTO appointment_commission_rule_history(appointment_id,previous_snapshot)
 SELECT c.appointment_id,to_jsonb(c) FROM appointment_commissions c JOIN appointments a ON a.id=c.appointment_id
 WHERE c.earned_at IS DISTINCT FROM a.completed_at
 OR c.is_eligible IS DISTINCT FROM (a.status='completed' AND a.stylist_id IS NOT NULL AND a.total_price IS NOT NULL AND a.completed_at IS NOT NULL)
 ON CONFLICT(appointment_id) DO NOTHING;
--> statement-breakpoint
DO $$ DECLARE r record; BEGIN
 FOR r IN SELECT a.id FROM appointments a WHERE a.status='completed' OR EXISTS(SELECT 1 FROM appointment_commissions c WHERE c.appointment_id=a.id)
 LOOP PERFORM beautycore_refresh_appointment_commission(r.id); END LOOP;
END $$;
