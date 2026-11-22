import {esc,header,badge,detailFacts,detailSection,openDetailDialog,closeDetailDialog,textMatches} from './design-system.mjs';

export type Axis={
 code:string;
 order:number;
 roman:string;
 name:string;
 shortName:string;
 formLabel:string;
 summary:string;
 active:boolean;
 documentedUpdatedAt:string;
 examples:string[];
 keywords:string[];
 disciplines:string[];
 guide:{
  scope:string;
  examples:string[];
  keywords:string[];
  disciplines:string[];
 };
 administrativeNotes?:string;
 reference?:{
  path:string;
  revision:number;
 };
};

export type AxisProposal={
 id:string;
 expectedRevision:number;
 targetRevision:number;
 proposer:string;
 proposerName:string;
 title:string;
 basis:string;
 changeType:'STRUCTURAL'|'EDITORIAL';
 details?:string[];
 days:number;
 createdAt:number;
 openedAt:number;
 deadline:number;
 rule:string;
 state:string;
 effectiveState?:string;
 electorate:{
  people:{personId:string;name:string}[];
 };
 votes:{
  personId:string;
  name:string;
  choice:string;
  at:number;
  reason?:string;
 }[];
 proposedItems:Axis[];
 contentHash:string;
 closedAt?:number;
 enactedAt?:number;
 enactedRevision?:number;
};

export type Directory={
 schemaVersion:string;
 revision:number;
 contentHash:string;
 items:Axis[];
 current?:{
  id:string;
  revision:number;
  contentHash:string;
  documentedUpdatedAt:string;
  items:Axis[];
  sources?:unknown[];
 };
 draft?:{
  id:string;
  revision:number;
  contentHash:string;
  documentedUpdatedAt:string;
  items:Axis[];
  changeType?:string;
  basis?:string;
  updatedAt?:string;
 }|null;
 proposal?:AxisProposal|null;
 history?:{
  revision:number;
  contentId:string;
  publishedAt?:string;
  publishedBy?:string;
  reason?:string;
  itemCount?:number;
 }[];
 rights?:{
  canManage:boolean;
  canPublish:boolean;
  canVote?:boolean;
 };
 validUntil?:number;
};

type Section={id:string;title:string;subtitle:string;text:string;order:number};
type Page={id:string;schemaVersion:string;published:boolean;sanitized:boolean;revision:number;sourceHash:string;title:string;subtitle:string;sections:Section[]};

const need=(v:unknown):void=>{if(!v)throw Error('Não foi possível validar a publicação dos eixos.');};

export function parsePublicAxes(value:{index:Page;pages:Page[]}):Directory{
 const {index,pages}=value;
 need(index?.id==='eixos-tematicos'&&Array.isArray(index.sections)&&index.sections.length>=1&&pages?.length===index.sections.length&&/^[a-f0-9]{64}$/.test(index.sourceHash));
 for(const p of [index,...pages])need(p.schemaVersion==='geapa-public-v2.1'&&p.published===true&&p.sanitized===true&&p.sourceHash===index.sourceHash&&p.revision===index.revision&&p.revision>0);
 const items=index.sections.map((s,i)=>{
  const p=pages[i];
  need(p&&p.id===s.id&&s.order===i+1);
  const sections=new Map(p!.sections.map(x=>[x.id,x]));
  need(sections.size===9&&p!.sections.length===9);
  const text=(id:string)=>{const v=sections.get(id)?.text;need(typeof v==='string'&&v.length>0&&v.length<=8000);return v!;},list=(id:string)=>text(id).split('\n');
  const identity=list('identity');
  need(identity.length===6&&identity[0]===s.subtitle);
  return {
   code:identity[0]!,
   order:s.order,
   roman:identity[1]!,
   name:p!.title,
   shortName:identity[2]!,
   formLabel:identity[3]!,
   summary:p!.subtitle,
   active:identity[4]==='Ativo',
   documentedUpdatedAt:identity[5]!,
   examples:list('examples'),
   keywords:list('keywords'),
   disciplines:list('disciplines'),
   guide:{
    scope:text('scope'),
    examples:list('guide-examples'),
    keywords:list('guide-keywords'),
    disciplines:list('guide-disciplines')
   }
  };
 });
 return {schemaVersion:'axis-directory-v1',revision:index.revision,contentHash:index.sourceHash,items};
}

export function filteredAxes(items:Axis[],query:string):Axis[]{
 return items.filter(x=>textMatches([x.code,x.roman,x.name,x.shortName,x.formLabel,x.summary,x.guide.scope,...x.keywords,...x.examples,...x.disciplines,...x.guide.keywords,...x.guide.examples,...x.guide.disciplines].join(' '),query)).sort((a,b)=>a.order-b.order);
}

const list=(items:string[])=>'<ul>'+items.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>';

