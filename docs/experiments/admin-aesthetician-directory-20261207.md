# Admin Aestheticians directory refinement

CONFIRMED user requests improving the Aestheticians section UI in Admin. Retained the currently restored plum/lavender/ivory palette.

Team directory is now the default view, with separate Commissions and Client feedback sections. The full commission report and ratings gallery no longer precede the roster. Existing feedback loading supplies card rating summaries while the gallery is hidden, retaining its original refresh behavior.

Replaced the wide eight-column table with responsive staff cards. Each card groups name/contact, work availability/account state, specialties, rating/review count, day/month/year service values and selected-period completion counts. Explicit Services, Ratings and Edit buttons open the existing dialogs. Existing Add aesthetician, search, work-status/date filters, sort, clear and refresh controls remain; filter labels are visible. The selected reporting period remains above the summary figures. Removed the stale claim that commissions are not configured and clarified that historical service value differs from 30% commission.

VERIFIED TypeScript, full Tailwind/PostCSS compilation and whitespace checks pass. Two database-backed DOM workflows pass: roster day/month/year values, edit/save/add dialog behavior, search reset and switching all three views; opening a staff member's completed-service history and filtering it. No API, role permissions, earnings calculation, database, preset or generation changes. Real desktop/mobile visual acceptance and Render deployment remain NEEDS VERIFICATION.
