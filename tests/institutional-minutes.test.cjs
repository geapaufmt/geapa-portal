const {test}=require('node:test'),a=require('node:assert/strict'),{pathToFileURL}=require('node:url'),p=require('node:path'),fs=require('node:fs');
const load=()=>import(pathToFileURL(p.resolve(__dirname,'../dist/dev/assets/act-ui/institutional-minutes.mjs')));
const record={id:'GOV_test',revision:2,title:'Ata <script> sintética',meetingDate:'2026-11-04',body:'Discussão',references:[],actions:['SUBMIT'],pending:['Pessoa sintética'],versions:[],minutes:{number:'DEV-1',meetingType:'Ordinária',boardId:'B1',startTime:'19:00',endTime:'20:00',location:'Sala',modality:'REMOTE',agenda:'Pauta',decisions:'Documental',outcomes:'Sem execução',access:'BOARD',state:'DRAFT',contentRevision:1,writerPersonId:'P1',composition:{boardId:'B1',boardName:'Gestão sintética',people:[{personId:'P1',name:'Pessoa sintética',functions:[{roleKey:'DIRETOR_ADMINISTRATIVO'}]}]},attendance:[{personId:'P1',presence:'PRESENT'}],manifestations:[],archive:null}};
test('minute cards use canonical state/actions and leave historical drafts distinct',async()=>{const m=await load(),v={revision:1,records:[record,{id:'historical'}],history:[],canCreateMinute:false};a.equal(m.minuteRecords(v).length,1);let s=m.minutesCards(v);a(!s.includes('data-minute-new'));a(!s.includes('<script>'));a(s.includes('Em redação'));a(!s.includes('Pessoa sintética'));a(s.includes('Aguardando encaminhamento para conferência'));const inReview={...record,minutes:{...record.minutes,state:'IN_REVIEW'}};const s2=m.minutesCards({...v,records:[inReview]});a(s2.includes('Pessoa sintética'));a(!m.minutesCards(v,'','ARCHIVED').includes('data-minute-card'));a(m.minutesCards({...v,canCreateMinute:true}).includes('data-minute-new'));});
test('document uses Brazilian date, separates signatures/awareness, and consolidates Anexos',async()=>{
 const m=await load(),s=m.minuteDocument(record);
 for(const x of ['Assinaturas dos presentes','Ciências dos ausentes','Versão do texto','04/11/2026','Anexos','Vinculação de normas','não qualificada ICP-Brasil','Publicação pública fechada'])a(s.includes(x),x);
 a(!s.includes('<script>'));
 const f=m.minuteForm({boards:[{id:'B1',name:'Gestão'}]},record);
 for(const x of ['data-minute-composition','data-minute-roster','data-minute-open-drive-link','data-document-upload','data-norm-section','reason','startTime','outcomes'])a(f.includes(x),x);
 a(f.includes('<h3>Anexos</h3>'));
 a(f.includes('Vinculação de normas (opcional)'));
 a(!f.includes('Arquivos e vinculação normativa'));
 a(!f.includes('Votação eletrônica não implementada'));
});
test('UI sends existing canonical flow, never mutates through browser storage or parallel endpoint',()=>{const s=fs.readFileSync(p.resolve(__dirname,'../src/components/institutional-minutes.mts'),'utf8');a(s.includes('/admin/gestao-institucional/governanca/editar'));a(s.includes('selected?.actions.includes(a)'));a(s.includes("perform('status',{})"));a(s.includes('expectedRecordRevision'));a(!/localStorage|sessionStorage|fetch\(/.test(s));a(!s.includes('window.print()'));a(s.includes("call('document'"));a(s.includes("crypto.subtle.digest('SHA-256',bytes)"));});
test('narrative suggestion uses only entered facts and does not assert approval or votes',async()=>{const m=await load(),s=m.suggestMinuteNarrative({date:'2026-11-04',start:'19:00',end:'20:00',location:'Sala sintética',agenda:'Pauta sintética',body:'Não houve deliberação.',decisions:'Sem decisões.',outcomes:'Sem encaminhamentos.',present:['Pessoa teste'],absent:[]});a(s.includes('04/11/2026'));a(s.includes('Pessoa teste'));a(!/aprovad|arquivad|quórum|unânime|ausências/.test(s));});
test('both Hosting variants preserve the authenticated document read phase',()=>{for(const env of ['dev','prod']){const s=fs.readFileSync(p.resolve(__dirname,'../dist/'+env+'/assets/act-command/act-browser-client.mjs'),'utf8');a(s.includes("['preview','execute','status','document','attachment'].includes(q.phase)"),env);}});
test('minute document view renders Drive folder references without SHA-256 and with safe external link',async()=>{
 const m=await load();
 const folderUrl='https://drive.google.com/drive/folders/SYN_FOLDER_01';
 const withFolder={...record,references:[{label:'Pasta de apoio',url:folderUrl,sha256:'',targetId:null,evidence:'Evidência sintética da pasta'}]};
 const doc=m.minuteDocument(withFolder);
 a(doc.includes('Pasta do Google Drive'));
 a(doc.includes('Link externo'));
 a(doc.includes(`href="${folderUrl}"`));
 a(doc.includes('rel="noopener noreferrer"'));
 a(!doc.includes('Código de integridade (SHA-256)'));
});
test('Drive composer controls stay disabled while hidden and edit preserves targetId for file references',()=>{
 const s=fs.readFileSync(p.resolve(__dirname,'../src/components/institutional-minutes.mts'),'utf8');
 a(s.includes('data-drive-link-url disabled'));
 a(s.includes('disabled data-drive-link-hash maxlength="64"'));
 a(s.includes('setComposerEnabled(comp,false)'));
 a(s.includes('normalizeDriveFileUrl(previous.url)===fileUrl?previous.targetId:null'));
 a(s.includes('editingRefId'));
 a(s.includes('composerHashToken'));
 a(s.includes('composerCanonicalFileUrl'));
 a(s.includes('composerHasPendingChanges'));
 a(!s.includes('getPresentParticipants'));
});
test('editing a saved minute strips server-only reference fields (association, targetHash) before submit',async()=>{
 const {JSDOM}=require('jsdom');
 const dom=new JSDOM('<main id="host"></main>',{url:'http://localhost',runScripts:'outside-only'}),w=dom.window,d=w.document;
 w.HTMLElement.prototype.getClientRects=()=>[{}];
 w.eval(fs.readFileSync(p.resolve(__dirname,'../dist/dev/assets/act-ui/design-system.mjs'),'utf8').replace(/^export /gm,''));
 Object.assign(w,w.PortalDesign,{
  esc:v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),
  MAX_DOCUMENT_FILES:6,formatFileSize:b=>Math.ceil((b||0)/1024)+' KiB',
  computeFileSha256:async()=>'a'.repeat(64),
  normalizeDriveFileUrl:u=>/^https:\/\/drive\.google\.com\/file\/d\/[A-Za-z0-9_-]+(?:\/view)?$/.test(u)?u.replace(/(\/view)?$/,'/view'):null,
  normalizeDriveFolderUrl:u=>/^https:\/\/drive\.google\.com\/drive\/folders\/[A-Za-z0-9_-]+$/.test(u)?u:null,
  isDriveFolderUrl:u=>u.includes('/drive/folders/'),
  fileFields:()=>'',documentaryFields:()=>'',documentaryInput:()=>null,filesDetail:()=>'',documentaryDetails:()=>'',
  mountDocumentaryFields:()=>({syncAttachedFiles(){},snapshot:()=>null,restore(){},dispose(){}}),
  shouldOmitDocumentaryEvidence:()=>false,
  mountFileFields:()=>({input:()=>[],snapshot:()=>[],getRows:()=>[],getPendingBytes:()=>0,setEnabled(){},dispose(){},restore(){}}),
  mountFileDownloads:()=>()=>{},minuteDrafts:{get(){},set(){},remove(){}},draftScope:()=>'synthetic'
 });
 const captured=[];
 w.PortalGeapaApi={apiPost:async(_route,args)=>{
  const q=JSON.parse(args.payload);
  if(q.payload?.action==='COMPOSITION')return {ok:true,data:{preview:{composition:{people:[{personId:'P1',name:'Pessoa sintética'}]}}}};
  if(q.phase==='preview'){captured.push(q.payload);return {ok:true,data:{request:{input:q.payload},preview:{value:'Prévia'}}};}
  return {ok:true,data:{state:'COMPLETED',operationId:'OP_SYN'}};
 }};
 w.eval(fs.readFileSync(p.resolve(__dirname,'../dist/dev/assets/act-ui/institutional-minutes.mjs'),'utf8').replace(/^import .*;$/gm,'').replace(/^export /gm,''));
 const savedRef={label:'Pasta do Drive',url:'https://drive.google.com/drive/folders/SYN_01',sha256:'',targetId:null,evidence:'Evidência da pasta salva pelo servidor.',association:'DOCUMENT_REFERENCE',targetHash:null};
 const fileRef={label:'Arquivo do Drive',url:'https://drive.google.com/file/d/SYN_02/view',sha256:'b'.repeat(64),targetId:'NORM_1',evidence:'Evidência do arquivo salvo pelo servidor.',association:'PENDING_VERIFICATION',targetHash:'c'.repeat(64)};
 const rWithServerRefs={...record,actions:['EDIT'],documentaryState:'DRAFT',references:[savedRef,fileRef],minutes:{...record.minutes,rectifiesId:null,fullText:'Texto integral sintético com mais de trinta caracteres.'}};
 const dispose=w.mountMinutes(d.querySelector('#host'),{routineDraftSaveEnabled:true,revision:1,canEdit:true,canCreateMinute:true,boards:[{id:'B1',name:'Gestão sintética'}],records:[rWithServerRefs],history:[]},async()=>true);
 d.querySelector('[data-minute-detail]').click();
 d.querySelector('[data-minute-action="EDIT"]').click();
 const f=d.querySelector('[data-minute-form]');
 d.querySelector('[data-minute-composition]').click();
 await new Promise(r=>setImmediate(r));
 d.querySelector('[data-minute-person]').value='PRESENT';
 f.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
 await new Promise(r=>setImmediate(r));
 a.equal(captured.length,1);
 a.deepEqual(Object.keys(captured[0].references[0]).sort(),['evidence','label','sha256','targetId','url']);
 a.deepEqual(Object.keys(captured[0].references[1]).sort(),['evidence','label','sha256','targetId','url']);
 a.equal(captured[0].references[1].targetId,'NORM_1');
 a.equal(captured[0].references[1].sha256,'b'.repeat(64));
 dispose();
 w.close();
});