export function renderAxisDetail(x:Axis,revision:number,admin=false):string{
 return '<section class="modal-panel geapa-axis-dialog" role="dialog" aria-modal="true" aria-labelledby="axis-title"><div class="modal-topbar"><h2 id="axis-title">'+esc(x.roman+' — '+x.name)+'</h2><button type="button" class="secondary-button" data-admin-modal-close>Fechar</button></div>'+detailFacts([['Código',x.code],['Nome curto',x.shortName],['Rótulo de formulário',x.formLabel],['Situação',x.active?'Ativo':'Inativo']])+detailSection('O que abrange','<p>'+esc(x.guide.scope)+'</p>')+detailSection('Exemplos de temas','<h4>No guia orientativo</h4>'+list(x.guide.examples)+'<details><summary>Exemplos da planilha oficial</summary>'+list(x.examples)+'</details>')+detailSection('Palavras-chave',list([...new Set([...x.keywords,...x.guide.keywords])]))+detailSection('Disciplinas relacionadas',list(x.guide.disciplines)+'<details><summary>Classificação da planilha</summary>'+list(x.disciplines)+'</details>')+detailSection('Informações complementares','<p>Conteúdo orientativo, sem valor normativo. Guia de Eixos Temáticos GEAPA e planilha institucional.</p><p>Referência: Regimento Interno do GEAPA (2026). Esta transcrição não declara vigência normativa.</p>'+detailFacts([['Versão publicada',revision],['Atualização documentada',x.documentedUpdatedAt]])+(admin&&x.administrativeNotes?'<h4>Normalização administrativa</h4><p>'+esc(x.administrativeNotes)+'</p>':''))+'</section>';
}

export function renderAxes(items:Axis[],admin=false):string{
 return '<div class="geapa-axis-grid">'+items.map(x=>'<article class="geapa-record-card geapa-axis-card'+(x.active?'':' geapa-axis-card--inactive')+'" data-axis-card="'+esc(x.code)+'"><div class="geapa-axis-heading">'+badge(x.roman,true)+badge(x.active?'Ativo':'Inativo',x.active)+'<span>'+esc(x.code)+'</span></div><h2><button type="button" data-axis-detail="'+esc(x.code)+'">'+esc(x.name)+'</button></h2><p>'+esc(x.summary)+'</p>'+(admin?'<div class="geapa-axis-admin-actions"><button type="button" class="secondary-button" data-axis-edit="'+esc(x.code)+'">Editar</button><button type="button" class="secondary-button" data-axis-toggle-active="'+esc(x.code)+'">'+(x.active?'Desativar':'Ativar')+'</button><button type="button" class="secondary-button" data-axis-move-up="'+esc(x.code)+'" aria-label="Subir ordem"'+(x.order<=1?' disabled':'')+'>↑</button><button type="button" class="secondary-button" data-axis-move-down="'+esc(x.code)+'" aria-label="Descer ordem"'+(x.order>=items.length?' disabled':'')+'>↓</button></div>':'<span class="geapa-axis-more">Consultar eixo <span aria-hidden="true">↗</span></span>')+'</article>').join('')+'</div>'+(items.length?'':'<p role="status">Nenhum eixo corresponde à busca.</p>');
}

export function renderAxisEditModal(x:Axis,isNew=false):string{
 return '<section class="modal-panel geapa-axis-edit-dialog" role="dialog" aria-modal="true" aria-labelledby="axis-edit-title"><div class="modal-topbar"><h2 id="axis-edit-title">'+(isNew?'Cadastrar Novo Eixo Temático':'Editar Eixo — '+esc(x.name))+'</h2><button type="button" class="secondary-button" data-admin-modal-close>Fechar</button></div><form data-axis-edit-form><fieldset><label>Código do Eixo<input type="text" name="code" value="'+esc(x.code)+'" required pattern="[A-Z0-9_]{3,32}"'+(isNew?' placeholder="EIXO_09"':' readonly')+'>'+(isNew?'<small>Identificador estável alfanumérico (ex: EIXO_09). Não poderá ser alterado depois.</small>':'')+'</label><div class="geapa-form-row"><label>Ordem de exibição<input type="number" name="order" value="'+x.order+'" required min="1" max="99"></label><label>Numeral romano<input type="text" name="roman" value="'+esc(x.roman)+'" required placeholder="ex: IX"></label></div><label>Denominação oficial (Nome)<input type="text" name="name" value="'+esc(x.name)+'" required maxlength="1000"></label><div class="geapa-form-row"><label>Nome curto<input type="text" name="shortName" value="'+esc(x.shortName)+'" required maxlength="1000"></label><label>Rótulo de formulário<input type="text" name="formLabel" value="'+esc(x.formLabel)+'" required maxlength="1000"></label></div><label>Resumo temático<textarea name="summary" rows="3" required maxlength="1000">'+esc(x.summary)+'</textarea></label><label>Abrangência e escopo do Guia Oficial<textarea name="scope" rows="5" required maxlength="8000">'+esc(x.guide.scope)+'</textarea></label><label>Exemplos de temas (um por linha)<textarea name="examples" rows="4">'+esc(x.guide.examples.join('\n'))+'</textarea></label><label>Palavras-chave (uma por linha)<textarea name="keywords" rows="3">'+esc(x.guide.keywords.join('\n'))+'</textarea></label><label>Disciplinas relacionadas (uma por linha)<textarea name="disciplines" rows="3">'+esc(x.guide.disciplines.join('\n'))+'</textarea></label><label>Notas de normalização administrativa (restrito à Diretoria)<textarea name="administrativeNotes" rows="3" placeholder="Fundamento interno, observações e histórico">'+esc(x.administrativeNotes||'')+'</textarea><small>Informações privadas da gestão. Nunca exibidas na página pública.</small></label><label class="geapa-checkbox-label"><input type="checkbox" name="active"'+(x.active?' checked':'')+'> Eixo ativo para seleção em apresentações e parâmetros de ciclo</label><div class="geapa-form-actions"><button type="submit" class="primary-button">'+(isNew?'Adicionar eixo ao rascunho':'Salvar alterações no rascunho')+'</button><button type="button" class="secondary-button" data-admin-modal-close>Cancelar</button></div></fieldset></form></section>';
}

