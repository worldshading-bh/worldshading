> **Retired 2026-12-01:** The temporary invoice submission recorder, its workflow trace calls, and Download Submission Diagnostics menu were removed from the installed Sales Invoice Custom Script. The recorder source was archived privately rather than left as a deployable script. WhatsApp confirmation/save guards and return workflow fixes remain in place. Existing browser tabs need a reload after saving their work. Old browser-local diagnostic records are inert and were not remotely deleted. Historical diagnostic instructions below are retained for context, not deployment. Backup and rollback source: `/home/erpadmin/frappe-bench/private-diagnostics/invoice-diagnostics-removal-20261201/before.json`. Restore only the Custom Script's `script` field through its normal document save if rollback is needed.

# Sales Invoice WhatsApp verification

`sales_invoice_whatsapp_verification.js` is a reference copy of the deployed
WhatsApp `before_workflow_action` handler and its save-identity guard in Custom Script `Sales Invoice-Client`.
It was updated from the deployed handler on 2026-11-23 (line endings normalized). It is not loaded by hooks,
fixtures, or migration scripts. Do not load it alongside the database handler:
that would register the workflow handler twice.

## Scope and behavior

The handler covers Complete and Request Cutting, excluding returns. It preserves
locked numbers, dynamic contacts and the existing country-code choices. Contact
update and invoice-save failures reject the pending workflow rather than leaving
it unresolved. Confirmation is guarded against repeated clicks. A two-minute
save watchdog stops the attempt without automatically retrying or submitting;
late save responses cannot resume that stopped workflow. A timed-out request may
still finish on the server: reload the invoice before retrying.

Invoice saves use `frm.save` callbacks and verify the returned document because
this Frappe v12 installation catches some save errors internally. Contact requests
are wrapped in `Promise.resolve`: jQuery 2.2.4 Deferreds do not implement `.catch()`.
The initial deployment omitted that wrapper; the corrected deployment includes it.

The handler does not send WhatsApp messages. The existing server notification
queues automatic invoice messages on submission after the database commit.

## Isolated verification

Run from the app repository:

```sh
node --check deploy/custom_scripts/sales_invoice_whatsapp_verification.js
node tests/sales_invoice_whatsapp_verification.test.js
```

These are isolated JavaScript tests with mocked Frappe calls and a jQuery 2-style
thenable, not bench tests. They cover successful and failed contact/invoice saves,
load failure, cancellation, timeout, repeated clicks, unchanged numbers, dynamic
contacts, missing contacts, locked numbers and late responses. They do not replace
browser verification or reproduce all production request/refresh behavior.

## Maintenance and rollback

Only replace the handler between `// WhatsApp verirification in invoice` and
`// WS_RETURN_REASON_DIALOG_V1` in the database Custom Script; retain the latter
marker and all surrounding code. Back up the current record and check for edits
before replacement. This file must not replace the entire Custom Script.

The original production record and script are preserved on the production host:

- `/home/erpadmin/frappe-bench/private-diagnostics/invoice-confirmation-20261116/original.json`
- `/home/erpadmin/frappe-bench/private-diagnostics/invoice-confirmation-20261116/original.js`

For rollback, restore only the original handler if other sections have since
changed. Reload affected browser pages after a script update. No migrate, bench
test, service restart or invoice submission is required to maintain this reference.
Reverting this Git commit alone does not change the database Custom Script.

## Temporary Sales Invoice submission recorder — 2026-11-22

Installed in the database record `Custom Script / Sales Invoice-Client` at
11:56:29 Bahrain time on 22 November. The reference file
`sales_invoice_submission_diagnostics.js` is **not** auto-loaded by hooks.
It is embedded before the existing script between
`WS_INVOICE_DIAGNOSTICS_V1_BEGIN/END`; observational insertions within the existing
handlers are marked `WS_DIAG_INSERT_BEGIN/END`. No business logic was replaced.
The WhatsApp reference above retains the business handler without these markers.

Scope: `erp.worldshading.com`, user `cashier.ht2@worldshading.com`, Sales Invoice
Complete / Request Cutting. Collection now expires **30 November 2026, 18:00 Bahrain**
(extended on 23 November). Expiry stops collection but leaves downloads available.
A browser reload is required to load the new Custom Script. Saving the record used
Frappe's normal Sales Invoice metadata invalidation; no bench command, service
restart, schema change, background job or real transaction was run.

