"""Protect Cashflow's saved financial snapshots on v12's cached API paths.

Other reports are delegated unchanged. V12 skips the report execute method for
cached results, so its normal authorization must also run on retrieval/export.
"""
import frappe
from frappe import _

from .cashflow_forecast import (
    authorize, get_prepared_filters, resolve_accounts, get_overdue_commitments,
    normalize_excluded_accounts, normalize_generation_filters, selected_accounts,
)

REPORT = 'Cashflow Forecast'


def guard_request(report_name, filters=None, user=None):
    values = frappe.parse_json(filters) if isinstance(filters, str) else (filters or {})
    if not isinstance(values, dict):
        if report_name != REPORT:
            return False
        frappe.throw(_('Invalid report filters.'))
    name = values.get('prepared_report_name')
    saved_report = frappe.db.get_value('Prepared Report', name, 'report_name') if name else None
    if saved_report == REPORT and report_name != REPORT:
        frappe.throw(_('This snapshot belongs to Cashflow Forecast.'), frappe.PermissionError)
    if report_name != REPORT:
        return False
    if user and user != frappe.session.user:
        frappe.throw(_('Cashflow snapshots must use the current user.'), frappe.PermissionError)
    if name:
        get_prepared_filters(name)
    else:
        authorize(values.get('company'))
        selected_accounts(values.get('company'), values.get('excluded_accounts'))
    return True


def check_bank_loan_access(context):
    names = context.get('bank_loan_names') or []
    if not names:
        return
    company = (context.get('calculation_inputs') or {}).get('company')
    groups = [('Bank Loan', names), ('Bank Loan Payment', context.get('bank_loan_payment_names') or []),
              ('Journal Entry', context.get('bank_loan_journal_names') or [])]
    for kind, references in groups:
        if references and not frappe.has_permission(kind, 'read'):
            frappe.throw(_('Bank loan access has changed. Rebuild the forecast with your current permissions.'), frappe.PermissionError)
        for name in set(references):
            doc = frappe.get_doc(kind, name)
            doc.check_permission('read')
            if kind in ('Bank Loan', 'Journal Entry') and company and doc.company != company:
                frappe.throw(_('Bank loan snapshot company mismatch.'), frappe.PermissionError)
            linked = doc.get('bank_loan') if kind == 'Bank Loan Payment' else (doc.get('custom_bank_loan') if kind == 'Journal Entry' else None)
            if kind != 'Bank Loan' and linked not in names:
                frappe.throw(_('Bank loan snapshot payment link mismatch.'), frappe.PermissionError)


def check_payroll_access(result):
    rows = result.get('result') or []
    context = rows[0].get('_cashflow_context', {}) if rows else {}
    check_bank_loan_access(context)
    if context.get('sales_comparison') and not frappe.has_permission('Sales Invoice','read'):
        frappe.throw(_('Sales Invoice access has changed. Generate a new forecast with your current permissions.'),frappe.PermissionError)
    if context.get('vat_policy') in ('quarter-v2', 'quarter-v4'):
        from .sources import TAX_ACCOUNTS
        for key in ('output', 'local', 'import'):
            frappe.get_doc('Account', TAX_ACCOUNTS[key]).check_permission('read')
    budget_names = {source.get('name') for row in result.get('result', []) for source in row.get('sources', [])
                    if source.get('doctype') == 'Budget' and source.get('name')}
    if budget_names:
        if not frappe.has_permission('Budget', 'read'):
            frappe.throw(_('Budget access has changed. Generate a new forecast with your current permissions.'), frappe.PermissionError)
        for name in budget_names:
            frappe.get_doc('Budget', name).check_permission('read')
    payroll_control=context.get('payroll_reconciliation') or {}
    sensitive = bool(payroll_control) or any(source.get('doctype') in ('Salary Structure Assignment', 'Salary Slip', 'Payroll Entry')
        for row in result.get('result', []) for source in row.get('sources', []))
    if sensitive and not (frappe.has_permission('Salary Structure Assignment', 'read')
                          and frappe.has_permission('Salary Slip', 'read')):
        frappe.throw(_('Payroll access has changed. Generate a new forecast with your current permissions.'), frappe.PermissionError)
    loan_names=context.get('payroll_loan_names') or []
    if loan_names:
        if not frappe.has_permission('Loan','read'):
            frappe.throw(_('Loan access has changed. Generate a new forecast with your current permissions.'),frappe.PermissionError)
        company=(context.get('calculation_inputs') or {}).get('company')
        for name in set(loan_names):
            loan=frappe.get_doc('Loan',name);loan.check_permission('read')
            if company and loan.company!=company:
                frappe.throw(_('Loan company mismatch.'),frappe.PermissionError)
    if payroll_control.get('account'):
        account=frappe.get_doc('Account',payroll_control['account'])
        account.check_permission('read')
        company=(context.get('calculation_inputs') or {}).get('company')
        if company and account.company!=company:
            frappe.throw(_('Payroll account/company mismatch.'),frappe.PermissionError)


@frappe.whitelist()
def run(report_name, filters=None, user=None, ignore_prepared_report=False, custom_columns=None):
    from frappe.desk.query_report import run as original
    cashflow = guard_request(report_name, filters, user)
    if cashflow and filters and not ignore_prepared_report and not custom_columns:
        values = frappe.parse_json(filters) if isinstance(filters, str) else filters
        if not values.get('prepared_report_name'):
            filters = dict(values)
            # Frappe v12 finds prepared reports by exact serialized filters.
            filters['excluded_accounts'] = normalize_excluded_accounts(values.get('excluded_accounts'))
    result = original(report_name, filters, user, ignore_prepared_report, custom_columns)
    if cashflow:
        if result.get('doc'):
            saved_filters = get_prepared_filters(result['doc'].name)
            # A ledger can move outside today's groups after the snapshot was generated.
            # Recheck actual snapshot accounts, not just the current tree membership.
            rows = result.get('result') or []
            context = rows[0].get('_cashflow_context', {}) if rows else {}
            for name in context.get('accounts', []):
                account = frappe.get_doc('Account', name)
                account.check_permission('read')
                if account.company != saved_filters.get('company'):
                    frappe.throw(_('Prepared forecast account/company mismatch.'), frappe.PermissionError)
        check_payroll_access(result)
    return result


@frappe.whitelist()
def export_query():
    from frappe.desk.query_report import export_query as original
    args = frappe.local.form_dict
    if guard_request(args.get('report_name'), args.get('filters')):
        # Enforce cached-result permissions before the v12 exporter calls its
        # internal run function (which does not go through whitelist hooks).
        run(args.get('report_name'), args.get('filters'))
    return original()


@frappe.whitelist()
def download_attachment(dn):
    from frappe.core.doctype.prepared_report.prepared_report import download_attachment as original
    if frappe.db.get_value('Prepared Report', dn, 'report_name') == REPORT:
        run(REPORT, {'prepared_report_name': dn})
    return original(dn)


@frappe.whitelist()
def background_enqueue_run(report_name, filters=None, user=None):
    from frappe.desk.query_report import background_enqueue_run as original
    if guard_request(report_name, filters, user):
        filters, change = normalize_generation_filters(filters)
        review = get_overdue_commitments(filters)
        if review['items']:
            return dict(blocked=True, overdue_review=review, end_date_adjustment=change)
        import json
        result = original(report_name, json.dumps(filters), user)
        result['end_date_adjustment'] = change
        return result
    return original(report_name, filters, user)
