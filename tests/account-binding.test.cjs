const {test}=require('node:test'),a=require('node:assert/strict'),{JSDOM}=require('jsdom'),{pathToFileURL}=require('node:url'),p=require('node:path');
const load=()=>import(pathToFileURL(p.resolve(__dirname,'../dist/dev/assets/act-ui/account-binding.mjs')));
const tick=()=>new Promise(resolve=>setImmediate(resolve));
async function ui(call){const dom=new JSDOM('<section id="target"></section>',{url:'https://dev.example.invalid'}),target=dom.window.document.getElementById('target');global.FormData=dom.window.FormData;let current=true;(await load()).mountAccountBinding(target,'SYN_PERSON',{call,current:()=>current});await tick();return {dom,target,stop:()=>{current=false;},click:async selector=>{target.querySelector(selector).click();await tick();},submit:async()=>{target.querySelector('form').dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));await tick();}};}
test('binding section: unauthorized directory reader sees no association controls, account data or loading message',async()=>{const h=await ui(async()=>{throw {code:'ACCESS_REVOKED'}});a(!h.target.querySelector('button'));a.match(h.target.textContent,/autorização específica/);a.doesNotMatch(h.target.textContent,/Consultando associação/);a.equal(h.target.dataset.bindingState,'denied');h.dom.window.close();});
test('existing binding displays authorized escaped email and does not offer replacement',async()=>{const h=await ui(async()=>({state:'ASSOCIATED',canManage:true,email:'<tag>@example.invalid'}));a(!h.target.querySelector('button'));a(!h.target.querySelector('tag'));a.match(h.target.textContent,/<tag>/);h.dom.window.close();});
test('verified account requires separate confirmation; unknown outcome only offers recovery',async()=>{const calls=[],h=await ui(async(phase,payload)=>{calls.push({phase,payload});if(phase==='context')return {canManage:true,state:'UNASSOCIATED'};if(phase==='pending')return {};if(phase==='verify')return {operationId:'a'.repeat(32),personId:'SYN_PERSON',email:'login@ufmt.example.invalid'};if(phase==='confirm')throw {code:'SERVICE_UNAVAILABLE'};return {state:'COMMIT_APPLIED',receiptState:'COMPLETED'};});
 await h.click('[data-binding-open]');const f=h.target.querySelector('form');f.elements.email.value='login@ufmt.example.invalid';f.elements.value.value='123';f.elements.reference.value='SYN_REVIEW';f.elements.identityConfirmed.checked=true;await h.submit();a.equal(calls.filter(x=>x.phase==='confirm').length,0);a.equal(f.elements.value.value,'');await h.click('[data-binding-confirm]');a.equal(calls.filter(x=>x.phase==='confirm').length,0);h.target.querySelector('[data-binding-confirmed]').checked=true;await h.click('[data-binding-confirm]');a(!h.target.querySelector('[data-binding-confirm]'));await h.click('[data-binding-status]');a.match(h.target.textContent,/associada com sucesso/);a.equal(calls.filter(x=>x.phase==='verify').length,1);h.dom.window.close();});
test('identity switch while lookup pending never renders prior account',async()=>{let finish;const h=await ui(()=>new Promise(r=>finish=r));h.stop();finish({canManage:true,state:'ASSOCIATED',email:'SECRET@example.invalid'});await tick();a(!h.target.textContent.includes('SECRET'));h.dom.window.close();});
test('reload discovers pending operation before offering a new verification',async()=>{const phases=[],h=await ui(async phase=>{phases.push(phase);return phase==='context'?{canManage:true,state:'UNASSOCIATED'}:phase==='pending'?{operationId:'a'.repeat(32)}:{state:'VERIFIED'};});await h.click('[data-binding-open]');a(!h.target.querySelector('form'));a(h.target.querySelector('[data-binding-status]'));a.deepEqual(phases,['context','pending']);h.dom.window.close();});
test('Google account lookup failures remain explicit, never create an Auth account',async()=>{const h=await ui(async phase=>{if(phase==='context')return {canManage:true,state:'UNASSOCIATED'};if(phase==='pending')return {};throw {code:'BINDING_ACCOUNT_NOT_FOUND'};});await h.click('[data-binding-open]');await h.submit();a.match(h.target.textContent,/entrar primeiro com sua Conta Google/);a(h.target.querySelector('form'));h.dom.window.close();});

