# Finance Payments & Balances

CONFIRMED user requests an easily navigated section for services awaiting payment and payments received. Named it Payments & Balances in Admin Finance, with a prominent header shortcut and direct URL `/admin/finance#payments`.

Awaiting Payment lists priced, non-cancelled appointments across all dates whose recorded receipts do not cover the price. It shows client/service/aesthetician, scheduled date and status, price, amount received and balance, with search, unpaid/partial filters, pagination, total outstanding matching the filters, and refresh. Unpriced/cancelled/free/fully paid services are excluded; a link points to Appointments for missing prices.

Record payment opens a modal using the existing client payment endpoint, transaction and idempotency mechanism. The admin enters a whole-peso amount, method and optional reference, and must confirm receipt verification. A save updates the queue and emits the existing business-updated event. Payments Received uses the existing receipt report. Payment does not itself complete a service or grant commission before eligibility.

Added an admin-only read endpoint `/api/admin/payment-balances`, using parameterized queries and one snapshot for filtered rows/count/balance. No database migration, new payment mutation, bank integration or permission expansion.

VERIFIED TypeScript typecheck and diff whitespace checks. Three database-backed DOM workflows pass: existing client-history receipt entry; Finance section navigation; new queue with partial/final receipts, matching balances, received receipts, exclusion of cancelled/unpriced/free services, rejection of anonymous/client/aesthetician access, and preservation of confirmed service status with no premature commissions. No live payments were recorded. Render deployment and real browser/mobile visual acceptance remain NEEDS VERIFICATION.
