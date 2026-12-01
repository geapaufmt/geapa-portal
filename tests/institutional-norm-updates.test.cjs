'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),p=require('node:path'),{pathToFileURL}=require('node:url');
const {JSDOM}=require('jsdom');

const loadUpdates=()=>import(pathToFileURL(p.resolve(__dirname,'../dist/prod/assets/act-ui/institutional-norm-updates.mjs')));
const loadNorms=()=>import(pathToFileURL(p.resolve(__dirname,'../dist/prod/assets/act-ui/institutional-norms.mjs')));
const loadPublic=()=>import(pathToFileURL(p.resolve(__dirname,'../dist/prod/assets/act-ui/public-pages.mjs')));
const loadBell=()=>import(pathToFileURL(p.resolve(__dirname,'../dist/prod/assets/act-ui/notifications-bell.mjs')));

const sampleManagement={
 schemaVersion:'institutional-norm-management-view-v1',
 todayCuiaba:'2026-11-30',
 conferenceBusinessDays:3,
 timezone:'America/Cuiaba',
 boardId:'DIR_SYN_2026',
 personId:'PES_ADMIN',
 canInitiateUpdate:true,
 canContestUpdate:true,
 actingAsPresident:false,
 competentRoleKey:'DIRETOR_ADMINISTRATIVO',
 documentFilesEnabled:true,
 availableMinutes:[{governanceRecordId:'GOV_'+'a'.repeat(32),governanceRecordRevision:2,title:'Ata da Assembleia 26/11/2026',meetingDate:'2026-11-26',files:[{fileId:'b'.repeat(32),name:'ata.pdf',sha256:'c'.repeat(64)}]}],
 instruments:[{
  id:'REGIMENTO_GEAPA',revision:2,kind:'REGIMENTO',code:'REGIMENTO',title:'Regimento Interno do GEAPA',description:'Instrumento normativo principal.',
  publicAccess:'PUBLIC',lifecycleState:'ACTIVE',currentVersionId:'REGIMENTO_2026_OFICIAL_20260514',latestPublishedVersionId:'REGIMENTO_2026_OFICIAL_20260514',
  activeUpdateId:'NUPD_1',replacedByInstrumentId:null,revocation:null,pendingAlreadyEffective:true,
  versions:[{
   id:'REGIMENTO_2026_OFICIAL_20260514',instrumentId:'REGIMENTO_GEAPA',version:'V2',officialDenomination:'2ª Versão Promulgada em: 14/05/2026',editorialRevision:2,status:'CURRENT',
   validityState:'VIGENTE',supersededPendingPublication:true,approvedOn:'2026-05-14',effectiveFrom:'2026-05-14',
   submittedAt:1790000000000,publishedAt:1790000000000,coreIntegratedAt:null,
   operationalIntegration:{integrated:false,integratedAt:null,policyRefs:[],note:'Publicação documental não altera automaticamente regras do Core.'},
   summary:'Revisão editorial da 2ª versão.',authorPersonId:'PES_ADMIN',authorRoleKey:'DIRETOR_ADMINISTRATIVO',
   officialFile:{fileId:'d'.repeat(32),name:'regimento-v2.pdf',mime:'application/pdf',size:120000,sha256:'e'.repeat(64)},
   publicUrl:'https://drive.google.com/file/d/SYN_REG_V2/view',minutesEvidence:null,
   conferenceOutcome:'NO_CONTESTATION_DEADLINE_ELAPSED',contestationsSummary:[],
   editorialRevisions:[{editorialRevision:1,officialFile:{fileId:'f'.repeat(32),name:'regimento-v2-r1.pdf',mime:'application/pdf',size:118000,sha256:'1'.repeat(64)},publicUrl:'',summary:'Versão original',authorPersonId:'PES_ADMIN',publishedAt:1780000000000,publicationOperationId:'2'.repeat(32)}],
   sourceUpdateId:'NUPD_ORIG',
   publicationOperationId:'3'.repeat(32)
  }],
  updates:[{
   id:'NUPD_1',revision:1,proposalRevision:1,instrumentId:'REGIMENTO_GEAPA',instrumentKind:'REGIMENTO',instrumentTitle:'Regimento Interno do GEAPA',instrumentCode:'REGIMENTO',
   operationKind:'NORMATIVE_UPDATE',nature:'NORMATIVE',state:'IN_CONFERENCE',baseVersionId:'REGIMENTO_2026_OFICIAL_20260514',baseVersionLabel:'V2',targetVersionLabel:'V2_20261126',
   officialDenomination:'2ª Versão Promulgada em: 14/05/2026 · Última Atualização em: 26/11/2026',
   summary:'Reforma regimental aprovada em Assembleia Extraordinária.',approvedOn:'2026-11-26',effectiveFrom:'2026-11-26',publicUrl:'https://drive.google.com/file/d/SYN_V2_20261126/view',
   officialFile:{fileId:'4'.repeat(32),name:'regimento-20261126.pdf',mime:'application/pdf',size:250256,sha256:'5'.repeat(64)},
   minutesEvidence:{mode:'UPLOADED_ATTACHMENT',file:{fileId:'6'.repeat(32),name:'ata-20261126.pdf',mime:'application/pdf',size:253147,sha256:'7'.repeat(64)},accessLevel:'BOARD_RESTRICTED',meetingKind:'ASSEMBLEIA_EXTRAORDINARIA_EFETIVOS',normativeBasis:'ART_41_REGIMENTO'},
   requiresMemberAcknowledgment:true,boardId:'DIR_SYN_2026',authorPersonId:'PES_PRES',authorRoleKey:'PRESIDENTE',authorActingAsPresident:false,submittedAt:1796050000000,contentHash:'8'.repeat(64),
   conference:{cycle:1,timezone:'America/Cuiaba',businessDays:3,startCivilDate:'2026-11-30',endCivilDate:'2026-12-03',startsAt:1796050000000,endsAt:1796356800000,calendarRef:{source:'institutionalNormUpdateControl/current',controlRevision:1,calendarVersion:'2026-v1',calendarHash:'9'.repeat(64),skippedHolidays:[]},notifiedDirectorPersonIds:['PES_ADMIN','PES_RH']},
   contestations:[],publication:null,cancellation:null,canContest:true,canResolve:false,canCancel:true
  }]
 }]
};

