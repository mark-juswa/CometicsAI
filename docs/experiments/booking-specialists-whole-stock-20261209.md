# Booking specialist selection and whole stock units, 9 December 2026

## Implemented

The public staff endpoint and UI fixture now use the same `bookingStaff` loader. It resolves the actual catalog service ID/name to its specialty, filters active aestheticians accepting bookings, returns their specialties and ratings, and checks working hours and booking conflicts when an exact appointment time is selected. Admin directory access remains authenticated in the route. Responses are private/no-store. The UI clears stale options while loading and provides retry feedback for request failures plus a clear no-specialist state. Specialty assignments and work availability must exist; no staff qualifications or schedules are fabricated.

Reported consumption formerly used a 0.001 minimum and spinner step even for piece stock, which allowed tiny accidental deductions. Count-based units now default to 1 and increment by 1. The completion API checks integer quantities, and migration 0026 validates count quantities in the shared database unit conversion function, protecting batch receipt, requirements, stock movements and service consumption. Admin stock inputs follow the same unit-dependent step. Measured volume/mass retains existing decimal support.

Existing fractional stock records are preserved, with a notice directing staff to administrator physical-count reconciliation. The update does not guess whether a previous fractional deduction meant one full item and does not hide the discrepancy by rounding it. The existing adjustment workflow retains explanations and the original stock ledger.

## Validation

- Typecheck passed.
- 41 isolated booking, inventory and deployment tests passed, including all six specialties, inactive/unavailable staff, out-of-hours/occupied slots, whole piece input rejection, exact 100 minus 1 equals 99 in aggregate and batch balances, retry-safe completion, measured-unit conversions and repeat Render migration preservation.
- Four focused booking/consumption UI workflows passed. The consumption test verifies default quantity and step are both 1 for pieces, then verifies exact batch deduction and retry safety.
- One older UI fixture used a clock-dependent booking time which fell outside working hours in this environment; its scheduled time is now fixed for this test. No production schedule was changed.

No production data or account settings were read/changed, no historical stock was repaired automatically, and no AI/model/training changes were made. Render deployment is separate from Git publication.
