# Public interactive preview

The About page links to **Try Spiketail** at `/try`. This page requires no account or approval. It reuses the Free calendar/task interface, including the nine Elements themes, theme preferences, recurrence, and temporary completion history. Paid features and account actions are unavailable. The page explains that this is a limited preview of the full experience; it is not labeled a beta or test build.

Each page load creates fresh fictional sample events/tasks using the visitor's local date. All edits and preferences live only in React memory. The preview never reads browser calendar data, writes local/session storage, calls account/sync APIs, imports data, or changes signed-in account data. Refreshing or closing the tab discards changes; two tabs are independent. **Explore → Reset preview** restores the samples after confirmation.

This is a public shareable link, not an access-control mechanism. Typing or forwarding the URL also works. `noindex, follow` metadata and an `X-Robots-Tag` header on the production route request search engines not to index it; these do not enforce secrecy. Real accounts, their private data, and approved-email access remain behind the existing authentication/API boundary.

No database migration or environment changes are required. The normal production build creates `dist/try/index.html`; the Express server serves it for `/try` and `/try/`. The existing deployment steps apply.

Tests cover entry from About, direct/trailing-slash navigation, no authentication/API requests, unchanged browser storage, memory-only changes, refresh/reset behavior, independent tabs, recurring event edits, task completion/deletion, Free-only settings/themes, keyboard dialogs, and mobile layouts.
