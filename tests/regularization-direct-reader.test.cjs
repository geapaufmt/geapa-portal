const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),{registerHooks}=require('node:module');
const root=path.resolve(__dirname,'..');

function withGstaticMock(fn){
 return async()=>{
  const hook=registerHooks({
   load(url,context,next){
    if(url.startsWith('https://www.gstatic.com/')){
     return {format:'module',source:'export class ReCaptchaEnterpriseProvider{};export const initializeAppCheck=()=>({}),getToken=async()=>({token:"synthetic-appcheck"});',shortCircuit:true};
    }
    return next(url,context);
   }
  });
  try{return await fn();}finally{hook.deregister();}
 };
}

function makeHarness({env='dev',projectId='geapa-convergencia-dev',initialDoc,pendenciasRows=[],initialGeneration=1}={}){
 let currentDoc=initialDoc;
 let generation=initialGeneration;
 let currentUid='uid-admin-1';
 const calls=[];
 const storageMap=new Map();
 const flowRoutesJson=JSON.parse(fs.readFileSync(path.join(root,'dist',env,'assets/act-command/act-flow-executor-routes.json'),'utf8'));
 const auth={
  get uid(){return currentUid;},
  listeners:new Set(),
  pending:new Set(),
  capture(){return {uid:currentUid,generation};},
  assert(t){if(!t||t.uid!==currentUid||t.generation!==generation)throw Object.assign(Error('STALE_AUTHORIZATION'),{code:'STALE_AUTHORIZATION'});},
  async token(){return 'id-token-test';}
 };
 const db={app:{options:{projectId}}};
 const sdk={
  doc(_db,p){return {path:p};},
  async getDocFromServer(ref){
   calls.push({kind:'getDocFromServer',path:ref.path});
   return {
    exists:()=>!!currentDoc,
    metadata:{fromCache:false},
    data:()=>currentDoc
   };
  },
  writeBatch(){return {set(){},async commit(){}};}
 };
 const storage={
  getItem:k=>storageMap.has(k)?storageMap.get(k):null,
  setItem:(k,v)=>storageMap.set(k,String(v)),
  removeItem:k=>storageMap.delete(k)
 };
 const fetchImpl=async(url,init)=>{
  if(String(url).endsWith('/assets/act-command/act-flow-executor-routes.json')){
   return {ok:true,status:200,url:String(url),json:async()=>flowRoutesJson};
  }
  const body=JSON.parse(init.body);
  calls.push({kind:'http',url:String(url),action:body.action,request:body.request});
  if(body.action==='flowRoute'){
   return {ok:true,status:200,url:String(url),json:async()=>({executor:env==='prod'?'CF_GEN2_PROD_V1':'CF_GEN2_DEV_EDIT_V1'})};
  }
  if(body.action==='flowPortalPrepare'){
   return {ok:true,status:200,url:String(url),json:async()=>({error:{code:'PREPARED_REACHED_CORE'}})};
  }
  if(body.action==='actRead'&&body.request?.route==='/v2/apresentacoes/pendencias'){
   return {
    ok:true,status:200,url:String(url),
    json:async()=>({route:'/v2/apresentacoes/pendencias',result:{ok:true,data:{pendencias:pendenciasRows}}})
   };
  }
  if(body.action==='core.act.portal-read.v13'&&body.request?.route==='/v2/apresentacoes/pendencias'){
   return {
    ok:true,status:200,url:'https://script.google.com/macros/s/test/exec',
    json:async()=>({ok:true,data:{pendencias:pendenciasRows}})
   };
  }
  if(body.action==='core.act.portal-prepare.v13'){
   return {
    ok:true,status:200,url:'https://script.google.com/macros/s/test/exec',
    json:async()=>({error:{code:'PREPARED_REACHED_CORE'}})
   };
  }
  return {
   ok:true,status:200,url:'https://script.google.com/macros/s/test/exec',
   json:async()=>({ok:true,data:{}})
  };
 };
 return {
  auth,db,sdk,storage,fetchImpl,calls,
  setDoc(doc){currentDoc=doc;},
  bumpGeneration(){generation++;for(const fn of auth.listeners)fn();}
 };
}

function makeDirectActivityView({uid='uid-admin-1',presentationId='APU_1',unitRevision=2,thematicRevision=4,requirementRevision=1,historicalPartial=false}){
 const future=Date.now()+600000;
 const row=historicalPartial
  ?{idApresentacao:presentationId,recordMode:'HISTORICAL_PARTIAL',somenteConsulta:true,acoesMembro:{podeEnviar:false},acoesGestao:{}}
  :{idApresentacao:presentationId,canonicalBasis:{unitRevision,thematicRevision},canonicalPhotoRevision:1,canonicalMaterialBasis:{unitRevision,requirementRevision}};
 return {
  schemaVersion:'portal-reader-view-v1',
  viewId:'activity_ACT_1',
  basis:{ownerUid:uid,expiresAt:{toMillis:()=>future}},
  data:{
   admin:{ok:true,data:{atividade:{idAtividade:'ACT_1'},apresentacoes:[row]}},
   normal:{ok:true,data:{idAtividade:'ACT_1'}}
  }
 };
}

