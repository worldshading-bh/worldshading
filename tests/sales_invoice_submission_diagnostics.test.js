const assert=require('assert'),fs=require('fs'),vm=require('vm');
const source=()=>fs.readFileSync(require('path').join(__dirname, '../deploy/custom_scripts/sales_invoice_submission_diagnostics.js'),'utf8');
class FixedDate extends Date { constructor(value){super(arguments.length ? value : '2026-11-22T09:00:00Z');} static now(){return Date.parse('2026-11-22T09:00:00Z');} }
function setup(user, storage, fail){
 const listeners={},ajax={},handlers={}; let timers=[];
 const w={location:{hostname:'erp.worldshading.com'},performance:{now:()=>100},addEventListener:(n,f)=>listeners[n]=f,removeEventListener:()=>{},localStorage:{getItem:k=>{if(fail)throw Error();return storage[k]||null},setItem:(k,v)=>{if(fail)throw Error();storage[k]=v}},worldshading:{}};
 const f={session:{user:user||'cashier.ht2@worldshading.com'},ajax_count:2,request:{ajax_count:2,waiting_for_ajax:[1]},ui:{form:{on:(d,h)=>Object.assign(handlers,h)}},msgprint:()=>{}};
 const c={window:w,document:{},frappe:f,$:()=>({on:(n,fn)=>ajax[n]=fn,off:()=>{}}),Date:FixedDate,Math,JSON,Promise,setTimeout:fn=>{timers.push(fn);return timers.length},clearTimeout:()=>{},Blob:function(){},URL:{},console};vm.runInNewContext(source(),c);
 return {w,f,c,ajax,listeners,handlers,api:w.worldshading.invoice_submission_diagnostics};
}
const storage={},s=setup(null,storage),frm={doc:{doctype:'Sales Invoice',name:'ISA26-TEST',docstatus:0,contact_person:'SECRET CONTACT'},selected_workflow_action:'Complete',is_dirty:()=>false};
assert(s.api);let id=s.api.begin(frm);s.api.record(frm,'confirmation_confirmed',{phone:'SECRET PHONE',token:'SECRET TOKEN'},id);
assert(!JSON.stringify(storage).includes('SECRET'));assert.equal(s.api.export_for_invoice(frm).attempts.length,1);
let id2=s.api.begin(frm);s.api.record(frm,'invoice_save_confirmed',{},id);assert.equal(s.api.export_for_invoice(frm).attempts[0].events.slice(-1)[0].stage,'invoice_save_confirmed');
for(let i=0;i<80;i++)s.api.record(frm,'invoice_save_start',{},id2);assert(s.api.export_for_invoice(frm).attempts[1].events.length<=60);
const re=setup(null,storage);assert.equal(re.api.export_for_invoice(frm).attempts.length,2);
assert(!setup('other',{}).api);const blocked=setup(null,{},true);blocked.api.begin(frm);assert.equal(blocked.api.export_for_invoice(frm).storage_available,false);
const corrupt={};corrupt[Object.keys(storage)[0]]='broken';assert(setup(null,corrupt).api);
vm.runInNewContext(source(),s.c);assert.strictEqual(s.w.worldshading.invoice_submission_diagnostics,s.api);
const b=setup(null,storage);b.api.begin(frm);s.api.record(frm,'return_handler_skipped',{},id2);assert.equal(setup(null,storage).api.export_for_invoice(frm).attempts.length,3);
for(let i=0;i<55;i++)s.api.begin(frm);assert(s.api.export_for_invoice(frm).attempts.length<=50);
console.log('PASS pilot, privacy, bounds, reload, late callbacks, unavailable/corrupt storage, duplicate install, cross-tab merge');
const net=setup(null,{});const nid=net.api.begin(frm);
const send=net.ajax['ajaxSend.wsInvoiceDiagnostics'],complete=net.ajax['ajaxComplete.wsInvoiceDiagnostics'];
let xhr={status:403,responseJSON:{exc:'SECRET TOKEN'}};
send(null,xhr,{url:'/api/method/frappe.model.workflow.apply_workflow',data:'doc='+encodeURIComponent(JSON.stringify(frm.doc))});complete(null,xhr);
let events=net.api.export_for_invoice(frm).attempts[0].events;
assert(events.some(e=>e.stage==='workflow_request_completed'&&e.http_status===403));assert(!events.some(e=>e.stage==='submitted_confirmed'));
xhr={status:200,responseJSON:{message:Object.assign({},frm.doc,{docstatus:1})}};
send(null,xhr,{url:'/api/method/frappe.model.workflow.apply_workflow',data:{doc:JSON.stringify(frm.doc)}});complete(null,xhr);
assert(net.api.export_for_invoice(frm).attempts[0].events.some(e=>e.stage==='submitted_confirmed'));
net.api.begin(frm);xhr={status:200};send(null,xhr,{url:'/api/method/frappe.client.get?doctype=Contact&name=SECRET%20CONTACT'});complete(null,xhr);
assert(net.api.export_for_invoice(frm).attempts[1].events.some(e=>e.endpoint==='contact_read'));
assert(!JSON.stringify(net.api.export_for_invoice(frm)).includes('SECRET'));
const shared={},first=setup(null,shared);const firstid=first.api.begin(frm);const second=setup(null,shared);first.api.record(frm,'submitted_confirmed',{},firstid);second.api.begin(frm);
assert(setup(null,shared).api.export_for_invoice(frm).attempts[0].events.some(e=>e.stage==='submitted_confirmed'));
console.log('PASS AJAX GET/POST, 403, confirmed submission, payload privacy, same-row cross-tab retention');
if(process.argv[2]){
 const all=[],context={window:{location:{hostname:'erp.worldshading.com'},worldshading:{}},frappe:{session:{user:'other'},ui:{form:{on:(dt,h)=>{if(dt==='Sales Invoice' && typeof h==='object')all.push(h);}}}},Promise,console,setTimeout,clearTimeout};
 vm.runInNewContext(fs.readFileSync(process.argv[2],'utf8'),context);
 const workflow=all.filter(h=>h.before_workflow_action).map(h=>h.before_workflow_action);assert.equal(workflow.length,3,'no extra workflow handler');
 assert(workflow[0](frm).then);assert(workflow[2](frm).then);
 const field=all.filter(h=>h.onload && h.onload.toString().includes("get_docfield('is_free_product')"))[0];assert(field);
 field.onload({fields_dict:{}});field.onload({fields_dict:{items:{grid:{get_docfield:()=>null}}}});
 let toggled=false;field.onload({fields_dict:{items:{grid:{get_docfield:()=>({}),toggle_enable:()=>{toggled=true;}}}}});assert(toggled);
 console.log('PASS full candidate registration, no-op workflow promises, optional grid safety');
}
// Extension must retain v1 evidence and continue after the old pilot deadline.
const oldEvidence={},oldPilot=setup(null,oldEvidence);oldPilot.api.begin(frm);
const oldKey=Object.keys(oldEvidence)[0],oldRows=JSON.parse(oldEvidence[oldKey]);delete oldRows[0].workflow_revision;oldEvidence[oldKey]=JSON.stringify(oldRows);
const savedNow=FixedDate.now;FixedDate.now=()=>Date.parse('2026-11-25T09:00:00Z');
const extended=setup(null,oldEvidence);assert.equal(extended.api.export_for_invoice(frm).attempts.length,1,'retain old trace');
assert(extended.api.begin(frm),'collect after old expiry');
assert.equal(extended.api.export_for_invoice(frm).attempts[1].workflow_revision,'2026-11-25.1');
extended.api.record(frm,'confirmation_hidden_processing');
assert(extended.api.export_for_invoice(frm).attempts[1].events.some(e=>e.stage==='confirmation_hidden_processing'));
extended.ajax['page-change.wsInvoiceDiagnostics']();
let navXhr={status:200,responseJSON:{message:Object.assign({},frm.doc,{docstatus:1})}};
extended.ajax['ajaxSend.wsInvoiceDiagnostics'](null,navXhr,{url:'/api/method/frappe.model.workflow.apply_workflow',data:{doc:JSON.stringify(frm.doc)}});
extended.ajax['ajaxComplete.wsInvoiceDiagnostics'](null,navXhr);
assert(extended.api.export_for_invoice(frm).attempts[1].events.some(e=>e.stage==='submitted_confirmed'),'correlate original invoice after page navigation');
FixedDate.now=()=>Date.parse('2026-12-01T09:00:00Z');assert.equal(extended.api.begin(frm),null,'stop after extended expiry');FixedDate.now=savedNow;
console.log('PASS extended expiry, old evidence retention, revision, processing dismissal and navigation correlation');

assert.equal(s.api.export_for_invoice(frm).attempts.slice(-1)[0].events[0].ajax_count,2,'read installed v12 request.ajax_count');
