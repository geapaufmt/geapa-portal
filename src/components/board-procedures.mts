import {filesDetail,mountFileDownloads,type DocumentFile} from './institutional-document-files.mjs';
import {emptyGovernanceQuery} from './institutional-governance-search.mjs';
import {esc,disambiguateAdminOptions,statusBadge,actionDisclosure,detailFacts,detailSection,openDetailDialog,closeDetailDialog} from './design-system.mjs';
import {resolvePermissionsClientFromHost,CAPABILITY_LABELS,type PermissionsReadOptions} from './permissions-client.mjs';
export type ProcedureContext={type:string;personId?:string;functionId?:string;boardId:string;roleId?:string;responsibleFunctionId?:string;presidentialIntervention?:boolean};
let pendingContext:ProcedureContext|undefined;
export function queueProcedureContext(value:ProcedureContext):void{pendingContext={...value};}
if(typeof document!=='undefined')document.addEventListener('portal:act-session-cleared',()=>{pendingContext=undefined;});
export type RegularEnrollmentStatus={required:boolean;status:'VALID'|'MISSING'|'EXPIRED'|'NEEDS_REVIEW'|'NOT_REQUIRED';courseEligible?:boolean;validUntil?:number|null;guidance?:string};
export type AttributionOption={id:string;label:string;capability:string|null};
export type ExtensionInfo={state:string;currentEnd:string|null;boardEnd:string|null;ordinaryCeilingDate:string|null;extraordinaryCeilingDate:string|null;ordinaryRemaining?:{months:number;residualDays:number}|null;extraordinaryRemaining?:{months:number;residualDays:number}|null;transitionalDays?:number;art43Applies?:boolean;accountingState?:string;reason?:string|null};
type Person={personId:string;name:string;institutionalCode?:string;state?:string;eligible:boolean;eligibleTypes?:string[];links:{id:string;type:string;endDate?:string|null}[];functions:{id:string;roleKey:string;boardId:string;group?:string;startDate?:string|null;endDate?:string|null;extensionInfo?:ExtensionInfo}[];regularEnrollment?:RegularEnrollmentStatus};
type DocumentReference={recordId:string;revision:number;sha256:string};
type Procedure={advisoryMetadata?:{sharedPresidencyAdvisory?:boolean;supportsRoles?:string[];transfersPresidentialAuthority?:boolean};presidentialIntervention?:{actorPersonId:string;responsiblePersonId:string;reason:string;at:number};exception?:{kind:string;articles:string[];individualGrounds:string};notice?:{availableAt:number;recipientPersonId:string;receivedAt:number|null;defenseUntil:number;access?:{at:number}|null;acknowledgment?:{at:number}|null;externalEvidence?:{recordedAt:number}|null};documents?:DocumentReference[];type:string;boardId:string;state:string;title:string;object:string;basis:string;reason:string;contentHash:string;contentVersion:number;proposer:string;createdAt:number;openedAt:number|null;deadline:number|null;closedAt:number|null;target:Record<string,string|number|boolean|string[]>;rule:string;electorate:{quorumCount?:number;excludedPersonIds?:string[];people:{personId:string;name:string;functions:{roleKey:string;linkId:string}[]}[]}|null;votes:{personId:string;choice:string;at:number;contentVersion:number;operationId:string;justification?:string}[];enactment:{state:string;blocks?:string[];vacantRoleOnly?:boolean;roleId?:string;functionId?:string};defense?:{statement:string;at:number}|null;consent?:{accepted:boolean;at:number;justification?:string}|null;clearance?:{pendingDuties:string}|null};
export type ProcedureRecord={attachments?:DocumentFile[];presentation?:{personName?:string;boardName?:string;nextActor?:string|null;quorumCount?:number;eligibleVotersCount?:number;excludedFromVoting?:string[];regularEnrollment?:RegularEnrollmentStatus;legacyRegimeNotice?:string|null;vacantRoleOnly?:boolean};kind?:string;documentAvailable?:boolean;id:string;revision:number;title:string;procedure?:Procedure;actions?:string[]};
export type ProcedureCatalog={history?:unknown[];revision:number;records:ProcedureRecord[];boards:{id:string;name:string;startDate?:string|null;endDate?:string|null}[];procedureTypes?:{id:string;label:string;basis:string;rule:string;flowVersion?:number;allowedDays?:number[]}[];procedurePeople?:Person[];procedureOptions?:{roles:{id:string;label:string;temporary?:boolean;boardId?:string;startDate?:string;endDate?:string;advisoryAllowed?:boolean;freeDismissalAllowed?:boolean}[];responsibleFunctions:{id:string;label:string;boardId:string;personId:string;scopeKey?:string;roleKey?:string;endDate?:string}[];callerOwnResponsibleFunctions?:{id:string;label:string;boardId:string;personId:string;scopeKey?:string;roleKey?:string;endDate?:string}[];otherResponsibleFunctions?:{id:string;label:string;boardId:string;personId:string;scopeKey?:string;roleKey?:string;endDate?:string}[];boardsMeta?:{id:string;name:string;startDate?:string|null;endDate?:string|null}[];attributionCatalogByArea?:Record<string,AttributionOption[]>;callerPersonId?:string|null;callerIsPresident?:boolean}};

export const VOTING_PROCEDURE_TYPES=['TEMPORARY_OFFICE','EXTRAORDINARY_EXTENSION','DIRECTOR_WARNING','DIRECTOR_SUSPENSION','DIRECTOR_DISMISSAL'] as const;
export const NON_VOTING_PROCEDURE_TYPES=['ADVISOR_APPOINTMENT','ADVISOR_END','DIRECTOR_APPOINTMENT','ORDINARY_EXTENSION','VOLUNTARY_EXIT','ADMINISTRATIVE_DISMISSAL'] as const;
export function isVotingProcedureType(type:string):boolean{return (VOTING_PROCEDURE_TYPES as readonly string[]).includes(type);}
export function actionRequiresManualReason(action:string,isIntervention=false):boolean{return action==='BP_CANCEL'||(action==='BP_CREATE'&&isIntervention);}

const EXTENSION_TYPES=['ORDINARY_EXTENSION','EXTRAORDINARY_EXTENSION'] as const;
const DISCIPLINARY_TYPES=['DIRECTOR_WARNING','DIRECTOR_SUSPENSION','DIRECTOR_DISMISSAL'] as const;
const DISCIPLINARY_LABELS:Record<string,string>={DIRECTOR_WARNING:'Advertência disciplinar',DIRECTOR_SUSPENSION:'Suspensão temporária',DIRECTOR_DISMISSAL:'Destituição de diretor'};
const PROCEDURE_GROUPS:{label:string;ids:string[]}[]=[
 {label:'Assessorias',ids:['ADVISOR_APPOINTMENT','ADVISOR_END']},
 {label:'Cargos e mandatos',ids:['DIRECTOR_APPOINTMENT','EXTEND_EXERCISE','TEMPORARY_OFFICE']},
 {label:'Desligamento e disciplina',ids:['VOLUNTARY_EXIT','ADMINISTRATIVE_DISMISSAL','DISCIPLINARY_PROCEDURE']}
];
const CONFIRM_LABELS:Record<string,string>={
 ADVISOR_APPOINTMENT:'Confirmar nomeação',
 ADVISOR_END:'Confirmar encerramento',
 DIRECTOR_APPOINTMENT:'Confirmar nomeação',
 ORDINARY_EXTENSION:'Solicitar concordância',
 EXTRAORDINARY_EXTENSION:'Solicitar concordância',
 EXTEND_EXERCISE:'Solicitar concordância',
 VOLUNTARY_EXIT:'Confirmar renúncia',
 ADMINISTRATIVE_DISMISSAL:'Confirmar dispensa',
 TEMPORARY_OFFICE:'Enviar para deliberação',
 DIRECTOR_WARNING:'Registrar instauração',
 DIRECTOR_SUSPENSION:'Registrar instauração',
 DIRECTOR_DISMISSAL:'Registrar instauração',
 DISCIPLINARY_PROCEDURE:'Registrar instauração'
};
const DEFAULT_ATTRIBUTIONS:Record<string,AttributionOption[]>={
 ADMINISTRACAO:[
  {id:'ADM_MINUTES_DRAFT',label:'Apoio à redação de minutas de atas',capability:'INSTITUTIONAL_MINUTES_DRAFT_ASSIGNED'},
  {id:'ADM_DOCUMENTS',label:'Organização de documentos institucionais',capability:null},
  {id:'ADM_NORMS',label:'Apoio à instrução de normas e versões',capability:null},
  {id:'ADM_RECORDS',label:'Apoio aos registros administrativos',capability:null},
  {id:'ADM_PROCESSES',label:'Acompanhamento de processos administrativos',capability:null},
  {id:'ADM_PORTAL_MAINT',label:'Apoio à manutenção operacional do Portal',capability:null}
 ],
 COMUNICACAO:[
  {id:'COM_PUBLIC_DRAFT',label:'Elaboração de rascunhos da área pública',capability:'PUBLIC_CONTENT_DRAFT_EDIT'},
  {id:'COM_SOCIAL_MEDIA',label:'Apoio à divulgação e identidade visual',capability:null},
  {id:'COM_NEWS_PREP',label:'Preparação de comunicados e notícias',capability:'COMMUNICATIONS_ANNOUNCEMENT_DRAFT_ASSIGNED'}
 ]
};
const AREA_LABELS:Record<string,string>={ADMINISTRACAO:'Administrativa',COMUNICACAO:'de Comunicação',RECURSOS_HUMANOS:'de Recursos Humanos',FINANCAS:'Financeira',EXTENSAO:'de Extensão',PRESIDENCIA:'da Presidência'};
const ADVISOR_ROLE_LABELS:Record<string,string>={ADMINISTRACAO:'Assessor Administrativo',COMUNICACAO:'Assessor de Comunicação',RECURSOS_HUMANOS:'Assessor de Recursos Humanos',FINANCAS:'Assessor Financeiro',EXTENSAO:'Assessor de Extensão',PRESIDENCIA:'Assessor da Presidência'};
const EXPLICIT_RESOURCE_CAPS=new Set(['INSTITUTIONAL_MINUTES_DRAFT_ASSIGNED','PUBLIC_CONTENT_DRAFT_EDIT','ACTIVITY_EXTENSAO_LOGISTICS','ACTIVITY_ATTENDANCE_ORDINARY_CALL','COMMUNICATIONS_ANNOUNCEMENT_DRAFT_ASSIGNED']);
function formatAttributionList(ids:string[],catalog?:Record<string,AttributionOption[]>):string{
 if(!ids.length)return 'Atribuições ainda não especificadas';
 const all=[...Object.values(DEFAULT_ATTRIBUTIONS).flat(),...Object.values(catalog||{}).flat()];
 return ids.map(id=>all.find(x=>x.id===id)?.label||id.replaceAll('_',' ').toLowerCase()).join(', ');
}
function scopeModeForCapability(cap:string,resource:string):string{
 if(resource){
  if(cap==='ACTIVITY_EXTENSAO_LOGISTICS'||cap==='ACTIVITY_ATTENDANCE_ORDINARY_CALL')return 'EVENT';
  return 'DOCUMENT';
 }
 return 'FUNCTION';
}
const linkTypeLabels:Record<string,string>={MEMBRO_EFETIVO:'Membro efetivo',MEMBRO_INGRESSANTE:'Membro ingressante'};
const todayCuiaba=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Cuiaba',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());

