# Daily commission basis, 9 December 2026

The reported screenshot compares completed sales (completion date) against earned commissions (eligibility date after full payment). This allowed rows such as completed sales of 948 with commission of 89.40, and completed sales of zero with commission of 195. The database's 30% calculation is correct; the commission base was missing from the table.

The shared daily table now includes paid eligible sales next to earned commission, labels the rate as 30%, and explains the date basis. PDF, Excel and print use the same daily columns, and export metadata includes the explanation. No commission snapshots, timestamps, payments, or stock records are rewritten.

Regression fixtures reproduce the screenshot for both admin and aesthetician:

| Date | Completed sales | Paid eligible sales | Earned commission |
| --- | ---: | ---: | ---: |
| Dec 1 | 948.00 | 298.00 | 89.40 |
| Dec 8 | 0.00 | 650.00 | 195.00 |
| Dec 9 | 1150.00 | 298.00 | 89.40 |

The fixture includes unpaid and partially paid Dec 9 services, both ineligible for actual commission. Their service total remains in completed sales. The partial-payment estimate remains informational.

Validation: BeautyCore typecheck and all nine isolated PGlite commission report tests passed. The focused financial preview/export UI test also checks the eligible base and 30% columns in admin and aesthetician reports. Live production data was not queried or changed.
