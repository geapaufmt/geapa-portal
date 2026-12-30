const {test}=require('node:test'),a=require('node:assert/strict'),{pathToFileURL}=require('node:url'),p=require('node:path');
const load=n=>import(pathToFileURL(p.resolve(__dirname,'../dist/dev/assets/act-ui/'+n+'.mjs')));
const record=()=>({kind:'BOARD_PROCEDURE',documentAvailable:true,id:'SYN_ONLY',revision:1,title:'<script>synthetic</script>',actions:[],procedure:{state:'APPROVED',type:'TEMPORARY_OFFICE',boardId:'SYN_BOARD',proposer:'SYN_PRES',contentVersion:1,contentHash:'a'.repeat(64),object:'Synthetic',basis:'Synthetic',reason:'Synthetic',openedAt:1794000000000,deadline:1794400000000,closedAt:1794400000000,target:{personId:'SYN_TARGET'},rule:'UNANIMITY',enactment:{state:'NOT_ENACTED',blocks:['ELECTRONIC_PROCEDURE_NORMATIVE_ENABLEMENT_REQUIRED']},electorate:{people:[{personId:'SYN_PRES',name:'Pessoa sintética',functions:[{roleKey:'PRESIDENTE',linkId:'VIN-SYN'}]}]},votes:[]}});

test('extraordinary proposal exposes individual grounds and preserves historical content',async()=>{const m=await load('board-procedures'),form=m.procedureFields('EXTRAORDINARY_EXTENSION',[]);a(form.includes('name="individualGrounds"'));a(form.includes('minlength="30"'));a(form.includes('não altera propostas já abertas'));a(!m.procedureFields('ORDINARY_EXTENSION',[]).includes('individualGrounds'));const r=record(),before=JSON.stringify(r);a(!m.procedureDetail(r).includes('Exceção individual'));a.equal(JSON.stringify(r),before);r.procedure.exception={individualGrounds:'Fundamento <script> sintético'};const html=m.procedureDetail(r);a(html.includes('Exceção individual'));a(html.includes('&lt;script&gt;'));a(!html.includes('data-procedure-action='));});
test('procedure UI distinguishes normative gate and absence, escapes content and does not infer actions',async()=>{const m=await load('board-procedures'),r=record(),html=m.procedureDetail(r);a(html.includes('Sem manifestação'));a(html.includes('fundamento institucional'));a(html.includes('VIN-SYN'));a(!html.includes('data-procedure-action='));a(html.includes('data-procedure-pdf'));r.documentAvailable=false;a(!m.procedureDetail(r).includes('data-procedure-pdf'));r.documentAvailable=true;const cards=m.procedureCards({revision:1,records:[r],boards:[]});a(!cards.includes('<script>'));a(cards.includes('&lt;script&gt;'));a(!cards.includes('data-procedure-new'));});
test('advisor end form only offers typed non-disciplinary reasons',async()=>{const m=await load('board-procedures'),html=m.procedureFields('ADVISOR_END',[]);a(html.includes('VOLUNTARY_REQUEST'));a(html.includes('ASSIGNMENT_COMPLETED'));a(!html.includes('name="reason" type="text"'));});
test('supporting documents preserve the authorized revision and hash without arbitrary references',async()=>{const m=await load('board-procedures'),file={fileId:'FILE_SYN',name:'<script>private.pdf</script>',sha256:'b'.repeat(64),mime:'application/pdf',size:100,caption:'Sintético',origin:'LOCAL_UPLOAD',documentVersion:2},source={id:'GOV_SOURCE',revision:3,title:'Fonte sintética',attachments:[file]},v={revision:7,records:[source],boards:[]};
 const html=m.procedureDocumentFields(v);a(html.includes('procedureDocument'));a(!html.includes('<script>'));a(html.includes('&lt;script&gt;'));
 const refs=m.procedureDocumentReferences(v,['0']);a.deepEqual(refs,[{recordId:'GOV_SOURCE',revision:3,sha256:file.sha256}]);for(const ids of [['1'],['0','0'],['-1'],['__proto__']])a.throws(()=>m.procedureDocumentReferences(v,ids));
 const r=record();r.procedure.documents=refs;a(m.procedureDetail(r,v).includes('data-document-download="FILE_SYN"'));source.revision=4;const stale=m.procedureDetail(r,v);a(stale.includes('Referência preservada'));a(!stale.includes('data-document-download'));a.deepEqual(r.procedure.documents,refs);
});
test('history preserves source role names, links, planned state and absent documents',async()=>{const m=await load('board-history'),b={id:'SYN_BOARD',name:'Diretoria sintética',status:'PLANNED',startDate:'2027-01-01',endDate:'2027-12-31',revision:1,slogan:null,presidents:[],directors:1,advisors:0,terms:[],documents:[],issues:['Sem documento vinculado'],functions:[{personId:'PES-SYN',name:'Pessoa sintética',functionId:'VIG-SYN',linkId:'VIN-SYN',roleId:'ROLE-SYN',roleName:'Diretor histórico registrado',group:'DIRETORIA',startDate:'2027-01-01',endDate:'2027-12-31',revision:1}]};const html=m.boardHistoryDetail(b);a(html.includes('Diretor histórico registrado'));a(!html.includes('VIN-SYN'));a(m.boardHistoryDetail(b,{showTechnicalAudit:true}).includes('VIN-SYN'));a(html.includes('Documentos ainda não vinculados')||html.includes('Não há documentos institucionais vinculados'));a(m.boardHistoryCards({records:[b],notice:'Somente fonte canônica'}).includes('Planejada'));a(!html.includes('data-command'));});
test('governance search retains combined filters and result states',async()=>{const m=await load('institutional-governance-search'),q={...m.emptyGovernanceQuery(),procedureType:'TEMPORARY_OFFICE',proposer:'PES-SYN',documentId:'GOV-SYN',state:'APPROVED'},html=m.governanceSearch(q);for(const value of ['TEMPORARY_OFFICE','PES-SYN','GOV-SYN','APPROVED'])a(html.includes(value));a(html.includes('Limpar filtros'));});

