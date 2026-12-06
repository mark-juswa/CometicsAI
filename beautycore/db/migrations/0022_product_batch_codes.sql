CREATE OR REPLACE FUNCTION beautycore_inventory_sequence_code(p_sequence text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE n text;BEGIN n:=nextval(p_sequence::regclass)::text;RETURN lpad(n,greatest(4,length(n)),'0');END $$;
--> statement-breakpoint
-- Add product identity and receiving batches without guessing the provenance of legacy stock.
CREATE SEQUENCE IF NOT EXISTS beautycore_product_code_seq;
--> statement-breakpoint
CREATE SEQUENCE IF NOT EXISTS beautycore_batch_code_seq;
--> statement-breakpoint
ALTER TABLE inventory_details ADD COLUMN IF NOT EXISTS product_code varchar(32);
--> statement-breakpoint
INSERT INTO inventory_details(inventory_id) SELECT i.id FROM inventory i LEFT JOIN inventory_details d ON d.inventory_id=i.id WHERE d.inventory_id IS NULL ON CONFLICT DO NOTHING;
--> statement-breakpoint
UPDATE inventory_details SET product_code='PROD-'||beautycore_inventory_sequence_code('beautycore_product_code_seq') WHERE product_code IS NULL;
--> statement-breakpoint
ALTER TABLE inventory_details ALTER COLUMN product_code SET DEFAULT ('PROD-'||beautycore_inventory_sequence_code('beautycore_product_code_seq'));
--> statement-breakpoint
ALTER TABLE inventory_details ALTER COLUMN product_code SET NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS inventory_product_code_unique ON inventory_details(product_code);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS inventory_batches(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 inventory_id uuid NOT NULL REFERENCES inventory(id) ON DELETE RESTRICT,
 batch_code varchar(40) UNIQUE,
 initial_quantity numeric NOT NULL DEFAULT 0 CHECK(initial_quantity>=0 AND initial_quantity=round(initial_quantity,3)),
 remaining_quantity numeric NOT NULL DEFAULT 0 CHECK(remaining_quantity>=0 AND remaining_quantity=round(remaining_quantity,3)),
 date_received date,
 expiration_date date,
 legacy_unassigned boolean NOT NULL DEFAULT false,
 created_by uuid REFERENCES users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK((legacy_unassigned AND batch_code IS NULL) OR (NOT legacy_unassigned AND batch_code IS NOT NULL))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS inventory_batches_product_idx ON inventory_batches(inventory_id,date_received,expiration_date);
--> statement-breakpoint
ALTER TABLE inventory_transaction_details ADD COLUMN IF NOT EXISTS batch_id uuid REFERENCES inventory_batches(id) ON DELETE RESTRICT;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION beautycore_inventory_batch_stock_in() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE tx inventory_transactions%ROWTYPE;expiry date;received date;batch uuid;code text;
BEGIN
 IF NEW.batch_id IS NOT NULL OR current_setting('beautycore.batch_receive',true)='allowed' OR NEW.kind NOT IN ('initial_stock','stock_in') THEN RETURN NEW;END IF;
 SELECT * INTO tx FROM inventory_transactions WHERE id=NEW.transaction_id;
 SELECT expiration_date INTO expiry FROM inventory_details WHERE inventory_id=tx.inventory_id;
 received:=(NEW.occurred_at AT TIME ZONE 'Asia/Manila')::date;
 code:='BATCH-'||to_char(received,'YYYYMMDD')||'-'||beautycore_inventory_sequence_code('beautycore_batch_code_seq');
 INSERT INTO inventory_batches(inventory_id,batch_code,initial_quantity,remaining_quantity,date_received,expiration_date,created_by)
 VALUES(tx.inventory_id,code,tx.quantity,tx.quantity,received,expiry,tx.recorded_by) RETURNING id INTO batch;
 NEW.batch_id:=batch;
 RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS inventory_batch_stock_in ON inventory_transaction_details;
--> statement-breakpoint
CREATE TRIGGER inventory_batch_stock_in BEFORE INSERT ON inventory_transaction_details FOR EACH ROW EXECUTE FUNCTION beautycore_inventory_batch_stock_in();
--> statement-breakpoint
-- Existing stock is kept intact and marked for physical batch reconciliation; no date or expiry is invented.
INSERT INTO inventory_batches(inventory_id,initial_quantity,remaining_quantity,legacy_unassigned)
 SELECT i.id,i.current_stock,i.current_stock,true FROM inventory i WHERE i.current_stock>0
 AND NOT EXISTS(SELECT 1 FROM inventory_batches b WHERE b.inventory_id=i.id);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION beautycore_inventory_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' AND current_setting('beautycore.batch_link',true)='allowed'
   AND (to_jsonb(NEW)-'batch_id')=(to_jsonb(OLD)-'batch_id') THEN RETURN NEW; END IF;
 RAISE EXCEPTION 'Inventory history is immutable; record a correction transaction' USING ERRCODE='23514';
END $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION beautycore_inventory_receive_batch(p_product uuid,p_actor uuid,p_quantity numeric,p_unit text,p_received date,p_expiration date,p_request uuid,p_unit_cost numeric DEFAULT NULL,p_supplier uuid DEFAULT NULL,p_reference text DEFAULT NULL)
RETURNS TABLE(batch_id uuid,batch_code text,transaction_id uuid) LANGUAGE plpgsql AS $$
DECLARE item inventory%ROWTYPE; unit_name text; new_batch uuid; tx uuid; code text;payload jsonb;existing record;normalized_quantity numeric;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM users WHERE id=p_actor AND role='admin' AND is_active) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501';END IF;
 IF p_quantity IS NULL OR p_quantity<=0 OR p_quantity>1000000 OR p_quantity<>round(p_quantity,3) OR p_request IS NULL THEN RAISE EXCEPTION 'invalid_quantity' USING ERRCODE='22023';END IF;
 IF p_received IS NULL OR p_received>(clock_timestamp() AT TIME ZONE 'Asia/Manila')::date OR (p_expiration IS NOT NULL AND p_expiration<p_received) THEN RAISE EXCEPTION 'invalid_batch_dates' USING ERRCODE='22023';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('inventory-request:'||p_request::text,0));
 SELECT i.* INTO item FROM inventory i JOIN inventory_details d ON d.inventory_id=i.id WHERE i.id=p_product AND d.active FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'product_not_found' USING ERRCODE='23503';END IF;
 SELECT coalesce(unit,'piece') INTO unit_name FROM inventory_details WHERE inventory_id=p_product;
 normalized_quantity:=beautycore_inventory_convert(p_quantity,p_unit,unit_name);
 payload:=jsonb_build_object('kind','stock_in','direction','in','quantity',p_quantity,'unit',p_unit,'unitCost',p_unit_cost,'supplierId',p_supplier,'reference',p_reference,'reason','New inventory batch received','occurredAt',p_received::text||'T12:00:00+08:00','requestId',p_request);
 SELECT b.id,b.batch_code,b.date_received,b.expiration_date,d.batch_id AS existing_batch_id,d.request_data,t.inventory_id,t.quantity,t.id AS transaction_id INTO existing FROM inventory_transaction_details d JOIN inventory_transactions t ON t.id=d.transaction_id LEFT JOIN inventory_batches b ON b.id=d.batch_id WHERE d.request_id=p_request;
 IF FOUND THEN
  IF existing.existing_batch_id IS NULL OR existing.request_data IS DISTINCT FROM payload OR existing.inventory_id IS DISTINCT FROM p_product OR existing.date_received IS DISTINCT FROM p_received OR existing.expiration_date IS DISTINCT FROM p_expiration THEN RAISE EXCEPTION 'request_conflict' USING ERRCODE='23514';END IF;
  RETURN QUERY SELECT existing.id,existing.batch_code::text,existing.transaction_id;RETURN;
 END IF;
 INSERT INTO inventory_batches(inventory_id,batch_code,initial_quantity,remaining_quantity,date_received,expiration_date,created_by)
 VALUES(p_product,'BATCH-'||to_char(p_received,'YYYYMMDD')||'-'||beautycore_inventory_sequence_code('beautycore_batch_code_seq'),0,0,p_received,p_expiration,p_actor)
 RETURNING id,inventory_batches.batch_code INTO new_batch,code;
 PERFORM set_config('beautycore.batch_receive','allowed',true);
 SELECT beautycore_inventory_post(p_product,p_actor,payload) INTO tx;
 PERFORM set_config('beautycore.batch_receive','',true);
 PERFORM set_config('beautycore.batch_link','allowed',true);
 UPDATE inventory_transaction_details d SET batch_id=new_batch WHERE d.transaction_id=tx;
 PERFORM set_config('beautycore.batch_link','',true);
 UPDATE inventory_batches SET initial_quantity=normalized_quantity,remaining_quantity=normalized_quantity WHERE id=new_batch;
 RETURN QUERY SELECT new_batch,code,tx;