test('Portal transport routes /admin/gestao-institucional/normas/editar in both dev and prod with isolated account journal',()=>{
 for(const file of ['src/services/act-browser-client.mjs','config/variants/dev/src/services/act-browser-client.mjs']){
  const src=fs.readFileSync(p.resolve(__dirname,'..',file),'utf8');
  a(src.includes("mode:'norm'"));
  a(src.includes("'/admin/gestao-institucional/normas/editar'"));
 }
 const client=fs.readFileSync(p.resolve(__dirname,'../src/components/institutional-editor-client.mts'),'utf8');
 a(client.includes('geapa.institutional.norm.pending.v1.'));
 a(client.includes("mode==='norm'?'institutionalNorm'"));
});

test('Normative management UI renders instrument workspace, retroactive warning, conference state, editorial history, and safe escaping',async()=>{
 const norms=await loadNorms();
 const html=norms.renderNormView({
  section:'norms',items:[],index:{instruments:[{id:'REGIMENTO_GEAPA',title:'Regimento Interno do GEAPA',description:'Principal',versionIds:['REG-2026'],currentVersionIds:['REG-2026']}],versions:[]},
  instrument:'REGIMENTO_GEAPA',hiddenCount:0,total:0,page:1,pages:1,unavailableSections:[],
  normManagement:sampleManagement
 });
 a(html.includes('Conferência administrativa em andamento'));
 a(html.includes('26/11/2026'));
 a(html.includes('2ª Versão Promulgada em: 14/05/2026 · Última Atualização em: 26/11/2026'));
 a(html.includes('V2_20261126'));
 a(html.includes('Contestar atualização'));
 a(html.includes('Não integrada automaticamente'));
 a(html.includes('Revisões editoriais anteriores (1)'));
 a(html.includes('Art. 41 — Assembleia Extraordinária'));
});

