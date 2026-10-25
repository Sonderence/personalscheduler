# Spiketail logo handoff

Implement the selected Sway tail logo using the assets in this folder. The selected orientation is **30 degrees counterclockwise from the original Sway** (the right-hand mark in the approved comparison). The user once called it clockwise, but the approved pictured mark and subsequent exact-angle edits establish counterclockwise. Rotation is baked into these assets: do not rotate again or mirror.

## Assets
- symbol.svg: transparent, themeable currentColor master, viewBox 0 0 256 256.
- symbol-mint.svg, symbol-dark.svg, symbol-light.svg: transparent fixed-color versions.
- icon-mint.svg, icon-dark.svg, icon-light.svg: rounded-square variants.
- icon-{color}-{size}.png: rounded-square previews/exports, 16 through 1024 pixels.
- symbol-mint-{size}.png: transparent mark, 256/512/1024.
- favicon.ico: 16/32/48-pixel mint icon; icon-mint.svg may also serve as SVG favicon.
- apple-touch-icon.png: opaque square 180-pixel export; OS handles rounding.
- pwa-192.png, pwa-512.png: square full-bleed exports with the symbol inside the central mask-safe region.
- site.webmanifest: icon metadata starter. Merge into the existing manifest; preserve existing app IDs, routes, scope and other application settings. Adjust icon paths to their installed location.
- SpiketailLogo.jsx: optional React mark and symbol-plus-live-text wordmark components. React 18+ useId. Adapt for the app framework instead of introducing a new dependency.

## Design and integration
Five rounded, separated tail segments. Preserve all paths, gaps, relative placement and aspect ratio. No head or wings. Keep the tagline separate: “Calm the daily buzz.”

Default palette: charcoal #131314, mint #A5D9BD, text #E5ECE7; panel #1A211C; secondary text #B0C3B7. The mark is one color and can use each theme's existing accent. For inline SVG, set CSS color. For an img loading symbol.svg, currentColor does not inherit from the parent; use a fixed-color export, inline SVG, or CSS mask.

The preview wordmark uses Segoe UI Bold / system sans, not custom outlined lettering. Use the app's existing typography if appropriate. Keep readable live text for the name, with a decorative mark beside it; provide an accessible name for symbol-only controls. Do not add redundant screen-reader labels.

Use the mark at 24px or larger where possible. 16px exports are included but need in-app favicon review. Maintain generous clear space; do not stretch to fill a box. SVG geometry includes internal padding, so adjust lockup spacing optically rather than cropping the artwork.

These are smoothed vector reconstructions of the approved raster concept, not the original generator's vector sources. They preserve the chosen silhouette and exact 30-degree rotation; small contour differences from the raster are expected. Review the supplied preview and actual browser rendering before release.

Update existing logo placements, favicon and install icons using the project's existing asset conventions. Avoid unrelated code changes. Check the active theme variants, dark/light contrast, header alignment, small icon legibility, and install manifest paths. No app or repository files were changed in the design chat.
