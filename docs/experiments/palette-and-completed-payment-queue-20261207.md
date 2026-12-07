# Portal palette restoration and completed-service payment queue

## Restored colors

CONFIRMED user requests returning the portals to their previous colors. Restored the original dark plum navigation (#2e1036 / #35113b), lavender workspace (#f3ebf6), ivory surfaces (#faf8f5) and champagne button borders. Existing readable link/button foreground pairings remain; the white sidebar and neutral-gray workspace introduced by the management refinement are removed. Layout improvements, dialogs, payment features and workflows remain.

VERIFIED complete stylesheet compilation and TypeScript checks pass. Real browser visual acceptance remains NEEDS VERIFICATION after deployment.

## Awaiting Payment eligibility

CONFIRMED user clarifies that Awaiting Payment means services marked completed by the aestheticians. The read query now requires `appointments.status='completed'` in addition to a confirmed price and outstanding balance. This applies to results, count, summary, search and paging. Pending, confirmed, in-progress, cancelled and no-show appointments are excluded. Payments Received retains actual receipts. User-facing descriptions match the corrected policy, superseding the broader queue definition in the original implementation evidence.

VERIFIED isolated PostgreSQL test: no queue entries for the five non-completed states; assigned aesthetician completion adds exactly one 100-peso service; a 40-peso receipt leaves 60 outstanding; final payment clears the queue and produces a 30-peso commission. The test is included in `test:business`. The database-backed DOM test was updated to the new policy, but its run exhausted Node/WASM memory before completing; no passing DOM result is claimed for that run. TypeScript and diff checks pass. No production records or schema changes.
