"""Journal Entry output for a Fixed Expense schedule."""
from collections import defaultdict
import json
import math

import frappe
from frappe import _
from frappe.utils import flt, getdate, nowdate
from worldshading.api import fixed_expense_payments as payments
from worldshading.api.fixed_expense_workflow import require_approved_expense


def setup_fields():
    doctype = 'Journal Entry'
    after = 'user_remark'
    fields = (
        ('custom_fixed_expense', 'Fixed Expense', 'Link', 'Fixed Expense', 0),
        ('custom_expense_due_date', 'Expense Due Date', 'Date', None, 0),
        ('custom_expense_amount', 'Expense Amount', 'Currency', None, 0),
        ('custom_adjustment_reason', 'Adjustment Reason', 'Small Text', None, 0),
        ('custom_close_remaining_balance', 'Close Remaining Balance', 'Check', None, 0),
        ('custom_expense_snapshot', 'Expense Snapshot', 'Long Text', None, 1),
        ('custom_next_balance_due_date', 'Next Balance Due Date', 'Date', None, 1),
    )
    for name, label, fieldtype, options, hidden in fields:
        if not frappe.db.exists('Custom Field', doctype + '-' + name):
            frappe.get_doc(dict(doctype='Custom Field', dt=doctype, fieldname=name, label=label,
                fieldtype=fieldtype, options=options, insert_after=after, hidden=hidden, no_copy=1,
                read_only=int(name not in ('custom_adjustment_reason', 'custom_close_remaining_balance')),
                depends_on='eval:doc.custom_fixed_expense')).insert()
        after = name
    frappe.db.add_index(doctype, ['custom_fixed_expense', 'custom_expense_due_date'], 'fixed_expense_due_index')


def new_snapshot(source):
    source.check_permission('read')
    require_approved_expense(source)
    source.validate()
    precision = frappe.new_doc('Journal Entry').precision('total_debit')
    rate = source.estimate_exchange_rate if source.currency != source.company_currency else 1
    items = []
    for row in source.accounts:
        net = flt(row.net_amount * rate, precision)
        items.append(dict(account=row.account, account_head=row.account_head, rate=row.rate,
                          net_amount=net, tax_amount=flt(net * row.rate / 100, precision)))
    return dict(company=source.company, currency=source.currency, company_currency=source.company_currency,
                currency_exchange_tolerance=source.currency_exchange_tolerance,
                amount=flt(sum(r['net_amount'] + r['tax_amount'] for r in items), precision),
                amount_type=source.amount_type, precision=precision, items=items)


def debit_accounts(items):
    totals = defaultdict(float)
    for row in items:
        totals[row['account']] += row['net_amount']
        if row['tax_amount']:
            totals[row['account_head']] += row['tax_amount']
    return totals


def make_journal(source, due_date):
    require_approved_expense(source)
    source.validate_payment_defaults()
    if not source.payment_account:
        frappe.throw(_('Set a Payment Account on the Fixed Expense before creating its Journal Entry.'))
    source, rows, snapshot, state = payments._state(source.name, due_date)
    payments._available(state)
    journal = frappe.new_doc('Journal Entry')
    journal.check_permission('create')
    journal.update(dict(company=source.company, voucher_type='Journal Entry', transaction_type='Other Expenses',
        posting_date=nowdate(), user_remark=_('Fixed Expense {0}: {1}, due {2}').format(
            source.name, source.expense_name, due_date), custom_fixed_expense=source.name,
        custom_expense_due_date=getdate(due_date), custom_expense_amount=state['remaining'],
        custom_expense_snapshot=json.dumps(snapshot)))
    from frappe.model.workflow import get_workflow_name, get_workflow
    if get_workflow_name('Journal Entry'):
        workflow = get_workflow('Journal Entry')
        journal.set(workflow.workflow_state_field, workflow.states[0].state)
    debits = debit_accounts(payments.allocate_rows(snapshot['items'], state['remaining'], snapshot['precision']))
    if source.payment_account in debits:
        frappe.throw(_('The Payment Account must differ from the debit accounts.'))
    center = source.cost_center or frappe.db.get_value('Company', source.company, 'cost_center')
    for account, debit, credit in [(a, v, 0) for a, v in debits.items() if v] + [
            (source.payment_account, 0, state['remaining'])]:
        journal.append('accounts', dict(account=account, account_currency=source.company_currency,
            exchange_rate=1, debit=debit, credit=credit, debit_in_account_currency=debit,
            credit_in_account_currency=credit, cost_center=center))
    journal.total_debit = journal.total_credit = state['remaining']
    return journal