After the next failed attempt, use the invoice's **Menu > Download Submission
Diagnostics** in the affected cashier browser. Export before retry if practical;
ordinary reload retains the trace. Export a successful comparison attempt too.
The JSON contains only that invoice's trace; it is not uploaded automatically and
cannot be retrieved from server logs. Check its `version` is `2026-11-22.1`.

The recorder observes confirmation, contact read/update, value update, save,
workflow request/response and terminal handler stages. It never retries, changes
validation, rejects a workflow promise, sends WhatsApp or creates payments/DNs.
A 30-second timer records a pending snapshot only. HTTP 200 is not a submission
confirmation: a matching returned Sales Invoice with docstatus 1 is required.
Browser errors retain category only, not stack/message. Unmatched AJAX calls are
omitted; global AJAX/waiter counts still indicate unrelated outstanding work.

Storage key: `ws_invoice_submission_diagnostics:v1:<hostname>:<user>`.
Limits: 50 attempts, 60 events each, seven days and a conservative 250 KB bound.
Only invoice IDs, timestamps/timing, action, flags, endpoint labels, HTTP status,
error category and counters are retained. No contact names, phones, amounts,
payloads, tokens or raw exceptions are stored. Request parameters are read only
transiently for correlation. Quota/blocked storage falls back to memory; the export
reports `storage_available: false`. Clearing site data or closing private browsing
can lose evidence. Cross-tab merge is best effort; simultaneous writes are not
transactional, and dropped-event counts are approximate after truncated merges.
Errors before this script loads, or clicks that never reach the first workflow
handler, cannot be diagnosed by this recorder. It does not yet establish a root cause.

### Verification and rollback

Private deployment artifacts (mode 600; directory 700):
`/home/erpadmin/frappe-bench/private-diagnostics/invoice-recorder-20261122/`.
They include baseline record/script, reviewed candidate, insertion utility and
saved-record hash. The final saved SHA256 is
`20b66d9969807f8bc4df301bd6ca1faaad0c5ef8102022f15c9ca853f4c7cc39`.

Isolated verification, without Frappe/database transactions:

```sh
node tests/sales_invoice_submission_diagnostics.test.js /path/to/instrumented-candidate.js
node tests/sales_invoice_submission_diagnostics_stages.test.js /path/to/instrumented-candidate.js
WS_DIAG_THROW=1 node tests/sales_invoice_submission_diagnostics_stages.test.js /path/to/instrumented-candidate.js
node tests/sales_invoice_whatsapp_verification.test.js /path/to/instrumented-candidate.js
node --check /path/to/instrumented-candidate.js
```

Passed recorder bounds/privacy/reload/storage/duplicate-install/cross-tab checks,
GET/POST correlation, HTTP403 and confirmed-submission checks, three-handler/no-op
promise and optional-grid checks. All 14 existing WhatsApp scenarios passed, as did
14 scenarios with active stage recording and 14 with deliberately throwing
observers. Independent review covered installed v12 AJAX and navigation behaviour.
These simulations do not replace observing the next actual cashier failure.

For immediate temporary stop in an already loaded pilot tab, call
`window.worldshading.invoice_submission_diagnostics.disable()`; this does not persist
across reload. Permanent rollback: back up the then-current Custom Script, remove
only the complete recorder block and each complete marked insertion, verify the
diff preserves intervening edits, then save via the normal Custom Script API and
reload the affected tab. Removing these additions from the deployed candidate was
verified to reproduce the original script **byte-for-byte**. Do not restore the
whole baseline over newer unrelated edits. No business-data rollback is needed.


## Post-confirmation dismissal correction — deployed 23 November, 17:08 Bahrain

The earlier failure-handling change introduced a regression: any popup hide before
settlement called finish(null, true), including after valid confirmation while the
contact update was pending. ISA26-09684's trace proved this sequence; offline replay
reproduced silent rejection with no invoice save. This does not establish the cause
of the original, earlier intermittent complaints or the physical trigger of the hide.

The popup now cancels on hide only before processing starts. After valid Confirm,
hiding it records `confirmation_hidden_processing` and leaves the existing operation
running. Success, contact/save errors, timeout and duplicate-click protections remain.
No core workflow call is replaced and no automatic retries are added. Contact/payment,
WhatsApp sending and Delivery Note creation business logic remain unchanged.

New tabs are independent. Navigation to another DocType does not itself cancel the
confirmed operation. Opening another Sales Invoice in the SAME tab can reuse the
original form: checks before value/save operations, in before_save, after save and
in the existing final before_workflow_action handler stop that attempt visibly if
its invoice identity changes. This is conservative protection, not durable background
submission. Closing/reloading the browser page can interrupt client-side processing.