test('1-step confirmation dialogs, myStatus/authUnavailable, deadline badges, manifestation board, and live detail renewal',async()=>{
 const m=await load();
 const now=Date.now();
 const rInReview={
  ...record,
  actions:['APPROVE_SIGN','ACKNOWLEDGE','ARCHIVE','OBSERVE','REQUEST_CORRECTION'],
  myStatus:{presence:'ABSENT',requiredAction:'ACKNOWLEDGE',state:'ACK_PENDING',needsMyAction:true,authUnavailable:true},
  summary:{presentTotal:1,presentSigned:1,absentTotal:1,absentAcked:0,mandatoryTotal:2,mandatoryDone:1,pendingCount:1,deadlineState:'RUNNING',ackDeadline:{parameterRevision:1,hours:72,startedAt:now-3600000,dueAt:now+71*3600000,contentRevision:1}},
  manifestationBoard:[
   {personId:'P1',name:'Pessoa A',functions:[{roleKey:'PRESIDENTE'}],presence:'PRESENT',requiredAction:'APPROVE_SIGN',status:'COMPLETED',at:now-3600000,contentRevision:1},
   {personId:'P2',name:'Pessoa B',functions:[{roleKey:'DIRETOR_EXTENSAO'}],presence:'ABSENT',requiredAction:'ACKNOWLEDGE',status:'PENDING',at:null,contentRevision:1}
  ],
  minutes:{
   ...record.minutes,
   state:'IN_REVIEW',
   attendance:[{personId:'P1',presence:'PRESENT'},{personId:'P2',presence:'ABSENT'}],
   manifestations:[{action:'APPROVE_SIGN',personId:'P1',at:now-3600000,contentRevision:1,reason:'',excerpt:''}]
  }
 };
 const sIn=m.minutesCards({revision:1,records:[rInReview],history:[],canCreateMinute:false});
 a(sIn.includes('Assinaturas dos presentes: <strong>1/1</strong>'));
 a(sIn.includes('Ciências dos ausentes: <strong>0/1</strong>'));
 a(sIn.includes('Prazo de ciência em andamento'));
 a(sIn.includes('permissão de manifestação está indisponível ou expirada'));
 a(!sIn.includes('não equivale a voto nas deliberações'));
 // Must NOT display "Prazo de ciência em andamento" while present signatures are incomplete
 const rIncompletePresent={...rInReview,summary:{...rInReview.summary,presentTotal:2,presentSigned:1}};
 a(!m.minutesCards({revision:1,records:[rIncompletePresent],history:[]}).includes('Prazo de ciência em andamento'));
 // Expired absent during IN_REVIEW shows waiting-for-archive copy
 const rExpInReview={...rInReview,myStatus:{...rInReview.myStatus,state:'NOT_REGISTERED_IN_TIME',needsMyAction:false,authUnavailable:false}};
 a(m.minutesCards({revision:1,records:[rExpInReview],history:[]}).includes('Prazo de ciência encerrado — aguardando arquivamento'));
 const docHtml=m.minuteDocument(rInReview);
 a(docHtml.includes('Quadro consolidado de manifestações'));
 a(docHtml.includes('Pessoa A'));
 a(docHtml.includes('Pessoa B'));
 a(docHtml.includes('Concluída'));
 a(docHtml.includes('Pendente'));
 // Consolidated board eliminates duplicated separate signature/ack lists
 a(!docHtml.includes('<h3>Assinaturas dos presentes</h3>'));
 a(!docHtml.includes('<h3>Ciências dos ausentes</h3>'));

 // Check deadline badges across all states
 for(const [st,expected] of [['EXPIRED','Prazo encerrado'],['COMPLETED_EARLY','Ciências concluídas antes do prazo'],['SUSPENDED','Prazo suspenso por correção'],['NOT_STARTED','Prazo de ciência ainda não iniciado']]){
  const rr={...rInReview,summary:{...rInReview.summary,deadlineState:st}};
  a(m.minutesCards({revision:1,records:[rr],history:[]}).includes(expected),st);
 }
 const rAuto={...rInReview,minutes:{...rInReview.minutes,state:'ARCHIVED',archive:{at:now,contentHash:'x',origin:'AUTOMATIC_DEADLINE_EXPIRED',unacknowledgedAbsent:[{personId:'P2',name:'Pessoa B',functions:[{roleKey:'DIRETOR_EXTENSAO'}]}]}}};
 a(m.minutesCards({revision:1,records:[rAuto],history:[]}).includes('Arquivamento automático'));
 a(m.minuteDocument(rAuto).includes('Ciências não registradas no prazo'));
 const rManual={...rInReview,minutes:{...rInReview.minutes,state:'ARCHIVED',archive:{at:now,contentHash:'x',origin:'MANUAL'}}};
 a(m.minutesCards({revision:1,records:[rManual],history:[]}).includes('Arquivamento manual'));

 // Verify 1-step modals, submitAfterSave, NO_EFFECTIVE_CHANGE, live detail renewal, and receipt correlation via JSDOM
 const {JSDOM}=require('jsdom');
 const dom=new JSDOM('<main id="host"></main>',{url:'http://localhost',runScripts:'outside-only'}),w=dom.window,d=w.document;
 w.HTMLElement.prototype.getClientRects=()=>[{}];
 w.eval(fs.readFileSync(p.resolve(__dirname,'../dist/dev/assets/act-ui/design-system.mjs'),'utf8').replace(/^export /gm,''));
 Object.assign(w,w.PortalDesign,{
  esc:v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),
  MAX_DOCUMENT_FILES:6,formatFileSize:b=>Math.ceil((b||0)/1024)+' KiB',
  computeFileSha256:async()=>'a'.repeat(64),
  normalizeDriveFileUrl:u=>u,normalizeDriveFolderUrl:()=>null,isDriveFolderUrl:()=>false,
  fileFields:()=>'',documentaryFields:()=>'',documentaryInput:()=>null,filesDetail:()=>'',documentaryDetails:()=>'',
  mountDocumentaryFields:()=>({syncAttachedFiles(){},snapshot:()=>null,restore(){},dispose(){}}),
  shouldOmitDocumentaryEvidence:()=>true,
  mountFileFields:()=>({input:()=>[],snapshot:()=>[],getRows:()=>[],getPendingBytes:()=>0,setEnabled(){},dispose(){},restore(){}}),
  mountFileDownloads:()=>()=>{},minuteDrafts:{get(){},set(){},remove(){}},draftScope:()=>'synthetic'
 });
 let statusReply={state:'COMPLETED',operationId:'OP_OTHER',recordId:'GOV_other',action:'ARCHIVE'};
 let executeCalls=[];
 w.PortalGeapaApi={apiPost:async(_route,args)=>{
  const q=JSON.parse(args.payload);
  if(q.phase==='status')return {ok:true,data:statusReply};
  if(q.phase==='preview')return {ok:true,data:{request:{input:q.payload},preview:{value:'Prévia'}}};
  executeCalls.push(q.payload);
  return {ok:true,data:{state:'COMPLETED',operationId:'OP_SIGN',recordId:'GOV_test',action:q.payload.input?.action||'APPROVE_SIGN',contentRevision:1,at:now}};
 }};
 w.eval(fs.readFileSync(p.resolve(__dirname,'../dist/dev/assets/act-ui/institutional-minutes.mjs'),'utf8').replace(/^import .*;$/gm,'').replace(/^export /gm,''));
 let reloadOk=true;
 const dispose=w.mountMinutes(d.querySelector('#host'),{routineDraftSaveEnabled:true,revision:1,canEdit:true,canCreateMinute:true,boards:[{id:'B1',name:'Gestão'}],records:[rInReview],history:[]},async()=>reloadOk);
 d.querySelector('[data-minute-detail]').click();
 a(d.querySelector('.minute-inline-error').textContent.includes('expirada'));

 // Unrelated receipt must NOT claim current minute was confirmed
 d.querySelector('[data-minute-recover]').click();
 await new Promise(r=>setImmediate(r));
 const receiptText=d.querySelector('[data-minute-result]').textContent;
 a(receiptText.includes('pertence a outro registro'));

 // APPROVE_SIGN opens 1-step confirmation without mandatory reason or "Revisar operação"
 d.querySelector('[data-minute-action="APPROVE_SIGN"]').click();
 const signForm=d.querySelector('[data-minute-action-form][data-action="APPROVE_SIGN"]');
 a(signForm);
 a(d.body.textContent.includes('não equivale a voto favorável'));
 a(!d.body.textContent.includes('Revisar operação'));
 a.equal(signForm.querySelector('textarea'),null);
 reloadOk=false;
 signForm.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
 await new Promise(r=>setImmediate(r));
 a.equal(executeCalls.length,1);
 a(d.querySelector('[role="status"]').textContent.includes('Assinatura registrada com sucesso'));
 a(d.querySelector('[role="status"]').textContent.includes('não foi possível atualizar a listagem'));

 // ACKNOWLEDGE opens 1-step confirmation without presence/vote
 d.querySelector('[data-minute-detail]').click();
 d.querySelector('[data-minute-action="ACKNOWLEDGE"]').click();
 const ackForm=d.querySelector('[data-minute-action-form][data-action="ACKNOWLEDGE"]');
 a(ackForm);
 a(d.body.textContent.includes('não altera sua ausência'));
 a.equal(ackForm.querySelector('textarea'),null);

 // ARCHIVE opens 1-step confirmation without mandatory reason
 d.querySelector('[data-minute-detail]').click();
 d.querySelector('[data-minute-action="ARCHIVE"]').click();
 const archForm=d.querySelector('[data-minute-action-form][data-action="ARCHIVE"]');
 a(archForm);
 a(d.body.textContent.includes('1 ausência(s) sem ciência'));
 a.equal(archForm.querySelector('textarea'),null);

 // OBSERVE and REQUEST_CORRECTION require text
 d.querySelector('[data-minute-detail]').click();
 d.querySelector('[data-minute-action="OBSERVE"]').click();
 a(d.querySelector('[data-minute-action-form][data-action="OBSERVE"] textarea[name="reason"][required]'));
 d.querySelector('[data-minute-detail]').click();
 d.querySelector('[data-minute-action="REQUEST_CORRECTION"]').click();
 a(d.querySelector('[data-minute-action-form][data-action="REQUEST_CORRECTION"] textarea[name="excerpt"][required]'));
 a(d.querySelector('[data-minute-action-form][data-action="REQUEST_CORRECTION"] textarea[name="reason"][required]'));

 // Live consultation modal renewal updates open detail without closing
 d.querySelector('[data-minute-detail]').click();
 const updated={...rInReview,revision:3,summary:{...rInReview.summary,presentSigned:1,absentAcked:1,deadlineState:'COMPLETED_EARLY'},myStatus:{presence:'ABSENT',requiredAction:'ACKNOWLEDGE',state:'ACKNOWLEDGED',needsMyAction:false,authUnavailable:false}};
 d.dispatchEvent(new w.CustomEvent('portal:institutional-view-renewed',{detail:{governance:{revision:2,records:[updated],history:[]}}}));
 a(d.querySelector('[data-minutes-dialog]'));
 a(d.querySelector('[data-minutes-dialog]').textContent.includes('Você já registrou ciência'));
 a(d.querySelector('[data-minutes-dialog]').textContent.includes('Ciências concluídas antes do prazo'));

 dispose();
 w.close();
});

