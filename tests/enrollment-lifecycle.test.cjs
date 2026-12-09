'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
const basic={status:'INVITED',revision:1,enrollmentId:'synthetic',membershipType:'MEMBRO_INGRESSANTE',registration:{fullName:'Pessoa Sintética',email:'pessoa@example.invalid',rga:'202610001',phone:'+5566999990000'},entrySemester:{year:2026,semester:1},expiresAt:Date.now()+100000};
const full={...basic,status:'ACCEPTED',revision:2,profile:{courseId:'AGRO'},courseConfirmed:true,missing:['cpf'],courses:[{id:'AGRO',name:'Agronomia',institution:'UFMT',campus:'Sinop'}],norms:[{id:'REG',version:'V1',label:'Regimento vigente',pdfUrl:'https://example.invalid/reg'}],normTermVersion:'TERM',acknowledgement:'Tomei ciência',imageTerm:{version:'IMG',text:'Imagem, voz e nome',purpose:'Teste'}};
test('verified invite opens with basic data, exposes RH category and needs no private profile',async()=>{
 const {enrollmentHtml}=await import('../src/session/enrollment.mjs');
 const doc=new JSDOM(enrollmentHtml(basic)).window.document;
 assert.match(doc.body.textContent,/Membro ingressante/);assert.match(doc.body.textContent,/2026\/1/);
 assert(!doc.querySelector('[name=cpf],[name=birthDate],[name=rga],[name=membershipType]'));
 assert(doc.querySelector('[data-enrollment-action=ACCEPT]'));assert(doc.querySelector('[data-enrollment-decline]'));
 const direct=new JSDOM(enrollmentHtml({...basic,membershipType:'MEMBRO_EFETIVO'})).window.document;
 assert.match(direct.body.textContent,/Membro efetivo/);
});
test('candidate simplifies authorizations, completes enrollment in one action and enters with existing session',async t=>{
 const {createEnrollmentView}=await import('../src/session/enrollment.mjs');
 const dom=new JSDOM('<main></main>'),target=dom.window.document.querySelector('main'),actions=[];
 const current={...full,profile:{...full.profile}},calls=[];
 const original=global.FormData;global.FormData=dom.window.FormData;t.after(()=>{global.FormData=original;dom.window.close();});
 const client={open:async()=>({ok:true,data:basic}),read:async()=>({ok:true,data:{...current,profile:{...current.profile}}}),submit:async(rev,action,payload)=>{
  actions.push(action);calls.push({rev,payload});
  if(action==='SAVE'){Object.assign(current.profile,payload.profile);current.missing=[];current.revision++;}
  if(action==='ACKNOWLEDGE'){current.normAcknowledgement={at:Date.now()};current.normAcknowledgementCurrent=true;current.revision++;}
  if(action==='IMAGE'){current.imageManifestation={state:payload.choice};current.revision++;}
  return {receipt:{state:'COMPLETED'}};
 }};
 let activated=0;const view=createEnrollmentView({target,client,auth:{capture:()=>1,assert:()=>{}},onActivated:async()=>{activated++;}});
 await view.open();
 async function click(selector){target.querySelector(selector).click();await new Promise(setImmediate);}
 await click('[data-enrollment-action=ACCEPT]');
 assert.equal(target.querySelector('a').href,full.norms[0].pdfUrl);
 assert.match(target.textContent,/Agronomia · UFMT · Sinop/);assert(!target.querySelector('[name=courseId]'));
 // No redundant confirmation buttons and zero pre-checked declarations
 assert(!target.querySelector('[data-enrollment-action=ACKNOWLEDGE]'));
 assert(!target.querySelector('[data-image-ack]'));
 assert.equal(target.querySelector('[name=optionalCommunications]').checked,false);
 assert.equal(target.querySelector('[data-norm-ack]').checked,false);
 assert.equal(target.querySelectorAll('input[name=imageChoice]:checked').length,0);

 // Local guard rejects missing mandatory fields/norms without calling Core
 target.querySelector('[data-enrollment-submit-all]').click();await new Promise(setImmediate);
 assert.deepEqual(actions,['ACCEPT']);
 assert.equal(target.querySelector('[data-enrollment-feedback]').dataset.enrollmentState,'DEFINITIVE_ERROR');

 target.querySelector('[name=cpf]').value='52998224725';
 target.querySelector('[name=city]').value='Sinop';
 target.querySelector('[name=city]').dispatchEvent(new dom.window.Event('input',{bubbles:true}));
 target.querySelector('[data-norm-ack]').checked=true;
 target.querySelector('input[name=imageChoice][value=DECLINED]').checked=true;
 target.querySelector('input[name=imageChoice][value=DECLINED]').dispatchEvent(new dom.window.Event('change',{bubbles:true}));

 await click('[data-enrollment-submit-all]');
 assert.deepEqual(actions,['ACCEPT','SAVE','ACKNOWLEDGE','IMAGE','COMPLETE']);
 assert.equal(current.profile.city,'Sinop');
 assert(!Object.hasOwn(calls[1].payload.profile,'rga'));
 assert(!Object.hasOwn(calls[1].payload.profile,'imageChoice'));
 assert.equal(calls[2].rev,3);assert.equal(calls[3].rev,4);assert.equal(calls[4].rev,5);
 assert.equal(activated,1);
});

