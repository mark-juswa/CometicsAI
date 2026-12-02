-- Operational endpoint metadata only. Preserve the existing table and lease row.
-- Apply these two statements in one transaction after checking the old constraint.
ALTER TABLE public.ai_runtime_endpoints
  DROP CONSTRAINT ai_runtime_endpoints_endpoint_check;
ALTER TABLE public.ai_runtime_endpoints
  ADD CONSTRAINT ai_runtime_endpoints_endpoint_check CHECK (
    endpoint ~ '^https://([a-z0-9-]+[.]trycloudflare[.]com|[a-z0-9]{5,64}-8800[.]proxy[.]runpod[.]net)$'
  );
