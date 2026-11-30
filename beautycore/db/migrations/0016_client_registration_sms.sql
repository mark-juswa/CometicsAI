ALTER TABLE client_profiles
  ADD COLUMN IF NOT EXISTS birthday date,
  ADD COLUMN IF NOT EXISTS address varchar(500),
  ADD COLUMN IF NOT EXISTS sms_promo_consent boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS sms_promo_consent_at timestamptz;
