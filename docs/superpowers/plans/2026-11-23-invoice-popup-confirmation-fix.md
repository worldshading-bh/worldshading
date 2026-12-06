# Sales Invoice post-confirmation dismissal correction

User authorized implementation and extension of the existing cashier-only recorder.

Objective: correct the regression proven by ISA26-09684: hiding the WhatsApp dialog
while its contact update is pending must not cancel an already confirmed operation.
Before valid confirmation, dismissal remains cancellation. Preserve save verification,
timeout, duplicate-click protection, failures, locked contacts and workflow routing.

Risk: moderate, because asynchronous form callbacks participate in submission.
No promise of durable background processing: closing/reloading the original tab
can interrupt client execution. New tabs are independent. Frappe v12 can reuse the
Sales Invoice form in the same tab, so guard invoice identity at asynchronous
boundaries, before_save and the existing final workflow handler. If the original
form has become another invoice, fail visibly without submitting that other invoice.
No direct apply_workflow calls or core changes are introduced.

Files: existing WhatsApp reference, recorder reference, new focused regression test,
existing isolated tests as necessary, README; database Sales Invoice-Client only.
Recorder collection extended to 30 November 2026 18:00 Bahrain. Preserve old traces
and version compatibility; add workflow revision and hidden-during-processing stage.

- [x] Capture private baseline with optimistic concurrency metadata.
- [x] Reproduce regression with failing isolated tests before implementation.
- [x] Patch dismissal handling and identity guards; test failures/late callbacks/navigation.
- [x] Extend recorder, preserving existing evidence; test old trace retention.
- [x] Review candidate independently; compare targeted diff and run isolated checks.
- [x] Save only the authorized Custom Script and verify committed digest.

Rollback: private before/after record and script, permissions 600/700. Restore only
this change after checking for intervening edits, save normally and reload cashier
tabs. No invoice/contact data rollback. No bench tests/migrate/restart/build or
live business transactions. No Git commit/push unless requested.


Deployed 2026-11-23 17:08:33 Bahrain; committed Custom Script content re-read and
matched SHA256 de48bf8fb612bb1618704dcf574646336d8900a1d3e78a611a9a521502469f57.
All isolated checks and independent review passed; next real cashier attempt remains
pending. For v12 missing save callbacks, preserve the save identity conservatively;
explicitly instruct full browser-tab reload/status check after timeout. Documentation
records this limitation and the companion final workflow identity check.
