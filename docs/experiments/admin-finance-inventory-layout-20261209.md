# Admin Finance and Inventory layout, 9 December 2026

Implemented the requested layout improvements while keeping the existing theme authoritative. `beautycore/app/admin-workspaces.css` contains geometry and typography declarations only: no foreground, background, border color, button color, status color, opacity or shadow overrides. Selectors are limited to Finance and the administrator's Inventory workspace.

Finance now separates service sales / staff earnings / company share from actual receipts / outstanding balances. Additional totals and service counts remain in a labeled disclosure; all metrics remain in exports. Report filters use a responsive grid with 44px controls and an inclusive date-coverage row. Export actions stay together, monetary columns align to the right, and price/discount adjustments are in an optional disclosure. Existing navigation, fetches, applied filters, five-second refresh, calculations and report downloads are retained.

Inventory keeps summaries, section navigation, product filters and product actions together. Recent activity moves below the active section. Product identity, brand, code, available versus physical stock, status and row actions have consistent spacing and column widths. Stock history and report filters use the same field rhythm. Batch receipt / expiration filters and secondary consumption trends use labeled disclosures. Current batches, exact batch deductions and incident review remain visible. Forms have wider two-column desktop fields and one-column phone fields. Inventory dialogs retain their existing surfaces, are centered with bounded scrolling, lock background scrolling, contain keyboard focus, and return focus to the opening control. How this works stays inside the stock transaction dialog and preserves entered values when toggled.

## Validation

- TypeScript typecheck passed after component changes.
- All nine isolated commission database tests passed: completed assigned services earn 30% after discounts on completion date regardless of payment, receipt dates remain separate, edits recalculate the split, and retries do not duplicate commissions.
- All eight focused database-backed UI checks passed, exercising keyboard focus / help-input preservation, separate admin/aesthetician sessions, category creation and both expiration settings, product creation, receiving stock, configuring supplies, exact batch completion deductions, supplier / history / report navigation, read-only staff permissions, report filters and Excel export.
- A real headless Edge run used React markup captured from the isolated database-backed UI harness and compiled application styles. Finance reports, custom-date filters, balances, Inventory products, stock transactions and Add Product were checked at 1440, 1024, 768, 390 and 320 pixels: 30 cases passed. No page-wide overflow; controls fit; metric cards align; both dialogs center and fit the viewport. Computed foreground, background, all four border colors, outline, fill and stroke values matched the same markup with the new layout stylesheet disabled in all 30 cases.
- Browser checking caught and corrected a fixed-dialog containing-block issue and inherited sibling margin offset. Inventory's root no longer establishes size containment; fixed overlays have zero layout margin.
- Screenshot capture timed out in this environment. Browser evidence is computed-style / geometry validation of local fixtures, not production visual acceptance.

The broad UI harness initially exhausted process memory while formatting failed assertions involving full React DOM nodes. Assertions now report bounded descriptions, and its stale free-text batch selector was updated to the existing batch dropdown. The final rerun of the original UI test file passed all eight selected cases with a 2048 MB Node heap. Completion commission refreshed across isolated role sessions in 5.029 seconds; partial and final receipts retained one commission.

No migration, database reset, historical rewrite, business API / stock calculation, AI, model, training, or serving change is included. Production deployment is separate from source verification.

Reproduction from `beautycore/`:

```powershell
npm run typecheck
node --experimental-test-module-mocks --import tsx --test tests/commission-reports.test.ts
node --max-old-space-size=2048 --experimental-test-module-mocks --import tsx --test --test-name-pattern="inventory dialog keeps|inventory UI adds|inventory category form|inventory suppliers|financial preview|Finance balances|admin and aesthetician sessions|aesthetician reported-consumption" tests/business-ui.test.mjs
```

The 30 browser measurements are retained in [the browser results](admin-finance-inventory-layout-20261209-browser.json).
