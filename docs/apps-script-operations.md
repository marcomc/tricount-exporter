# Google Apps Script operations

## Table of Contents

- [Trigger behavior](#trigger-behavior)
- [Manual run](#manual-run)
- [Export audit log](#export-audit-log)
- [Success notifications](#success-notifications)
- [Failure notifications](#failure-notifications)
- [Failures and retries](#failures-and-retries)
- [Security boundary](#security-boundary)

## Trigger behavior

The installed trigger runs every 12 hours by default. It takes a script lock, scans the
configured bounded Gmail query, validates each candidate URL, fetches each new
Tricount registry, then writes raw JSON and attachments to Drive.

An already processed `(Gmail message ID, public share key)` pair is skipped.
The durable processed-record list retains the newest 1,000 records. Each
successful export is checkpointed before notification and Gmail finalization.
The run stops starting new work before its runtime limit, leaving incomplete
threads for the next run. An in-flight HTTP request cannot be interrupted by
the script's deadline.
The corresponding Gmail thread receives the configured processed label only
when every message in the thread was scanned and every detected Tricount URL
was exported or already known. Messages outside the configured date and subject
checks, or without a valid Tricount share URL, do not consume the target, so
they cannot starve later invitations. The target prevents the next thread from
starting. Share, attachment and runtime limits can pause a thread until the
next run.
The script preserves every message's existing read state. With the default
configuration it then archives the thread, so it leaves Inbox and remains
available through the processed label.

## Manual run

Open the standalone `Tricount-Exporter` Apps Script project and run
`runThreeCountExporter`. This uses the same lock and idempotency state as the
12-hour trigger.

Use `getThreeCountSetupStatus` or `validateThreeCountExporterInstallation` for
a read-only setup check.

## Export audit log

The selected output root contains `tricount-exporter-import-log.csv`. If that
name already belongs to another file, the automation uses the first available
numbered name such as `tricount-exporter-import-log-2.csv`; it reuses only a
file with the exact managed CSV header. A new successful export appends its
timestamp, Tricount title and URL, export folder URL, source Gmail message URL
and ID, attachment counts, and an empty error field. A failed export appends
the same traceability fields where available and the failure message. Idempotent
skips are not logged again.

The file is ordinary CSV rather than a Google Sheet, so it can be opened in
Sheets, Excel, or another CSV reader without an additional service.

## Success notifications

After a successful export, the script sends a concise email containing the
Tricount title, output-folder URL, source Tricount URL, source Gmail URL, and
attachment counts. Notification delivery is audit metadata: a mail failure does
not undo an otherwise successful export.

## Failure notifications

When `notification_email` is configured, the script sends a summary of export,
thread finalization and fatal run errors. A failure to send an alert does not
replace the original error. Identical failure sets are suppressed after a
successful send. A healthy run clears the stored fingerprint. A failed send
is retried on the next run. Notification delivery failures are logged in the
execution log and do not mark failed exports as processed.

## Failures and retries

- Apps Script obtains a short-lived Cloud Run identity token through IAM
  Credentials. Check the owner consent and service-account permissions if
  identity generation fails. Check the Cloud Run revision and upstream client
  if the registry endpoint returns HTTP 502. The alert includes the failing
  stage, timeout or upstream classification, and upstream HTTP status when
  available. Cloud Run logs the same fields without keys or credentials.
- A Tricount API failure leaves the pair unprocessed, so a later run retries it.
- Receipt failures are recorded in `tricount-info.json` and do not invalidate
  the raw export. Failed downloads are not automatically retried. Receipts
  skipped because of the run budget are resumed from the saved registry on a
  later run. The thread remains unarchived until that work finishes.
- A failed success-audit write is retried on the next run before the thread is
  finalized. Existing receipts are retained until a replacement with the same
  URL identity is created.
- The eligible-invitation target stops before starting another Gmail thread.
  The share-URL cap counts every new Tricount API export attempt, including
  failures. When reached inside a thread, completed pairs are persisted and the
  thread remains unarchived so the next run skips them and continues.
  The attachment cap is shared by every Tricount in the Gmail run and counts
  failed fetch attempts.
- Trigger reconciliation creates the replacement before deleting the old trigger
  and requires exactly one valid 12-hour handler.

## Security boundary

The script requires Gmail access because Apps Script `GmailApp` currently uses
the broad Gmail scope. It processes only the configured account, saves no email
body, trusts no URL outside the exact Tricount domain boundary, and writes only
to its dedicated Drive root. Public share URLs grant data access; keep the Drive
folder private and revoke a share link in Tricount if it was sent in error.

The manifest requests the Gmail, Drive, outbound-request, mail-send,
trigger-management, and IAM scopes used by the automation. IAM access is
limited to minting identity tokens for the dedicated caller service account.
