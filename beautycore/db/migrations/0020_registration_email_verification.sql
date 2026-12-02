CREATE TABLE IF NOT EXISTS registration_email_verifications (
  email varchar(255) PRIMARY KEY,
  code_hash char(64) NOT NULL,
  expires_at timestamptz NOT NULL,
  next_send_at timestamptz NOT NULL,
  sent_at timestamptz NOT NULL,
  sender_hash char(64) NOT NULL,
  window_started_at timestamptz NOT NULL,
  sent_count integer NOT NULL DEFAULT 1,
  attempts integer NOT NULL DEFAULT 0,
  verified_at timestamptz
);

CREATE INDEX IF NOT EXISTS registration_email_verifications_sender_idx
  ON registration_email_verifications (sender_hash, sent_at);