function eligibleLinksFor(type:string,p:Person){
 if(type==='ADVISOR_APPOINTMENT')return p.links.filter(l=>['MEMBRO_EFETIVO','MEMBRO_INGRESSANTE'].includes(l.type));
 if(['DIRECTOR_APPOINTMENT','TEMPORARY_OFFICE'].includes(type))return p.links.filter(l=>l.type==='MEMBRO_EFETIVO');
 return p.links;
}
const DIRECTOR_PROCEDURE_TYPES=['ORDINARY_EXTENSION','EXTRAORDINARY_EXTENSION','VOLUNTARY_EXIT','ADMINISTRATIVE_DISMISSAL','DIRECTOR_WARNING','DIRECTOR_SUSPENSION','DIRECTOR_DISMISSAL'];
function eligibleFunctionsFor(type:string,p:Person,boardId=''){
 const byBoard=boardId?p.functions.filter(f=>f.boardId===boardId):p.functions;
 if(type==='ADVISOR_END')return byBoard.filter(f=>f.group==='ASSESSORIA');
 if(DIRECTOR_PROCEDURE_TYPES.includes(type)){
  return byBoard.some(f=>!!f.group)?byBoard.filter(f=>f.group==='DIRETORIA'):byBoard;
 }
 return byBoard;
}
export function eligiblePeopleFor(type:string,people:Person[],boardId=''):Person[]{
 const expand=type==='EXTEND_EXERCISE'?EXTENSION_TYPES:type==='DISCIPLINARY_PROCEDURE'?DISCIPLINARY_TYPES:null;
 return people.filter(p=>{
  if(Array.isArray(p.eligibleTypes)){
   const okType=expand?expand.some(t=>p.eligibleTypes!.includes(t)):p.eligibleTypes.includes(type);
   if(!okType)return false;
   if(['ADVISOR_APPOINTMENT','DIRECTOR_APPOINTMENT'].includes(type))return eligibleLinksFor(type,p).length>0;
   if(type==='ADVISOR_END'||expand||DIRECTOR_PROCEDURE_TYPES.includes(type))return eligibleFunctionsFor(type==='EXTEND_EXERCISE'?'ORDINARY_EXTENSION':type==='DISCIPLINARY_PROCEDURE'?'DIRECTOR_WARNING':type,p,boardId).length>0;
   return true;
  }
  if(['DIRECTOR_APPOINTMENT','TEMPORARY_OFFICE'].includes(type))return p.eligible!==false&&p.state!=='MEMBRO_INGRESSANTE'&&(!p.links.length||eligibleLinksFor(type,p).length>0);
  if(type==='ADVISOR_APPOINTMENT')return (p.eligible!==false||p.state==='MEMBRO_INGRESSANTE'||p.links.some(l=>l.type==='MEMBRO_INGRESSANTE'))&&(!p.links.length||eligibleLinksFor(type,p).length>0);
  if(type==='ADVISOR_END'||expand||DIRECTOR_PROCEDURE_TYPES.includes(type))return eligibleFunctionsFor(type==='EXTEND_EXERCISE'?'ORDINARY_EXTENSION':type==='DISCIPLINARY_PROCEDURE'?'DIRECTOR_WARNING':type,p,boardId).length>0;
  return true;
 });
}
export function procedureContextAllowed(v:ProcedureCatalog,c:ProcedureContext):boolean{
 const types=v.procedureTypes||[];
 const typeOk=c.type==='EXTEND_EXERCISE'?types.some(t=>t.id==='ORDINARY_EXTENSION'||t.id==='EXTRAORDINARY_EXTENSION'):c.type==='DISCIPLINARY_PROCEDURE'?types.some(t=>t.id==='DIRECTOR_WARNING'||t.id==='DIRECTOR_SUSPENSION'||t.id==='DIRECTOR_DISMISSAL'):types.some(t=>t.id===c.type);
 const fnType=c.type==='EXTEND_EXERCISE'?'ORDINARY_EXTENSION':c.type==='DISCIPLINARY_PROCEDURE'?'DIRECTOR_WARNING':c.type;
 return typeOk&&v.boards.some(b=>b.id===c.boardId)&&(!c.personId||eligiblePeopleFor(c.type,v.procedurePeople||[],c.boardId).some(p=>p.personId===c.personId&&(!c.functionId||eligibleFunctionsFor(fnType,p,c.boardId).some(f=>f.id===c.functionId))))&&(!c.functionId||!!c.personId);
}
export function resolveExtensionModality(info:ExtensionInfo|null|undefined,proposedEndDate:string,availableTypes:string[]=['ORDINARY_EXTENSION','EXTRAORDINARY_EXTENSION']):{modality:'ORDINARY_EXTENSION'|'EXTRAORDINARY_EXTENSION'|'BLOCKED'|'UNKNOWN';code:string|null;label:string;message:string}{
 const today=todayCuiaba();
 if(!info||info.state!=='CALCULATED'){
  const fallback=availableTypes.includes('ORDINARY_EXTENSION')?'ORDINARY_EXTENSION':availableTypes.includes('EXTRAORDINARY_EXTENSION')?'EXTRAORDINARY_EXTENSION':'UNKNOWN';
  if(info?.currentEnd&&proposedEndDate&&proposedEndDate<=info.currentEnd)return {modality:'BLOCKED',code:'EXTENSION_INVALID',label:'Data inválida',message:`A nova data precisa ser posterior ao término atual (${formatIsoDateBr(info.currentEnd)}).`};
  if(info?.boardEnd&&proposedEndDate&&proposedEndDate>info.boardEnd)return {modality:'BLOCKED',code:'TERM_OUTSIDE_BOARD',label:'Fora da gestão',message:`A nova data excede o término da gestão (${formatIsoDateBr(info.boardEnd)}).`};
  return {modality:fallback==='UNKNOWN'?'UNKNOWN':fallback,code:null,label:'Cálculo pendente de base documental',message:info?.reason||'O Core validará a modalidade e o saldo ao conferir o ato.'};
 }
 if(info.currentEnd&&today>info.currentEnd)return {modality:'BLOCKED',code:'TARGET_FUNCTION_EXPIRED',label:'Função encerrada',message:'A função já terminou; prorrogações não reabrem exercícios encerrados.'};
 if(!proposedEndDate)return {modality:'UNKNOWN',code:null,label:'Informe o novo término',message:'Selecione uma data para verificar automaticamente o rito aplicável.'};
 if(info.currentEnd&&proposedEndDate<=info.currentEnd)return {modality:'BLOCKED',code:'EXTENSION_INVALID',label:'Data inválida',message:`A nova data precisa ser posterior ao término atual (${formatIsoDateBr(info.currentEnd)}).`};
 if(info.boardEnd&&proposedEndDate>info.boardEnd)return {modality:'BLOCKED',code:'TERM_OUTSIDE_BOARD',label:'Fora da gestão',message:`A nova data excede o término do mandato da gestão (${formatIsoDateBr(info.boardEnd)}).`};
 if(info.ordinaryCeilingDate&&proposedEndDate<=info.ordinaryCeilingDate){
  return availableTypes.includes('ORDINARY_EXTENSION')
   ?{modality:'ORDINARY_EXTENSION',code:null,label:'Prorrogação ordinária (sem votação)',message:`Dentro do limite ordinário de 18 meses (máximo ordinário: ${formatIsoDateBr(info.ordinaryCeilingDate)}). Exige concordância do interessado, sem votação.`}
   :{modality:'BLOCKED',code:'PROCEDURE_UNAVAILABLE',label:'Modalidade indisponível',message:'Prorrogação ordinária não está habilitada neste ambiente.'};
 }
 if(info.extraordinaryCeilingDate&&proposedEndDate<=info.extraordinaryCeilingDate){
  return availableTypes.includes('EXTRAORDINARY_EXTENSION')
   ?{modality:'EXTRAORDINARY_EXTENSION',code:null,label:'Prorrogação extraordinária (art. 25)',message:`Excede o limite ordinário (${info.ordinaryCeilingDate?formatIsoDateBr(info.ordinaryCeilingDate):'—'}). Exige fundamentação excepcional, concordância do interessado e maioria absoluta da Diretoria (interessado impedido de votar).`}
   :{modality:'BLOCKED',code:'EXTRAORDINARY_EXTENSION_REQUIRED',label:'Exige prorrogação extraordinária',message:'A data ultrapassa o limite ordinário e a prorrogação extraordinária não está habilitada neste ambiente.'};
 }
 return {modality:'BLOCKED',code:'TENURE_LIMIT_EXCEEDED',label:'Limite excedido',message:`A data proposta excede o saldo total permitido (18 meses ordinários + 6 meses extraordinários; teto: ${info.extraordinaryCeilingDate?formatIsoDateBr(info.extraordinaryCeilingDate):'—'}).`};
}
export function computeAdvisorSuggestedEndDate(limits:{responsibleEnd?:string|null;boardEnd?:string|null;linkEnd?:string|null}):{date:string;reason:string}{
 const candidates:[string,string][]=[];
 if(limits.responsibleEnd)candidates.push([limits.responsibleEnd,'término do exercício do diretor responsável']);
 if(limits.boardEnd)candidates.push([limits.boardEnd,'término do mandato da gestão']);
 if(limits.linkEnd)candidates.push([limits.linkEnd,'término do vínculo do membro']);
 if(!candidates.length)return {date:'',reason:'Informe a data de término dentro do mandato vigente.'};
 candidates.sort((a,b)=>a[0].localeCompare(b[0]));
 return {date:candidates[0]![0],reason:'Sugerido pelo limite mais próximo: '+candidates[0]![1]+' ('+formatIsoDateBr(candidates[0]![0])+').'};
}
function formatIsoDateBr(iso:string):string{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);return m?`${m[3]}/${m[2]}/${m[1]}`:iso;}

const stateLabels:Record<string,string>={AUTOMATIC_VALIDATION_PENDING:'Aguardando decisão definitiva e validação automática do Core',DRAFT:'Proposta em preparação',DEFENSE_PENDING:'Aguardando manifestação do interessado',CONSENT_PENDING:'Aguardando aceite',OPEN:'Em deliberação',APPROVED:'Aprovada',REJECTED:'Rejeitada',INSUFFICIENT_MANIFESTATIONS:'Manifestações insuficientes',SUSPENDED_COMPOSITION:'Suspensa: composição alterada',CANCELLED:'Cancelada',RECORDED:'Pronto para efetivação',READY_FOR_ENACTMENT:'Pronta para conferência e efetivação',ENACTED:'Efetivada no cadastro canônico',NOT_ENACTED:'Não efetivada'};
const actionLabels:Record<string,string>={BP_ACCESS:'Registrar acesso ao conteúdo',BP_ACK:'Confirmar ciência, sem concordância',BP_NOTICE:'Registrar comunicação institucional',BP_ENACT:'Conferir e efetivar no cadastro',BP_OPEN:'Abrir deliberação',BP_VOTE:'Registrar voto',BP_CLOSE:'Concluir apuração',BP_CONSENT:'Responder à prorrogação',BP_DEFEND:'Registrar manifestação',BP_CLEARANCE:'Registrar quitação ou pendências',BP_CANCEL:'Cancelar procedimento'};
const blockLabels:Record<string,string>={EXTRAORDINARY_EXTENSION_REQUIRED:'A data ultrapassa o limite ordinário de 18 meses; utilize prorrogação extraordinária (art. 25).',ORDINARY_EXTENSION_SUFFICIENT:'A data cabe no limite ordinário de 18 meses; utilize prorrogação ordinária (arts. 23 e 24).',ACCUMULATION_POLICY_VIOLATION:'Acúmulo de funções não permitido pela política vigente ou pendente de autorização colegiada.',ADVISORY_CONFIRMATION_EXPIRED:'Prazo de 15 dias para confirmação de assessoria encerrado; permissões delegadas permanecem revogadas.',ADVISORY_PRESIDENTIAL_POWER_FORBIDDEN:'Assessoria compartilhada da Presidência não transfere poderes presidenciais.',ACADEMIC_SEMESTER_REVIEW_REQUIRED:'Semestre acadêmico pendente de conferência humana ou comprovação confiável.',VACANCY_DATE_REQUIRED:'Data comprovada da vacância é obrigatória para fixar o prazo de 30 dias da convocação.',TRANSITION_NORM_NOT_VERIFIED:'Norma de transição ainda não verificada com prova documental vigente.',INTERESTED_DIRECTOR_CANNOT_VOTE:'O diretor interessado permanece no quórum, mas não pode votar na própria deliberação.',ADMINISTRATIVE_DISMISSAL_NOT_ALLOWED:'A dispensa administrativa se aplica apenas a cargos de livre designação.',AGRONOMY_COURSE_REQUIRED:'A função diretiva exige matrícula regular no curso de Agronomia.',BOARD_NOT_ELIGIBLE_FOR_TRANSITION:'A gestão informada não atende aos requisitos da transição regimental.',DISCIPLINARY_MEASURE_INVALID:'Os parâmetros da medida disciplinar são inválidos ou excedem o mandato da gestão.',PRESIDENTIAL_SUBSTITUTION_SELF_GRANT_DENIED:'A substituição da Presidência não pode ser concedida pelo próprio substituto.',DECISION_AFTER_FUNCTION_END:'O prazo da deliberação termina após a vigência atual. A votação e a função não serão prorrogadas automaticamente.',TARGET_FUNCTION_EXPIRED:'A função já terminou; o procedimento não pode reabrir o exercício.',M1_OCCUPATION_INVALID:'Os segmentos da ocupação apresentam uma inconsistência; nenhuma vigência foi alterada.',M1_GOVERNANCE_AMBIGUOUS:'Os semestres cadastrados não cobrem o período de forma única e contínua.',M1_GOVERNANCE_INTERVAL:'A associação dos semestres precisa ser conferida.',TERM_OUTSIDE_BOARD:'O período deve permanecer dentro do mandato da gestão.',EXTENSION_INVALID:'A nova data deve estender a ocupação vigente, sem reabrir um exercício encerrado.',CANONICAL_OCCUPATION_PROCEDURE_REQUIRED:'Use o procedimento de Diretoria para alterar a ocupação inteira.',COMPOSITION_CHANGED:'A composição ou revisão das funções mudou; a deliberação precisa ser conferida.',DEFENSE_PROCESS_BASIS_REQUIRED:'Falta fundamento válido para prosseguir sem manifestação do interessado.',NOTICE_EVIDENCE_UNVERIFIED:'A comunicação externa ainda não possui comprovação institucional validada.',ELECTRONIC_FORMALIZATION_REQUIRED:'Falta formalização institucional suficiente do procedimento eletrônico, que pode estar registrada em ata convencional.',MEETING_REQUIRED:'Este procedimento exige reunião específica; a votação assíncrona não a substitui.',M13_ACT_INVALID:'Base documental da efetivação ausente, vencida ou divergente.',TENURE_EVIDENCE_REQUIRED:'O histórico de períodos de exercício precisa de comprovação.',TENURE_LIMIT_EXCEEDED:'A duração proposta excede o limite de permanência aplicável.',FUNCTION_EXCLUSIVITY_CONFLICT:'Há outra função ou ocupante incompatível nesse intervalo.',REVISION_CONFLICT:'O cadastro mudou após a proposta; é necessária nova conferência documental.',PROCEDURE_NOT_APPROVED:'Procedimento ainda não aprovado ou registrado.',ELECTRONIC_PROCEDURE_NORMATIVE_ENABLEMENT_REQUIRED:'Falta fundamento institucional comprovado para a equivalência documental do rito eletrônico; não se exige automaticamente uma Norma Complementar.',ART33_SPECIFIC_EXCEPTION_REQUIRED:'É necessária exceção expressa e válida ao limite de permanência (Regimento de 26/11/2026, art. 25 / equivalência histórica).',COMMUNICATION_TO_EFFECTIVE_MEMBERS_REQUIRED:'A comunicação aos membros efetivos precisa ser comprovada.',CANONICAL_TENURE_REVALIDATION_REQUIRED:'Vigência e saldo de permanência precisam ser revalidados na efetivação.',CANONICAL_EFFECT_PREVIEW_REQUIRED:'A efetivação exige conferência atual das evidências, permissões, revisões e vigências.'};
const stamp=(n:number|null)=>n===null?'Não registrado':new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Cuiaba',dateStyle:'short',timeStyle:'short'}).format(new Date(n))+' (Cuiabá)';
const targetLabels:Record<string,string>={personId:'Pessoa',linkId:'Vínculo institucional',functionId:'Vigência da função',roleId:'Cargo canônico',roleName:'Denominação do cargo',purpose:'Finalidade',duties:'Atribuições',startDate:'Início',endDate:'Término proposto',advisoryAllowed:'Permite assessoria',freeDismissalAllowed:'Permite dispensa administrativa',responsibleFunctionId:'Diretor responsável',grounds:'Fundamentos e fatos',defenseDeadline:'Prazo de manifestação',suspensionStartDate:'Início da suspensão',suspensionEndDate:'Término da suspensão',reason:'Motivo',reasonCode:'Motivo institucional',reasonNote:'Especificação',pendingDuties:'Pendências informadas',attributions:'Atribuições selecionadas'};
const formatTargetValue=(k:string,v:string|number|boolean|string[],catalog?:ProcedureCatalog):string=>{
 if(k==='defenseDeadline')return stamp(Number(v));
 if(k==='attributions'&&Array.isArray(v))return formatAttributionList(v,catalog?.procedureOptions?.attributionCatalogByArea);
 if(k==='responsibleFunctionId'){const rf=catalog?.procedureOptions?.responsibleFunctions?.find(r=>r.id===String(v));return rf?rf.label:String(v);}
 if(Array.isArray(v))return v.length?v.join(', '):'Nenhum item informado';
 if(typeof v==='boolean')return v?'Sim':'Não';
 return String(v);
};