test('stale auto-composition response is discarded when board or date changes in flight',async()=>{
 const {JSDOM}=require('jsdom');
 const dom=new JSDOM('<main id="host"></main>',{url:'http://localhost',runScripts:'outside-only'}),w=dom.window,d=w.document;
 w.HTMLElement.prototype.getClientRects=()=>[{}];
 w.eval(fs.readFileSync(p.resolve(__dirname,'../dist/dev/assets/act-ui/design-system.mjs'),'utf8').replace(/^export /gm,''));
 Object.assign(w,w.PortalDesign,{
  esc:v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),
  MAX_DOCUMENT_FILES:6,formatFileSize:b=>Math.ceil((b||0)/1024)+' KiB',
  computeFileSha256:async()=>'a'.repeat(64),
  normalizeDriveFileUrl:u=>u,normalizeDriveFolderUrl:()=>null,isDriveFolderUrl:()=>false,
  fileFields:()=>'',documentaryFields:()=>'',documentaryInput:()=>null,filesDetail:()=>'',documentaryDetails:()=>'',
  mountDocumentaryFields:()=>({syncAttachedFiles(){},snapshot:()=>null,restore(){},dispose(){}}),
  shouldOmitDocumentaryEvidence:()=>true,
  mountFileFields:()=>({input:()=>[],snapshot:()=>[],getRows:()=>[],getPendingBytes:()=>0,setEnabled(){},dispose(){},restore(){}}),
  mountFileDownloads:()=>()=>{},minuteDrafts:{get(){},set(){},remove(){}},draftScope:()=>'synthetic'
 });
 let resolveA,resolveB;
 w.PortalGeapaApi={apiPost:async(_route,args)=>{
  const q=JSON.parse(args.payload);
  if(q.payload?.boardId==='B1')return new Promise(r=>{resolveA=()=>r({ok:true,data:{preview:{composition:{people:[{personId:'OLD',name:'Diretor Antigo'}]}}}});});
  return new Promise(r=>{resolveB=()=>r({ok:true,data:{preview:{composition:{people:[{personId:'NEW',name:'Diretor Novo'}]}}}});});
 }};
 w.eval(fs.readFileSync(p.resolve(__dirname,'../dist/dev/assets/act-ui/institutional-minutes.mjs'),'utf8').replace(/^import .*;$/gm,'').replace(/^export /gm,''));
 const dispose=w.mountMinutes(d.querySelector('#host'),{routineDraftSaveEnabled:true,revision:1,canEdit:true,canCreateMinute:true,boards:[{id:'B1',name:'Gestão A'},{id:'B2',name:'Gestão B'}],records:[],history:[]},async()=>true);
 d.querySelector('[data-minute-new]').click();
 const f=d.querySelector('[data-minute-form]');
 f.elements.boardId.value='B1';f.elements.meetingDate.value='2026-11-04';
 d.querySelector('[data-minute-composition]').click();
 // Change selection BEFORE slow B1 returns
 f.elements.boardId.value='B2';
 f.elements.boardId.dispatchEvent(new w.Event('change',{bubbles:true}));
 d.querySelector('[data-minute-composition]').click();
 // Resolve B2 first, then stale B1 arrives late!
 resolveB();await new Promise(r=>setImmediate(r));
 resolveA();await new Promise(r=>setImmediate(r));
 const rosterHtml=d.querySelector('[data-minute-roster]').innerHTML;
 a(rosterHtml.includes('Diretor Novo'),'must render latest board roster');
 a(!rosterHtml.includes('Diretor Antigo'),'must discard stale board roster');
 dispose();w.close();
});

