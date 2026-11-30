CREATE TABLE IF NOT EXISTS salon_promotions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title varchar(120) NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 120),
  description varchar(600) NOT NULL DEFAULT '',
  discount_type text NOT NULL CHECK (discount_type IN ('percent','fixed')),
  discount_value numeric(10,2) NOT NULL CHECK (discount_value > 0 AND discount_value <= 10000000 AND (discount_type <> 'percent' OR discount_value <= 100)),
  storewide boolean NOT NULL DEFAULT false,
  starts_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT salon_promotions_window_check CHECK (expires_at > starts_at)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS salon_promotions_active_expiry_idx ON salon_promotions(active, expires_at);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS salon_promotion_services (
  promotion_id uuid NOT NULL REFERENCES salon_promotions(id) ON DELETE CASCADE,
  service_id text NOT NULL REFERENCES salon_services(id) ON DELETE RESTRICT,
  PRIMARY KEY (promotion_id, service_id)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS salon_promotion_services_service_idx ON salon_promotion_services(service_id);