export function renderRegularEnrollmentStatus(info?:RegularEnrollmentStatus|null):string{
 if(!info||!info.required||info.status==='NOT_REQUIRED')return '';
 const meta=info.status==='VALID'?{label:'Matrícula regular válida',tone:'completed' as const}:info.status==='EXPIRED'?{label:'Comprovação expirada',tone:'unavailable' as const}:info.status==='NEEDS_REVIEW'?{label:'Requer revisão',tone:'pending' as const}:{label:'Comprovação ausente',tone:'unavailable' as const};
 const validity=typeof info.validUntil==='number'?`<p>Validade da conferência: ${esc(stamp(info.validUntil))}</p>`:'';
 const guidance=info.guidance?`<p>${esc(info.guidance)}</p>`:'';
 return `<div class="geapa-enrollment-status" data-enrollment-badge="${esc(info.status)}">${statusBadge(meta.label,meta.tone)}${validity}${guidance}</div>`;
}
export function procedureRecoveryFeedback(message:string,pendingEnactId?:string,hasPendingGrants=false):string{
 return `<p>${esc(message)} Seu formulário permanece nesta aba. Consulte o resultado original antes de repetir.</p><button type="button" class="secondary-button" data-procedure-recover>Consultar resultado do envio</button>${pendingEnactId?`<button type="button" class="primary-button" data-procedure-retry-enact="${esc(pendingEnactId)}">Retomar efetivação</button>`:''}${hasPendingGrants?`<button type="button" class="primary-button" data-procedure-retry-grants>Retomar somente delegações pendentes</button>`:''}`;
}
export function groupedProcedureOptions(types:{id:string;label:string}[],selected=''):string{
 const byId=new Map(types.map(t=>[t.id,t]));
 const hasExt=types.some(t=>t.id==='ORDINARY_EXTENSION'||t.id==='EXTRAORDINARY_EXTENSION');
 const hasDisc=types.some(t=>t.id==='DIRECTOR_WARNING'||t.id==='DIRECTOR_SUSPENSION'||t.id==='DIRECTOR_DISMISSAL');
 const used=new Set<string>();
 const renderItem=(id:string)=>{
  if(id==='EXTEND_EXERCISE'){
   if(!hasExt)return '';
   used.add('ORDINARY_EXTENSION');used.add('EXTRAORDINARY_EXTENSION');
   const sel=selected==='EXTEND_EXERCISE'||selected==='ORDINARY_EXTENSION'||selected==='EXTRAORDINARY_EXTENSION';
   return `<option value="EXTEND_EXERCISE" ${sel?'selected':''}>Prorrogar exercício</option>`;
  }
  if(id==='DISCIPLINARY_PROCEDURE'){
   if(!hasDisc)return '';
   used.add('DIRECTOR_WARNING');used.add('DIRECTOR_SUSPENSION');used.add('DIRECTOR_DISMISSAL');
   const sel=selected==='DISCIPLINARY_PROCEDURE'||(DISCIPLINARY_TYPES as readonly string[]).includes(selected);
   return `<option value="DISCIPLINARY_PROCEDURE" ${sel?'selected':''}>Instaurar procedimento disciplinar</option>`;
  }
  const t=byId.get(id);
  if(!t)return '';
  used.add(t.id);
  return `<option value="${esc(t.id)}" ${t.id===selected?'selected':''}>${esc(t.label)}</option>`;
 };
 const groups=PROCEDURE_GROUPS.map(g=>{
  const items=g.ids.map(renderItem).filter(Boolean);
  if(!items.length)return '';
  return `<optgroup label="${esc(g.label)}">${items.join('')}</optgroup>`;
 }).filter(Boolean);
 const rest=types.filter(t=>!used.has(t.id));
 if(rest.length)groups.push(`<optgroup label="Outros">${rest.map(t=>`<option value="${esc(t.id)}" ${t.id===selected?'selected':''}>${esc(t.label)}</option>`).join('')}</optgroup>`);
 return groups.join('');
}
export function procedureCards(v:ProcedureCatalog):string{
 const rows=v.records.filter(r=>r.kind==='BOARD_PROCEDURE'&&r.procedure);
 const procTone=(st:string)=>st==='APPROVED'||st==='ENACTED'?'completed':st==='REJECTED'||st==='CANCELLED'?'unavailable':['DEFENSE_PENDING','CONSENT_PENDING','READY_FOR_ENACTMENT'].includes(st)?'pending':st==='OPEN'?'info':'neutral';
 const cards=rows.map(r=>{
  const p=r.procedure!,actions=(r.actions||[]).filter(a=>Object.hasOwn(actionLabels,a));
  const primary=actions.find(a=>['BP_CONSENT','BP_DEFEND','BP_ACK','BP_VOTE','BP_CLOSE','BP_ENACT','BP_OPEN','BP_CLEARANCE'].includes(a));
  const button=(a:string)=>`<button type="button" data-procedure-action="${esc(a)}" aria-haspopup="dialog">${esc(actionLabels[a])}</button>`;
  const details=`<button type="button" data-procedure-detail="${esc(r.id)}" aria-haspopup="dialog">Histórico e detalhes</button>`;
  const next=primary?actionLabels[primary]:r.presentation?.nextActor?'Aguardar '+r.presentation.nextActor:'Consultar situação e condições';
  const effectLabel=p.enactment?.state==='ENACTED'?'Efetivado no cadastro':p.enactment?.state==='AUTOMATIC_VALIDATION_PENDING'?'Validação automática pendente':'Ainda não efetivado';
  const deadlineFact=p.deadline?stamp(p.deadline):(p.notice?.defenseUntil?'Defesa até '+stamp(p.notice.defenseUntil):'Sem prazo de votação');
  return `<article class="geapa-record geapa-board-card" data-procedure-card="${esc(r.id)}"><header class="geapa-record-head"><h3>${esc(r.title)}</h3>${statusBadge(stateLabels[p.state]||p.state,procTone(p.state))}</header>${detailFacts([['Interessado',r.presentation?.personName||String(p.target.personId||'Cargo vago')],['Gestão',r.presentation?.boardName||p.boardId],['Efeito',effectLabel],['Prazo',deadlineFact],['Próxima providência',next]])}<footer class="geapa-record-foot">${primary?button(primary):details}${actionDisclosure((primary?details:'')+actions.filter(a=>a!==primary).map(button).join(''))}</footer></article>`;
 });
 return `<section data-board-procedures><h2>Procedimentos</h2><div class="minute-toolbar">${v.procedureTypes?.length?'<button type="button" class="primary-button" data-procedure-new>Novo procedimento</button>':''}${actionDisclosure('<button type="button" data-procedure-recover>Consultar último envio</button>')}</div><div class="geapa-record-grid">${cards.join('')}</div><p role="status" data-procedure-result></p></section>`;
}
export function procedureDetail(r:ProcedureRecord,catalog?:ProcedureCatalog):string{
 const p=r.procedure;if(!p)return '';
 const names=new Map(p.electorate?.people.map(p=>[p.personId,p.name])||[]);
 const history=(catalog?.history||[]).flatMap(event=>{
  if(!event||typeof event!=='object'||!('recordId' in event)||event.recordId!==r.id)return [];
  const h=event as Record<string,unknown>;
  return [detailFacts([['Revisão',h.revision],['Responsável',h.actorPersonId],['Motivo',h.reason],['Data',typeof h.at==='number'?stamp(h.at):null],['Recibo',h.operationId]])];
 }).join('');
 const excludedIds=Array.isArray(r.presentation?.excludedFromVoting)?r.presentation!.excludedFromVoting!:(Array.isArray(p.electorate?.excludedPersonIds)?p.electorate!.excludedPersonIds!:[]);
 const quorumCount=typeof r.presentation?.quorumCount==='number'?r.presentation.quorumCount:(typeof p.electorate?.quorumCount==='number'?p.electorate.quorumCount:(p.electorate?.people.length||0));
 const eligibleVoters=typeof r.presentation?.eligibleVotersCount==='number'?r.presentation.eligibleVotersCount:(p.electorate?p.electorate.people.filter(x=>!excludedIds.includes(x.personId)).length:0);
 const quorumFacts:[string,string][]=p.electorate?[['Quórum da composição',String(quorumCount)],['Votantes habilitados',String(eligibleVoters)]]:[];
 const legacyNotice=r.presentation?.legacyRegimeNotice?`<p class="geapa-board-notice" role="note">${esc(r.presentation.legacyRegimeNotice)}</p>`:'';
 const advisoryNote=p.advisoryMetadata?.sharedPresidencyAdvisory?detailSection('Assessoria compartilhada da Presidência','<p>Apoia a Presidência e a Vice-Presidência, com designação presidencial. Esta estrutura não transfere poderes presidenciais.</p>'):'';
 const interventionNote=p.presidentialIntervention?detailSection('Intervenção presidencial registrada',detailFacts([['Autor',names.get(p.presidentialIntervention.actorPersonId)||p.presidentialIntervention.actorPersonId],['Data',stamp(p.presidentialIntervention.at)],['Justificativa',p.presidentialIntervention.reason]])):'';
 return legacyNotice+detailFacts([['Situação',stateLabels[p.state]||p.state],['Efetivação',stateLabels[p.enactment.state]||p.enactment.state],['Gestão',p.boardId],['Proponente',names.get(p.proposer)||p.proposer],['Abertura',stamp(p.openedAt)],['Prazo',isVotingProcedureType(p.type)?stamp(p.deadline):'Sem votação'],['Regra',p.rule==='UNANIMITY'?'Unanimidade de toda a composição':p.rule==='ABSOLUTE_MAJORITY'?'Maioria absoluta de toda a composição':p.rule],...quorumFacts,['Versão',String(p.contentVersion)]])+advisoryNote+interventionNote+(r.presentation?.regularEnrollment?.required?detailSection('Comprovação de matrícula regular (Agronomia)',renderRegularEnrollmentStatus(r.presentation.regularEnrollment)):'')+detailSection('Histórico do procedimento',history)+detailSection('Objeto e fundamento',`<p>${esc(p.object)}</p><p>${esc(p.basis)}</p>${p.reason?`<p>${esc(p.reason)}</p>`:''}`)+(p.exception?detailSection('Exceção individual',`<p>${Array.isArray(p.exception.articles)&&p.exception.articles.length===1&&p.exception.articles[0]==='ART_25'?'Regimento de 26/11/2026, art. 25.':'Regimento de 26/11/2026 (exceção individual de permanência; art. 25 / equivalência histórica).'}</p><p>${esc(p.exception.individualGrounds)}</p>`):'')+detailSection('Operação proposta',detailFacts(Object.entries(p.target).map(([k,v])=>[targetLabels[k]||k,formatTargetValue(k,v,catalog)])))+(isVotingProcedureType(p.type)?detailSection('Manifestações nominais',p.electorate?.people.map(person=>{const isExcluded=excludedIds.includes(person.personId),v=p.votes.find(v=>v.personId===person.personId);return detailFacts([['Diretor',person.name],['Vínculos',person.functions.map(f=>f.linkId).join(', ')],['Manifestação',isExcluded?'Impedido de votar (interessado); permanece no quórum':v?({YES:'Favorável',NO:'Contrário',ABSTAIN:'Abstenção'}[v.choice]||v.choice)+(v.justification?' · '+v.justification:''):'Sem manifestação'],['Data',isExcluded?'—':v?stamp(v.at):'—']]);}).join('')||'<p>Composição ainda não fixada para votação.</p>'):'')+(p.defense?detailSection('Manifestação do interessado',`<p class="geapa-preserve-lines">${esc(p.defense.statement)}</p>`):'')+(p.consent?detailSection('Aceite individual',`<p>${p.consent.accepted?'Aceitou':'Não aceitou'} · ${esc(stamp(p.consent.at))}${p.consent.justification?' · '+esc(p.consent.justification):''}</p>`):'')+(p.clearance?detailSection('Quitação e pendências',`<p>${esc(p.clearance.pendingDuties||'Sem pendências declaradas.')}</p><p>Nos termos do art. 27, §1º do Regimento (26/11/2026), a renúncia não exige aviso prévio e o registro de pendências não constitui veto ao desligamento voluntário.</p>`):'')+(p.notice?detailSection('Ciência e oportunidade de manifestação',detailFacts([['Disponibilização',stamp(p.notice.availableAt)],['Acesso autenticado',stamp(p.notice.access?.at??null)],['Ciência expressa',stamp(p.notice.acknowledgment?.at??null)],['Comunicação externa registrada',stamp(p.notice.externalEvidence?.recordedAt??null)],['Prazo de manifestação',stamp(p.notice.defenseUntil)]])+'<p>Acesso não é ciência; ciência não é concordância. Ausência de manifestação não constitui confissão, renúncia ou voto favorável.</p>'):'')+procedureDocumentsDetail(p.documents||[],catalog)+detailSection('Condições para efetivação',(p.enactment.blocks||[]).map(b=>`<p>${esc(blockLabels[b]||b)}</p>`).join('')||(p.enactment.state==='ENACTED'?'<p>Efeito confirmado no cadastro canônico; registro e recibo preservados.</p>':'<p>Não efetivada.</p>'))+(r.documentAvailable===true?'<button type="button" data-procedure-pdf>Baixar registro documental</button>':'')+`<div>${(r.actions||[]).map(a=>`<button type="button" data-procedure-action="${esc(a)}">${esc(actionLabels[a]||a)}</button>`).join('')}</div>`;
}

