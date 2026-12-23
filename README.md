# tricount-exporter

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Requirements](#requirements)
- [Install](#install)
- [Configuration](#configuration)
- [Usage](#usage)
- [Usage Examples](#usage-examples)
- [Google Apps Script Automation](#google-apps-script-automation)
- [Human-readable CSV](#human-readable-csv)
- [Sesterce CSV](#sesterce-csv)
- [Output Layout](#output-layout)
- [Attribution](#attribution)
- [Developer Docs](#developer-docs)
- [Development](#development)
- [Disclaimer](#disclaimer)

## Overview

`tricount-exporter` fetches transactions from a shared Tricount using its
public key, exports the ledger to CSV, and can optionally download
attachments, write Excel output, save the raw API response, and generate a
Sesterce-compatible CSV.

The key change in this version is that the Tricount key is no longer embedded
in the script. Pass one or more keys with repeated `--key` options, pass one or
more shared links with repeated `--url` options, or set defaults in a config
file.

This repository started from a fork of
[`MrNachoX/tricount-downloader`](https://github.com/MrNachoX/tricount-downloader)
by `MrNachoX`. `tricount-exporter` is a standalone rewrite with its own
tooling, defaults, and maintenance direction.

> **Disclaimer:** tricount-exporter is an independent, community-developed
> project and is **not** affiliated with, endorsed by, or in any way
> officially connected with Tricount, bunq, or the upstream maintainer of
> `MrNachoX/tricount-downloader`. "Tricount", bunq, and related marks remain
> the property of their respective owners. This tool references publicly
> accessible shared-link data only to help users export data they already have
> access to.

## Features

- Accepts one or more Tricount keys or shared links from the command line or
  config file.
- Creates a dedicated output directory for each Tricount title.
- Exports transactions to CSV by default.
- Optionally exports Excel and Sesterce-compatible CSV files.
- Optionally downloads attachments into the title-based export folder.
- Can save the raw JSON API response for inspection.
- Can filter exported transactions by date range.
- Installs as a reusable local CLI under `~/.local/bin/tricount-exporter`.

## Requirements

For end users:

- macOS or Linux
- Python 3.11+
- Bash
- `make`

For contributors:

- Node.js for Apps Script validation
- `jq` for the Apps Script installer preflight test
- `markdownlint` for Markdown validation
- `mypy` through the project virtual environment
- `shellcheck` for shell script validation

## Install

For a normal user install, clone the repository, run the installer once, and
then use the installed CLI from anywhere:

```bash
git clone <repo-url>
cd tricount-exporter
make install
```

`make install`:

- creates a standalone runtime environment in
  `~/.local/share/tricount-exporter/venv`
- installs the package into that runtime environment
- links the CLI to `~/.local/bin/tricount-exporter`
- installs a default config template to
  `~/.config/tricount-exporter/config.toml` if one does not exist yet

If `~/.local/bin` is not on your `PATH`, `make check-runtime-deps` tells you
what to add to your shell profile.

This means the installed `tricount-exporter` command keeps working even if you
later delete or move the source checkout.

You can also run the installer wrapper directly:

```bash
./scripts/install.sh
```

Verify the install:

```bash
tricount-exporter --version
tricount-exporter
```

The second command prints the help text when you run it without parameters.

## Configuration

The CLI reads optional configuration from:

- `~/.config/tricount-exporter/config.toml`
- or the file passed with `--config`

Start from the example file in this repository:

- [config.toml.example](config.toml.example)
- [config.schema.json](config.schema.json)

Example:

```toml
tricount_keys = []
tricount_urls = []
start_date = "2026-04-01"
end_date = "2026-04-30"
output_dir = "~/Downloads"
download_attachments = true
write_excel = false
write_sesterce = false
save_response = false
```

## Usage

### Find Your Tricount Key

1. Open your Tricount.
2. Share the Tricount via a public link.
3. Copy the part after `https://tricount.com/`.

If your shared link is `https://tricount.com/YOUR_PUBLIC_KEY`, the key is
`YOUR_PUBLIC_KEY`.

### Run From The CLI

Use a key directly:

```bash
tricount-exporter --key YOUR_PUBLIC_KEY
```

Export multiple Tricounts in one run:

```bash
tricount-exporter \
  --key FIRST_PUBLIC_KEY \
  --key SECOND_PUBLIC_KEY \
  --url "https://tricount.com/THIRD_PUBLIC_KEY" \
  --url "https://www.tricount.com/FOURTH_PUBLIC_KEY"
```

Filter exported transactions by date:

```bash
tricount-exporter \
  --key YOUR_PUBLIC_KEY \
  --start-date 2026-04-01 \
  --end-date 2026-04-30
```

Or run the package module directly from a checkout:

```bash
python -m tricount_exporter --key YOUR_PUBLIC_KEY
```

Enable extra outputs as needed:

```bash
tricount-exporter \
  --key YOUR_PUBLIC_KEY \
  --write-excel \
  --write-sesterce \
  --save-response
```

Disable attachments for a run:

```bash
tricount-exporter --key YOUR_PUBLIC_KEY --no-download-attachments
```

Validate a key and preview the export paths without writing files:

```bash
tricount-exporter --key YOUR_PUBLIC_KEY --dry-run
```

Use a specific config file:

```bash
tricount-exporter --config ./config.toml --key anotherPublicKey
```

## Usage Examples

Download one Tricount with the default settings:

```bash
tricount-exporter --key YOUR_PUBLIC_KEY
```

Download one Tricount and save every supported export:

```bash
tricount-exporter \
  --key YOUR_PUBLIC_KEY \
  --write-excel \
  --write-sesterce \
  --save-response
```

Download one Tricount without attachments:

```bash
tricount-exporter --key YOUR_PUBLIC_KEY --no-download-attachments
```

Use a local config file but override the key for the current run:

```bash
tricount-exporter --config ./config.toml --key YOUR_PUBLIC_KEY
```

Write exports to a custom directory instead of `~/Downloads`:

```bash
tricount-exporter --key YOUR_PUBLIC_KEY --output-dir ./exports
```

Export multiple Tricounts from repeated inputs and let the exporter create
separate title-based folders for each one:

```bash
tricount-exporter \
  --key KEY_ONE \
  --key KEY_TWO \
  --url "https://tricount.com/KEY_THREE" \
  --url "https://tricount.com/KEY_FOUR"
```

## Google Apps Script Automation

`tricount-exporter` can provision a standalone Google Apps Script named
`Tricount-Exporter`. It runs independently from this checkout and from the
computer after installation: it checks Gmail every 12 hours by default for
Tricount invitations, downloads the raw registry JSON and attachments, then
writes title-based export folders and an audit CSV to Google Drive. Successful
messages receive a configurable label, are archived without being marked read,
and trigger a confirmation email when a notification recipient is configured.
Failed exports also trigger an alert to that recipient. Repeated identical
failures are grouped and suppressed until the failure set changes or clears.

Apps Script calls a private Cloud Run service for registry reads. Cloud Run
reuses the Python client used by the local CLI. This avoids the URL Fetch
service's fixed Google user agent, which Tricount rejected in the live test.

Deploy Cloud Run in the linked Google Cloud project before installing or
updating Apps Script. Billing must be enabled for that project. The deployment
script grants the script owner permission to obtain a short-lived identity
token for a dedicated caller service account.

See the [Cloud Run deployment guide](docs/cloud-run.md) for prerequisites,
deployment and verification. Then run

```bash
make apps-script-check
make apps-script-install
```

The installer uses the private Desktop OAuth client for the linked project.
Google may require renewed consent for the IAM scope. See the [installation
guide](docs/apps-script-installation.md), [configuration reference]
(docs/apps-script-configuration.md), and [operations guide]
(docs/apps-script-operations.md).

## Human-readable CSV

The default semicolon-delimited CSV preserves the transaction date and time,
payer, base and original-currency amounts, exchange rate, built-in and custom
categories, Tricount identifiers and timestamps, attachment references, and
transaction type.

For every member it also writes these columns:

- `Share <member>` in the Tricount base currency;
- `Local Share <member>` in the transaction's original currency;
- `Allocation Type <member>` (`AMOUNT` or `RATIO`);
- `Share Ratio <member>` when Tricount stores a ratio.

The optional Excel file uses the same columns.

Participant display names must be unique. The exporter stops with a clear
error instead of merging allocations into ambiguous duplicate-name columns.

## Sesterce CSV

A Sesterce-compatible CSV is an export shaped for import into Sesterce, which
is another shared-expense tool. It is different from the default transaction
CSV because it is organized around who paid and who each expense was paid for,
using one column set per member. It uses the original transaction currency and
amounts, includes Tricount's historical `Exchange rate`, and prefers the custom
category name when one exists.

Use the default CSV when you want a readable transaction export for inspection,
archiving, spreadsheets, or your own processing.

Use the Sesterce-compatible CSV when you want to migrate data from Tricount
into Sesterce or test whether a Tricount can be reconstructed there with the
same member splits.

Enable it with:

```bash
tricount-exporter --key YOUR_PUBLIC_KEY --write-sesterce
```

## Output Layout

Each Tricount gets its own human-readable directory under `~/Downloads/` by
default, based on the Tricount title:

```text
~/Downloads/
  City-trip/
    transactions-city-trip.csv
    transactions-city-trip.xlsx
    transactions-city-trip-sesterce.csv
    transactions-city-trip.json
    Attachments City-trip/
      receipt_1.jpg
      receipt_2.pdf
    tricount-info.json
```

`tricount-info.json` keeps the public key and download timestamp as a stable
reference. If two different Tricounts share the same title, the exporter adds a
short key suffix and keeps incrementing if needed until it finds a free folder.

## Attribution

This repository is an independent rewrite inspired by the upstream project
[`MrNachoX/tricount-downloader`](https://github.com/MrNachoX/tricount-downloader)
by `MrNachoX`.

The current code, CLI shape, packaging, install flow, tests, and maintenance
direction are specific to `tricount-exporter`.

## Developer Docs

Additional maintainer-facing documentation lives in [docs/README.md](docs/README.md).

Current API findings are documented in
[docs/api-research.md](docs/api-research.md).

## Development

Install the dev environment:

```bash
make install-dev
```

`make install-dev` is for working on the repository itself. It uses the local
`.venv` and does not define the user-facing installed command.

`make check` and the contributor targets reuse an existing `.venv`. When
creating it for the first time, the default `python3` must be Python 3.11 or
newer. To select another compatible bootstrap interpreter, set `PYTHON`, for
example `make PYTHON=python3.12 install-dev`.

Run `make check-deps` to verify the contributor tools before the full gate.

Run the full maintainer quality gate:

```bash
make check
```

Run linting and static checks only:

```bash
make lint
```

Run regression tests:

```bash
make test
```

Useful project files:

- [AGENTS.md](AGENTS.md)
- [CHANGELOG.md](CHANGELOG.md)
- [TODO.md](TODO.md)
- [docs/README.md](docs/README.md)
- [pyproject.toml](pyproject.toml)

## Disclaimer

tricount-exporter is an independent, community-developed project and is not
affiliated with, endorsed by, or officially connected with Tricount, bunq, or
the upstream maintainer of `MrNachoX/tricount-downloader`. "Tricount", bunq,
and related marks remain the property of their respective owners.