test('NO_EFFECTIVE_CHANGE and ACK_DEADLINE_EXPIRED show friendly copy without recover button when supplied via errorCode',async()=>{
 const {JSDOM}=require('jsdom');
 for(const [code,expected] of [
  ['NO_EFFECTIVE_CHANGE','Nenhuma alteração efetiva'],
  ['ACK_DEADLINE_EXPIRED','prazo operacional para registrar ciência']
 ]){
  const dom=new JSDOM('<main id="host"></main>',{url:'http://localhost',runScripts:'outside-only'}),w=dom.window,d=w.document;
  w.HTMLElement.prototype.getClientRects=()=>[{}];
  w.eval(fs.readFileSync(p.resolve(__dirname,'../dist/dev/assets/act-ui/design-system.mjs'),'utf8').replace(/^export /gm,''));
  Object.assign(w,w.PortalDesign,{
   esc:v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),
   MAX_DOCUMENT_FILES:6,formatFileSize:b=>Math.ceil((b||0)/1024)+' KiB',
   computeFileSha256:async()=>'a'.repeat(64),
   normalizeDriveFileUrl:u=>u,normalizeDriveFolderUrl:()=>null,isDriveFolderUrl:()=>false,
   fileFields:()=>'',documentaryFields:()=>'',documentaryInput:()=>null,filesDetail:()=>'',documentaryDetails:()=>'',
   mountDocumentaryFields:()=>({syncAttachedFiles(){},snapshot:()=>null,restore(){},dispose(){}}),
   shouldOmitDocumentaryEvidence:()=>true,
   mountFileFields:()=>({input:()=>[],snapshot:()=>[],getRows:()=>[],getPendingBytes:()=>0,setEnabled(){},dispose(){},restore(){}}),
   mountFileDownloads:()=>()=>{},minuteDrafts:{get(){},set(){},remove(){}},draftScope:()=>'synthetic'
  });
  const rec={id:'GOV_'+'a'.repeat(32),revision:2,title:'Ata Teste',meetingDate:'2026-12-01',body:'Corpo teste',sourceRecordId:null,references:[],actions:['ACKNOWLEDGE'],pending:['Diretor'],myStatus:{presence:'ABSENT',requiredAction:'ACKNOWLEDGE',state:'ACK_PENDING',needsMyAction:true},versions:[],minutes:{number:'ATA-T1',meetingType:'Ordinária',boardId:'B1',startTime:'19:00',endTime:'20:00',location:'Sala',modality:'REMOTE',agenda:'Pauta',decisions:'Decisão',outcomes:'Encaminhamento',access:'BOARD',rectifiesId:null,state:'IN_REVIEW',contentRevision:1,writerPersonId:'PES-1',composition:{boardId:'B1',boardName:'B',people:[{personId:'PES-1',name:'Admin',functions:[{id:'F1',roleKey:'DIRETOR_ADMINISTRATIVO',scopeKey:'ADMINISTRACAO',revision:1}]}]},attendance:[{personId:'PES-1',presence:'ABSENT'}],manifestations:[],archive:null}};
  w.PortalGeapaApi={
   apiPost:async()=>({ok:false,errorCode:code,message:'Mensagem genérica da API.'})
  };
  w.eval(fs.readFileSync(p.resolve(__dirname,'../dist/dev/assets/act-ui/institutional-minutes.mjs'),'utf8').replace(/^import .*;$/gm,'').replace(/^export /gm,''));
  const dispose=w.mountMinutes(d.querySelector('#host'),{revision:1,canCreateMinute:false,boards:[{id:'B1',name:'B'}],records:[rec],history:[]},async()=>true,'',d.querySelector('#host'),rec.id);
  d.querySelector('[data-minute-action="ACKNOWLEDGE"]').click();
  d.querySelector('[data-minute-action-form] button[type="submit"]').click();
  await new Promise(r=>setTimeout(r,20));
  const fb=d.querySelector('[data-minute-feedback]');
  a(fb.textContent.includes(expected),`expected "${expected}" for ${code}, got "${fb.textContent}"`);
  a(!fb.querySelector('[data-minute-recover]'),`must not render recover button inside feedback for ${code}`);
  dispose();w.close();
 }
});

