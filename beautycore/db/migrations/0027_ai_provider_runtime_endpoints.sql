-- Named providers use separate leases. The original primary registration table
-- and every existing row remain available to previously distributed registrars.
CREATE TABLE IF NOT EXISTS public.ai_provider_runtime_endpoints (
  provider text PRIMARY KEY CHECK (provider IN ('kaggle', 'runpod')),
  session_id uuid NOT NULL,
  endpoint varchar(256) NOT NULL CHECK (
    endpoint ~ '^https://([a-z0-9-]+[.]trycloudflare[.]com|[a-z0-9]{5,64}-8800[.]proxy[.]runpod[.]net)$'
  ),
  started_at bigint NOT NULL CHECK (started_at > 0),
  last_issued_at bigint NOT NULL CHECK (last_issued_at >= started_at),
  lease_expires_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