test('notice explicitly separates access, receipt and defense without adding actions',async()=>{const m=await load('board-procedures'),r=record();r.procedure.notice={availableAt:1794000000000,recipientPersonId:'SYN_TARGET',receivedAt:null,defenseUntil:1794400000000,access:{at:1794100000000},acknowledgment:null,externalEvidence:null};const html=m.procedureDetail(r);a(html.includes('Ciência e oportunidade'));a(html.includes('Acesso não é ciência'));a(html.includes('Não registrado'));a(!html.includes('data-procedure-action='));});

test('history filters combine documented status and accent-insensitive search without changing records',async()=>{const m=await load('board-history'),records=[{id:'A',name:'Gestão anterior',status:'ENDED',presidents:['Nome sintético']},{id:'B',name:'Gestão atual',status:'CURRENT',presidents:[]}],before=JSON.stringify(records);a.deepEqual(m.filterBoardHistory(records,{query:'gestao',state:'ENDED'}).map(x=>x.id),['A']);a.equal(m.filterBoardHistory(records,{query:'inexistente',state:''}).length,0);a.equal(JSON.stringify(records),before);});

test('failed send exposes original-operation recovery inside the editor without a resend or discard action',async()=>{const m=await load('board-procedures'),html=m.procedureRecoveryFeedback('<script>untrusted failure</script>');a(html.includes('data-procedure-recover'));a(html.includes('type="button"'));a(!html.includes('data-procedure-confirm'));a(!html.includes('data-admin-modal-close'));a(!html.includes('<script>'));a(html.includes('formulário permanece'));});

test('candidate filtering allows MEMBRO_INGRESSANTE for ADVISOR_APPOINTMENT and excludes them from director procedures',async()=>{
 const m=await load('board-procedures');
 const people=[
  {personId:'PES_EFETIVO',name:'Efetivo Sintético',state:'MEMBRO_EFETIVO',eligible:true,eligibleTypes:['ADVISOR_APPOINTMENT','DIRECTOR_APPOINTMENT','TEMPORARY_OFFICE','VOLUNTARY_EXIT'],links:[{id:'LNK_EF',type:'MEMBRO_EFETIVO'}],functions:[{id:'FUN_DIR',roleKey:'DIRETOR_ADMINISTRATIVO',boardId:'DIR-1',group:'DIRETORIA'}]},
  {personId:'P_INGRESSANTE',name:'Ingressante Sintético',state:'MEMBRO_INGRESSANTE',eligible:false,eligibleTypes:['ADVISOR_APPOINTMENT','ADVISOR_END'],links:[{id:'LNK_IN',type:'MEMBRO_INGRESSANTE'}],functions:[{id:'FUN_ADV',roleKey:'ASSESSOR_ADMINISTRATIVO_1',boardId:'DIR-1',group:'ASSESSORIA'}]},
  {personId:'PES_BLOQUEADO',name:'Suspenso Sintético',state:'SUSPENSO',eligible:false,eligibleTypes:[],links:[],functions:[]}
 ];
 const opts={roles:[{id:'CARGO_1',label:'Diretor'}],responsibleFunctions:[{id:'FUN_DIR',label:'Efetivo · DIRETOR_ADMINISTRATIVO',boardId:'DIR-1',personId:'PES_EFETIVO'}]};
 const advFields=m.procedureFields('ADVISOR_APPOINTMENT',people,opts,'DIR-1');
 a(advFields.includes('PES_EFETIVO'));
 a(advFields.includes('P_INGRESSANTE'));
 a(!advFields.includes('PES_BLOQUEADO'));
 const dirFields=m.procedureFields('DIRECTOR_APPOINTMENT',people,opts,'DIR-1');
 a(dirFields.includes('PES_EFETIVO'));
 a(!dirFields.includes('P_INGRESSANTE'));
 a(!dirFields.includes('PES_BLOQUEADO'));
 const tempFields=m.procedureFields('TEMPORARY_OFFICE',people,opts,'DIR-1');
 a(!tempFields.includes('name="personId"'));
 a(!tempFields.includes('name="linkId"'));
 a(tempFields.includes('name="roleName"'));
 const advEndFields=m.procedureFields('ADVISOR_END',people,opts,'DIR-1');
 a(advEndFields.includes('P_INGRESSANTE'));
 a(!advEndFields.includes('PES_EFETIVO'));
 const catalog={revision:1,records:[],boards:[{id:'DIR-1',name:'Gestão'}],procedureTypes:[{id:'ADVISOR_APPOINTMENT',label:'Nomear assessor',basis:'Art. 22',rule:'ADMINISTRATIVE'},{id:'DIRECTOR_APPOINTMENT',label:'Nomear diretor',basis:'Art. 20',rule:'ADMINISTRATIVE'}],procedurePeople:people,procedureOptions:opts};
 a.equal(m.procedureContextAllowed(catalog,{type:'ADVISOR_APPOINTMENT',boardId:'DIR-1',personId:'P_INGRESSANTE'}),true);
 a.equal(m.procedureContextAllowed(catalog,{type:'DIRECTOR_APPOINTMENT',boardId:'DIR-1',personId:'P_INGRESSANTE'}),false);
});

