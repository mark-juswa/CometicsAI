# Completed-service commissions, 9 December 2026

The user's latest clarification replaces the previous full-payment rule. Every completed service with an assigned aesthetician and a final price earns 30% of that final discounted amount on its actual completion date. This record supersedes the earlier daily-commission-basis explanation and pending-payment estimates.

Migration 0025 replaces the existing commission refresh function, retaining appointment uniqueness and numeric currency calculations. Existing appointment/payment triggers use this function. Matching records are unchanged on repeated calls, so later receipts neither move nor duplicate commission. Price and assignment corrections recalculate the same record. Undated legacy records remain undated and are reported explicitly.

Existing derived records are reconciled. Previous snapshots whose date or eligibility changes are copied to `appointment_commission_rule_history` before the update. Appointment rows, receipts, inventory and stock history are preserved. The existing Render prebuild commission step runs 0023 followed by 0025 in the same guarded transaction, including on subsequent deploys. No production migration was run locally.

Both admin and aesthetician reports now filter and group completed service sales and commission by the same completion date, preserve payment-status filters, show actual payment status in service transactions, and retain actual receipt dates. The paid-eligible daily column and obsolete pending-payment estimate are removed. Preview/PDF/Excel/print share these corrected records and text.

## Local evidence

- BeautyCore typecheck passed.
- Nine isolated commission tests passed: role access, every completed service regardless of payment, per-service 30/70 rounding, discounts, payment timing, corrected pricing, excluded incomplete/unpriced/unassigned records, and repeatable historical upgrade with original snapshots preserved.
- Four migration preservation/rollback tests passed.
- Two Render migration/deployment checks passed, including repeat installation with preserved stock.
- Two UI/report/export/session tests passed. Two role sessions showed commission after service completion in 5.048 seconds; partial and final receipts then retained exactly one unchanged commission record.
- Regression fixtures now reproduce the user's expected completed-sales/earnings pairs: 948/284.40 on Dec 1, 298/89.40 on Dec 3, zero/zero on Dec 8, and 1150/345 on Dec 9. Total completed sales 2396 give commission 718.80.

No live deployment, production-account data query, stock reset, AI implementation, model or training changes occurred.