test('draft invitation accepts nullable category, saves draft + image choice and blocks completion without institutional approval',async t=>{
 const {createEnrollmentView}=await import('../src/session/enrollment.mjs');
 const draft={...full,membershipType:null,admissionApprovalPending:true},dom=new JSDOM('<main></main>'),target=dom.window.document.querySelector('main'),actions=[];
 const origFd=global.FormData;global.FormData=dom.window.FormData;
 t.after(()=>{global.FormData=origFd;dom.window.close();});
 const view=createEnrollmentView({target,client:{open:async()=>({ok:true,data:draft}),read:async()=>({ok:true,data:draft}),submit:async(_r,action)=>{actions.push(action);return {receipt:{state:'COMPLETED'}};}},auth:{capture:()=>1,assert:()=>{}},onActivated:async()=>assert.fail('No activation before institutional decision')});
 await view.open();
 assert.match(target.textContent,/Ainda não definida/);assert.match(target.textContent,/aguarda análise institucional/);
 assert(target.querySelector('[data-enrollment-action=COMPLETE]').disabled);
 assert(!target.querySelector('[data-enrollment-save-draft]').disabled);
 target.querySelector('input[name=imageChoice][value=DECLINED]').checked=true;
 target.querySelector('[data-enrollment-save-draft]').click();await new Promise(setImmediate);
 assert.deepEqual(actions,['IMAGE']);
 assert(target.querySelector('[data-enrollment-action=COMPLETE]').disabled);
 target.querySelector('[data-enrollment-action=COMPLETE]').disabled=false;target.querySelector('[data-enrollment-action=COMPLETE]').click();await new Promise(setImmediate);
 assert.deepEqual(actions,['IMAGE']);
});

test('enrollment view completes without optional image, skips persisted steps on retry and keeps consents independent',async t=>{
 const {createEnrollmentView}=await import('../src/session/enrollment.mjs');
 const dom=new JSDOM('<main></main>'),target=dom.window.document.querySelector('main');
 const origFd=global.FormData;global.FormData=dom.window.FormData;
 t.after(()=>{global.FormData=origFd;dom.window.close();});
 let current={...full,profile:{...full.profile},missing:[]};
 let failComplete=true,activated=0;const actions=[];
 const client={
  open:async()=>({ok:true,data:current}),
  read:async()=>({ok:true,data:current}),
  submit:async(_rev,action,payload)=>{
   actions.push(action);
   if(action==='SAVE'){current={...current,profile:{...current.profile,...payload.profile},revision:current.revision+1};return {receipt:{state:'COMPLETED'}};}
   if(action==='ACKNOWLEDGE'){current={...current,normAcknowledgement:{at:Date.now()},normAcknowledgementCurrent:true,revision:current.revision+1};return {receipt:{state:'COMPLETED'}};}
   if(action==='COMPLETE'&&failComplete){failComplete=false;throw {code:'SERVICE_UNAVAILABLE'};}
   return {receipt:{state:'COMPLETED'}};
  }
 };
 const view=createEnrollmentView({target,client,auth:{capture:()=>1,assert:()=>{}},onActivated:async()=>{activated++;}});
 await view.open();
 target.querySelector('[name=city]').value='Cuiabá';
 target.querySelector('[name=city]').dispatchEvent(new dom.window.Event('input',{bubbles:true}));
 target.querySelector('[data-norm-ack]').checked=true;
 target.querySelector('[data-norm-ack]').dispatchEvent(new dom.window.Event('change',{bubbles:true}));
 target.querySelector('[data-enrollment-submit-all]').click();
 await new Promise(setImmediate);
 assert.deepEqual(actions,['SAVE','ACKNOWLEDGE','COMPLETE']);
 assert.equal(target.querySelector('[data-enrollment-feedback]').dataset.enrollmentState,'RECOVERABLE_ERROR');
 assert.equal(activated,0);
 assert.ok(target.querySelector('[data-norm-registered]'));
 // Retrying completion resumes only pending step (COMPLETE) without repeating SAVE/ACKNOWLEDGE or demanding optional image
 target.querySelector('[data-enrollment-submit-all]').click();
 await new Promise(setImmediate);
 assert.deepEqual(actions,['SAVE','ACKNOWLEDGE','COMPLETE','COMPLETE']);
 assert.equal(activated,1);
});

