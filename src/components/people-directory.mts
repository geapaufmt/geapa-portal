import {mountAccountBinding} from './account-binding.mjs';
import {esc,icon,statusBadge,statusToneFor,formatDatePtBr,card,fact,callout,skeleton,detailHeader,detailSection,detailFacts,techDetails} from './design-system.mjs';
import {type TenurePresentation,tenureCard,institutionalLinks} from './institutional-tenure.mjs';
export type PersonRelation={id:string;type:string;label:string;startDate:string|null;endDate:string|null};
export type PersonFunction={roleKey:string;group?:string;startDate:string;endDate:string|null};
export type DirectoryPerson={idPessoa:string;displayLabel:string;institutionalCode?:string;preferredName?:string;state?:string;categories?:string[];functions?:PersonFunction[];relations?:PersonRelation[];history?:{links:{id:string;type:string;startDate:string;endDate:string|null}[];functions:PersonFunction[]};presentation?:TenurePresentation;privateFieldsAvailable?:boolean};
export type CadastralDetail={schemaVersion:'people-cadastral-detail-v1';idPessoa:string;institutionalCode?:string|null;purpose?:string;legalBasis?:string;authorizedFields:string[];canRevealCpf:boolean;cpfRevealed:boolean;fields:Record<string,unknown>};
export type CadastralPanelState={status:'idle'|'loading'|'ready'|'error';message?:string;data?:CadastralDetail;revealedVisible?:boolean;purpose?:string;cpfPending?:boolean};
const labels:Record<string,string>={MEMBER:'Membros',EGRESS:'Egressos',ACADEMIC:'Colaboradores acadêmicos',EXTERNAL:'Participantes externos',UNCLASSIFIED:'Relação a conferir',MEMBRO_EFETIVO:'Membro efetivo',MEMBRO_INGRESSANTE:'Membro ingressante',MEMBRO_EM_ESPERA:'Membro em espera',SUSPENSO:'Suspenso',DESLIGADO:'Desligado',EGRESSO:'Egresso',SEM_VINCULO:'Sem vínculo de membro vigente',PRESIDENTE:'Presidente',VICE_PRESIDENTE:'Vice-Presidente',DIRETOR_ADMINISTRATIVO:'Diretoria Administrativa',DIRETOR_RECURSOS_HUMANOS:'Diretoria de Recursos Humanos',TESOUREIRO:'Diretoria Financeira',DIRETOR_COMUNICACAO:'Diretoria de Comunicação',DIRETOR_EXTENSAO:'Diretoria de Extensão',COORDINATOR:'Coordenação',ACADEMIC_COLLABORATOR:'Colaboração acadêmica',EXTERNAL_PARTICIPANT:'Participação externa',PROFESSOR:'Professor',ADVISOR:'Orientador',SPEAKER:'Palestrante'};
const CADASTRAL_PURPOSES:readonly [string,string][]=[['ADMINISTRATIVE_CADASTRAL_CONSULTATION','Consulta cadastral administrativa ordinária'],['HR_MEMBER_MANAGEMENT','Gestão de vínculos e recursos humanos'],['CERTIFICATION_AND_DOCUMENTS','Emissão de atos e documentos institucionais'],['ACADEMIC_VERIFICATION','Conferência acadêmica institucional'],['REGULATORY_COMPLIANCE','Atendimento a exigência institucional']];
const MISSING_FIELD_LABELS:Record<string,string>={cpf:'CPF',birthDate:'Data de nascimento',countryCode:'País de origem',city:'Cidade',stateCode:'UF',courseId:'Curso'};
const BINDING_STATUS_LABELS:Record<string,string>={VINCULADA:'Conta Google vinculada',NAO_VINCULADA:'Sem conta vinculada',REVOGADA:'Vínculo de conta revogado'};
export const personLabel=(value:string)=>labels[value]||value.replaceAll('_',' ');
const date=(v:string|null)=>formatDatePtBr(v,'Não informado');
export function peopleCards(items:DirectoryPerson[]):string {
 return '<div class="geapa-record-grid">'+items.map(p=>card({id:p.idPessoa,title:p.displayLabel,titleAttribute:'data-admin-member-detail',headHtml:p.state?statusBadge(personLabel(p.state),statusToneFor(p.state,'tenure')):'',factsHtml:(p.institutionalCode?fact('Código GEAPA',p.institutionalCode):'')+fact('Relações',(p.categories||[]).map(personLabel).join(' · ')||'Não classificadas')+(p.functions?.length?fact('Funções',p.functions.map(f=>personLabel(f.roleKey)).join(' · ')):''),footerHtml:'<button type="button" class="secondary-button compact-button" data-admin-member-detail="'+esc(p.idPessoa)+'">Ver pessoa</button>'})).join('')+'</div>';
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
 const courseHtml=row('Curso','course',(v:any)=>typeof v==='object'&&v?(v.name||v.id||'Não informado'):String(v));
 const comp=fields.profileCompleteness as {complete?:boolean;missingFields?:string[]}|null|undefined;
 const completenessHtml=row('Preenchimento cadastral','profileCompleteness',()=>{
  if(!comp||typeof comp!=='object')return 'Não disponível';
  if(comp.complete)return 'Completo';
  const missing=(comp.missingFields||[]).map(k=>MISSING_FIELD_LABELS[k]||k).join(', ');
  return missing?`Incompleto (faltam: ${missing})`:'Incompleto';
 });
 const bindingHtml=row('Conta vinculada','accountBindingStatus',(v:unknown)=>BINDING_STATUS_LABELS[String(v)]||String(v));
 const selectedPurpose=CADASTRAL_PURPOSES.some(([k])=>k===state.purpose)?state.purpose!:'ADMINISTRATIVE_CADASTRAL_CONSULTATION';
 const revealedCpf=d.cpfRevealed&&state.revealedVisible===true&&typeof fields.cpf==='string'?fields.cpf:null;
 let cpfBlock='';
 if(revealedCpf){
  cpfBlock=`<div><dt>CPF</dt><dd><strong>${esc(revealedCpf)}</strong></dd></div><div class="geapa-cadastral-cpf-row"><button type="button" class="secondary-button" data-cadastral-hide-cpf>${icon('lock',16)} Ocultar CPF</button></div>`;
 }else{
  const cpfRow=d.cpfRevealed&&fields.cpf===null
   ?'<div><dt>CPF</dt><dd><span class="geapa-field-state">Não cadastrado</span></dd></div>'
   :row('CPF','cpfMasked');
  const action=d.canRevealCpf
   ?`<div class="geapa-cadastral-cpf-row"><label>Finalidade institucional<select name="purpose" data-cadastral-purpose>${CADASTRAL_PURPOSES.map(([k,l])=>`<option value="${esc(k)}"${k===selectedPurpose?' selected':''}>${esc(l)}</option>`).join('')}</select></label><button type="button" class="primary-button" data-cadastral-reveal-cpf${state.cpfPending?' disabled':''}>${icon('key',16)} ${state.cpfPending?'Consultando…':'Visualizar CPF'}</button></div>`
   :'';
  cpfBlock=cpfRow+action;
 }
 const nat=(v:any)=>{
  if(!v||typeof v!=='object')return 'Não cadastrado';
  const parts=[v.city,v.stateCode,v.countryCode].filter(Boolean);
  return parts.length?parts.join(' · '):'Não cadastrado';
 };
 const indAuth=(v:any)=>{
  if(!v||typeof v!=='object'||typeof v.optionalCommunications!=='boolean')return 'Não cadastrado';
  return v.optionalCommunications?'Comunicações opcionais autorizadas':'Comunicações opcionais não autorizadas';
 };
 const civilItems=cpfBlock+row('Data de nascimento','birthDate',(v:unknown)=>formatDatePtBr(String(v),'Não informado'))+row('Naturalidade','naturalness',nat)+row('Sexo','sex',(v:unknown)=>personLabel(String(v)))+row('Autorizações individuais','individualAuthorizations',indAuth);
 return detailSection('Identificação acadêmica',`<dl class="geapa-detail-facts">${row('Nome completo','displayName')+row('Nome de preferência','preferredName')+row('RGA','rga')+courseHtml+row('Referência acadêmica','academicReference')}</dl>`)
  +detailSection('Contato',`<dl class="geapa-detail-facts">${row('E-mail cadastrado','contactEmail')+row('Telefone','phone')}</dl>`)
  +detailSection('Situação cadastral e vínculo de conta',`<dl class="geapa-detail-facts">${completenessHtml+bindingHtml}</dl>`)
  +detailSection('Identificação civil restrita',`<dl class="geapa-detail-facts">${civilItems}</dl>`)
  +`<p class="geapa-detail-note">${icon('shield',15)} Consulta individual sob demanda (Regimento Interno, art. 20; LGPD). Registro automático de acesso sem retenção local no navegador.</p>`;
}
export function peopleDetail(p:DirectoryPerson):string {
 const refTech=techDetails('Referência técnica',[['Identificador da pessoa',p.idPessoa],...(p.institutionalCode?[['Código GEAPA',p.institutionalCode] as [string,string]]:[])]);
 const hasPres=p.presentation?.schemaVersion==='member-tenure-presentation-v1';
 const view=hasPres?p.presentation!:null;
 const current=view?view.tenures.filter(t=>t.status==='CURRENT'):[];
 const previous=view?view.tenures.filter(t=>t.status==='ENDED'):[];
 const other=view?view.tenures.filter(t=>!['CURRENT','ENDED'].includes(t.status)):[];
 const section=(title:string,rows:typeof current)=>rows.length?detailSection(title,rows.map(t=>tenureCard(t,personLabel)).join('')):'';
 const showCadastral=p.privateFieldsAvailable===true;
 const tabsHtml=`<div class="geapa-module-tabs geapa-person-tabs" role="tablist" aria-label="Seções da pessoa"><button type="button" id="geapa-person-tab-overview" role="tab" aria-selected="true" aria-controls="geapa-person-panel-overview" data-person-tab="overview" tabindex="0">Visão geral</button>${showCadastral?'<button type="button" id="geapa-person-tab-cadastral" role="tab" aria-selected="false" aria-controls="geapa-person-panel-cadastral" data-person-tab="cadastral" tabindex="-1">Dados cadastrais</button>':''}<button type="button" id="geapa-person-tab-history" role="tab" aria-selected="false" aria-controls="geapa-person-panel-history" data-person-tab="history" tabindex="-1">Histórico</button></div>`;
 const relations=(p.relations||[]).map(r=>detailFacts([['Relação',r.label||personLabel(r.type)],...(r.startDate?[['Início documentado',date(r.startDate)] as [string,string]]:[]),...(r.endDate?[['Término documentado',date(r.endDate)] as [string,string]]:[])])).join('');
 const legacyRelations=(p.relations||[]).map(r=>detailFacts([['Relação',r.label||personLabel(r.type)],['Início documentado',date(r.startDate)],['Término documentado',date(r.endDate)]])).join('');
 const overviewHtml=hasPres
  ?(p.institutionalCode||p.preferredName?detailSection('Identificação institucional',detailFacts([['Nome completo',p.displayLabel],...(p.institutionalCode?[['Código GEAPA',p.institutionalCode] as [string,string]]:[]),...(p.preferredName?[['Nome de preferência',p.preferredName] as [string,string]]:[])])):'')+(view!.links?.length?detailSection('Vínculo com o GEAPA',institutionalLinks(view!.links,personLabel)):'')+section('Atuação atual',current)+(relations?detailSection('Relações complementares',relations):'')+refTech
  :detailSection('Identidade',detailFacts([['Nome completo',p.displayLabel],...(p.institutionalCode?[['Código GEAPA',p.institutionalCode] as [string,string]]:[]),...(p.preferredName?[['Nome de preferência',p.preferredName] as [string,string]]:[]),['Situação do vínculo',p.state?personLabel(p.state):null]]))+(legacyRelations?detailSection('Relações documentadas',legacyRelations):'<p class="geapa-detail-note">Nenhuma relação complementar disponível nesta consulta. Isso não significa ausência de cadastro.</p>')+((p.functions||[]).length?detailSection('Funções atuais',(p.functions||[]).map(f=>detailFacts([['Função',personLabel(f.roleKey)],['Início',date(f.startDate)],['Término documentado',date(f.endDate)]])).join('')):'')+refTech+(!showCadastral?detailSection('Cadastro e atuação','<p>Contatos, documentos e demais dados privados dependem de consulta específica autorizada. Indicadores de apresentações, frequência e acesso não são inferidos a partir do vínculo.</p>'):'');
 const historyHtml=hasPres
  ?(section('Exercícios previstos ou sem vigência atual',other)+section('Histórico de atuação',previous)||'<p class="geapa-detail-note">Nenhum histórico adicional registrado nesta consulta.</p>')
  :(p.history&&(p.history.links.length||p.history.functions.length)?detailSection('Histórico institucional',p.history.links.map(v=>detailFacts([['Vínculo',personLabel(v.type)],['Início',date(v.startDate)],['Término',date(v.endDate)]])).join('')+p.history.functions.map(f=>detailFacts([['Função',personLabel(f.roleKey)],['Início',date(f.startDate)],['Término',date(f.endDate)]])).join('')):'<p class="geapa-detail-note">Nenhum histórico adicional disponível nesta consulta.</p>');
 const leadStatuses=hasPres?[...(p.state?[personLabel(p.state)]:[]),...(p.categories||[]).map(personLabel)]:(p.categories||[]).map(personLabel);
 return detailHeader(p.institutionalCode||p.idPessoa,leadStatuses)+tabsHtml
  +`<div id="geapa-person-panel-overview" role="tabpanel" aria-labelledby="geapa-person-tab-overview" data-person-panel="overview">${overviewHtml}<div data-person-overview-extras></div></div>`
  +(showCadastral?`<div id="geapa-person-panel-cadastral" role="tabpanel" aria-labelledby="geapa-person-tab-cadastral" data-person-panel="cadastral" hidden><div data-person-cadastral-root>${renderCadastralPanel({status:'idle'})}</div></div>`:'')
  +`<div id="geapa-person-panel-history" role="tabpanel" aria-labelledby="geapa-person-tab-history" data-person-panel="history" hidden>${historyHtml}</div>`;
}
export function peopleFilters(values:Record<string,string>,options:{states?:string[];roles?:string[]}):string {
 const select=(name:string,label:string,rows:string[])=>'<label><span>'+esc(label)+'</span><select name="'+name+'"><option value="">'+(name==='category'?'Todas as pessoas':'Todos')+'</option>'+rows.map(v=>'<option value="'+esc(v)+'"'+(values[name]===v?' selected':'')+'>'+esc(personLabel(v))+'</option>').join('')+'</select></label>';
 return select('category','Categoria',['MEMBER','EGRESS','ACADEMIC','EXTERNAL','UNCLASSIFIED'])+select('state','Situação',options.states||[])+select('role','Função',options.roles||[]);
}
declare global {interface Window {PortalPeople: {cards:typeof peopleCards;detail:typeof peopleDetail;filters:typeof peopleFilters;accounts:typeof mountAccountBinding;cadastral:typeof renderCadastralPanel};}}
if(typeof window!=='undefined')window.PortalPeople={cards:peopleCards,detail:peopleDetail,filters:peopleFilters,accounts:mountAccountBinding,cadastral:renderCadastralPanel};
