# Report and inventory deployment repair

The user supplied screenshots of financial report, commission report, and inventory request failures after publication. The screenshot URL and underlying database error are UNKNOWN. No live database configuration is available in this checkout.

VERIFIED deployment defect: Render runs `npm run build`, but its prebuild installed only promotions, client registration, booking messages, and email verification. The new business endpoints require batch and commission schema that was previously available only through explicit migration commands.

The prebuild now runs the existing preservation-checked inventory (0014), batch (0022), and commission (0023) scripts in that order. Each accepts `--render-build` only when `RENDER=true`; other environments skip without connecting. Explicit `--apply` remains supported. Every script retains its existing transaction and preservation checks, and a failure stops the build. No reset or seed command is added.

Validation: `node --experimental-test-module-mocks --import tsx --test tests/business-deployment.test.mjs` passed 2/2 tests. The test executes the actual three scripts against an isolated PGlite database representing the earlier schema, verifies existing stock is preserved, verifies new report tables and product/batch metadata exist, then repeats all three scripts successfully. A separate subprocess test verifies non-Render builds skip without a usable database URL. `npm run typecheck` passed. The new tests are included in `test:business`.

The earlier business suite and report query tests remain unchanged. No live database migration, Render release, or browser acceptance is claimed. A Render deployment of this repair is necessary for its prebuild to upgrade that environment. Local database setup still uses the explicit migration commands in the reporting spec.