test('enrollment view preserves selections across SAVE recovery, handles post-step read failure without misclassifying, and guards cleared BR state/collapsed optional fields',async t=>{
 const {createEnrollmentView}=await import('../src/session/enrollment.mjs');
 const dom=new JSDOM('<main></main>'),target=dom.window.document.querySelector('main');
 const origFd=global.FormData;global.FormData=dom.window.FormData;
 t.after(()=>{global.FormData=origFd;dom.window.close();});
 let failReadAfterSave=true,pending=null,activated=0;
 let current={...full,missing:[],profile:{...full.profile,countryCode:'US',city:'Sinop'}};
 const client={
  open:async()=>({ok:true,data:current}),
  read:async()=>{
   if(failReadAfterSave){failReadAfterSave=false;throw {code:'REQUEST_TIMEOUT'};}
   return {ok:true,data:current};
  },
  pending:async()=>pending,
  recover:async action=>{assert.equal(action,'SAVE');pending=null;return {status:'COMPLETED',dto:{receipt:{state:'COMPLETED'}}};},
  submit:async(_rev,action)=>{
   if(action==='SAVE'&&pending)throw {code:'REQUEST_TIMEOUT'};
   return {receipt:{state:'COMPLETED'}};
  }
 };
 const view=createEnrollmentView({target,client,auth:{capture:()=>1,assert:()=>{}},onActivated:async()=>{activated++;}});
 await view.open();

 // 1) Collapsed optional <details> opens automatically on invalid optional URL field, and BR requires stateCode
 target.querySelector('[name=countryCode]').value='BR';
 target.querySelector('[name=lattes]').value='http://insecure.invalid';
 target.querySelector('[data-norm-ack]').checked=true;
 target.querySelector('[data-enrollment-submit-all]').click();
 await new Promise(setImmediate);
 assert.equal(target.querySelector('details').open,true);
 assert.match(target.querySelector('[data-field-error=stateCode]').textContent,/obrigatório/i);
 assert.match(target.querySelector('[data-field-error=lattes]').textContent,/HTTPS/i);

 // Fix errors and test post-SAVE client.read timeout -> RECOVERABLE_ERROR (NOT PENDING_CONFIRMATION)
 target.querySelector('[name=stateCode]').value='MT';
 target.querySelector('[name=lattes]').value='';
 target.querySelector('[data-enrollment-submit-all]').click();
 await new Promise(setImmediate);
 const fb=target.querySelector('[data-enrollment-feedback]');
 assert.equal(fb.dataset.enrollmentState,'RECOVERABLE_ERROR');
 assert.equal(target.querySelector('[data-enrollment-recovery-actions]').hidden,true);

 // 2) SAVE timeout preserves normAck + imageChoice across verifyPending when COMPLETED
 pending={action:'SAVE',operationId:'a'.repeat(32)};
 target.querySelector('[name=city]').value='Lucas';
 target.querySelector('[name=city]').dispatchEvent(new dom.window.Event('input',{bubbles:true}));
 target.querySelector('[data-norm-ack]').checked=true;
 target.querySelector('input[name=imageChoice][value=GRANTED]').checked=true;
 target.querySelector('[data-enrollment-submit-all]').click();
 await new Promise(setImmediate);
 assert.equal(fb.dataset.enrollmentState,'PENDING_CONFIRMATION');
 await view.verifyPending();
 assert.equal(target.querySelector('[data-norm-ack]').checked,true);
 assert.equal(target.querySelector('input[name=imageChoice]:checked')?.value,'GRANTED');
 assert.equal(activated,0);
});