END $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION beautycore_inventory_reconcile_legacy_batch(p_batch uuid,p_actor uuid,p_code text,p_received date,p_expiration date)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE b inventory_batches%ROWTYPE;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM users WHERE id=p_actor AND role='admin' AND is_active) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501';END IF;
 SELECT * INTO b FROM inventory_batches WHERE id=p_batch AND legacy_unassigned FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'legacy_batch_not_found' USING ERRCODE='23503';END IF;
 IF p_code !~ '^BATCH-[0-9]{8}-[0-9]{4,}$' OR p_received IS NULL OR (p_expiration IS NOT NULL AND p_expiration<p_received) THEN RAISE EXCEPTION 'invalid_batch_data' USING ERRCODE='22023';END IF;
 UPDATE inventory_batches SET batch_code=p_code,date_received=p_received,expiration_date=p_expiration,legacy_unassigned=false WHERE id=p_batch;
END $$;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS inventory_batch_consumption(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),appointment_id uuid NOT NULL REFERENCES appointments(id) ON DELETE RESTRICT,
 inventory_id uuid NOT NULL REFERENCES inventory(id) ON DELETE RESTRICT,batch_id uuid NOT NULL REFERENCES inventory_batches(id) ON DELETE RESTRICT,
 transaction_id uuid REFERENCES inventory_transactions(id) ON DELETE RESTRICT,product_code varchar(32) NOT NULL,batch_code varchar(40) NOT NULL,
 previous_quantity numeric NOT NULL,quantity numeric NOT NULL CHECK(quantity>0),remaining_quantity numeric NOT NULL CHECK(remaining_quantity>=0),unit text NOT NULL,
 recorded_by uuid NOT NULL REFERENCES users(id),created_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS inventory_batch_consumption_date_idx ON inventory_batch_consumption(created_at,inventory_id);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION beautycore_complete_appointment_with_batches(p_id uuid,p_actor uuid,p_role text,p_products jsonb)
