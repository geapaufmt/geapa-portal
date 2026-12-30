import {queueProcedureContext,computeAdvisorSuggestedEndDate,renderRegularEnrollmentStatus,eligiblePeopleFor,type ProcedureContext,type ProcedureCatalog,type AttributionOption} from './board-procedures.mjs';
import {boardHistoryCards,boardHistoryDetail,type BoardHistory,type HistoryFilter} from './board-history.mjs';
import {esc,header,badge,statusBadge,statusToneFor,formatDateTimePtBr,detailFacts,detailSection,openDetailDialog,closeDetailDialog} from './design-system.mjs';
import {type Tenure,tenureSegments} from './institutional-tenure.mjs';
import {restricted} from './admin-navigation.mjs';
import {isManifestationBlockedResult,renderManifestationRestrictionNotice,watchManifestationRestoration} from './document-manifestations-dialog.mjs';
import {resolvePermissionsClientFromHost,CAPABILITY_LABELS} from './permissions-client.mjs';
type Permission={label:string;module:string;action:string;status:'CONDITIONAL'|'NOT_ENABLED';reason:string;limits:{cycleIds:string[];nominalResources:boolean;nominalPersons:boolean;policyValidUntil:string|null}};
type CalendarSpan={months:number;residualDays:number};
type ProcedureSummary={balance:{state:string;unit?:'MONTHS'|'SEMESTERS';reason?:string;asOf?:string;remainingAccrued?:number;remainingAfterDocumentedTerms?:number;ordinaryRemaining?:CalendarSpan;extraordinaryRemaining?:CalendarSpan;notice?:string};pending:{id:string;title:string;state:string;effect:string;at:number}[];latest:{id:string;title:string;state:string;effect:string;at:number}|null};
type AdvisorGrant={id:string;capabilities:string[];expiresAt:number;targets?:{allowedResources?:string[]} | null};
type Advisor={functionId:string;personId:string;name:string;boardId:string;scopeKey:string;responsibleFunctionId:string|null;responsiblePersonId:string|null;startDate:string;endDate:string;maxEndDate?:string|null;purpose:string;duties:string;attributions:string[];activeGrantsCount:number;activeGrants?:AdvisorGrant[];contextualActions:string[]};
type Office={procedureSummary?:ProcedureSummary|null;procedureActions?:(ProcedureContext&{label:string})[];personId:string;name:string;roleId?:string|null;roleKey:string;roleName?:string|null;boardId:string;startDate:string;endDate:string|null;tenure?:Tenure;status?:string;advisoryAllowed?:boolean;freeDismissalAllowed?:boolean;duties:{source:string;summary:string;verified:boolean};permissions:Permission[]};
type BoardAction={id:string;label:string;enabled:boolean;reason:string;reasonCode:string|null;stage:'PROPOSAL'|'READ';condition:string;context?:ProcedureContext};
type BoardActions={schemaVersion:'board-action-catalog-v1';validUntil:number;items:BoardAction[]};
export type BoardCompetencies={schemaVersion:'board-competencies-v1';asOf:string;validUntil:number;items:Office[];advisors?:Advisor[];history?:BoardHistory|null;actionCatalog?:BoardActions;notice:string};
const menuLabels:Record<string,string>={TEMPORARY_OFFICE:'Criar cargo diretivo temporário',DIRECTOR_APPOINTMENT:'Nomear diretor não eletivo',ADVISOR_APPOINTMENT:'Nomear assessor',ORDINARY_EXTENSION:'Prorrogar vigência ordinariamente',EXTRAORDINARY_EXTENSION:'Propor prorrogação extraordinária',VOLUNTARY_EXIT:'Solicitar desligamento voluntário',ADMINISTRATIVE_DISMISSAL:'Dispensar cargo de livre designação',DIRECTOR_WARNING:'Propor advertência disciplinar de diretor',DIRECTOR_SUSPENSION:'Propor suspensão temporária de diretor',DIRECTOR_DISMISSAL:'Propor destituição de diretor não eletivo',ADVISOR_END:'Encerrar assessoria',CONSULT_PROCEDURES:'Consultar procedimentos e deliberações'};
const unifiedMenuEntries:readonly (readonly [string,string,readonly string[]])[]=[
 ['TEMPORARY_OFFICE','Criar cargo diretivo temporário',['TEMPORARY_OFFICE']],
 ['DIRECTOR_APPOINTMENT','Nomear diretor não eletivo',['DIRECTOR_APPOINTMENT']],
 ['ADVISOR_APPOINTMENT','Nomear assessor',['ADVISOR_APPOINTMENT']],
 ['EXTEND_EXERCISE','Prorrogar exercício',['ORDINARY_EXTENSION','EXTRAORDINARY_EXTENSION']],
 ['VOLUNTARY_EXIT','Renunciar ao cargo',['VOLUNTARY_EXIT']],
 ['ADMINISTRATIVE_DISMISSAL','Dispensar cargo de livre designação',['ADMINISTRATIVE_DISMISSAL']],
 ['DISCIPLINARY_PROCEDURE','Instaurar procedimento disciplinar',['DIRECTOR_WARNING','DIRECTOR_SUSPENSION','DIRECTOR_DISMISSAL']],
 ['ADVISOR_END','Encerrar assessoria',['ADVISOR_END']],
 ['CONSULT_PROCEDURES','Consultar procedimentos e deliberações',['CONSULT_PROCEDURES']]
];
/** Discovery is display-only; no role names or permission counts authorize actions. */
export function availableBoardAction(data:BoardCompetencies,id:string,now=Date.now()):BoardAction|undefined{
 const c=data.actionCatalog;
 if(!Number.isFinite(data.validUntil)||data.validUntil<=now||c?.schemaVersion!=='board-action-catalog-v1'||!Number.isFinite(c.validUntil)||c.validUntil<=now||!Array.isArray(c.items))return;
 if(id==='EXTEND_EXERCISE'){
  const first=['ORDINARY_EXTENSION','EXTRAORDINARY_EXTENSION'].map(x=>availableBoardAction(data,x,now)).find(Boolean);
  if(!first)return;
  return {...first,id:'EXTEND_EXERCISE',label:'Prorrogar exercício',...(first.context?{context:{...first.context,type:'EXTEND_EXERCISE'}}:{})};
 }
 if(id==='DISCIPLINARY_PROCEDURE'){
  const first=['DIRECTOR_WARNING','DIRECTOR_SUSPENSION','DIRECTOR_DISMISSAL'].map(x=>availableBoardAction(data,x,now)).find(Boolean);
  if(!first)return;
  return {...first,id:'DISCIPLINARY_PROCEDURE',label:'Instaurar procedimento disciplinar',...(first.context?{context:{...first.context,type:'DISCIPLINARY_PROCEDURE'}}:{})};
 }
 if(!Object.hasOwn(menuLabels,id))return;
 const matches=c.items.filter(a=>a.id===id);if(matches.length!==1)return;const a=matches[0]!;
 if(a.enabled!==true)return;if(id==='CONSULT_PROCEDURES')return a.stage==='READ'?a:undefined;
 return a.stage==='PROPOSAL'&&a.context?.type===id&&!!a.context.boardId?a:undefined;
}
export function boardOptions(data:BoardCompetencies,now=Date.now()):string{
 return unifiedMenuEntries.map(([id,label,sources])=>{
  const a=availableBoardAction(data,id,now);
  const hint=data.actionCatalog?.items.find(v=>sources.includes(v.id));
  return a?`<button type="button" data-board-menu-action="${id}">${esc(label)}</button>`:restricted(label,data.actionCatalog?.schemaVersion!=='board-action-catalog-v1'?'O leitor ainda não informou a disponibilidade desta ação. Atualize a consulta.':data.validUntil<=now||data.actionCatalog.validUntil<=now?'A consulta expirou. Atualize para revalidar o acesso.':hint?.reason||'Operação indisponível nesta consulta.');
 }).join('')+'<button type="button" data-board-refresh>Atualizar consulta</button>';
}
type OfficeSlot={key:string;label:string;offices:Office[]};
// Display order and aliases only. These values never authorize an operation.
const offices:readonly (readonly [string,string,readonly string[]])[]=[
 ['PRESIDENTE','Presidente',['PRESIDENTE']],['VICE_PRESIDENTE','Vice-Presidente',['VICE_PRESIDENTE']],
 ['DIRETOR_ADMINISTRATIVO','Diretoria Administrativa',['DIRETOR_ADMINISTRATIVO']],
 ['DIRETOR_RECURSOS_HUMANOS','Diretoria de Recursos Humanos',['DIRETOR_RECURSOS_HUMANOS']],
 ['DIRETOR_FINANCEIRO','Diretoria Financeira',['DIRETOR_FINANCEIRO','TESOUREIRO']],
 ['DIRETOR_COMUNICACAO','Diretoria de Comunicação',['DIRETOR_COMUNICACAO']],['DIRETOR_EXTENSAO','Diretoria de Extensão',['DIRETOR_EXTENSAO']]
];
export function boardRoleOrder(roleKey:string):number{const index=offices.findIndex(([, ,aliases])=>aliases.includes(roleKey));return index<0?99:index;}
const extraNames:Record<string,string>={SECRETARIO_GERAL:'Secretaria Geral',SECRETARIO_EXECUTIVO:'Secretaria Executiva'};
export function boardSlots(data:BoardCompetencies):OfficeSlot[]{
 const known=new Set(offices.flatMap(([, ,aliases])=>[...aliases]));
 const slots=offices.map(([key,label,aliases])=>({key,label,offices:data.items.filter(v=>aliases.includes(v.roleKey))}));
 for(const item of data.items.filter(v=>!known.has(v.roleKey))){const found=slots.find(v=>v.key===item.roleKey);if(found)found.offices.push(item);else slots.push({key:item.roleKey,label:extraNames[item.roleKey]||item.roleKey.replaceAll('_',' '),offices:[item]});}
 return slots;
}
function date(value:string|null):string{if(!value)return 'Não informado';const d=new Date(value.length===10?value+'T12:00:00-04:00':value);return Number.isNaN(d.getTime())?'Data não reconhecida':new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Cuiaba'}).format(d);}
function situation(slot:OfficeSlot,asOf:string):string{
 const o=slot.offices[0];if(!o)return 'Sem ocupante informado';if(slot.offices.length>1)return 'Conferir registros';
 const explicit:Record<string,string>={VACANT:'Vago',PENDING_APPOINTMENT:'Nomeação pendente',ENDED:'Encerrado',ACTIVE:'Em exercício'};
 if(o.status)return explicit[o.status]||'Situação a conferir';
 const ref=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Cuiaba',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(asOf));
 if(o.endDate&&/^\d{4}-\d{2}-\d{2}$/.test(o.endDate)&&o.endDate<ref)return 'Encerrado';
 if(o.startDate&&/^\d{4}-\d{2}-\d{2}$/.test(o.startDate)&&o.startDate>ref)return 'Exercício previsto';
 return 'Em exercício'; // Canonical v1 reader resolves current functions; not an authorization check.
}
const short=(s:string,max=136)=>s.length>max?s.slice(0,max-1).trimEnd()+'…':s;
const permissionLabel=(p:Permission)=>p.label==='presentation material exception'?'Analisar exceção de material':p.label;
export function boardProcedureSummary(value:ProcedureSummary|null|undefined,detail=false):string{
 if(!value)return '<p class="geapa-detail-note">Saldo e procedimentos dependem de consulta institucional autorizada.</p>';
 const b=value.balance,n=(v:number|undefined)=>typeof v==='number'&&Number.isFinite(v)?v.toLocaleString('pt-BR',{maximumFractionDigits:3}):'Não calculado';
 const spanText=(s:CalendarSpan|undefined)=>s&&Number.isFinite(s.months)&&Number.isFinite(s.residualDays)?`${s.months} mês(es)${s.residualDays?` e ${s.residualDays} dia(s)`:''}`:'Não calculado';
 const balance=b.state==='CALCULATED'
  ?(b.unit==='MONTHS'
   ?`<p>Saldo ordinário estimado: <strong>${esc(spanText(b.ordinaryRemaining))}</strong></p>`+(detail&&b.extraordinaryRemaining?`<p>Saldo extraordinário estimado: ${esc(spanText(b.extraordinaryRemaining))}.${b.asOf?` Referência: ${esc(date(b.asOf))}.`:''} ${esc(b.notice||'Saldo não constitui autorização.')}</p>`:'')
   :`<p>Saldo após as vigências documentadas: <strong>${esc(n(b.remainingAfterDocumentedTerms))} semestre(s)</strong></p>`)
  :`<p>${esc(b.reason||'Saldo documental pendente de conferência.')}</p>`;
 const states:Record<string,string>={OPEN:'Em deliberação',DRAFT:'Em preparação',CONSENT_PENDING:'Aguardando aceite',DEFENSE_PENDING:'Aguardando manifestação',APPROVED:'Aprovada',REJECTED:'Rejeitada',RECORDED:'Registrada',CANCELLED:'Cancelada',INSUFFICIENT_MANIFESTATIONS:'Manifestações insuficientes'};
 return balance+`<p>${value.pending.length} procedimento(s) pendente(s)</p>`+(detail&&b.state==='CALCULATED'&&b.unit!=='MONTHS'?`<p>Saldo acumulado até ${esc(date(b.asOf||null))}: ${esc(n(b.remainingAccrued))} semestre(s). ${esc(b.notice||'Saldo não constitui autorização.')}</p>`:'')+(value.latest?`<p>Último registro: ${esc(value.latest.title)} · ${esc(states[value.latest.state]||value.latest.state)} · ${value.latest.effect==='ENACTED'?'Efetivado':'Não efetivado'}</p>`:'<p>Nenhum procedimento informado nesta consulta.</p>')+(detail&&value.pending.length?'<ul>'+value.pending.map(p=>`<li>${esc(p.title)} · ${esc(states[p.state]||p.state)}</li>`).join('')+'</ul>':'');
}
function officeCard(slot:OfficeSlot,index:number,asOf:string):string{
 const state=situation(slot,asOf),o=slot.offices[0],multiple=slot.offices.length>1,all=slot.offices.flatMap(v=>v.permissions),enabled=all.filter(p=>p.status==='CONDITIONAL').length,disabled=all.length-enabled;
 const permissionSummary=!o?'Permissões não informadas':multiple?'Permissões separadas por registro':enabled+' '+(enabled===1?'permissão configurada':'permissões configuradas')+' no Portal';
 const facts=o&&!multiple?detailFacts([['Gestão',o.boardId||'Não informada'],['Início',date(o.startDate)],['Término previsto documentado',date(o.endDate)]]):'';
 const description=!o?'Nenhum ocupante foi informado pelo Core nesta consulta.':multiple?'Mais de um registro foi retornado para este cargo. Consulte os detalhes antes de interpretar sua situação.':o.duties.verified?short(o.duties.summary):'Atribuições específicas aguardam vinculação do ato institucional.';
 return `<article class="geapa-record geapa-board-card" data-board-office="${index}" aria-labelledby="board-office-${index}"><header class="geapa-record-head"><h3 id="board-office-${index}">${esc(slot.label)}</h3>${statusBadge(state,statusToneFor(state,'board'))}</header><p class="geapa-board-person">${esc(slot.offices.map(v=>v.name||'Nome não informado').join(' · ')||'Ocupante não informado')}</p>${facts}${o&&!multiple?boardProcedureSummary(o.procedureSummary):''}<p class="geapa-board-duty">${esc(description)}</p><p class="geapa-board-source">${esc(o&&!multiple?o.duties.source||'Referência não informada':'Sem referência documental suficiente nesta consulta.')}</p><footer class="geapa-record-foot"><div><span>${esc(permissionSummary)}</span>${disabled&&!multiple?`<small>${disabled} ${disabled===1?'item não habilitado':'itens não habilitados'}</small>`:''}</div><button class="secondary-button" type="button" data-board-detail="${index}" aria-haspopup="dialog" aria-label="Ver permissões e detalhes: ${esc(slot.label)}">Ver permissões</button></footer></article>`;
}
export function renderAdvisorCards(advisors:Advisor[]=[]):string{
 if(!advisors.length)return '';
 const cards=advisors.map((a,i)=>`<article class="geapa-record geapa-board-card" data-advisor-card="${i}"><header class="geapa-record-head"><h3>${esc(a.name)}</h3>${statusBadge('Em exercício',statusToneFor('Em exercício','board'))}</header><p class="geapa-board-person">${esc(a.scopeKey.replaceAll('_',' '))}</p>${detailFacts([['Início',date(a.startDate)],['Término previsto',date(a.endDate)],['Delegações ativas',String(a.activeGrantsCount)]])}${a.attributions.length?`<p class="geapa-board-duty">${esc(a.attributions.join(', '))}</p>`:''}<footer class="geapa-record-foot"><div class="geapa-advisor-actions">${a.contextualActions.includes('ADVISOR_UPDATE')?`<button type="button" class="secondary-button compact-button" data-advisor-action="update" data-advisor-index="${i}">Alterar atribuições / vigência</button>`:''}${a.contextualActions.includes('MANAGE_PERMISSIONS')?`<button type="button" class="secondary-button compact-button" data-advisor-action="permissions" data-advisor-index="${i}">Gerenciar permissões</button>`:''}${a.contextualActions.includes('ADVISOR_REPLACE')?`<button type="button" class="secondary-button compact-button" data-advisor-action="replace" data-advisor-index="${i}">Substituir assessor</button>`:''}${a.contextualActions.includes('ADVISOR_END')?`<button type="button" class="secondary-button compact-button" data-advisor-action="end" data-advisor-index="${i}">Encerrar assessoria</button>`:''}</div></footer></article>`);
 return `<section class="geapa-advisors-section" data-board-advisors><h3 class="geapa-board-extra">Assessorias em exercício</h3><div class="geapa-record-grid geapa-board-grid">${cards.join('')}</div></section>`;
}
export function renderBoardCompetencies(data:BoardCompetencies,tab:'offices'|'history'='offices'):string{
 const slots=boardSlots(data);
 if(tab==='history')return '<div class="geapa-pattern geapa-pattern-list">'+header('Vigências','Gestões, composição e documentação institucional.','<button type="button" data-board-refresh>Atualizar consulta</button>')+boardHistoryCards(data.history,historyFilter)+'</div>';
 return '<div class="geapa-pattern geapa-pattern-list">'+header('Vigências','Quem compõe a gestão e quais acessos estão configurados no Portal.',boardOptions(data))+`<p class="geapa-board-notice">${esc(data.notice)}</p><p class="geapa-results">Consulta atualizada em ${esc(formatDateTimePtBr(data.asOf))}</p><div class="geapa-record-grid geapa-board-grid">${slots.slice(0,7).map((slot,i)=>officeCard(slot,i,data.asOf)).join('')}</div>`+(slots.length>7?`<h3 class="geapa-board-extra">Outros cargos informados pelo Core</h3><div class="geapa-record-grid geapa-board-grid">${slots.slice(7).map((slot,i)=>officeCard(slot,i+7,data.asOf)).join('')}</div>`:'')+renderAdvisorCards(data.advisors)+'</div>';
}
function permissionGroups(items:Permission[]):string{
 const groups=new Map<string,Permission[]>();for(const p of items){const group=p.module||'Outras permissões informadas';groups.set(group,[...(groups.get(group)||[]),p]);}
 if(!items.length)return '<p>Nenhuma permissão operacional foi informada para este registro.</p>';
 return [...groups].map(([group,permissions])=>`<section class="geapa-board-permission-group"><h4>${esc(group)}</h4><ul>${permissions.map(p=>`<li><div class="geapa-board-permission-head"><strong>${esc(permissionLabel(p))}</strong>${badge(p.status==='CONDITIONAL'?'Habilitada sob condições':'Não habilitada',p.status!=='CONDITIONAL')}</div><p class="geapa-board-permission-action">${esc(p.action)}</p><p>${esc(p.reason)}</p>${p.limits.cycleIds.length?`<p>Ciclos: ${p.limits.cycleIds.map(esc).join(', ')}</p>`:''}${p.limits.nominalResources||p.limits.nominalPersons?'<p>Escopo nominal de pessoas e/ou recursos.</p>':''}${p.limits.policyValidUntil?`<p>Validade da autorização: ${esc(date(p.limits.policyValidUntil))}.</p>`:''}</li>`).join('')}</ul></section>`).join('');
}
export function renderBoardOfficeDetail(data:BoardCompetencies,index:number):string{
 const slot=boardSlots(data)[index];if(!slot)return '';
 return `<section class="modal-panel geapa-board-panel" role="dialog" aria-modal="true" aria-labelledby="board-dialog-title"><header class="modal-topbar"><div><p class="geapa-eyebrow">Diretoria e competências</p><h2 id="board-dialog-title">${esc(slot.label)}</h2></div><button type="button" data-admin-modal-close aria-label="Fechar detalhes do cargo">×</button></header>${slot.offices.length>1?'<p role="status" class="geapa-board-notice">Há mais de um registro para este cargo. Todos estão preservados abaixo; a interface não escolhe um ocupante por conta própria.</p>':''}${!slot.offices.length?detailSection('Situação do cargo','<p>Sem ocupante informado pelo Core nesta consulta. Essa ausência, por si só, não comprova vacância formal ou nomeação pendente.</p>'):slot.offices.map(o=>`<section class="geapa-board-occupant"><p class="geapa-board-person">${esc(o.name||'Nome não informado')}</p>${detailFacts([['Cargo',slot.key==='DIRETOR_FINANCEIRO'?'Diretor Financeiro':slot.label],['Gestão',o.boardId||'Não informada'],['Início',date(o.startDate)],['Término previsto documentado',date(o.endDate)]])}${o.tenure?tenureSegments(o.tenure):''}${detailSection('Permanência e procedimentos',boardProcedureSummary(o.procedureSummary,true))}${o.procedureActions?.length?detailSection('Procedimentos para esta função',o.procedureActions.map((a,i)=>`<button type="button" data-office-procedure="${i}" data-office-person="${esc(o.personId)}">${esc(a.label)}</button>`).join('')):''}${detailSection('Atribuições institucionais',`<p>${esc(o.duties.summary)}</p><p class="geapa-board-source">${esc(o.duties.source)}</p>`)}${detailSection('Permissões técnicas do Portal',permissionGroups(o.permissions))}${detailSection('Observações documentais',`${o.duties.verified?'<p>A síntese acima possui referência documental vinculada pelo Core.</p>':'<p>Documento específico pendente de vinculação. Não é possível deduzir atribuições institucionais apenas pelas permissões técnicas.</p>'}${slot.key==='DIRETOR_FINANCEIRO'&&o.roleKey==='TESOUREIRO'?'<p>Diretoria Financeira é o rótulo de exibição. O registro canônico permanece TESOUREIRO, sem renomeação institucional.</p>':''}<p>Vínculo, função vigente, recurso, estado e precondições são revalidados em cada operação.</p>`)}</section>`).join('')}</section>`;
}
type PortalWindow=Window&{PortalGeapaApi?:{apiGet:(route:string,params:Record<string,never>)=>Promise<{ok:boolean;data:BoardCompetencies;message?:string}>};PortalGeapaNavigation?:{getRotaAtual:()=>string}};
let historyFilter:HistoryFilter={query:'',state:''};
let selectedTab:'offices'|'history'='offices';
let generation=0,timer:ReturnType<typeof setTimeout>|undefined,current:BoardCompetencies|undefined,dialog:HTMLElement|undefined;
function closeDialog(){if(dialog)closeDetailDialog(dialog,true);dialog=undefined;}
function clear(){current=undefined;closeDialog();clearTimeout(timer);}
function expired(el:HTMLElement){clear();el.innerHTML=header('Vigências','Atualize para revalidar os vínculos e as permissões.','<button type="button" data-board-refresh>Atualizar consulta</button>');}
function showDetails(index:number){const el=document.getElementById('placeholder-content');if(!current||!el)return;if(current.validUntil<=Date.now()){expired(el);return;}const html=renderBoardOfficeDetail(current,index);if(!html)return;closeDialog();const modal=document.createElement('div');modal.className='modal-backdrop geapa-board-modal';modal.hidden=true;modal.innerHTML=html;document.body.append(modal);dialog=modal;openDetailDialog(modal,()=>{modal.remove();if(dialog===modal)dialog=undefined;});}
async function load(){const w=window as PortalWindow,el=document.getElementById('placeholder-content');if(!el||!['diretoria-competencias','historico-diretorias'].includes(w.PortalGeapaNavigation?.getRotaAtual()||''))return;selectedTab=w.PortalGeapaNavigation?.getRotaAtual()==='historico-diretorias'?'history':'offices';const epoch=++generation;clear();el.classList.add('geapa-admin');el.textContent='Consultando a Diretoria e suas autorizações…';
 try{const r=await w.PortalGeapaApi?.apiGet('/admin/diretoria-competencias',{});if(epoch!==generation||!el.isConnected)return;if(!r?.ok){if(isManifestationBlockedResult(r))throw Object.assign(Error(r?.message||'Acesso restrito por manifestação institucional pendente.'),{code:(r as {errorCode?:string;code?:string})?.errorCode||(r as {errorCode?:string;code?:string})?.code||'DOCUMENT_MANIFESTATION_REQUIRED'});throw Error(r?.message||'Não foi possível consultar a Diretoria.');}if(r.data.schemaVersion!=='board-competencies-v1'||r.data.validUntil<=Date.now())throw Error('A autorização da consulta expirou. Atualize para consultar novamente.');current=r.data;el.innerHTML=renderBoardCompetencies(r.data,selectedTab);timer=setTimeout(()=>{if(epoch===generation)expired(el);},r.data.validUntil-Date.now());}
 catch(e){if(epoch===generation){clear();el.replaceChildren();if(isManifestationBlockedResult(e)){el.innerHTML=renderManifestationRestrictionNotice();}else{const p=document.createElement('p');p.setAttribute('role','alert');p.textContent=e instanceof Error?e.message:'Consulta indisponível.';const b=document.createElement('button');b.type='button';b.dataset.boardRefresh='';b.textContent='Atualizar consulta';el.append(p,b);}}}
}
type GovApi={apiGet:(r:string,p:object)=>Promise<{ok:boolean;message?:string;data?:{governance?:ProcedureCatalog}}>;apiPost:(r:string,p:{payload:string})=>Promise<{ok:boolean;message?:string;data?:{state?:string;recordId?:string;revision?:number;recordRevision?:number;enactment?:{functionId?:string};request?:unknown;preview?:{value:string}}}>};
const cuiabaToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Cuiaba',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const defaultAreaAttrs:Record<string,AttributionOption[]>={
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
  {id:'COM_NEWS_PREP',label:'Preparação de comunicados e notícias',capability:null}
 ]
};
export function renderAdvisorUpdateModal(adv:Advisor,catalog?:ProcedureCatalog):string{
 const attrs=(catalog?.procedureOptions?.attributionCatalogByArea?.[adv.scopeKey])||defaultAreaAttrs[adv.scopeKey]||defaultAreaAttrs.ADMINISTRACAO!;
 const maxHint=adv.maxEndDate?`Término máximo permitido: ${date(adv.maxEndDate)}.`:'';
 const grantsHtml=(adv.activeGrants&&adv.activeGrants.length)
  ?detailSection('Delegações dependentes desta assessoria',adv.activeGrants.map(g=>`<p>${esc(g.capabilities.map(c=>CAPABILITY_LABELS[c]||c).join(', '))} · até ${esc(formatDateTimePtBr(new Date(g.expiresAt).toISOString()))}</p>`).join(''))
  :detailSection('Delegações dependentes','<p>Nenhuma delegação ativa vinculada exclusivamente a esta assessoria.</p>');
 return `<section class="modal-panel geapa-board-panel" role="dialog" aria-modal="true" aria-labelledby="adv-upd-title"><header class="modal-topbar"><h2 id="adv-upd-title">Alterar atribuições / vigência · ${esc(adv.name)}</h2><button type="button" data-admin-modal-close aria-label="Fechar">×</button></header><form data-advisor-update-form data-fn="${esc(adv.functionId)}" data-person="${esc(adv.personId)}" data-board="${esc(adv.boardId)}"><p class="geapa-field-hint">Reduzir a vigência ou remover atribuições reavalia automaticamente as delegações dependentes. Ampliar a vigência não prolonga delegações silenciosamente. ${esc(maxHint)}</p><label>Término previsto<input type="date" name="endDate" required ${adv.maxEndDate?`max="${esc(adv.maxEndDate)}"`:''} value="${esc(adv.endDate)}"></label><fieldset><legend>Atribuições da área</legend>${attrs.map(a=>`<label class="geapa-check-row"><input type="checkbox" name="attributions" value="${esc(a.id)}" ${adv.attributions.includes(a.id)?'checked':''}> <span>${esc(a.label)}${a.capability?' <small>(delegável separadamente)</small>':' <small>(sem permissão técnica)</small>'}</span></label>`).join('')}</fieldset><label>Finalidade<textarea name="purpose" maxlength="2000">${esc(adv.purpose)}</textarea></label><label>Atribuições (descrição)<textarea name="duties" maxlength="4000">${esc(adv.duties)}</textarea></label>${grantsHtml}<div role="status" data-advisor-update-feedback></div><button type="submit" class="primary-button">Conferir atualização</button></form></section>`;
}
export function renderCoordinatedAdvisorReplaceModal(adv:Advisor,catalog:ProcedureCatalog):string{
 const people=eligiblePeopleFor('ADVISOR_APPOINTMENT',catalog.procedurePeople||[],adv.boardId).filter(p=>p.personId!==adv.personId);
 const attrs=(catalog.procedureOptions?.attributionCatalogByArea?.[adv.scopeKey])||defaultAreaAttrs[adv.scopeKey]||defaultAreaAttrs.ADMINISTRACAO!;
 const resp=catalog.procedureOptions?.responsibleFunctions?.find(r=>r.id===adv.responsibleFunctionId);
 const board=(catalog.procedureOptions?.boardsMeta||catalog.boards).find(b=>b.id===adv.boardId);
 const needsIntervention=!!catalog.procedureOptions?.callerPersonId&&!!adv.responsiblePersonId&&adv.responsiblePersonId!==catalog.procedureOptions.callerPersonId&&catalog.procedureOptions.callerIsPresident===true;
 const limit=computeAdvisorSuggestedEndDate({responsibleEnd:resp?.endDate||null,boardEnd:board?.endDate||null,linkEnd:null});
 const grantsList=(adv.activeGrants&&adv.activeGrants.length)
  ?`<ul>${adv.activeGrants.map(g=>`<li>${esc(g.capabilities.map(c=>CAPABILITY_LABELS[c]||c).join(', '))}</li>`).join('')}</ul>`
  :`<p class="geapa-field-hint">Nenhuma delegação ativa dependente.</p>`;
 return `<section class="modal-panel geapa-board-panel" role="dialog" aria-modal="true" aria-labelledby="adv-rep-title"><header class="modal-topbar"><h2 id="adv-rep-title">Substituir assessor · ${esc(adv.scopeKey.replaceAll('_',' '))}</h2><button type="button" data-admin-modal-close aria-label="Fechar">×</button></header><form data-advisor-replace-form data-fn="${esc(adv.functionId)}" data-out-person="${esc(adv.personId)}" data-board="${esc(adv.boardId)}" data-resp="${esc(adv.responsibleFunctionId||'')}" data-scope="${esc(adv.scopeKey)}"><div class="geapa-coord-steps"><div class="geapa-coord-step"><h3>1. Saída do assessor atual</h3>${detailFacts([['Assessor atual',adv.name],['Área',adv.scopeKey.replaceAll('_',' ')]])}<label>Data de encerramento<input type="date" name="outEndDate" required value="${cuiabaToday()}"></label><label>Motivo não disciplinar<select name="outReason" required><option value="TEAM_REORGANIZATION">Reorganização da equipe</option><option value="VOLUNTARY_REQUEST">Solicitação do assessor</option><option value="ASSIGNMENT_COMPLETED">Conclusão das atribuições</option><option value="RESPONSIBLE_DECISION">Decisão do responsável</option><option value="OTHER">Outro motivo</option></select></label><label data-out-reason-note-wrap hidden>Especifique o motivo<textarea name="outReasonNote" minlength="5" maxlength="1500"></textarea></label><div class="geapa-field-hint"><strong>Delegações revogadas na saída (sem transferência automática):</strong>${grantsList}</div></div><div class="geapa-coord-step"><h3>2. Nomeação do sucessor</h3><label>Pesquisar sucessor<input type="search" data-coord-person-filter placeholder="Digite parte do nome" autocomplete="off"></label><label>Sucessor elegível (ingressante ou efetivo)<select name="inPersonId" required><option value="">${people.length?'Selecione':'Nenhum candidato elegível'}</option>${people.map(p=>`<option value="${esc(p.personId)}">${esc(p.name)}</option>`).join('')}</select></label><label>Vínculo do sucessor<select name="inLinkId" required></select></label><label>Início do sucessor<input type="date" name="inStartDate" required value="${cuiabaToday()}"></label><label>Término previsto<input type="date" name="inEndDate" required value="${esc(limit.date)}"></label><p class="geapa-field-hint" data-coord-limit-hint>${esc(limit.reason)}</p><fieldset><legend>Atribuições do sucessor (sem permissão implícita)</legend>${attrs.map(a=>`<label class="geapa-check-row"><input type="checkbox" name="inAttributions" value="${esc(a.id)}"> <span>${esc(a.label)}</span></label>`).join('')}</fieldset><div data-coord-inline-perms></div></div></div>${needsIntervention?'<label>Justificativa da intervenção presidencial<textarea name="interventionReason" required minlength="10" maxlength="1500"></textarea></label>':''}<p class="geapa-field-hint">As etapas são executadas em sequência com recibos independentes. Nenhuma permissão pessoal é transferida automaticamente.</p><div role="status" aria-live="polite" data-advisor-replace-feedback></div><button type="submit" class="primary-button">Conferir substituição coordenada</button></form></section>`;
}
export function renderCoordinatedDirectorReplaceModal(office:Office,catalog:ProcedureCatalog):string{
 const officeFnIds=new Set((office.tenure?.segments||[]).map(s=>s.idVigencia).filter(Boolean));
 const existingExit=officeFnIds.size?catalog.records.find(r=>{const p=r.procedure;return r.kind==='BOARD_PROCEDURE'&&p?.type==='VOLUNTARY_EXIT'&&p.boardId===office.boardId&&p.target.personId===office.personId&&typeof p.target.functionId==='string'&&officeFnIds.has(p.target.functionId)&&p.state!=='CANCELLED'&&p.enactment?.state==='ENACTED';}):undefined;
 const people=eligiblePeopleFor('DIRECTOR_APPOINTMENT',catalog.procedurePeople||[],office.boardId).filter(p=>p.personId!==office.personId);
 const board=(catalog.procedureOptions?.boardsMeta||catalog.boards).find(b=>b.id===office.boardId);
 const roleId=office.roleId||'';
 return `<section class="modal-panel geapa-board-panel" role="dialog" aria-modal="true" aria-labelledby="dir-rep-title"><header class="modal-topbar"><h2 id="dir-rep-title">Substituir ocupante · ${esc(office.roleName||office.roleKey)}</h2><button type="button" data-admin-modal-close aria-label="Fechar">×</button></header><form data-director-replace-form data-out-person="${esc(office.personId)}" data-board="${esc(office.boardId)}" data-role="${esc(roleId)}" data-exit-id="${esc(existingExit?.id||'')}"><div class="geapa-coord-steps"><div class="geapa-coord-step"><h3>1. Saída do ocupante atual</h3>${detailFacts([['Ocupante atual',office.name],['Cargo',office.roleName||office.roleKey]])}${existingExit?`<p class="geapa-board-notice">Renúncia voluntária já registrada (${esc(existingExit.id)}). Sua eficácia será integralmente preservada mesmo se a nomeação do sucessor falhar.</p>`:`<label>Data de encerramento<input type="date" name="outEndDate" required value="${cuiabaToday()}"></label><label>Motivo institucional<textarea name="outReason" required minlength="10" maxlength="2000">Substituição na condução da área pela Presidência.</textarea></label>`}<p class="geapa-field-hint">Assessorias da área terão suas delegações revogadas e entrarão na janela de 15 dias para confirmação pelo sucessor.</p></div><div class="geapa-coord-step"><h3>2. Nomeação do sucessor</h3><label>Pesquisar sucessor<input type="search" data-coord-person-filter placeholder="Digite parte do nome" autocomplete="off"></label><label>Sucessor elegível (membro efetivo)<select name="inPersonId" required><option value="">${people.length?'Selecione':'Nenhum candidato elegível'}</option>${people.map(p=>`<option value="${esc(p.personId)}">${esc(p.name)}</option>`).join('')}</select></label><label>Vínculo do sucessor<select name="inLinkId" required></select></label><div data-coord-enrollment aria-live="polite"></div><label>Início do sucessor<input type="date" name="inStartDate" required value="${cuiabaToday()}"></label><label>Término previsto<input type="date" name="inEndDate" required value="${esc(board?.endDate||'')}"></label></div></div><div role="status" aria-live="polite" data-director-replace-feedback></div><button type="submit" class="primary-button">Conferir substituição coordenada</button></form></section>`;
}
type StepProgress={createdId:string;revision:number;recordRevision:number;enacted:boolean;functionId:string};
async function runStep(api:GovApi,payload:Record<string,unknown>,progress:StepProgress,chainEnact=true):Promise<StepProgress>{
 if(!progress.createdId){
  const prev=await api.apiPost('/admin/gestao-institucional/governanca/editar',{payload:JSON.stringify({phase:'preview',payload})});
  if(!prev.ok||!prev.data?.request)throw Error(prev.message||'Falha na conferência.');
  const exec=await api.apiPost('/admin/gestao-institucional/governanca/editar',{payload:JSON.stringify({phase:'execute',payload:prev.data.request})});
  if(!exec.ok||exec.data?.state!=='COMPLETED'||!exec.data.recordId)throw Error(exec.message||'Falha na gravação.');
  progress.createdId=exec.data.recordId;
  progress.revision=exec.data.revision??0;
  progress.recordRevision=exec.data.recordRevision??1;
 }
 if(!chainEnact||progress.enacted)return progress;
 const latest=await fetchGovCatalog(api).catch(()=>null);
 const rec=latest?.records.find(r=>r.id===progress.createdId);
 const expectedRevision=latest?latest.revision:progress.revision;
 const expectedRecordRevision=rec?rec.revision:progress.recordRevision;
 if(rec?.procedure?.enactment?.state==='ENACTED'){
  progress.enacted=true;
  progress.revision=expectedRevision;
  progress.recordRevision=expectedRecordRevision;
  progress.functionId=rec.procedure.enactment.functionId||progress.functionId;
  return progress;
 }
 const ep=await api.apiPost('/admin/gestao-institucional/governanca/editar',{payload:JSON.stringify({phase:'preview',payload:{action:'BP_ENACT',id:progress.createdId,expectedRevision,expectedRecordRevision,reason:''}})});
 if(!ep.ok||!ep.data?.request)throw Error(ep.message||'Ato registrado ('+progress.createdId+'), mas falha ao conferir efetivação.');
 const ex=await api.apiPost('/admin/gestao-institucional/governanca/editar',{payload:JSON.stringify({phase:'execute',payload:ep.data.request})});
 if(!ex.ok||ex.data?.state!=='COMPLETED')throw Error(ex.message||'Ato registrado ('+progress.createdId+'), mas falha ao efetivar.');
 progress.enacted=true;
 progress.revision=ex.data.revision??expectedRevision;
 progress.recordRevision=ex.data.recordRevision??expectedRecordRevision;
 progress.functionId=ex.data.enactment?.functionId||'';
 return progress;
}
async function fetchGovCatalog(api:GovApi):Promise<ProcedureCatalog>{
 const g=await api.apiGet('/admin/gestao-institucional',{section:'governance',view:'instruments',instrument:'',query:'',visibility:'VISIBLE',page:1});
 if(!g.ok||!g.data?.governance)throw Error(g.message||'Não foi possível consultar o catálogo de governança.');
 return g.data.governance;
}
if(typeof document!=='undefined'){
 let activeCoordCatalog:ProcedureCatalog|undefined;
 document.addEventListener('click',e=>{if(!(e.target instanceof Element)||e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;const button=e.target.closest<HTMLElement>('[data-board-menu-action]');if(!button?.closest('#placeholder-content'))return;e.preventDefault();if(!current)return;const action=availableBoardAction(current,button.dataset.boardMenuAction||'');if(!action)return;if(action.context)queueProcedureContext(action.context);closeDialog();location.hash='/admin/gestao-institucional/governance';});
 const applyHistoryFilter=()=>{if(!current?.history||current.validUntil<=Date.now())return;const el=document.querySelector('[data-board-history-results]');if(el){const temp=document.createElement('div');temp.innerHTML=boardHistoryCards(current.history,historyFilter);el.innerHTML=temp.querySelector('[data-board-history-results]')!.innerHTML;}};
 document.addEventListener('input',e=>{
  const target=e.target;
  if(target instanceof HTMLInputElement&&target.matches('[data-board-history-query]')){historyFilter.query=target.value;applyHistoryFilter();}
  if(target instanceof HTMLInputElement&&target.matches('[data-coord-person-filter]')){
   const q=target.value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
   const sel=target.closest('form')?.querySelector<HTMLSelectElement>('[name="inPersonId"]');
   if(sel)for(const opt of sel.options){if(!opt.value)continue;opt.hidden=Boolean(q&&!opt.text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(q));}
  }
 });
 document.addEventListener('change',e=>{
  const target=e.target;
  if(target instanceof HTMLSelectElement&&target.matches('[data-board-history-state]')){historyFilter.state=target.value;applyHistoryFilter();}
  if(target instanceof HTMLSelectElement&&target.matches('[name="outReason"]')){
   const form=target.closest('form');
   const wrap=form?.querySelector<HTMLElement>('[data-out-reason-note-wrap]');
   const note=form?.querySelector<HTMLTextAreaElement>('[name="outReasonNote"]');
   const isOther=target.value==='OTHER';
   if(wrap)wrap.hidden=!isOther;
   if(note){note.required=isOther;if(!isOther)note.value='';}
  }
  if(target instanceof HTMLSelectElement&&target.matches('[name="inPersonId"]')&&activeCoordCatalog){
   const form=target.closest('form');if(!form)return;
   const isAdv=form.matches('[data-advisor-replace-form]');
   const p=activeCoordCatalog.procedurePeople?.find(x=>x.personId===target.value);
   const linkSel=form.querySelector<HTMLSelectElement>('[name="inLinkId"]');
   const links=p?p.links.filter(l=>isAdv?['MEMBRO_EFETIVO','MEMBRO_INGRESSANTE'].includes(l.type):l.type==='MEMBRO_EFETIVO'):[];
   if(linkSel){
    linkSel.innerHTML='<option value="">Selecione</option>'+links.map(l=>`<option value="${esc(l.id)}">${esc(l.type==='MEMBRO_INGRESSANTE'?'Membro ingressante':'Membro efetivo')} · ${esc(l.id)}</option>`).join('');
    if(links.length===1)linkSel.value=links[0]!.id;
   }
   const enr=form.querySelector<HTMLElement>('[data-coord-enrollment]');
   if(enr)enr.innerHTML=p?.regularEnrollment?.required?renderRegularEnrollmentStatus(p.regularEnrollment):'';
   if(isAdv){
    const resp=activeCoordCatalog.procedureOptions?.responsibleFunctions?.find(r=>r.id===form.dataset.resp);
    const board=(activeCoordCatalog.procedureOptions?.boardsMeta||activeCoordCatalog.boards).find(b=>b.id===form.dataset.board);
    const limit=computeAdvisorSuggestedEndDate({responsibleEnd:resp?.endDate||null,boardEnd:board?.endDate||null,linkEnd:links[0]?.endDate||null});
    const endInp=form.querySelector<HTMLInputElement>('[name="inEndDate"]');
    const hint=form.querySelector<HTMLElement>('[data-coord-limit-hint]');
    if(endInp&&limit.date)endInp.value=limit.date;
    if(hint)hint.textContent=limit.reason;
   }
  }
 });
 document.addEventListener('click',e=>{if(e.target instanceof Element&&e.target.closest('[data-board-history-clear]')){historyFilter={query:'',state:''};const q=document.querySelector<HTMLInputElement>('[data-board-history-query]'),s=document.querySelector<HTMLSelectElement>('[data-board-history-state]');if(q)q.value='';if(s)s.value='';applyHistoryFilter();}});

 document.addEventListener('portal:navigationchange',e=>{generation++;clear();if(['diretoria-competencias','historico-diretorias'].includes((e as CustomEvent).detail?.rota?.id))void load();});
 document.addEventListener('click',e=>{
  if(!(e.target instanceof Element)||e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  const api=(window as unknown as {PortalGeapaApi?:GovApi}).PortalGeapaApi;
  const advBtn=e.target.closest<HTMLElement>('[data-advisor-action]');
  if(advBtn&&current&&current.advisors){
   const adv=current.advisors[Number(advBtn.dataset.advisorIndex)];if(!adv)return;
   const act=advBtn.dataset.advisorAction;
   if(act==='permissions'){location.hash='/configuracoes';return;}
   if(act==='end'){queueProcedureContext({type:'ADVISOR_END',boardId:adv.boardId,personId:adv.personId,functionId:adv.functionId});closeDialog();location.hash='/admin/gestao-institucional/governance';return;}
   if((act==='update'||act==='replace')&&api){
    closeDialog();
    const modal=document.createElement('div');modal.className='modal-backdrop geapa-board-modal';modal.hidden=true;
    modal.innerHTML=`<section class="modal-panel geapa-board-panel" role="dialog" aria-modal="true"><header class="modal-topbar"><h2>Carregando…</h2><button type="button" data-admin-modal-close aria-label="Fechar">×</button></header><p>Consultando opções canônicas e delegações dependentes…</p></section>`;
    document.body.append(modal);dialog=modal;openDetailDialog(modal,()=>{modal.remove();if(dialog===modal)dialog=undefined;activeCoordCatalog=undefined;});
    void(async()=>{
     try{
      const catalog=await fetchGovCatalog(api);
      activeCoordCatalog=catalog;
      modal.innerHTML=act==='update'?renderAdvisorUpdateModal(adv,catalog):renderCoordinatedAdvisorReplaceModal(adv,catalog);
      if(act==='replace'){
       const pClient=resolvePermissionsClientFromHost();
       const permSlot=modal.querySelector<HTMLElement>('[data-coord-inline-perms]');
       if(pClient&&permSlot){
        try{
         const opts=await pClient.read({view:'OPTIONS',boardId:adv.boardId});
         const caps=(opts.capabilities||[]).filter(c=>c.areaScopeKey===adv.scopeKey&&c.operationalTargetAvailable);
         if(caps.length){
          permSlot.innerHTML=`<fieldset><legend>Permissões delegáveis para o sucessor (opcional)</legend>${caps.map(c=>`<label class="geapa-check-row"><input type="checkbox" name="inPerms" value="${esc(c.code)}" data-scope="${esc(c.areaScopeKey)}"> <span>${esc(CAPABILITY_LABELS[c.code]||c.label)}</span></label>`).join('')}</fieldset>`;
         }
        }catch{permSlot.innerHTML='<p class="geapa-field-hint">Módulo de delegações indisponível neste ambiente.</p>';}
       }
      }
     }catch(err){modal.innerHTML=`<section class="modal-panel geapa-board-panel" role="dialog" aria-modal="true"><header class="modal-topbar"><h2>Indisponível</h2><button type="button" data-admin-modal-close aria-label="Fechar">×</button></header><p role="alert">${esc(err instanceof Error?err.message:'Falha ao carregar opções.')}</p></section>`;}
    })();
    return;
   }
  }
  const procedure=e.target.closest<HTMLElement>('[data-office-procedure]');
  if(procedure&&current){
   const office=current.items.find(o=>o.personId===procedure.dataset.officePerson),action=office?.procedureActions?.[Number(procedure.dataset.officeProcedure)];
   if(action&&current.validUntil>Date.now()){
    if(action.type==='DIRECTOR_REPLACE'&&office&&api){
     closeDialog();
     const modal=document.createElement('div');modal.className='modal-backdrop geapa-board-modal';modal.hidden=true;
     modal.innerHTML=`<section class="modal-panel geapa-board-panel" role="dialog" aria-modal="true"><header class="modal-topbar"><h2>Carregando…</h2><button type="button" data-admin-modal-close aria-label="Fechar">×</button></header><p>Consultando candidatos elegíveis e atos pendentes…</p></section>`;
     document.body.append(modal);dialog=modal;openDetailDialog(modal,()=>{modal.remove();if(dialog===modal)dialog=undefined;activeCoordCatalog=undefined;});
     void(async()=>{
      try{
       const catalog=await fetchGovCatalog(api);
       activeCoordCatalog=catalog;
       modal.innerHTML=renderCoordinatedDirectorReplaceModal(office,catalog);
      }catch(err){modal.innerHTML=`<section class="modal-panel geapa-board-panel" role="dialog" aria-modal="true"><header class="modal-topbar"><h2>Indisponível</h2><button type="button" data-admin-modal-close aria-label="Fechar">×</button></header><p role="alert">${esc(err instanceof Error?err.message:'Falha ao carregar opções.')}</p></section>`;}
     })();
     return;
    }
    queueProcedureContext(action);closeDialog();location.hash='/admin/gestao-institucional/governance';
   }
   return;
  }
  const hb=e.target.closest<HTMLElement>('[data-board-history-detail]'),hc=e.target.closest<HTMLElement>('[data-board-history-card]');if(hc&&current&&(hb||!e.target.closest('button,a,input,select,summary'))){if(current.validUntil<=Date.now())return;const b=current.history?.records.find(b=>b.id===hc.dataset.boardHistoryCard);if(b){closeDialog();const m=document.createElement('div');m.className='modal-backdrop';m.hidden=true;m.innerHTML=boardHistoryDetail(b);document.body.append(m);dialog=m;openDetailDialog(m,()=>{m.remove();if(dialog===m)dialog=undefined;});}return;}if(e.target.closest('[data-board-refresh]')){void load();return;}const button=e.target.closest<HTMLElement>('[data-board-detail]'),card=e.target.closest<HTMLElement>('[data-board-office]');if(!card?.closest('#placeholder-content')||(!button&&(e.target.closest('button,a,input,select,summary')||window.getSelection()?.toString())))return;const value=button?.dataset.boardDetail??card.dataset.boardOffice;if(value!==undefined&&/^\d+$/.test(value)){if(!button)card.querySelector<HTMLElement>('[data-board-detail]')?.focus();showDetails(Number(value));}
 });
 document.addEventListener('submit',e=>{
  if(!(e.target instanceof HTMLFormElement))return;
  const api=(window as unknown as {PortalGeapaApi?:GovApi}).PortalGeapaApi;
  if(e.target.matches('[data-advisor-update-form]')){
   e.preventDefault();const form=e.target,fb=form.querySelector<HTMLElement>('[data-advisor-update-feedback]');if(!fb||!api)return;
   const f=new FormData(form),fn=form.dataset.fn||'',person=form.dataset.person||'',board=form.dataset.board||'',endDate=String(f.get('endDate')||'').trim(),purpose=String(f.get('purpose')||'').trim(),duties=String(f.get('duties')||'').trim(),attrs=f.getAll('attributions').map(String).filter(Boolean);
   fb.textContent='Conferindo alterações e delegações dependentes…';
   void(async()=>{try{
    const g=await fetchGovCatalog(api);
    const prev=await api.apiPost('/admin/gestao-institucional/governanca/editar',{payload:JSON.stringify({phase:'preview',payload:{action:'BP_ADVISOR_UPDATE',id:'',expectedRevision:g.revision,expectedRecordRevision:0,reason:'',update:{boardId:board,personId:person,functionId:fn,endDate,attributions:attrs,...(purpose?{purpose}:{}),...(duties?{duties}:{})}}})});
    if(!prev.ok||!prev.data?.request)throw Error(prev.message||'Não foi possível conferir a atualização.');
    fb.innerHTML=`<div class="geapa-preview-box"><p class="geapa-preserve-lines">${esc(prev.data.preview?.value||'Confira a atualização.')}</p><button type="button" class="primary-button" data-advisor-update-confirm>Confirmar atualização</button></div>`;
    const btn=fb.querySelector<HTMLButtonElement>('[data-advisor-update-confirm]');
    if(btn)btn.onclick=async()=>{btn.disabled=true;try{const exec=await api.apiPost('/admin/gestao-institucional/governanca/editar',{payload:JSON.stringify({phase:'execute',payload:prev.data!.request})});if(!exec.ok||exec.data?.state!=='COMPLETED')throw Error(exec.message||'Falha ao salvar atualização.');closeDialog();await load();}catch(err){fb.textContent=err instanceof Error?err.message:'Falha na operação.';}};
   }catch(err){fb.textContent=err instanceof Error?err.message:'Falha na conferência.';}})();
   return;
  }
  if(e.target.matches('[data-advisor-replace-form]')){
   e.preventDefault();const form=e.target,fb=form.querySelector<HTMLElement>('[data-advisor-replace-feedback]');if(!fb||!api)return;
   const f=new FormData(form),val=(k:string)=>String(f.get(k)||'').trim();
   const outFn=form.dataset.fn||'',outPerson=form.dataset.outPerson||'',board=form.dataset.board||'',respFn=form.dataset.resp||'',scope=form.dataset.scope||'';
   const inPerson=val('inPersonId'),inLink=val('inLinkId'),inStart=val('inStartDate'),inEnd=val('inEndDate'),outEnd=val('outEndDate'),outReason=val('outReason'),outNote=val('outReasonNote'),intReason=val('interventionReason');
   const inAttrs=f.getAll('inAttributions').map(String).filter(Boolean);
   const inPerms=f.getAll('inPerms').map(String).filter(Boolean);
   const runState={
    step1:{createdId:'',revision:0,recordRevision:0,enacted:false,functionId:''},
    step2:{createdId:'',revision:0,recordRevision:0,enacted:false,functionId:''},
    pendingCaps:[...inPerms]
   };
   const executeSeq=async(btn:HTMLButtonElement)=>{
    btn.disabled=true;
    try{
     let g=await fetchGovCatalog(api);
     if(!runState.step1.enacted){
      fb.textContent=runState.step1.createdId?'Etapa 1/2: retomando efetivação do encerramento…':'Etapa 1/2: encerrando assessoria anterior…';
      await runStep(api,{action:'BP_CREATE',id:'',expectedRevision:g.revision,expectedRecordRevision:0,reason:intReason,proposal:{type:'ADVISOR_END',boardId:board,documents:[],target:{personId:outPerson,functionId:outFn,endDate:outEnd,reason:outReason,...(outReason==='OTHER'?{reasonNote:outNote}:{})}}},runState.step1,true);
      g=await fetchGovCatalog(api);
     }
     if(!runState.step2.enacted){
      fb.textContent=runState.step2.createdId?'Etapa 2/2: retomando efetivação da nomeação do sucessor…':'Etapa 2/2: nomeando sucessor…';
      await runStep(api,{action:'BP_CREATE',id:'',expectedRevision:g.revision,expectedRecordRevision:0,reason:intReason,proposal:{type:'ADVISOR_APPOINTMENT',boardId:board,documents:[],target:{personId:inPerson,linkId:inLink,responsibleFunctionId:respFn,startDate:inStart,endDate:inEnd,...(inAttrs.length?{attributions:inAttrs}:{})}}},runState.step2,true);
     }
     if(runState.pendingCaps.length&&runState.step2.functionId){
      const pClient=resolvePermissionsClientFromHost();
      if(pClient){
       fb.textContent='Aplicando permissões delegáveis explicitamente selecionadas…';
       const expMs=Date.parse(inEnd+'T23:59:59-04:00');
       while(runState.pendingCaps.length){
        const cap=runState.pendingCaps[0]!;
        const pr=await pClient.preview({action:'GRANT_ISSUE',grantKind:'ADVISOR_DELEGATION',boardId:board,targetAreaScopeKey:scope,scopeKeys:[scope],granteePersonId:inPerson,granteeFunctionId:runState.step2.functionId,capabilities:[cap],grantScopeMode:'AREA',expiresAt:expMs,singleUse:false,justification:'Delegação explícita na substituição coordenada de assessoria.'});
        await pClient.execute(pr.request);
        runState.pendingCaps.shift();
       }
      }
     }
     closeDialog();await load();
    }catch(err){
     const msg=err instanceof Error?err.message:'Falha durante a substituição.';
     const statusNote=runState.step2.enacted
      ?'Saída e nomeação concluídas; resta concluir as delegações selecionadas.'
      :runState.step2.createdId
       ?'Etapa 1 concluída. Nomeação do sucessor já registrada ('+runState.step2.createdId+'), aguardando efetivação.'
       :runState.step1.enacted
        ?'Etapa 1 (encerramento) já concluída e preservada.'
        :runState.step1.createdId
         ?'Encerramento já registrado ('+runState.step1.createdId+'), aguardando efetivação.'
         :'Nenhuma alteração foi concluída.';
     const retryLabel=runState.step2.enacted
      ?'Retomar delegações pendentes'
      :runState.step2.createdId
       ?'Retomar efetivação do sucessor'
       :runState.step1.enacted
        ?'Retomar nomeação do sucessor'
        :runState.step1.createdId
         ?'Retomar efetivação do encerramento'
         :'';
     fb.innerHTML=`<p role="alert">${esc(msg)}</p><p>${esc(statusNote)}</p>${retryLabel?`<button type="button" class="primary-button" data-coord-retry>${esc(retryLabel)}</button>`:''}`;
     const rBtn=fb.querySelector<HTMLButtonElement>('[data-coord-retry]');
     if(rBtn)rBtn.onclick=()=>void executeSeq(rBtn);
    }
   };
   fb.innerHTML=`<div class="geapa-preview-box"><strong>Conferência conjunta</strong><p>Saída: ${esc(outFn)} em ${esc(date(outEnd))} (delegações dependentes revogadas; zero transferência automática).</p><p>Entrada: ${esc(inPerson)} de ${esc(date(inStart))} até ${esc(date(inEnd))}${inPerms.length?' · '+inPerms.length+' permissão(ões) selecionada(s)':' · sem permissões adicionais'}.</p><button type="button" class="primary-button" data-coord-confirm>Confirmar substituição coordenada</button></div>`;
   const cBtn=fb.querySelector<HTMLButtonElement>('[data-coord-confirm]');
   if(cBtn)cBtn.onclick=()=>void executeSeq(cBtn);
   return;
  }
  if(e.target.matches('[data-director-replace-form]')){
   e.preventDefault();const form=e.target,fb=form.querySelector<HTMLElement>('[data-director-replace-feedback]');if(!fb||!api)return;
   const f=new FormData(form),val=(k:string)=>String(f.get(k)||'').trim();
   const outPerson=form.dataset.outPerson||'',board=form.dataset.board||'',roleId=form.dataset.role||'',existingExitId=form.dataset.exitId||'';
   const inPerson=val('inPersonId'),inLink=val('inLinkId'),inStart=val('inStartDate'),inEnd=val('inEndDate'),outEnd=val('outEndDate'),outReason=val('outReason');
   const runState={
    step1:{createdId:existingExitId,revision:0,recordRevision:0,enacted:Boolean(existingExitId),functionId:''},
    step2:{createdId:'',revision:0,recordRevision:0,enacted:false,functionId:''}
   };
   const executeSeq=async(btn:HTMLButtonElement)=>{
    btn.disabled=true;
    try{
     let g=await fetchGovCatalog(api);
     if(!runState.step1.enacted){
      const outFn=(current?.items.find(o=>o.personId===outPerson&&o.boardId===board)?.tenure?.segments?.[0]?.idVigencia)||'';
      fb.textContent=runState.step1.createdId?'Etapa 1/2: retomando efetivação da dispensa…':'Etapa 1/2: dispensando ocupante atual…';
      await runStep(api,{action:'BP_CREATE',id:'',expectedRevision:g.revision,expectedRecordRevision:0,reason:'',proposal:{type:'ADMINISTRATIVE_DISMISSAL',boardId:board,documents:[],target:{personId:outPerson,functionId:outFn,endDate:outEnd,reasonCode:'REPLACEMENT',reason:outReason}}},runState.step1,true);
      g=await fetchGovCatalog(api);
     }
     if(!runState.step2.enacted){
      fb.textContent=runState.step2.createdId?'Etapa 2/2: retomando efetivação da nomeação do sucessor…':'Etapa 2/2: nomeando sucessor…';
      await runStep(api,{action:'BP_CREATE',id:'',expectedRevision:g.revision,expectedRecordRevision:0,reason:'',proposal:{type:'DIRECTOR_APPOINTMENT',boardId:board,documents:[],target:{personId:inPerson,linkId:inLink,roleId,startDate:inStart,endDate:inEnd}}},runState.step2,true);
     }
     closeDialog();await load();
    }catch(err){
     const msg=err instanceof Error?err.message:'Falha durante a substituição.';
     const statusNote=runState.step2.createdId
      ?'A saída/renúncia está preservada. Nomeação do sucessor já registrada ('+runState.step2.createdId+'), aguardando efetivação.'
      :runState.step1.enacted
       ?'A saída/renúncia do ocupante anterior está preservada com eficácia integral.'
       :runState.step1.createdId
        ?'Dispensa já registrada ('+runState.step1.createdId+'), aguardando efetivação.'
        :'Nenhuma alteração foi concluída.';
     const retryLabel=runState.step2.createdId
      ?'Retomar efetivação do sucessor'
      :runState.step1.enacted
       ?'Retomar nomeação do sucessor'
       :runState.step1.createdId
        ?'Retomar efetivação da dispensa'
        :'';
     fb.innerHTML=`<p role="alert">${esc(msg)}</p><p>${esc(statusNote)}</p>${retryLabel?`<button type="button" class="primary-button" data-coord-retry>${esc(retryLabel)}</button>`:''}`;
     const rBtn=fb.querySelector<HTMLButtonElement>('[data-coord-retry]');
     if(rBtn)rBtn.onclick=()=>void executeSeq(rBtn);
    }
   };
   fb.innerHTML=`<div class="geapa-preview-box"><strong>Conferência conjunta</strong><p>Saída: ${existingExitId?'renúncia já registrada preservada ('+esc(existingExitId)+')':'dispensa administrativa em '+esc(date(outEnd))}.</p><p>Entrada: ${esc(inPerson)} de ${esc(date(inStart))} até ${esc(date(inEnd))}.</p><button type="button" class="primary-button" data-coord-confirm>Confirmar substituição coordenada</button></div>`;
   const cBtn=fb.querySelector<HTMLButtonElement>('[data-coord-confirm]');
   if(cBtn)cBtn.onclick=()=>void executeSeq(cBtn);
  }
 });
 document.addEventListener('portal:act-session-cleared',()=>{generation++;clear();if(['diretoria-competencias','historico-diretorias'].includes((window as PortalWindow).PortalGeapaNavigation?.getRotaAtual()||''))document.getElementById('placeholder-content')?.replaceChildren();});
 watchManifestationRestoration({container:()=>document.getElementById('placeholder-content'),isCurrent:()=>['diretoria-competencias','historico-diretorias'].includes((window as PortalWindow).PortalGeapaNavigation?.getRotaAtual()||''),onRestore:()=>{void load();}});
}