test('enrollment view preserves Core error codes without masking and handles all 7 operational states + recovery',async t=>{
 const {createEnrollmentView}=await import('../src/session/enrollment.mjs');
 const dom=new JSDOM('<main></main>'),target=dom.window.document.querySelector('main');
 const origFd=global.FormData;global.FormData=dom.window.FormData;
 t.after(()=>{global.FormData=origFd;dom.window.close();});
 let mode='NORM_ERR',pending=null,activated=0;
 const readyData={...full,missing:[],normAcknowledgement:{at:Date.now()-1000},normAcknowledgementCurrent:true};
 const client={
  open:async()=>({ok:true,data:readyData}),
  read:async()=>({ok:true,data:readyData}),
  pending:async()=>pending,
  recover:async()=>{
   if(mode==='RECOVER_NOT_PERSISTED'){pending=null;return {status:'NOT_PERSISTED',data:readyData};}
   pending=null;
   return {status:'COMPLETED',dto:{receipt:{state:'COMPLETED'}}};
  },
  submit:async(_rev,action)=>{
   if(action==='COMPLETE'&&mode==='NORM_ERR')throw {code:'NORM_ACKNOWLEDGEMENT_REQUIRED'};
   if(action==='COMPLETE'&&mode==='NORM_FAILED_RECEIPT')return {receipt:{state:'FAILED',code:'NORMATIVE_VERSION_CONFLICT'}};
   if(action==='COMPLETE'&&mode==='TIMEOUT'){pending={action:'COMPLETE',operationId:'a'.repeat(32)};throw {code:'REQUEST_TIMEOUT'};}
   if(action==='COMPLETE'&&mode==='UNAVAILABLE')throw {code:'SERVICE_UNAVAILABLE'};
   return {receipt:{state:'COMPLETED'}};
  }
 };
 const view=createEnrollmentView({target,client,auth:{capture:()=>1,assert:()=>{}},onActivated:async()=>{activated++;}});
 await view.open();
 const fb=()=>target.querySelector('[data-enrollment-feedback]');
 const click=async sel=>{target.querySelector(sel).click();await new Promise(setImmediate);};

 await click('[data-enrollment-action=COMPLETE]');
 assert.equal(fb().dataset.enrollmentState,'DEFINITIVE_ERROR');
 assert.match(fb().textContent,/ciência das normas institucionais/i);

 mode='NORM_FAILED_RECEIPT';
 await click('[data-enrollment-action=COMPLETE]');
 assert.equal(fb().dataset.enrollmentState,'DEFINITIVE_ERROR');
 assert.match(fb().textContent,/normas institucionais vigentes foram atualizadas/i);

 mode='UNAVAILABLE';
 await click('[data-enrollment-action=COMPLETE]');
 assert.equal(fb().dataset.enrollmentState,'RECOVERABLE_ERROR');
 assert.match(fb().textContent,/temporariamente indisponível/i);

 mode='TIMEOUT';
 await click('[data-enrollment-action=COMPLETE]');
 assert.equal(fb().dataset.enrollmentState,'PENDING_CONFIRMATION');
 assert.equal(target.querySelector('[data-enrollment-recovery-actions]').hidden,false);

 // Reopening while pending shows PENDING_CONFIRMATION immediately
 await view.open();
 assert.equal(fb().dataset.enrollmentState,'PENDING_CONFIRMATION');
 mode='RECOVER_NOT_PERSISTED';
 await click('[data-enrollment-recover]');
 assert.equal(fb().dataset.enrollmentState,'RECOVERABLE_ERROR');
 assert.match(fb().textContent,/ainda não foi confirmado no Core/i);
 assert.equal(activated,0);

 mode='TIMEOUT';
 await click('[data-enrollment-action=COMPLETE]');
 assert.equal(fb().dataset.enrollmentState,'PENDING_CONFIRMATION');
 mode='RECOVER_OK';
 await click('[data-enrollment-recover]');
 assert.equal(target.querySelector('[data-enrollment-state]').dataset.enrollmentState,'COMPLETED');
 assert.equal(activated,1);
});

