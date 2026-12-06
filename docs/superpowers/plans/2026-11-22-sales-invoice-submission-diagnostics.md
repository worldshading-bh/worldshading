# Sales Invoice Submission Diagnostics Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan task-by-task. Do not deploy business-logic fixes as part of this diagnostic change.

**Goal:** Capture the first failed Sales Invoice workflow attempt and retain enough evidence after reload to identify its last completed stage.

**Architecture:** Keep a reference recorder in Worldshading and embed it once, between versioned markers, in the live Sales Invoice-Client Custom Script. Add observational markers inside its existing workflow handlers and use passive jQuery AJAX observers to identify relevant requests. Persist bounded, sanitized traces in browser localStorage and offer a manual JSON download on Sales Invoice.

**Tech Stack:** Installed Frappe/ERPNext v12, browser JavaScript, jQuery 2.2.4, localStorage; Python 3.6 for controlled deployment; isolated Node verification.

**Spec:** User-approved discussion in this thread: minimal diagnostics, survive reload, manual download, no business behavior changes. This document records the design and rollout; the pilot was installed on 2026-11-22 at 11:56:29 Bahrain time.

## Constraints and scope

- Production environment. No bench migrate, bench tests, restart, build, broad cache clear, real invoice submission, contact update, or message sending during implementation verification.
- No Frappe/ERPNext core edits, new DocTypes, background jobs, database schema changes, server logging endpoint, or hook changes.
- Keep the existing workflow promises, return values, errors, validation, dialog behavior and callbacks intact. Never retry or submit on the user's behalf.
- Pilot only for cashier.ht2@worldshading.com. Gate installation and collection by site, user, and Sales Invoice. Ordinary other-user behavior must be unchanged.
- Retain records and business data unchanged. Back up the complete live Custom Script privately before deployment, and check its modified timestamp before saving.
- Capture the attempt before the first existing before_workflow_action handler begins. Do not add a new no-op workflow handler, which could reintroduce the v12 global-AJAX wait.
- Limit the initial recorder to Complete and Request Cutting. If an existing recorder is already active, installation must not add duplicate listeners.

## Files and records

- New: deploy/custom_scripts/sales_invoice_submission_diagnostics.js — reference recorder block, not auto-loaded through hooks.
- New: tests/sales_invoice_submission_diagnostics.test.js — database-free simulations using installed v12 sources where relevant.
- Update: deploy/custom_scripts/README.md — install scope, export procedure, retention, limitations, rollback and verification evidence.
- Live database record: Custom Script / Sales Invoice-Client — one marked recorder block and narrowly scoped stage markers. Preserve all unrelated bytes and all prior fixes.
- Private deployment artifacts: full before/after script and record JSON, readable only by erpadmin; never commit customer data or private backups.

## Trace contract

Use window.worldshading.invoice_submission_diagnostics with guarded, non-throwing operations: begin(frm), record(frm, stage, allowed_metadata), export_for_invoice(frm), and disable(). Capture the attempt ID in each callback's closure so late responses are not attributed to a newer attempt or another invoice.

Allowed data: schema/recorder version, random per-tab/attempt IDs, invoice identifier, UTC timestamps, monotonic elapsed milliseconds within a page session, workflow action, docstatus, dirty flag, WhatsApp-pending flag, request method from an allowlist, HTTP status, sanitized error category and source filename/line with query strings removed, AJAX counter and waiter count.

Never persist full documents, request/response bodies, customer/contact names, phone numbers, amounts, tokens, cookies, authorization headers, URL query strings, free-text server messages, or raw stack/error strings. Request bodies may be inspected transiently only to establish the invoice/attempt relationship; discard immediately. Treat unmatched requests as uncorrelated rather than guessing.

Key: ws_invoice_submission_diagnostics:v1:<site>:<user>. Store at most 50 attempts, 60 events per attempt, seven days, and 250 KB total, evicting oldest records first. Include a random tab ID and merge the bounded existing store before writes; test cross-tab behavior. Do not claim perfectly lossless concurrent writes. Record dropped-event counts. Catch storage quota, blocked storage and malformed JSON errors; keep an in-memory trace and show storage-unavailable status only in the diagnostic UI. Never call localStorage.clear().

The installed assets.js removes selected asset keys, not this namespace. Refresh preserves this trace; browser/site-data clearing, private-mode expiry, eviction, or another browser does not. Storage is local to that browser and is not automatically accessible to the server or another computer.

## Events and outcome semantics

1. workflow_handler_enter — start attempt before cancellation handler checks; include selected action and initial flags.
2. cancellation_handler_skipped / whatsapp_handler_enter.
3. contact_load_start/end/error; confirmation_opened/confirmed/cancelled. Cover no-contact, dynamic, unchanged-number and locked-number paths.
4. contact_update_start/end/error; invoice_value_update_start/end; invoice_save_start/confirmed/error/skipped.
5. whatsapp_handler_resolved/rejected; return_handler_skipped.
6. workflow_request_started/completed — observe apply_workflow through passive AJAX events. HTTP 200 alone is not a successful submission: record a separate confirmed-submitted event only when the associated response/form has the expected invoice name and docstatus=1.
7. page_hidden and recorder_loaded_after_reload, preserving incomplete attempts. Do not label an interrupted or unobserved request as a confirmed failure.
8. window error / unhandledrejection during an active attempt: retain only sanitized categories/source coordinates. Never suppress the error or change its handling.