test('2B.1 disciplinary measures, administrative dismissal and interested director quorum display',async()=>{
 const m=await load('board-procedures');
 const warn=m.procedureFields('DIRECTOR_WARNING',[]);
 const susp=m.procedureFields('DIRECTOR_SUSPENSION',[]);
 const adm=m.procedureFields('ADMINISTRATIVE_DISMISSAL',[]);
 a(warn.includes('defenseDeadline')&&warn.includes('permanece no quórum'));
 a(susp.includes('suspensionStartDate')&&susp.includes('suspensionEndDate'));
 a(adm.includes('reason')&&adm.includes('livre designação'));
 const r=record();
 r.procedure.type='EXTRAORDINARY_EXTENSION';
 r.procedure.rule='ABSOLUTE_MAJORITY';
 r.procedure.electorate={
  quorumCount:2,
  excludedPersonIds:['SYN_TARGET'],
  people:[
   {personId:'SYN_PRES',name:'Presidente Sintético',functions:[{roleKey:'PRESIDENTE',linkId:'VIN-1'}]},
   {personId:'SYN_TARGET',name:'Alvo Sintético',functions:[{roleKey:'DIRETOR_ADMINISTRATIVO',linkId:'VIN-2'}]}
  ]
 };
 r.presentation={quorumCount:2,eligibleVotersCount:1,excludedFromVoting:['SYN_TARGET']};
 const html=m.procedureDetail(r);
 a(html.includes('Quórum da composição'));
 a(html.includes('Votantes habilitados'));
 a(html.includes('Impedido de votar (interessado); permanece no quórum'));
});

test('Rev.2 shared Presidency advisory, presidential intervention and new block labels render safely',async()=>{
 const m=await load('board-procedures');
 const r=record();
 r.procedure.type='ADVISOR_APPOINTMENT';
 r.procedure.advisoryMetadata={sharedPresidencyAdvisory:true,supportsRoles:['PRESIDENTE','VICE_PRESIDENTE'],transfersPresidentialAuthority:false};
 r.procedure.presidentialIntervention={actorPersonId:'SYN_PRES',responsiblePersonId:'SYN_DIR',reason:'Intervenção <script> justificada',at:1794000000000};
 r.procedure.enactment={state:'NOT_ENACTED',blocks:['ACCUMULATION_POLICY_VIOLATION','ADVISORY_CONFIRMATION_EXPIRED','ADVISORY_PRESIDENTIAL_POWER_FORBIDDEN','ACADEMIC_SEMESTER_REVIEW_REQUIRED','VACANCY_DATE_REQUIRED']};
 const html=m.procedureDetail(r);
 a(html.includes('Assessoria compartilhada da Presidência'));
 a(html.includes('não transfere poderes presidenciais'));
 a(html.includes('Intervenção presidencial registrada'));
 a(html.includes('&lt;script&gt;'));
 a(html.includes('Acúmulo de funções não permitido'));
 a(html.includes('Prazo de 15 dias para confirmação'));
 a(html.includes('Data comprovada da vacância'));
});
