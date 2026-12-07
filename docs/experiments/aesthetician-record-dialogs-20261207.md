# Aesthetician client and appointment pop-ups

CONFIRMED user requests clickable cards opening pop-up details in both Aesthetician Clients and Appointments, replacing inline appointment expansion.

Clients now display as keyboard-accessible cards. A native modal shows existing email, assigned-booking counts, completed-service amounts, services and appointment history, derived solely from the aesthetician's existing assigned appointments. No broader client directory or additional private data is requested.

Appointments now display as clickable summary cards. Their native modal retains client/date/time/status, category, recorded amount, booking reference, saved look preview, service history, notes, completion/material reporting and status controls. Notification/hash targeting opens the correct modal and page, including after asynchronous record loading. Records remain selected across status refresh so completed service details stay available. Dialogs are keyed by record to isolate form state.

The shared dialog uses native modal focus containment and inert background behavior, locks background scrolling, supports Escape and a close button, restores focus to the trigger and prevents dismissal while a tracked save is busy. Mobile styling constrains the dialog to the viewport with scrolling content.

VERIFIED TypeScript typecheck, full Tailwind/PostCSS stylesheet compilation and diff whitespace checks pass. Four focused database-backed DOM workflow tests pass: saved-look booking/preview/completion; dashboard/product completion/review/performance; assigned-client search/privacy and modal dismissal/focus/filter preservation; notification deep link to a later appointment page and modal reopening. The client and deep-link tests were extended to assert the requested modal behavior. Initial combined validation hit a Node/WASM memory failure after two passing cases; after correcting premature React auto-focus and bounding the focus assertion, the focused pair and final combined 4/4 run pass.

No server API, database schema, role permissions, commissions, AI/preset resources or client/admin portal behavior changes. Render deployment and real desktop/mobile visual acceptance remain NEEDS VERIFICATION.
