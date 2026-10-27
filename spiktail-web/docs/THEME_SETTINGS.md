# Account and theme settings

Apply the complete contents of `supabase/migrations/202610270002_theme_preferences.sql` in a **new Supabase SQL editor query**, after `202610270001_admin_tiers.sql` has already been applied. Back up the project first. Do not rerun earlier migrations. Deploy the frontend and server together after this migration succeeds. No new environment variables, DNS records, or owner assignment are needed. Startup checks fail closed if the migration is missing.

## Account settings

Profile → Account settings opens `/settings`, initially on Account settings. The sidebar switches between account and theme settings without leaving unsaved calendar changes behind. Browser back/forward navigation works. Name, password and account deletion retain their existing server checks; the permanent owner cannot delete the owner account. Theme selection remains available from the profile menu, and also has a compact selector in Theme settings.

## Custom themes (Pro)

Pro can store up to nine named themes, select them from the Custom section below Elements and Fantasy in the quick picker, or create/select/delete them in Theme settings. Primary choices reuse existing background surface families; secondary choices reuse existing theme accent colors. No new hex colors are generated, and dark background colors cannot be chosen as secondary accents. Neutral text and control borders retain the primary family's existing accessible values. There is one accent family and no third accent. Combinations that fail 4.5:1 accent contrast across any of the five surfaces are unavailable and rejected by the server.

The custom theme's secondary accent determines its default event color. Deleting the active custom theme selects Spiketail. Deletion removes that theme from the randomization favorites; if fewer than two remain, randomization uses all eligible themes. Calendar items and their existing colors are preserved. Custom themes remain stored during Free/Premium owner previews and display a Spiketail fallback, unless another eligible theme is deliberately selected.

## Event palettes

Free has the nine Elements event colors. Premium/Pro default to **all eleven** Elements + Gold (Griffin) + Clay (Golem), as approved during implementation. A personalized palette must contain exactly ten existing event colors; Restore default 11 removes the override. The active theme's color is included once in the event selector, added when absent from the chosen palette. Existing events retain their saved colors, including colors outside today's palette; editing one exposes that saved color. This means a default palette can show twelve colors when a Fantasy/custom theme's default lies outside its eleven colors, and a personalized palette can show eleven when its default is absent. Choosing a palette never recolors existing events.

## Randomization

Off by default. Free changes at local midnight. Premium/Pro can choose 24, 8, 4, 2, or 1 hours, aligned to the device's local midnight. Enabling or reconfiguring starts a new sequence and leaves the current theme in place until the next boundary. Manual theme changes do not disable randomization and last until the next scheduled boundary.

Each seeded shuffled bag uses every eligible theme before repeating, with a new shuffle on the next bag and no immediate boundary repeat. Free therefore uses nine themes; Premium uses eighteen; Pro includes its custom themes. Pro may restrict the pool to 2–10 favorites, which all appear before repeating. Two-theme favorites alternate. Editing the pool changes the sequence. This resolves the requested ten-theme minimum for pools smaller than ten by exhausting the available pool.

Settings and the sequence seed/position sync privately with the account through the existing revision checks. Scheduling uses each device's local wall clock, so devices in different time zones may show different themes and save at different boundaries. A repeated daylight-saving hour is one wall-clock slot; skipped hours catch up. When the app is closed, no background worker runs: the next visit applies the current slot, skipping missed boundaries. While open, a lightweight 15-second check and focus/visibility checks catch boundaries. They make no extra request when no theme change is due. Automatic changes do not count as user activity for the 36-hour session timeout. Existing sync conflict handling protects simultaneous edits from being silently overwritten.

## Validation

Unit tests cover palette provenance/contrast, limits, input validation, deterministic shuffle cycles, local boundaries, manual overrides and tier filtering. API tests exercise tier restrictions and account isolation. PostgreSQL tests apply the migration and reject invalid custom references and excess themes. Browser tests cover settings navigation, persistence, the quick picker, custom event defaults, deletion, mobile overflow and midnight catch-up. Existing authentication and calendar tests remain in the suite.