function documentChoices(v:ProcedureCatalog){return v.records.flatMap(r=>(r.attachments||[]).map(file=>({record:r,file,ref:{recordId:r.id,revision:r.revision,sha256:file.sha256}})));}
export function procedureDocumentReferences(v:ProcedureCatalog,indices:string[]):DocumentReference[]{
 const rows=documentChoices(v);if(indices.length>10||new Set(indices).size!==indices.length||indices.some(i=>!/^\d+$/.test(i)||!rows[Number(i)]))throw Error('Selecione até dez documentos disponíveis nesta consulta.');
 return indices.map(i=>({...rows[Number(i)]!.ref}));
}
export function procedureDocumentFields(v:ProcedureCatalog):string{
 const rows=documentChoices(v);return '<details class="geapa-subpanel"><summary>Anexos opcionais</summary><fieldset><legend>Arquivos de apoio</legend><p>Seleção opcional dos arquivos privados disponíveis nesta consulta. O Core revalida o acesso, a revisão e a integridade ao confirmar.</p>'+ (rows.length?rows.map((x,i)=>'<label><input type="checkbox" name="procedureDocument" value="'+i+'"> '+esc(x.record.title)+' · '+esc(x.file.name)+' · revisão '+x.record.revision+'</label>').join(''):'<p>Nenhum arquivo disponível neste recorte. Cadastre os documentos em Governança ou ajuste a consulta antes de abrir a proposta.</p>')+'</fieldset><button type="button" class="secondary-button" data-procedure-load-documents="1">Consultar arquivos de outros registros</button><p data-procedure-document-status role="status"></p></details>';
}
function procedureDocumentsDetail(refs:DocumentReference[],v?:ProcedureCatalog):string{
 if(!refs.length)return detailSection('Documentos complementares','<p>Nenhum documento associado.</p>');
 return detailSection('Documentos complementares',refs.map((ref,i)=>{const record=v?.records.find(r=>r.id===ref.recordId&&r.revision===ref.revision),file=record?.attachments?.find(f=>f.sha256===ref.sha256);return '<div data-procedure-source="'+i+'">'+(file?'<p>'+esc(record!.title)+'</p>'+filesDetail([file]):'<p>Referência preservada: '+esc(ref.recordId)+' · revisão '+ref.revision+'. Arquivo fora desta consulta ou com versão posterior; consulte o registro de origem.</p>')+'</div>';}).join(''));
}

