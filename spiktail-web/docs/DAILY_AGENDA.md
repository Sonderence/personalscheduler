# Daily agenda and quiet reminder

## Rollout

1. Back up the Supabase project.
2. After the existing five migrations, run the complete contents of `supabase/migrations/202610270003_daily_agenda.sql` in a **new SQL editor query**. Paste SQL contents, not the file path. Do not rerun older migrations.
3. Deploy the updated frontend and server together. Startup checks require the new table. There are no new secrets, environment variables, DNS changes, billing changes, or owner assignments.
4. Sign in as the owner and preview Premium or Pro. Other beta accounts remain Free. Test the banner during the eligible local window, then inspect Day view and Settings → Notifications & reminders. Admin controls show aggregate reminder totals, even in a Free owner preview.

## Product behavior

- Premium and Pro Day view keep the existing timeline and replace the two task sidebar cards with one collapsible Daily agenda. Free Day view keeps its existing cards. Week and Month keep the Global Tasks card in its original location.
- The agenda uses the selected calendar date. Earlier events remain in chronological order; overnight continuations are labeled. Events are informational here; the existing timeline still edits events.
- Counts include incomplete dated tasks occurring on that date plus incomplete global tasks, without duplication. Text says “events” and “tasks,” with no urgency language or task-duration estimates. Completed rows remain available to uncheck.
- Today’s tasks and Global tasks each have their summary above the list and a text-style add action beside the section title. The paid Day view agenda has a wider desktop sidebar; mobile stays full-width. The existing completion/history and x-delete handlers are reused, including existing repeating-task deletion behavior. No new deletion scope, task timing, or Undo behavior is introduced.
- The expanded/collapsed preference syncs with the account. The Reminder settings link opens the Notifications & reminders section directly.
- Week task headings say Daily tasks; the Day task heading says Today’s tasks. Task creation buttons retain Add daily task wording.

## Reminder banner

Automatic display is enabled by default for eligible accounts. A decorative accent dot disappears on banner hover without shifting content. It offers Review my day on the first eligible Week view entry from **4:00 AM inclusive to 6:00 PM exclusive**, in the device’s local time zone. Review opens **today’s** Day view; x dismisses the banner. Either is recorded independently of calendar revisions. The agenda itself is always available in Day view, including before 4 AM and after 6 PM.

A server-side unique account/date claim prevents simultaneous devices from both introducing the reminder. Refresh/relogin does not introduce the same date again. A reminder already introduced is not reintroduced even if the user leaves without clicking it. The claim occurs only after calendar loading succeeds; brief endpoint failures leave the calendar usable. A lost network response after a successful server claim may suppress the banner for that day, while the Day view agenda remains accessible.

Early and late visits, Day view, and Month view do not claim a reminder. The banner renders only in Week view. Foreground/focus entry can introduce it later during the eligible window; a timer never opens a new banner over ongoing work. Open dialogs/editors suppress claiming until a later eligible entry. Banner status polls only while a banner is present, and does not renew the 36-hour inactivity session. Claims, preference changes and actions enforce tier access on the server. Device-local dates are derived from a validated time zone and server time; switching time zones can change which local date applies, but any given date can be claimed only once per account.

Settings → Notifications & reminders → Show daily agenda reminder banner turns off only automatic display, preserving Day view access and collapse preferences. Free cannot change paid agenda preferences; owner previews can retain saved settings unchanged.

## Owner totals and privacy

Admin controls report accounts with actual Premium/Pro access, enabled/disabled banner preferences, and introduced/reviewed/dismissed reminder dates in the last 30 days. Current tier previews do not change actual eligibility counts. Default-on is not treated as evidence of engagement. Counts of review/dismiss actions do not measure every manual agenda visit or task completion.

The separate private table contains only account ID, local date, and reminder status. No task titles or event descriptions are copied into metrics. RLS and grants block browser roles; account deletion cascades these records. Records older than 90 days are pruned for an account when it next claims a reminder, or globally when the owner refreshes metrics. This is opportunistic cleanup, not a scheduled deletion guarantee for inactive accounts. The privacy policy describes this first-party feature tracking. There is no third-party analytics integration.

## Verification

Automated checks cover local time/DST boundaries, selected-date counts and chronology, settings validation, access control, inactivity behavior, account isolation, atomic database claims, privacy permissions, preference totals and deletion cascades. Browser checks cover the banner, selected-day navigation, completion/history, deletion, collapse persistence, cross-device dismissal, disabling only the reminder, Free layouts, failed loading, active editors, and mobile overflow. Screenshots use fictional sample data.