export function classifyChanges(currentItems:Axis[],nextItems:Axis[]):{changeType:'STRUCTURAL'|'EDITORIAL';details:string[]}{
 const pMap=new Map(currentItems.map(x=>[x.code,x]));
 let structural=false;
 const details:string[]=[];
 if(currentItems.length!==nextItems.length){
  structural=true;
  details.push('Quantidade de eixos alterada ('+currentItems.length+' -> '+nextItems.length+')');
 }
 for(const x of nextItems){
  const p=pMap.get(x.code);
  if(!p){
   structural=true;
   details.push('Novo eixo cadastrado ('+x.code+': '+x.name+')');
   continue;
  }
  if(p.name!==x.name){
   structural=true;
   details.push('Denominação (nome) de '+x.code+' alterada');
  }
  if(p.shortName!==x.shortName){
   structural=true;
   details.push('Nome curto de '+x.code+' alterado');
  }
  if(p.active!==x.active){
   structural=true;
   details.push('Situação de '+x.code+' alterada para '+(x.active?'Ativo':'Inativo'));
  }
  if(p.order!==x.order){
   structural=true;
   details.push('Ordem de '+x.code+' alterada ('+p.order+' -> '+x.order+')');
  }
  if(p.roman!==x.roman){
   structural=true;
   details.push('Numeral de '+x.code+' alterado ('+p.roman+' -> '+x.roman+')');
  }
 }
 return {changeType:structural?'STRUCTURAL':'EDITORIAL',details};
}

export function renderProposalBanner(prop:AxisProposal,currentVoterId?:string):string{
 const n=prop.electorate?.people?.length||0;
 const required=Math.floor(n/2)+1;
 const yesVotes=prop.votes.filter(v=>v.choice==='YES');
 const noVotes=prop.votes.filter(v=>v.choice==='NO');
 const abstainVotes=prop.votes.filter(v=>v.choice==='ABSTAIN');
 const myVote=currentVoterId?prop.votes.find(v=>v.personId===currentVoterId):undefined;
 const deadlineStr=new Date(prop.deadline).toLocaleDateString('pt-BR');
 
 let statusBadge=badge('Em deliberação',false);
 if(prop.state==='APPROVED')statusBadge=badge('Aprovada pela maioria absoluta',true);
 if(prop.state==='REJECTED')statusBadge=badge('Rejeitada pela Diretoria',false);
 if(prop.state==='ENACTED')statusBadge=badge('Efetivada na Revisão '+(prop.enactedRevision||prop.targetRevision),true);
 
 let actionsHtml='';
 if(prop.state==='OPEN'){
  actionsHtml='<form class="geapa-axis-vote-form" data-axis-vote-form data-proposal-id="'+esc(prop.id)+'">'+
   '<fieldset><legend>Manifestação de voto (Diretoria Vigente)</legend>'+
   '<div class="geapa-radio-group">'+
   '<label><input type="radio" name="choice" value="YES"'+(myVote?.choice==='YES'?' checked':'')+' required> Aprovar proposta</label>'+
   '<label><input type="radio" name="choice" value="NO"'+(myVote?.choice==='NO'?' checked':'')+' required> Rejeitar proposta</label>'+
   '<label><input type="radio" name="choice" value="ABSTAIN"'+(myVote?.choice==='ABSTAIN'?' checked':'')+' required> Abster-se</label>'+
   '</div>'+
   (myVote?'<small>Seu voto registrado: <strong>'+(myVote.choice==='YES'?'Aprovar':myVote.choice==='NO'?'Rejeitar':'Abstenção')+'</strong> (você pode alterar até o encerramento).</small>':'')+
   '<div class="geapa-form-actions"><button type="submit" class="primary-button">Registrar voto</button></div>'+
   '</fieldset></form>';
 }else if(prop.state==='APPROVED'){
  actionsHtml='<div class="geapa-deliberation-outcome geapa-deliberation-outcome--approved">'+
   '<p>A proposta obteve aprovação pela <strong>maioria absoluta</strong> ('+yesVotes.length+' votos favoráveis de '+n+' diretores) e está pronta para ser efetivada no catálogo oficial.</p>'+
   '<button type="button" class="primary-button" data-axis-enact-proposal="'+esc(prop.id)+'">Efetivar e Publicar nova versão ('+prop.targetRevision+')</button>'+
   '</div>';
 }else if(prop.state==='REJECTED'){
  actionsHtml='<div class="geapa-deliberation-outcome geapa-deliberation-outcome--rejected">'+
   '<p>A proposta foi <strong>rejeitada</strong> pela Diretoria e não atingiu a maioria absoluta necessária. Nenhuma alteração foi realizada nos eixos oficiais vigentes.</p>'+
   '<button type="button" class="secondary-button" data-axis-archive-proposal="'+esc(prop.id)+'">Arquivar proposta rejeitada</button>'+
   '</div>';
 }
 
 return '<section class="geapa-record-card geapa-deliberation-banner" data-axis-proposal="'+esc(prop.id)+'">'+
  '<div class="geapa-deliberation-header">'+
   '<div class="geapa-deliberation-title"><h3>Deliberação da Diretoria · Alteração Estrutural de Eixos</h3>'+statusBadge+'</div>'+
   '<small>Prazo de votação até: '+esc(deadlineStr)+' · Proponente: '+esc(prop.proposerName)+'</small>'+
  '</div>'+
  '<div class="geapa-deliberation-body">'+
   '<p><strong>Objeto / Fundamento:</strong> '+esc(prop.basis)+'</p>'+
   (prop.details&&prop.details.length?'<p><strong>Modificações estruturais:</strong> '+esc(prop.details.join('; '))+'</p>':'')+
   detailFacts([
    ['Quórum exigido','Maioria absoluta ('+required+' de '+n+' diretores)'],
    ['Votos apurados',yesVotes.length+' Sim · '+noVotes.length+' Não · '+abstainVotes.length+' Abstenções ('+prop.votes.length+' de '+n+' manifestações)']
   ])+
  '</div>'+
  actionsHtml+
  '</section>';
}

