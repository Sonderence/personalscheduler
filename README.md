# Spiketail

![Spiketail. Calm the daily buzz. Your calendar and tasks, across your devices.](spiktail-web/docs/readme/spiketail-banner.svg)

Spiketail brings your calendar, daily tasks, and longer-term to-dos into one calm space. Plan the week, focus on today, and pick up where you left off on another device with your own private account.

**[Product overview](https://spiketailtasks.com/about)** · **[Beta sign in](https://spiketailtasks.com)** · [Take a look](#a-week-at-a-glance) · [Themes](#a-theme-for-your-mood) · [Documentation](#documentation)

> **Private beta — approved access required.**
> The live app is currently available by personal invitation. Your email must be on the approved list before you can sign up or sign in. Each account has its own calendar and tasks; an invitation does not grant access to anyone else’s data.

## A week at a glance

See events and daily tasks together, with a separate place for the things that do not need a date.

![Spiketail’s Week View in the default theme, showing fictional focus blocks, personal plans, daily tasks, and a Global Tasks card.](spiktail-web/docs/readme/week-view.png)

*Screenshots show the real interface with fictional sample data. No personal account data is shown.*

## Make room for your day

| Feature | What you can do |
| --- | --- |
| **Day, Week, and Month views** | Move between a focused timeline, the week’s schedule, and a month overview. Day View starts at 7 a.m., with earlier hours available by scrolling. |
| **Events that fit your plans** | Set times, colors, and descriptions. Schedule overnight events or use 11:59 p.m. as an end-of-day time. |
| **Repeating events** | Repeat daily, weekly, monthly, yearly, or on weekdays. Choose custom intervals, selected weekdays, and an ending date or occurrence count. Edit or delete one occurrence, that occurrence and following events, or the whole series. |
| **Daily and global tasks** | Keep dated tasks beside your schedule and undated tasks in the collapsible Global Tasks card. Tasks also support daily or weekly repetition. |
| **Completion history** | Review completed task actions from your profile menu, even after routine task cleanup. |
| **Your account, across devices** | Synchronize events, tasks, completion history, and theme preferences. Choose explicitly whether to import older data from your browser. |
| **Account controls** | Change your name or password, recover your username or password, and permanently delete your account with a typed confirmation. |

<details>
<summary><strong>Explore Day View</strong></summary>

The timeline keeps scheduled events in focus, while daily tasks and global tasks remain alongside it.

![Day View for a fictional Monday, with a morning focus block, design review, afternoon walk, and separate daily and global task cards.](spiktail-web/docs/readme/day-view.png)

</details>

<details>
<summary><strong>See custom repeating events</strong></summary>

Build a routine around the days you choose. For example, reserve focus time every Monday, Wednesday, and Friday for twelve occurrences.

<img src="spiktail-web/docs/readme/repeating-events.png" alt="The real event editor configured to repeat weekly on Monday, Wednesday, and Friday, ending after twelve occurrences." width="440">

</details>

## A theme for your mood

Choose from nine dark themes. Your preference follows your account, and new events default to the color associated with your current theme.

![Palette previews for Spiketail, Fire, Earth, Forest, Air, Metal, Ice, Water, and Thunder.](spiktail-web/docs/readme/themes.svg)

*Illustrated palette previews use the app’s actual colors. Spiketail is the default theme, formerly called Grass.*

| Theme | Character |
| --- | --- |
| **Spiketail** | Soft mint accents on a quiet charcoal and green foundation. |
| **Fire** | Bright red with orange accents and a deep, warm background. |
| **Earth** | Warm brown and sand tones against a muted dark background. |
| **Forest** | Deep greens with a bright lime accent. |
| **Air** | A lighter dark palette with soft lavender accents. |
| **Metal** | Navy-black surfaces with silver and gray accents. |
| **Ice** | Cool teal surfaces with a pale cyan accent. |
| **Water** | Blue-tinted dark surfaces with light blue accents. |
| **Thunder** | Almost-black purple with a yellow accent. |

Theme text and control colors are checked against WCAG AA contrast targets. That is a palette check, rather than a claim of a complete accessibility audit.

## Private sync, familiar on every device

Sign in with the same account on your computer and phone to access your saved calendar and tasks.

```mermaid
flowchart LR
    computer["Your computer"] <-->|"Private sync"| account["Your Spiketail account"]
    account <-->|"Private sync"| phone["Your phone"]
```

Spiketail checks for saved changes about every ten seconds and when you return to the page. If two devices edit the same saved version, the app asks you to resolve the conflict before overwriting it. Failed saves offer retry and download options.

An internet connection is needed for synchronization. Dates and times use your device’s local time; Spiketail currently does not connect to external calendar services.

## Joining the private beta

1. Have your email approved by the person who invited you.
2. Visit **[spiketailtasks.com](https://spiketailtasks.com)** and choose **Sign up**.
3. Enter your name, a unique username, your approved email twice, and a password twice.
4. Enter the confirmation code sent to your email.
5. Start planning. If you used an older browser-only version, choose whether to import its data.

Already have an account? Sign in with your username or email. Account approval is still required. The approved list is managed by the operator; there is no public invitation-request or approval-management screen.

Passwords require at least eight characters, a number, and a special character. Account sessions expire after 36 hours of inactivity, enforced by the server. Removing beta approval revokes account access without deleting the saved calendar.

## A few useful details

- **Daily task cleanup:** unfinished, non-repeating daily tasks clear after their day ends. Completed tasks stay associated with their original day; recurring tasks keep their completion records.
- **Global task cleanup:** completed global tasks clear after 24 hours. Completion history is retained separately.
- **Browser import:** import is optional. **Don’t Import** remembers your choice for the account and leaves the old browser data untouched.
- **Account deletion:** deleting an account removes its active synced data and sessions. Separately stored browser data and downloaded files remain on the device; provider backup and log retention is separate.

Read the [Privacy Policy](https://spiketailtasks.com/privacy) and [Terms of Use](https://spiketailtasks.com/terms) for details about the service.

## Documentation

This README introduces the product. Configuration and operational details live in the application documentation.

| Guide | Covers |
| --- | --- |
| [Setup and deployment](spiktail-web/SETUP.md) | Database migrations, server configuration, email delivery, local development, deployment, and verification. |
| [Event reminder setup](spiktail-web/REMINDERS.md) | Opt-in device, in-app, and email reminders; tier limits; scheduled delivery; and device verification. |
| [Private beta administration](spiktail-web/docs/PRIVATE_BETA.md) | Approving emails, removing access, and opening registration later. |
| [Policy review notes](spiktail-web/docs/POLICY_REVIEW.md) | Policy assumptions and details to review before public launch. |
| [README artwork](spiktail-web/docs/readme/README.md) | How the sample screenshots and theme previews are produced. |

The app uses **React and Vite**, a same-origin **Node/Express** server, **Supabase** for authentication and database storage, and **Resend** for account email delivery. The application source is in [`spiktail-web/`](spiktail-web/).

The approved list controls access to the live deployment. Running a separate copy of the source requires its own backend configuration and does not grant access to the live service or its users’ data.
