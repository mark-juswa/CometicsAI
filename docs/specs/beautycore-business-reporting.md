# BeautyCore batch inventory, daily commissions and financial reports

Status: CONFIRMED user scope, 6 December 2026. Local implementation DONE. The user explicitly removed refund functionality; no refund workflow is included.

## Inventory and service completion

Products receive permanent unique `PROD-XXXX` codes. Every new receipt receives a distinct `BATCH-YYYYMMDD-XXXX` code. Sequence padding expands beyond four digits. Existing stock with unknown provenance stays in a legacy batch with no invented batch code, received date or expiry. Administrators assign verified physical batch details through Inventory Management.

Batch status and usable quantity are derived on the backend using Asia/Manila dates. Stock remains usable through its recorded expiration date. Expired quantities remain in physical stock history and are excluded from available quantities. No expiration sweep subtracts physical stock. The existing administrator inventory alert polls the live expiry/stock summary.

The existing Complete Service form accepts a product code or product selection, an exact batch code, actual quantity and compatible units. It shows expiry, status, availability and the combined remaining quantity for all entries against that batch. FEFO orders recommendations; it never substitutes a batch. Empty reported-only completion remains valid. Reusable equipment is never consumed. Expired-use incidents can be recorded for administrator review while the appointment remains open; administrators record their review and any physical correction separately.

Completion locks the appointment, products and selected batches, validates combined consumption, and commits status, aggregate stock, exact batch balances and immutable history together. Repeated completion is idempotent. Receipts, withdrawals, disposal, adjustments and linked corrections keep batch and aggregate stock aligned. Ambiguous manual movements require a batch selection. Selected batches must have sufficient stock even when the older equipment-shortage review policy is enabled.

Count-based units (`piece`, `pair`, `bottle`, `tube`, `pack`, `set`, `application`) require whole quantities. Selecting a count-based product in reported consumption defaults to 1; the input steps in whole units, and the API/database reject fractional quantities. Measured units (`ml`, `l`, `g`, `kg`) retain decimal precision and existing conversions. Migration 0026 installs validation only; existing stock and transaction records are not rounded or rewritten. Fractional historical count balances display a reconciliation notice and use the existing administrator stock-adjustment workflow for physical corrections.

## Daily earnings and finance

CONFIRMED clarification, 9 December 2026: every assigned, priced completed service earns the aesthetician 30% of the final amount after discounts, regardless of payment status. Earnings are dated by actual completion. PostgreSQL decimal arithmetic rounds each service's commission to two decimal places; company share is the remaining 70%. A unique appointment commission record prevents duplicates. Receipts never postpone, move or duplicate earned commission. Final price corrections recalculate the same record immediately. This supersedes the earlier full-payment eligibility rule.

Administrators can record original price, discount and reason. Pricing changes retain an audit record and cannot reduce the final price below existing receipts. No past discount is reconstructed from today's catalog prices.

Migration 0025 updates existing commission snapshots and creates missing commissions for completed services using actual completion dates. Previous snapshots changed by the date/eligibility rule are retained in `appointment_commission_rule_history`. Repeat application leaves matching commission records unchanged. Appointment records, receipts and inventory history remain intact. Undated historical services are reported explicitly and are not assigned fabricated daily dates.

Financial reporting uses separate date bases:

- Total completed service sales: actual service completion date, including unpaid final amounts.
- Staff commission and commissionable service sales: actual completion date, independent of payment.
- Payment collections: actual receipt date, including earlier/later service periods.
- Outstanding balance: remaining balance on completed services in the selected completion period.

Company service share is before business expenses and is not net profit. Receipt totals are not substituted for sales. Daily is the default; weekly, monthly and custom periods are available. Date boundaries use Asia/Manila. Admin views show every stylist, including zero-earning and inactive accounts, per-service details, daily totals, actual receipts and consolidated totals. Staff can retrieve and export only their own earnings. Staff and service-category filters are available; the financial view also filters payment status.

The financial response is generated by one SQL statement so its tables and totals share one database snapshot. Dashboard daily cards, Finance and Stylist reports use the same report API and calculations. Mutations and periodic visible-page refreshes reload the current records.

## Reports

Inventory reports include product/batch codes, physical/available/expired quantities grouped by unit, receiving/expiry dates and exact deduction history. Filters cover product name/code, batch code, category, batch status, receipt dates, expiry dates and consumption dates. Current stock is a current snapshot; consumption uses the selected history period.

Report controls stay within the existing Inventory, Finance and Stylist modules. Preview, PDF, XLSX and report-only printing use the selected records. PDFs contain the existing logo, readable tables, repeated table headers, peso symbols, pagination and generation details. XLSX files contain numeric amounts/quantities, date and currency styles, named sheets, column widths, frozen headers and filters. Strings are stored as text rather than spreadsheet formulas.

Product and batch APIs remain restricted to administrators and stylists. Product/batch mutations and company reports require administrator access. Customer appointment responses do not include internal product or batch codes. Refund functionality is excluded.

## Database application

Run from `beautycore/` with the existing database configured in `.env.local`. On an installation with the earlier business/lifecycle migrations already applied:

```powershell
npm.cmd run db:apply:inventory
npm.cmd run db:apply:product-batches
npm.cmd run db:apply:commissions
```

These install migrations 0014, 0022 and 0023 in order. The existing `db:apply:enhancements` command also includes these migrations after its earlier prerequisites. Use these explicit migration scripts instead of resetting or seeding an existing database. The batch upgrade fingerprints old values while allowing its new columns and missing metadata rows. No configured/live database was migrated during this implementation.

Verification and file inventory: [implementation evidence](../experiments/beautycore-business-enhancements-20261206.md).

## Admin layout refinement, 9 December 2026

Daily totals display only dates with filtered completed-service or earnings records; do not fill empty calendar dates. Apply this to both roles and preview/PDF/Excel/print. Preserve actual zero-price service records. Receipt-only dates remain in receipt history and payment totals, with explanatory text in the report.

Preserve the existing palette exactly. Group service sales, 30% aesthetician earnings and 70% company share separately from receipts and outstanding balances, with secondary totals and pricing adjustments in labeled disclosures. Use responsive filter grids, aligned controls and amounts, grouped exports, and locally scrollable tables. This presentation change retains the current authoritative rule: every assigned, priced completed service earns 30% of its final discounted amount on completion date regardless of payment status. Preserve reporting filters, refresh/reconnection behavior, exports and authorization. [Layout evidence](../experiments/admin-finance-inventory-layout-20261209.md).