export function renderPublishModal(directory:Directory,basisDefault='',nextItems?:Axis[]):string{
 const draft=directory.draft;
 const items=nextItems||draft?.items||directory.items;
 const activeCount=items.filter(i=>i.active).length;
 const inactiveCount=items.filter(i=>!i.active).length;
 const change=classifyChanges(directory.items,items);
 const isStructural=change.changeType==='STRUCTURAL';
 
 return '<section class="modal-panel geapa-axis-publish-dialog" role="dialog" aria-modal="true" aria-labelledby="axis-publish-title">'+
  '<div class="modal-topbar">'+
   '<h2 id="axis-publish-title">'+(isStructural?'Submeter Proposta de Alteração Estrutural':'Publicar Alterações Editoriais')+'</h2>'+
   '<button type="button" class="secondary-button" data-admin-modal-close>Fechar</button>'+
  '</div>'+
  '<form data-axis-publish-form>'+
   '<fieldset>'+
    '<input type="hidden" name="changeType" value="'+change.changeType+'">'+
    (isStructural?
     '<p class="geapa-notice-warning"><strong>Atenção:</strong> As alterações detectadas são <strong>estruturais</strong> (criação, denominação, nome curto, desativação, reordenação ou exclusão de eixos). Por norma institucional, mudanças estruturais exigem <strong>apreciação e aprovação pela maioria absoluta da Diretoria</strong>.</p>'
    :
     '<p>Você está prestes a publicar alterações <strong>editoriais</strong> (redação, exemplos, disciplinas ou notas internas) diretamente no catálogo oficial de Eixos Temáticos.</p>'
    )+
    detailFacts([
     ['Versão atual publicada',directory.revision],
     ['Nova revisão a gerar',directory.revision+1],
     ['Total de eixos',items.length],
     ['Eixos ativos',activeCount],
     ['Eixos inativos',inactiveCount],
     ['Classificação da mudança',isStructural?'Estrutural (requer deliberação coletiva)':'Editorial (publicação administrativa direta)']
    ])+
    (isStructural&&change.details.length?
     '<div class="geapa-details-summary"><h4>Modificações estruturais identificadas:</h4><ul>'+change.details.map(d=>'<li>'+esc(d)+'</li>').join('')+'</ul></div>'+
     '<label>Prazo para deliberação da Diretoria<select name="days"><option value="5">5 dias</option><option value="7" selected>7 dias (padrão)</option><option value="10">10 dias</option><option value="15">15 dias</option></select></label>'
    :'')+
    '<label>'+(isStructural?'Justificativa / Objeto da proposta de deliberação':'Fundamentação administrativa / Motivo da publicação')+
     '<textarea name="basis" rows="3" required minlength="10" maxlength="2000" placeholder="'+(isStructural?'Ex: Proposição formal de inclusão/alteração de eixos para deliberação da Diretoria':'Ex: Atualização dos exemplos e palavras-chave dos eixos temáticos')+'">'+esc(basisDefault||draft?.basis||'')+'</textarea>'+
    '</label>'+
    (isStructural?
     '<p class="geapa-help-text">Ao submeter, a proposta será aberta para votação de todos os diretores vigentes pelo prazo selecionado. A nova versão só será publicada se aprovada pela maioria absoluta.</p>'
    :
     '<label class="geapa-checkbox-label"><input type="checkbox" name="confirmPublish" required> Declaro a conferência das correções editoriais e autorizo a publicação imediata na projeção pública oficial.</label>'
    )+
    '<p data-feedback role="status" tabindex="-1"></p>'+
    '<div class="geapa-form-actions">'+
     '<button type="submit" class="primary-button">'+(isStructural?'Submeter à Deliberação da Diretoria':'Confirmar e Publicar Alterações Editoriais')+'</button>'+
     '<button type="button" class="secondary-button" data-admin-modal-close>Cancelar</button>'+
    '</div>'+
   '</fieldset>'+
  '</form>'+
 '</section>';
}

