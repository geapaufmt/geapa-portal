const {test}=require('node:test'),a=require('assert/strict'),{pathToFileURL}=require('url'),p=require('path'),fs=require('fs'),vm=require('node:vm');
const {JSDOM}=require('jsdom');
const load=()=>import(pathToFileURL(p.resolve(__dirname,'../dist/prod/assets/act-ui/people-directory.mjs')));
const person=()=>({idPessoa:'PERSON_TEST',displayLabel:'Pessoa <script>privada</script>',state:'SEM_VINCULO',categories:['ACADEMIC','EXTERNAL'],functions:[],relations:[{id:'REL',type:'PROFESSOR',label:'Docente',startDate:null,endDate:null}],cpf:'PRIVATE_SENTINEL',contactEmail:'DO_NOT_RENDER',history:{links:[],functions:[]}});
test('People render uses shared cards with institutionalCode primary display, escaped identity, documented multiple relations and no private or redundant fields',async()=>{const m=await load(),v={...person(),institutionalCode:'GEAPA-000055'},s=m.peopleCards([v]);a(s.includes('Colaboradores acadêmicos'));a(s.includes('Participantes externos'));a(s.includes('data-geapa-card'));a(s.includes('GEAPA-000055'));a(s.includes('data-admin-member-detail="PERSON_TEST"'));a(!s.includes('<small class="geapa-record-id">PERSON_TEST</small>'));a(!s.includes('<dt>Código GEAPA</dt>'));a(s.includes('&lt;script&gt;'));a(!s.includes('PRIVATE_SENTINEL'));a(!s.includes('DO_NOT_RENDER'));});
test('People detail keeps technical IDs collapsed, renders overview summary without duplication, unifies history links+events for ingressantes, and distinguishes unauthorized vs empty',async()=>{const m=await load(),s=m.peopleDetail({...person(),entryDate:'2025-03-01',history:{links:[{id:'L1',type:'MEMBRO_INGRESSANTE',startDate:'2025-03-01',endDate:null}],functions:[],events:[{id:'E1',type:'INGRESSO',effectiveDate:'2025-03-01'}]}});a(s.includes('Código em regularização'));a(s.includes('01/03/2025'));a(s.includes('Ingresso'));a(s.includes('role="tablist"'));a(!s.includes('data-person-tab="cadastral"'));a(!s.includes('<dt>Nome completo</dt>'));a(s.indexOf('PERSON_TEST')>s.indexOf('<details'));a(!s.includes('PRIVATE_SENTINEL'));a(!s.includes('DO_NOT_RENDER'));a(!s.includes('Portal ativo'));const unauthHtml=m.peopleDetail({idPessoa:'PES-2',displayLabel:'Sem Histórico',state:'SEM_VINCULO',categories:['UNCLASSIFIED']});a(unauthHtml.includes('Histórico institucional não autorizado nesta consulta'));});
test('People detail renders 3 tabs when privateFieldsAvailable is true and renderCadastralPanel enforces masked/distinct field states',async()=>{
 const m=await load();
 const html=m.peopleDetail({...person(),idPessoa:'PES-000099',institutionalCode:'GEAPA-000099',privateFieldsAvailable:true});
 a(html.includes('data-person-tab="overview"'));
 a(html.includes('data-person-tab="cadastral"'));
 a(html.includes('data-person-tab="history"'));

 const loadingHtml=m.renderCadastralPanel({status:'loading'});
 a(loadingHtml.includes('Consultando dados cadastrais'));

 const errHtml=m.renderCadastralPanel({status:'error',message:'Limite atingido'});
 a(errHtml.includes('data-cadastral-retry'));
 a(errHtml.includes('Limite atingido'));

 const maskedHtml=m.renderCadastralPanel({
  status:'ready',
  revealedVisible:false,
  data:{
   schemaVersion:'people-cadastral-detail-v1',
   idPessoa:'PES-000099',
   authorizedFields:['displayName','rga','contactEmail','phone','accountBindingStatus','cpfMasked'],
   canRevealCpf:true,
   cpfRevealed:false,
   fields:{
    displayName:'Mariana Nogueira',
    rga:'2024111222',
    contactEmail:'mariana.syn@example.invalid',
    phone:null,
    accountBindingStatus:'VINCULADA',
    cpfMasked:'***.***.***-01'
   }
  }
 });
 a(maskedHtml.includes('***.***.***-01'));
 a(maskedHtml.includes('Não cadastrado'));
 a(maskedHtml.includes('Não autorizado'));
 a(maskedHtml.includes('Conta Google vinculada'));
 a(maskedHtml.includes('data-cadastral-reveal-cpf'));
 a(!maskedHtml.includes('12345678901'));

 const revealedHtml=m.renderCadastralPanel({
  status:'ready',
  revealedVisible:true,
  data:{
   schemaVersion:'people-cadastral-detail-v1',
   idPessoa:'PES-000099',
   authorizedFields:['displayName','cpfMasked'],
   canRevealCpf:true,
   cpfRevealed:true,
   fields:{displayName:'Mariana Nogueira',cpf:'12345678901'}
  }
 });
 a(revealedHtml.includes('12345678901'));
 a(revealedHtml.includes('data-cadastral-hide-cpf'));
});
test('admin-membros.js lazy-loads cadastral data only on tab click, supports reveal/hide and wipes memory/DOM without storage or console leaks',async()=>{
 const dsUrl=pathToFileURL(p.resolve(__dirname,'../dist/prod/assets/act-ui/design-system.mjs')).href;
 const dirUrl=pathToFileURL(p.resolve(__dirname,'../dist/prod/assets/act-ui/people-directory.mjs')).href;
 const dom=new JSDOM('<!doctype html><html><body><div id="admin-membros-content"></div><div id="membro-admin-modal" hidden><h2 id="membro-admin-modal-title"></h2><div id="membro-admin-modal-content"></div><button type="button" data-admin-modal-close>Fechar</button></div></body></html>',{url:'https://portal-geapa.web.app/membros.html'});
 globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.HTMLElement=dom.window.HTMLElement;globalThis.Element=dom.window.Element;globalThis.CustomEvent=dom.window.CustomEvent;globalThis.HTMLButtonElement=dom.window.HTMLButtonElement;globalThis.HTMLFormElement=dom.window.HTMLFormElement;
 try{
  const ds=await import(dsUrl);
  const pd=await import(dirUrl);
  dom.window.PortalDesign=ds;
  dom.window.PortalPeople={cards:pd.peopleCards,detail:pd.peopleDetail,filters:pd.peopleFilters,accounts:()=>{},cadastral:pd.renderCadastralPanel};
  const apiCalls=[];
  const storageWrites=[];
  const consoleLogs=[];
  dom.window.localStorage={setItem:(k,v)=>storageWrites.push(['ls',k,v]),getItem:()=>null,removeItem:()=>{}};
  dom.window.sessionStorage={setItem:(k,v)=>storageWrites.push(['ss',k,v]),getItem:()=>null,removeItem:()=>{}};
  dom.window.PortalDevContext={members:{available:true,canReadPeople:true}};
  dom.window.PortalGeapaAuth={hasPermissao:()=>false,getUsuarioAtual:()=>({idPessoa:'PES-000001'})};
  dom.window.PortalGeapaUi={escaparHtml:s=>ds.esc(s),formatarRotulo:s=>String(s),montarLoadingLocal:m=>`<p>${m}</p>`};
  dom.window.PortalGeapaNavigation={getRotaAtual:()=>'admin-membros'};
  var holdReveal=null;
  var expiryMs=Date.now()+60000;
  dom.window.PortalGeapaApi={
   apiGet:async(route,params)=>{
    apiCalls.push([route,params]);
    if(route==='/admin/pessoas')return {ok:true,data:{items:[{idPessoa:'PES-000099',displayLabel:'Mariana Duarte Nogueira',institutionalCode:'GEAPA-000099',state:'MEMBRO_EFETIVO',categories:['MEMBER'],functions:[]}],total:1,page:1,pages:1,snapshot:'s1',options:{}}};
    if(route==='/admin/pessoas/detalhe')return {ok:true,data:{idPessoa:params.personId,displayLabel:'Mariana Duarte Nogueira',institutionalCode:'GEAPA-000099',state:'MEMBRO_EFETIVO',categories:['MEMBER'],functions:[],relations:[],history:{links:[],functions:[]},privateFieldsAvailable:true}};
    if(route==='/admin/pessoas/dados-cadastrais'){
     if(params.revealCpf&&holdReveal)return new Promise(r=>{holdReveal=r;});
     if(params.revealCpf)return {ok:true,validUntil:expiryMs,data:{schemaVersion:'people-cadastral-detail-v1',idPessoa:params.personId,purpose:params.purpose,authorizedFields:['displayName','rga','contactEmail','cpfMasked'],canRevealCpf:true,cpfRevealed:true,fields:{displayName:'Mariana Duarte Nogueira',rga:'2024111222',contactEmail:'mariana.syn@example.invalid',cpf:'12345678901'}}};
     return {ok:true,validUntil:expiryMs,data:{schemaVersion:'people-cadastral-detail-v1',idPessoa:params.personId,authorizedFields:['displayName','rga','contactEmail','cpfMasked'],canRevealCpf:true,cpfRevealed:false,fields:{displayName:'Mariana Duarte Nogueira',rga:'2024111222',contactEmail:'mariana.syn@example.invalid',cpfMasked:'***.***.***-01'}}};
    }
    return {ok:false};
   },
   apiPost:async()=>({ok:false})
  };
  const code=fs.readFileSync(p.resolve(__dirname,'../src/modules/admin-membros.js'),'utf8');
  vm.runInNewContext(code,{window:dom.window,document:dom.window.document,setTimeout,clearTimeout,CustomEvent:dom.window.CustomEvent,Error,Math,Date,String,Array,Object,JSON,Intl,console:{log:(...xs)=>consoleLogs.push(xs),warn:(...xs)=>consoleLogs.push(xs),error:(...xs)=>consoleLogs.push(xs)}});
  await new Promise(r=>setTimeout(r,20));
  a.equal(apiCalls.some(([r])=>r==='/admin/pessoas/dados-cadastrais'),false);
  dom.window.document.querySelector('[data-admin-member-detail="PES-000099"]').click();
  await new Promise(r=>setTimeout(r,20));
  // Detail open does NOT eagerly fetch /dados-cadastrais
  a.equal(apiCalls.some(([r])=>r==='/admin/pessoas/dados-cadastrais'),false);
  dom.window.document.querySelector('[data-person-tab="cadastral"]').click();
  await new Promise(r=>setTimeout(r,20));
  a(dom.window.document.getElementById('membro-admin-modal-content').textContent.includes('***.***.***-01'));
  a(!dom.window.document.getElementById('membro-admin-modal-content').textContent.includes('12345678901'));
  dom.window.document.querySelector('[data-cadastral-reveal-cpf]').click();
  await new Promise(r=>setTimeout(r,20));
  a(dom.window.document.getElementById('membro-admin-modal-content').textContent.includes('12345678901'));
  // Ocultar CPF removes full CPF AND restores masked CPF instead of "Não disponível"
  dom.window.document.querySelector('[data-cadastral-hide-cpf]').click();
  a(!dom.window.document.getElementById('membro-admin-modal-content').textContent.includes('12345678901'));
  a(dom.window.document.getElementById('membro-admin-modal-content').textContent.includes('***.***.***-01'));
  // Suspension immediately clears sensitive data even when dialog remains mounted
  dom.window.document.querySelector('[data-cadastral-reveal-cpf]').click();
  await new Promise(r=>setTimeout(r,20));
  a(dom.window.document.getElementById('membro-admin-modal-content').textContent.includes('12345678901'));
  dom.window.document.dispatchEvent(new dom.window.CustomEvent('portal:act-session-suspended'));
  a(!dom.window.document.getElementById('membro-admin-modal-content').textContent.includes('12345678901'));
  // Late async reveal response after cleanup/unavailable is discarded
  holdReveal=true;
  dom.window.document.querySelector('[data-person-tab="cadastral"]').click();
  await new Promise(r=>setTimeout(r,20));
  dom.window.document.querySelector('[data-cadastral-reveal-cpf]').click();
  await new Promise(r=>setTimeout(r,10));
  const resolveLate=holdReveal;holdReveal=null;
  dom.window.document.dispatchEvent(new dom.window.CustomEvent('portal:members-session-unavailable'));
  if(typeof resolveLate==='function')resolveLate({ok:true,validUntil:Date.now()+60000,data:{schemaVersion:'people-cadastral-detail-v1',idPessoa:'PES-000099',authorizedFields:['cpfMasked'],canRevealCpf:true,cpfRevealed:true,fields:{cpf:'12345678901'}}});
  await new Promise(r=>setTimeout(r,20));
  a(!dom.window.document.getElementById('membro-admin-modal-content').textContent.includes('12345678901'));
  // Short validUntil still clears after a background list refresh (portal:members-session-ready)
  expiryMs=Date.now()+60;
  dom.window.document.querySelector('[data-person-tab="cadastral"]').click();
  await new Promise(r=>setTimeout(r,20));
  dom.window.document.dispatchEvent(new dom.window.CustomEvent('portal:members-session-ready'));
  await new Promise(r=>setTimeout(r,90));
  a(dom.window.document.getElementById('membro-admin-modal-content').textContent.includes('expirou'));
  dom.window.document.dispatchEvent(new dom.window.CustomEvent('portal:act-session-cleared'));
  a.equal(dom.window.document.getElementById('membro-admin-modal-content').textContent,'');
  a.equal(storageWrites.length,0);
  a.equal(consoleLogs.length,0);
 }finally{
  delete globalThis.window;delete globalThis.document;delete globalThis.HTMLElement;delete globalThis.Element;delete globalThis.CustomEvent;delete globalThis.HTMLButtonElement;delete globalThis.HTMLFormElement;
 }
});
test('People filters use only documented server options and no frontend institutional calculation',async()=>{const m=await load(),s=m.peopleFilters({category:'EXTERNAL'},{states:['SEM_VINCULO'],roles:['DIRETOR_ADMINISTRATIVO']});a(s.includes('value="EXTERNAL" selected'));a(s.includes('Todas as pessoas'));a(!s.includes('MEMBRO_EFETIVO'));});
test('Old administrative URL remains an alias and public directory remains independent',()=>{const s=fs.readFileSync(p.resolve(__dirname,'../src/session/navigation.mjs'),'utf8');a(s.includes("['admin/membros','admin/pessoas']"));a(s.includes("rota('membros-publicos', 'Membros'"));a(s.includes("rota('admin-membros', 'Pessoas', 'admin/pessoas'"));});
test('Cadastral route allowlist and RATE_LIMIT_EXCEEDED error handling are registered cleanly',async()=>{
 const ops=await import(pathToFileURL(p.resolve(__dirname,'../src/services/member-operations.mjs')).href);
 const cfg=await import(pathToFileURL(p.resolve(__dirname,'../src/services/specialized-readers-config.mjs')).href);
 const devCfg=await import(pathToFileURL(p.resolve(__dirname,'../config/variants/dev/src/services/specialized-readers-config.mjs')).href);
 const devProf=fs.readFileSync(p.resolve(__dirname,'../config/variants/dev/src/session/profile.mjs'),'utf8');
 const srcProf=fs.readFileSync(p.resolve(__dirname,'../src/session/profile.mjs'),'utf8');
 const errs=await import(pathToFileURL(p.resolve(__dirname,'../src/services/errors.mjs')).href);
 a(ops.memberReadRoutes.includes('/admin/pessoas/dados-cadastrais'));
 a(cfg.specializedReadersConfig.routes.includes('/admin/pessoas/dados-cadastrais'));
 a(devCfg.specializedReadersConfig.routes.includes('/admin/pessoas/dados-cadastrais'));
 a.equal(devProf.replaceAll('\r\n','\n'),srcProf.replaceAll('\r\n','\n'));
 a(errs.CODES.includes('RATE_LIMIT_EXCEEDED'));
});
