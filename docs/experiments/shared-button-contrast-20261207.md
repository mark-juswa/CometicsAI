# System-wide button contrast

CONFIRMED user requests readable buttons in normal and hovered states throughout the system.

Added a shared button color contract for native buttons, button/tab roles, input actions and existing button-style links across public pages and all portals. Foreground and background states are paired. Primary actions use white on plum, secondary actions dark plum on a light neutral, destructive actions white on burgundy, selection controls dark text on lavender, and disabled controls readable muted text on gray. Hover and keyboard focus use matching foreground/background pairs. Nested light utility labels/icons inherit their action's foreground. Background gradients and opacity fading on controls no longer interfere with contrast; child preview images and swatches are untouched.

The stylesheet participates in the existing first `form-controls` cascade layer. Its important color properties override legacy important utility rules consistently. Selection colors stay light to support cards containing their own preview panels. Existing shared sidebar-link colors remain separate. No layout, handlers, permission, API, preset, model or database changes.

VERIFIED TypeScript typecheck, complete Tailwind/PostCSS stylesheet compilation and diff whitespace checks pass. Calculated foreground/background ratios: secondary 12.17:1; secondary hover 12.27:1; primary 13.15:1; primary hover 9.42:1; destructive 7.41:1; destructive hover 9.96:1; disabled 5.29:1; selected 11.75:1; selected hover 10.42:1. These validate the specified color pairs; live browser visual acceptance remains NEEDS VERIFICATION after deployment.
