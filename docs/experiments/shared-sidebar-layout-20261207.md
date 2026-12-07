# Matching the Admin sidebar across portals

CONFIRMED user requests the pictured Admin sidebar design for Aesthetician and Client portals.

Moved Admin's sidebar-specific sizing, brand typography, navigation spacing, avatar and account-footer presentation out of management-only CSS into the shared sidebar stylesheet, scoped to all portal themes. Existing shared dark-plum surfaces, selected link, hover/focus colors and champagne marker are retained. All three sidebars use the same Sidebar component and presentation; desktop rails and mobile drawers share the same contents. No client page layout or scrolling container changes.

Client links are grouped into Workspace (Dashboard, Appointments), AI Studios (Consultation and three studios), My Looks (saved looks and consultation history), and Settings (Profile). Aesthetician headings match Workspace, Salon, and Settings. Each portal keeps its role-specific destinations, title, account identity and sign-out handler. No route, permission, AI or business behavior changes.

TypeScript, complete stylesheet compilation and whitespace checks pass. Compared parsed link destinations against HEAD: all nine Client and six Aesthetician destinations are retained exactly. A temporary expanded DOM check did not finish and was discarded; the existing baseline navigation check passes unchanged. Browser visual acceptance remains NEEDS VERIFICATION after deployment.