test('memberNode cleans pre-admission journal on definitive error, auto-reconciles lost execute response and supports pendingEnrollment/recoverEnrollment',async()=>{
 const path=require('node:path'),{pathToFileURL}=require('node:url');
 for(const env of ['prod','dev']){
  const project=env==='prod'?'portal-geapa':'geapa-convergencia-dev';
  const endpoint=env==='prod'?'https://southamerica-east1-portal-geapa.cloudfunctions.net/geapaCommand':'https://geapacommanddevpilot-fkat4fslbq-rj.a.run.app';
  const {createMemberNode}=await import(pathToFileURL(path.resolve(__dirname,`../dist/${env}/assets/act-command/member-node.mjs`)));
  const {sanitized}=await import(pathToFileURL(path.resolve(__dirname,`../dist/${env}/assets/act-command/admission-transport.mjs`)));
  for(const code of ['NORM_ACKNOWLEDGEMENT_REQUIRED','NORMATIVE_VERSION_CONFLICT','SERVICE_UNAVAILABLE','APP_CHECK_UNAVAILABLE']){
   assert.equal(sanitized({code}).code,code);
  }
  const storeMap=new Map();
  const storage={getItem:k=>storeMap.has(k)?storeMap.get(k):null,setItem:(k,v)=>storeMap.set(k,String(v)),removeItem:k=>storeMap.delete(k)};
  const auth={uid:'U1',generation:1,capture:()=>({uid:'U1',generation:1}),assert:()=>{},token:async()=>'tok'};
  const db={app:{options:{projectId:project}}};
  const config={enabled:true,admissionsEnabled:true,projectId:project,endpoint,actorUids:[],selfUids:[],siteKey:'site'};
  let scenario='DEF_PREP';
  const fetchImpl=async(_url,init)=>{
   const body=JSON.parse(init.body);
   if(body.action==='memberEnrollmentPrepare'){
    if(scenario==='DEF_PREP')return {ok:false,status:422,async json(){return {error:{code:'NORM_ACKNOWLEDGEMENT_REQUIRED'}};}};
    return {ok:true,status:200,async json(){return {key:{operationId:body.request.operationId,commandType:'members.onboarding.complete',digest:'d'.repeat(64)},request:{operationId:body.request.operationId,commandType:'members.onboarding.complete'}};}};
   }
   if(body.action==='memberExecute'){
    if(scenario==='EXEC_ABORT'||scenario==='EXEC_TIMEOUT_NOT_FOUND'){const err=new Error('aborted');err.name='AbortError';throw err;}
    return {ok:true,status:200,async json(){return {dto:{operationId:body.request.operationId,receipt:{state:'COMPLETED'}}};}};
   }
   if(body.action==='memberRecover'){
    if(scenario==='EXEC_TIMEOUT_NOT_FOUND')return {ok:false,status:404,async json(){return {error:{code:'NOT_FOUND'}};}};
    return {ok:true,status:200,async json(){return {dto:{operationId:body.request.operationId,receipt:{state:'COMPLETED'}}};}};
   }
   throw new Error('UNEXPECTED_'+body.action);
  };
  const node=createMemberNode({auth,db,storage,config,fetchImpl,attest:async()=>'app'});
  // 1) Definitive prepare error leaves zero orphan journals
  await assert.rejects(node.execute('enrollment:COMPLETE',{revision:3,action:'COMPLETE',payload:{}}),e=>e.code==='NORM_ACKNOWLEDGEMENT_REQUIRED');
  assert.equal(storeMap.size,0);

  // 2) Execute AbortError after admission auto-recovers COMPLETED via memberRecover without duplicate
  scenario='EXEC_ABORT';
  const autoRecovered=await node.execute('enrollment:COMPLETE',{revision:3,action:'COMPLETE',payload:{}});
  assert.equal(autoRecovered.receipt.state,'COMPLETED');
  assert.equal(storeMap.size,0);

  // 3) Execute AbortError with NOT_FOUND preserves entry.key for manual recovery without duplicating
  scenario='EXEC_TIMEOUT_NOT_FOUND';
  await assert.rejects(node.execute('enrollment:COMPLETE',{revision:3,action:'COMPLETE',payload:{}}),e=>e.code==='REQUEST_TIMEOUT');
  const pending=await node.pendingEnrollment('COMPLETE');
  assert.equal(pending?.action,'COMPLETE');
  // Calling recoverEnrollment while NOT_FOUND keeps entry.key so a delayed admission or retry reuses the same operationId
  const notFoundRes=await node.recoverEnrollment('COMPLETE');
  assert.equal(notFoundRes.notFound,true);
  assert.equal((await node.pendingEnrollment('COMPLETE'))?.operationId,pending.operationId);
  scenario='RECOVER_LATER';
  const recovered=await node.recoverEnrollment('COMPLETE');
  assert.equal(recovered.found,true);
  assert.equal(recovered.dto.receipt.state,'COMPLETED');
  assert.equal(await node.pendingEnrollment('COMPLETE'),null);
 }
});

