import {esc,icon,header,statusBadge,formatDateTimePtBr,techDetails,detailFacts,detailSection} from './design-system.mjs';
export type ParameterCategory='GEAPA'|'PORTAL';
export type Parameter={effect?:ParameterCategory;group?:string;blockedReason?:string|null;id:string;title:string;description:string;module:string;type:string;documentaryValue:string;value:boolean|number|null;allowedValues?:number[];revision:number;mode:'DIRECT'|'AWARENESS'|'APPROVAL'|null;limits:string;consumer:string;actions:Record<string,boolean>;history:{at:number;action:string;reason:string;actorPersonId:string;revisionAfter:number;operationId:string}[];proposals?:Proposal[];competentRoles?:string[];updatedAt:number|null};
type Proposal={mode?:Parameter['mode'];compatibility?:string;id:string;revision:number;state:string;value:boolean|number;reason:string;proposerPersonId:string;expiresAt:number;actions:string[]};
const values=(v:boolean|number|null)=>v===null?'Não integrado':typeof v==='number'?String(v):v?'SIM':'NAO';
const mode=(v:Parameter['mode'])=>v==='DIRECT'?'Alteração direta':v==='AWARENESS'?'Ciência de outro responsável':v==='APPROVAL'?'Aprovação por outro responsável':'Competência pendente';
const actionLabel:Record<string,string>={PROPOSE:'Propor alteração',ACKNOWLEDGE:'Registrar ciência',APPROVE:'Aprovar proposta',REJECT:'Rejeitar proposta',ACTIVATE:'Ativar proposta'};
// Compatibility is limited to the three known technical IDs from the old Core.
// Unknown records never acquire a category or editing authority by inference.
export function parameterCategory(p:Parameter):ParameterCategory|null{
 if(p.effect==='GEAPA'||p.effect==='PORTAL')return p.effect;
 return ['ATIVIDADES_DESTACAR_PROXIMA','ATIVIDADES_ITENS_POR_PAGINA','APRESENTACOES_ITENS_POR_PAGINA','ATIVIDADES_PRELOAD_DETALHES','ATIVIDADES_PRELOAD_LIMITE','PORTAL_MIDIA_TAMANHO_MAX_KB','PORTAL_MIDIA_RESOLUCAO_MAX','PORTAL_MIDIA_QUALIDADE_WEBP','PORTAL_MIDIA_ITENS_POR_PAGINA'].includes(p.id)?'PORTAL':null;
}
export function parameterNavigation(category:ParameterCategory):string{
 return '<nav role="tablist" class="geapa-module-tabs institutional-tabs" aria-label="Parâmetros operacionais">'+(['GEAPA','PORTAL'] as const).map(id=>'<button type="button" role="tab" id="parameter-tab-'+id+'" aria-controls="parameter-panel" aria-selected="'+(category===id)+'" tabindex="'+(category===id?0:-1)+'" data-parameter-tab="'+id+'">'+(id==='PORTAL'?'Portal':'GEAPA')+'</button>').join('')+'</nav>';
}
export function parameterCards(items:{parameter:Parameter;status:string}[],query='',kind='',filters:{type?:string;status?:string;competence?:string}={},category:ParameterCategory='PORTAL'):string{
 const classified=items.map((r,i)=>({...r,index:i})).filter(r=>parameterCategory(r.parameter)===category);
 const rows=classified.filter(r=>(!filters.type||r.parameter.type===filters.type)&&(!filters.status||r.status===filters.status)&&(!filters.competence||r.parameter.competentRoles?.includes(filters.competence)));
 const select=(name:string,label:string,values:[string,string][],selected='')=>'<label>'+label+'<select name="'+name+'"><option value="">Todos</option>'+values.map(([v,l])=>'<option value="'+esc(v)+'" '+(selected===v?'selected':'')+'>'+esc(l)+'</option>').join('')+'</select></label>';

 const renderRow=({parameter:p,status,index:i}:{parameter:Parameter;status:string;index:number})=>`<article class="geapa-setting-row" data-institutional-card="${i}"><div class="geapa-setting-info"><h3>${esc(p.title)}</h3><p>${esc(p.description)}</p><div class="geapa-setting-meta"><span class="geapa-record-subid">${esc(p.id)}</span><span>Módulo: ${esc(p.module)}</span><span>Controle: ${esc(mode(p.mode))}</span><span>Competência: ${esc((p.competentRoles||[]).map(r=>r==='PRESIDENTE'?'Presidência':r==='DIRETOR_ADMINISTRATIVO'?'Administração':r).join(' · ')||'Aguardando definição')}</span></div></div><div class="geapa-setting-value"><span class="geapa-setting-effective">${esc(values(p.value))}</span>${statusBadge(status==='INTEGRATED'?'Integrado':'Edição indisponível',status==='INTEGRATED'?'completed':'neutral')}<small class="geapa-record-subid">${p.revision?'Revisão '+p.revision:'Aguardando integração'}</small></div><div class="geapa-setting-actions"><button type="button" class="secondary-button compact-button" data-institutional-detail="${i}" aria-haspopup="dialog">Gerenciar</button></div></article>`;
 const renderRows=():string=>{
  if(!rows.length)return '<div class="geapa-settings-list"><p role="status">'+(!classified.length&&!query&&!kind&&category==='GEAPA'?'Nenhum parâmetro operacional institucional cadastrado nesta consulta.':'Nenhum parâmetro corresponde aos filtros desta subaba.')+'</p></div>';
  const hasGroups=rows.some(r=>!!r.parameter.group);
  if(!hasGroups)return '<div class="geapa-settings-list">'+rows.map(renderRow).join('')+'</div>';
  const groupOrder:string[]=[];
  const byGroup=new Map<string,typeof rows>();
  for(const r of rows){const g=r.parameter.group||'Outras configurações';if(!byGroup.has(g)){groupOrder.push(g);byGroup.set(g,[]);}byGroup.get(g)!.push(r);}
  return groupOrder.map(g=>`<section class="geapa-setting-group"><h3 class="geapa-setting-group-title">${esc(g)}</h3><div class="geapa-settings-list">${byGroup.get(g)!.map(renderRow).join('')}</div></section>`).join('');
 };

 return '<div class="geapa-pattern geapa-pattern-settings">'+header('Parâmetros operacionais','Configurações administrativas. Exigências normativas permanecem nos instrumentos de origem.','<button type="button" data-institutional-refresh>Atualizar</button><button type="button" data-institutional-recover>Consultar último envio</button>')+
 parameterNavigation(category)+'<section role="tabpanel" id="parameter-panel" aria-labelledby="parameter-tab-'+category+'"><p class="geapa-board-notice">'+(category==='PORTAL'?'Preferências visuais e paginação por módulo. Itens habilitados podem ser alterados diretamente por responsável competente, com justificativa e histórico. Os parâmetros de pré-carregamento permanecem bloqueados.':'Parâmetros administrativos com efeitos institucionais. O cadastro e a alteração serão disponibilizados em entrega posterior.')+'</p>'+
 `<form data-institutional-search class="geapa-list-toolbar-box institutional-search"><label>Buscar<input name="query" type="search" maxlength="80" value="${esc(query)}"></label><label>Módulo<select name="kind"><option value="">Todos</option><option ${kind==='Atividades'?'selected':''}>Atividades</option><option ${kind==='Apresentações'?'selected':''}>Apresentações</option><option ${kind==='Área Pública'?'selected':''}>Área Pública</option></select></label>${select('parameterType','Tipo',[['BOOLEAN','SIM / NAO'],['INTEGER','Número inteiro']],filters.type)}${select('parameterStatus','Situação',[['INTEGRATED','Integrado'],['NOT_INTEGRATED','Não integrado']],filters.status)}${select('parameterCompetence','Competência',[...new Set(items.flatMap(r=>r.parameter.competentRoles||[]))].map(r=>[r,r==='PRESIDENTE'?'Presidência':r==='DIRETOR_ADMINISTRATIVO'?'Administração':r] as [string,string]),filters.competence)}<button type="submit">Buscar</button></form><p class="geapa-results" role="status">${rows.length} configurações na consulta</p>`+renderRows()+'</section></div>';
}
export function parameterDetail(p:Parameter):string{
 const facts:[string,string][]=[['Valor documental',p.documentaryValue],['Valor efetivo',values(p.value)],['Tipo',p.type],['Controle de alteração',mode(p.mode)],['Revisão',String(p.revision)],...(Array.isArray(p.allowedValues)&&p.allowedValues.length?[['Valores permitidos',p.allowedValues.join(', ')] as [string,string]]:[]),['Limites',p.limits]];
 return detailSection('Configuração operacional',detailFacts(facts))+
 techDetails('Referência técnica do parâmetro',[['Identificador',p.id],['Consumidor',p.consumer]])+
 (p.actions.PROPOSE?'<button type="button" data-parameter-action="PROPOSE">'+(p.mode==='DIRECT'?(p.type==='INTEGER'?(p.id.startsWith('PORTAL_MIDIA_')?'Alterar configuração':'Alterar quantidade'):'Alterar destaque'):'Propor alteração')+'</button>':'<p class="geapa-restricted-note" role="note">'+icon('lock',14)+' '+esc(p.blockedReason||'Edição indisponível neste escopo.')+' Consulte <a href="#/admin/pessoas/perfis-permissoes">Perfis e permissões</a>.</p>')+
 (p.proposals?.length?detailSection('Propostas recentes',p.proposals.map(q=>`<article><h3>${esc(q.state)} · ${values(q.value)}</h3><p>${esc(q.reason)}</p><p>${esc(mode(q.mode??null))}${q.compatibility==='STALE_BASE'?' · Base superada; sem execução disponível.':''}</p><p>Responsável: ${esc(q.proposerPersonId)} · revisão ${q.revision}</p>${q.actions.map(action=>`<button type="button" data-parameter-action="${action}" data-parameter-proposal="${esc(q.id)}">${esc(actionLabel[action])}</button>`).join('')}</article>`).join('')):'')+
 detailSection('Histórico',p.history.length?p.history.map(h=>`<p>${esc(formatDateTimePtBr(h.at))} · ${esc(h.action)} · ${esc(h.actorPersonId)} · revisão ${h.revisionAfter}</p><p>${esc(h.reason)}</p><small class="geapa-record-subid">Recibo ${esc(h.operationId)}</small>`).join(''):'<p>Nenhuma alteração registrada neste parâmetro.</p>');
}
export function parameterForm(p:Parameter,action:string,proposalId=''):string{
 const proposal=p.proposals?.find(q=>q.id===proposalId);
 const isInt=p.type==='INTEGER';
 const isMediaInt=p.id.startsWith('PORTAL_MIDIA_');
 const heading=action==='PROPOSE'&&p.mode==='DIRECT'?(isInt?(isMediaInt?'Alterar configuração':'Alterar quantidade'):'Alterar destaque'):actionLabel[action];
 const guidance=isInt?(isMediaInt?`A mudança ajusta o limite operacional de mídia no módulo ${p.module} (${p.limits}).`:`A mudança define o padrão de itens por página no módulo ${p.module}.`):'A mudança afeta somente o destaque visual, sem remover atividades.';
 const allowed=Array.isArray(p.allowedValues)&&p.allowedValues.length?p.allowedValues:[10,15,20,25,30];
 const currentSelect=isInt
  ?allowed.map(n=>`<option value="${n}" ${(proposal?.value??p.value??15)===n?'selected':''}>${n}</option>`).join('')
  :`<option value="true" ${(proposal?.value??!p.value)?'selected':''}>SIM</option><option value="false" ${(proposal?.value??!p.value)?'':'selected'}>NAO</option>`;
 return `<section class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="parameter-title"><header class="modal-topbar"><h2 id="parameter-title">${esc(heading)}: ${esc(p.title)}</h2><button type="button" data-admin-modal-close aria-label="Fechar">×</button></header><p>Valor atual: ${esc(values(p.value))} · revisão ${p.revision}</p><p>${esc(mode(action==='PROPOSE'?p.mode:proposal?.mode??p.mode))}. ${esc(guidance)}</p><form data-parameter-form data-action="${esc(action)}" data-proposal="${esc(proposalId)}" data-proposal-revision="${proposal?.revision||0}"><label>Valor proposto<select name="value" ${action!=='PROPOSE'?'disabled':''}>${currentSelect}</select></label><label>Justificativa<textarea name="reason" minlength="10" maxlength="1000" required></textarea></label><div data-institutional-edit-feedback role="status" aria-live="polite"></div><button type="submit">Revisar operação</button></form></section>`;
}
export function parameterEvidenceDetail(v:any):string{
 return detailSection('Valor normativo e integração',detailFacts([['Valor documental',v.documentedValue||'Não informado'],['Valor efetivo',v.effectiveValue??'Não comprovado nesta consulta'],['Unidade',v.unit],['Dispositivo',v.basis||'Sem fundamento explícito'],['Revisão canônica',String(v.effectiveRevision??'Não identificada')],['Integração',v.integration],['Consumidores',(v.consumers||[]).join(' · ')]]))+
 '<p>Alterações normativas exigem deliberação, comprovação de vigência, avaliação de impacto e ativação separada. Nenhum editor livre está habilitado.</p>'+(v.conflicts||[]).map((s:string)=>`<p role="note">${esc(s)}</p>`).join('')+'<p>Histórico de alterações efetivas não consolidado nesta consulta; a proveniência documental permanece disponível.</p>';
}
