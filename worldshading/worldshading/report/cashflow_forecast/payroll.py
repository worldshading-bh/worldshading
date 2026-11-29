"""Payroll ledger control and forward salary estimates; no accounting writes."""
from collections import defaultdict, deque
from calendar import monthrange
from datetime import date, timedelta
from decimal import Decimal
import frappe
from .engine import money, as_date, occurrences
from .rules import salary_estimate


def salary_period(slip):
    return as_date(slip.get('end_date') or slip.get('start_date')).strftime('%Y-%m')


def cycle_start_day(slips):
    full=[]
    for slip in slips:
        if not slip.get('payroll_entry') or not slip.get('end_date'):continue
        first,last=as_date(slip['start_date']),as_date(slip['end_date'])
        if 24<=(last-first).days+1<=32 and first.day<=28 and (last+timedelta(days=1)).day==first.day:
            full.append((last,first.day))
    return max(full)[1] if full else 1


def period_bounds(month,start_day=1):
    end_month=as_date(month+'-01')
    if start_day==1:return end_month,end_month.replace(day=monthrange(end_month.year,end_month.month)[1])
    previous=end_month-timedelta(days=1)
    return previous.replace(day=start_day),end_month.replace(day=start_day-1)


def payable_lots(rows):
    """FIFO pooled liabilities; debit balances carry as prepayments, never new debt."""
    lots=deque();advance=money(0)
    for row in sorted(rows,key=lambda r:(as_date(r['date']),r.get('name') or '')):
        change=money(row.get('credit'))-money(row.get('debit'))
        if change>0:
            used=min(advance,change);advance-=used;change-=used
            if change:lots.append(dict(row,amount=change))
        elif change<0:
            remaining=-change
            while remaining and lots:
                used=min(remaining,lots[0]['amount']);lots[0]['amount']-=used;remaining-=used
                if not lots[0]['amount']:lots.popleft()
            advance+=remaining
    return list(lots),money(advance)


def reconcile_runs(rows, accrual_runs, forecast_runs=()):
    """Apply explicit posted payments to their own run, then reconcile legacy GL movements."""
    posted = defaultdict(lambda: money(0))
    unallocated = []
    accruals = []
    matchable_runs = set(accrual_runs.values()).union(forecast_runs)
    for row in rows:
        run = accrual_runs.get(row['name'])
        change = money(row.get('credit')) - money(row.get('debit'))
        if run and change > 0:
            accruals.append((run, row, change))
            continue
        for run, amount in sorted(row.get('payroll_payments', {}).items()):
            if run not in matchable_runs:
                continue
            used = min(max(-change, money(0)), money(amount))
            posted[run] += used
            change += used
        unallocated.append(dict(row, credit=max(change, money(0)), debit=max(-change, money(0))))
    for run, row, amount in sorted(accruals, key=lambda item: (as_date(item[1]['date']), item[1]['name'])):
        used = min(posted[run], amount)
        posted[run] -= used
        unallocated.append(dict(row, credit=amount-used, debit=money(0)))
    lots, advance = payable_lots(unallocated)
    return lots, advance, posted


