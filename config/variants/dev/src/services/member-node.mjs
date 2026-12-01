import {devAppCheck} from './dev-app-check.mjs';
import {canonical,need} from './command-contract.mjs';
import {fail} from './errors.mjs';
const PROJECT='geapa-convergencia-dev',ENDPOINT='https://geapacommanddevpilot-fkat4fslbq-rj.a.run.app';
const hash=async v=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v)))].map(x=>x.toString(16).padStart(2,'0')).join('');
const terminal=v=>['COMPLETED','FAILED'].includes(v?.receipt?.state);
export function createMemberNode({auth,db,storage,config,fetchImpl=fetch,attest}){
 const active=new Set(),controllers=new Set();
 const scope=intent=>config.enabled&&config.admissionsEnabled!==false&&config.actorUids.includes(auth.uid)&&(!config.portalRoutes||config.portalRoutes.includes(intent.route))&&(intent.route?.startsWith('/admin/')||config.selfUids.includes(auth.uid));
 function clear(){for(const c of controllers)c.abort();controllers.clear();}
 auth.listeners?.add(clear);
 async function request(action,value,t=auth.capture(),candidate=false){
  need(config.enabled&&db.app.options.projectId===PROJECT&&config.projectId===PROJECT&&config.endpoint===ENDPOINT&&(candidate||config.actorUids.includes(t.uid))&&config.siteKey);
  const token=await auth.token(t),app=await(attest?attest():devAppCheck(db.app,config.siteKey));auth.assert(t);
  const started=performance.now(),c=new AbortController(),timer=setTimeout(()=>c.abort(),110000);controllers.add(c);auth.pending?.add(c);
  try{const r=await fetchImpl(ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token,'X-Firebase-AppCheck':app},body:JSON.stringify({action,request:value}),credentials:'omit',redirect:'error',cache:'no-store',signal:c.signal});const v=await r.json();auth.assert(t);if(!r.ok||v.error){const code=v.error?.code==='DOMAIN_STATE_INVALID'?'INVALID_STATE_TRANSITION':v.error?.code||'COMMAND_RECONCILIATION_REQUIRED';throw Object.assign(Error(code),{code});}const metrics=Object.fromEntries(Object.entries(v.metrics||{}).filter(([k,n])=>['reads','writes','sdkCalls','transactionAttempts','totalMs','firestoreMs'].includes(k)&&Number.isFinite(n)));console.info(JSON.stringify({stage:'MEMBERS_NODE_DEV',action,httpMs:Math.round(performance.now()-started),...metrics}));return v;
  }finally{clearTimeout(timer);controllers.delete(c);auth.pending?.delete(c);}
 }
 async function execute(slot,intent,retain=false){
  const t=auth.capture(),name='geapa.members.node.v1.'+await hash(PROJECT+'|'+t.uid+'|'+slot);auth.assert(t);
  let entry;try{entry=JSON.parse(storage.getItem(name)||'null')}catch{fail('COMMAND_RECONCILIATION_REQUIRED')}
  const candidate=slot.startsWith('enrollment:');
  if(!entry&&!(candidate?config.enabled&&config.admissionsEnabled!==false:scope(intent)))return null;
  if(active.has(name))fail('COMMAND_PENDING');active.add(name);
  const persist=()=>{auth.assert(t);try{storage.setItem(name,JSON.stringify(entry))}catch{fail('COMMAND_RECONCILIATION_REQUIRED')}};
  try{
   const mark=await hash(canonical(intent));auth.assert(t);
   if(entry){need(entry.uid===t.uid&&entry.version===1&&/^[a-f0-9]{32}$/.test(entry.operationId)&&/^[a-f0-9]{64}$/.test(entry.intentHash));
    if(entry.key){let prior;try{prior=await request('memberRecover',entry.key,t,candidate)}catch(e){if(e.code!=='NOT_FOUND')throw e;}
     if(prior){need(prior.dto?.operationId===entry.operationId);if(terminal(prior.dto)&&!retain)storage.removeItem(name);if(entry.intentHash!==mark)fail(terminal(prior.dto)?'COMMAND_NOT_ADMITTED':'COMMAND_PENDING');return prior.dto;}
    }
    if(entry.intentHash!==mark){if(entry.key){storage.removeItem(name);fail('COMMAND_NOT_ADMITTED');}entry={version:1,uid:t.uid,operationId:crypto.randomUUID().replaceAll('-',''),intentHash:mark,key:null};persist();}
   }else{entry={version:1,uid:t.uid,operationId:crypto.randomUUID().replaceAll('-',''),intentHash:mark,key:null};persist();}
   // Preparation is idempotent and has no admission effect. Preserve its ID
   // after a lost response; never turn an uncertain command into a fresh one.
   const q=await request(slot.startsWith('enrollment:')?'memberEnrollmentPrepare':'memberPrepare',{operationId:entry.operationId,...intent},t,candidate);
   if(q.recoveredExisting===true){
    need(intent.route==='/admin/ingressos-membros/cadastrar'&&entry.key===null&&/^[a-f0-9]{32}$/.test(q.dto?.operationId)&&q.dto.receipt?.state==='COMPLETED'&&q.dto.receipt.code==='OK');
    storage.removeItem(name);return {...q.dto,recoveredExisting:true};
   }
   need(q.key?.operationId===entry.operationId&&q.request?.operationId===entry.operationId);
   if(entry.key)need(canonical(entry.key)===canonical(q.key));entry.key=q.key;persist();
   const result=await request('memberExecute',q.request,t,candidate);need(result.dto?.operationId===entry.operationId);
   if(terminal(result.dto)&&!retain)storage.removeItem(name);return result.dto;
  }finally{active.delete(name)}
 }
 async function binding(phase,payload){
  const t=auth.capture(),name='geapa.binding.v1.'+await hash(PROJECT+'|'+t.uid+'|'+payload.personId);auth.assert(t);
  let saved;try{saved=JSON.parse(storage.getItem(name)||'null')}catch{fail('COMMAND_RECONCILIATION_REQUIRED')}
  if(saved&&(!/^[a-f0-9]{32}$/.test(saved.operationId)||Object.keys(saved).join()!=='operationId'))fail('COMMAND_RECONCILIATION_REQUIRED');
  if(phase==='pending')return saved||{};
  const names={context:'memberBindingContext',verify:'memberBindingVerify',proposal:'memberBindingProposal',confirm:'memberBindingConfirm',recover:'memberBindingRecover',status:'memberBindingStatus'};need(names[phase]);
  if(active.has(name))fail('COMMAND_PENDING');active.add(name);
  try{
   if(phase==='verify'&&!saved){saved={operationId:crypto.randomUUID().replaceAll('-','')};storage.setItem(name,JSON.stringify(saved));}
   const input=phase==='context'?{personId:payload.personId}:{...payload,operationId:saved?.operationId};need(phase==='context'||saved);
   const v=(await request(names[phase],input,t)).result;auth.assert(t);
   if(v.state==='EXPIRED'||['COMPLETED','FAILED'].includes(v.receiptState))storage.removeItem(name);
   return v;
  }finally{active.delete(name)}
 }
 async function terminalRegistration(key){
  if(!scope({route:'/admin/ingressos-membros/cadastrar'})||key?.commandType!=='members.ingress.execute')return null;
  let v;try{v=await request('memberLegacyRegistrationStatus',key);}catch(e){if(['AUTHORIZATION_DENIED','COMMAND_PAYLOAD_INVALID','PILOT_DISABLED','RECONCILIATION_REQUIRED'].includes(e.code))return null;throw e;}
  need(v.dto?.operationId===key.operationId&&terminal(v.dto));return v.dto;
 }
 return {approval:async params=>(await request('memberRegistrationApproval',params)).result,binding,execute,scope,terminalRegistration,async enrollment(action){if(!config.enabled||config.admissionsEnabled===false)return null;const v=await request(action==='open'?'memberEnrollmentOpen':'memberEnrollmentRead',{},auth.capture(),true);return v.result;},dispose(){clear();auth.listeners?.delete(clear);}};
}