Use passive AJAX observers rather than replacing frappe.call, $.ajax, or workflow functions. Track savedocs, the contact read/update calls used by this exact script, and apply_workflow. Capture jQuery success/error status, including abort/timeout/403, without changing callback order or return objects. When safe attribution is impossible, retain a clearly uncorrelated endpoint event, not an invoice conclusion.

One 30-second diagnostic timer may record the current stage, elapsed time and pending-request count. It must never reject a promise, close a dialog, retry, or classify a slow attempt as failed. Clear it on completion, navigation, or a new attempt. No polling loop or network reporting.

## Tasks

### 1. Build and verify the recorder in isolation

- [x] Read the latest live script, installed workflow/script-manager sources, and AJAX lifecycle; verify anchors and active hook order before writing markers.
- [x] Write failing tests for bounded storage, reload recovery, disabled pilot, corrupted/unavailable storage, duplicate installation, late callbacks and two tabs.
- [x] Implement the recorder and export UI against mocked browser/storage/AJAX objects; run Node tests without starting Frappe jobs.
- [x] Test privacy with sentinel phone numbers, tokens, customer names and request data; assert none appear in stored or exported traces.
- [x] Add Tools > Download Submission Diagnostics on Sales Invoice for the pilot. Export only the current invoice's recorded attempts and version information; no automatic downloads. Provide an explicit empty-history/storage-status message.

### 2. Instrument the candidate script without changing its behavior

- [ ] Write failing stage tests for normal/dynamic/locked/no-contact WhatsApp confirmation; successful/failed/cancelled save; rejected workflow; pending request; no workflow request; reload and late completion.
- [x] Add guarded markers to the existing handlers and use captured attempt context in asynchronous callbacks. Keep the original promises and exception behavior intact.
- [ ] Assert logging exceptions cannot escape; success/error callbacks occur once; validation flags, request counts, amounts and outgoing payloads match the uninstrumented script.
- [x] Run existing isolated WhatsApp regression checks plus the workflow no-op and read-only-field regressions. No bench tests.
- [x] Syntax-check the full candidate and review the diff against the private baseline; confirm no workflow routing or payment/rounding behavior was changed.

### 3. Controlled production activation and removal

- [x] Save private baseline, candidate, deployment metadata and targeted diff; retain an optimistic concurrency check on the live record.
- [x] Save only Sales Invoice-Client via the normal document API, allowing its standard metadata invalidation; do not invoke broad clear-cache commands. Re-read the committed script and verify its digest.
- [ ] Ask the cashier to save work and reload once before normal use. Verify the diagnostic download button and recorder version; do not submit a test invoice in production.
- [ ] Let ordinary authorized cashier work supply successful/failed attempts. After a failure, export diagnostics before retry where practical; a refresh must not erase the previous trace.
- [ ] Correlate the invoice, timestamps, request status and last completed stage with server logs. Confirm whether the stall is before workflow request, during a request, or after a response. Capture a successful comparison attempt as well.
- [ ] Stop collection after a useful failed attempt and comparison or after a reviewed short pilot period (initially 48 hours). Do not silently expand the scope to all users.
- [ ] Rollback by removing only recorder block/markers from the current script, preserving intervening edits. Verify against the baseline; save and reload the cashier tab. No invoice/follow/WhatsApp data rollback is necessary. Remove only this recorder's browser key when its exported evidence is no longer needed.

## Review focus and limitations

- Errors before the Custom Script loads cannot be captured by this minimal design. A workflow click that never reaches its first handler also will not produce an attempt trace; verify this limitation rather than inventing an outcome.
- The latest screenshot's POS/PBX initialization errors are separate findings, not fixes bundled into this recorder.
- An HTTP 200 is not sufficient proof of submission; check the correlated document state.
- Stale tabs may run an older script until refreshed; every trace must identify its recorder version.
- Browser storage is not central server logging. The cashier must export from the affected browser.
- Observation has small timing overhead; keep events short and bounded, avoid full-stack serialization, and verify instrumentation does not affect Promise scheduling or add requests.

## Current status

Pilot installed and saved script digest verified. Private rollback artifacts retained;
see deploy/custom_scripts/README.md for exact activation, checks, expiry and rollback.
Reference recorder and two isolated test files added. Production source was prepared
and tested in /tmp/ws-invoice-recorder before the authorized Custom Script save.
No core changes, bench commands, restart, schema changes or real business actions.

Implementation refinements: only error categories are retained (no source coordinates);
unmatched AJAX events are omitted instead of attributed speculatively. Browser
Menu provides the download action. Concurrent cross-tab merging is best effort,
with approximate dropped counts. The live handler's existing promises and bytes
were preserved through removable insertions. Collection expires 24 November at
12:00 Bahrain, approximately 48 hours after deployment.

Verified recorder tests and 14 existing WhatsApp scenarios, plus 14 active-marker
and 14 throwing-observer scenarios. Reviewer findings for GET parameters, stale
cross-tab overwrites and terminal/navigation cleanup were corrected before saving.
Cashier reload, capture of an actual first failed attempt and successful comparison,
and root-cause correlation remain pending; the intermittent issue is not yet fixed.
