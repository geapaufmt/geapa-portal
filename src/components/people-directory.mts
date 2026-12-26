import {mountAccountBinding} from './account-binding.mjs';
import {esc,icon,statusBadge,statusToneFor,formatDatePtBr,card,fact,callout,skeleton,detailHeader,detailSection,detailFacts,techDetails} from './design-system.mjs';
import {type TenurePresentation,tenureCard,institutionalLinks} from './institutional-tenure.mjs';
export type PersonRelation={id:string;type:string;label:string;startDate:string|null;endDate:string|null};
export type PersonFunction={id?:string;roleKey:string;group?:string;boardId?:string;boardName?:string;startDate:string;endDate:string|null;responsibleDirectorName?:string|null};
export type PersonEvent={id:string;type:string;effectiveDate:string;endDate?:string|null;linkId?:string};
export type AcademicPeriodEvaluation={schemaVersion:'academic-semester-evaluation-v1';personId:string;referenceDate:string;referencePeriod:string|null;referenceSemesterId:string|null;applicableSemester:number|null;applicableSemesterLabel:string|null;origin:string;originLabel:string;entrySemester:string|null;entrySemesterSource:string|null;reviewStatus:string;hasPendingContestation:boolean;decisionReference:string|null;electoralHoldRecommended:boolean;needsAdministrativeVerification:boolean;isRegularEnrollmentProof:false;electoralSufficiencyNote:string};
export type AcademicSummary={course?:{id?:string;name?:string|null;shortName?:string|null;institution?:string|null;institutionId?:string|null;academicIdLabel?:string|null;campus?:string|null;academicUnit?:string|null}|null;institutionEntrySemester?:string|null;academicIdLabel?:string|null;currentAcademicPeriod?:{periodNumber:number;label:string;referenceSemester:string;referenceDate?:string;origin?:string;originLabel?:string;reviewStatus?:string;hasPendingContestation?:boolean;decisionReference?:string|null;needsAdministrativeVerification?:boolean;isRegularEnrollmentProof?:false}|null;academicPeriodEvaluation?:AcademicPeriodEvaluation|null};
export type RgaDetail={schemaVersion:'people-rga-detail-v1';idPessoa:string;institutionalCode?:string|null;rga:string|null;rgaPurged?:boolean;academicIdLabel?:string|null;purpose:string;allowedPurposes?:string[];legalBasis?:string;notice?:string};
export type RgaAvailabilityStatus='AVAILABLE'|'DISABLED'|'UNAVAILABLE';
export type RgaErrorKind='denied'|'transient'|'validation'|'rate_limit';
export type RgaPanelState={status:'idle'|'loading'|'ready'|'error';message?:string;errorKind?:RgaErrorKind;availabilityStatus?:RgaAvailabilityStatus|null;data?:RgaDetail;purpose?:string;justification?:string;academicIdLabel?:string};
export type DirectoryPerson={idPessoa:string;displayLabel:string;givenNames?:string;familyNames?:string|null;everydayName?:string;nickname?:string;institutionalCode?:string;preferredName?:string;entryDate?:string|null;state?:string;categories?:string[];functions?:PersonFunction[];relations?:PersonRelation[];history?:{links:{id:string;type:string;startDate:string;endDate:string|null}[];functions:PersonFunction[];events?:PersonEvent[]};presentation?:TenurePresentation;academicSummary?:AcademicSummary|null;rgaConsultationAvailable?:boolean;rgaConsultationStatus?:RgaAvailabilityStatus;privateFieldsAvailable?:boolean};
export type DemographicsAccessView={disclosed?:boolean;requiresAdministrativePurpose?:boolean;hasBirthDate?:boolean;hasNaturalness?:boolean;hasSex?:boolean;declinedComplementary?:string[];notice?:string};
export type CadastralDetail={schemaVersion:'people-cadastral-detail-v1';idPessoa:string;institutionalCode?:string|null;purpose?:string;legalBasis?:string;authorizedFields:string[];allowedRevealPurposes?:string[];canRevealCpf:boolean;cpfRevealed:boolean;demographicsDisclosed?:boolean;demographicsAccess?:DemographicsAccessView;fields:Record<string,unknown>};
export type CadastralPanelState={status:'idle'|'loading'|'ready'|'error';message?:string;data?:CadastralDetail;revealedVisible?:boolean;demographicsIncluded?:boolean;demographicsPending?:boolean;purpose?:string;demographicsPurpose?:string;cpfPending?:boolean;rgaConsultationAvailable?:boolean;rgaConsultationStatus?:RgaAvailabilityStatus|null;academicIdLabel?:string};
const labels:Record<string,string>={MEMBER:'Membros',EGRESS:'Egressos',ACADEMIC:'Colaboradores acadêmicos',EXTERNAL:'Participantes externos',UNCLASSIFIED:'Relação a conferir',MEMBRO_EFETIVO:'Membro efetivo',MEMBRO_INGRESSANTE:'Membro ingressante',MEMBRO_EM_ESPERA:'Membro em espera',SUSPENSO:'Suspenso',DESLIGADO:'Desligado',EGRESSO:'Egresso',SEM_VINCULO:'Sem vínculo de membro vigente',PRESIDENTE:'Presidente',VICE_PRESIDENTE:'Vice-Presidente',DIRETOR_ADMINISTRATIVO:'Diretoria Administrativa',DIRETOR_RECURSOS_HUMANOS:'Diretoria de Recursos Humanos',DIRETOR_FINANCEIRO:'Diretoria Financeira',TESOUREIRO:'Diretoria Financeira',DIRETOR_COMUNICACAO:'Diretoria de Comunicação',DIRETOR_EXTENSAO:'Diretoria de Extensão',DIRETOR_EVENTOS:'Diretoria de Eventos',DIRETOR_TEMPORARIO:'Diretor Temporário',SECRETARIO_EXECUTIVO:'Secretaria Executiva',SECRETARIO_GERAL:'Secretaria Geral',CONSELHEIRO_CONSULTIVO:'Conselho Consultivo',ASSESSOR_ADMINISTRATIVO_1:'Assessoria Administrativa',ASSESSOR_ADMINISTRATIVO_2:'Assessoria Administrativa II',ASSESSOR_COMUNICACAO_1:'Assessoria de Comunicação I',ASSESSOR_COMUNICACAO_2:'Assessoria de Comunicação II',ASSESSOR_EVENTOS_1:'Assessoria de Eventos',ASSESSOR_EXTENSAO_1:'Assessoria de Extensão',ASSESSOR_FINANCEIRO_1:'Assessoria Financeira',COORDINATOR:'Coordenação',ACADEMIC_COLLABORATOR:'Colaboração acadêmica',EXTERNAL_PARTICIPANT:'Participação externa',PROFESSOR:'Professor',ADVISOR:'Orientador',SPEAKER:'Palestrante',INGRESSO:'Ingresso',EFETIVACAO:'Efetivação',ESPERA:'Colocação em espera',SUSPENSAO:'Suspensão',DESLIGAMENTO:'Desligamento',RETORNO:'Retorno ao grupo',RETIFICACAO:'Retificação cadastral'};
const CADASTRAL_PURPOSES:readonly [string,string][]=[['CIVIL_IDENTITY_VERIFICATION','Conferência de identidade civil'],['CADASTRAL_REGULARIZATION','Regularização cadastral'],['DUPLICATE_VERIFICATION','Verificação de duplicidade'],['INGRESS_PROCEDURES','Procedimentos de ingresso'],['TENURE_MANAGEMENT','Gestão de vínculos'],['DOCUMENT_AND_CERTIFICATE_ISSUANCE','Emissão de documentos e certificados']];
const RGA_PURPOSES:readonly [string,string][]=[['ACADEMIC_ACTIVITY_REGISTRATION','Inscrição ou registro em atividade acadêmica'],['EXTENSION_OR_EVENT_CERTIFICATION','Certificação de extensão ou evento'],['INSTITUTIONAL_ACADEMIC_VERIFICATION','Verificação acadêmica institucional'],['ADMINISTRATIVE_OR_HR_DUTY','Atribuição administrativa ou de RH']];
const MISSING_FIELD_LABELS:Record<string,string>={givenNames:'Nome(s)',cpf:'CPF',rga:'RGA',courseId:'Curso',entrySemester:'Semestre de ingresso',phone:'Telefone/WhatsApp',contactEmail:'E-mail de contato',sex:'Sexo',birthDate:'Data de nascimento',birthplace:'Naturalidade',countryCode:'País de origem',city:'Cidade',stateCode:'UF'};
const BINDING_STATUS_LABELS:Record<string,string>={VINCULADA:'Conta Google vinculada',NAO_VINCULADA:'Sem conta vinculada',REVOGADA:'Vínculo de conta revogado'};
const PHONE_STATUS_LABELS:Record<string,string>={CONFIRMED:'Confirmado',HISTORICAL_UNCONFIRMED:'Histórico (aguardando confirmação)',MISSING:'Não cadastrado'};
export const personLabel=(value:string)=>labels[value]||value.replaceAll('_',' ');
const date=(v:string|null|undefined)=>formatDatePtBr(v??null,'Não informado');
export function peopleCards(items:DirectoryPerson[]):string {
 return '<div class="geapa-record-grid">'+items.map(p=>card({id:p.idPessoa,displayId:p.institutionalCode||'Código em regularização',title:p.displayLabel,titleAttribute:'data-admin-member-detail',headHtml:p.state?statusBadge(personLabel(p.state),statusToneFor(p.state,'tenure')):'',factsHtml:fact('Relações',(p.categories||[]).map(personLabel).join(' · ')||'Não classificadas')+(p.functions?.length?fact('Funções',p.functions.map(f=>personLabel(f.roleKey)).join(' · ')):''),footerHtml:'<button type="button" class="secondary-button compact-button" data-admin-member-detail="'+esc(p.idPessoa)+'">Ver pessoa</button>'})).join('')+'</div>';
}
const DEFAULT_ACAD_LABEL='Código de identificação acadêmica';
const REVIEW_LABELS:Record<string,string>={NONE:'Sem contestação',PENDING_CONTESTATION:'Contestação pendente',APPROVED_OVERRIDE:'Corrigido por contestação deferida',REJECTED:'Contestação indeferida'};
export function renderRgaPanel(state:RgaPanelState):string {
 const acadLabel=state?.data?.academicIdLabel||state?.academicIdLabel||DEFAULT_ACAD_LABEL;
 const purpose=state?.purpose||'ACADEMIC_ACTIVITY_REGISTRATION';
 const justification=state?.justification||'';
 const form=`<div class="geapa-cadastral-cpf-row"><label>Finalidade institucional<select name="rgaPurpose" data-rga-purpose>${RGA_PURPOSES.map(([k,l])=>`<option value="${esc(k)}"${k===purpose?' selected':''}>${esc(l)}</option>`).join('')}</select></label><label>Justificativa objetiva (mín. 10 caracteres, sem CPF)<input type="text" name="rgaJustification" data-rga-justification minlength="10" maxlength="240" value="${esc(justification)}" placeholder="Ex.: Emissão de certificado de extensão"></label><button type="button" class="secondary-button compact-button" data-rga-consult${state?.status==='loading'?' disabled':''}>${icon('key',16)} ${state?.status==='loading'?'Consultando…':'Consultar '+esc(acadLabel)}</button></div>`;
 if(state?.status==='ready'&&state.data){
  const display=state.data.rgaPurged?'Descartado (RET-03)':(state.data.rga||'Não cadastrado');
  return detailFacts([[acadLabel+' (consulta auditada)',display]])+`<div class="geapa-cadastral-cpf-row"><button type="button" class="secondary-button compact-button" data-rga-hide>${icon('lock',16)} Ocultar código</button></div><p class="geapa-detail-note">${icon('shield',15)} ${esc(state.data.notice||'Consulta pontual registrada em auditoria sem retenção local no navegador.')}</p>`;
 }
 const errTitle=state?.errorKind==='transient'
  ?'Falha temporária na consulta'
  :state?.errorKind==='rate_limit'
   ?'Limite temporário de consultas atingido'
   :state?.errorKind==='validation'
    ?'Dados incompletos ou inválidos'
    :state?.errorKind==='denied'
     ?'Consulta não autorizada'
     :'Consulta indisponível no momento';
 const errTone: 'pending' | 'unauthorized' | 'unavailable' = state?.errorKind==='validation'?'pending':state?.errorKind==='denied'?'unauthorized':'unavailable';
 const err=state?.status==='error'?callout({tone:errTone,title:errTitle,message:state.message||'Não foi possível consultar o código acadêmico.',role:'alert'}):'';
 return `<p class="geapa-detail-note">${icon('shield',15)} ${esc(acadLabel)} permanece oculto por padrão no Diretório Interno (Política Interna v2.2, Art. 10, § 3º). Informe finalidade e justificativa para consulta pontual auditada.</p>${err}${form}`;
}
export function renderCadastralPanel(state:CadastralPanelState):string {
 if(!state||state.status==='idle')return '<p class="geapa-detail-note">Selecione esta aba para consultar os dados cadastrais autorizados.</p>';
 if(state.status==='loading')return skeleton(4)+'<p role="status">Consultando dados cadastrais autorizados…</p>';
 if(state.status==='error')return callout({tone:'unavailable',title:'Falha temporária de consulta',message:state.message||'Não foi possível consultar os dados cadastrais.',role:'alert',actionHtml:'<button type="button" class="secondary-button" data-cadastral-retry>Tentar novamente</button>'});
 const d=state.data;
 if(!d||d.schemaVersion!=='people-cadastral-detail-v1')return callout({tone:'info',title:'Informação não disponível',message:'Nenhum dado cadastral autorizado disponível nesta consulta.',role:'status'});
 const authSet=new Set(Array.isArray(d.authorizedFields)?d.authorizedFields:[]);
 const fields=d.fields||{};
 const row=(label:string,key:string,format?:(v:unknown)=>string)=>{
  if(!authSet.has(key))return `<div><dt>${esc(label)}</dt><dd><span class="geapa-field-state">Não autorizado</span></dd></div>`;
  if(!Object.hasOwn(fields,key))return `<div><dt>${esc(label)}</dt><dd><span class="geapa-field-state">Não disponível</span></dd></div>`;
  const val=fields[key];
  if(val===null||val===undefined||val==='')return `<div><dt>${esc(label)}</dt><dd><span class="geapa-field-state">Não cadastrado</span></dd></div>`;
  return `<div><dt>${esc(label)}</dt><dd>${esc(format?format(val):String(val))}</dd></div>`;
 };
 const courseObj=fields.course&&typeof fields.course==='object'?fields.course as {id?:string;name?:string;shortName?:string;institution?:string;campus?:string;academicUnit?:string;academicIdLabel?:string}:null;
 const acadLabel=(typeof courseObj?.academicIdLabel==='string'&&courseObj.academicIdLabel.trim())?courseObj.academicIdLabel.trim():((typeof state.academicIdLabel==='string'&&state.academicIdLabel.trim())?state.academicIdLabel.trim():DEFAULT_ACAD_LABEL);
 const rgaRowHtml=authSet.has('rga')
  ?row(acadLabel,'rga')
  :(state.rgaConsultationAvailable===true
    ?`<div><dt>${esc(acadLabel)}</dt><dd><span class="geapa-field-state">Disponível mediante consulta específica</span><div class="geapa-cadastral-cpf-row"><button type="button" class="secondary-button compact-button" data-cadastral-goto-rga>${icon('key',16)} Consultar código acadêmico</button></div></dd></div>`
    :(state.rgaConsultationStatus==='DISABLED'
      ?`<div><dt>${esc(acadLabel)}</dt><dd><span class="geapa-field-state">Consulta ao código acadêmico ainda indisponível</span></dd></div>`
      :`<div><dt>${esc(acadLabel)}</dt><dd><span class="geapa-field-state">Não incluído nesta ficha</span></dd></div>`));
 const academicRefHtml=authSet.has('academicReference')?row('Referência acadêmica','academicReference'):'';
 const courseHtml=authSet.has('course')
  ? (fields.course===null||fields.course===undefined||fields.course===''
    ? row('Instituição de ensino','course')+row('Campus','course')+row('Curso','course')+row('Unidade acadêmica','course')
    : [
        ['Instituição de ensino',courseObj?.institution],
        ['Campus',courseObj?.campus],
        ['Curso',courseObj?.name||courseObj?.shortName||courseObj?.id||(typeof fields.course==='string'?fields.course:null)],
        ['Unidade acadêmica',courseObj?.academicUnit]
      ].map(([lbl,val])=>`<div><dt>${esc(lbl!)}</dt><dd>${val?esc(String(val)):'<span class="geapa-field-state">Não cadastrado</span>'}</dd></div>`).join(''))
  : row('Curso','course');
 const comp=fields.profileCompleteness as {complete?:boolean;status?:string;essentialMissing?:string[];complementaryMissing?:string[];missingFields?:string[]}|null|undefined;
 const completenessHtml=row('Preenchimento cadastral','profileCompleteness',()=>{
  if(!comp||typeof comp!=='object')return 'Não disponível';
  if(comp.status==='COMPLETE'||comp.complete)return 'Cadastro completo';
  if(comp.status==='VALID_COMPLEMENTARY_PENDING'){
   const cm=(comp.complementaryMissing||[]).map(k=>MISSING_FIELD_LABELS[k]||k).join(', ');
   return cm?`Cadastro válido (complementares pendentes: ${cm})`:'Cadastro válido (complementares pendentes)';
  }
  const em=(comp.essentialMissing||comp.missingFields||[]).map(k=>MISSING_FIELD_LABELS[k]||k).join(', ');
  return em?`Pendências essenciais (${em})`:'Incompleto';
 });
 const bindingHtml=row('Conta vinculada','accountBindingStatus',(v:unknown)=>BINDING_STATUS_LABELS[String(v)]||String(v));
 const allowedReveal=(d as {allowedRevealPurposes?:string[]}).allowedRevealPurposes;
 const purposeOptions=Array.isArray(allowedReveal)&&allowedReveal.length
  ?CADASTRAL_PURPOSES.filter(([k])=>allowedReveal.includes(k))
  :CADASTRAL_PURPOSES.slice(0,5);
 const selectedPurpose=purposeOptions.some(([k])=>k===state.purpose)?state.purpose!:(purposeOptions[0]?.[0]||'CIVIL_IDENTITY_VERIFICATION');
 const revealedCpf=d.cpfRevealed&&state.revealedVisible===true&&typeof fields.cpf==='string'?fields.cpf:null;
 let cpfBlock='';
 if(revealedCpf){
  cpfBlock=`<div><dt>CPF</dt><dd><strong>${esc(revealedCpf)}</strong></dd></div><div class="geapa-cadastral-cpf-row"><button type="button" class="secondary-button" data-cadastral-hide-cpf>${icon('lock',16)} Ocultar CPF</button></div>`;
 }else{
  const cpfRow=d.cpfRevealed&&fields.cpf===null
   ?'<div><dt>CPF</dt><dd><span class="geapa-field-state">Não cadastrado</span></dd></div>'
   :row('CPF','cpfMasked');
  const action=d.canRevealCpf
   ?`<div class="geapa-cadastral-cpf-row"><label>Finalidade institucional<select name="purpose" data-cadastral-purpose>${purposeOptions.map(([k,l])=>`<option value="${esc(k)}"${k===selectedPurpose?' selected':''}>${esc(l)}</option>`).join('')}</select></label><button type="button" class="primary-button" data-cadastral-reveal-cpf${state.cpfPending?' disabled':''}>${icon('key',16)} ${state.cpfPending?'Consultando…':'Visualizar CPF'}</button></div>`
   :'';
  cpfBlock=cpfRow+action;
 }
 const nat=(v:any)=>{
  if(!v||typeof v!=='object')return 'Não cadastrado';
  if(v.label)return String(v.label);
  const parts=[v.municipalityName||v.city,v.stateCode||v.subdivisionName,v.countryCode].filter(Boolean);
  return parts.length?parts.join(' · '):'Não cadastrado';
 };
 const indAuth=(v:any)=>{
  if(!v||typeof v!=='object'||typeof v.optionalCommunications!=='boolean')return 'Não cadastrado';
  return v.optionalCommunications?'Comunicações opcionais autorizadas':'Comunicações opcionais não autorizadas';
 };
 const demoAccess=d.demographicsAccess;
 const hasAnyDemoAuth=authSet.has('birthDate')||authSet.has('naturalness')||authSet.has('sex');
 const demoDisclosed=demoAccess?demoAccess.disclosed===true:(d.demographicsDisclosed===true||Boolean(fields.birthDate)||Boolean(fields.naturalness)||Boolean(fields.sex));
 const declinedList=Array.isArray(demoAccess?.declinedComplementary)?demoAccess!.declinedComplementary!:Array.isArray((fields.profileCompleteness as {declinedComplementary?:string[]}|undefined)?.declinedComplementary)?(fields.profileCompleteness as {declinedComplementary:string[]}).declinedComplementary:[];
 const declinedSet=new Set(declinedList);
 const demoPurposes=purposeOptions;
 const selectedDemoPurpose=demoPurposes.some(([k])=>k===state.demographicsPurpose)?state.demographicsPurpose!:(demoPurposes.some(([k])=>k==='CADASTRAL_REGULARIZATION')?'CADASTRAL_REGULARIZATION':(demoPurposes[0]?.[0]||'CIVIL_IDENTITY_VERIFICATION'));
 const demoRow=(label:string,key:string,declKey:string,format?:(v:unknown)=>string)=>{
  if(!authSet.has(key))return `<div><dt>${esc(label)}</dt><dd><span class="geapa-field-state">Não autorizado</span></dd></div>`;
  if(!demoDisclosed&&demoAccess?.requiresAdministrativePurpose){
   return `<div><dt>${esc(label)}</dt><dd><span class="geapa-field-state">${declinedSet.has(declKey)?'Optou por não informar':'Oculto até declaração de finalidade'}</span></dd></div>`;
  }
  const val=fields[key];
  if((val===null||val===undefined||val==='')&&declinedSet.has(declKey)){
   return `<div><dt>${esc(label)}</dt><dd><span class="geapa-field-state">Optou por não informar</span></dd></div>`;
  }
  return row(label,key,format);
 };
 const demoActionHtml=hasAnyDemoAuth&&demoAccess?.requiresAdministrativePurpose
  ? (demoDisclosed
    ? `<div class="geapa-cadastral-cpf-row"><button type="button" class="secondary-button" data-cadastral-hide-demographics>${icon('lock',16)} Ocultar dados demográficos</button></div>`
    : `<div class="geapa-cadastral-cpf-row"><label>Finalidade para dados demográficos<select name="demographicsPurpose" data-cadastral-demographics-purpose>${demoPurposes.map(([k,l])=>`<option value="${esc(k)}"${k===selectedDemoPurpose?' selected':''}>${esc(l)}</option>`).join('')}</select></label><button type="button" class="secondary-button" data-cadastral-reveal-demographics${state.demographicsPending?' disabled':''}>${icon('eye',16)} ${state.demographicsPending?'Consultando…':'Consultar dados demográficos'}</button></div>`)
  : '';
 const civilItems=cpfBlock+demoRow('Data de nascimento','birthDate','birthDate',(v:unknown)=>formatDatePtBr(String(v),'Não informado'))+demoRow('Naturalidade','naturalness','birthplace',nat)+demoRow('Sexo','sex','sex',(v:unknown)=>personLabel(String(v)))+demoActionHtml+row('Autorizações individuais','individualAuthorizations',indAuth);
 const idNamesHtml=authSet.has('givenNames')
  ?row('Nome(s)','givenNames')+row('Sobrenome(s)','familyNames',(v:unknown)=>v===null?'Não possui (monônimo)':String(v))+row('Nome completo','displayName')
  :row('Nome completo','displayName');
 const socialNickHtml=(authSet.has('socialName')?row('Nome social','socialName'):'')+(authSet.has('nickname')?row('Apelido','nickname'):'');
 const entrySemHtml=authSet.has('entrySemester')?row('Semestre de ingresso','entrySemester'):'';
 const phoneStatusHtml=authSet.has('phoneConfirmationStatus')?row('Confirmação do telefone','phoneConfirmationStatus',(v:unknown)=>PHONE_STATUS_LABELS[String(v)]||String(v)):'';
 return detailSection('Identificação acadêmica',`<dl class="geapa-detail-facts">${idNamesHtml+socialNickHtml+row('Nome de preferência','preferredName')+rgaRowHtml+courseHtml+entrySemHtml+academicRefHtml}</dl>`)
  +detailSection('Contato',`<dl class="geapa-detail-facts">${row('E-mail cadastrado','contactEmail')+row('Telefone','phone')+phoneStatusHtml}</dl>`)
  +detailSection('Situação cadastral e vínculo de conta',`<dl class="geapa-detail-facts">${completenessHtml+bindingHtml}</dl>`)
  +detailSection('Identificação civil restrita',`<dl class="geapa-detail-facts">${civilItems}</dl>`)
  +`<p class="geapa-detail-note">${icon('shield',15)} Consulta individual sob demanda (Regimento Interno, art. 20; LGPD). Registro automático de acesso sem retenção local no navegador.</p>`;
}
export function peopleDetail(p:DirectoryPerson):string {
 const hasPres=p.presentation?.schemaVersion==='member-tenure-presentation-v1';
 const view=hasPres?p.presentation!:null;
 const current=view?view.tenures.filter(t=>t.status==='CURRENT'):[];
 const previous=view?view.tenures.filter(t=>t.status==='ENDED'):[];
 const other=view?view.tenures.filter(t=>!['CURRENT','ENDED'].includes(t.status)):[];
 const section=(title:string,rows:typeof current)=>rows.length?detailSection(title,rows.map(t=>tenureCard(t,personLabel,{hideTechnicalIds:true})).join('')):'';

 const linkIds=[...new Set([...(view?.links||[]).map(l=>l.id),...(p.history?.links||[]).map(l=>l.id)].filter(Boolean))];
 const fnIds=[...new Set([
  ...(view?.tenures||[]).flatMap(t=>[t.id,...t.segments.map(s=>s.idVigencia)]),
  ...(p.history?.functions||[]).map(f=>f.id||'')
 ].filter(Boolean))];
 const techRows:[string,unknown][]=[
  ['Identificador da pessoa',p.idPessoa],
  ...(p.institutionalCode?[['Código GEAPA',p.institutionalCode] as [string,string]]:[]),
  ...(linkIds.length?[['Vínculos',linkIds.join(', ')] as [string,string]]:[]),
  ...(fnIds.length?[['Funções e vigências',fnIds.join(', ')] as [string,string]]:[])
 ];
 const refTech=techDetails('Referências técnicas',techRows);

 const rawEvents=p.history?.events||[];
 const allLinks=(view?.links||p.history?.links||[]) as {id:string;type:string;startDate:string;endDate:string|null;status?:string;state?:string|null}[];
 const derivedEntry=p.entryDate
  ||rawEvents.filter(e=>e.type==='INGRESSO').map(e=>e.effectiveDate).sort()[0]
  ||allLinks.map(l=>l.startDate).filter(Boolean).sort()[0]
  ||null;
 const currentLinkRows=hasPres&&view!.links?.length?view!.links.filter(l=>l.status==='CURRENT'):[];
 const hasHistoryAccess=hasPres||Boolean(p.history);
 const showPrefName=typeof p.preferredName==='string'&&p.preferredName.trim()&&p.preferredName.trim()!==p.displayLabel.trim();
 const categorySummary=(p.categories||[]).map(personLabel).join(' · ')||null;
 const summaryFacts=detailFacts([
  ...(p.givenNames?[['Nome(s)',p.givenNames] as [string,string],...(Object.hasOwn(p,'familyNames')?[['Sobrenome(s)',p.familyNames||'Não possui (monônimo)'] as [string,string]]:[])]:[]),
  ...(p.nickname?[['Apelido',p.nickname] as [string,string]]:[]),
  ...(showPrefName?[['Nome de preferência',p.preferredName!.trim()] as [string,string]]:[]),
  ...(categorySummary?[['Categoria',categorySummary] as [string,string]]:[]),
  ['Situação atual',p.state?personLabel(p.state):null],
  ...(hasHistoryAccess||Boolean(derivedEntry)?[['Data de ingresso no GEAPA',derivedEntry?formatDatePtBr(derivedEntry,'Não informada'):'Não informada'] as [string,string]]:[]),
  ...(!currentLinkRows.length&&p.state?[['Vínculo atual',personLabel(p.state)] as [string,string]]:[])
 ]);

 const relations=(p.relations||[]).map(r=>detailFacts([
  ['Relação',r.label||personLabel(r.type)],
  ...(r.startDate?[['Início documentado',date(r.startDate)] as [string,string]]:[]),
  ...(r.endDate?[['Término documentado',date(r.endDate)] as [string,string]]:[])
 ])).join('');

 const currentFunctionsHtml=hasPres
  ?section('Funções atuais',current)
  :((p.functions||[]).length
   ?detailSection('Funções atuais',(p.functions||[]).map(f=>detailFacts([
     ['Função',personLabel(f.roleKey)],
     ['Início',date(f.startDate)],
     ['Término documentado',date(f.endDate)],
     ...(f.responsibleDirectorName?[['Diretor responsável',f.responsibleDirectorName] as [string,string]]:[])
    ])).join(''))
   :'');

 const currentLinksHtml=currentLinkRows.length
  ?detailSection('Vínculo atual',institutionalLinks(currentLinkRows,personLabel,{hideTechnicalIds:true}))
  :'';

 const academic=p.academicSummary;
 const acadEval=academic?.academicPeriodEvaluation||null;
 const acadLabel=academic?.academicIdLabel||academic?.course?.academicIdLabel||DEFAULT_ACAD_LABEL;
 const reviewStatus=acadEval?.reviewStatus??academic?.currentAcademicPeriod?.reviewStatus??null;
 const rgaOverviewHtml=p.rgaConsultationAvailable===true
  ?`<div data-person-rga-root>${renderRgaPanel({status:'idle',academicIdLabel:acadLabel})}</div>`
  :(p.rgaConsultationStatus==='DISABLED'
    ?`<p class="geapa-detail-note" data-person-rga-disabled>${icon('shield',15)} Consulta ao código acadêmico ainda indisponível.</p>`
    :'');
 const academicHtml=academic
  ?detailSection('Informações acadêmicas (Diretório Interno)',detailFacts([
    ['Instituição de ensino',academic.course?.institution||'Não informado'],
    ['Câmpus',academic.course?.campus||'Não informado'],
    ['Curso',academic.course?.name||academic.course?.shortName||'Não informado'],
    ...(academic.course?.academicUnit?[['Unidade acadêmica',academic.course.academicUnit] as [string,string]]:[]),
    ['Semestre de ingresso na instituição',academic.institutionEntrySemester||'Não informado'],
    ['Semestre letivo de referência',academic.currentAcademicPeriod?.referenceSemester||acadEval?.referencePeriod||'Não disponível'],
    ['Semestre aplicável',academic.currentAcademicPeriod?.label||acadEval?.applicableSemesterLabel||'Base insuficiente — conferência recomendada'],
    ...(acadEval?.originLabel||academic.currentAcademicPeriod?.originLabel?[['Origem do cálculo',acadEval?.originLabel||academic.currentAcademicPeriod?.originLabel||'Não disponível'] as [string,string]]:[]),
    ...(reviewStatus&&reviewStatus!=='NONE'?[['Situação da revisão',REVIEW_LABELS[reviewStatus]||reviewStatus] as [string,string]]:[]),
    ...(p.entryDate?[['Data de entrada no GEAPA',date(p.entryDate)] as [string,string]]:[])
   ])+`<p class="geapa-detail-note">${esc(acadEval?.electoralSufficiencyNote||'Estimativa ou progressão cadastral não comprova matrícula regular; a suficiência eleitoral depende do critério admitido pela Diretoria (Regimento Interno, art. 28, § 8º).')}</p>`+rgaOverviewHtml)
  :(rgaOverviewHtml?detailSection('Consulta controlada — '+acadLabel,rgaOverviewHtml):'');

 const overviewHtml=
  detailSection('Situação institucional',summaryFacts)
  +academicHtml
  +currentLinksHtml
  +currentFunctionsHtml
  +(relations?detailSection('Relações institucionais',relations):(!hasPres?'<p class="geapa-detail-note">Nenhuma relação complementar disponível nesta consulta.</p>':''))
  +refTech
  +(!p.privateFieldsAvailable?'<p class="geapa-detail-note">Dados cadastrais privados e documentos dependem de autorização cadastral específica vigente.</p>':'');

 const showCadastral=p.privateFieldsAvailable===true;
 const tabsHtml=`<div class="geapa-module-tabs geapa-person-tabs" role="tablist" aria-label="Seções da pessoa"><button type="button" id="geapa-person-tab-overview" role="tab" aria-selected="true" aria-controls="geapa-person-panel-overview" data-person-tab="overview" tabindex="0">Visão geral</button>${showCadastral?'<button type="button" id="geapa-person-tab-cadastral" role="tab" aria-selected="false" aria-controls="geapa-person-panel-cadastral" data-person-tab="cadastral" tabindex="-1">Dados cadastrais</button>':''}<button type="button" id="geapa-person-tab-history" role="tab" aria-selected="false" aria-controls="geapa-person-panel-history" data-person-tab="history" tabindex="-1">Histórico</button></div>`;

 type TrajectoryItem={sortDate:string;kind:string;html:string};
 const trajectory:TrajectoryItem[]=[];
 const ingressoDates=new Set(rawEvents.filter(e=>e.type==='INGRESSO').map(e=>e.effectiveDate));
 for(const ev of rawEvents){
  trajectory.push({
   sortDate:ev.effectiveDate,
   kind:'E_'+ev.id,
   html:detailFacts([['Evento institucional',personLabel(ev.type)],['Data',date(ev.effectiveDate)],...(ev.endDate?[['Término previsto/documentado',date(ev.endDate)] as [string,string]]:[])])
  });
 }
 for(const lk of allLinks){
  if(ingressoDates.has(lk.startDate)&&!lk.endDate&&allLinks.length===1)continue;
  trajectory.push({
   sortDate:lk.startDate,
   kind:'L_'+lk.id,
   html:detailFacts([['Vínculo institucional',personLabel(lk.type)],['Início',date(lk.startDate)],...(lk.endDate?[['Término',date(lk.endDate)] as [string,string]]:[])])
  });
 }
 trajectory.sort((a,b)=>b.sortDate.localeCompare(a.sortDate)||a.kind.localeCompare(b.kind));

 const endedOrOtherFunctionsHtml=hasPres
  ?(section('Exercícios previstos ou sem vigência atual',other)+section('Funções e exercícios anteriores',previous))
  :((p.history?.functions||[]).length
   ?detailSection('Funções registradas',(p.history!.functions).map(f=>detailFacts([
     ['Função',personLabel(f.roleKey)],
     ...(f.boardName?[['Gestão',f.boardName] as [string,string]]:[]),
     ['Início',date(f.startDate)],
     ['Término',date(f.endDate)],
     ...(f.responsibleDirectorName?[['Diretor responsável',f.responsibleDirectorName] as [string,string]]:[])
    ])).join(''))
   :'');

 const historyHtml=!hasHistoryAccess
  ?'<p class="geapa-detail-note">Histórico institucional não autorizado nesta consulta.</p>'
  :(detailSection('Trajetória de ingresso e vínculos',trajectory.map(t=>t.html).join(''))+endedOrOtherFunctionsHtml)
   ||'<p class="geapa-detail-note">Nenhum acontecimento ou exercício histórico registrado para esta pessoa.</p>';

 const leadStatuses=hasPres?[...(p.state?[personLabel(p.state)]:[]),...(p.categories||[]).map(personLabel)]:(p.categories||[]).map(personLabel);
 return detailHeader(p.institutionalCode||'Código em regularização',leadStatuses)+tabsHtml
  +`<div id="geapa-person-panel-overview" role="tabpanel" aria-labelledby="geapa-person-tab-overview" data-person-panel="overview">${overviewHtml}<div data-person-overview-extras></div></div>`
  +(showCadastral?`<div id="geapa-person-panel-cadastral" role="tabpanel" aria-labelledby="geapa-person-tab-cadastral" data-person-panel="cadastral" hidden><div data-person-cadastral-root>${renderCadastralPanel({status:'idle'})}</div></div>`:'')
  +`<div id="geapa-person-panel-history" role="tabpanel" aria-labelledby="geapa-person-tab-history" data-person-panel="history" hidden>${historyHtml}</div>`;
}
export function peopleFilters(values:Record<string,string>,options:{states?:string[];roles?:string[]}):string {
 const select=(name:string,label:string,rows:string[])=>'<label><span>'+esc(label)+'</span><select name="'+name+'"><option value="">'+(name==='category'?'Todas as pessoas':'Todos')+'</option>'+rows.map(v=>'<option value="'+esc(v)+'"'+(values[name]===v?' selected':'')+'>'+esc(personLabel(v))+'</option>').join('')+'</select></label>';
 return select('category','Categoria',['MEMBER','EGRESS','ACADEMIC','EXTERNAL','UNCLASSIFIED'])+select('state','Situação',options.states||[])+select('role','Função',options.roles||[]);
}
declare global {interface Window {PortalPeople: {cards:typeof peopleCards;detail:typeof peopleDetail;filters:typeof peopleFilters;accounts:typeof mountAccountBinding;cadastral:typeof renderCadastralPanel;rga:typeof renderRgaPanel};}}
if(typeof window!=='undefined')window.PortalPeople={cards:peopleCards,detail:peopleDetail,filters:peopleFilters,accounts:mountAccountBinding,cadastral:renderCadastralPanel,rga:renderRgaPanel};