test('recovery of intermediate actions and DECLINE never triggers onActivated, and NOT_PERSISTED preserves unsaved form draft',async t=>{
 const {createEnrollmentView}=await import('../src/session/enrollment.mjs');
 // A) Intermediate SAVE timeout -> NOT_PERSISTED preserves edited form fields, then delayed SAVE recovery does NOT call onActivated
 {
  const dom=new JSDOM('<main></main>'),target=dom.window.document.querySelector('main');
  const origFd=global.FormData;global.FormData=dom.window.FormData;
  t.after(()=>{global.FormData=origFd;dom.window.close();});
  let activated=0,phase='SAVE_TIMEOUT',pending=null;
  const serverData={...full,profile:{...full.profile,city:'Sinop'}};
  const client={
   open:async()=>({ok:true,data:serverData}),
   read:async()=>({ok:true,data:serverData}),
   pending:async()=>pending,
   recover:async action=>{
    assert.equal(action,'SAVE');
    if(phase==='NOT_PERSISTED')return {status:'NOT_PERSISTED',data:serverData};
    pending=null;
    return {status:'COMPLETED',dto:{receipt:{state:'COMPLETED'}}};
   },
   submit:async(_rev,action)=>{
    if(action==='SAVE'&&phase==='SAVE_TIMEOUT'){pending={action:'SAVE',operationId:'f'.repeat(32)};throw {code:'REQUEST_TIMEOUT'};}
    return {receipt:{state:'COMPLETED'}};
   }
  };
  const view=createEnrollmentView({target,client,auth:{capture:()=>1,assert:()=>{}},onActivated:async()=>{activated++;}});
  await view.open();
  const city=target.querySelector('[name=city]');
  city.value='Sorriso';
  city.dispatchEvent(new dom.window.Event('input',{bubbles:true}));
  target.querySelector('form').dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));
  await new Promise(setImmediate);
  assert.equal(target.querySelector('[data-enrollment-feedback]').dataset.enrollmentState,'PENDING_CONFIRMATION');

  phase='NOT_PERSISTED';
  target.querySelector('[data-enrollment-recover]').click();
  await new Promise(setImmediate);
  assert.equal(target.querySelector('[name=city]').value,'Sorriso','Unsaved form draft must survive NOT_PERSISTED recovery');
  assert.equal(target.querySelector('[data-enrollment-recovery-actions]').hidden,false,'Recovery button must remain visible after NOT_PERSISTED');
  assert.equal(activated,0);

  // User makes newer edits before delayed SAVE completes -> recovery must preserve newer edits
  const cityAfter=target.querySelector('[name=city]');
  cityAfter.value='Cuiabá';
  cityAfter.dispatchEvent(new dom.window.Event('input',{bubbles:true}));

  phase='SAVE_DONE';
  target.querySelector('[data-enrollment-recover]').click();
  await new Promise(setImmediate);
  assert.equal(activated,0,'Recovering SAVE must never activate enrollment');
  assert.equal(target.querySelector('[name=city]').value,'Cuiabá','Newer edits made while awaiting confirmation must survive');
  assert.match(target.querySelector('[data-enrollment-feedback]').textContent,/Registro anterior confirmado/i);
 }

 // B) Recovering DECLINE shows declined confirmation without calling onActivated
 {
  const dom=new JSDOM('<main></main>'),target=dom.window.document.querySelector('main');
  t.after(()=>dom.window.close());
  let activated=0;
  const client={
   open:async()=>({ok:true,data:basic}),
   read:async()=>({ok:true,data:basic}),
   pending:async()=>({action:'DECLINE',operationId:'e'.repeat(32)}),
   recover:async action=>{assert.equal(action,'DECLINE');return {status:'COMPLETED',dto:{receipt:{state:'COMPLETED'}}};},
   submit:async()=>({receipt:{state:'COMPLETED'}})
  };
  const view=createEnrollmentView({target,client,auth:{capture:()=>1,assert:()=>{}},onActivated:async()=>{activated++;}});
  await view.open();
  target.querySelector('[data-enrollment-recover]').click();
  await new Promise(setImmediate);
  assert.equal(activated,0,'Recovering DECLINE must never trigger onActivated');
  assert.match(target.textContent,/Convite recusado/);
 }
});