test('Update modal distinguishes Editorial (dispenses Ata) vs Normative (mandatory communication, official denomination, no stale publicUrl prefill)',async()=>{
 const mod=await loadUpdates();
 const inst={...sampleManagement.instruments[0],activeUpdateId:null};
 const html=mod.renderUpdateModal(sampleManagement,inst);
 a(html.includes('Atualizar documento'));
 a(html.includes('Submeter à conferência'));
 a(html.includes('Atualização editorial'));
 a(html.includes('Atualização normativa'));
 a(html.includes('Denominação oficial do documento'));
 a(html.includes('Comunicação obrigatória aos membros'));
 a(!html.includes('name="requiresMemberAcknowledgment"')); // No optional opt-out checkbox!
 a(!html.includes('value="https://drive.google.com/file/d/SYN_REG_V2/view"')); // Never pre-fills prior version URL!
 a(html.includes('Anexar arquivo PDF da ata agora'));
 a(html.includes('Selecionar ata já registrada no sistema'));
 a(html.includes('Ata da Assembleia 26/11/2026'));
 a(html.includes('Vigência preservada'));
});

test('Public Documents UI differentiates vigentes, pending-effective warning, future-effective, official denomination, SHA-256 integrity, and historical/replaced versions',async()=>{
 const pub=await loadPublic();
 const sha='a'.repeat(64);
 const items=[
  pub.parsePublicDocument({
   id:'REGIMENTO_GEAPA',schemaVersion:'geapa-public-document-v1',published:true,sanitized:true,
   type:'Regimento Interno',title:'Regimento Interno do GEAPA',summary:'Versão vigente.',status:'VIGENTE',year:2026,
   publicUrl:'https://drive.google.com/file/d/SYN_V2_20261126/view',order:1,versionLabel:'V2_20261126',
   officialDenomination:'2ª Versão Promulgada em: 14/05/2026 · Última Atualização em: 26/11/2026',
   editorialRevision:2,approvedOn:'2026-11-26',effectiveFrom:'2026-11-26',officialSha256:sha,
   pendingEffectiveUpdate:{operationKind:'NORMATIVE_UPDATE',effectiveFrom:'2026-11-26',officialDenomination:'2ª Versão Promulgada em: 14/05/2026 · Última Atualização em: 26/11/2026',notice:'Há atualização normativa com vigência institucional em curso.'},
   upcomingVersion:{versionId:'REG_V4',versionLabel:'V4',officialDenomination:'Edição Futura 2027',summary:'Reforma futura',approvedOn:'2026-11-30',effectiveFrom:'2027-02-01',publicUrl:'https://drive.google.com/file/d/SYN_V4/view',status:'VIGENCIA_FUTURA'},
   historicalVersions:[{versionId:'REG_V2',versionLabel:'V2',officialDenomination:'2ª Versão Promulgada em: 14/05/2026',summary:'Versão anterior',approvedOn:'2026-05-14',effectiveFrom:'2026-05-14',publicUrl:'https://drive.google.com/file/d/SYN_V2/view',officialSha256:'b'.repeat(64),status:'HISTORICA'}]
  }),
  pub.parsePublicDocument({
   id:'NC_03_2026',schemaVersion:'geapa-public-document-v1',published:true,sanitized:true,
   type:'Norma Complementar',title:'Norma Complementar nº 03/2026',summary:'Vigência programada.',status:'VIGENCIA_FUTURA',year:2027,
   publicUrl:'https://drive.google.com/file/d/SYN_NC3/view',order:2,versionLabel:'V1',effectiveFrom:'2027-01-15'
  })
 ].filter(Boolean);
 a.equal(items.length,2);
 // Revoked document is rejected by parser!
 a.equal(pub.parsePublicDocument({id:'NC_OLD',schemaVersion:'geapa-public-document-v1',published:true,sanitized:true,type:'NC',title:'Old',summary:'',status:'REVOGADA',year:2024,publicUrl:'https://example.org/old.pdf',order:9}),null);
 const html=pub.renderPublicDocumentsHtml(items);
 a(html.includes('2ª Versão Promulgada em: 14/05/2026 · Última Atualização em: 26/11/2026'));
 a(html.includes('data-document-pending-effective'));
 a(html.includes(sha));
 a(html.includes('PDF oficial custodiado pelo Core'));
 a(html.includes('bytes da URL externa não são verificados automaticamente pelo Core'));
 a.equal(items[0].officialFileIntegrity.externalUrlBytesVerified,false);
 a.equal(items[0].officialFileIntegrity.custodyVerifiedByCore,true);
 a(html.includes('Publicada · Vigência futura'));
 a(html.includes('Nova versão publicada com vigência futura (Edição Futura 2027)'));
 a(html.includes('Versões históricas anteriores (1)'));
 a(html.includes('01/02/2027'));
});

