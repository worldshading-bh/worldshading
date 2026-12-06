const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const full=fs.readFileSync(process.argv[2] || path.join(__dirname,'../deploy/custom_scripts/sales_invoice_whatsapp_verification.js'),'utf8');
const start=full.indexOf('// WhatsApp verirification'),end=full.indexOf('// WS_RETURN_REASON_DIALOG_V1');
const code=full.slice(start,end<0?full.length:end);
const sm=fs.readFileSync(path.join(__dirname,'../../frappe/frappe/public/js/frappe/form/script_manager.js'),'utf8');
const rq=fs.readFileSync(path.join(__dirname,'../../frappe/frappe/public/js/frappe/request.js'),'utf8');
(async()=>{
 for(const action of ['Complete','Request Return','Approve Return']){
  let handler,continued=false;
  const frm={doctype:'Sales Invoice',docname:'RETURN',selected_workflow_action:action,doc:{doctype:'Sales Invoice',name:'RETURN',is_return:1}};
  const frappe={ui:{form:{on:(dt,h)=>handler=h.before_workflow_action}},request:{ajax_count:3,waiting_for_ajax:[]},get_doc:()=>frm.doc,run_serially:tasks=>tasks.reduce((p,f)=>p.then(f),Promise.resolve())};
  const ctx={frappe,Promise};vm.runInNewContext(code,ctx);
  vm.runInNewContext(rq.slice(rq.indexOf('frappe.after_server_call ='),rq.indexOf('frappe.after_ajax =')),ctx);
  const trigger=vm.runInNewContext('({'+sm.slice(sm.indexOf('\ttrigger: function('),sm.indexOf('\n\thas_handlers:'))+'}).trigger',ctx);
  trigger.call({frm,get_handlers:()=>({new_style:[handler],old_style:[]})},'before_workflow_action').then(()=>continued=true);
  await new Promise(r=>setImmediate(r));assert(continued,action+' WhatsApp skip must not wait on unrelated AJAX');assert.equal(frappe.request.waiting_for_ajax.length,0);
  console.log('PASS WhatsApp skip',action,'with 3 unrelated requests pending');
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
