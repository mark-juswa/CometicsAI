# Portal CSS conflict correction

The user's four screenshots show regressions following the management UI refinement: mixed light/dark sidebar colors, a tinted rectangular Finance header, search icons overlapping text, and an oversized round pricing-filter reset button.

Inspected causes: legacy `aside.fixed` and sidebar text rules use `!important` and outrank the new management rail; the legacy workspace hero selector outranks the new header; the generic input selector accumulated specificity through three `:not()` clauses and overrode icon padding. The pricing editor retained its older pill control styling.

Corrections: exclude management portals from legacy dark navigation and tinted hero rules, remove residual header borders, lower generic input specificity with `:where()`, restore icon padding for promotion searches and utility-padded searches, center search icons, and align pricing filter controls at 42px with 8px corners. Client portals retain their legacy selectors and behavior.

VERIFIED TypeScript typecheck, complete Tailwind/PostCSS stylesheet compilation, and diff whitespace checks pass. No logic or database change. Live browser visual verification remains NEEDS VERIFICATION until deployment of the correction.