RETURNS TABLE(outcome text) LANGUAGE plpgsql AS $$
DECLARE item jsonb;batch inventory_batches%ROWTYPE;product_code_value text;unit_value text;qty numeric;result text;mode text;transaction_value uuid;before_value numeric;after_value numeric;a appointments%ROWTYPE;service_value text;type_value text;completion_products jsonb:='[]'::jsonb;grouped record;
BEGIN
 IF jsonb_typeof(p_products) IS DISTINCT FROM 'array' OR jsonb_array_length(p_products)>50 THEN RAISE EXCEPTION 'Invalid product records' USING ERRCODE='22023';END IF;
 SELECT * INTO a FROM appointments WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM users WHERE id=p_actor AND role::text=p_role AND is_active) OR NOT coalesce(p_role='admin' OR (p_role='stylist' AND a.stylist_id=p_actor),false) THEN RETURN QUERY SELECT 'not_found';RETURN;END IF;
 IF a.status='completed' THEN RETURN QUERY SELECT 'existing';RETURN;END IF;
 IF a.status IN ('cancelled','no_show') THEN RETURN QUERY SELECT 'terminal';RETURN;END IF;
 IF a.stylist_id IS NULL THEN RETURN QUERY SELECT 'unassigned';RETURN;END IF;
 SELECT coalesce((SELECT service_id FROM appointment_services WHERE appointment_id=p_id),(SELECT id FROM salon_services WHERE name=a.service_name AND service_type=a.service_type)) INTO service_value;
 SELECT consumption_mode INTO mode FROM inventory_policy WHERE id=true;
 PERFORM i.id FROM inventory i WHERE i.id IN (SELECT (v->>'inventoryId')::uuid FROM jsonb_array_elements(p_products) v WHERE nullif(v->>'inventoryId','') IS NOT NULL) OR (mode='configured' AND EXISTS(SELECT 1 FROM service_inventory_requirements r WHERE r.service_id=service_value AND r.inventory_id=i.id)) ORDER BY i.id FOR UPDATE;
 IF mode='configured' AND EXISTS(SELECT 1 FROM service_inventory_requirements r JOIN inventory_details d ON d.inventory_id=r.inventory_id WHERE r.service_id=service_value AND d.item_type<>'equipment' AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_products) v WHERE v->>'inventoryId'=r.inventory_id::text)) THEN RETURN QUERY SELECT 'batch_required';RETURN;END IF;
 PERFORM b.id FROM inventory_batches b WHERE b.id IN (SELECT (v->>'batchId')::uuid FROM jsonb_array_elements(p_products) v WHERE nullif(v->>'batchId','') IS NOT NULL) ORDER BY b.id FOR UPDATE;
 FOR item IN SELECT value FROM jsonb_array_elements(p_products) LOOP
  IF item->>'inventoryId' IS NULL OR (item->>'consumeStock') IS DISTINCT FROM 'true' AND NOT (mode='configured' AND EXISTS(SELECT 1 FROM service_inventory_requirements r WHERE r.service_id=service_value AND r.inventory_id=(item->>'inventoryId')::uuid)) THEN CONTINUE;END IF;
  IF coalesce(nullif(item->>'quantity','')::numeric,0)=0 THEN CONTINUE;END IF;
  IF mode='configured' AND EXISTS(SELECT 1 FROM inventory_details d WHERE d.inventory_id=(item->>'inventoryId')::uuid AND d.item_type='equipment') THEN CONTINUE;END IF;
  IF EXISTS(SELECT 1 FROM inventory_details d WHERE d.inventory_id=(item->>'inventoryId')::uuid AND d.item_type='equipment') THEN CONTINUE;END IF;
  IF nullif(item->>'batchId','') IS NULL THEN RETURN QUERY SELECT 'batch_required';RETURN;END IF;
  SELECT * INTO batch FROM inventory_batches WHERE id=(item->>'batchId')::uuid FOR UPDATE;
  IF NOT FOUND OR batch.inventory_id IS DISTINCT FROM (item->>'inventoryId')::uuid OR batch.legacy_unassigned OR batch.batch_code IS NULL THEN RETURN QUERY SELECT 'batch_product_mismatch';RETURN;END IF;
  IF batch.expiration_date IS NOT NULL AND batch.expiration_date<(clock_timestamp() AT TIME ZONE 'Asia/Manila')::date THEN RETURN QUERY SELECT 'batch_expired';RETURN;END IF;
  SELECT product_code,unit,item_type INTO product_code_value,unit_value,type_value FROM inventory_details WHERE inventory_id=batch.inventory_id AND active;
  IF type_value='equipment' THEN CONTINUE;END IF;
  IF product_code_value IS NULL THEN RETURN QUERY SELECT 'product_unavailable';RETURN;END IF;
  qty:=beautycore_inventory_convert((item->>'quantity')::numeric,coalesce(item->>'unit',unit_value),unit_value);
  SELECT sum(beautycore_inventory_convert((v->>'quantity')::numeric,coalesce(v->>'unit',unit_value),unit_value)) INTO qty FROM jsonb_array_elements(p_products) v WHERE v->>'batchId'=batch.id::text;
  IF qty<=0 OR batch.remaining_quantity<qty THEN RETURN QUERY SELECT 'batch_insufficient';RETURN;END IF;
 END LOOP;
 FOR grouped IN
  SELECT v->>'inventoryId' AS inventory_id,i.product_name,i.brand,d.unit,d.purchase_cost,
   coalesce(sum(beautycore_inventory_convert((v->>'quantity')::numeric,coalesce(v->>'unit',d.unit),d.unit)),max(r.quantity),0) AS quantity,
   string_agg(nullif(v->>'adjustmentReason',''),'; ') AS reason
  FROM jsonb_array_elements(p_products) v JOIN inventory i ON i.id=(v->>'inventoryId')::uuid LEFT JOIN inventory_details d ON d.inventory_id=i.id
  LEFT JOIN service_inventory_requirements r ON r.service_id=service_value AND r.inventory_id=i.id
  WHERE (v->>'consumeStock')='true' OR (mode='configured' AND r.inventory_id IS NOT NULL)
  GROUP BY v->>'inventoryId',i.product_name,i.brand,d.unit,d.purchase_cost
 LOOP
  completion_products:=completion_products||jsonb_build_array(jsonb_build_object('inventoryId',grouped.inventory_id,'productName',grouped.product_name,'brand',grouped.brand,'quantity',grouped.quantity,'unit',grouped.unit,'unitCost',grouped.purchase_cost,'consumeStock',true,'adjustmentReason',grouped.reason));
 END LOOP;
 FOR item IN SELECT value FROM jsonb_array_elements(p_products) LOOP
  IF item->>'inventoryId' IS NULL OR ((item->>'consumeStock') IS DISTINCT FROM 'true' AND NOT (mode='configured' AND EXISTS(SELECT 1 FROM service_inventory_requirements r WHERE r.service_id=service_value AND r.inventory_id=(item->>'inventoryId')::uuid))) THEN completion_products:=completion_products||jsonb_build_array(item);END IF;
 END LOOP;
 PERFORM set_config('beautycore.batch_completion',p_id::text,true);
 SELECT x.outcome INTO result FROM beautycore_complete_appointment(p_id,p_actor,p_role,completion_products) x;
 PERFORM set_config('beautycore.batch_completion','',true);
 IF result IS DISTINCT FROM 'completed' THEN RETURN QUERY SELECT result;RETURN;END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(p_products) LOOP
  IF item->>'inventoryId' IS NULL OR (item->>'consumeStock') IS DISTINCT FROM 'true' AND NOT (mode='configured' AND EXISTS(SELECT 1 FROM service_inventory_requirements r WHERE r.service_id=service_value AND r.inventory_id=(item->>'inventoryId')::uuid)) THEN CONTINUE;END IF;
  IF coalesce(nullif(item->>'quantity','')::numeric,0)=0 THEN CONTINUE;END IF;
  IF mode='configured' AND EXISTS(SELECT 1 FROM inventory_details d WHERE d.inventory_id=(item->>'inventoryId')::uuid AND d.item_type='equipment') THEN CONTINUE;END IF;
  SELECT * INTO batch FROM inventory_batches WHERE id=(item->>'batchId')::uuid FOR UPDATE;
  SELECT d.product_code,d.unit INTO product_code_value,unit_value FROM inventory_details d WHERE d.inventory_id=batch.inventory_id;
  qty:=beautycore_inventory_convert((item->>'quantity')::numeric,coalesce(item->>'unit',unit_value),unit_value);
  before_value:=batch.remaining_quantity;after_value:=before_value-qty;
  UPDATE inventory_batches SET remaining_quantity=after_value WHERE id=batch.id;
  SELECT t.id INTO transaction_value FROM inventory_transactions t JOIN inventory_transaction_details d ON d.transaction_id=t.id WHERE d.appointment_id=p_id AND t.inventory_id=batch.inventory_id AND d.kind='service_consumption' ORDER BY d.occurred_at DESC,t.id DESC LIMIT 1;
  IF (SELECT count(DISTINCT v->>'batchId') FROM jsonb_array_elements(p_products) v WHERE v->>'inventoryId'=batch.inventory_id::text AND (v->>'consumeStock')='true')=1 THEN
   PERFORM set_config('beautycore.batch_link','allowed',true);
   UPDATE inventory_transaction_details d SET batch_id=batch.id WHERE d.transaction_id=transaction_value AND d.batch_id IS NULL;
   PERFORM set_config('beautycore.batch_link','',true);
  END IF;
  INSERT INTO inventory_batch_consumption(appointment_id,inventory_id,batch_id,transaction_id,product_code,batch_code,previous_quantity,quantity,remaining_quantity,unit,recorded_by)
   VALUES(p_id,batch.inventory_id,batch.id,transaction_value,product_code_value,batch.batch_code,before_value,qty,after_value,unit_value,p_actor);
 END LOOP;
 RETURN QUERY SELECT 'completed';
