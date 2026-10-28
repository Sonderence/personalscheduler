# Tags

Premium supports five tags; Pro supports ten. Free accounts do not have tag creation or assignment. The existing owner preview controls can test all three tiers. Tags, assignments, and deletions sync through the existing authenticated, account-scoped calendar state with revision conflict protection.

## Use

- Create tags in **Account settings → Tags**, choosing a unique name of 1–12 characters and a color from the account’s event palette. Names ignore capitalization and extra spaces when checking duplicates. Multiple tags may use the same color.
- Select **No tag** (the default) or one tag when creating/editing an event or task. Click a task’s title to edit it. Tasks retain their normal text styling.
- Selecting an event tag defaults its event color to the tag color; the event color control can override it. Unassigning/deleting a tag does not change saved event colors.
- Open **Tags** in the profile menu to see future/ongoing events, incomplete dated tasks, and incomplete global tasks, grouped in that order. Recurring series appear once, with cadence and the next date. No task times are introduced.
- Each tag can have **30 active event/task records** assigned. Recurring series count once. Past events and completed tasks do not count and are hidden from the Tags page. Recurring series with a future occurrence/unfinished task still count once. Completing an item frees capacity; reopening it is blocked if that would exceed 30. Expired dated tasks disappear using the calendar’s existing retention rule, including while the Tags page is open.
- The Day view shows tag pills on events and tasks. Other calendar layouts are preserved.
- **Remove from tag** detaches an item without deleting it. Deleting an assigned tag requires confirmation and detaches all members, including recurring series, without deleting them or their completion history.

## Recurrence

A tag belongs to the entire recurring series, including when an occurrence is edited. Assigning a different tag defaults the series color (including saved occurrence overrides) to that tag’s color; users can override the event color afterward. Other event changes still use the existing occurrence/series scope choices. Removing a tag preserves colors. Splitting a series creates another stored record, so each active record counts toward capacity.

## Rollout

No new SQL migration, environment variables, secrets, or third-party services are required. Existing accounts need no data conversion: an absent tag registry means no tags. The optional registry and item references live in existing server-only `account_state` JSON. The Express save endpoint validates names, colors, references, the single-tag rule, capacity, and effective-tier limits. Existing account isolation, rate limits, session controls, and conditional revision saves also protect tags.

Lower-tier owner previews preserve saved tags/assignments. Free previews cannot create or assign tags. Premium previews with more than five retained tags cannot create more until below the limit. Leaving preview or signing in again restores the owner’s Pro access.

Run `npm.cmd run lint`, `npm.cmd test`, `npm.cmd run build`, and `npm.cmd run test:browser`. Tests cover server tier enforcement/isolation, registry and capacity validation, recurrence and retention, persistence without a migration, event color overrides, Day pills, deletion safety, mobile layout, and cross-device updates.

Active capacity uses the server clock interpreted in the device’s validated IANA time zone. State saves send the device time zone; a client-provided date cannot override the server clock. Past items can still be tagged when a tag has 30 active items.
