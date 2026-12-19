const {test}=require('node:test'),a=require('node:assert/strict'),{pathToFileURL}=require('node:url'),p=require('node:path'),fs=require('node:fs');
const load=()=>import(pathToFileURL(p.resolve(__dirname,'../dist/dev/assets/act-ui/institutional-minutes.mjs')));
const record={id:'GOV_test',revision:2,title:'Ata <script> sintética',meetingDate:'2026-11-04',body:'Discussão',references:[],actions:['SUBMIT'],pending:['Pessoa sintética'],versions:[],minutes:{number:'DEV-1',meetingType:'Ordinária',boardId:'B1',startTime:'19:00',endTime:'20:00',location:'Sala',modality:'REMOTE',agenda:'Pauta',decisions:'Documental',outcomes:'Sem execução',access:'BOARD',state:'DRAFT',contentRevision:1,writerPersonId:'P1',composition:{boardId:'B1',boardName:'Gestão sintética',people:[{personId:'P1',name:'Pessoa sintética',functions:[{roleKey:'DIRETOR_ADMINISTRATIVO'}]}]},attendance:[{personId:'P1',presence:'PRESENT'}],manifestations:[],archive:null}};
test('minute cards use canonical state/actions and leave historical drafts distinct',async()=>{const m=await load(),v={revision:1,records:[record,{id:'historical'}],history:[],canCreateMinute:false};a.equal(m.minuteRecords(v).length,1);let s=m.minutesCards(v);a(!s.includes('data-minute-new'));a(!s.includes('<script>'));a(s.includes('Em redação'));a(s.includes('Pessoa sintética'));a(!m.minutesCards(v,'','ARCHIVED').includes('data-minute-card'));a(m.minutesCards({...v,canCreateMinute:true}).includes('data-minute-new'));});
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
 a(s.includes('targetId:folderUrl?null:previousTargetId'));
});
