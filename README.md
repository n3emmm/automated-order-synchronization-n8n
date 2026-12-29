# Order synchronization with n8n · V2

## Which order changed?

V2 records one row per changed business field in a separate **Change Log** tab. Filter by order ID to review the old value, new value and UTC detection time. A new order or an unchanged replay creates no log rows. The run report counts confirmed field changes in `logged`.

| order_id | field | old_value | new_value | changed_at |
|---|---|---|---|---|
| ORD-0001 | status | paid | shipped | 2026-12-29T12:00:00.000Z |
| ORD-0001 | total_minor | 120 | 300 | 2026-12-29T12:00:00.000Z |

Illustrative timestamps. Run `python3 tests/loopback.py` for this two-field demo using simulated data, a 503 and an interrupted response. Inspect [the V2 test notes](TESTS.md).

**Upgrade** Import V2 separately with scheduling off. Back up the spreadsheet. Create **Change Log** in the same spreadsheet with the exact five headers shown above in A1:E1 and enough empty rows. Keep both tabs under one writer. To roll back, stop V2, wait for in-flight writes, and restore the prior workflow and mock together. Preserve the log for review. V1 does not maintain it.


A repeated API import can duplicate spreadsheet rows. This standalone n8n workflow matches order IDs and writes only changes to a simulated sheet. [NEXORA](https://github.com/n3emmm/nexora-business-operations-platform) instead records sales, costs and recovery checkpoints in SQLite.

![Local n8n editor showing the order synchronization workflow](assets/workflow.png)

## Quick start

Run `node --test tests/sync.test.cjs tests/log.test.cjs` locally. For a visual run, start `python3 mock.py` and import [workflow.json](workflow.json) in local n8n. [Setup](#run-locally) · [بالعربي](GUIDE-AR.md) · [Architecture](ARCHITECTURE.md)

## Verification scope

Historical V1 evidence only. 14 offline checks and five n8n 2.20.0 executions passed against loopback fixtures. The supplier and sheet are simulated. No live store or Google account was tested. [Evidence](TESTS.md)

## Local verification

This personal portfolio project was exercised by the author in a local Node.js-based n8n installation with simulated store and Sheets endpoints. The first synchronization read 250 synthetic orders across five pages. Repeating the sync produced no duplicates. In a separate six-page run, the fixture changed one order and appended an invalid record. After transient write failures, the next run updated one row, skipped 249 and rejected one. Its status was partial. Local checks also covered HTTP 429 handling, recovery after an interrupted write and stopping on HTTP 403.

![Local synchronization results](assets/local-results.png)

See [the verification record](TESTS.md) for the distinction between the author’s manual checks and the automated engine suite.

## Run locally

1. Unzip the archive and open a terminal in its project folder. Use Python 3.10+ and a local n8n installation. For the tests use Node.js 18+.
2. Run `python3 mock.py`. Keep it running. Its 250 fictional orders are in `fixtures/orders.json`. The mock sheet persists across workflow executions in this process and resets when the server stops.
3. Import `workflow.json` from file into n8n. Choose **Manual** and execute. Open **Run report**. Expect 5 pages, 250 added. Execute again against the same mock process and expect 250 skipped.
4. For a fault demo, restart the mock with `python3 mock.py --page-fault 429 --write-fault drop_after_commit`. The first page is throttled and the first batch commits before the connection closes.
5. Read [the architecture](ARCHITECTURE.md), [Arabic walkthrough](GUIDE-AR.md), and [test record](TESTS.md).

The default origin is 127.0.0.1:18765 **from the n8n process**. For Docker on your machine, run the mock inside the same network namespace as n8n (for example, mount this project in a Python container started with `--network container:<your-n8n-container>`). Do not expose the fixture on a public interface.

## Run the tests

```sh
node --test tests/sync.test.cjs tests/log.test.cjs
python3 tests/engine.py
```

Stop the standalone mock before the engine test. The harness starts its own fixture on 18765 and creates a temporary n8n SQLite profile. Run it with an isolated, standard local CLI in a clean environment without external database or queue settings. Avoid port conflicts with other n8n processes. Set N8N_BIN to an absolute CLI path if required. LAB_TMP optionally sets a parent directory visible to that CLI. Use a service-mode n8n deployment to resume long persistent Wait executions.

## Adapting a separate copy to real services

Keep scheduling disabled during setup. Set Configuration.source to an HTTPS orders endpoint implementing the cursor and field contract in ARCHITECTURE.md. Configure authentication on Fetch page via n8n credentials. Create a dedicated Orders tab, put the five exact headers from ARCHITECTURE.md in row 1, and provision enough grid rows. Set Configuration.sheet to `https://sheets.googleapis.com/v4/spreadsheets/YOUR_SPREADSHEET_ID`. On Read Orders and Write fixed rows select predefined Google Sheets OAuth2 credentials with appropriate access. The workflow uses raw text values to preserve identifiers and make comparisons exact. Use a separate tab for analytics. Test on a disposable spreadsheet before enabling scheduled runs. Review the single-writer conditions first.

For changes to transition logic, edit src/sync.js, run `python3 build.py`, re-run both suites and import the rebuilt workflow. The exported JSON is self-contained.