export function renderHistoryModal(history:{revision:number;contentId:string;publishedAt?:string;publishedBy?:string;reason?:string;itemCount?:number}[]):string{
 return '<section class="modal-panel geapa-axis-history-dialog" role="dialog" aria-modal="true" aria-labelledby="axis-history-title"><div class="modal-topbar"><h2 id="axis-history-title">Histórico de Versões dos Eixos</h2><button type="button" class="secondary-button" data-admin-modal-close>Fechar</button></div><div class="geapa-axis-history-list">'+(history.length?history.map(h=>'<article class="geapa-record-card"><h3>Revisão '+h.revision+' · '+esc(h.contentId)+'</h3>'+detailFacts([['Data de publicação',h.publishedAt||'Não informada'],['Publicado por',h.publishedBy||'Diretoria'],['Quantidade de eixos',h.itemCount||8],['Fundamentação',h.reason||'Registro institucional']])+'</article>').join(''):'<p>Nenhum histórico anterior arquivado nesta sessão.</p>')+'</div><div class="geapa-form-actions"><button type="button" class="secondary-button" data-admin-modal-close>Fechar</button></div></section>';
}

export function buildOfficialAxisGuideDocument(directory:Directory):object{
 const items=directory.items;
 return {
  documentTitle:'Guia Oficial de Eixos Temáticos — GEAPA',
  institutionalReference:'Grupo de Estudos em Agricultura de Precisão na Amazônia — GEAPA / UFMT',
  regimentReference:'Regimento Interno do GEAPA (2026)',
  revision:directory.revision,
  contentHash:directory.contentHash,
  generatedAt:new Date().toISOString(),
  tableOfContents:items.map(x=>({code:x.code,order:x.order,roman:x.roman,name:x.name,active:x.active})),
  sections:items.map(x=>({
   code:x.code,
   order:x.order,
   roman:x.roman,
   name:x.name,
   shortName:x.shortName,
   formLabel:x.formLabel,
   summary:x.summary,
   active:x.active,
   scope:x.guide.scope,
   examples:x.guide.examples,
   keywords:x.guide.keywords,
   disciplines:x.guide.disciplines
  }))
 };
}

type Host=Window&{
 PortalGeapaNavigation?:{getRotaAtual:()=>string};
 PortalGeapaApi?:{
  apiGet:(path:string,params:object)=>Promise<{ok:boolean;data:Directory;message?:string}>;
  apiPost?:(path:string,payload:object)=>Promise<{ok:boolean;data?:unknown;message?:string}>;
 };
};

let generation=0,current:Directory|null=null,workingDraftItems:Axis[]|null=null,modal:HTMLElement|null=null,timer:ReturnType<typeof setTimeout>|undefined;
const route=()=> (window as Host).PortalGeapaNavigation?.getRotaAtual(),active=()=>['eixos-tematicos','admin-eixos-tematicos'].includes(route()||'');

function clear(){
 document.getElementById('placeholder-content')?.removeAttribute('data-axis-public');
 current=null;
 workingDraftItems=null;
 clearTimeout(timer);
 if(modal)closeDetailDialog(modal,true);
 modal=null;
}

function openModal(html:string){
 if(modal)closeDetailDialog(modal,true);
 modal=document.createElement('div');
 modal.className='modal-backdrop';
 modal.hidden=true;
 modal.innerHTML=html;
 document.body.append(modal);
 const target=modal;
 openDetailDialog(target,()=>{target.remove();if(modal===target)modal=null;});
 return target;
}

function show(code:string){
 if(!current)return;
 if(current.validUntil&&current.validUntil<=Date.now()){void load();return;}
 const listToSearch=workingDraftItems||current.items;
 const item=listToSearch.find(x=>x.code===code);
 if(!item)return;
 openModal(renderAxisDetail(item,current.revision,route()==='admin-eixos-tematicos'));
}

async function load(){
 const el=document.getElementById('placeholder-content');
 if(!el||!active())return;
 const epoch=++generation,admin=route()==='admin-eixos-tematicos';
 clear();
 el.classList.add('geapa-admin');
 el.textContent='Consultando os eixos temáticos…';
 try{
  let data:Directory;
  if(admin){
   const r=await (window as Host).PortalGeapaApi?.apiGet('/admin/eixos-tematicos',{});
   if(!r?.ok)throw Error(r?.message||'Não foi possível autorizar a consulta.');
   data=r.data;
   need(data.validUntil&&data.validUntil>Date.now());
  }else{
   const url='/assets/act-command/axis-public.mjs';
   const service=await import(url);
   data=parsePublicAxes(await service.readPublicAxes());
  }
  if(epoch!==generation||!active())return;
  need(data.schemaVersion==='axis-directory-v1'&&Array.isArray(data.items)&&data.items.length>=1);
  current=data;
  workingDraftItems=data.draft?.items?data.draft.items.map(x=>({...x})):data.items.map(x=>({...x}));
  
  if(!admin)el.setAttribute('data-axis-public','true');
  renderMainView(el,admin);
  
  if(data.validUntil)timer=setTimeout(()=>{
   if(epoch===generation){
    clear();
    el.innerHTML='<p>Atualize a consulta para revalidar seu acesso.</p><button type="button" data-axis-refresh>Atualizar</button>';
   }
  },data.validUntil-Date.now());
 }
 catch(e){
  if(epoch===generation){
   el.innerHTML='<p role="alert">'+esc(e instanceof Error?e.message:'Consulta indisponível.')+'</p><button type="button" data-axis-refresh>Tentar novamente</button>';
  }
 }
}