test('actBrowserClient enrollment.recover keeps operationId across non-terminal NOT_PERSISTED so delayed admission overlaps safely',async()=>{
 const path=require('node:path'),{pathToFileURL}=require('node:url'),{registerHooks}=require('node:module');
 const hook=registerHooks({
  load(url,context,next){
   if(url.startsWith('https://www.gstatic.com/')){
    return {format:'module',source:'export class ReCaptchaEnterpriseProvider{};export const initializeAppCheck=()=>({}),getToken=async()=>({token:"synthetic-appcheck"});',shortCircuit:true};
   }
   return next(url,context);
  }
 });
 try{
  for(const env of ['prod','dev']){
   const project=env==='prod'?'portal-geapa':'geapa-convergencia-dev';
   const {createActBrowserClient}=await import(pathToFileURL(path.resolve(__dirname,`../dist/${env}/assets/act-command/act-browser-client.mjs`)));
   const storeMap=new Map();
   const storage={getItem:k=>storeMap.has(k)?storeMap.get(k):null,setItem:(k,v)=>storeMap.set(k,String(v)),removeItem:k=>storeMap.delete(k)};
   const auth={uid:'U1',generation:1,listeners:new Set(),pending:new Set(),capture:()=>({uid:'U1',generation:1}),assert:()=>{},token:async()=>'tok'};
   const db={app:{options:{projectId:project}}};
   const sdk={};
   const seenOpIds=[];
   let delayedCommitted=false;
   const fetchImpl=async(url,init)=>{
    if(String(url).includes('act-flow-executor-routes.json'))return {ok:false,status:404,async json(){return {};}};
    if(String(url).includes('geapacommand')||String(url).includes('cloudfunctions.net')){
     const body=JSON.parse(init.body);
     if(body.action==='memberEnrollmentPrepare'){
      seenOpIds.push(body.request.operationId);
      return {ok:true,status:200,async json(){return {key:{operationId:body.request.operationId,commandType:'members.onboarding.complete',digest:'d'.repeat(64)},request:{operationId:body.request.operationId,commandType:'members.onboarding.complete'}};}};
     }
     if(body.action==='memberExecute'){
      const err=new Error('timeout');err.name='AbortError';throw err;
     }
     if(body.action==='memberRecover'){
      if(!delayedCommitted)return {ok:false,status:404,async json(){return {error:{code:'NOT_FOUND'}};}};
      return {ok:true,status:200,async json(){return {dto:{operationId:body.request.operationId,receipt:{state:'COMPLETED'}}};}};
     }
     if(body.action==='memberEnrollmentRead'){
      return {ok:true,status:200,async json(){return {result:{ok:true,data:{status:'ACCEPTED',revision:3,terminal:false}}};}};
     }
    }
    throw new Error('UNEXPECTED_FETCH_'+url);
   };
   const client=createActBrowserClient({auth,db,sdk,storage,fetchImpl,enabled:true});
   await assert.rejects(client.enrollment.submit(3,'COMPLETE',{}),e=>e.code==='REQUEST_TIMEOUT');
   const firstOp=seenOpIds[0];
   // Non-terminal read during NOT_FOUND must NOT delete journal
   const rec1=await client.enrollment.recover('COMPLETE');
   assert.equal(rec1.status,'NOT_PERSISTED');
   assert.equal((await client.enrollment.pending('COMPLETE'))?.operationId,firstOp);
  // Delayed admission commits on server before retry -> retry recovers the same operationId without preparing a second op
   delayedCommitted=true;
   const retryRes=await client.enrollment.submit(3,'COMPLETE',{});
   assert.equal(retryRes.receipt.state,'COMPLETED');
   assert.equal(seenOpIds.length,1,'Must not prepare a second operationId when original selector was preserved');
   assert.equal(await client.enrollment.pending(),null);

   // Pending scan without action parameter discovers SAVE too
   delayedCommitted=false;
   await assert.rejects(client.enrollment.submit(3,'SAVE',{profile:{city:'Sinop'}}),e=>e.code==='REQUEST_TIMEOUT');
   const foundAny=await client.enrollment.pending();
   assert.equal(foundAny?.action,'SAVE');
  }
 }finally{hook.deregister();}
});

