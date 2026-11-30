const fixture=await (await fetch('/norms-fixture.json')).json();
const normManagement={
 schemaVersion:'institutional-norm-management-view-v1',
 todayCuiaba:'2026-11-30',
 conferenceBusinessDays:3,
 timezone:'America/Cuiaba',
 boardId:'DIR_SYN_2026',
 personId:'PES_SYN_ADMIN',
 canInitiateUpdate:true,
 canContestUpdate:true,
 actingAsPresident:false,
 competentRoleKey:'DIRETOR_ADMINISTRATIVO',
 documentFilesEnabled:true,
 availableMinutes:[
  {governanceRecordId:'GOV_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',governanceRecordRevision:2,title:'Ata da Assembleia Extraordinária — Ensaio Sintético',meetingDate:'2026-11-26',files:[{fileId:'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',name:'ATA-20261126-sintetica.pdf',sha256:'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc'}]}
 ],
 instruments:[
  {
   id:'REGIMENTO_GEAPA',revision:2,kind:'REGIMENTO',code:'REGIMENTO',title:'Regimento Interno do GEAPA',description:'Instrumento normativo fundamental do GEAPA (dados sintéticos de validação visual).',
   publicAccess:'PUBLIC',lifecycleState:'ACTIVE',currentVersionId:'REGIMENTO_2026_OFICIAL_20260514',latestPublishedVersionId:'REGIMENTO_2026_OFICIAL_20260514',
   activeUpdateId:'NUPD_SYN_01',replacedByInstrumentId:null,revocation:null,pendingAlreadyEffective:true,
   versions:[
    {
     id:'REGIMENTO_2026_OFICIAL_20260514',instrumentId:'REGIMENTO_GEAPA',version:'V2',editorialRevision:2,status:'CURRENT',
     validityState:'VIGENTE',supersededPendingPublication:true,approvedOn:'2026-05-14',effectiveFrom:'2026-05-14',
     submittedAt:1780000000000,publishedAt:1780259200000,coreIntegratedAt:null,
     operationalIntegration:{integrated:false,integratedAt:null,policyRefs:[],note:'Publicação documental não altera automaticamente parâmetros ou regras de negócio do Core.'},
     summary:'2ª versão do Regimento Interno com revisão editorial de padronização.',authorPersonId:'PES_SYN_ADMIN',authorRoleKey:'DIRETOR_ADMINISTRATIVO',
     officialFile:{fileId:'dddddddddddddddddddddddddddddddd',name:'Regimento_V2_rev2_sintetico.pdf',mime:'application/pdf',size:245000,sha256:'eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee'},
     publicUrl:'https://drive.google.com/file/d/SYNTHETIC_V2/view',minutesEvidence:null,
     conferenceOutcome:'NO_CONTESTATION_DEADLINE_ELAPSED',contestationsSummary:[],
     editorialRevisions:[{editorialRevision:1,officialFile:{fileId:'ffffffffffffffffffffffffffffffff',name:'Regimento_V2_rev1_sintetico.pdf',mime:'application/pdf',size:242000,sha256:'1111111111111111111111111111111111111111111111111111111111111111'},publicUrl:'',summary:'Versão documental original.',authorPersonId:'PES_SYN_ADMIN',publishedAt:1778700000000,publicationOperationId:'22222222222222222222222222222222'}],
     publicationOperationId:'33333333333333333333333333333333'
    }
   ],
   updates:[
    {
     id:'NUPD_SYN_01',revision:1,proposalRevision:1,instrumentId:'REGIMENTO_GEAPA',instrumentKind:'REGIMENTO',instrumentTitle:'Regimento Interno do GEAPA',instrumentCode:'REGIMENTO',
     operationKind:'NORMATIVE_UPDATE',nature:'NORMATIVE',state:'IN_CONFERENCE',baseVersionId:'REGIMENTO_2026_OFICIAL_20260514',baseVersionLabel:'V2',targetVersionLabel:'V3',
     summary:'Incorporação da reforma regimental aprovada em Assembleia Extraordinária (ensaio sintético).',approvedOn:'2026-11-26',effectiveFrom:'2026-11-26',publicUrl:'https://drive.google.com/file/d/SYNTHETIC_V3/view',
     officialFile:{fileId:'44444444444444444444444444444444',name:'Regimento_V3_sintetico.pdf',mime:'application/pdf',size:250256,sha256:'54eb67d5f90891fe395e48fa507902559ab6cf75b765b53f55b7ae8c4344c192'},
     minutesEvidence:{mode:'UPLOADED_ATTACHMENT',file:{fileId:'66666666666666666666666666666666',name:'ATA-20261126-sintetica.pdf',mime:'application/pdf',size:253147,sha256:'628c9c52e7c6ccc69cfb76b5f186d4276064e533008f421965c5d3b6d2b9a746'},accessLevel:'BOARD_RESTRICTED',meetingKind:'ASSEMBLEIA_EXTRAORDINARIA_EFETIVOS',normativeBasis:'ART_41_REGIMENTO'},
     requiresMemberAcknowledgment:true,boardId:'DIR_SYN_2026',authorPersonId:'PES_SYN_PRES',authorRoleKey:'PRESIDENTE',authorActingAsPresident:false,submittedAt:1796050000000,contentHash:'8888888888888888888888888888888888888888888888888888888888888888',
     conference:{cycle:1,timezone:'America/Cuiaba',businessDays:3,startCivilDate:'2026-11-30',endCivilDate:'2026-12-03',startsAt:1796050000000,endsAt:1796356800000,notifiedDirectorPersonIds:['PES_SYN_ADMIN','PES_SYN_RH']},
     contestations:[],publication:null,cancellation:null,canContest:true,canResolve:false,canCancel:true
    }
   ]
  },
  {
   id:'NC_01_2025',revision:1,kind:'NORMA_COMPLEMENTAR',code:'NC-01/2025',title:'Norma Complementar nº 01/2025',description:'Frequência, penalidades, suspensão, desligamento e certificação (ensaio sintético).',
   publicAccess:'PUBLIC',lifecycleState:'ACTIVE',currentVersionId:'NC_01_2025_V1',latestPublishedVersionId:'NC_01_2025_V1',
   activeUpdateId:null,replacedByInstrumentId:null,revocation:null,pendingAlreadyEffective:false,
   versions:[
    {
     id:'NC_01_2025_V1',instrumentId:'NC_01_2025',version:'V1',editorialRevision:1,status:'CURRENT',
     validityState:'VIGENTE',supersededPendingPublication:false,approvedOn:'2025-06-10',effectiveFrom:'2025-06-10',
     submittedAt:1749513600000,publishedAt:1749772800000,coreIntegratedAt:null,
     operationalIntegration:{integrated:false,integratedAt:null,policyRefs:[],note:'Publicação documental não altera automaticamente parâmetros ou regras de negócio do Core.'},
     summary:'Texto consolidado da NC 01/2025 (ensaio sintético).',authorPersonId:'PES_SYN_ADMIN',authorRoleKey:'DIRETOR_ADMINISTRATIVO',
     officialFile:{fileId:'99999999999999999999999999999999',name:'NC_01_2025_sintetica.pdf',mime:'application/pdf',size:249201,sha256:'2578d57cfce67bb4a5efac5e46a94618694686467c3dbf403eec0af966874837'},
     publicUrl:'https://drive.google.com/file/d/SYNTHETIC_NC01/view',minutesEvidence:null,
     conferenceOutcome:'NO_CONTESTATION_DEADLINE_ELAPSED',contestationsSummary:[],editorialRevisions:[],
     publicationOperationId:'77777777777777777777777777777777'
    }
   ],
   updates:[]
  }
 ]
};
window.PortalGeapaNavigation={getRotaAtual:()=> 'institutional-norms'};
window.PortalGeapaApi={
 apiGet:async(_route,p)=>{
  const v=structuredClone(fixture);
  v.instrument=p.instrument||'';
  v.validUntil=Date.now()+60000;
  v.normManagement=structuredClone(normManagement);
  v.items=v.items.filter(r=>(!p.instrument||r.relation.links.some(l=>l.instrumentId===p.instrument))&&(!p.query||r.title.includes(p.query)));
  v.total=v.items.length;
  return {ok:true,data:v};
 },
 apiPost:async(_route,params)=>{
  const q=JSON.parse(params.payload);
  if(q.phase==='preview')return {ok:true,data:{preview:{beforeValue:'Estado sintético anterior',value:'Prévia sintética validada pelo Core · prazo 3 dias úteis (America/Cuiaba)'},request:{operationId:'a'.repeat(32),digest:'b'.repeat(64),input:q.payload}}};
  return {ok:true,data:{state:'COMPLETED',operationId:'a'.repeat(32),updateState:'IN_CONFERENCE',instrumentId:q.payload?.input?.instrumentId||'REGIMENTO_GEAPA'}};
 }
};
await import('/assets/act-ui/institutional-directory.mjs');
document.dispatchEvent(new CustomEvent('portal:navigationchange'));
