# README artwork

The repository’s main README uses the approved Sway mark and real local app captures with fictional sample data. No screenshots are taken from a signed-in live account. Palette previews are illustrations derived from `src/account.css`; they are not app screenshots. The supplied logo paths retain their original spacing and baked-in orientation.

To regenerate from `spiktail-web`, install the project dependencies and Playwright Chromium, then start the preview in one terminal:

```powershell
npm.cmd run dev -- --host 127.0.0.1 --port 5174 --strictPort
```

In a second terminal in the same folder:

```powershell
node scripts/readme-visuals.mjs
```

The script supplies every API response locally, uses the fictional account “Alex,” and fixes the date to October 26, 2026 in America/Chicago. It does not read `.env`, use real credentials, send mail, or access the production app. No backend or Supabase connection is needed. Keep the generated SVG and PNG files in this directory committed with README updates so GitHub renders them without external image hosting.