class Payroll(object):
    def __init__(self,source):
        self.s=source

    def slips(self):
        return frappe.get_list('Salary Slip',filters={'company':self.s.company,'docstatus':1},
            fields=['name','employee','start_date','end_date','net_pay','payroll_entry','journal_entry'],
            order_by='end_date asc, name asc',limit_page_length=0)

    def booked_rows(self):
        s=self.s
        account=getattr(s,'payroll_account',None)
        if not account:frappe.throw('Set the company Payroll Payable account before forecasting payroll.')
        doc=frappe.get_doc('Account',account);doc.check_permission('read')
        if doc.company!=s.company or doc.is_group:frappe.throw('Payroll Payable account company/group mismatch.')
        rows = frappe.db.sql('''select posting_date date,voucher_type doctype,voucher_no name,
            sum(debit) debit,sum(credit) credit from `tabGL Entry`
            where company=%s and account=%s and posting_date<=%s
            group by posting_date,voucher_type,voucher_no order by posting_date,voucher_no''',
            (s.company,account,s.start),as_dict=1)
        # Read the explicit references from the posted vouchers behind the GL debits.
        # The GL controls the amount and cutoff. Journal child rows supply the run.
        references = frappe.db.sql('''select j.name, a.reference_name run,
            sum(a.debit-a.credit) amount
            from `tabJournal Entry Account` a join `tabJournal Entry` j on j.name=a.parent
            where j.company=%s and j.docstatus=1 and j.posting_date<=%s and a.account=%s
              and a.reference_type='Payroll Entry' and ifnull(a.reference_name,'')!=''
              and exists (select 1 from `tabGL Entry` g join `tabAccount` b on b.name=g.account
                          where g.voucher_type='Journal Entry' and g.voucher_no=j.name
                            and g.company=j.company and g.credit>g.debit and b.account_type in ('Bank','Cash'))
            group by j.name,a.reference_name having sum(a.debit-a.credit)>0''',
            (s.company,s.start,account),as_dict=1)
        payments = defaultdict(dict)
        for ref in references:
            payments[ref.name][ref.run] = ref.amount
        for row in rows:
            if row['doctype'] == 'Journal Entry' and row['name'] in payments:
                row['payroll_payments'] = payments[row['name']]
        return rows

    def reserve_run(self, run, amount):
        journals = self.s.journals()
        pending = journals.reserve('Payroll Entry', run, amount)
        return pending + journals.reserve_future_payroll(run, max(amount-pending, money(0)))

    def payroll_runs(self):
        s = self.s
        first = s.start.replace(day=1)
        runs = defaultdict(set)
        for run in s.documents('Payroll Entry', {'docstatus': ['<', 2], 'end_date': ['between', [first, s.end]]}):
            if run.get('end_date'):
                runs[salary_period(run)].add(run.name)
        return {period: next(iter(names)) for period, names in runs.items() if len(names)==1}

    def collect(self):
        s=self.s
        if not frappe.has_permission('Salary Structure Assignment','read') or not frappe.has_permission('Salary Slip','read'):
            s.warn('Payroll access unavailable: payroll is omitted; forecast is incomplete.');return
        slips=list(self.slips())
        self.cycle_day=cycle_start_day(slips)
        rows=self.booked_rows()
        booked={row['name'] for row in rows if row['doctype']=='Journal Entry' and money(row['credit'])>money(row['debit'])}
        linked_periods=defaultdict(set)
        linked_runs=defaultdict(set)
        for slip in slips:
            if slip.get('journal_entry') in booked:
                linked_periods[slip.journal_entry].add(salary_period(slip))
                if slip.get('payroll_entry'):
                    linked_runs[slip.journal_entry].add(slip.payroll_entry)
        accrual_runs = {name: next(iter(runs)) for name, runs in linked_runs.items() if len(runs)==1}
        self.runs_by_period = self.payroll_runs()
        forecast_runs = set(self.runs_by_period.values())
        forecast_runs.update(slip.payroll_entry for slip in slips if slip.get('payroll_entry')
            and s.start.strftime('%Y-%m')<=salary_period(slip)<=s.end.strftime('%Y-%m'))
        lots,advance,self.posted_by_run=reconcile_runs(rows,accrual_runs,forecast_runs)
        balance=money(sum((money(row['credit'])-money(row['debit']) for row in rows),money(0)))
        reserved=money(0)
        lot_months = defaultdict(int)
        for lot in lots:
            periods=linked_periods.get(lot['name'],set())
            period=next(iter(periods)) if len(periods)==1 else as_date(lot['date']).strftime('%Y-%m')
            lot_months[period] += 1
        for lot in lots:
            periods=linked_periods.get(lot['name'],set())
            period=next(iter(periods)) if len(periods)==1 else as_date(lot['date']).strftime('%Y-%m')
            payday=max(as_date(period+'-28'),as_date(lot['date']))
            amount=lot['amount']
            run = accrual_runs.get(lot['name'])
            amount_reserved = self.reserve_run(run, amount) if run else money(0)
            if lot_months[period]==1:
                first = as_date(period+'-01')
                last = first.replace(day=monthrange(first.year,first.month)[1])
                amount_reserved += s.journals().reserve_payable(s.payroll_account,
                    amount-amount_reserved,not_before=first,not_after=last,
                    description='Unlinked payroll payment provisionally offsets booked payroll')
            reserved+=amount_reserved
            s.event(s.due(payday,'Recorded payroll balance'),'payroll',amount-amount_reserved,
                'Account',s.payroll_account,'Recorded payroll balance to reconcile',
                related_doctype=lot['doctype'],related_name=lot['name'],
                related_documents=[dict(doctype='Payroll Entry',name=run)] if run else [])
        s.payroll_reconciliation=dict(account=s.payroll_account,balance=str(balance),prepayment=str(advance),
            scheduled=str(reserved),remaining=str(money(sum((lot['amount'] for lot in lots),money(0))-reserved)),
            cutoff=str(s.start),cycle_start_day=self.cycle_day,basis='Posted Payroll Payable ledger; exact balance, including rounding differences')
        # Historical slips explain recorded liabilities; they are not added again.
        old_unverified=[slip for slip in slips if salary_period(slip)<s.start.strftime('%Y-%m') and slip.get('journal_entry') not in booked]
        if old_unverified:
            s.warn('{0} historical Salary Slips lack a verified Payroll Payable booking link; review their bookings/payments. They are not assumed paid or added on top of the recorded ledger balance: {1}.'.format(
                len(old_unverified),', '.join(slip.name for slip in old_unverified[:8])))
        actual=defaultdict(list)
        for slip in slips:
            period=salary_period(slip)
            if period>=s.start.strftime('%Y-%m') and period<=s.end.strftime('%Y-%m'):
                actual[(slip.employee,period)].append(slip)
        batches=defaultdict(lambda:money(0));batch_links=defaultdict(list)
        for (employee,period),employee_slips in actual.items():
            if len(employee_slips)>1:
                s.warn('{0}: multiple submitted Salary Slips ending in {1}; review payroll before relying on this period. No duplicate slips or estimate added.'.format(employee,period));continue
            slip=employee_slips[0]
            if slip.get('journal_entry') in booked:continue
            batch=slip.get('payroll_entry') or slip.name
            batches[(period,batch)]+=money(slip.net_pay)
            batch_links[(period,batch)].append(slip)
        for (period,batch),total in batches.items():
            if total<=0:
                if total<0:s.warn('{0}: negative net salary needs review; no automatic cash receipt assumed.'.format(batch))
                continue
            linked=batch_links[(period,batch)]
            is_batch=bool(linked[0].get('payroll_entry'))
            if is_batch:
                paid = min(total,self.posted_by_run[batch])
                self.posted_by_run[batch] -= paid
                total -= paid
            pending = self.reserve_run(batch,total) if is_batch and total else money(0)
            s.event(s.due(as_date(period+'-28'),batch+' payroll'),'payroll',max(total-pending,money(0)),
                'Payroll Entry' if is_batch else 'Salary Slip',batch,
                'Submitted Salary Slip net pay; salary month '+period,
                related_documents=[dict(doctype='Salary Slip',name=slip.name) for slip in linked])
        self.estimates(actual,advance)
        for run, amount in sorted(self.posted_by_run.items()):
            if amount:
                s.warn('{0}: posted payroll payments exceed the matched payroll amount by {1:,.3f}; review the difference.'.format(run,amount))

    def loan_repayments(self,employees,first,last):
        """Read permitted active loans and their unpaid schedules once per run."""
        result=defaultdict(list)
        if not employees:return result
        if not frappe.has_permission('Loan','read'):
            self.s.warn('Loan read access unavailable; future salary estimates do not include employee loan deductions.')
            return result
        loans=frappe.get_list('Loan',filters={'company':self.s.company,'docstatus':1,'repay_from_salary':1,
            'applicant_type':'Employee','applicant':['in',sorted(set(employees))],'status':'Disbursed'},
            fields=['name','applicant','total_payment','total_amount_paid'],limit_page_length=0)
        eligible={loan.name:loan.applicant for loan in loans if money(loan.total_amount_paid)<money(loan.total_payment)}
        names=sorted(eligible)
        # Parameterized batches keep query size bounded for large payrolls. The
        # parent names come only from the permission-filtered Loan read above.
        for offset in range(0,len(names),500):
            batch=names[offset:offset+500]
            rows=frappe.db.sql("""select parent loan,payment_date,total_payment from `tabRepayment Schedule`
                where parenttype='Loan' and parent in ({0}) and payment_date between %s and %s
                and ifnull(paid,0)=0 order by payment_date,name""".format(','.join(['%s']*len(batch))),
                tuple(batch)+(first,last),as_dict=1)
            for row in rows:
                amount=money(row.total_payment)
                if amount>0:result[eligible[row.loan]].append(dict(loan=row.loan,date=as_date(row.payment_date),amount=amount))
        return result

    def estimates(self,actual,advance=0):
        s=self.s
        submitted_periods = {period for _, period in actual}
        paydays = [payday for payday in occurrences(date(s.start.year,s.start.month,28),
            s.start.replace(day=1),s.end,1) if payday.strftime('%Y-%m') not in submitted_periods]
        s.payroll_loan_names=[]
        if advance:
            s.warn('Payroll Payable has a debit balance of {0:,.3f}; review salary prepayments. It is not automatically deducted from unrelated future employees.'.format(advance))
        if not paydays:
            return
        assignments=defaultdict(list)
        for assignment in s.documents('Salary Structure Assignment',{'docstatus':1,'from_date':['<=',s.end]}):
            assignments[assignment.employee].append(assignment)
        for values in assignments.values():values.sort(key=lambda a:(as_date(a.from_date),a.creation),reverse=True)
        earliest,_=period_bounds(s.start.strftime('%Y-%m'),getattr(self,'cycle_day',1))
        employees={employee.name:employee for employee in s.documents('Employee',{'status':'Active'})}
        for employee in s.documents('Employee',{'status':'Left','relieving_date':['>=',earliest]}):employees[employee.name]=employee
        employees=list(employees.values())
        last_period=period_bounds(paydays[-1].strftime('%Y-%m'),getattr(self,'cycle_day',1))[1]
        estimated=[e.name for e in employees if assignments.get(e.name)]
        loans=self.loan_repayments(estimated,earliest,last_period)
        for payday in paydays:
            period=payday.strftime('%Y-%m');first,last=period_bounds(period,getattr(self,'cycle_day',1))
            period_days=(last-first).days+1
            estimates=[]
            for employee in employees:
                if employee.date_of_joining and as_date(employee.date_of_joining)>last:continue
                if employee.relieving_date and as_date(employee.relieving_date)<first:continue
                active_from=max(first,as_date(employee.date_of_joining)) if employee.date_of_joining else first
                choices=[a for a in assignments.get(employee.name,[]) if as_date(a.from_date)<=active_from]
                if not choices:
                    if assignments.get(employee.name):
                        s.warn('{0}: no assignment effective at employment/period start {1}.'.format(employee.name,active_from))
                    continue
                assignment=choices[0]
                if any(active_from<as_date(a.from_date)<=last for a in assignments[employee.name]):
                    s.warn('{0}: salary assignment changes within {1}; baseline uses the starting assignment.'.format(employee.name,period))
                structure=s.read_document('Salary Structure',assignment.salary_structure)
                if structure.payroll_frequency!='Monthly' or structure.salary_slip_based_on_timesheet:
                    s.warn('{0}: non-monthly/timesheet salary cannot be estimated.'.format(employee.name));continue
                active_to=min(last,as_date(employee.relieving_date)) if employee.relieving_date else last
                fraction=Decimal(max((active_to-active_from).days+1,0))/Decimal(period_days)
                context=dict(employee.as_dict());context.update(base=assignment.base,variable=assignment.variable,start_date=first,end_date=last,
                    total_working_days=period_days,payment_days=(active_to-active_from).days+1)
                components=[dict(row.as_dict(),parentfield=field) for field in ('earnings','deductions') for row in structure.get(field)]
                try:amount=salary_estimate(components,context,lambda expression,values:frappe.safe_eval(expression,eval_locals=values),fraction)
                except Exception as exc:
                    s.warn('{0}: salary formula unavailable ({1}); estimate omitted.'.format(employee.name,type(exc).__name__));continue
                if amount<0:
                    s.warn('{0}: estimated salary is negative; no automatic cash receipt assumed.'.format(employee.name));continue
                before_loan=amount
                repayments=[row for row in loans.get(employee.name,[]) if first<=row['date']<=last]
                loan_total=sum((money(row['amount']) for row in repayments),money(0))
                loan_names=sorted({row['loan'] for row in repayments})
                s.payroll_loan_names=sorted(set(s.payroll_loan_names+loan_names))
                amount=max(before_loan-loan_total,money(0))
                if loan_total>before_loan:
                    s.warn('{0}: loan repayments {1:,.3f} exceed estimated salary {2:,.3f} for {3}; cash payroll is zero. Review {4}.'.format(
                        employee.name,loan_total,before_loan,period,', '.join(loan_names)))
                if amount:
                    estimates.append((assignment.name,before_loan,loan_total,amount,loan_names))
            self.emit_estimate(payday,period,estimates)

    def emit_estimate(self,payday,period,estimates):
        if not estimates:
            return
        s = self.s
        total = sum(row[3] for row in estimates)
        run = getattr(self,'runs_by_period',{}).get(period)
        remaining = total
        if run:
            paid = min(total,self.posted_by_run[run])
            self.posted_by_run[run] -= paid
            remaining -= paid
            scheduled = self.reserve_run(run,remaining) if remaining else money(0)
            remaining -= scheduled
            if paid or scheduled:
                s.warn('{0}: payroll payment recorded before Salary Slips were submitted. Coverage is provisional.'.format(run))
        references = [dict(doctype='Loan',name=name) for name in sorted({name for row in estimates for name in row[4]})]
        single = len(estimates)==1
        if not single:
            references.extend(dict(doctype='Salary Structure Assignment',name=row[0]) for row in estimates)
        if run:
            references.append(dict(doctype='Payroll Entry',name=run))
        s.event(s.due(max(payday,s.start),'Estimated payroll'),'payroll',remaining,
            'Salary Structure Assignment' if single else None,estimates[0][0] if single else None,
            'Estimated payroll from Salary Structures; {0}'.format(period),original_due_date=payday if payday<s.start else None,
            payroll_estimate=True,
            salary_before_loan=sum(row[1] for row in estimates),loan_repayment=sum(row[2] for row in estimates),
            salary_after_loan=total,related_documents=references)
