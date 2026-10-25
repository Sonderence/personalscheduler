# Approved Spiketail identity

Assets come from the supplied `spiketail-logo-kit.zip`; see HANDOFF.md for the designer's notes.
The approved Sway mark's 30° counterclockwise orientation is already baked into the five paths.
Do not add transforms, crop the viewBox, mirror, or alter the paths/gaps.

`src/SpiketailLogo.jsx` uses the kit's React component with only its color variables adapted:
the mark uses the active `--accent`, and the live wordmark inherits the existing brand text color.
The header and every account/recovery screen use this shared lockup with a 36px mark and unchanged wordmark size.
The mark is decorative next to the readable name. A standalone meaningful mark can use the
component's `title` prop, which creates a unique accessible title via React useId.

`public/brand/symbol.svg` is the unmodified currentColor master for future inline use.
An external image cannot inherit currentColor; use the included fixed-color exports for img tags.
The SVG/ICO favicon and Apple/install PNGs are the kit's original exports, copied without alterations.
Install and browser icons deliberately retain the approved mint palette across themes.
The new root manifest describes the existing `/` app; it does not introduce offline caching or a service worker.
