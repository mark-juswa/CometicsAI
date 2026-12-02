# 0023. Native Runpod HTTPS connection

Date: 2 December 2026. Decision CONFIRMED by the Supervisor in this session. Progress IN PROGRESS; live acceptance NEEDS VERIFICATION.

## Summary

Use the existing Pod HTTP proxy for the authenticated CPU facade, avoiding the temporary tunnel provisioning that returned HTTP 429 twice on the target Pod. Keep the current Kaggle path and every model, generation, consultation and booking contract.

## Requirements

AC-1: Explicit `RUNPOD_API_TRANSPORT=proxy` derives `https://<RUNPOD_POD_ID>-8800.proxy.runpod.net` from a validated lowercase alphanumeric Pod identity. It exposes only the existing authenticated facade on port 8800. The GPU remains on loopback 8765. Missing mode retains the old tunnel path. Invalid mode or identity stops before startup.

AC-2: The website accepts HTTPS roots for existing trycloudflare.com names and strictly shaped alphanumeric Runpod Pod names on port 8800 only. It continues refusing arbitrary hosts, credentials, nonroot paths, query strings, fragments, extra ports and redirects. Jupyter port 8888 is never an AI destination.

AC-3: Existing API key authentication, signed registration, release/readiness verification, single 180 second lease and child cleanup remain. No forced takeover, automatic failover, business schema change, or generation replay.

AC-4: Proxy startup performs all current release/native/Gemini/GPU checks and verifies actual public authenticated readiness before optional registration. Default Kaggle and tunnel behavior still passes regression tests. Requests stay within the proxy limits through the existing job admission and polling contract.

AC-5: Build from the verified A40 image without changing dependencies or model inputs. Record and read back the new registry digest. Preserve private inputs/cache on the same Pod and validate unauthenticated refusal, real generation and all three consultations before Render cutover. Record remaining rehearsal gaps honestly.

AC-6: Amend only the existing endpoint URL CHECK constraint in `ai_runtime_endpoints` so the operational registry accepts the same canonical Cloudflare and Runpod8800 origins as the application. Keep its slot, timestamps, owner, lease checks and existing row intact. Check the exact old rule first, apply both DDL statements atomically and verify the live definition. No business table, model, credential or customer record migration. A local PostgreSQL fixture must reproduce rejection under the old rule and prove both approved origins and negative cases after the change.

## Decision and build plan

Add transport selection to Runpod orchestration and broaden only the central website destination validator. Update the existing Pod with the new image, mode and port. Run target regressions, TypeScript/build and independent code review; deploy the reviewed website change from current main. Keep the original Cloudflare path for Kaggle rollback.

## Consequences

The native proxy still uses Runpod's HTTPS infrastructure and has a documented 100 second response timeout. The existing background generation admission/status/result contract remains required. This removes the temporary tunnel provisioning dependency, not every external network risk. Public ports supply no access control; the existing facade API key remains mandatory. Models and database are unchanged.

The Supervisor separately approved public image publication, encrypted export of the three existing application keys and generated notebook password, and authenticated public endpoint creation plus Render connection. Those approvals do not establish passing tests.

Live investigation, 2 December: the original assertion of no schema change was DOCUMENTATION DRIFT. Metadata introspection VERIFIED the older endpoint CHECK still permits only Cloudflare. This is ARCHITECTURAL DRIFT against the now approved native destination policy. AC-6 corrects the operational constraint without changing business schema or records. The shared key, database read path and exact local readiness verifier already passed, and the failing registration cannot bypass this constraint.

Reference: https://docs.runpod.io/pods/configuration/expose-ports . Initial failure and operation evidence: docs/experiments/runpod-production-deployment-20261202.json in the owner workspace.