test('context distinguishes disabled configuration, scope and explicit denial without mutation controls',async t=>{
 for(const [code,state,message]of [['PILOT_DISABLED','disabled',/não está habilitada/],['PILOT_RESOURCE_DENIED','scope',/não está no escopo/],['M13_AUTHZ_DENIED','denied',/autorização específica/]])await t.test(code,async()=>{const h=await ui(async()=>{throw {code}});a.equal(h.target.dataset.bindingState,state);a.match(h.target.textContent,message);a.doesNotMatch(h.target.textContent,/Consultando associação/);a(!h.target.querySelector('form,button'));h.dom.window.close();});
 const h=await ui(async()=>({canManage:false}));a.equal(h.target.dataset.bindingState,'denied');a(!h.target.querySelector('form,button'));a.doesNotMatch(h.target.textContent,/Consultando associação/);h.dom.window.close();
});

test('temporary lookup failure retries only context and waits for fresh authorization',async()=>{
 const phases=[];let finish;const h=await ui(async phase=>{phases.push(phase);if(phases.length===1)throw {code:'REQUEST_TIMEOUT'};return new Promise(r=>finish=r);});
 a.equal(h.target.dataset.bindingState,'error');a.doesNotMatch(h.target.textContent,/Consultando associação/);a(h.target.querySelector('[data-binding-retry]'));a(!h.target.querySelector('[data-binding-open],form'));
 await h.click('[data-binding-retry]');a.equal(h.target.dataset.bindingState,'loading');a(!h.target.querySelector('button,form'));a.deepEqual(phases,['context','context']);
 finish({canManage:true,state:'UNASSOCIATED'});await tick();a.equal(h.target.dataset.bindingState,'ready');a(h.target.querySelector('[data-binding-open]'));a(!h.target.querySelector('form'));h.dom.window.close();
});

test('expired session retries authorization and cannot turn a subsequent denial into access',async()=>{
 let attempts=0;const h=await ui(async()=>{throw {code:++attempts===1?'AUTH_REQUIRED':'ACCESS_REVOKED'}});a.equal(h.target.dataset.bindingState,'session');a.match(h.target.textContent,/sessão precisa ser atualizada/);a(!h.target.querySelector('form'));await h.click('[data-binding-retry]');a.equal(h.target.dataset.bindingState,'denied');a(!h.target.querySelector('form,button'));h.dom.window.close();
});

test('revocation during confirmation removes the proposal and leaves no enabled mutation control',async()=>{
 const h=await ui(async phase=>{if(phase==='context')return {canManage:true,state:'UNASSOCIATED'};if(phase==='pending')return {};if(phase==='verify')return {operationId:'a'.repeat(32),email:'synthetic@example.invalid'};throw {code:'ACCESS_REVOKED'};});
 await h.click('[data-binding-open]');await h.submit();h.target.querySelector('[data-binding-confirmed]').checked=true;await h.click('[data-binding-confirm]');a.equal(h.target.dataset.bindingState,'denied');a(!h.target.querySelector('form,button,input'));a.doesNotMatch(h.target.textContent,/synthetic@example.invalid|Consultando associação/);h.dom.window.close();
});

test('EGRESSO without CPF/RGA runs two-step challenge recovery flow with institutional fallback guidance',async()=>{
 const calls=[];
 const h=await ui(async(phase,payload)=>{
  calls.push({phase,payload});
  if(phase==='context')return {canManage:true,state:'UNASSOCIATED',egressoRecoveryAvailable:true,memberState:'EGRESSO'};
  if(phase==='pending')return {};
  if(phase==='challenge')return {challengeId:'CHG_TEST_1',email:'egresso@example.invalid',challengeCode:'a'.repeat(24),reference:'ATEND_1'};
  if(phase==='verify')return {operationId:'b'.repeat(32),personId:'SYN_PERSON',email:'egresso@example.invalid'};
  return {state:'COMMIT_APPLIED',receiptState:'COMPLETED'};
 });
 a.match(h.target.textContent,/Recuperar conta de egresso \(sem CPF\/RGA\)/);
 await h.click('[data-binding-open]');
 a.match(h.target.textContent,/secretaria\.geapaufmt@gmail\.com/);
 const f1=h.target.querySelector('[data-binding-challenge-form]');
 f1.elements.email.value='egresso@example.invalid';
 f1.elements.displayName.value='Egresso Teste';
 f1.elements.secondaryType.value='CANONICAL_EMAIL';
 f1.elements.secondaryValue.value='egresso@example.invalid';
 f1.elements.reference.value='ATEND_1';
 await h.submit();
 const f2=h.target.querySelector('[data-binding-recovery-verify]');
 a.ok(f2);
 f2.elements.identityConfirmed.checked=true;
 await h.submit();
 a.equal(calls.find(c=>c.phase==='verify').payload.evidence.kind,'EGRESSO_VERIFIED_RECOVERY');
 a.equal(calls.find(c=>c.phase==='verify').payload.evidence.challengeId,'CHG_TEST_1');
 h.target.querySelector('[data-binding-confirmed]').checked=true;
 await h.click('[data-binding-confirm]');
 a.match(h.target.textContent,/associada com sucesso/);
 h.dom.window.close();
});
