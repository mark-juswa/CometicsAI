# Runpod production and final defense preparation

2 December 2026 approved deployment update: the Supervisor authorizes native Runpod HTTPS after temporary Cloudflare tunnel creation returned HTTP 429 twice. Set `RUNPOD_API_TRANSPORT=proxy` and expose `8800/http` alongside password protected `8888/http`. The runtime derives `https://<RUNPOD_POD_ID>-8800.proxy.runpod.net`; no arbitrary endpoint is accepted. The authenticated facade binds on all interfaces; the GPU remains on loopback. Render must first deploy the strict native destination policy. The same signed lease and readiness checks apply, with a proxy heartbeat checking API/GPU processes and ports rather than a nonexistent tunnel. No mode retains the original Cloudflare path for Kaggle compatibility. See spec 0023. The published November 28 image alone does not contain this update; use the separately verified native image digest.

The existing PostgreSQL endpoint CHECK also needs the strict native URL policy. From beautycore/, run `npx tsx scripts/apply-runpod-endpoint-policy.ts --check`; the one-time `--apply` action atomically amends only public.ai_runtime_endpoints_endpoint_check and verifies its exact final definition. It preserves the lease row, other operational guards and all business tables. It is not included in automatic website builds. Kaggle Cloudflare origins remain accepted.

Prepared 28 November 2026. This guide is preparation, not permission to launch, publish an image, connect a server, or spend GPU time.

The website remains on its current deployment. Kaggle remains the testing and backup environment. No Pod, serving process, registration, live LLM request or image generation is started by packaging or the local checks.

## What is frozen

Use the final package and image receipts beside this guide. The two original private archives, Base revision, four trained adapters, prompts, model settings and style catalog remain unchanged. The catalog has 18 Hair styles, 13 Makeup styles, two model Nails styles and six renderer Nails styles. Consultation uses text only Gemini, `gemini-3.5-flash-lite`; the photo never goes to that LLM. Structured preference mode remains an existing application capability, not an automatic replacement for a failing production LLM.

The production package binds to the 157 file accepted Kaggle reference inventory and the owner's accepted results receipt. Its exact receipt identity is pinned. The final installed worker expectation additionally follows all six destinations in the approved corrective Makeup overlay manifest; it does not mistake original preoverlay worker bytes for the final installed state. The first stage checks immutable archives and queued worker overlay bytes. The GPU startup applies the existing overlays; the second stage checks the installed files before the facade or website connection is allowed. Windows newline differences are accepted only when canonical bytes exactly match the approved hash. This does not approve a changed source file.

Startup loads the hand detector, nail segmenter and face detector. It performs one bounded synthetic text consultation for each service using the actual Gemini adapter. These three calls happen only when you later start the server; they require a working key and available Gemini quota. There is no image generation batch, no automatic LLM retry and no silent provider substitution. Failure stops startup and preserves private logs before registration.

Cloudflared is pinned by version and SHA256 and included in the local image. It is checked before execution. Old images and mutable `latest` tags do not establish this release's checks.

## Choose the existing hardware profile

The package name must match the actual Pod GPU. A40 requires NVIDIA A40; A6000 requires NVIDIA RTX A6000. Both keep the reviewed Python 3.12.13, Torch 2.10.0+cu128, CUDA 12.8, dependency and Diffusers pins, at least 30 GiB allocated host RAM and the profile's visible VRAM minimum. Do not edit a profile to bypass a failure. Prepared alternatives are not claims of available stock, cost or performance. The existing 3090 profile remains available for an explicit 3090 rebuild.

No new image is published by this preparation. Local Docker image IDs are not registry pull digests. At the separately authorized deployment, publish the matching verified image to your registry and record its immutable registry digest. Use that digest in the Pod configuration; do not reuse the old November 8 image merely because its model release name is the same.

## Private configuration for the later deployment

Keep values in the private Pod environment, never in the ZIP, notebook, Git, screenshots or command history. Use `AI_BACKEND_API_KEY` matching Render, a separate `AI_REMOTE_API_KEY`, `GEMINI_API_KEY`, optional `HF_TOKEN` if needed for the pinned Base, and a 16 character minimum `JUPYTER_PASSWORD` for notebook setup. Do not reuse these example names as values.

The frozen consultation configuration is Gemini with `gemini-3.5-flash-lite`. An environment override selecting another provider/model is refused rather than silently ignored. A different model or provider needs its own verified release preparation.

Mount persistent storage at `/workspace`, with `RUNPOD_WORKSPACE=/workspace/beautycore`. The existing sizing plan is 75 GB persistent disk plus at least 30 GB container disk; check actual free space before Base download. Keep inputs, cache and run logs under the mounted volume. A Pod's volume disk is retained until the Pod is deleted; its container disk is not the persistence boundary. Do not terminate/delete the Pod or volume as a routine shutdown.

For notebook setup expose HTTP 8888 only and keep the default `notebook` command. Ports 8765 and 8800 stay on loopback. Jupyter's allowed origin remains limited to the actual `RUNPOD_POD_ID`; do not disable XSRF or allow wildcard origins. Keep `BEAUTYCORE_PUBLIC_URL` absent for the first isolated validation.

## Later isolated start, after launch is authorized

Upload only the unchanged input files to `/workspace/beautycore/inputs/`:

- `capstone_train002_20260928_v1.bin`
- `beautycore_makeup_release_20261106.bin`

In a Jupyter terminal, after verifying the image/profile and private environment:

```bash
python /opt/server/runtime.py stage
python /opt/server/runtime.py start
```

