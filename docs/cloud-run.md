# Cloud Run deployment

## Table of Contents

- [Architecture](#architecture)
- [Prerequisites](#prerequisites)
- [Deploy](#deploy)
- [Verify](#verify)
- [Access and costs](#access-and-costs)

## Architecture

Apps Script obtains a short-lived identity token for a dedicated service account
and posts a shared key to the private Cloud Run endpoint. The service calls
the same read-only Python client used by the CLI and returns the raw registry.
Apps Script continues to manage Gmail, Drive, receipts, and notifications.

## Prerequisites

- A Google Cloud project linked to the Apps Script project with billing enabled.
- The active `gcloud` account must be the Apps Script owner. Verify it against
  the private project-specific `clasp` authorization.
- Permission to enable APIs, create service accounts and IAM bindings, and
  deploy from source. The Cloud Build identity needs the documented
  [source deployment permissions](https://cloud.google.com/run/docs/deploying-source-code).

## Deploy

From the repository root, supply the project, region and script owner email.

```bash
./scripts/deploy-cloud-run.sh PROJECT_ID REGION APPS_SCRIPT_OWNER_EMAIL
make apps-script-install
```

The deployment creates `config.cloud-run.local.json` with the service URL and
caller identity. It grants the owner permission to mint ID tokens for that
identity and grants the identity Cloud Run invocation on this service.
The dedicated build identity receives the Cloud Run Builder role. The runtime
identity has no application roles. The installer validates the
local configuration before pushing source. Renew Apps Script OAuth consent
if Google requests the IAM scope.

## Verify

Run `make apps-script-status` to check configuration and trigger ownership.
Run `runThreeCountExporter` in the script editor for an eligible invitation.
Check the Drive audit log and output folder, and confirm the Gmail label and
notification. A Cloud Run deployment alone does not establish that Tricount
accepts requests from its network.

## Access and costs

Cloud Run requires IAM authentication. No service-account keys are created.
The service accepts only a bounded JSON key at `POST /v1/registry`; it cannot
forward arbitrary URLs. The deployment limits scaling to one instance.
Upstream failures return HTTP 502 with a bounded diagnostic containing the
operation, reason and optional upstream HTTP status. Logs contain the same
fields and omit shared keys, tokens and exception text.

Cloud Build, Artifact Registry, Cloud Run and logging can incur charges.
Billing must be linked by an authorized operator before deployment.
