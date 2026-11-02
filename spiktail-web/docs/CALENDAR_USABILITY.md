# Calendar interaction refinements

- Week view always has a right-aligned **+ Task** text action alongside **Daily tasks**. The lower **+ Task** button appears only when that date has no visible tasks. View-all links remain on their own line. Daily Agenda add actions retain their existing wording.
- **Day** always navigates to the device’s current date, including when already in Day view. Date-card and view-all actions still open the selected date.
- Event start/end controls accept typed 12-hour or 24-hour times alongside the existing native choices. Examples: `4:30 PM`, `16:30`, `1630`, `4pm`. Noon and midnight are also accepted. Invalid/incomplete text blocks Save and displays guidance on leaving the field. Enter commits a typed field without submitting the event. Saved state remains canonical `HH:mm` and uses existing server validation.
- The other time endpoint is unchanged while the range is valid. When crossed or made equal, it moves to preserve the current duration (one hour as fallback for an already-invalid range). Midnight wrapping uses **Ends next day** without changing the event date. Existing overnight rules and the explicit **11:59 PM (end of day)** choice remain supported.
- **Ends next day** has a label sized to its checkbox/text, so unused space across the editor is not a click target.
- Timeline cards align content at the top and grow as needed to keep text and bottom padding visible. Start positions and time labels remain accurate; very short/narrow cards can have a larger visual height than their duration. Titles use a two-line clamp; full title text remains available by editing or selecting/copying it.
- Event notes appear for durations **45 minutes or longer**, with the existing thirty-Unicode-character preview and ellipsis behavior.
- Event/task title text supports native selection and copy/paste. Dragging over text does not open its editor; single clicks and keyboard activation still edit. Clipboard work uses normal browser behavior, with no custom clipboard permission/API requirement and no new storage or server calls.

No database migration, environment variables, dependencies, or authentication changes are required. Tests cover pairing/overnight boundaries, typed-time validation, real drag selection and keyboard copy/paste, checkbox hit area, populated/empty Week cards, today navigation, and timeline padding on desktop/mobile.