The save-in-progress identity remains until a save callback fires. Installed v12 can
skip callbacks on mandatory-field validation failures. In this case the watchdog
reports failure and subsequent workflow attempts remain blocked until a FULL browser
tab reload and invoice-status check; ordinary frm.reload_doc() is insufficient.
This intentionally prevents a late save from operating on a reused form. Error
messages explicitly state this recovery. No confirmation popup must be kept open.

Recorder scope/limits remain unchanged. The expiry is extended to 30 November at
18:00 Bahrain, and previous v1 traces remain readable. New attempts include
`workflow_revision: "2026-11-23.1"`; recorder schema/version stays `2026-11-22.1`.
Page navigation retains the originating diagnostic context for late request correlation.
Cashier must save work and reload existing ERP tabs to load both fix and extension.

Private rollback artifacts: `/home/erpadmin/frappe-bench/private-diagnostics/invoice-popup-fix-20261123/`.
Includes before.json, before.js, after.js, change.diff, patch.py and deployment.json.
Saved SHA256: `de48bf8fb612bb1618704dcf574646336d8900a1d3e78a611a9a521502469f57`.
The prior deployment hash above is historical. Check for intervening edits before
reversing only this diff; a full baseline restore would reintroduce the cancellation
regression. Reload browsers after any rollback. No business-data rollback is needed.

IMPORTANT maintenance: the WhatsApp reference now includes the before_save guard and
safe diagnostic markers. The companion identity check in the EXISTING return-reason
workflow handler is also required. Inside its branch for actions other than Request
Return/Approve Return, before returning its resolved promise, the deployed check is:

```javascript
var verified_invoice = frm.__ws_whatsapp_completed_invoice;
delete frm.__ws_whatsapp_completed_invoice;
if (verified_invoice && frm.doc.name !== verified_invoice) {
    frappe.validated = false;
    frappe.msgprint("Invoice " + verified_invoice + ": submission stopped because another invoice was opened in this tab. Return to the original invoice, check its status and retry.");
    return Promise.reject(new Error("Invoice changed before workflow request"));
}
```

Do not install another before_workflow_action handler for this check. The full private
candidate/diff retains the established three-handler sequence. The reference files
are documentation/deployment sources, not automatic runtime overrides.

Verification: 14 popup/identity checks, including the installed v12 validate_and_save
preflight implementation; 14 prior WhatsApp scenarios; 14 active-recorder scenarios;
14 throwing-recorder scenarios; storage/privacy/old evidence/extended expiry and
navigation-correlation checks. Syntax and diff whitespace checks passed. Fresh review
found no remaining deployment blockers. These are isolated simulations, not a browser
trial on demo or a production transaction. No bench tests/restart/migrate/build run.

Additional check from this repository:

```sh
node tests/sales_invoice_popup_dismissal.test.js /path/to/full-candidate.js
```

Next: capture successful and any failed real attempts after browser reload. Export
through Menu > Download Submission Diagnostics promptly after a recurrence. The
known cancellation regression is corrected; absence of other intermittent causes
has not been established.

## Discounted return preview loop — deployed 25 November, 14:32 Bahrain

`worldshading/public/js/dynamic_rounding_preview.js` now retains up to eight preview
snapshots per form. Intermediate/final discount calculations reuse their checked
results, stopping the response → recalculation → repeated request loop. Existing
server validation and all rounding formulas remain unchanged. The two WhatsApp
skip branches now return resolved promises, avoiding v12's global AJAX wait on
returns and unrelated actions. Recorder now reads `frappe.request.ajax_count` and
new attempts carry workflow_revision `2026-11-25.1`; previous trace schema/history
and the 30 November 18:00 expiry remain unchanged.

Saved Custom Script digest:
`cb3619454bddad3f26a9b6774b8d8326329e70432d8335c0aaa3a5ea515ddd65`.
Both corrected hook JS and custom JS verified in served Sales Invoice metadata.
Reload existing tabs; check the invoice's actual status before retrying earlier
queued actions. Historical zero request counts from the old recorder were unreliable.

Tests: existing rounding-client suite plus discounted two-pass loop regression;
`tests/sales_invoice_workflow_skip.test.js` against installed v12 ScriptManager;
existing popup/WhatsApp and recorder suites. No bench tests or real invoice actions.
See `docs/superpowers/plans/2026-11-25-return-preview-loop.md` for root cause,
verification, private backups and rollback. Other unrelated working-tree changes
were preserved; no Git commit/push performed.
