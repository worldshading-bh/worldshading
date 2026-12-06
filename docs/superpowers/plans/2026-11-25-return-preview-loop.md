# Stop discounted-return rounding preview loop

User authorized stopping repeated requests affecting ISA26-09751. Read-only inspection
found a discounted full non-POS return; the installed tax calculator visits pre-discount
and post-discount totals. The single-entry preview cache replaced one snapshot with the
other. A positive final response recalculated, replacing both entries again and issuing
new requests. Offline reproduction grew requests 2,4,6,8,10,12 without user interaction.
Separately, WhatsApp's return/no-action early exits returned undefined, causing installed
Frappe v12 ScriptManager to wait for global AJAX completion. Browser supplied counts
were 3 active requests and 3 waiting callbacks. Their combination explains starvation.

Changes:
- Per-form bounded eight-snapshot preview cache, including pending and null results.
- Reject evicted/replaced-cache responses; apply only to matching current snapshots.
- Preserve existing calculator math and backend eligibility/final validation.
- Return Promise.resolve() for the two skipped WhatsApp paths. Real workflow handlers
  and permissions still execute; no direct submission or automatic retry added.
- Read frappe.request.ajax_count in diagnostics; workflow revision 2026-11-25.1.

Risks: async preview timing and stale responses. Existing stale row/tax/quantity tests
pass. Test-first discounted two-pass reproduction failed before patch and now retains
only two requests across ten recalculations; original rounded result preserved. Existing
client-rounding scenarios and fourteen WhatsApp cases pass. Popup/navigation safety
suite passes. New installed-ScriptManager tests confirm Complete, Request Return and
Approve Return skip WhatsApp without waiting for three unrelated requests. Recorder
retention, expiry, navigation and correct counter checks pass. Independent review found
no blockers. No browser-driven production invoice test was performed.

Deployment: 2026-11-25 14:32:49 Bahrain. Custom Script re-read digest verified;
Sales Invoice metadata checked to contain BOTH updated hook JavaScript and custom script.
Normal Custom Script save performs targeted metadata invalidation. No bench command,
restart, migrate, broad cache clear or actual invoice submission run. Existing browser
tabs must reload. Check current invoice status before another Complete click because
prior pending handlers may resume when unrelated requests drain.

Private backup: /home/erpadmin/frappe-bench/private-diagnostics/return-preview-loop-20261125
(rounding-before.js, before.json, before.js, after.js, deployment.json; mode600/700).
Rollback: verify no intervening edits; reverse only the rounding-cache diff and this
Custom Script delta, save the Custom Script normally and reload browser tabs. Whole-file
restoration requires checking for newer work. No accounting data rollback is needed.
Recorder remains cashier-only through 30 November 2026 18:00 Bahrain.