function renderMainView(el:HTMLElement,admin:boolean){
 if(!current)return;
 const displayItems=workingDraftItems||current.items;
 const isDraftActive=!!current.draft||(workingDraftItems&&JSON.stringify(workingDraftItems)!==JSON.stringify(current.items));
 const proposalHtml=(admin&&current.proposal&&current.proposal.state!=='ARCHIVED')?renderProposalBanner(current.proposal):'';
 
 el.innerHTML=header(
  'Eixos temáticos',
  admin?'Gestão dos eixos temáticos oficiais, sua abrangência e referências de ciclo.':'Conheça os eixos temáticos oficiais e os assuntos que abrangem.',
  '',
  '',
  admin?'Gestão do GEAPA':'Área Pública'
 )+
 (admin?
  '<div class="geapa-axis-admin-toolbar">'+
   '<div class="geapa-axis-status-badges">'+
    badge('Versão publicada: '+current.revision,true)+
    (isDraftActive?badge('Rascunho em edição',false):badge('Publicação em vigor',true))+
    badge(displayItems.length+(displayItems.length===1?' eixo cadastrado':' eixos cadastrados'),true)+
   '</div>'+
   '<div class="geapa-axis-actions-row">'+
    '<button type="button" class="primary-button" data-axis-new>+ Novo eixo</button>'+
    '<button type="button" class="secondary-button" data-axis-save-draft>Salvar rascunho</button>'+
    '<button type="button" class="primary-button" data-axis-publish-open>Publicar alterações</button>'+
    (current.draft?'<button type="button" class="secondary-button" data-axis-discard-draft>Descartar rascunho</button>':'')+
    '<button type="button" class="secondary-button" data-axis-history-open>Histórico</button>'+
   '</div>'+
  '</div>'+
  proposalHtml
 :
  '<p class="geapa-axis-notice">Guia orientativo, sem valor normativo. A consulta não altera classificações ou regras das apresentações.</p>'
 )+
 '<label class="geapa-axis-search"><span>Buscar eixos e assuntos</span><input type="search" data-axis-search placeholder="Nome, código, palavra-chave ou assunto"></label>'+
 '<p data-axis-count role="status">'+displayItems.length+' eixos · versão '+esc(current.revision)+'</p>'+
 '<div data-axis-results>'+renderAxes(displayItems,admin)+'</div>';
}

function handleSaveDraft(basis='Ajustes no cadastro de eixos temáticos'){
 if(!current||!workingDraftItems)return;
 const host=window as Host;
 const send=host.PortalGeapaApi?.apiPost;
 if(!send)return;
 const feedback=document.querySelector<HTMLElement>('[data-axis-count]');
 if(feedback)feedback.textContent='Salvando rascunho…';
 void send('/admin/eixos-tematicos/salvar',{
  action:'DRAFT_SAVE',
  expectedRevision:current.revision,
  basis,
  items:workingDraftItems
 }).then(r=>{
  if(r.ok){
   void load();
  }else{
   if(feedback)feedback.textContent='Erro ao salvar rascunho: '+(r.message||'Tente novamente');
  }
 });
}

function handleDiscardDraft(){
 if(!current)return;
 const host=window as Host;
 const send=host.PortalGeapaApi?.apiPost;
 if(!send)return;
 void send('/admin/eixos-tematicos/salvar',{action:'DISCARD_DRAFT'}).then(()=>load());
}

function handlePublish(form:HTMLFormElement){
 if(!current||!workingDraftItems)return;
 const host=window as Host;
 const send=host.PortalGeapaApi?.apiPost;
 if(!send)return;
 const fd=new FormData(form);
 const changeType=String(fd.get('changeType')||'EDITORIAL');
 const basis=String(fd.get('basis')||'').trim();
 const days=Number(fd.get('days')||7);
 const feedback=form.querySelector<HTMLElement>('[data-feedback]');
 if(!basis){if(feedback)feedback.textContent='Informe a fundamentação administrativa.';return;}
 form.setAttribute('aria-busy','true');
 if(feedback)feedback.textContent=changeType==='STRUCTURAL'?'Submetendo proposta à deliberação da Diretoria…':'Conferindo e publicando…';
 
 if(changeType==='STRUCTURAL'){
  void send('/admin/eixos-tematicos/salvar',{
   action:'PROPOSE_STRUCTURAL_CHANGE',
   expectedRevision:current.revision,
   items:workingDraftItems,
   basis,
   days
  }).then(r=>{
   form.removeAttribute('aria-busy');
   if(r.ok){
    if(modal)closeDetailDialog(modal,true);
    void load();
   }else{
    if(feedback)feedback.textContent='Erro ao submeter proposta: '+(r.message||'Tente novamente');
   }
  }).catch(e=>{
   form.removeAttribute('aria-busy');
   if(feedback)feedback.textContent=e instanceof Error?e.message:'Não foi possível submeter a proposta.';
  });
 }else{
  void send('/admin/eixos-tematicos/salvar',{
   action:'PUBLISH',
   expectedRevision:current.revision,
   contentHash:current.draft?.contentHash||current.contentHash,
   basis
  }).then(r=>{
   form.removeAttribute('aria-busy');
   if(r.ok){
    if(modal)closeDetailDialog(modal,true);
    void load();
   }else{
    if(feedback)feedback.textContent='Erro ao publicar: '+(r.message||'Tente novamente');
   }
  }).catch(e=>{
   form.removeAttribute('aria-busy');
   if(feedback)feedback.textContent=e instanceof Error?e.message:'Não foi possível publicar.';
  });
 }
}