test('enrollment view recovers buttons when load() fails inside verifyPending/action and keeps recovery button on RECOVERABLE_ERROR',async t=>{
 const {createEnrollmentView}=await import('../src/session/enrollment.mjs');
 const dom=new JSDOM('<main></main>'),target=dom.window.document.querySelector('main');
 const origFd=global.FormData;global.FormData=dom.window.FormData;
 t.after(()=>{global.FormData=origFd;dom.window.close();});
 let readFail=false,recoverMode='ERR_UNAVAIL';
 const client={
  open:async()=>({ok:true,data:full}),
  read:async()=>{if(readFail)throw {code:'SERVICE_UNAVAILABLE'};return {ok:true,data:full};},
  pending:async()=>({action:'SAVE',operationId:'a'.repeat(32)}),
  recover:async()=>{
   if(recoverMode==='ERR_UNAVAIL')throw {code:'SERVICE_UNAVAILABLE'};
   return {status:'COMPLETED',dto:{receipt:{state:'COMPLETED'}}};
  },
  submit:async()=>({receipt:{state:'COMPLETED'}})
 };
 const view=createEnrollmentView({target,client,auth:{capture:()=>1,assert:()=>{}},onActivated:async()=>{}});
 await view.open();
 // 1) verifyPending failing with SERVICE_UNAVAILABLE keeps recovery button visible and re-enables buttons
 target.querySelector('[data-enrollment-recover]').click();
 await new Promise(setImmediate);
 assert.equal(target.querySelector('[data-enrollment-feedback]').dataset.enrollmentState,'RECOVERABLE_ERROR');
 assert.equal(target.querySelector('[data-enrollment-recovery-actions]').hidden,false);
 assert.equal(target.querySelector('[data-enrollment-reload]').disabled,false);

 // 2) verifyPending succeeds but subsequent read() inside load() throws -> buttons must NOT stay permanently disabled
 recoverMode='OK';
 readFail=true;
 target.querySelector('[data-enrollment-recover]').click();
 await new Promise(setImmediate);
 assert.equal(target.querySelector('[data-enrollment-feedback]').dataset.enrollmentState,'RECOVERABLE_ERROR');
 assert.equal(target.querySelector('[data-enrollment-reload]').disabled,false);

 // 3) reload while dirty preserves draft
 readFail=false;
 const city=target.querySelector('[name=city]');city.value='Lucas do Rio Verde';city.dispatchEvent(new dom.window.Event('input',{bubbles:true}));
 target.querySelector('[data-enrollment-reload]').click();
 await new Promise(setImmediate);
 assert.equal(target.querySelector('[name=city]').value,'Lucas do Rio Verde');
});
