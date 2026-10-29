# Task labels and carryover

Add-task buttons read **+ Task** on the Week view, Free Day view and Global Tasks card. The paid Daily Agenda keeps **+ Add daily task** and **+ Add global task**. Task dialogs identify the operation and scope: Add/Edit daily task or Add/Edit global task. Task titles open the editor on every tier, including the public Free preview.

An incomplete task stays on its scheduled date:

| Task scheduled Monday | Display |
| --- | --- |
| Monday | Normal task, no dot |
| Tuesday, starting at local midnight | Yellow dot |
| Wednesday, starting at local midnight | Red dot |
| Thursday, starting at local midnight | Unfinished task removed |

These are local calendar-day boundaries, including DST changes; the original creation timestamp is not used. Active calendar views update at midnight, and reopening the app applies cleanup. Completed dated tasks remain on their original dates without dots. Global tasks have no dated carryover dot; their existing completed-task cleanup remains 24 elapsed hours. Past dated tasks remain excluded from the Tags page and active tag capacity, consistent with the existing Tags rules.

For an overdue incomplete task, the editor offers **Move to today**. Select it and then **Save** to apply; Cancel leaves the task unchanged. A one-off task keeps its ID, content, tag and completion history. A repeating occurrence becomes a one-off task for today and its original date is recorded in the parent task's optional `skippedDates` array. Future cadence, other occurrences and completion history are preserved; moving never records a false completion. The series remains stored while expired unfinished occurrences disappear from the views.

The server validates skipped dates and the existing account/data/tier/tag limits still apply. A move that exceeds those limits fails without partially applying the move. No SQL migration or environment changes are required; this optional metadata syncs in the existing private account-state JSON with revision conflict protection.

In an owner Free preview with previously saved paid tags, a newly detached repeating occurrence has no tag, as explained in the editor. The original series retains its tag. Premium/Pro moves keep the selected tag.