test('COMPOSITION_CHANGED and MANIFESTATIONS_PENDING show specific archive guidance without recover button, while ambiguous errors keep recovery',async()=>{
 const {JSDOM}=require('jsdom');
 const cases=[
  ['COMPOSITION_CHANGED','composição histórica da Diretoria',false],
  ['MANIFESTATIONS_PENDING','manifestações obrigatórias pendentes',false],
  ['COMMAND_RECONCILIATION_REQUIRED','Não foi possível confirmar',true]
 ];
 for(const [code,expected,shouldOfferRecover] of cases){
  const dom=new JSDOM('<main id="host"></main>',{url:'http://localhost',runScripts:'outside-only'}),w=dom.window,d=w.document;
  w.HTMLElement.prototype.getClientRects=()=>[{}];
  w.eval(fs.readFileSync(p.resolve(__dirname,'../dist/dev/assets/act-ui/design-system.mjs'),'utf8').replace(/^export /gm,''));
  Object.assign(w,w.PortalDesign,{
   esc:v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),
   MAX_DOCUMENT_FILES:6,formatFileSize:b=>Math.ceil((b||0)/1024)+' KiB',
   computeFileSha256:async()=>'a'.repeat(64),
   normalizeDriveFileUrl:u=>u,normalizeDriveFolderUrl:()=>null,isDriveFolderUrl:()=>false,
   fileFields:()=>'',documentaryFields:()=>'',documentaryInput:()=>null,filesDetail:()=>'',documentaryDetails:()=>'',
   mountDocumentaryFields:()=>({syncAttachedFiles(){},snapshot:()=>null,restore(){},dispose(){}}),
   shouldOmitDocumentaryEvidence:()=>true,
   mountFileFields:()=>({input:()=>[],snapshot:()=>[],getRows:()=>[],getPendingBytes:()=>0,setEnabled(){},dispose(){},restore(){}}),
   mountFileDownloads:()=>()=>{},minuteDrafts:{get(){},set(){},remove(){}},draftScope:()=>'synthetic'
  });
  const rec={id:'GOV_'+'a'.repeat(32),revision:2,title:'Ata Arquivo',meetingDate:'2026-11-12',body:'Corpo teste',sourceRecordId:null,references:[],actions:['ARCHIVE'],pending:[],myStatus:{presence:'PRESENT',requiredAction:'APPROVE_SIGN',state:'SIGNED',needsMyAction:false},versions:[],minutes:{number:'ATA-005',meetingType:'Ordinária',boardId:'B1',startTime:'19:00',endTime:'20:00',location:'Sala',modality:'REMOTE',agenda:'Pauta',decisions:'Decisão',outcomes:'Encaminhamento',access:'BOARD',rectifiesId:null,state:'IN_REVIEW',contentRevision:2,writerPersonId:'PES-1',composition:{boardId:'B1',boardName:'B',people:[{personId:'PES-1',name:'Admin',functions:[{id:'F1',roleKey:'DIRETOR_ADMINISTRATIVO',scopeKey:'ADMINISTRACAO',revision:1}]}]},attendance:[{personId:'PES-1',presence:'PRESENT'}],manifestations:[],archive:null}};
  w.PortalGeapaApi={
   apiPost:async()=>({ok:false,errorCode:code,message:shouldOfferRecover?'Não foi possível confirmar a resposta.':'Mensagem genérica da API.'})
  };
  w.eval(fs.readFileSync(p.resolve(__dirname,'../dist/dev/assets/act-ui/institutional-minutes.mjs'),'utf8').replace(/^import .*;$/gm,'').replace(/^export /gm,''));
  const dispose=w.mountMinutes(d.querySelector('#host'),{revision:1,canCreateMinute:false,boards:[{id:'B1',name:'B'}],records:[rec],history:[]},async()=>true,'',d.querySelector('#host'),rec.id);
  d.querySelector('[data-minute-action="ARCHIVE"]').click();
  d.querySelector('[data-minute-action-form] button[type="submit"]').click();
  await new Promise(r=>setTimeout(r,20));
  const fb=d.querySelector('[data-minute-feedback]');
  a(fb.textContent.includes(expected),`expected "${expected}" for ${code}, got "${fb.textContent}"`);
  a.equal(Boolean(fb.querySelector('[data-minute-recover]')),shouldOfferRecover,`recover button mismatch for ${code}`);
  a.equal(fb.textContent.includes('consulte o último envio'),shouldOfferRecover,`recover text mismatch for ${code}`);
  dispose();w.close();
 }
});