const field=(name:string,label:string,type='text',required=true,extra='')=>`<label>${esc(label)}<input name="${name}" type="${type}" ${required?'required':''} ${type==='text'?'maxlength="2000"':''} ${extra}></label>`;
export function buildAttributionCheckboxes(scopeKey:string,attrCatalog:Record<string,AttributionOption[]>):string{
 const areaAttrs=attrCatalog[scopeKey]||DEFAULT_ATTRIBUTIONS.ADMINISTRACAO!;
 return `<legend>Atribuições da assessoria (opcional)</legend><p class="geapa-field-hint">Selecionar uma atribuição registra o escopo institucional, mas não concede permissões técnicas automaticamente.</p>${areaAttrs.map(a=>`<label><input type="checkbox" name="attributions" value="${esc(a.id)}"> ${esc(a.label)}${a.capability?' <small>(permissão delegável separadamente)</small>':' <small>(atribuição sem permissão técnica)</small>'}</label>`).join('')}`;
}
export function procedureFields(type:string,people:Person[],options:ProcedureCatalog['procedureOptions']={roles:[],responsibleFunctions:[]},boardId='',availableTypes?:string[]):string{
 const filtered=eligiblePeopleFor(type,people,boardId);
 const labels=disambiguateAdminOptions(filtered.map(p=>({id:p.personId,name:p.name,institutionalCode:p.institutionalCode??null})));
 const person=`<label>Pesquisar pessoa<input type="search" data-person-filter placeholder="Digite parte do nome ou código" autocomplete="off"></label><label>Pessoa<select name="personId" required><option value="">${filtered.length?'Selecione':'Nenhum candidato elegível'}</option>${filtered.map((p,i)=>`<option value="${esc(p.personId)}">${esc(labels[i])}</option>`).join('')}</select></label>`;
 const select=(name:string,label:string,rows:{id:string;label:string}[])=>'<label>'+esc(label)+'<select name="'+name+'" required><option value="">Selecione</option>'+rows.map(r=>'<option value="'+esc(r.id)+'">'+esc(r.label)+'</option>').join('')+'</select></label>';
 const responsible=(options?.responsibleFunctions||[]).filter(r=>!boardId||r.boardId===boardId);
 const ownResponsible=(options?.callerOwnResponsibleFunctions||responsible.filter(r=>!!options?.callerPersonId&&r.personId===options.callerPersonId)).filter(r=>!boardId||r.boardId===boardId);
 const otherResponsible=(options?.otherResponsibleFunctions||(options?.callerIsPresident===true?responsible.filter(r=>r.personId!==options?.callerPersonId):[])).filter(r=>!boardId||r.boardId===boardId);
 const fn='<label>Função atual<select name="functionId" required></select></label>',link='<label>Vínculo institucional<select name="linkId" required></select></label>';
 const attrCatalog=options?.attributionCatalogByArea||DEFAULT_ATTRIBUTIONS;
 const defaultScope=ownResponsible[0]?.scopeKey||responsible[0]?.scopeKey||'ADMINISTRACAO';
 const attrChecklist=`<fieldset data-attribution-list>${buildAttributionCheckboxes(defaultScope,attrCatalog)}</fieldset>`;
 const inlinePerms=`<section data-inline-permissions-section class="geapa-inline-permissions" hidden><fieldset><legend>Permissões delegáveis para esta nomeação (opcional)</legend><p class="geapa-field-hint">Nenhuma permissão é concedida automaticamente ao selecionar atribuições. Você pode concluir a nomeação sem permissões adicionais ou marcar explicitamente os acessos desejados.</p><div data-inline-permissions-list></div><p data-inline-permissions-status class="geapa-field-hint" role="status"></p></fieldset></section>`;
 if(type==='TEMPORARY_OFFICE')return '<p class="geapa-field-hint">Cargo diretivo temporário autônomo (Regimento de 26/11/2026, art. 21): exige unanimidade e será criado vago, sem ocupante fictício e sem concessão automática de permissões.</p>'+field('roleName','Denominação do cargo')+field('purpose','Finalidade')+field('duties','Atribuições gerais')+field('startDate','Início','date')+field('endDate','Término','date')+'<label><input name="advisoryAllowed" type="checkbox"> Permite equipe de assessoria</label><label><input name="freeDismissalAllowed" type="checkbox"> Autorizar dispensa administrativa (livre designação) neste ato de criação</label><p class="geapa-field-hint">Sem esta autorização expressa no ato de criação, o cargo temporário não admite dispensa administrativa sem rito disciplinar.</p>';
 if(type==='DIRECTOR_APPOINTMENT')return person+link+'<div data-enrollment-status aria-live="polite"></div>'+select('roleId','Cargo não eletivo',(options?.roles||[]).filter(r=>!r.boardId||r.boardId===boardId))+field('startDate','Início','date')+field('endDate','Término','date');
 if(type==='ADVISOR_APPOINTMENT'){
  let respHtml='';
  if(ownResponsible.length===1){
   const own=ownResponsible[0]!;
   const areaTxt=AREA_LABELS[own.scopeKey||'']||own.scopeKey||'própria';
   const areaLabel=own.roleKey==='PRESIDENTE'?'Presidência':('Diretoria '+areaTxt);
   respHtml=`<input type="hidden" name="responsibleFunctionId" value="${esc(own.id)}" data-own-resp-hidden data-scope-key="${esc(own.scopeKey||'')}" data-end-date="${esc(own.endDate||'')}"><div class="geapa-readonly-context" data-responsible-readonly><strong>Gestão · ${esc(areaLabel)}</strong><span>${own.roleKey==='PRESIDENTE'?'Assessoria compartilhada da Presidência (área própria)':'Área própria — responsável automático'}</span></div>`;
   if(options?.callerIsPresident===true&&otherResponsible.length>0){
    respHtml+=`<label class="geapa-check-row"><input type="checkbox" data-presidential-intervention-toggle> Intervenção presidencial excepcional em outra área</label><div data-other-responsible-wrap hidden><label>Diretor responsável (outra área)<select name="otherResponsibleFunctionId" disabled><option value="">Selecione a área</option>${otherResponsible.map(r=>`<option value="${esc(r.id)}" data-scope-key="${esc(r.scopeKey||'')}" data-end-date="${esc(r.endDate||'')}">${esc(r.label)}</option>`).join('')}</select></label></div>`;
   }
  }else if(options?.callerIsPresident===true&&otherResponsible.length>0&&!ownResponsible.length){
   respHtml=select('responsibleFunctionId','Diretor responsável',otherResponsible);
  }else{
   respHtml=select('responsibleFunctionId','Diretor responsável',ownResponsible.length?ownResponsible:responsible);
  }
  return person+link+respHtml+`<div data-date-limit-hint class="geapa-field-hint" aria-live="polite"></div>`+field('startDate','Início','date')+field('endDate','Término','date')+attrChecklist+inlinePerms+`<details class="geapa-subpanel"><summary>Personalizar finalidade e descrição (opcional)</summary>${field('purpose','Finalidade',undefined,false)}${field('duties','Descrição complementar',undefined,false)}</details>`;
 }
 if(type==='EXTEND_EXERCISE')return person+fn+'<div data-extension-summary class="geapa-extension-summary" aria-live="polite"></div>'+field('endDate','Novo término pretendido','date')+'<p data-extension-ordinary-hint class="geapa-field-hint" hidden>Prorrogação ordinária dentro do limite de 18 meses (Regimento de 26/11/2026, arts. 23 e 24). Exige concordância do interessado, sem votação.</p><div data-extension-extra-wrap hidden><label>Fundamentação da exceção individual<textarea name="individualGrounds" minlength="30" maxlength="4000"></textarea></label><p class="geapa-field-hint">Exigida somente porque o novo término excede o limite ordinário de 18 meses (Regimento de 26/11/2026, art. 25). O texto integrará o conteúdo submetido ao aceite e à maioria absoluta da Diretoria.</p></div>';
 if(type==='EXTRAORDINARY_EXTENSION')return person+fn+field('endDate','Novo término proposto','date')+'<label>Fundamentação da exceção individual<textarea name="individualGrounds" required minlength="30" maxlength="4000"></textarea></label><p class="geapa-field-hint">Explicite a necessidade individual de exceção ao limite de permanência (Regimento de 26/11/2026, art. 25). O texto integrará o conteúdo submetido ao aceite e à votação; não altera propostas já abertas.</p>';
 if(type==='ORDINARY_EXTENSION')return person+fn+field('endDate','Novo término proposto','date')+'<p class="geapa-field-hint">Prorrogação ordinária dentro do limite de 18 meses (Regimento de 26/11/2026, arts. 23 e 24). Exige concordância do interessado, sem votação.</p>';
 if(type==='DISCIPLINARY_PROCEDURE'){
  const allowed=availableTypes?DISCIPLINARY_TYPES.filter(t=>availableTypes.includes(t)):[...DISCIPLINARY_TYPES];
  const measureOpts=(allowed.length?allowed:[...DISCIPLINARY_TYPES]).map(id=>`<option value="${esc(id)}">${esc(DISCIPLINARY_LABELS[id]||id)}</option>`).join('');
  return `<label>Medida proposta<select name="disciplinaryMeasure" required>${measureOpts}</select></label>`+person+fn+field('grounds','Fundamentos e fatos')+field('defenseDeadline','Prazo de defesa (Cuiabá)','datetime-local')+`<div data-suspension-dates-wrap hidden>${field('suspensionStartDate','Início da suspensão','date',false)}${field('suspensionEndDate','Término da suspensão','date',false)}<p class="geapa-field-hint">A suspensão temporária preserva a titularidade do cargo durante o afastamento.</p></div>`+'<p class="geapa-field-hint">Rito disciplinar confidencial (Regimento de 26/11/2026, art. 27, §§3º e 4º): exige ciência distinta de acesso, oportunidade de defesa (>= 7 dias) e maioria absoluta. O interessado permanece no quórum e não vota.</p>';
 }
 if(type==='DIRECTOR_WARNING'||type==='DIRECTOR_DISMISSAL')return person+fn+field('grounds','Fundamentos e fatos')+field('defenseDeadline','Prazo de defesa (Cuiabá)','datetime-local')+'<p class="geapa-field-hint">Rito disciplinar (Regimento de 26/11/2026, art. 27, §§3º e 4º): exige ciência, oportunidade de defesa e maioria absoluta. O interessado permanece no quórum e não vota.</p>';
 if(type==='DIRECTOR_SUSPENSION')return person+fn+field('grounds','Fundamentos e fatos')+field('defenseDeadline','Prazo de defesa (Cuiabá)','datetime-local')+field('suspensionStartDate','Início da suspensão','date')+field('suspensionEndDate','Término da suspensão','date')+'<p class="geapa-field-hint">Rito disciplinar (Regimento de 26/11/2026, art. 27, §§3º e 4º): a suspensão temporária preserva a titularidade do cargo durante o afastamento e exclui o interessado apenas da votação.</p>';
 if(type==='ADMINISTRATIVE_DISMISSAL')return person+fn+field('endDate','Data de encerramento','date',true,`value="${todayCuiaba()}"`)+'<label>Motivo institucional<select name="reasonCode" required><option value="REORGANIZATION">Reorganização da Diretoria</option><option value="REPLACEMENT">Substituição na condução da área</option><option value="END_OF_NEED">Encerramento da necessidade institucional</option><option value="OTHER">Outro motivo especificado</option></select></label>'+field('reason','Detalhamento do motivo')+'<p class="geapa-field-hint">Dispensa administrativa (Regimento de 26/11/2026, art. 27, III e §2º): aplicável apenas a cargos de livre designação. Não substitui o rito disciplinar.</p>';
 if(type==='VOLUNTARY_EXIT')return person+fn+field('endDate','Data de efeito (opcional — hoje se omitida)','date',false)+'<label>Pendências para transição (opcional)<textarea name="pendingDuties" maxlength="4000"></textarea></label><p class="geapa-field-hint">A renúncia produz efeito imediato ou na data futura indicada, sem veto ou aprovação prévia (Regimento de 26/11/2026, art. 27, §1º). Você continua membro do GEAPA.</p>';
 return person+fn+field('endDate','Data de encerramento','date',true,`value="${todayCuiaba()}"`)+(type==='ADVISOR_END'?'<label>Motivo não disciplinar<select name="reason"><option value="VOLUNTARY_REQUEST">Solicitação do assessor</option><option value="ASSIGNMENT_COMPLETED">Conclusão das atribuições</option><option value="TEAM_REORGANIZATION">Reorganização da equipe</option><option value="RESPONSIBLE_DECISION">Decisão do responsável</option><option value="RESPONSIBILITY_ENDED">Encerramento da responsabilidade</option><option value="OTHER">Outro motivo</option></select></label><label data-reason-note-wrap hidden>Especifique o motivo<textarea name="reasonNote" minlength="5" maxlength="1500"></textarea></label><p class="geapa-field-hint">Encerra somente a assessoria e as delegações dependentes dela. O vínculo de membro é preservado.</p>':'');
}
export function mountProcedures(el:HTMLElement,v:ProcedureCatalog,reload:()=>Promise<void>,archive=false):()=>void{
 const area=document.createElement('div');area.innerHTML=procedureCards(v);if(!area.textContent)return ()=>{};el.append(area);
 let sources:ProcedureCatalog=v;
 type PendingGrant={capability:string;areaScopeKey:string;boardId:string;granteePersonId:string;granteeFunctionId:string;resource:string;expiresAt:number};
 let active=true,busy=false,dialog:HTMLElement|undefined,prepared:unknown,selected:ProcedureRecord|undefined;
 let permOptions:PermissionsReadOptions|null=null,permOptionsBoard='',pendingGrants:PendingGrant[]=[],selectedInlineGrants:Omit<PendingGrant,'granteeFunctionId'>[]=[],pendingEnactTarget:{id:string;revision:number;recordRevision:number}|null=null;
 let disposeDownloads:Array<()=>void>=[];
 const close=()=>{disposeDownloads.splice(0).forEach(f=>f());const d=dialog;dialog=undefined;prepared=undefined;pendingGrants=[];selectedInlineGrants=[];pendingEnactTarget=null;if(d){closeDetailDialog(d,true);d.remove();}};
 const open=(title:string,body:string,edit=false)=>{close();sources=v;const d=document.createElement('div');d.className='modal-backdrop';d.hidden=true;d.dataset.institutionalDialog='';if(edit)d.setAttribute('data-geapa-protect-draft','');d.innerHTML=`<section class="modal-panel geapa-board-panel" role="dialog" aria-modal="true" aria-labelledby="procedure-dialog-title"><header class="modal-topbar"><h2 id="procedure-dialog-title">${esc(title)}</h2><button type="button" data-admin-modal-close aria-label="Fechar">×</button></header>${body}<div role="status" aria-live="polite" data-procedure-feedback></div></section>`;document.body.append(d);dialog=d;openDetailDialog(d,()=>{if(busy)return;disposeDownloads.splice(0).forEach(f=>f());d.remove();if(dialog===d)dialog=undefined;});document.dispatchEvent(new CustomEvent('portal:institutional-dialog-opened'));};
 const clearFieldErrors=(form:HTMLFormElement)=>{form.querySelectorAll('.geapa-field-error').forEach(x=>x.remove());form.querySelectorAll('[aria-invalid]').forEach(x=>{x.removeAttribute('aria-invalid');x.removeAttribute('aria-describedby');});};
 const markFieldError=(control:HTMLElement|null,msg:string)=>{if(!control)return;const id='err-'+Math.random().toString(36).slice(2,9);control.setAttribute('aria-invalid','true');control.setAttribute('aria-describedby',id);const p=document.createElement('p');p.className='geapa-field-error';p.id=id;p.setAttribute('role','alert');p.textContent=msg;const host=control.closest('label')||control;host.insertAdjacentElement('afterend',p);};
 const executePendingGrants=async(feedback:HTMLElement|null)=>{
  const client=resolvePermissionsClientFromHost();
  if(!client||!pendingGrants.length){pendingGrants=[];close();await reload();return;}
  while(pendingGrants.length){
   const g=pendingGrants[0]!;
   const grantId='GR_'+crypto.randomUUID().replaceAll('-','').slice(0,24).toUpperCase();
   const prev=await client.preview({action:'GRANT_ISSUE',grantId,grantKind:'ADVISOR_DELEGATION',approvalRef:'APV_INLINE_APPOINTMENT',boardId:g.boardId,targetAreaScopeKey:g.areaScopeKey,scopeKeys:[g.areaScopeKey],granteePersonId:g.granteePersonId,granteeFunctionId:g.granteeFunctionId,capabilities:[g.capability],subdelegable:false,grantScopeMode:scopeModeForCapability(g.capability,g.resource),...(g.resource?{targets:{allowedResources:[g.resource],allowedPersons:[],allowedBoards:[g.boardId],targetScopeKeys:[g.areaScopeKey]}}:{}),expiresAt:g.expiresAt,singleUse:false,reason:'Delegação explícita selecionada durante a nomeação de assessoria.'});
   const res=await client.execute(prev.request);
   if(res.state!=='COMPLETED')throw Error('Concessão pendente: '+g.capability);
   pendingGrants.shift();
  }
  close();await reload();
 };
 const activeScopeForAdvisor=(form:HTMLFormElement)=>{
  const toggle=form.querySelector<HTMLInputElement>('[data-presidential-intervention-toggle]');
  if(toggle?.checked){
   const oth=form.querySelector<HTMLSelectElement>('[name="otherResponsibleFunctionId"]');
   const opt=oth?.selectedOptions?.[0];
   return {id:oth?.value||'',scopeKey:opt?.dataset.scopeKey||'',endDate:opt?.dataset.endDate||'',isIntervention:true};
  }
  const hid=form.querySelector<HTMLInputElement>('[data-own-resp-hidden]');
  if(hid)return {id:hid.value,scopeKey:hid.dataset.scopeKey||'',endDate:hid.dataset.endDate||'',isIntervention:false};
  const sel=form.querySelector<HTMLSelectElement>('[name="responsibleFunctionId"]');
  const meta=v.procedureOptions?.responsibleFunctions?.find(r=>r.id===sel?.value);
  const isInt=!!meta&&!!v.procedureOptions?.callerPersonId&&meta.personId!==v.procedureOptions.callerPersonId&&v.procedureOptions.callerIsPresident===true;
  return {id:sel?.value||'',scopeKey:meta?.scopeKey||'',endDate:meta?.endDate||'',isIntervention:isInt};
 };
 const renderInlinePermissions=(form:HTMLFormElement)=>{
  const sec=form.querySelector<HTMLElement>('[data-inline-permissions-section]');
  const list=form.querySelector<HTMLElement>('[data-inline-permissions-list]');
  const status=form.querySelector<HTMLElement>('[data-inline-permissions-status]');
  if(!sec||!list||!status)return;
  sec.hidden=false;
  const scope=activeScopeForAdvisor(form).scopeKey;
  if(!resolvePermissionsClientFromHost()){
   list.replaceChildren();
   status.textContent='Serviço de permissões não inicializado nesta sessão. Atualize a página ou conclua a nomeação sem permissões adicionais.';
   return;
  }
  if(!permOptions){
   list.replaceChildren();
   status.textContent='Consultando permissões delegáveis disponíveis para esta área…';
   return;
  }
  const caps=(permOptions.capabilities||[]).filter(c=>!scope||c.areaScopeKey===scope);
  if(!caps.length){
   list.replaceChildren();
   status.textContent='Nenhuma permissão delegável habilitada para esta área neste ambiente. A nomeação pode ser concluída sem permissões adicionais.';
   return;
  }
  status.textContent='';
  list.innerHTML=caps.map((cap,i)=>{
   const resList=(permOptions!.resources||[]).filter(r=>r.capability===cap.code&&(!scope||r.areaScopeKey===scope));
   const label=CAPABILITY_LABELS[cap.code]||cap.label;
   const needsExplicit=EXPLICIT_RESOURCE_CAPS.has(cap.code);
   const disabled=!cap.operationalTargetAvailable||(needsExplicit&&!resList.length);
   const disabledMsg=!cap.operationalTargetAvailable?(cap.unavailableReason||'controle fechado ou indisponível neste ambiente'):'nenhum recurso elegível disponível para seleção';
   const resSel=resList.length?`<label class="geapa-inline-res">Recurso específico${needsExplicit?' (obrigatório)':''}<select data-inline-perm-resource="${i}" ${disabled?'disabled':''}>${needsExplicit?'<option value="">Selecione o recurso</option>':'<option value="">Escopo vinculado à função</option>'}${resList.map(r=>`<option value="${esc(r.resource)}">${esc(r.title)}</option>`).join('')}</select></label>`:'';
   return `<div class="geapa-inline-perm-row"><label class="geapa-check-row"><input type="checkbox" data-inline-perm-check="${i}" data-cap="${esc(cap.code)}" data-scope="${esc(cap.areaScopeKey)}" ${disabled?'disabled':''}> <span>${esc(label)}${disabled?` <small>(${esc(disabledMsg)})</small>`:''}</span></label>${resSel}</div>`;
  }).join('');
 };
 const loadInlinePermissions=async(form:HTMLFormElement,boardId:string)=>{
  const client=resolvePermissionsClientFromHost();
  if(!client||!boardId){renderInlinePermissions(form);return;}
  if(permOptions&&permOptionsBoard===boardId){renderInlinePermissions(form);return;}
  try{
   permOptions=await client.read({view:'OPTIONS',boardId});
   permOptionsBoard=boardId;
  }catch(err){
   permOptions=null;
   const code=(err as {code?:string})?.code||'';
   const status=form.querySelector<HTMLElement>('[data-inline-permissions-status]');
   const msg=code==='AUTHORIZATION_DENIED'||code==='M13_AUTHZ_DENIED'
    ?'Sessão sem autorização para delegar permissões nesta área. A nomeação pode ser concluída sem permissões adicionais.'
    :code==='PILOT_DISABLED'
    ?'Controle de delegações fechado neste ambiente. A nomeação pode ser concluída normalmente sem permissões adicionais.'
    :'Não foi possível consultar delegações disponíveis neste ambiente. A nomeação pode ser concluída normalmente sem permissões adicionais.';
   if(status)status.textContent=msg;
   return;
  }
  if(active&&dialog&&form.isConnected)renderInlinePermissions(form);
 };
 const resolveEffectiveType=(form:HTMLFormElement)=>{
  const raw=(form.elements.namedItem('type') as HTMLSelectElement|null)?.value||'';
  if(raw==='DISCIPLINARY_PROCEDURE')return (form.elements.namedItem('disciplinaryMeasure') as HTMLSelectElement|null)?.value||'DIRECTOR_WARNING';
  if(raw==='EXTEND_EXERCISE'){
   const p=v.procedurePeople?.find(x=>x.personId===(form.elements.namedItem('personId') as HTMLSelectElement|null)?.value);
   const fnId=(form.elements.namedItem('functionId') as HTMLSelectElement|null)?.value||'';
   const fnMeta=p?.functions.find(f=>f.id===fnId);
   const endVal=(form.elements.namedItem('endDate') as HTMLInputElement|null)?.value||'';
   const avail=(v.procedureTypes||[]).map(t=>t.id);
   const cls=resolveExtensionModality(fnMeta?.extensionInfo||null,endVal,avail);
   return cls.modality==='ORDINARY_EXTENSION'||cls.modality==='EXTRAORDINARY_EXTENSION'?cls.modality:'BLOCKED';
  }
  return raw;
 };
 const call=async(phase:string,payload:unknown,chainEnact=false)=>{if(busy||!active)return;busy=true;const d=dialog,feedback=d?.querySelector<HTMLElement>('[data-procedure-feedback]')||area.querySelector<HTMLElement>('[data-procedure-result]');const controls=[...(d?.querySelectorAll<HTMLInputElement>('input,textarea,select,button')||[])].map(e=>({e,disabled:e.disabled}));controls.forEach(x=>x.e.disabled=true);d?.setAttribute('aria-busy','true');
  try{
   const api=(window as unknown as {PortalGeapaApi:{apiPost:(route:string,q:{payload:string})=>Promise<{ok:boolean;message?:string;data:{state?:string;operationId?:string;recordId?:string;revision?:number;recordRevision?:number;enactment?:{functionId?:string};request?:unknown;preview?:{value:string};contentBase64?:string;mime?:string;name?:string}}>}}).PortalGeapaApi;
   const r=await api.apiPost('/admin/gestao-institucional/governanca/editar',{payload:JSON.stringify({phase,payload})});
   if(!active)return;
   if(!r.ok)throw Error(r.message||'Não foi possível confirmar o procedimento.');
   if(phase==='document'){
    if(!r.data.contentBase64||r.data.mime!=='application/pdf')throw Error('Documento não confirmado.');
    const bytes=Uint8Array.from(atob(r.data.contentBase64),c=>c.charCodeAt(0)),url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'})),a=document.createElement('a');a.href=url;a.download=r.data.name||'Procedimento.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
    if(feedback)feedback.textContent='Documento conferido e disponibilizado.';
   }else if(phase==='preview'){
    prepared=r.data.request;
    const form=d?.querySelector<HTMLFormElement>('[data-procedure-form]');
    const typeVal=form?resolveEffectiveType(form):'';
    const isRetryEnact=Boolean(pendingEnactTarget&&!form);
    const confirmLabel=isRetryEnact?'Confirmar efetivação':(typeVal?(CONFIRM_LABELS[typeVal]||'Confirmar registro'):'Confirmar registro');
    const permSummary=selectedInlineGrants.length
     ?`<div class="geapa-preview-perms"><strong>Permissões delegáveis selecionadas (${selectedInlineGrants.length}):</strong><ul>${selectedInlineGrants.map(g=>`<li>${esc(CAPABILITY_LABELS[g.capability]||g.capability)}${g.resource?' · '+esc(g.resource):' · vínculo da função'}</li>`).join('')}</ul></div>`
     :(form&&(form.elements.namedItem('type') as HTMLSelectElement|null)?.value==='ADVISOR_APPOINTMENT'?'<p class="geapa-field-hint">Nenhuma permissão técnica adicional selecionada para esta nomeação.</p>':'');
    let advFactsHtml='';
    if(form&&typeVal==='ADVISOR_APPOINTMENT'){
     const fd=new FormData(form);
     const pid=String(fd.get('personId')||'');
     const pObj=v.procedurePeople?.find(x=>x.personId===pid);
     const activeResp=activeScopeForAdvisor(form);
     const attrsChosen=fd.getAll('attributions').map(String).filter(Boolean);
     const sDate=String(fd.get('startDate')||'');
     const eDate=String(fd.get('endDate')||'');
     advFactsHtml=detailFacts([
      ['Pessoa',pObj?.name||pid||'—'],
      ['Função',ADVISOR_ROLE_LABELS[activeResp.scopeKey]||'Assessor'],
      ['Período',(sDate?formatIsoDateBr(sDate):'—')+' até '+(eDate?formatIsoDateBr(eDate):'—')],
      ['Atribuições',formatAttributionList(attrsChosen,v.procedureOptions?.attributionCatalogByArea)]
     ])+'<p class="geapa-field-hint">Confirmação única pelo responsável: não exige votação, aceite do assessor nem aprovação da Presidência.</p>';
    }
    if(feedback)feedback.innerHTML=`<div class="geapa-preview-box">${advFactsHtml}<p class="geapa-preserve-lines">${esc(r.data.preview?.value||'Confira a operação.')}</p>${permSummary}<button type="button" class="primary-button" data-procedure-confirm ${chainEnact?'data-chain-enact="true"':''}>${esc(confirmLabel)}</button></div>`;
   }else if(r.data.state==='COMPLETED'){
    if(chainEnact&&r.data.recordId&&Number.isInteger(r.data.revision)&&Number.isInteger(r.data.recordRevision)){
     const ep=await api.apiPost('/admin/gestao-institucional/governanca/editar',{payload:JSON.stringify({phase:'preview',payload:{action:'BP_ENACT',id:r.data.recordId,expectedRevision:r.data.revision,expectedRecordRevision:r.data.recordRevision,reason:''}})});
     if(ep.ok&&ep.data?.request){
      const ex=await api.apiPost('/admin/gestao-institucional/governanca/editar',{payload:JSON.stringify({phase:'execute',payload:ep.data.request})});
      if(ex.ok&&ex.data?.state==='COMPLETED'){
       pendingEnactTarget=null;
      const enactedFn=ex.data.enactment?.functionId||'';
      const formStart=(d?.querySelector<HTMLInputElement>('[name="startDate"]')?.value||'');
      const isFuture=Boolean(formStart&&formStart>todayCuiaba());
      if(selectedInlineGrants.length&&enactedFn){
       pendingGrants=selectedInlineGrants.map(g=>({...g,granteeFunctionId:enactedFn}));
       selectedInlineGrants=[];
       try{await executePendingGrants(feedback);return;}
       catch(err){if(feedback)feedback.innerHTML=procedureRecoveryFeedback('A nomeação foi efetivada'+(isFuture?' com início futuro':' com início imediato')+', mas uma ou mais delegações falharam: '+(err instanceof Error?err.message:'erro na concessão'),undefined,true);return;}
      }
      if(isFuture&&feedback){feedback.innerHTML=`<div class="geapa-preview-box"><p>Nomeação efetivada com início futuro (${esc(formatIsoDateBr(formStart))}).</p><button type="button" class="primary-button" data-admin-modal-close>Concluir</button></div>`;await reload();return;}
      close();await reload();return;
      }
      pendingEnactTarget={id:r.data.recordId,revision:r.data.revision!,recordRevision:r.data.recordRevision!};
      if(feedback)feedback.innerHTML=procedureRecoveryFeedback('O ato foi registrado, mas a efetivação automática não foi concluída: '+(ex.message||'falha ao efetivar'),r.data.recordId);
      return;
     }
     pendingEnactTarget={id:r.data.recordId,revision:r.data.revision!,recordRevision:r.data.recordRevision!};
     if(feedback)feedback.innerHTML=procedureRecoveryFeedback('O ato foi registrado, mas a efetivação automática não foi concluída: '+(ep.message||'requisito pendente'),r.data.recordId);
     return;
    }
    if(pendingEnactTarget&&selectedInlineGrants.length){
     const enactedFn=r.data.enactment?.functionId||'';
     if(!enactedFn){
      pendingEnactTarget=null;
      if(feedback)feedback.innerHTML=procedureRecoveryFeedback('A nomeação foi efetivada, mas o identificador da função não foi retornado para aplicar as delegações selecionadas.');
      return;
     }
     pendingEnactTarget=null;
     pendingGrants=selectedInlineGrants.map(g=>({...g,granteeFunctionId:enactedFn}));
     selectedInlineGrants=[];
     try{await executePendingGrants(feedback);return;}
     catch(err){if(feedback)feedback.innerHTML=procedureRecoveryFeedback('A nomeação foi efetivada, mas uma ou mais delegações falharam: '+(err instanceof Error?err.message:'erro na concessão'),undefined,true);return;}
    }
    close();await reload();
   }else if(feedback)feedback.textContent='Resultado: '+(r.data.state||'desconhecido')+'. Consulte o último envio antes de repetir.';
  }catch(e){if(active&&feedback)feedback.innerHTML=procedureRecoveryFeedback(e instanceof Error?e.message:'Falha na operação.');prepared=undefined;}
  finally{busy=false;d?.removeAttribute('aria-busy');controls.forEach(x=>x.e.disabled=x.disabled);}
 };
 const compactProposal=(type:string)=>type==='EXTRAORDINARY_EXTENSION'&&v.procedureTypes?.find(t=>t.id===type)?.flowVersion===2;
 const syncDaysAndReason=()=>{
  const form=dialog?.querySelector<HTMLFormElement>('[data-procedure-form]');
  if(!form)return;
  const rawType=(form.elements.namedItem('type') as HTMLSelectElement).value;
  const effType=rawType==='DISCIPLINARY_PROCEDURE'?((form.elements.namedItem('disciplinaryMeasure') as HTMLSelectElement|null)?.value||'DIRECTOR_WARNING'):rawType==='EXTEND_EXERCISE'?resolveEffectiveType(form):rawType;
  const voting=effType!=='BLOCKED'&&isVotingProcedureType(effType);
  const daysWrap=form.querySelector<HTMLElement>('[data-voting-days-wrap]');
  const daysSel=form.elements.namedItem('days') as HTMLSelectElement|null;
  if(daysWrap)daysWrap.hidden=!voting;
  if(daysSel){
   daysSel.disabled=!voting;daysSel.required=voting;
   if(voting){
    const tMeta=v.procedureTypes?.find(t=>t.id===effType);
    const cur=daysSel.value;
    daysSel.innerHTML=(tMeta?.allowedDays||[7]).map(n=>`<option value="${n}">${n}</option>`).join('');
    if(cur&&[...daysSel.options].some(o=>o.value===cur))daysSel.value=cur;
   }
  }
  if(rawType==='DISCIPLINARY_PROCEDURE'){
   const isSusp=effType==='DIRECTOR_SUSPENSION';
   const suspWrap=form.querySelector<HTMLElement>('[data-suspension-dates-wrap]');
   if(suspWrap)suspWrap.hidden=!isSusp;
   form.querySelectorAll<HTMLInputElement>('[name="suspensionStartDate"],[name="suspensionEndDate"]').forEach(inp=>{inp.disabled=!isSusp;inp.required=isSusp;if(!isSusp)inp.value='';});
  }
  if(rawType==='EXTEND_EXERCISE'){
   const p=v.procedurePeople?.find(x=>x.personId===(form.elements.namedItem('personId') as HTMLSelectElement|null)?.value);
   const fnId=(form.elements.namedItem('functionId') as HTMLSelectElement|null)?.value||'';
   const fnMeta=p?.functions.find(f=>f.id===fnId);
   const endInput=form.elements.namedItem('endDate') as HTMLInputElement|null;
   const info=fnMeta?.extensionInfo||null;
   const summaryBox=form.querySelector<HTMLElement>('[data-extension-summary]');
   const ordHint=form.querySelector<HTMLElement>('[data-extension-ordinary-hint]');
   const extWrap=form.querySelector<HTMLElement>('[data-extension-extra-wrap]');
   const groundsEl=form.elements.namedItem('individualGrounds') as HTMLTextAreaElement|null;
   const avail=(v.procedureTypes||[]).map(t=>t.id);
   if(info&&endInput&&!endInput.value&&info.ordinaryCeilingDate&&info.currentEnd&&info.ordinaryCeilingDate>info.currentEnd){
    endInput.value=info.ordinaryCeilingDate;
   }
   const cls=resolveExtensionModality(info,endInput?.value||'',avail);
   const isExtra=cls.modality==='EXTRAORDINARY_EXTENSION';
   const isOrd=cls.modality==='ORDINARY_EXTENSION';
   if(ordHint)ordHint.hidden=!isOrd;
   if(extWrap)extWrap.hidden=!isExtra;
   if(groundsEl){groundsEl.disabled=!isExtra;groundsEl.required=isExtra;if(!isExtra)groundsEl.value='';}
   if(summaryBox){
    const spanTxt=(s:{months:number;residualDays:number}|null|undefined)=>s?`${s.months} mês(es)${s.residualDays?` e ${s.residualDays} dia(s)`:''}`:'—';
    const art43=info?.art43Applies?`<p class="geapa-field-hint">Transição do art. 43 identificada (${info.transitionalDays||0} dias): contabilizada separadamente da prorrogação individual.</p>`:'';
    summaryBox.innerHTML=fnMeta?detailFacts([
     ['Término atual',info?.currentEnd?formatIsoDateBr(info.currentEnd):(fnMeta.endDate?formatIsoDateBr(fnMeta.endDate):'—')],
     ['Término da gestão',info?.boardEnd?formatIsoDateBr(info.boardEnd):'—'],
     ['Saldo ordinário',info?.ordinaryRemaining?spanTxt(info.ordinaryRemaining):'Pendente de base'],
     ['Saldo extraordinário',info?.extraordinaryRemaining?spanTxt(info.extraordinaryRemaining):'Pendente de base'],
     ['Máximo ordinário',info?.ordinaryCeilingDate?formatIsoDateBr(info.ordinaryCeilingDate):'—'],
     ['Máximo extraordinário',info?.extraordinaryCeilingDate?formatIsoDateBr(info.extraordinaryCeilingDate):'—'],
     ['Modalidade determinada',cls.label]
    ])+`<p class="geapa-field-hint" data-extension-verdict="${esc(cls.modality)}">${esc(cls.message)}</p>${art43}`:'<p class="geapa-field-hint">Selecione a pessoa e a função para consultar os saldos e datas máximas.</p>';
   }
  }
  const isIntervention=rawType==='ADVISOR_APPOINTMENT'&&activeScopeForAdvisor(form).isIntervention;
  const reasonWrap=form.querySelector<HTMLElement>('[data-reason-wrap]');
  const reasonEl=form.elements.namedItem('reason') as HTMLTextAreaElement|null;
  if(reasonWrap)reasonWrap.hidden=!isIntervention;
  if(reasonEl){reasonEl.required=isIntervention;if(!isIntervention)reasonEl.value='';}
 };
 const setProposalMode=()=>{
  const form=dialog?.querySelector<HTMLFormElement>('[data-procedure-form]');
  if(!form)return;
  const compact=compactProposal((form.elements.namedItem('type') as HTMLSelectElement).value);
  const description=form.querySelector<HTMLFieldSetElement>('[data-proposal-description]');
  if(description){description.hidden=true;description.disabled=true;}
  const board=form.elements.namedItem('boardId') as HTMLSelectElement;
  if(board){board.disabled=compact;const lbl=board.closest('label');if(lbl)lbl.hidden=compact||v.boards.length<=1;}
  syncDaysAndReason();
 };
 const fillPerson=()=>{
  const form=dialog?.querySelector<HTMLFormElement>('[data-procedure-form]');
  const rawType=(form?.elements.namedItem('type') as HTMLSelectElement|null)?.value||'';
  const type=rawType==='EXTEND_EXERCISE'?'ORDINARY_EXTENSION':rawType==='DISCIPLINARY_PROCEDURE'?'DIRECTOR_WARNING':rawType;
  const boardId=(form?.elements.namedItem('boardId') as HTMLSelectElement|null)?.value||'';
  const p=v.procedurePeople?.find(p=>p.personId===dialog?.querySelector<HTMLSelectElement>('[name="personId"]')?.value);
  const links=p?eligibleLinksFor(type,p).map(l=>({id:l.id,label:linkTypeLabels[l.type]||l.type,endDate:l.endDate||null})):[];
  const fns=p?eligibleFunctionsFor(type,p,boardId).map(f=>({id:f.id,label:f.roleKey})):[];
  for(const [name,options]of [['linkId',links],['functionId',fns]] as const){
   const select=dialog?.querySelector<HTMLSelectElement>('[name="'+name+'"]');
   if(!select)continue;
   const prev=select.value;
   select.innerHTML='<option value="">Selecione</option>'+options.map(o=>`<option value="${esc(o.id)}">${esc(o.label)} · ${esc(o.id)}</option>`).join('');
   if(options.length===1)select.value=options[0]!.id;
   else if(prev&&options.some(o=>o.id===prev))select.value=prev;
  }
  const enrollBox=dialog?.querySelector<HTMLElement>('[data-enrollment-status]');
  if(enrollBox){
   enrollBox.innerHTML=['DIRECTOR_APPOINTMENT','TEMPORARY_OFFICE'].includes(type)&&p?.regularEnrollment?.required?renderRegularEnrollmentStatus(p.regularEnrollment):'';
  }
  if(rawType==='ADVISOR_APPOINTMENT'&&form){
   const startInput=form.querySelector<HTMLInputElement>('[name="startDate"]');
   if(startInput&&!startInput.value)startInput.value=todayCuiaba();
   const activeResp=activeScopeForAdvisor(form);
   const board=(v.procedureOptions?.boardsMeta||v.boards).find(b=>b.id===boardId);
   const chosenLink=links.find(l=>l.id===form.querySelector<HTMLSelectElement>('[name="linkId"]')?.value)||links[0];
   const limit=computeAdvisorSuggestedEndDate({responsibleEnd:activeResp.endDate||null,boardEnd:board?.endDate||null,linkEnd:chosenLink?.endDate||null});
   const endInput=form.querySelector<HTMLInputElement>('[name="endDate"]');
   const hint=form.querySelector<HTMLElement>('[data-date-limit-hint]');
   if(endInput&&limit.date&&(!endInput.value||endInput.dataset.autoSuggested==='true')){endInput.value=limit.date;endInput.dataset.autoSuggested='true';}
   if(hint)hint.textContent=limit.reason;
   void loadInlinePermissions(form,boardId);
  }
 };
 const loadDocuments=async(button:HTMLButtonElement)=>{
  const opened=dialog,page=Number(button.dataset.procedureLoadDocuments),status=button.parentElement?.querySelector('[data-procedure-document-status]');
  if(!opened||!status||opened.dataset.geapaSuspended==='true')return;
  button.disabled=true;
  try{
   const api=(window as unknown as {PortalGeapaApi:{apiGet:(path:string,params:object)=>Promise<{ok:boolean;message?:string;data:{validUntil:number;governance?:ProcedureCatalog&{pagination:{pages:number}}}}>}}).PortalGeapaApi;
   const result=await api.apiGet('/admin/gestao-institucional',{section:'governance',view:'instruments',instrument:'',query:'',visibility:'VISIBLE',page:1,governanceQuery:JSON.stringify({...emptyGovernanceQuery(),section:'archive',page})});
   if(!active||dialog!==opened||opened.dataset.geapaSuspended==='true')return;
   if(!result.ok||!(result.data?.validUntil>Date.now())||!result.data.governance)throw Error(result.message||'Consulta de arquivos indisponível.');
   const listing=result.data.governance,records=[...sources.records];
   const offset=documentChoices(sources).length;
   for(const r of listing.records)if(r.attachments?.length&&!records.some(prior=>prior.id===r.id))records.push(r);
   sources={...v,records};
   const choices=documentChoices(sources).slice(offset);
   for(const [i,x] of choices.entries())button.insertAdjacentHTML('beforebegin',`<label><input type="checkbox" name="procedureDocument" value="${offset+i}"> ${esc(x.record.title)} · ${esc(x.file.name)} · revisão ${x.record.revision}</label>`);
   status.textContent=choices.length+' arquivo(s) adicional(is) nesta página autorizada.';
   button.hidden=page>=listing.pagination.pages||page>=100;
   button.dataset.procedureLoadDocuments=String(page+1);button.textContent='Consultar próxima página de arquivos';
  }catch(error){if(active&&dialog===opened)status.textContent=error instanceof Error?error.message:'Consulta de arquivos indisponível.';}
  finally{button.disabled=false;}
 };
 const click=(e:MouseEvent)=>{if(!active||busy||!(e.target instanceof Element))return;const t=e.target;const documents=t.closest<HTMLButtonElement>('[data-procedure-load-documents]');if(documents){void loadDocuments(documents);return;}if(t.closest('[data-procedure-pdf]')&&selected){void call('document',{id:selected.id,revision:selected.revision});return;}if(t.closest('[data-procedure-recover]')){void call('status',{});return;}
  const retryEnact=t.closest<HTMLElement>('[data-procedure-retry-enact]');
  if(retryEnact?.dataset.procedureRetryEnact){
   const targetId=retryEnact.dataset.procedureRetryEnact;
   const rec=v.records.find(x=>x.id===targetId);
   const refTarget=rec?{id:rec.id,revision:v.revision,recordRevision:rec.revision}:(pendingEnactTarget?.id===targetId?pendingEnactTarget:null);
   if(refTarget)void call('preview',{action:'BP_ENACT',id:refTarget.id,expectedRevision:refTarget.revision,expectedRecordRevision:refTarget.recordRevision,reason:''});
   return;
  }
  if(t.closest('[data-procedure-retry-grants]')&&pendingGrants.length){
   const fb=dialog?.querySelector<HTMLElement>('[data-procedure-feedback]')||null;
   if(fb)fb.textContent='Retomando delegações pendentes…';
   void executePendingGrants(fb).catch(err=>{if(fb)fb.innerHTML=procedureRecoveryFeedback('Ainda há delegações pendentes: '+(err instanceof Error?err.message:'erro na concessão'),undefined,true);});
   return;
  }
  const confirmBtn=t.closest<HTMLElement>('[data-procedure-confirm]');
  if(confirmBtn&&prepared){void call('execute',prepared,confirmBtn.dataset.chainEnact==='true');return;}
  if(t.closest('[data-procedure-new]')&&v.procedureTypes?.length){
   selected=undefined;
   const initialBoard=v.boards[0]?.id||'';
   const rawFirst=v.procedureTypes[0]!.id;
   const initialType=(rawFirst==='ORDINARY_EXTENSION'||rawFirst==='EXTRAORDINARY_EXTENSION')?'EXTEND_EXERCISE':(DISCIPLINARY_TYPES as readonly string[]).includes(rawFirst)?'DISCIPLINARY_PROCEDURE':rawFirst;
   const availIds=v.procedureTypes.map(x=>x.id);
   open('Novo procedimento',`<form data-procedure-form novalidate><label>Tipo de procedimento<select name="type" required>${groupedProcedureOptions(v.procedureTypes,initialType)}</select></label><label>Gestão<select name="boardId">${v.boards.map(b=>`<option value="${esc(b.id)}">${esc(b.name)}</option>`).join('')}</select></label><fieldset data-proposal-description hidden disabled></fieldset><div data-reason-wrap hidden><label>Justificativa da intervenção presidencial<textarea name="reason" minlength="10" maxlength="1500"></textarea></label></div><div data-voting-days-wrap><label>Prazo de votação em dias<select name="days" required>${(v.procedureTypes[0]!.allowedDays||[7]).map(n=>`<option value="${n}">${n}</option>`).join('')}</select></label></div><div data-procedure-fields>${procedureFields(initialType,v.procedurePeople||[],v.procedureOptions,initialBoard,availIds)}</div>${procedureDocumentFields(v)}<p class="geapa-field-hint">A conferência não grava o ato. Autoridade, datas, vigências e permissões serão revalidadas pelo Core ao confirmar.</p><button type="submit" class="primary-button">Conferir</button></form>`,true);
   setProposalMode();fillPerson();syncDaysAndReason();return;
  }
  const card=t.closest<HTMLElement>('[data-procedure-card]');if(card)selected=v.records.find(r=>r.id===card.dataset.procedureCard);
  if(card&&(t.closest('[data-procedure-detail]')||!t.closest('button,details,a,input,select'))){if(selected){open(selected.title,procedureDetail(selected,v));for(const [i,ref]of (selected.procedure?.documents||[]).entries()){const record=v.records.find(r=>r.id===ref.recordId&&r.revision===ref.revision),file=record?.attachments?.find(f=>f.sha256===ref.sha256),root=dialog?.querySelector<HTMLElement>('[data-procedure-source="'+i+'"]');if(record&&file&&root)disposeDownloads.push(mountFileDownloads(root,{...record,attachments:[file]},async(phase,payload)=>{const api=(window as unknown as {PortalGeapaApi:{apiPost:(route:string,q:{payload:string})=>Promise<{ok:boolean;message?:string;data:unknown}>}}).PortalGeapaApi;const r=await api.apiPost('/admin/gestao-institucional/governanca/editar',{payload:JSON.stringify({phase,payload})});if(!r.ok)throw Error(r.message||'Não foi possível conferir o arquivo.');return r.data;}));}}return;}
  if(card&&t.closest('summary'))return;
  const action=t.closest<HTMLElement>('[data-procedure-action]')?.dataset.procedureAction;if(action&&Object.hasOwn(actionLabels,action)&&selected?.actions?.includes(action)){const p=selected.procedure!;const needsReason=actionRequiresManualReason(action);const body=action==='BP_NOTICE'?'<label>Recebimento comprovado (Cuiabá)<input type="datetime-local" name="receivedAt" required></label>'+procedureDocumentFields(v):action==='BP_ACK'?'<p>Confirmar ciência registra o recebimento desta versão. Não significa concordar com a proposta nem renunciar à manifestação.</p>':action==='BP_ACCESS'?'<p>Registra somente seu acesso autenticado ao conteúdo; não comprova ciência ou concordância.</p>':action==='BP_VOTE'?'<fieldset><legend>Escolha seu voto</legend><label><input type="radio" name="choice" value="YES" required> Favorável</label><label><input type="radio" name="choice" value="NO" required> Contrário</label><label><input type="radio" name="choice" value="ABSTAIN" required> Abstenção</label></fieldset><label>Justificativa (opcional)<textarea name="justification" maxlength="1500"></textarea></label>':action==='BP_CONSENT'?'<fieldset><legend>Sua resposta</legend><label><input type="radio" name="accepted" value="true" required> Aceito a prorrogação</label><label><input type="radio" name="accepted" value="false" required> Não aceito</label></fieldset><label>Observação (opcional)<textarea name="justification" maxlength="1500"></textarea></label>':action==='BP_DEFEND'?'<label>Manifestação<textarea name="statement" required maxlength="8000"></textarea></label>':action==='BP_CLEARANCE'?'<label>Pendências remanescentes (opcional)<textarea name="pendingDuties" maxlength="4000"></textarea></label>':'';open(actionLabels[action]||action,`<form data-procedure-action-form data-action="${esc(action)}">${body}<p>Versão ${p.contentVersion} · ${esc(p.title)}</p>${needsReason?'<label>Motivo do cancelamento<textarea name="reason" required minlength="10" maxlength="1500"></textarea></label>':''}<button type="submit" class="primary-button">Conferir</button></form>`,true);}
 };
 const submit=(e:SubmitEvent)=>{if(!active||busy||!(e.target instanceof HTMLFormElement))return;const form=e.target;if(!form.matches('[data-procedure-form],[data-procedure-action-form]'))return;e.preventDefault();clearFieldErrors(form);const f=new FormData(form),value=(k:string)=>String(f.get(k)||'').trim();
  if(form.matches('[data-procedure-form]')){
   let documents:DocumentReference[];try{documents=procedureDocumentReferences(sources,f.getAll('procedureDocument').map(String));}catch(error){const feedback=dialog?.querySelector('[data-procedure-feedback]');if(feedback)feedback.textContent=(error as Error).message;return;}
   const rawTypeVal=value('type'),boardVal=value('boardId');
   const typeVal=resolveEffectiveType(form);
   if(rawTypeVal==='EXTEND_EXERCISE'&&typeVal==='BLOCKED'){
    markFieldError(form.querySelector<HTMLElement>('[name="endDate"]'),form.querySelector<HTMLElement>('[data-extension-verdict]')?.textContent||'Selecione uma data válida dentro dos limites regimentais.');
    return;
   }
   let invalid=false;
   form.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>('[required]').forEach(el=>{
    if(el.disabled||el.closest('[hidden]'))return;
    if(!el.value.trim()){markFieldError(el,'Preencha este campo antes de conferir.');invalid=true;}
    else if(el.tagName==='TEXTAREA'&&(el as HTMLTextAreaElement).minLength>0&&el.value.trim().length<(el as HTMLTextAreaElement).minLength){markFieldError(el,`Informe ao menos ${(el as HTMLTextAreaElement).minLength} caracteres.`);invalid=true;}
   });
   if(invalid)return;
   const target:Record<string,string|number|boolean|string[]>={};
   form.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>('[data-procedure-fields] [name]:not([name="individualGrounds"]):not([name="attributions"]):not([name="disciplinaryMeasure"]):not([name="otherResponsibleFunctionId"])').forEach(i=>{
    if(i.disabled)return;
    if(i instanceof HTMLInputElement&&i.type==='checkbox'){target[i.name]=i.checked;return;}
    if(i.name==='defenseDeadline'){target[i.name]=Date.parse(i.value+':00-04:00');return;}
    const trimmed=i.value.trim();
    if(trimmed!==''||['endDate','reason','pendingDuties'].includes(i.name))target[i.name]=trimmed;
   });
   const attrs=f.getAll('attributions').map(String).filter(Boolean);
   selectedInlineGrants=[];
   if(typeVal==='ADVISOR_APPOINTMENT'){
    const activeResp=activeScopeForAdvisor(form);
    target.responsibleFunctionId=activeResp.id;
    if(activeResp.isIntervention&&value('reason').length<10){markFieldError(form.querySelector<HTMLElement>('[name="reason"]'),'Justifique a intervenção presidencial excepcional (mín. 10 caracteres).');return;}
    if(attrs.length)target.attributions=attrs;
    if(!target.purpose)delete target.purpose;if(!target.duties)delete target.duties;
    const endDateIso=String(target.endDate||'');
    const expMs=endDateIso?Date.parse(endDateIso+'T23:59:59-04:00'):Date.now()+30*86400000;
    let inlineMissingRes=false;
    form.querySelectorAll<HTMLInputElement>('[data-inline-perm-check]:checked').forEach(cb=>{
     const idx=cb.dataset.inlinePermCheck||'';
     const cap=cb.dataset.cap||'';
     const resSel=form.querySelector<HTMLSelectElement>(`[data-inline-perm-resource="${idx}"]`);
     const resVal=resSel?.value||'';
     if(EXPLICIT_RESOURCE_CAPS.has(cap)&&!resVal){
      markFieldError(resSel||cb,'Selecione um recurso específico para esta permissão antes de conferir.');
      inlineMissingRes=true;
      return;
     }
     selectedInlineGrants.push({capability:cap,areaScopeKey:cb.dataset.scope||activeResp.scopeKey,boardId:boardVal,granteePersonId:String(target.personId||''),resource:resVal,expiresAt:expMs});
    });
    if(inlineMissingRes){selectedInlineGrants=[];return;}
   }
   if(typeVal==='ADVISOR_END'&&target.reason!=='OTHER')delete target.reasonNote;
   const voting=isVotingProcedureType(typeVal);
   const proposal=compactProposal(typeVal)?{flowVersion:2,type:typeVal,target,individualGrounds:value('individualGrounds'),documents,days:Number(value('days'))}:{...(typeVal==='EXTRAORDINARY_EXTENSION'?{exception:{kind:'INDIVIDUAL_TENURE_EXCEPTION',articles:['ART_25'],individualGrounds:value('individualGrounds')}}:{}),type:typeVal,boardId:boardVal,target,documents,...(voting?{days:Number(value('days'))}:{})};
   const chainEnact=!voting&&!['ORDINARY_EXTENSION','EXTRAORDINARY_EXTENSION'].includes(typeVal)&&!isDisciplinaryClient(typeVal);
   void call('preview',{action:'BP_CREATE',id:'',expectedRevision:v.revision,expectedRecordRevision:0,reason:value('reason'),proposal},chainEnact);
  }else if(selected){
   let noticeDocuments:DocumentReference[]=[];if(form.dataset.action==='BP_NOTICE'){try{noticeDocuments=procedureDocumentReferences(sources,f.getAll('procedureDocument').map(String));}catch(error){const feedback=dialog?.querySelector('[data-procedure-feedback]');if(feedback)feedback.textContent=(error as Error).message;return;}}
   const action=form.dataset.action!,p=selected.procedure!,just=value('justification');
   const extra=action==='BP_NOTICE'?{contentHash:p.contentHash,receivedAt:Date.parse(value('receivedAt')+':00-04:00'),documents:noticeDocuments}:['BP_ACCESS','BP_ACK'].includes(action)?{contentHash:p.contentHash}:action==='BP_VOTE'?{choice:value('choice'),contentHash:p.contentHash,...(just?{justification:just}:{})}:action==='BP_CONSENT'?{accepted:value('accepted')==='true',contentHash:p.contentHash,...(just?{justification:just}:{})}:action==='BP_DEFEND'?{statement:value('statement'),contentHash:p.contentHash}:action==='BP_CLEARANCE'?{pendingDuties:value('pendingDuties')}:{};
   void call('preview',{action,id:selected.id,expectedRevision:v.revision,expectedRecordRevision:selected.revision,reason:value('reason'),...extra});
  }
 };
 const isDisciplinaryClient=(t:string)=>['DIRECTOR_WARNING','DIRECTOR_SUSPENSION','DIRECTOR_DISMISSAL'].includes(t);
 const input=(e:Event)=>{
  if(!(e.target instanceof Element)||!e.target.closest('[data-procedure-form],[data-procedure-action-form]'))return;
  if(e.target.matches('[data-person-filter]')){
   const q=(e.target as HTMLInputElement).value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
   const sel=dialog?.querySelector<HTMLSelectElement>('[name="personId"]');
   if(sel)for(const opt of sel.options){if(!opt.value)continue;const norm=opt.text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();opt.hidden=Boolean(q&&!norm.includes(q));}
   return;
  }
  prepared=undefined;dialog?.querySelector('[data-procedure-feedback]')?.replaceChildren();
  const form=dialog?.querySelector<HTMLFormElement>('[data-procedure-form]');
  if(form&&(e.target.matches('[aria-invalid]')||e.target.closest('label'))){clearFieldErrors(form);}
  if(e.type==='change'&&(e.target.matches('[name="type"]')||e.target.matches('[name="boardId"]'))){
   const typeVal=(form?.elements.namedItem('type') as HTMLSelectElement|null)?.value||'',boardVal=(form?.elements.namedItem('boardId') as HTMLSelectElement|null)?.value||'',fields=dialog?.querySelector('[data-procedure-fields]');
   selectedInlineGrants=[];
   if(e.target.matches('[name="type"]')){
    form?.querySelectorAll<HTMLInputElement>('input[name="procedureDocument"]').forEach(cb=>{cb.checked=false;});
    const days=dialog?.querySelector<HTMLSelectElement>('[name="days"]'),type=v.procedureTypes?.find(t=>t.id===typeVal);
    if(days)days.innerHTML=(type?.allowedDays||[7]).map(n=>`<option value="${n}">${n}</option>`).join('');
   }
   setProposalMode();
   if(fields)fields.innerHTML=procedureFields(typeVal,v.procedurePeople||[],v.procedureOptions,boardVal,(v.procedureTypes||[]).map(t=>t.id));
   fillPerson();syncDaysAndReason();
  }
  if(e.type==='change'&&e.target.matches('[data-presidential-intervention-toggle]')&&form){
   const chk=(e.target as HTMLInputElement).checked;
   const wrap=form.querySelector<HTMLElement>('[data-other-responsible-wrap]');
   const oth=form.querySelector<HTMLSelectElement>('[name="otherResponsibleFunctionId"]');
   if(wrap)wrap.hidden=!chk;
   if(oth){oth.disabled=!chk;oth.required=chk;if(!chk)oth.value='';}
   const attrBox=form.querySelector<HTMLFieldSetElement>('[data-attribution-list]');
   if(attrBox)attrBox.innerHTML=buildAttributionCheckboxes(activeScopeForAdvisor(form).scopeKey||'ADMINISTRACAO',v.procedureOptions?.attributionCatalogByArea||DEFAULT_ATTRIBUTIONS);
   renderInlinePermissions(form);
   fillPerson();syncDaysAndReason();
  }
  if(e.type==='change'&&(e.target.matches('[name="otherResponsibleFunctionId"]')||e.target.matches('[name="responsibleFunctionId"]'))&&form){
   const attrBox=form.querySelector<HTMLFieldSetElement>('[data-attribution-list]');
   if(attrBox)attrBox.innerHTML=buildAttributionCheckboxes(activeScopeForAdvisor(form).scopeKey||'ADMINISTRACAO',v.procedureOptions?.attributionCatalogByArea||DEFAULT_ATTRIBUTIONS);
   renderInlinePermissions(form);
   fillPerson();syncDaysAndReason();
  }
  if(e.type==='change'&&e.target.matches('[name="reason"]')){
   const noteWrap=dialog?.querySelector<HTMLElement>('[data-reason-note-wrap]');
   const noteEl=dialog?.querySelector<HTMLTextAreaElement>('[name="reasonNote"]');
   const isOther=(e.target as HTMLSelectElement).value==='OTHER';
   if(noteWrap)noteWrap.hidden=!isOther;
   if(noteEl){noteEl.required=isOther;if(!isOther)noteEl.value='';}
  }
  if(e.target.matches('[name="endDate"]')){delete (e.target as HTMLInputElement).dataset.autoSuggested;}
  if(e.type==='change'&&(e.target.matches('[name="personId"]')||e.target.matches('[name="linkId"]')||e.target.matches('[name="functionId"]')||e.target.matches('[name="disciplinaryMeasure"]')||e.target.matches('[name="endDate"]'))){
   if(e.target.matches('[name="personId"]')||e.target.matches('[name="linkId"]'))fillPerson();
   syncDaysAndReason();
  }
 };
 document.addEventListener('click',click);document.addEventListener('submit',submit);document.addEventListener('input',input);document.addEventListener('change',input);
 const context=archive?undefined:pendingContext;if(!archive)pendingContext=undefined;
 if(context&&procedureContextAllowed(v,context)){queueMicrotask(()=>{if(!active)return;area.querySelector<HTMLButtonElement>('[data-procedure-new]')?.click();const form=dialog?.querySelector<HTMLFormElement>('[data-procedure-form]');if(!form)return;const mapType=(context.type==='ORDINARY_EXTENSION'||context.type==='EXTRAORDINARY_EXTENSION')?'EXTEND_EXERCISE':(DISCIPLINARY_TYPES as readonly string[]).includes(context.type)?'DISCIPLINARY_PROCEDURE':context.type;const typeSel=form.elements.namedItem('type') as HTMLSelectElement|null;if(typeSel){typeSel.value=mapType;typeSel.dispatchEvent(new Event('change',{bubbles:true}));}for(const key of ['boardId','personId','functionId','roleId'] as const){const val=context[key],ctrl=form.elements.namedItem(key) as HTMLSelectElement|null;if(ctrl&&val){ctrl.value=val;if(['boardId','personId'].includes(key))ctrl.dispatchEvent(new Event('change',{bubbles:true}));}}if(context.responsibleFunctionId){const toggle=form.querySelector<HTMLInputElement>('[data-presidential-intervention-toggle]');if(context.presidentialIntervention&&toggle){toggle.checked=true;toggle.dispatchEvent(new Event('change',{bubbles:true}));const oth=form.querySelector<HTMLSelectElement>('[name="otherResponsibleFunctionId"]');if(oth){oth.value=context.responsibleFunctionId;oth.dispatchEvent(new Event('change',{bubbles:true}));}}else{const sel=form.querySelector<HTMLSelectElement>('[name="responsibleFunctionId"]');if(sel&&sel.tagName==='SELECT'){sel.value=context.responsibleFunctionId;sel.dispatchEvent(new Event('change',{bubbles:true}));}}}if(mapType==='DISCIPLINARY_PROCEDURE'&&(DISCIPLINARY_TYPES as readonly string[]).includes(context.type)){const ms=form.querySelector<HTMLSelectElement>('[name="disciplinaryMeasure"]');if(ms){ms.value=context.type;ms.dispatchEvent(new Event('change',{bubbles:true}));}}syncDaysAndReason();});}
 return ()=>{active=false;close();area.remove();document.removeEventListener('click',click);document.removeEventListener('submit',submit);document.removeEventListener('input',input);document.removeEventListener('change',input);};
}
