BEGIN;

CREATE TABLE IF NOT EXISTS booking_message_jobs (
  appointment_id uuid NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
  appointment_at timestamp NOT NULL,
  kind text NOT NULL CHECK (kind IN ('booking_received', 'reminder')),
  channel text NOT NULL CHECK (channel IN ('email', 'sms')),
  available_at timestamptz NOT NULL,
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'sending', 'accepted', 'failed', 'uncertain')),
  attempts integer NOT NULL DEFAULT 0,
  PRIMARY KEY (appointment_id, appointment_at, kind, channel)
);

CREATE INDEX IF NOT EXISTS booking_message_jobs_due_idx
  ON booking_message_jobs (channel, available_at) WHERE state = 'pending';

CREATE OR REPLACE FUNCTION beautycore_queue_booking_messages()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  starts_at timestamptz := NEW.appointment_date AT TIME ZONE 'UTC';
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status NOT IN ('pending', 'confirmed') THEN RETURN NEW; END IF;
    INSERT INTO booking_message_jobs (appointment_id, appointment_at, kind, channel, available_at)
    VALUES
      (NEW.id, NEW.appointment_date, 'booking_received', 'email', now()),
      (NEW.id, NEW.appointment_date, 'booking_received', 'sms', now())
    ON CONFLICT DO NOTHING;
  ELSE
    IF OLD.appointment_date = NEW.appointment_date THEN RETURN NEW; END IF;
    -- Only schedule reminders for bookings created since messaging was installed.
    IF NOT EXISTS (SELECT 1 FROM booking_message_jobs
      WHERE appointment_id = NEW.id AND kind = 'booking_received') THEN RETURN NEW; END IF;
  END IF;

  IF NEW.status IN ('pending', 'confirmed') AND starts_at - interval '1 hour' >= now() THEN
    INSERT INTO booking_message_jobs (appointment_id, appointment_at, kind, channel, available_at)
    VALUES
      (NEW.id, NEW.appointment_date, 'reminder', 'email', starts_at - interval '1 hour'),
      (NEW.id, NEW.appointment_date, 'reminder', 'sms', starts_at - interval '1 hour')
    ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS beautycore_queue_booking_messages_trigger ON appointments;
CREATE TRIGGER beautycore_queue_booking_messages_trigger
AFTER INSERT OR UPDATE OF appointment_date ON appointments
FOR EACH ROW EXECUTE FUNCTION beautycore_queue_booking_messages();

COMMIT;