test('archived minute PDF download renders inside dedicated container without overlapping details or duplicating on repeated clicks',async()=>{
 const {JSDOM}=require('jsdom');
 const dom=new JSDOM('<main id="host"></main>',{url:'http://localhost',runScripts:'outside-only'}),w=dom.window,d=w.document;
 w.HTMLElement.prototype.getClientRects=()=>[{}];
 Object.defineProperty(w,'crypto',{value:require('node:crypto').webcrypto,configurable:true});
 w.URL.createObjectURL=()=>'blob:mock-pdf';
 w.URL.revokeObjectURL=()=>{};
 w.eval(fs.readFileSync(p.resolve(__dirname,'../dist/dev/assets/act-ui/design-system.mjs'),'utf8').replace(/^export /gm,''));
 Object.assign(w,w.PortalDesign,{
  esc:v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),
  MAX_DOCUMENT_FILES:6,formatFileSize:b=>Math.ceil((b||0)/1024)+' KiB',
  computeFileSha256:async()=>'a'.repeat(64),
  normalizeDriveFileUrl:u=>u,normalizeDriveFolderUrl:()=>null,isDriveFolderUrl:()=>false,
  fileFields:()=>'',documentaryFields:()=>'',documentaryInput:()=>null,filesDetail:()=>'',documentaryDetails:()=>'',
  mountDocumentaryFields:()=>({syncAttachedFiles(){},snapshot:()=>null,restore(){},dispose(){}}),
  shouldOmitDocumentaryEvidence:()=>true,
  mountFileFields:()=>({input:()=>[],snapshot:()=>[],getRows:()=>[],getPendingBytes:()=>0,setEnabled(){},dispose(){},restore(){}}),
  mountFileDownloads:()=>()=>{},minuteDrafts:{get(){},set(){},remove(){}},draftScope:()=>'synthetic'
 });
 const pdfBytes=Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n','utf8');
 const pdfHash=require('node:crypto').createHash('sha256').update(pdfBytes).digest('hex');
 const rec={id:'GOV_'+'b'.repeat(32),revision:3,title:'Ata Arquivada',meetingDate:'2026-12-01',body:'Corpo',sourceRecordId:null,references:[],actions:[],pending:[],versions:[],minutes:{number:'ATA-PDF',meetingType:'Ordinária',boardId:'B1',startTime:'19:00',endTime:'20:00',location:'Sala',modality:'REMOTE',agenda:'Pauta',decisions:'Decisão',outcomes:'Encaminhamento',access:'BOARD',rectifiesId:null,state:'ARCHIVED',contentRevision:1,writerPersonId:'PES-1',composition:{boardId:'B1',boardName:'B',people:[{personId:'PES-1',name:'Admin',functions:[{id:'F1',roleKey:'DIRETOR_ADMINISTRATIVO',scopeKey:'ADMINISTRACAO',revision:1}]}]},attendance:[{personId:'PES-1',presence:'PRESENT'}],manifestations:[],archive:{at:Date.now(),contentHash:'c'.repeat(64),origin:'MANUAL'}}};
 w.PortalGeapaApi={apiPost:async()=>({ok:true,data:{name:'ata.pdf',mime:'application/pdf',size:pdfBytes.length,sha256:pdfHash,contentBase64:pdfBytes.toString('base64'),legacy:false}})};
 w.eval(fs.readFileSync(p.resolve(__dirname,'../dist/dev/assets/act-ui/institutional-minutes.mjs'),'utf8').replace(/^import .*;$/gm,'').replace(/^export /gm,''));
 const dispose=w.mountMinutes(d.querySelector('#host'),{revision:1,canCreateMinute:false,boards:[{id:'B1',name:'B'}],records:[rec],history:[]},async()=>true,'',d.querySelector('#host'),rec.id);
 d.querySelector('[data-minute-print]').click();
 await new Promise(r=>setTimeout(r,30));
 d.querySelector('[data-minute-print]').click();
 await new Promise(r=>setTimeout(r,30));
 const box=d.querySelector('[data-minute-pdf-result]');
 a(box&&!box.hidden,'dedicated PDF result box must become visible');
 a.equal(box.querySelectorAll('a.primary-button').length,1,'must not duplicate download link on repeated clicks');
 a.equal(d.querySelectorAll('[data-minutes-dialog] a.primary-button').length,1,'download link must live only in dedicated box');
 dispose();w.close();
});