def validate_journal(doc, method=None):
    old = doc.get_doc_before_save()
    if old and old.get('custom_fixed_expense'):
        for field in payments.MANAGED_FIELDS[:2]:
            if str(old.get(field) or '') != str(doc.get(field) or ''):
                frappe.throw(_('The Fixed Expense and Expense Due Date cannot be changed after saving.'))
    if not doc.get('custom_fixed_expense'):
        return
    if doc.get('custom_bank_loan'):
        frappe.throw(_('A Journal Entry cannot pay both a Bank Loan and a Fixed Expense.'))
    source, rows, snapshot, state = payments._state(doc.custom_fixed_expense,
        doc.get('custom_expense_due_date'), ('Journal Entry', doc.name))
    source.check_permission('read')
    if not old or not old.get('custom_fixed_expense'):
        require_approved_expense(source)
        payments.require_payment_document(source, 'Journal Entry')
    payments._available(state)
    if doc.company != source.company or doc.voucher_type != 'Journal Entry' or doc.multi_currency:
        frappe.throw(_('Use a company-currency Journal Entry for this Fixed Expense.'))
    allowed = set(debit_accounts(snapshot['items']))
    credits = []
    for row in doc.accounts:
        debit, credit = row.debit, row.credit
        if (not all(math.isfinite(flt(v)) and flt(v) >= 0 for v in (debit, credit))
                or bool(debit) == bool(credit)):
            frappe.throw(_('Each Fixed Expense journal row needs one positive debit or credit.'))
        if credit:
            credits.append(row)
        elif row.account not in allowed:
            frappe.throw(_('Use the debit accounts from this Fixed Expense.'))
        if row.reference_type or row.reference_name or row.party_type or row.party:
            frappe.throw(_('Fixed Expense Journal Entry rows cannot reference other transactions or parties.'))
    if len(credits) != 1 or credits[0].account in allowed:
        frappe.throw(_('Credit one Bank or Cash account for this Fixed Expense.'))
    bank = frappe.db.get_value('Account', credits[0].account,
        ['company', 'account_type', 'account_currency', 'disabled', 'is_group'], as_dict=True)
    if (not bank or bank.company != source.company or bank.account_type not in ('Bank', 'Cash')
            or bank.account_currency != snapshot['company_currency'] or bank.disabled or bank.is_group):
        frappe.throw(_('Select an enabled Bank or Cash account in company currency.'))
    doc.custom_expense_amount = state['remaining']
    doc.custom_expense_snapshot = json.dumps(snapshot)
    doc.custom_next_balance_due_date = old.get('custom_next_balance_due_date') if old else None
    payments.apply_adjustment(doc, snapshot, state, doc.total_debit)


def protect_history(doc, method=None):
    old = doc.get_doc_before_save()
    if not (doc.get('custom_fixed_expense') or (old and old.get('custom_fixed_expense'))):
        return
    fields = payments.MANAGED_FIELDS + ('company', 'posting_date', 'total_debit', 'total_credit',
        'custom_bank_loan', 'custom_expense_amount', 'custom_close_remaining_balance',
        'custom_adjustment_reason', 'custom_next_balance_due_date')
    if any(old.get(f) != doc.get(f) for f in fields):
        frappe.throw(_('Fixed Expense Journal Entry payment details cannot be edited after submission.'))