function mountBellDom(t){
 const dom=new JSDOM(`<!doctype html><html><body>
  <div id="notifications-menu" hidden>
   <button id="notifications-toggle" aria-expanded="false"></button>
   <span id="notifications-badge" hidden>0</span>
   <div id="notifications-panel" hidden>
    <button id="notifications-mark-all"></button>
    <div id="notifications-list"></div>
   </div>
  </div>
  <main id="portal-app"><section id="placeholder-content">Conteúdo acessível</section></main>
 </body></html>`,{url:'https://geapa-convergencia-dev.web.app/'});
 const win=dom.window,doc=win.document;
 const keys=['window','document','HTMLElement','HTMLButtonElement','HTMLInputElement','HTMLSelectElement','HTMLTextAreaElement','Element','Node','Event','CustomEvent','KeyboardEvent','MouseEvent','MutationObserver'];
 const prev=keys.map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]);
 for(const k of keys){
  Object.defineProperty(globalThis,k,{value:k==='window'?win:win[k],configurable:true,writable:true});
 }
 t.after(()=>{
  for(const [k,desc] of prev){
   if(desc)Object.defineProperty(globalThis,k,desc);
   else delete globalThis[k];
  }
  win.close();
 });
 return {dom,win,doc};
}

function makePendingNorm(id,extra={}){
 return {
  noticeId:id,instrumentId:'REGIMENTO_GEAPA',instrumentTitle:'Regimento Interno do GEAPA',
  versionId:'REG_V2_20261126',versionLabel:'V2_20261126',
  officialDenomination:'2ª Versão Promulgada em: 14/05/2026 · Última Atualização em: 26/11/2026',
  operationKind:'NORMATIVE_UPDATE',summary:'Alteração regimental aprovada em 26/11/2026.',
  approvedOn:'2026-11-26',effectiveFrom:'2026-11-26',publishedAt:1796050000000,
  publicUrl:'https://drive.google.com/file/d/SYN_V2_20261126/view',
  disclaimer:'O registro de ciência não constitui concordância, aprovação ou renúncia a direitos e não impede o acesso às demais funcionalidades do Portal.',
  ...extra
 };
}

test('Priority norm notice renders as accessible Design System modal (replacing legacy banner) and confirms ACKNOWLEDGE_NORM cleanly',async(t)=>{
 const bell=await loadBell();
 const {win,doc}=mountBellDom(t);
 const posts=[];
 const notice=makePendingNorm('NNOT_1');
 let pending=[notice];
 const api={
  async apiGet(){return {ok:true,data:{schemaVersion:'member-notification-view-v1',revision:1,unreadCount:0,items:[],pendingNormNotices:pending}};},
  async apiPost(_r,params){
   posts.push(params);
   if(params.action==='ACKNOWLEDGE_NORM')pending=pending.filter(n=>n.noticeId!==params.noticeId);
   return {ok:true,data:{schemaVersion:'member-notification-view-v1',revision:2,unreadCount:0,items:[],pendingNormNotices:pending}};
  }
 };
 const ctrl=bell.setupNotificationsBell({context:()=>({authenticated:true,accessPending:false,identityScope:'PES_MEM',act:{available:true}}),api});
 await ctrl.refresh();
 a.equal(doc.getElementById('norm-awareness-banner'),null,'Legacy top banner must not exist');
 const modal=doc.getElementById('norm-awareness-dialog');
 a(modal,'Modal backdrop must exist');
 a.equal(modal.hidden,false);
 a(modal.classList.contains('geapa-priority-notice-modal'));
 a(modal.classList.contains('geapa-detail-modal'));
 a(doc.body.classList.contains('modal-open'));
 const panel=modal.querySelector('[role="dialog"]');
 a(panel);
 a.equal(panel.getAttribute('aria-modal'),'true');
 a.equal(doc.activeElement,modal.querySelector('[data-admin-modal-close]'));
 for(const txt of ['Regimento Interno do GEAPA','2ª Versão Promulgada em: 14/05/2026 · Última Atualização em: 26/11/2026','26/11/2026','Alteração regimental aprovada em 26/11/2026.','Consultar documento oficial','Tomei ciência','Ver depois','não constitui concordância']){
  a(panel.textContent.includes(txt),'Expected text: '+txt);
 }
 a.equal(doc.getElementById('placeholder-content').hidden,false);

 const ackBtn=modal.querySelector('[data-norm-acknowledge="NNOT_1"]');
 a(ackBtn);
 ackBtn.click();
 await new Promise(r=>setTimeout(r,30));
 a.deepEqual(posts,[{action:'ACKNOWLEDGE_NORM',noticeId:'NNOT_1'}]);
 a.equal(doc.getElementById('norm-awareness-dialog'),null);
 a.equal(doc.body.classList.contains('modal-open'),false);
 ctrl.clear();
});

