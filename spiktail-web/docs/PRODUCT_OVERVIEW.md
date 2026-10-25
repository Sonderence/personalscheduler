# Public product overview

The product overview lives at **https://spiketailtasks.com/about** after this change is merged and Render finishes deployment. The app's existing `/` route remains the beta sign-in/calendar route. `/about` and `/about/` render without mounting the authenticated shell or making API requests. The sign-in screen links to the overview. Approval rules, sessions, and private data APIs are unchanged.

The page includes a product introduction, sample-data screenshots, feature and theme previews, project scope, engineering decisions, and a short stack overview. It describes the independent project's scope rather than inventing employment history, user counts, revenue, performance metrics, or a public signup offer. The repository stays private. There is no contact or copyright footer.

Edit `src/About.jsx` for copy and `src/about.css` for layout. Screenshots and theme previews are reused from `docs/readme/`; see that folder's README for their fictional-data capture workflow. The Week View image opens at full size for closer inspection on smaller screens.

`npm run build` builds Vite, then runs `scripts/build-about.mjs`. This creates `dist/about/index.html` with a title, description, canonical link, and Open Graph/social metadata in the initial response. It also copies the existing sample Week View screenshot to a stable social-preview URL. The Node server explicitly serves the generated overview HTML for `/about` and `/about/`; other pages use the usual SPA entry. Metadata identifies the production domain and must be updated in the build script if that domain changes. The page itself requires JavaScript, like the rest of the React app.

Render's existing `npm ci --include=dev && npm run build` and `npm start` commands support this automatically. No database migration, environment variable, DNS update, or repository visibility change is needed. The build and server changes should deploy together; a missing generated overview file indicates an old or incomplete build. Share previews are controlled by receiving platforms and may take time to refresh their cached metadata.

Browser checks cover anonymous access without API calls, images loading, 320/390/1440-pixel layouts without horizontal overflow, the Day View disclosure, legal navigation, keyboard skip navigation, and return to gated beta sign-in. Existing account tests continue to cover approved access and private-data behavior.
