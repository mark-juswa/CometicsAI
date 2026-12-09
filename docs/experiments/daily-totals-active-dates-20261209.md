# Daily totals: recorded service dates only

The report previously generated a row for every calendar date in the selected period, producing long zero-filled tables and exports. The shared admin/aesthetician report now derives its sorted daily dates from the filtered completed-service and commission records.

Dates with no recorded services or earnings are omitted. Actual recorded free/zero-price services remain visible. Receipt-only dates are omitted from this service/earnings table; their payments remain in receipt history and summary totals. The explanatory report text makes this distinction explicit. Dates, selected filters, summary calculations, commission eligibility, source records and polling remain unchanged.

The shared Daily totals ReportTable uses the resulting API rows for on-screen preview, PDF, Excel and printing, so they all omit the same empty dates.

Validation: TypeScript passed; all ten isolated commission database tests passed, including cross-role date filtering, receipt-only and empty periods, actual zero-price services, and unchanged completion-date 30% calculations. The existing report preview/filter/Excel UI test passed. No migration, production data edit, inventory change, AI, model or training change.