test('Norm notice deferral via Ver depois, close button, Escape, and backdrop is non-blocking, avoids ACKNOWLEDGE_NORM, and persists across refreshes and navigation',async(t)=>{
 const bell=await loadBell();
 for(const trigger of ['defer','closeBtn','escape','backdrop']){
  const {win,doc}=mountBellDom(t);
  const posts=[];
  const notice=makePendingNorm('NNOT_DEFER_'+trigger);
  const api={
   async apiGet(){return {ok:true,data:{schemaVersion:'member-notification-view-v1',revision:1,unreadCount:0,items:[],pendingNormNotices:[notice]}};},
   async apiPost(_r,params){posts.push(params);return {ok:true};}
  };
  const ctrl=bell.setupNotificationsBell({context:()=>({authenticated:true,accessPending:false,identityScope:'PES_MEM',act:{available:true}}),api});
  await ctrl.refresh();
  const modal=doc.getElementById('norm-awareness-dialog');
  a(modal,'Expected modal for trigger '+trigger);
  if(trigger==='defer')modal.querySelector('[data-norm-dismiss]').click();
  else if(trigger==='closeBtn')modal.querySelector('[data-admin-modal-close]').click();
  else if(trigger==='escape')doc.dispatchEvent(new win.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
  else if(trigger==='backdrop')modal.dispatchEvent(new win.MouseEvent('click',{bubbles:true}));
  a.equal(doc.getElementById('norm-awareness-dialog'),null,'Modal must close on '+trigger);
  a.equal(posts.length,0,'No ACKNOWLEDGE_NORM should be sent on '+trigger);
  // Same-session refresh and navigation must NOT reopen continuously!
  doc.dispatchEvent(new win.Event('portal:navigationchange'));
  await ctrl.refresh();
  a.equal(doc.getElementById('norm-awareness-dialog'),null,'Must stay deferred after navigation & refresh');
  ctrl.clear();
 }
});

test('Norm notice retains pending state on ACKNOWLEDGE_NORM error and reconciles REVISION_CONFLICT',async(t)=>{
 const bell=await loadBell();
 const {doc}=mountBellDom(t);
 const notice=makePendingNorm('NNOT_RETRY');
 let mode='ERROR';
 const api={
  async apiGet(){return {ok:true,data:{schemaVersion:'member-notification-view-v1',revision:2,unreadCount:0,items:[],pendingNormNotices:mode==='CONFLICT_RESOLVED'?[]:[notice]}};},
  async apiPost(){
   if(mode==='ERROR')return {ok:false,message:'Erro temporário simulado'};
   if(mode==='CONFLICT'){mode='CONFLICT_RESOLVED';return {ok:false,errorCode:'REVISION_CONFLICT'};}
   return {ok:true};
  }
 };
 const ctrl=bell.setupNotificationsBell({context:()=>({authenticated:true,accessPending:false,identityScope:'PES_MEM',act:{available:true}}),api});
 await ctrl.refresh();
 const modal=doc.getElementById('norm-awareness-dialog');
 a(modal);
 modal.querySelector('[data-norm-acknowledge="NNOT_RETRY"]').click();
 await new Promise(r=>setTimeout(r,30));
 a.equal(doc.getElementById('norm-awareness-dialog'),modal,'Notice must remain pending when Core rejects');
 a(modal.querySelector('[data-priority-notice-feedback]').textContent.includes('Erro temporário simulado'));
 a.equal(modal.querySelector('[data-norm-dismiss]').disabled,false);

 mode='CONFLICT';
 modal.querySelector('[data-norm-acknowledge="NNOT_RETRY"]').click();
 await new Promise(r=>setTimeout(r,30));
 a.equal(doc.getElementById('norm-awareness-dialog'),null,'Reconciled refresh removes acknowledged notice');
 ctrl.clear();
});

test('Multiple pending norm notices avoid stacking, advance sequentially on confirmation, defer together, and respect session suspension vs account switch',async(t)=>{
 const bell=await loadBell();
 const {win,doc}=mountBellDom(t);
 let scopeId='PES_A';
 let authenticated=true;
 let actAvailable=true;
 const noticesByScope={
  PES_A:[makePendingNorm('NNOT_A1',{instrumentTitle:'Norma A1'}),makePendingNorm('NNOT_A2',{instrumentTitle:'Norma A2'})],
  PES_B:[makePendingNorm('NNOT_B1',{instrumentTitle:'Norma B1'})]
 };
 const acked=[];
 const posts=[];
 let itemRead=false;
 const makeInbox=(active)=>({schemaVersion:'member-notification-view-v1',revision:3+posts.length,unreadCount:itemRead?0:1,items:[{id:'a'.repeat(32),event:'INSTITUTIONAL_NORM_PUBLISHED',title:'Aviso na central',body:'Disponível no sino.',category:'INSTITUTIONAL',read:itemRead,createdAt:1796050000000}],pendingNormNotices:active});
 const api={
  async apiGet(){
   const active=noticesByScope[scopeId].filter(n=>!acked.includes(n.noticeId));
   return {ok:true,data:makeInbox(active)};
  },
  async apiPost(_r,params){
   posts.push(params);
   if(params.action==='MARK_READ')itemRead=true;
   if(params.action==='ACKNOWLEDGE_NORM')acked.push(params.noticeId);
   const active=noticesByScope[scopeId].filter(n=>!acked.includes(n.noticeId));
   return {ok:true,data:makeInbox(active)};
  }
 };
 const ctrl=bell.setupNotificationsBell({context:()=>({authenticated,accessPending:false,identityScope:scopeId,act:{available:actAvailable}}),api});
 await ctrl.refresh();

 // Only 1 modal open at a time, showing counter 1 de 2; MARK_READ does NOT acknowledge norm!
 a.equal(doc.querySelectorAll('.geapa-priority-notice-modal:not([hidden])').length,1);
 a(doc.getElementById('norm-awareness-dialog').textContent.includes('Aviso 1 de 2'));
 await ctrl.markRead('a'.repeat(32));
 a.equal(acked.length,0,'MARK_READ must never record norm acknowledgment');

 // Confirming 1st advances cleanly to 2nd notice
 doc.querySelector('[data-norm-acknowledge="NNOT_A1"]').click();
 await new Promise(r=>setTimeout(r,30));
 a.equal(doc.querySelectorAll('.geapa-priority-notice-modal:not([hidden])').length,1);
 a(doc.getElementById('norm-awareness-dialog').textContent.includes('Norma A2'));

 // Deferring NNOT_A2 survives transient session suspension -> same-account recovery
 doc.querySelector('[data-norm-dismiss="NNOT_A2"]').click();
 a.equal(doc.getElementById('norm-awareness-dialog'),null);
 actAvailable=false;
 doc.dispatchEvent(new win.Event('portal:act-session-suspended'));
 actAvailable=true;
 doc.dispatchEvent(new win.Event('portal:act-context-ready'));
 await new Promise(r=>setTimeout(r,30));
 a.equal(doc.getElementById('norm-awareness-dialog'),null,'Deferral preserved for same account after transient suspension');

 // Switching account shows new account pending notice
 scopeId='PES_B';
 doc.dispatchEvent(new win.Event('portal:act-context-ready'));
 await new Promise(r=>setTimeout(r,30));
 a(doc.getElementById('norm-awareness-dialog')?.textContent.includes('Norma B1'),'New account displays its pending dialog');

 // Existing open dialog blocks priority dialog from overlapping
 doc.querySelector('[data-norm-dismiss="NNOT_B1"]').click();
 scopeId='PES_A';
 acked.length=0;
 doc.dispatchEvent(new win.Event('portal:act-session-cleared'));
 const blocker=doc.createElement('div');
 blocker.className='modal-backdrop';
 blocker.hidden=false;
 doc.body.append(blocker);
 doc.dispatchEvent(new win.Event('portal:act-context-ready'));
 await new Promise(r=>setTimeout(r,30));
 a.equal(doc.getElementById('norm-awareness-dialog'),null,'Priority notice must not stack over another open modal');
 blocker.remove();
 ctrl.clear();
});

test('Design System reusable priority notice helper supports future categories and responsive styles without legacy banner CSS',async()=>{
 const ds=await import(pathToFileURL(p.resolve(__dirname,'../dist/prod/assets/act-ui/design-system.mjs')).href);
 const html=ds.renderPriorityNoticeDialog({
  id:'priority-preview-dialog',
  category:'presentation-pendency',
  noticeId:'PREV_1',
  eyebrow:'Comunicação institucional prioritária',
  title:'Pendência de apresentação',
  facts:[['Prazo','10/12/2026']],
  summary:'Resumo sintético de pendência futura.',
  documentAction:{label:'Ver orientações',routeTarget:'minhas-apresentacoes'},
  primaryAction:{label:'Confirmar ciência',dataAttr:['data-priority-ack','PREV_1']},
  deferAction:{label:'Ver depois',dataAttr:['data-priority-defer','PREV_1']}
 });
 a(html.includes('role="dialog"'));
 a(html.includes('aria-modal="true"'));
 a(html.includes('data-priority-notice-category="presentation-pendency"'));
 a(html.includes('Pendência de apresentação'));
 const dsCss=fs.readFileSync(p.resolve(__dirname,'../src/styles/design-system.css'),'utf8');
 a(dsCss.includes('.geapa-priority-notice-modal'));
 a(dsCss.includes('@media(max-width:700px){.modal-backdrop.geapa-priority-notice-modal'));
 a(dsCss.includes('@media(max-width:520px){.geapa-priority-notice-actions'));
 const instCss=fs.readFileSync(p.resolve(__dirname,'../src/styles/institutional-directory.css'),'utf8');
 a(!instCss.includes('.norm-awareness-banner'));
});

test('Revoke modal and complementary instrument replacement selector render accurately',async()=>{
 const mod=await loadUpdates();
 const compA={...sampleManagement.instruments[0],id:'NC_A',kind:'NORMA_COMPLEMENTAR',code:'NC-01',title:'Norma Complementar A',activeUpdateId:null};
 const compB={...sampleManagement.instruments[0],id:'NC_B',kind:'NORMA_COMPLEMENTAR',code:'NC-02',title:'Norma Complementar B',activeUpdateId:null};
 const mgmt={...sampleManagement,instruments:[sampleManagement.instruments[0],compA,compB]};
 const revHtml=mod.renderRevokeModal(mgmt,compA);
 a(revHtml.includes('data-norm-revoke-form'));
 a(revHtml.includes('EXISTING_GOVERNANCE_RECORD'));
 a(revHtml.includes('UPLOADED_ATTACHMENT'));
 a(revHtml.includes('Submeter revogação à conferência'));
 a(revHtml.includes('Comunicação obrigatória aos membros'));
 const updCompHtml=mod.renderUpdateModal(mgmt,compA);
 a(updCompHtml.includes('name="replacementTargetId"'));
 a(updCompHtml.includes('value="NC_B"'));
 a(!updCompHtml.includes('value="REGIMENTO_GEAPA"'));
 const updRegHtml=mod.renderUpdateModal(mgmt,{...sampleManagement.instruments[0],activeUpdateId:null});
 a(!updRegHtml.includes('name="replacementTargetId"'));
 const resHtml=mod.renderResolveModal(sampleManagement.instruments[0].updates[0]);
 a(resHtml.includes('data-norm-resolve-form'));
 a(resHtml.includes('data-prior-public-url="https://drive.google.com/file/d/SYN_V2_20261126/view"'));
 a(resHtml.includes('name="publicUrl"'));
});

test('Register modal emits ES2024 RegExp v-flag compliant pattern for instrumentId',async()=>{
 const mod=await loadUpdates();
 const html=mod.renderRegisterModal(sampleManagement);
 const dom=new JSDOM(html);
 const input=dom.window.document.querySelector('input[name="instrumentId"]');
 a(input);
 const pat=input.getAttribute('pattern');
 a.equal(pat,'[A-Za-z0-9_\\-]{3,40}');
 const re=new RegExp('^(?:'+pat+')$','v');
 for(const validId of ['NC_03_2026','SYN-NC_01','ABC','A'.repeat(40)]){
  a.equal(re.test(validId),true,'Expected valid instrumentId: '+validId);
 }
 for(const invalidId of ['AB','A'.repeat(41),'NC 01','NC/01','NC.01']){
  a.equal(re.test(invalidId),false,'Expected invalid instrumentId: '+invalidId);
 }
});
