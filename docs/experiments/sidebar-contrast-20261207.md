# Shared portal navigation contrast

The user reports white navigation text disappearing on a light highlight and requests applying the correction everywhere.

The shared Sidebar now uses a named link class rather than independently inherited utility text/background classes. Its final stylesheet pairs both colors for default, hover, focus, selected and selected-hover states. Selected links use white on plum; hovered inactive links use dark plum on lavender. Icons inherit the same foreground. A champagne marker and keyboard focus outline retain non-text state cues. The same component and rules serve Admin, Aesthetician and Client desktop rails and mobile drawers. Conflicting management navigation overrides are removed.

VERIFIED TypeScript typecheck and CSS parsing pass. Calculated sRGB foreground/background contrast ratios: selected 13.15:1; hover 12.33:1; selected-hover 9.42:1; management normal 8.03:1; client normal 12.76:1. Diff whitespace check passes. Live browser appearance remains NEEDS VERIFICATION after deployment. No preset, AI or business behavior changes.