END $$;
--> statement-breakpoint
-- Keep every manual withdrawal, disposal, correction and count aligned with its physical batch.
CREATE OR REPLACE FUNCTION beautycore_inventory_batch_movement() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE tx inventory_transactions%ROWTYPE;chosen inventory_batches%ROWTYPE;provided uuid;number_of_batches integer;delta numeric;
BEGIN
 IF NEW.kind IN ('stock_in','initial_stock') THEN RETURN NEW;END IF;
 IF NEW.kind='service_consumption' THEN
  IF current_setting('beautycore.batch_completion',true) IS DISTINCT FROM NEW.appointment_id::text THEN RAISE EXCEPTION 'batch_required' USING ERRCODE='23514';END IF;
  RETURN NEW;
 END IF;
 SELECT * INTO tx FROM inventory_transactions WHERE id=NEW.transaction_id;
 provided:=nullif(NEW.request_data->>'batchId','')::uuid;
 IF provided IS NULL THEN
  SELECT count(*) INTO number_of_batches FROM inventory_batches WHERE inventory_id=tx.inventory_id AND (remaining_quantity>0 OR tx.direction='in');
  IF number_of_batches<>1 THEN RAISE EXCEPTION 'batch_required' USING ERRCODE='23514';END IF;
  SELECT * INTO chosen FROM inventory_batches WHERE inventory_id=tx.inventory_id AND (remaining_quantity>0 OR tx.direction='in') FOR UPDATE;
 ELSE
  SELECT * INTO chosen FROM inventory_batches WHERE id=provided AND inventory_id=tx.inventory_id FOR UPDATE;
 END IF;
 IF chosen.id IS NULL THEN RAISE EXCEPTION 'batch_product_mismatch' USING ERRCODE='23514';END IF;
 delta:=CASE WHEN tx.direction='in' THEN tx.quantity ELSE -tx.quantity END;
 IF chosen.remaining_quantity+delta<0 THEN RAISE EXCEPTION 'batch_insufficient' USING ERRCODE='23514';END IF;
 IF NEW.kind='correction' AND tx.direction='in' AND NEW.appointment_id IS NOT NULL AND EXISTS(SELECT 1 FROM inventory_batch_consumption WHERE appointment_id=NEW.appointment_id AND inventory_id=tx.inventory_id) THEN
  IF tx.quantity>coalesce((SELECT sum(quantity) FROM inventory_batch_consumption WHERE appointment_id=NEW.appointment_id AND batch_id=chosen.id),0)-coalesce((SELECT sum(CASE WHEN t.direction='in' THEN t.quantity ELSE -t.quantity END) FROM inventory_transactions t JOIN inventory_transaction_details d ON d.transaction_id=t.id WHERE d.appointment_id=NEW.appointment_id AND d.batch_id=chosen.id AND d.kind='correction'),0) THEN RAISE EXCEPTION 'Batch return exceeds recorded consumption' USING ERRCODE='23514';END IF;
 END IF;
 UPDATE inventory_batches SET remaining_quantity=remaining_quantity+delta WHERE id=chosen.id;
 NEW.batch_id:=chosen.id;RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS inventory_batch_movement ON inventory_transaction_details;