test('A1: directReaders /admin/atividades/detalhe populates presentationGenerations and authorizes regularization (DEV & PROD)',withGstaticMock(async()=>{
 for(const [env,projectId] of [['dev','geapa-convergencia-dev'],['prod','portal-geapa']]){
  const {createActBrowserClient}=await import(pathToFileURL(root+'/dist/'+env+'/assets/act-command/act-browser-client.mjs'));
  const h=makeHarness({env,projectId,initialDoc:makeDirectActivityView({unitRevision:3,thematicRevision:5})});
  const client=createActBrowserClient({auth:h.auth,db:h.db,sdk:h.sdk,storage:h.storage,fetchImpl:h.fetchImpl,enabled:true});

  const detail=await client.apiGet('/admin/atividades/detalhe',{idAtividade:'ACT_1'});
  a.equal(detail.ok,true);
  a.equal(detail.data.apresentacoes[0].idApresentacao,'APU_1');

  await a.rejects(
   ()=>client.apiPost('/v2/apresentacoes/titulo-eixo/registrar',{
    payload:JSON.stringify({
     idApresentacao:'APU_1',
     motivo:'Regularização documental em '+env,
     confirmed:true,
     tituloApresentacao:'Tema regularizado'
    })
   }),
   err=>err.code==='COMMAND_NOT_ADMITTED'
  );
  const prepareCall=h.calls.find(c=>c.kind==='http'&&c.action==='flowPortalPrepare');
  a.ok(prepareCall,env+' flowPortalPrepare should be reached without client-side STALE_AUTHORIZATION');
  a.deepEqual(prepareCall.request.basis,{unitRevision:3,thematicRevision:5});
 }
}));

test('A1: changing auth generation rejects stale presentationGenerations and reloading updates basis',withGstaticMock(async()=>{
 const {createActBrowserClient}=await import(pathToFileURL(root+'/dist/dev/assets/act-command/act-browser-client.mjs'));
 const h=makeHarness({initialDoc:makeDirectActivityView({unitRevision:1,thematicRevision:2})});
 const client=createActBrowserClient({auth:h.auth,db:h.db,sdk:h.sdk,storage:h.storage,fetchImpl:h.fetchImpl,enabled:true});

 await client.apiGet('/admin/atividades/detalhe',{idAtividade:'ACT_1'});
 h.bumpGeneration();

 await a.rejects(
  ()=>client.apiPost('/v2/apresentacoes/titulo-eixo/registrar',{
   payload:JSON.stringify({idApresentacao:'APU_1',motivo:'Tentativa antiga',confirmed:true,tituloApresentacao:'Tema'})
  }),
  err=>err.code==='STALE_AUTHORIZATION'
 );

 h.setDoc(makeDirectActivityView({unitRevision:4,thematicRevision:7}));
 await client.apiGet('/admin/atividades/detalhe',{idAtividade:'ACT_1'});
 await a.rejects(
  ()=>client.apiPost('/v2/apresentacoes/titulo-eixo/registrar',{
   payload:JSON.stringify({idApresentacao:'APU_1',motivo:'Nova tentativa',confirmed:true,tituloApresentacao:'Tema atualizado'})
  }),
  err=>err.code==='COMMAND_NOT_ADMITTED'
 );
 const prepareCalls=h.calls.filter(c=>c.kind==='http'&&c.action==='flowPortalPrepare');
 a.equal(prepareCalls.length,1);
 a.deepEqual(prepareCalls[0].request.basis,{unitRevision:4,thematicRevision:7});
}));

test('A1: HISTORICAL_PARTIAL without canonicalBasis clears prior cached basis and pendencias route keeps working',withGstaticMock(async()=>{
 const {createActBrowserClient}=await import(pathToFileURL(root+'/dist/dev/assets/act-command/act-browser-client.mjs'));
 const h=makeHarness({
  initialDoc:makeDirectActivityView({unitRevision:2,thematicRevision:3}),
  pendenciasRows:[{idApresentacao:'APU_PEND',canonicalBasis:{unitRevision:6,thematicRevision:8},canonicalPhotoRevision:2}]
 });
 const client=createActBrowserClient({auth:h.auth,db:h.db,sdk:h.sdk,storage:h.storage,fetchImpl:h.fetchImpl,enabled:true});

 await client.apiGet('/admin/atividades/detalhe',{idAtividade:'ACT_1'});
 client.invalidateReads();
 h.setDoc(makeDirectActivityView({historicalPartial:true}));
 await client.apiGet('/admin/atividades/detalhe',{idAtividade:'ACT_1'});

 await a.rejects(
  ()=>client.apiPost('/v2/apresentacoes/titulo-eixo/registrar',{
   payload:JSON.stringify({idApresentacao:'APU_1',motivo:'Sem base',confirmed:true,tituloApresentacao:'Tema'})
  }),
  err=>err.code==='STALE_AUTHORIZATION'
 );

 const pend=await client.apiGet('/v2/apresentacoes/pendencias',{});
 a.equal(pend.ok,true);
 await a.rejects(
  ()=>client.apiPost('/v2/apresentacoes/titulo-eixo/registrar',{
   payload:JSON.stringify({idApresentacao:'APU_PEND',motivo:'Pendências funcionando',confirmed:true,tituloApresentacao:'Tema pendência'})
  }),
  err=>err.code==='COMMAND_NOT_ADMITTED'
 );
 const prepareCall=h.calls.find(c=>c.kind==='http'&&c.action==='flowPortalPrepare');
 a.deepEqual(prepareCall.request.basis,{unitRevision:6,thematicRevision:8});
}));
