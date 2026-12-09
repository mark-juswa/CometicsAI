# Portal actions and applied filters — in progress

Local changes introduce a shared draft/applied filter controller across product and ledger lists, payment balances/receipts, daily services, performance, appointment/client lists, saved looks, service menus, offers and rating lists. Apply, Enter, Reset and pending-edit feedback reuse existing button styles. No stylesheet or color values changed.

Completion preserves entered products when reopening or retrying inventory loading, exposes inventory retry, emits appointment refresh after confirmed completion, and distinguishes a failed list refresh from a failed save. Reconnect refresh is enabled for appointment views. Existing transaction/commission backend remains unchanged.

Verified locally: TypeScript check; two integration tests (service start/stop/completion and reported exact-batch consumption); shared filter test (draft isolation, Apply, Enter, invalid range, Reset). These are local fixtures, not production verification. A local Turbopack build stopped on an existing Windows junction under `.next`; a webpack build stopped because this restricted environment could not reach Google Fonts. Neither failure establishes a source compilation error or a successful production build.

Remaining: complete audit of all buttons, client cancellation failure feedback, remaining admin appointment/team/security and inventory-report filter workflows, export consistency during loading, broader integration checks including existing tests expecting immediate filtering. This is not a completed all-portals audit or a deployed release.
