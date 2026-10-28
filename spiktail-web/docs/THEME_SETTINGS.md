# Account and theme settings

Apply the complete contents of `supabase/migrations/202610270002_theme_preferences.sql` in a **new Supabase SQL editor query**, after `202610270001_admin_tiers.sql` has already been applied. Back up the project first. Do not rerun earlier migrations. Deploy the frontend and server together after this migration succeeds. No new environment variables, DNS records, or owner assignment are needed. Startup checks fail closed if the migration is missing.

## Account settings

Profile → Account settings opens `/settings`, initially on Account settings. The sidebar switches between account and theme settings without leaving unsaved calendar changes behind. Browser back/forward navigation works. Name, password and account deletion retain their existing server checks; the permanent owner cannot delete the owner account. Theme selection remains available from the profile menu, and also has a compact selector in Theme settings.

## Custom themes (Pro)

Pro can store up to nine named themes, select them from the Custom section below Elements and Fantasy in the quick picker, or create/select/delete them in Theme settings. Primary choices reuse existing background surface families; secondary choices reuse existing theme accent colors. Names must be unique within the account, including built-in names and the legacy Grass name, ignoring capitalization, normalized Unicode variants, and extra whitespace. The editor and server reject collisions. Existing conflicting custom names receive an available numbered suffix on the next state read; IDs, colors, active selection and favorite references remain intact. That repair uses a revision-conditional update and never overwrites competing edits. No SQL migration is needed.

No new hex colors are generated, and dark background colors cannot be chosen as secondary accents. Neutral text and control borders retain the primary family's existing accessible values. There is one accent family and no third accent. Combinations that fail 4.5:1 accent contrast across any of the five surfaces are unavailable and rejected by the server.

The custom theme's secondary accent determines its default event color. Deleting the active custom theme selects Spiketail. Deletion removes that theme from the randomization favorites; if fewer than two remain, randomization uses all eligible themes. Calendar items and their existing colors are preserved. Custom themes remain stored during Free/Premium owner previews and display a Spiketail fallback, unless another eligible theme is deliberately selected.

## Event palettes

All tiers start with the nine Elements event colors. Premium/Pro can save any set of 1–18 existing colors; Restore default 9 removes the override. The active theme's default color is included once, added when absent from the chosen palette. Existing events retain their saved colors. A removed color is shown as a disabled ‘saved color’ option when editing that event, so an unchanged event remains valid, but the color cannot be newly selected until restored to the palette. Choosing a palette never recolors existing events. The final selected checkbox is disabled with a not-allowed cursor to prevent an empty palette. Eighteen colors is a small fixed list and needs no performance restriction.

## Randomization

Off by default. Free changes at local midnight. Premium/Pro can choose 24, 8, 4, 2, or 1 hours, aligned to the device's local midnight. Enabling or reconfiguring starts a new sequence and leaves the current theme in place until the next boundary. Manual theme changes do not disable randomization and last until the next scheduled boundary.

Each seeded cycle chooses nine distinct eligible themes, or all themes when the pool is smaller than nine, then reshuffles. Immediate repeats across cycle boundaries are avoided. Pro can choose any 2–27 favorites (all eighteen built-in themes plus up to nine custom themes). All favorites checkboxes start checked when using the full pool; the last two cannot be unchecked. ‘Use all themes’ also includes future custom themes automatically. Two-theme favorites alternate. Editing the pool changes the sequence. Free's disabled 24-hour selector explicitly explains that faster schedules require Premium or Pro.

Settings and the sequence seed/position sync privately with the account through the existing revision checks. Scheduling uses each device's local wall clock, so devices in different time zones may show different themes and save at different boundaries. A repeated daylight-saving hour is one wall-clock slot; skipped hours catch up. When the app is closed, no background worker runs: the next visit applies the current slot, skipping missed boundaries. While open, a lightweight 15-second check and focus/visibility checks catch boundaries. They make no extra request when no theme change is due. Automatic changes do not count as user activity for the 36-hour session timeout. Existing sync conflict handling protects simultaneous edits from being silently overwritten.

## Validation

Unit tests cover palette provenance/contrast, limits, input validation, deterministic shuffle cycles, local boundaries, manual overrides and tier filtering. API tests exercise tier restrictions and account isolation. PostgreSQL tests apply the migration and reject invalid custom references and excess themes. Browser tests cover settings navigation, persistence, the quick picker, custom event defaults, deletion, mobile overflow and midnight catch-up. Existing authentication and calendar tests remain in the suite.

## Calendar controls

Month view retains its previous/next month controls and adds Previous week / Next week to slide the six-week window seven days at a time. A visible range label identifies the window. Today, the date picker, and month navigation reset the weekly offset. Global Tasks uses a thicker SVG disclosure chevron. Disabled buttons, inputs and selects use the standard not-allowed cursor instead of a loading cursor.

These refinements require no migration beyond the existing theme-preferences migration above. Previously saved ten-color palettes and favorites remain valid. All tiers now use the visual quick theme picker, filtered to their eligible collections.
