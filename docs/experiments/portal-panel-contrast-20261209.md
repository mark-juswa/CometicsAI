# Portal panel contrast and dialog positioning, 9 December 2026

## Change

User screenshots showed two combinations left over from older dark component styles: plum headings on dark availability/history headers, and pale text on ivory clickable earnings rows. The appointment and earnings dialog stylesheet also lacked explicit centering after Tailwind's reset cleared default margins.

The shared dashboard theme now pairs plum headers with ivory text, and light rows/detail cards with plum values and dark supporting text. The work availability expanded editor remains lavender with plum labels. Shared metrics, finance disclosures, inventory tabs, table metadata, and appointment hints use corresponding readable pairs. Shared appointment and earnings dialogs use `position: fixed`, `inset: 0`, `margin: auto`, constrained viewport height, and contained scrolling.

## Verification

- `npm run typecheck`: passed.
- Full application stylesheet compilation through PostCSS/Tailwind: passed.
- Local headless Edge with representative availability, earnings history, metric, and detail-dialog markup using actual compiled application styles: 12 rendered foreground/background pairs passed a minimum contrast ratio of 4.5:1 for each of client, admin, and aesthetician themes (36 checks).
- The same browser verified history dialog horizontal and vertical center within 2px at 1440x900 and 390x844.
- `git diff --check`: passed.

Local check artifacts are in `.tmp/panel-contrast-check.cjs`, `.tmp/panel-contrast-compiled.css`, and `.tmp/panel-contrast.html`. Earlier runs could not navigate local files; the completed check injects static HTML directly into the browser document. Screenshot capture stalled and was removed; no screenshot or production visual acceptance is claimed. There were no production account/database writes. Deployment remains separate from Git publication.