if(typeof document!=='undefined'){
 document.addEventListener('portal:navigationchange',()=>{generation++;clear();if(active())void load();});
 document.addEventListener('portal:act-session-cleared',()=>{if(route()==='admin-eixos-tematicos'){generation++;clear();document.getElementById('placeholder-content')?.replaceChildren();}});
 
 document.addEventListener('input',e=>{
  if(!(e.target instanceof HTMLInputElement)||!e.target.matches('[data-axis-search]')||!current)return;
  const listToSearch=workingDraftItems||current.items;
  const items=filteredAxes(listToSearch,e.target.value),el=document.querySelector('[data-axis-results]'),count=document.querySelector('[data-axis-count]');
  if(el)el.innerHTML=renderAxes(items,route()==='admin-eixos-tematicos');
  if(count)count.textContent=items.length+(items.length===1?' eixo encontrado':' eixos encontrados');
 });
 
 document.addEventListener('submit',e=>{
  if(!(e.target instanceof HTMLFormElement))return;
  if(e.target.matches('[data-axis-edit-form]')){
   e.preventDefault();
   const fd=new FormData(e.target);
   const code=String(fd.get('code')||'').trim();
   const name=String(fd.get('name')||'').trim();
   const order=Number(fd.get('order'));
   const roman=String(fd.get('roman')||'').trim();
   const shortName=String(fd.get('shortName')||'').trim();
   const formLabel=String(fd.get('formLabel')||'').trim();
   const summary=String(fd.get('summary')||'').trim();
   const scope=String(fd.get('scope')||'').trim();
   const splitLines=(v:string)=>v.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
   const examples=splitLines(String(fd.get('examples')||''));
   const keywords=splitLines(String(fd.get('keywords')||''));
   const disciplines=splitLines(String(fd.get('disciplines')||''));
   const administrativeNotes=String(fd.get('administrativeNotes')||'').trim();
   const activeCheck=fd.get('active')!==null;
   
   if(!workingDraftItems)workingDraftItems=current?.items.map(x=>({...x}))||[];
   const existingIndex=workingDraftItems.findIndex(x=>x.code===code);
   const updatedAxis:Axis={
    code,
    order,
    roman,
    name,
    shortName,
    formLabel,
    summary,
    active:activeCheck,
    documentedUpdatedAt:new Date().toISOString().slice(0,10),
    examples:examples.length?examples:['Exemplo geral'],
    keywords:keywords.length?keywords:['geral'],
    disciplines:disciplines.length?disciplines:['Agronomia'],
    guide:{
     scope,
     examples:examples.length?examples:['Exemplo orientativo'],
     keywords:keywords.length?keywords:['geral'],
     disciplines:disciplines.length?disciplines:['Agronomia']
    },
    administrativeNotes,
    reference:{
     path:'presentationPolicyReferences/'+code,
     revision:current?.revision||1
    }
   };
   
   if(existingIndex>=0){
    workingDraftItems[existingIndex]=updatedAxis;
   }else{
    workingDraftItems.push(updatedAxis);
   }
   workingDraftItems.sort((a,b)=>a.order-b.order);
   if(modal)closeDetailDialog(modal,true);
   const el=document.getElementById('placeholder-content');
   if(el)renderMainView(el,true);
   return;
  }
  
  if(e.target.matches('[data-axis-publish-form]')){
   e.preventDefault();
   handlePublish(e.target);
   return;
  }
  
  if(e.target.matches('[data-axis-vote-form]')){
   e.preventDefault();
   const form=e.target;
   const proposalId=form.dataset.proposalId;
   const fd=new FormData(form);
   const choice=String(fd.get('choice')||'');
   if(!proposalId||!choice)return;
   const host=window as Host;
   const send=host.PortalGeapaApi?.apiPost;
   if(!send)return;
   form.setAttribute('aria-busy','true');
   void send('/admin/eixos-tematicos/salvar',{
    action:'PROPOSAL_VOTE',
    proposalId,
    choice
   }).then(r=>{
    form.removeAttribute('aria-busy');
    if(r.ok){
     void load();
    }else{
     alert(r.message||'Erro ao registrar voto');
    }
   }).catch(err=>{
    form.removeAttribute('aria-busy');
    alert(err instanceof Error?err.message:'Erro na comunicação');
   });
   return;
  }
 });
 
 document.addEventListener('click',e=>{
  if(!(e.target instanceof Element)||e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
  if(e.target.closest('[data-axis-refresh]')){void load();return;}
  if(e.target.closest('[data-axis-save-draft]')){handleSaveDraft();return;}
  if(e.target.closest('[data-axis-discard-draft]')){handleDiscardDraft();return;}
  if(e.target.closest('[data-axis-publish-open]')&&current){openModal(renderPublishModal(current,'',workingDraftItems||current.items));return;}
  if(e.target.closest('[data-axis-history-open]')&&current){openModal(renderHistoryModal(current.history||[]));return;}
  
  const enactBtn=e.target.closest<HTMLElement>('[data-axis-enact-proposal]');
  if(enactBtn){
   const proposalId=enactBtn.dataset.axisEnactProposal;
   if(!proposalId)return;
   const host=window as Host;
   const send=host.PortalGeapaApi?.apiPost;
   if(!send)return;
   enactBtn.setAttribute('aria-busy','true');
   void send('/admin/eixos-tematicos/salvar',{
    action:'PROPOSAL_ENACT',
    proposalId
   }).then(r=>{
    enactBtn.removeAttribute('aria-busy');
    if(r.ok){
     void load();
    }else{
     alert(r.message||'Erro ao efetivar proposta');
    }
   }).catch(err=>{
    enactBtn.removeAttribute('aria-busy');
    alert(err instanceof Error?err.message:'Erro na efetivação');
   });
   return;
  }
  
  const archiveBtn=e.target.closest<HTMLElement>('[data-axis-archive-proposal]');
  if(archiveBtn){
   const proposalId=archiveBtn.dataset.axisArchiveProposal;
   if(!proposalId)return;
   const host=window as Host;
   const send=host.PortalGeapaApi?.apiPost;
   if(!send)return;
   archiveBtn.setAttribute('aria-busy','true');
   void send('/admin/eixos-tematicos/salvar',{
    action:'PROPOSAL_ARCHIVE',
    proposalId
   }).then(r=>{
    archiveBtn.removeAttribute('aria-busy');
    if(r.ok){
     void load();
    }else{
     alert(r.message||'Erro ao arquivar proposta');
    }
   }).catch(err=>{
    archiveBtn.removeAttribute('aria-busy');
    alert(err instanceof Error?err.message:'Erro no arquivamento');
   });
   return;
  }
  
  if(e.target.closest('[data-axis-new]')){
   const nextOrder=(workingDraftItems?.length||current?.items.length||8)+1;
   const newAxis:Axis={
    code:'EIXO_'+(nextOrder<10?'0'+nextOrder:nextOrder),
    order:nextOrder,
    roman:['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'][nextOrder-1]||String(nextOrder),
    name:'',shortName:'',formLabel:'',summary:'',active:true,
    documentedUpdatedAt:new Date().toISOString().slice(0,10),
    examples:[],keywords:[],disciplines:[],
    guide:{scope:'',examples:[],keywords:[],disciplines:[]},
    administrativeNotes:''
   };
   openModal(renderAxisEditModal(newAxis,true));
   return;
  }
  
  const editBtn=e.target.closest<HTMLElement>('[data-axis-edit]');
  if(editBtn){
   const code=editBtn.dataset.axisEdit;
   const list=workingDraftItems||current?.items||[];
   const item=list.find(x=>x.code===code);
   if(item)openModal(renderAxisEditModal(item,false));
   return;
  }
  
  const toggleBtn=e.target.closest<HTMLElement>('[data-axis-toggle-active]');
  if(toggleBtn){
   const code=toggleBtn.dataset.axisToggleActive;
   if(!workingDraftItems)workingDraftItems=current?.items.map(x=>({...x}))||[];
   const item=workingDraftItems.find(x=>x.code===code);
   if(item){
    item.active=!item.active;
    const el=document.getElementById('placeholder-content');
    if(el)renderMainView(el,true);
   }
   return;
  }
  
  const upBtn=e.target.closest<HTMLElement>('[data-axis-move-up]');
  if(upBtn){
   const code=upBtn.dataset.axisMoveUp;
   if(!workingDraftItems)workingDraftItems=current?.items.map(x=>({...x}))||[];
   const idx=workingDraftItems.findIndex(x=>x.code===code);
   if(idx>0){
    const tempOrder=workingDraftItems[idx]!.order;
    workingDraftItems[idx]!.order=workingDraftItems[idx-1]!.order;
    workingDraftItems[idx-1]!.order=tempOrder;
    workingDraftItems.sort((a,b)=>a.order-b.order);
    const el=document.getElementById('placeholder-content');
    if(el)renderMainView(el,true);
   }
   return;
  }
  
  const downBtn=e.target.closest<HTMLElement>('[data-axis-move-down]');
  if(downBtn){
   const code=downBtn.dataset.axisMoveDown;
   if(!workingDraftItems)workingDraftItems=current?.items.map(x=>({...x}))||[];
   const idx=workingDraftItems.findIndex(x=>x.code===code);
   if(idx>=0&&idx<workingDraftItems.length-1){
    const tempOrder=workingDraftItems[idx]!.order;
    workingDraftItems[idx]!.order=workingDraftItems[idx+1]!.order;
    workingDraftItems[idx+1]!.order=tempOrder;
    workingDraftItems.sort((a,b)=>a.order-b.order);
    const el=document.getElementById('placeholder-content');
    if(el)renderMainView(el,true);
   }
   return;
  }
  
  const button=e.target.closest<HTMLElement>('[data-axis-detail]'),card=e.target.closest<HTMLElement>('[data-axis-card]');
  if(!card||(!button&&(e.target.closest('a,button,input,select,summary')||window.getSelection()?.toString())))return;
  const code=button?.dataset.axisDetail??card.dataset.axisCard;
  if(code){
   card.querySelector<HTMLElement>('button')?.focus();
   show(code);
  }
 });
 
 if(active())void load();
}
