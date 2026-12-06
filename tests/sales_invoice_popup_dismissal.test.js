const fs=require('fs'),vm=require('vm'),assert=require('assert');
const full=fs.readFileSync(process.argv[2] || require('path').join(__dirname,'../deploy/custom_scripts/sales_invoice_whatsapp_verification.js'),'utf8');
const code=full.slice(full.indexOf('// WhatsApp verirification'),full.indexOf('// WS_RETURN_REASON_DIALOG_V1')<0?full.length:full.indexOf('// WS_RETURN_REASON_DIALOG_V1'));
const tick=()=>new Promise(r=>setImmediate(r));
async function test(mode){
 let handlers={},dialog,release,saveCallback,state='pending',saves=0,updates=0,messages=[],events=[],timers=[];
 const frm={selected_workflow_action:'Complete',doc:{doctype:'Sales Invoice',name:'ORIGINAL',docstatus:0,contact_person:'TEST_CONTACT',whatsapp_no:''},is_dirty:()=>false,set_value:(k,v)=>{updates++;frm.doc[k]=v;return Promise.resolve();},save:(action,ok,btn,fail)=>{saves++;saveCallback=()=>mode==='save_failure'?fail():ok({docs:[{doctype:'Sales Invoice',name:'ORIGINAL',docstatus:0,whatsapp_no:'97330000000'}]});}};
 const frappe={validated:true,ui:{form:{on:(dt,h)=>Object.assign(handlers,h)},Dialog:function(opts){Object.assign(this,opts);dialog=this;this.show=()=>{};this.hide=()=>this.onhide();this.get_primary_btn=()=>({prop:()=>{}});}},db:{get_doc:()=>Promise.resolve({phone_nos:[]})},call:()=>new Promise((r,j)=>release=()=>mode==='contact_failure'?j(Error('fail')):r({message:{status:'success',whatsapp_no:'97330000000'}})),msgprint:m=>messages.push(m),show_alert:()=>{}};
 vm.runInNewContext(code,{frappe,Promise,Error,setTimeout:f=>{timers.push(f);return timers.length;},clearTimeout:()=>{},window:{worldshading:{invoice_submission_diagnostics:{current:()=> 'test',record:(f,s)=>events.push(s)}}}});
 handlers.before_workflow_action(frm).then(()=>state='resolved',()=>state='rejected');await tick();
 if(mode==='cancel_before'){dialog.hide();await tick();assert.equal(state,'rejected');assert.equal(updates,0);return;}
 dialog.primary_action({country_code:'+973 Bahrain',whatsapp_no:'30000000'});
 dialog.hide();await tick();assert.equal(state,'pending','closing after Confirm must not cancel');
 if(mode==='switch_before_save')frm.doc={doctype:'Sales Invoice',name:'OTHER',docstatus:0,whatsapp_no:''};
 release();await tick();await tick();
 if(mode==='switch_before_save'){assert.equal(state,'rejected');assert.equal(updates,0);assert.equal(saves,0);assert(messages.length);return;}
 if(mode==='contact_failure'){assert.equal(state,'rejected');assert.equal(saves,0);assert(messages.length);return;}
 assert.equal(saves,1);
 if(mode==='switch_during_save')frm.doc={doctype:'Sales Invoice',name:'OTHER',docstatus:0,whatsapp_no:''};
 if(mode==='missing_save_callback') {
  timers.forEach(f=>f());await tick();assert.equal(state,'rejected');
  let duplicate='pending';handlers.before_workflow_action(frm).then(()=>duplicate='resolved',()=>duplicate='rejected');await tick();assert.equal(duplicate,'rejected');
  assert(JSON.stringify(messages).includes('Reload this browser tab'));
  assert.equal(saves,1);return;
 }
 if(mode==='timeout')timers.forEach(f=>f());
 if(mode==='switch_before_request' || mode==='timeout_switch_before_request') {
  if(mode==='timeout_switch_before_request')timers.forEach(f=>f());
  frm.doc={doctype:'Sales Invoice',name:'OTHER',docstatus:0};
  assert.throws(()=>handlers.before_save(frm),/Invoice changed/,'late preflight must not save another invoice');
  return;
 }
 if(mode==='duplicate_during_save') {
  let duplicate='pending';handlers.before_workflow_action(frm).then(()=>duplicate='resolved',()=>duplicate='rejected');await tick();assert.equal(duplicate,'rejected');assert.equal(saves,1);
 }
 if(mode==='hide_during_save')dialog.hide();
 saveCallback();await tick();await tick();
 assert.equal(state,['switch_during_save','timeout','save_failure'].includes(mode)?'rejected':'resolved');
 if(state==='rejected')assert(messages.length); // The temporary diagnostic recorder has been retired.
}

async function corePreflight() {
 const formSource=fs.readFileSync(require('path').join(__dirname,'../../frappe/frappe/public/js/frappe/form/form.js'),'utf8');
 const start=formSource.indexOf('\tvalidate_and_save('),end=formSource.indexOf('\n\tsavesubmit(',start);
 let handlers={},releaseValidation,networkCalls=0,errors=0;
 const f={validated:true,utils:{scroll_to:()=>{}},ui:{form:{on:(dt,h)=>Object.assign(handlers,h),save:()=>networkCalls++}},run_serially:tasks=>tasks.reduce((p,fn)=>p.then(fn),Promise.resolve())};
 const context={frappe:f,Promise,console:{error:()=>{}},$:()=>({prop:()=>{}})};
 vm.runInNewContext(code,context);
 const validate=vm.runInNewContext('({'+formSource.slice(start,end)+'}).validate_and_save',context);
 const frm={doc:{name:'OTHER'},__ws_whatsapp_save_invoice:'ORIGINAL',meta:{},validate_form_action:()=>{},script_manager:{trigger:event=>event==='validate'?new Promise(r=>releaseValidation=r):handlers.before_save(frm)}};
 validate.call(frm,'Save',()=>{},null,()=>errors++,()=>{},()=>{});
 await tick();releaseValidation();await tick();await tick();
 assert.equal(networkCalls,0,'installed v12 preflight must not send another invoice');assert.equal(errors,1,'installed v12 must invoke save error callback');
 console.log('PASS installed v12 delayed save preflight identity guard');
}

(async()=>{
 await corePreflight();
 const registrations=[],fake={ui:{form:{on:(dt,h)=>{if(dt==='Sales Invoice' && typeof h==='object')registrations.push(h);}}},msgprint:()=>{},validated:true};
 vm.runInNewContext(full,{frappe:fake,Promise,Error,setTimeout,clearTimeout,console});
 const last=registrations.filter(h=>h.before_workflow_action).slice(-1)[0];
 if(last && full.indexOf('// WS_RETURN_REASON_DIALOG_V1')>=0){
  let refused=false;try{await last.before_workflow_action({selected_workflow_action:'Complete',doc:{name:'OTHER'},__ws_whatsapp_completed_invoice:'ORIGINAL'});}catch(e){refused=true;}
  assert(refused,'final workflow handler must not submit a different invoice');console.log('PASS final workflow identity guard');
 }
 let failures=0;for(const mode of ['cancel_before','close_after_confirm','contact_failure','save_failure','switch_before_save','switch_during_save','timeout','switch_before_request','timeout_switch_before_request','duplicate_during_save','hide_during_save','missing_save_callback']){try{await test(mode);console.log('PASS',mode);}catch(e){failures++;console.log('FAIL',mode,e.message);}}process.exitCode=failures?1:0;})().catch(e=>{console.error(e);process.exitCode=1;});
