# Google Apps Script installation

## Table of Contents

- [What the installer creates](#what-the-installer-creates)
- [Prerequisites](#prerequisites)
- [Install](#install)
- [Choose an output folder](#choose-an-output-folder)
- [One-time authorization](#one-time-authorization)
- [Verification](#verification)
- [Uninstall](#uninstall)

## What the installer creates

```mermaid
flowchart LR
  gmail["Gmail invitation"] --> trigger["12-hour Apps Script trigger"]
  trigger --> api["Private Cloud Run service"]
  api --> tricount["Tricount public-link API"]
  trigger --> drive["Drive: Tricount-Exporter"]
  drive --> json["Raw JSON + metadata"]
  drive --> receipts["Attachments"]
```

The installer creates a standalone Apps Script project named
`Tricount-Exporter`, a private Drive root of the same name, Script Properties,
and one 12-hour installable trigger. It stores the Cloud Run URL and caller
service account in Script Properties. Before pushing source, the installer also
embeds those two non-secret values in its private source copy. Existing triggers
can therefore use Cloud Run if an upgrade reaches the source push but bootstrap
fails. Rerun the installer to complete configuration and trigger reconciliation.
The checked-in source contains no deployment values.

## Prerequisites

- Node.js, `npx`, and `jq`.
- A deployed [Cloud Run service](cloud-run.md) and its generated local configuration.
- A Google account already authorized for `clasp` with access to the Gmail
  mailbox and Drive that should own the exports.
- A private Desktop OAuth client for the Google Cloud project linked to this
  Apps Script project. The public `clasp` OAuth client is blocked for the Gmail
  scope used by this automation.
- In that linked standard Cloud project, enable both the Apps Script API
  (`script.googleapis.com`) and Google Drive API (`drive.googleapis.com`).
- A Tricount invite must reach that mailbox. No share URL is configured or
  committed manually.

## Install

Run from this checkout:

```bash
make apps-script-check
make apps-script-install
```

The installer copies the versioned Apps Script source to private installer
state, creates or updates the remote script, deploys its owner-only execution
entry point, configures Drive and the 12-hour trigger, and leaves the checkout
without a `.clasp.json` or generated key.

On a first interactive install it asks for an output folder, Gmail label,
notification recipient, archive behavior, and interval; pressing Enter accepts
the portable defaults. For unattended setup, create
`config.apps-script.local.json` from the example or pass environment overrides:

```bash
TRICOUNT_EXPORTER_DRIVE_OUTPUT_FOLDER_URL='https://drive.google.com/drive/folders/FOLDER_ID' \
TRICOUNT_EXPORTER_PROCESSED_LABEL_NAME='Tricount-Exporter/Exported' \
TRICOUNT_EXPORTER_NOTIFICATION_EMAIL='owner@example.com' \
TRICOUNT_EXPORTER_ARCHIVE_PROCESSED_THREADS=true \
TRICOUNT_EXPORTER_SEND_SUCCESS_NOTIFICATION=true \
TRICOUNT_EXPORTER_RUN_INTERVAL_HOURS=12 \
TRICOUNT_EXPORTER_NON_INTERACTIVE=1 \
make apps-script-install
```

## Choose an output folder

The default creates or reuses `My Drive/Tricount-Exporter`. Before the first
install, or after installation, an operator can select an existing Drive folder
by setting `drive_output_folder_url` in the ignored
`config.apps-script.local.json` and rerunning `make apps-script-install`:

```json
"drive_output_folder_url": "https://drive.google.com/drive/folders/FOLDER_ID"
```

The supplied folder becomes the export root; title-named Tricount folders and
`tricount-exporter-import-log.csv` are created directly inside it. Use a folder
where the trigger owner can create files and subfolders. If that filename is
already used by another file, the audit log receives a numbered suffix instead
of overwriting it.

## One-time authorization

Google OAuth consent cannot be bypassed. Create the Desktop OAuth client in
the standard Cloud project linked to the Apps Script project, save its
downloaded JSON outside the checkout, then pass its path for the first install:

```bash
TRICOUNT_EXPORTER_OAUTH_CLIENT_JSON=/secure/path/oauth-client.json \
  make apps-script-install
```

Complete the Google browser consent, including the IAM scope used to obtain
Cloud Run identity tokens. Reauthorize the private client if the scope was
added after the previous consent. The installer stores the refresh token in
ignored private state and uses it for later status, install, and uninstall
commands. Keep the client JSON in Bitwarden or another secret store; it is not
committed. The automation itself does not create a Tricount API key.

See [Google OAuth verification](oauth-verification.md) for token lifetime and
the procedure to request formal verification.

## Verification

```bash
make apps-script-status
```

The command reports the Drive root URL and verifies that exactly one managed
trigger is present. The trigger runs as the Google account that created it.

## Uninstall

The safe default removes only the managed trigger and preserves the remote Apps
Script project and Drive exports:

```bash
TRICOUNT_EXPORTER_CONFIRM_UNINSTALL=DELETE make apps-script-uninstall
```
