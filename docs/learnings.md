# Workflow Learnings

## Missing attachment availability check — 2026-11-09

- **Source:** Current workflow-retrospective task; initial online attachment check
  used two transaction UUIDs already represented by destination files. The check
  was corrected after comparing the seven missing-file rows from the source sheet.
- **Context:** Investigating whether missing exported attachments were still
  available on active source transactions.
- **Cause hypothesis:** The API lookup was started from manually selected UUIDs
  instead of a generated missing-ID set joined to the source transaction rows.
- **Action:** Build the missing UUID set from the source and destination reconciliation,
  assert its count and transaction descriptions, then query exactly those IDs.
- **Status:** Applied to this task. All seven missing IDs were confirmed online
  as active with zero attachments. No downloads were available.
- **Validation:** Compared seven queried UUIDs and descriptions with the seven
  missing-image records; the final counts matched exactly.
- **Next verification:** On the next missing-attachment investigation, check
  that the queried ID set equals the reconciled missing-image set before making
  availability claims.
