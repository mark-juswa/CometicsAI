-- Discounts are explicit administrator records; legacy prices are never reconstructed.
CREATE TABLE IF NOT EXISTS appointment_pricing(
 appointment_id uuid PRIMARY KEY REFERENCES appointments(id) ON DELETE RESTRICT,
 original_amount integer NOT NULL CHECK(original_amount BETWEEN 0 AND 100000000),
 discount_amount integer NOT NULL CHECK(discount_amount BETWEEN 0 AND original_amount),
 reason varchar(1000) NOT NULL,recorded_by uuid NOT NULL REFERENCES users(id),recorded_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS appointment_pricing_changes(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),appointment_id uuid NOT NULL REFERENCES appointments(id) ON DELETE RESTRICT,
 original_amount integer NOT NULL,discount_amount integer NOT NULL,reason varchar(1000) NOT NULL,
 recorded_by uuid NOT NULL REFERENCES users(id),created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
-- Commission snapshots are derived from completed appointments and actual recorded payments.
CREATE TABLE IF NOT EXISTS appointment_commissions(
 appointment_id uuid PRIMARY KEY REFERENCES appointments(id) ON DELETE RESTRICT,
 stylist_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 original_service_amount integer NOT NULL CHECK(original_service_amount>=0),discount_amount integer NOT NULL DEFAULT 0 CHECK(discount_amount>=0),
 eligible_service_amount integer NOT NULL CHECK(eligible_service_amount>=0),
 is_eligible boolean NOT NULL DEFAULT true,
 commission_rate numeric(5,4) NOT NULL DEFAULT 0.3000 CHECK(commission_rate=0.3000),
 commission_amount numeric(14,2) NOT NULL CHECK(commission_amount>=0),company_share numeric(14,2) NOT NULL CHECK(company_share>=0),
 completed_at timestamptz,earned_at timestamptz NOT NULL,updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(commission_amount+company_share=eligible_service_amount)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS appointment_commissions_stylist_earned_idx ON appointment_commissions(stylist_id,earned_at);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION beautycore_refresh_appointment_commission(p_appointment uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE a appointments%ROWTYPE;paid bigint;eligible integer;commission numeric(14,2);share numeric(14,2);original_amount integer;discount integer;
BEGIN
 SELECT * INTO a FROM appointments WHERE id=p_appointment FOR UPDATE;
 IF NOT FOUND THEN RETURN;END IF;
 SELECT coalesce(sum(amount),0) INTO paid FROM appointment_payments WHERE appointment_id=p_appointment;
 IF a.status<>'completed' OR a.stylist_id IS NULL OR a.total_price IS NULL OR paid<a.total_price THEN UPDATE appointment_commissions SET is_eligible=false,updated_at=clock_timestamp() WHERE appointment_id=p_appointment AND is_eligible;RETURN;END IF;
 SELECT p.original_amount,p.discount_amount INTO original_amount,discount FROM appointment_pricing p WHERE p.appointment_id=p_appointment AND p.original_amount-p.discount_amount=a.total_price;
 original_amount:=coalesce(original_amount,a.total_price);discount:=coalesce(discount,0);
 eligible:=a.total_price;
 commission:=round(eligible*0.30,2);
 share:=eligible-commission;
 INSERT INTO appointment_commissions(appointment_id,stylist_id,original_service_amount,discount_amount,eligible_service_amount,commission_rate,commission_amount,company_share,completed_at,earned_at)
 VALUES(p_appointment,a.stylist_id,original_amount,discount,eligible,0.3000,commission,share,a.completed_at,clock_timestamp())
 ON CONFLICT(appointment_id) DO UPDATE SET is_eligible=true,earned_at=CASE WHEN appointment_commissions.is_eligible THEN appointment_commissions.earned_at ELSE EXCLUDED.earned_at END,stylist_id=EXCLUDED.stylist_id,original_service_amount=EXCLUDED.original_service_amount,discount_amount=EXCLUDED.discount_amount,eligible_service_amount=EXCLUDED.eligible_service_amount,commission_amount=EXCLUDED.commission_amount,company_share=EXCLUDED.company_share,updated_at=clock_timestamp();
END $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION beautycore_commission_after_appointment() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM beautycore_refresh_appointment_commission(NEW.id);
 RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS appointment_commission_refresh ON appointments;
--> statement-breakpoint
CREATE TRIGGER appointment_commission_refresh AFTER INSERT OR UPDATE OF status,total_price,stylist_id,completed_at ON appointments FOR EACH ROW EXECUTE FUNCTION beautycore_commission_after_appointment();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION beautycore_commission_after_payment() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM beautycore_refresh_appointment_commission(NEW.appointment_id);
 RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS payment_commission_refresh ON appointment_payments;
--> statement-breakpoint
CREATE TRIGGER payment_commission_refresh AFTER INSERT ON appointment_payments FOR EACH ROW EXECUTE FUNCTION beautycore_commission_after_payment();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION beautycore_set_appointment_pricing(p_appointment uuid,p_actor uuid,p_original integer,p_discount integer,p_reason text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE a appointments%ROWTYPE;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM users WHERE id=p_actor AND role='admin' AND is_active) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501';END IF;
 IF p_original IS NULL OR p_discount IS NULL OR p_original NOT BETWEEN 0 AND 100000000 OR p_discount NOT BETWEEN 0 AND p_original OR nullif(trim(p_reason),'') IS NULL OR length(p_reason)>1000 THEN RAISE EXCEPTION 'invalid_pricing' USING ERRCODE='22023';END IF;
 SELECT * INTO a FROM appointments WHERE id=p_appointment FOR UPDATE;
 IF NOT FOUND OR a.status IN ('cancelled','no_show') THEN RAISE EXCEPTION 'pricing_not_allowed' USING ERRCODE='23514';END IF;
 INSERT INTO appointment_pricing(appointment_id,original_amount,discount_amount,reason,recorded_by) VALUES(p_appointment,p_original,p_discount,trim(p_reason),p_actor)
 ON CONFLICT(appointment_id) DO UPDATE SET original_amount=EXCLUDED.original_amount,discount_amount=EXCLUDED.discount_amount,reason=EXCLUDED.reason,recorded_by=EXCLUDED.recorded_by,recorded_at=clock_timestamp();
 PERFORM set_config('beautycore.actor_id',p_actor::text,true);
 UPDATE appointments SET total_price=p_original-p_discount WHERE id=p_appointment;
 INSERT INTO appointment_pricing_changes(appointment_id,original_amount,discount_amount,reason,recorded_by) VALUES(p_appointment,p_original,p_discount,trim(p_reason),p_actor);
END $$;
--> statement-breakpoint
-- Derive past eligibility only from actual completion and receipt timestamps. Preserve existing commission records.
INSERT INTO appointment_commissions(appointment_id,stylist_id,original_service_amount,discount_amount,eligible_service_amount,commission_rate,commission_amount,company_share,completed_at,earned_at)
 SELECT a.id,a.stylist_id,coalesce(pr.original_amount,a.total_price),coalesce(pr.discount_amount,0),a.total_price,.30,round(a.total_price*.30,2),a.total_price-round(a.total_price*.30,2),a.completed_at,greatest(a.completed_at,coalesce(p.paid_at,a.completed_at))
 FROM appointments a LEFT JOIN (SELECT appointment_id,sum(amount) AS amount,max(created_at) AS paid_at FROM appointment_payments GROUP BY appointment_id) p ON p.appointment_id=a.id
 LEFT JOIN appointment_pricing pr ON pr.appointment_id=a.id AND pr.original_amount-pr.discount_amount=a.total_price
 WHERE a.status='completed' AND a.stylist_id IS NOT NULL AND a.completed_at IS NOT NULL AND a.total_price IS NOT NULL AND coalesce(p.amount,0)>=a.total_price
 ON CONFLICT(appointment_id) DO NOTHING;