--> statement-breakpoint
CREATE TRIGGER inventory_batch_movement BEFORE INSERT ON inventory_transaction_details FOR EACH ROW EXECUTE FUNCTION beautycore_inventory_batch_movement();
--> statement-breakpoint
DROP TRIGGER IF EXISTS inventory_batch_consumption_immutable ON inventory_batch_consumption;
--> statement-breakpoint
CREATE TRIGGER inventory_batch_consumption_immutable BEFORE UPDATE OR DELETE ON inventory_batch_consumption FOR EACH ROW EXECUTE FUNCTION beautycore_inventory_immutable();
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS inventory_batch_incidents(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),appointment_id uuid NOT NULL REFERENCES appointments(id) ON DELETE RESTRICT,
 batch_id uuid NOT NULL REFERENCES inventory_batches(id) ON DELETE RESTRICT,quantity numeric NOT NULL CHECK(quantity>0),unit text NOT NULL,
 reason varchar(1000) NOT NULL,recorded_by uuid NOT NULL REFERENCES users(id),request_id uuid NOT NULL UNIQUE,
 created_at timestamptz NOT NULL DEFAULT now(),resolved_at timestamptz,resolved_by uuid REFERENCES users(id),resolution varchar(1000)
);
--> statement-breakpoint
CREATE OR REPLACE FUNCTION beautycore_record_batch_incident(p_appointment uuid,p_batch uuid,p_actor uuid,p_quantity numeric,p_unit text,p_reason text,p_request uuid) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE b inventory_batches%ROWTYPE;existing inventory_batch_incidents%ROWTYPE;u text;normalized numeric;result uuid;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM appointments a JOIN users u ON u.id=p_actor WHERE a.id=p_appointment AND u.is_active AND (u.role='admin' OR (u.role='stylist' AND a.stylist_id=p_actor))) THEN RAISE EXCEPTION 'forbidden' USING ERRCODE='42501';END IF;
 IF p_request IS NULL OR p_quantity IS NULL OR p_quantity<=0 OR nullif(trim(p_reason),'') IS NULL OR length(p_reason)>1000 THEN RAISE EXCEPTION 'invalid_incident' USING ERRCODE='22023';END IF;
 SELECT * INTO b FROM inventory_batches WHERE id=p_batch;
 IF NOT FOUND OR b.legacy_unassigned OR b.expiration_date IS NULL OR b.expiration_date>=(clock_timestamp() AT TIME ZONE 'Asia/Manila')::date THEN RAISE EXCEPTION 'expired_batch_required' USING ERRCODE='23514';END IF;
 SELECT unit INTO u FROM inventory_details WHERE inventory_id=b.inventory_id;
 normalized:=beautycore_inventory_convert(p_quantity,p_unit,u);
 PERFORM pg_advisory_xact_lock(hashtextextended('batch-incident:'||p_request::text,0));
 SELECT * INTO existing FROM inventory_batch_incidents WHERE request_id=p_request;
 IF FOUND THEN IF existing.appointment_id=p_appointment AND existing.batch_id=p_batch AND existing.recorded_by=p_actor AND existing.quantity=normalized AND existing.reason=trim(p_reason) THEN RETURN existing.id;END IF;RAISE EXCEPTION 'request_conflict' USING ERRCODE='23514';END IF;
 INSERT INTO inventory_batch_incidents(appointment_id,batch_id,quantity,unit,reason,recorded_by,request_id) VALUES(p_appointment,p_batch,normalized,u,trim(p_reason),p_actor,p_request) RETURNING id INTO result;RETURN result;
END $$;
--> statement-breakpoint
-- Imports through the existing product table also receive identity; unproven stock stays unassigned.
CREATE OR REPLACE FUNCTION beautycore_inventory_identity_on_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO inventory_details(inventory_id) VALUES(NEW.id) ON CONFLICT DO NOTHING;
 IF NEW.current_stock>0 THEN INSERT INTO inventory_batches(inventory_id,initial_quantity,remaining_quantity,legacy_unassigned) VALUES(NEW.id,NEW.current_stock,NEW.current_stock,true);END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
DROP TRIGGER IF EXISTS inventory_identity_on_insert ON inventory;
--> statement-breakpoint
CREATE TRIGGER inventory_identity_on_insert AFTER INSERT ON inventory FOR EACH ROW EXECUTE FUNCTION beautycore_inventory_identity_on_insert();