`stage` does no hosting, generation or LLM calls. It refuses to overwrite an existing stage directory; use a new `--work` directory for another stage. `start` is the later hosting action. It runs the checks above, verifies actual GPU/dependencies, loads one shared foundation, verifies installed release files and catalog, starts the authenticated facade and tunnel, and keeps one foreground owner. With the website URL absent it reports `READY_FOR_RUNPOD_VALIDATION` and does not replace the website's backend.

Keep the terminal running. Closing a browser is not stopping a Pod; pressing Ctrl+C stops this foreground server and its owned children. Logs and `session.json` are in the private `runs` directory named by `latest-run.txt`. Share only a sanitized failure stage, never a whole environment dump or private photos.

The first Base download can be slow and requires network access. Warm the persistent cache before presentation day. Never plan a fresh dependency installation or multi GB model download during the defense.

## Final defense acceptance, still required on the actual Pod

Do the direct facade checks in steps 1–3 and the isolated restart portion of step 7 before cutover. Website checks in steps 4–6, the connected restart check and the presentation network check happen only after the separately authorized signed registration described below.

Health checks, file hashes and earlier accepted images cannot guarantee a new GPU session or an external LLM account. Complete this rehearsal before declaring the presentation ready. Record PASS/FAIL and evidence in the supplied acceptance checklist; do not tick unrun checks.

1. Record exact image digest, actual GPU, memory, profile, dependency report, all 39 style IDs and one foundation load. Confirm all startup probes passed. Check Gemini quota/billing and a real text consultation before the defense.
2. Reject an irrelevant object/blank photo for Hair and Makeup and a portrait for Nails. Test a valid portrait and a full hand with visible nails. A detector service error must stop the workflow, not be treated as a valid image.
3. Run Hair using both trained Hair routes, corrective Makeup and full hand Nails through both model and renderer paths. Check a fresh source photo, identity/complexion, intended style, nail localization and unchanged surrounding regions. The previous 16 case Runpod run and accepted Kaggle results are reference evidence, not a reason to repeat all 16 on every restart.
4. Complete Hair, Makeup and Nails consultations through the current deployed website. Confirm relevant recommendations, real generated results and inline controls. Select look B, display look A, and confirm Save/Book still attaches B. Open the booking form without creating a real appointment during a rehearsal unless a disposable test appointment has been explicitly authorized.
5. Test one guest chosen preview, download and signup limit. Test member save, download and booking handoff. Preserve the existing fresh consultation rule after guest signup.
6. While a job is running, navigate away and refresh. Resume the same job through status reads with no duplicate generation. Check busy, failed and uncertain states. Do not resend an ambiguous request to make a demo appear faster.
7. Stop/start the validated server using persistent cache, repeat readiness and one representative request, and verify a fresh consultation after process restart. In memory server photos/jobs/sessions do not survive a process restart.
8. Test on the presentation laptop, browser and network, then on the client's phone if it will be used. Check the camera/file picker, scrolling, keyboard and result actions. Leave time to correct a failed rehearsal before presentation day.

Known prior limits remain: French Bob may change hair color; the earlier Runpod Nails crop was not full hand validation. This preparation does not retrain models, promise exact identity preservation, add automatic failover or prove all style/photo combinations.

## Later website cutover

Only after the isolated acceptance checks and a separately authorized cutover: finish admitted work, stop the old serving owner, allow its normal lease to expire (up to 180 seconds), then restart this validated Runpod server with `BEAUTYCORE_PUBLIC_URL=https://beautycore-demo.onrender.com`. Confirm `CONNECTED_TO_WEBSITE`, the signed acknowledgement and real website requests. A 409 means another owner still holds the lease; do not force a takeover or edit the database/endpoint.

The website already supports this facade and registration contract. No new UI deployment, migration, model route, global timeout change or extra website key is required by this preparation. Actual private configuration and live connectivity still must be checked at cutover.

## Defense day and rollback

Start and warm the validated Pod ahead of the presentation. Confirm quota, network and readiness; keep the foreground process running. Avoid model/provider/image changes immediately before presenting. Use permissioned photos and keep previously accepted outputs available as labeled evidence, not as fake live generations.

If Runpod fails, preserve its logs and existing request status. Do not automatically rerun an uncertain generation. To use Kaggle, deliberately stop the Runpod owner, wait for lease expiry, then use the preserved three cell `beautycore_kaggle_defense_backup_20261128.ipynb`, its exact inputs and reviewed environment. This preserved-setup companion corrects the mixed-phase checksum snapshot by verifying the approved six corrective Makeup destinations after installation. It keeps the earlier first two code cells and connection/lease protocol, and checks the accepted release and readiness without repeating the image batch. The original November 22 notebook is preserved; its previous connection verifier remains historical. Kaggle and Runpod share one website registry slot and are not simultaneously isolated backends. Switching providers loses process memory; start a fresh consultation. A shared Gemini key quota problem can affect both environments.

## Official references checked during preparation

- [Gemini model lifecycle](https://aistudio.google.com/docs/deprecations): the configured model has no announced shutdown date as of this preparation; account access and quota are separate.
- [Gemini model API changes](https://aistudio.google.com/docs/whats-new-gemini-3.6): existing request fields were reviewed; this preparation keeps the existing provider/API rather than migrating it.
- [Runpod storage persistence](https://docs.runpod.io/pods/storage/types).
- [Pinned Cloudflare release](https://github.com/cloudflare/cloudflared/releases/tag/2026.11.2).
