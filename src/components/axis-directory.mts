import {esc,icon,header,badge,statusBadge,detailFacts,detailSection,openDetailDialog,closeDetailDialog,textMatches} from './design-system.mjs';
import {isManifestationBlockedResult,renderManifestationRestrictionNotice,watchManifestationRestoration} from './document-manifestations-dialog.mjs';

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
 complementaryInfo?:string;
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

export type Directory={
 proposal?:{id:string;effectiveState:string;contentHash:string;basis:string;deadline:number;electorate:{people:{personId:string;name:string}[]};votes:{personId:string;choice:string}[]}|null;
 schemaVersion:string;
 revision:number;
 contentHash:string;
 normativeReference?:string;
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
 draftRevision?:number;
 history?:{
  revision:number;
  contentId:string;
  publishedAt?:string;
  publishedBy?:string;
  minutesRef?:string;reason?:string;
  itemCount?:number;
 }[];
 rights?:{
  canManage:boolean;
  canPublish:boolean;
  canVote?:boolean;
  canPropose?:boolean;
 };
 validUntil?:number;
};

type Section={id:string;title:string;subtitle:string;text:string;order:number};
type Page={id:string;schemaVersion:string;published:boolean;sanitized:boolean;revision:number;sourceHash:string;title:string;subtitle:string;sections:Section[]};

const need=(v:unknown):void=>{if(!v)throw Error('Não foi possível validar a publicação dos eixos.');};

const ALLOWED_PUBLIC_SECTIONS=new Set(['identity','scope','guide-examples','guide-keywords','guide-disciplines','complementary-info','examples','keywords','disciplines','provenance']);

export function formatAxisDate(value?:string|number|null):string{
 if(value===null||value===undefined)return '';
 const raw=typeof value==='string'?value.trim():String(value);
 if(!raw)return '';
 const civil=/^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
 if(civil)return `${civil[3]}/${civil[2]}/${civil[1]}`;
 const ms=typeof value==='number'?value:Date.parse(raw);
 if(!Number.isFinite(ms))return raw;
 return new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Cuiaba',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(ms));
}

export function parsePublicAxes(value:{index:Page;pages:Page[]}):Directory{
 const {index,pages}=value;
 need(index?.id==='eixos-tematicos'&&Array.isArray(index.sections)&&index.sections.length>=1&&pages?.length===index.sections.length&&/^[a-f0-9]{64}$/.test(index.sourceHash));
 for(const p of [index,...pages])need(p.schemaVersion==='geapa-public-v2.1'&&p.published===true&&p.sanitized===true&&p.sourceHash===index.sourceHash&&p.revision===index.revision&&p.revision>0);
 const items=index.sections.map((s,i)=>{
  const p=pages[i];
  need(p&&p.id===s.id&&Number.isSafeInteger(s.order)&&s.order>0&&(!i||s.order>index.sections[i-1]!.order));
  const sections=new Map(p!.sections.map(x=>[x.id,x]));
  need(sections.size===p!.sections.length&&p!.sections.length>=5&&p!.sections.length<=9);
  for(const id of sections.keys())need(ALLOWED_PUBLIC_SECTIONS.has(id));
  const text=(id:string)=>{const v=sections.get(id)?.text;need(typeof v==='string'&&v.length>0&&v.length<=8000);return v!;},list=(id:string)=>text(id).split('\n');
  const optList=(id:string,fallback:string[])=>{const v=sections.get(id)?.text;if(v===undefined)return [...fallback];need(typeof v==='string'&&v.length>0&&v.length<=8000);return v.split('\n');};
  const complementaryRaw=sections.get('complementary-info')?.text;
  if(complementaryRaw!==undefined)need(typeof complementaryRaw==='string'&&complementaryRaw.length<=4000);
  const identity=list('identity');
  need(identity.length===6&&identity[0]===s.subtitle);
  const guideExamples=list('guide-examples');
  const guideKeywords=list('guide-keywords');
  const guideDisciplines=list('guide-disciplines');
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
   examples:optList('examples',guideExamples),
   keywords:optList('keywords',guideKeywords),
   disciplines:optList('disciplines',guideDisciplines),
   complementaryInfo:typeof complementaryRaw==='string'?complementaryRaw.trim():'',
   guide:{
    scope:text('scope'),
    examples:guideExamples,
    keywords:guideKeywords,
    disciplines:guideDisciplines
   }
  };
 });
 return {schemaVersion:'axis-directory-v1',revision:index.revision,contentHash:index.sourceHash,items};
}

export function filteredAxes(items:Axis[],query:string):Axis[]{
 return items.filter(x=>textMatches([x.code,x.roman,x.name,x.shortName,x.formLabel,x.summary,x.guide.scope,...x.guide.keywords,...x.guide.examples,...x.guide.disciplines,x.complementaryInfo||''].join(' '),query)).sort((a,b)=>a.order-b.order);
}

const list=(items:string[])=>'<ul>'+items.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>';
const tagList=(items:string[])=>'<ul class="geapa-axis-tags">'+items.map(x=>'<li><span class="geapa-axis-tag">'+esc(x)+'</span></li>').join('')+'</ul>';

export function renderAxisDetail(x:Axis,revision:number,admin=false,normativeReference?:string):string{
 const scope=(x.guide.scope||'').trim();
 const examples=x.guide.examples.map(v=>v.trim()).filter(Boolean);
 const keywords=x.guide.keywords.map(v=>v.trim()).filter(Boolean);
 const disciplines=x.guide.disciplines.map(v=>v.trim()).filter(Boolean);
 const complementary=(x.complementaryInfo||'').trim();
 const adminNotes=admin?(x.administrativeNotes||'').trim():'';
 const updatedLabel=formatAxisDate(x.documentedUpdatedAt);
 return '<section class="modal-panel geapa-axis-dialog" role="dialog" aria-modal="true" aria-labelledby="axis-title"><div class="modal-topbar"><h2 id="axis-title">'+esc(x.roman+' — '+x.name)+'</h2><button type="button" class="secondary-button" data-admin-modal-close>Fechar</button></div>'+
  detailFacts([['Código',x.code],['Nome curto',x.shortName],['Rótulo de formulário',x.formLabel],['Situação',x.active?'Ativo':'Inativo']])+
  (scope?detailSection('O que abrange','<p class="geapa-preserve-lines">'+esc(scope)+'</p>'):'')+
  (examples.length?detailSection('Exemplos de temas',list(examples)):'')+
  (keywords.length?detailSection('Palavras-chave',tagList(keywords)):'')+
  (disciplines.length?detailSection('Disciplinas relacionadas',list(disciplines)):'')+
  (complementary?detailSection('Informações complementares','<p class="geapa-preserve-lines">'+esc(complementary)+'</p>'):'')+
  (adminNotes?detailSection('Normalização administrativa','<p class="geapa-preserve-lines">'+esc(adminNotes)+'</p>'):'')+
  '<div class="geapa-axis-meta-footer">'+
   detailFacts([['Versão publicada',revision],['Atualização documentada',updatedLabel],['Referência normativa',normativeReference?.trim()||'']])+
   '<p class="geapa-axis-orientative-note">Conteúdo orientativo, sem valor normativo.</p>'+
   (admin?'<div class="geapa-axis-actions-row"><button type="button" class="secondary-button" data-axis-history-open>Histórico de versões</button></div>':'')+
  '</div></section>';
}

export function renderAxes(items:Axis[],admin=false,totalCount=items.length):string{
 return '<div class="geapa-axis-grid">'+items.map(x=>'<article class="geapa-record geapa-axis-card'+(x.active?'':' geapa-axis-card--inactive')+'" data-axis-card="'+esc(x.code)+'"><div class="geapa-axis-heading"><span class="geapa-badge geapa-badge--earth">'+icon('sprout',13)+' '+esc(x.roman)+'</span>'+statusBadge(x.active?'Ativo':'Inativo',x.active?'completed':'neutral')+'<small class="geapa-record-subid">'+esc(x.code)+'</small></div><h2><button type="button" data-axis-detail="'+esc(x.code)+'">'+esc(x.name)+'</button></h2><p>'+esc(x.summary)+'</p>'+(admin?'<div class="geapa-axis-admin-actions"><button type="button" class="secondary-button" data-axis-edit="'+esc(x.code)+'">Editar</button><button type="button" class="secondary-button" data-axis-toggle-active="'+esc(x.code)+'">'+(x.active?'Desativar':'Ativar')+'</button><button type="button" class="secondary-button" data-axis-move-up="'+esc(x.code)+'" aria-label="Subir ordem"'+(x.order<=1?' disabled':'')+'>↑</button><button type="button" class="secondary-button" data-axis-move-down="'+esc(x.code)+'" aria-label="Descer ordem"'+(x.order>=totalCount?' disabled':'')+'>↓</button></div>':'<span class="geapa-axis-more">Consultar eixo <span aria-hidden="true">↗</span></span>')+'</article>').join('')+'</div>'+(items.length?'':'<p role="status">Nenhum eixo corresponde à busca.</p>');
}

export function renderAxisEditModal(x:Axis,isNew=false):string{
 return '<section class="modal-panel geapa-axis-edit-dialog" role="dialog" aria-modal="true" aria-labelledby="axis-edit-title"><div class="modal-topbar"><h2 id="axis-edit-title">'+(isNew?'Cadastrar Novo Eixo Temático':'Editar Eixo — '+esc(x.name))+'</h2><button type="button" class="secondary-button" data-admin-modal-close>Fechar</button></div><form data-axis-edit-form data-new="'+(isNew?'yes':'no')+'"><fieldset><label>Código do Eixo<input type="text" name="code" value="'+esc(x.code)+'" required pattern="EIXO_[A-Z0-9_]{1,27}"'+(isNew?' placeholder="EIXO_09"':' readonly')+'>'+(isNew?'<small>Identificador estável alfanumérico (ex: EIXO_09). Não poderá ser alterado depois.</small>':'')+'</label><div class="geapa-form-row"><label>Ordem de exibição<input type="number" name="order" value="'+x.order+'" required min="1" max="99"></label><label>Numeral romano<input type="text" name="roman" value="'+esc(x.roman)+'" required placeholder="ex: IX"></label></div><label>Denominação oficial (Nome)<input type="text" name="name" value="'+esc(x.name)+'" required maxlength="240"></label><div class="geapa-form-row"><label>Nome curto<input type="text" name="shortName" value="'+esc(x.shortName)+'" required maxlength="1000"></label><label>Rótulo de formulário<input type="text" name="formLabel" value="'+esc(x.formLabel)+'" required maxlength="1000"></label></div><label>Resumo temático<textarea name="summary" rows="3" required maxlength="600">'+esc(x.summary)+'</textarea></label><label>Abrangência e escopo do Guia Oficial<textarea name="scope" rows="5" required maxlength="8000">'+esc(x.guide.scope)+'</textarea></label><label>Exemplos de temas (um por linha)<textarea name="examples" rows="4" required>'+esc(x.guide.examples.join('\n'))+'</textarea></label><label>Palavras-chave (uma por linha)<textarea name="keywords" rows="3" required>'+esc(x.guide.keywords.join('\n'))+'</textarea></label><label>Disciplinas relacionadas (uma por linha)<textarea name="disciplines" rows="3" required>'+esc(x.guide.disciplines.join('\n'))+'</textarea></label><label>Informações complementares (opcional)<textarea name="complementaryInfo" rows="3" maxlength="4000" placeholder="Observações orientativas adicionais (deixe vazio para ocultar da consulta)">'+esc(x.complementaryInfo||'')+'</textarea><small>Opcional. Exibida na consulta somente quando preenchida; apagar todo o texto remove a seção sem votação.</small></label><label>Notas de normalização administrativa (restrito à Diretoria)<textarea name="administrativeNotes" rows="3" placeholder="Fundamento interno, observações e histórico">'+esc(x.administrativeNotes||'')+'</textarea><small>Informações privadas da gestão. Nunca exibidas na página pública.</small></label><label class="geapa-checkbox-label"><input type="checkbox" name="active"'+(x.active?' checked':'')+'> Eixo ativo para seleção em apresentações e parâmetros de ciclo</label><div class="geapa-form-actions"><button type="submit" class="primary-button">'+(isNew?'Adicionar eixo ao rascunho':'Salvar alterações no rascunho')+'</button><button type="button" class="secondary-button" data-admin-modal-close>Cancelar</button></div></fieldset></form></section>';
}

export function renderPublishModal(directory:Directory):string{
 const structural=directory.draft?.changeType==='STRUCTURAL',review=directory.draft?.changeType==='REVIEW_REQUIRED',canPublish=directory.rights?.canPublish===true,canPropose=directory.rights?.canPropose===true;
 const submitAllowed=structural?canPropose:review?(canPublish||canPropose):canPublish;
 return '<section class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="axis-publish-title"><div class="modal-topbar"><h2 id="axis-publish-title">Publicar revisão '+(directory.revision+1)+'</h2><button class="secondary-button" data-admin-modal-close>Fechar</button></div>'+
  '<form data-axis-publish-form><fieldset><p>'+ (structural?'A alteração será submetida à votação eletrônica da Diretoria, por maioria absoluta.':review?'Confira se a redação muda o significado, a abrangência ou os critérios de enquadramento. Alterações estruturais exigem votação eletrônica por maioria absoluta.':'O Core classificou o rascunho como editorial.')+'</p>'+
  (review?'<label>Natureza da alteração<select name="materiality" required><option value="">Selecione após conferir o texto</option><option value="STRUCTURAL"'+(canPropose?'':' disabled')+'>Altera o enquadramento ou o significado</option><option value="EDITORIAL"'+(canPublish?'':' disabled')+'>Apenas esclarece ou corrige a redação</option></select></label>':'')+
  '<label>Fundamento da publicação<textarea name="basis" required'+(structural?' minlength="10"':'')+' maxlength="2000"></textarea></label>'+
  ((structural||(review&&canPropose))?'<label>Prazo de votação, se estrutural<select name="days"><option value="7">7 dias</option><option value="5">5 dias</option><option value="10">10 dias</option><option value="15">15 dias</option></select></label>':'')+
  '<button class="primary-button" type="submit"'+(submitAllowed?'':' disabled')+'>'+(structural?'Submeter à votação':review?'Confirmar classificação e encaminhar':'Publicar correção editorial')+'</button><p data-feedback role="status"></p></fieldset></form></section>';
}

export function renderAxisProposal(directory:Directory):string{
 const p=directory.proposal;if(!p)return '';
 const labels:Record<string,string>={OPEN:'Votação aberta',APPROVED:'Aprovada',REJECTED:'Rejeitada',INSUFFICIENT_MANIFESTATIONS:'Sem maioria absoluta',SUSPENDED_COMPOSITION:'Composição da Diretoria alterada'};
 return '<section class="geapa-record" data-axis-proposal><h2>'+esc(labels[p.effectiveState]||p.effectiveState)+'</h2><p>'+esc(p.basis)+'</p><p>Maioria absoluta: '+(Math.floor(p.electorate.people.length/2)+1)+' de '+p.electorate.people.length+' integrantes. Favoráveis: '+p.votes.filter(v=>v.choice==='YES').length+'. Prazo: '+esc(formatAxisDate(p.deadline))+'.</p><p>A apuração ocorre no prazo final ou quando todos votarem. Mudanças na composição impedem a publicação.</p>'+
 (p.effectiveState==='OPEN'&&directory.rights?.canVote===true?'<form data-axis-vote-form><label>Seu voto<select name="choice"><option value="YES">Aprovar</option><option value="NO">Rejeitar</option><option value="ABSTAIN">Abster-se</option></select></label><button type="submit">Registrar voto</button><p data-feedback role="status"></p></form>':'')+
 (p.effectiveState==='APPROVED'&&directory.rights?.canPublish===true?'<button type="button" data-axis-enact>Publicar revisão aprovada</button>':'')+'</section>';
}

export function renderHistoryModal(history:{revision:number;contentId:string;publishedAt?:string;publishedBy?:string;minutesRef?:string;reason?:string;itemCount?:number}[]):string{
 return '<section class="modal-panel geapa-axis-history-dialog" role="dialog" aria-modal="true" aria-labelledby="axis-history-title"><div class="modal-topbar"><h2 id="axis-history-title">Histórico de Versões dos Eixos</h2><button type="button" class="secondary-button" data-admin-modal-close>Fechar</button></div><div class="geapa-axis-history-list">'+(history.length?history.map(h=>'<article class="geapa-record"><h3>Revisão '+h.revision+' · '+esc(h.contentId)+'</h3>'+detailFacts([['Data de publicação',formatAxisDate(h.publishedAt)||'Não informada'],['Publicado por',h.publishedBy||'—'],['Quantidade de eixos',h.itemCount??'—'],['Fundamentação',h.reason||'—'],['Referência à ata',h.minutesRef||'—']])+'</article>').join(''):'<p>Nenhum histórico anterior arquivado nesta sessão.</p>')+'</div><div class="geapa-form-actions"><button type="button" class="secondary-button" data-admin-modal-close>Fechar</button></div></section>';
}

export type AxisGuideInstitutionalContext={
 officialName?:string;
 officialAcronym?:string;
 universityAcronym?:string;
 campus?:string;
 instituteAcronym?:string;
 principalContact?:string;
 address?:string;
};

export function buildOfficialAxisGuideDocument(directory:Directory,institutional:AxisGuideInstitutionalContext|null=null):object{
 const items=directory.items;
 const orgName=institutional?.officialName?.trim()||'Grupo de Estudos e Apoio à Produção Agrícola';
 const acronym=institutional?.officialAcronym?.trim()||'GEAPA';
 const unit=[institutional?.universityAcronym||'UFMT',institutional?.campus,institutional?.instituteAcronym].filter(Boolean).join(' · ');
 return {
  documentTitle:`Guia Oficial de Eixos Temáticos — ${acronym}`,
  institutionalReference:`${orgName} — ${acronym} / ${unit||'UFMT'}`,
  ...(institutional?.address?{address:institutional.address}:{}),
  ...(institutional?.principalContact?{principalContact:institutional.principalContact}:{}),
  nature:'ORIENTATIVE',
  orientativeNotice:'Conteúdo orientativo, sem valor normativo.',
  ...(directory.normativeReference?.trim()?{normativeReference:directory.normativeReference.trim()}:{}),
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
   disciplines:x.guide.disciplines,
   ...(x.complementaryInfo?.trim()?{complementaryInfo:x.complementaryInfo.trim()}:{})
  }))
 };
}

export function renderOfficialAxisGuidePdf(directory:Directory,Pdf:typeof import('jspdf').jsPDF,institutional:AxisGuideInstitutionalContext|null=null){
 const pdf=new Pdf({unit:'mm',format:'a4'});let y=24;
 const acronym=institutional?.officialAcronym?.trim()||'GEAPA';
 const unit=[institutional?.universityAcronym||'UFMT',institutional?.campus].filter(Boolean).join(' · ');
 const line=(text:string,size=11)=>{
  pdf.setFontSize(size);
  for(const row of pdf.splitTextToSize(text,170) as string[]){
   if(y>275){pdf.addPage();y=24;}
   pdf.text(row,20,y);y+=size*.48;
  }
  y+=3;
 };
 pdf.setProperties({title:`Guia Oficial de Eixos Temáticos — ${acronym}`,subject:'Versão publicada '+directory.revision,author:acronym});
 line(`${acronym} · Guia Oficial de Eixos Temáticos`,19);
 if(institutional?.officialName)line(`${institutional.officialName} (${unit})`,10);
 line('Versão publicada '+directory.revision+' · Conteúdo orientativo, sem valor normativo.');
 line('Documento gerado a partir do cadastro institucional vigente no Portal.');
 if(institutional?.principalContact)line('Contato oficial: '+institutional.principalContact,9);
 if(directory.normativeReference?.trim())line('Referência normativa: '+directory.normativeReference.trim(),9);
 line('Hash de origem: '+directory.contentHash,9);
 line('Índice',15);
 for(const x of directory.items)line(x.roman+' — '+x.name+(x.active?'':' (inativo)'),10);
 for(const x of directory.items){
  pdf.addPage();y=24;line(x.roman+' — '+x.name,17);line(x.code+' · '+(x.active?'Ativo':'Inativo')+(x.documentedUpdatedAt?' · Atualização: '+formatAxisDate(x.documentedUpdatedAt):''),9);
  line(x.summary);
  if(x.guide.scope.trim()){line('O que abrange',13);line(x.guide.scope.trim());}
  for(const [title,values] of [['Exemplos de temas',x.guide.examples],['Palavras-chave',x.guide.keywords],['Disciplinas relacionadas',x.guide.disciplines]] as [string,string[]][]){
   const clean=values.map(v=>v.trim()).filter(Boolean);
   if(clean.length){line(title,13);for(const value of clean)line('• '+value);}
  }
  if(x.complementaryInfo?.trim()){line('Informações complementares',13);line(x.complementaryInfo.trim());}
 }
 const pages=pdf.getNumberOfPages();for(let i=1;i<=pages;i++){pdf.setPage(i);pdf.setFontSize(8);pdf.text(`${acronym} · Revisão `+directory.revision+' · '+i+' / '+pages,20,289);}
 return pdf;
}
async function downloadGuide(){
 if(!current)return;const snapshot=current,epoch=generation;
 try{
  type PdfHost=Window&{jspdf?:{jsPDF:typeof import('jspdf').jsPDF}};
  const pubUrl='/assets/act-command/public-pages.mjs';
  const [_,inst]=await Promise.all([
   !(window as PdfHost).jspdf?new Promise<void>((resolve,reject)=>{const script=document.createElement('script');script.src='/assets/vendor/jspdf.umd.min.js';script.onload=()=>resolve();script.onerror=()=>{script.remove();reject(Error('Não foi possível carregar a geração do PDF.'));};document.head.append(script);}):Promise.resolve(),
   import(pubUrl).then((m:any)=>typeof m.readPublicInstitutional==='function'?m.readPublicInstitutional():null).catch(()=>null)
  ]);
  if(epoch!==generation||current!==snapshot||snapshot.validUntil&&snapshot.validUntil<=Date.now())return;
  const ctx:AxisGuideInstitutionalContext|null=inst?{officialName:inst.identity?.officialName,officialAcronym:inst.identity?.officialAcronym,universityAcronym:inst.affiliation?.universityAcronym,campus:inst.affiliation?.campus,instituteAcronym:inst.affiliation?.instituteAcronym,address:inst.affiliation?.address,principalContact:inst.channels?.find((c:any)=>c.purpose==='PRINCIPAL_CONTACT')?.value||''}:null;
  const prefix=ctx?.officialAcronym||'GEAPA';
  renderOfficialAxisGuidePdf(snapshot,(window as PdfHost).jspdf!.jsPDF,ctx).save(prefix+'-Eixos-Tematicos-v'+snapshot.revision+'.pdf');
 }catch(e){const feedback=document.querySelector('[data-axis-count]');if(epoch===generation&&feedback)feedback.textContent=e instanceof Error?e.message:'Falha ao gerar o guia.';}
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
 openModal(renderAxisDetail(item,current.revision,route()==='admin-eixos-tematicos',current.normativeReference));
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
   if(!r?.ok){
    if(isManifestationBlockedResult(r)){
     throw Object.assign(Error(r?.message||'Acesso restrito por manifestação pendente.'),{code:(r as {errorCode?:string;code?:string})?.errorCode||(r as {errorCode?:string;code?:string})?.code||'DOCUMENT_MANIFESTATION_REQUIRED'});
    }
    throw Error(r?.message||'Não foi possível autorizar a consulta.');
   }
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
   if(isManifestationBlockedResult(e)){
    el.innerHTML=renderManifestationRestrictionNotice();
    return;
   }
   el.innerHTML='<p role="alert">'+esc(e instanceof Error?e.message:'Consulta indisponível.')+'</p><button type="button" data-axis-refresh>Tentar novamente</button>';
  }
 }
}

function renderMainView(el:HTMLElement,admin:boolean){
 if(!current)return;
 const displayItems=workingDraftItems||current.items;
 const canManage=admin&&current.rights?.canManage===true&&!current.proposal;
 const canPublish=current.rights?.canPublish===true;
 const canPropose=current.rights?.canPropose===true;
 const isDraftActive=!!current.draft||(workingDraftItems&&JSON.stringify(workingDraftItems)!==JSON.stringify(current.items));
 const dirty=!!workingDraftItems&&draftChanges(current.draft?.items||current.items,workingDraftItems).length>0;
 const canSubmitDraft=current.draft?.changeType==='EDITORIAL'?canPublish:current.draft?.changeType==='STRUCTURAL'?canPropose:(canPublish||canPropose);
 const showPublishControl=admin&&!current.proposal&&(canManage||canPublish||canPropose);
 
 el.innerHTML='<div class="geapa-pattern geapa-pattern-library">'+header(
  'Eixos temáticos',
  admin?'Gestão dos eixos temáticos oficiais, sua abrangência e referências de ciclo.':'Conheça os eixos temáticos oficiais e os assuntos que abrangem.',
  '<button type="button" class="secondary-button" data-axis-guide>Baixar Guia Oficial (PDF)</button>'+(admin?'<button type="button" class="secondary-button" data-axis-history-open>Histórico</button>':''),
  '',
  admin?'Gestão do GEAPA':'Área Pública'
 )+
 (admin?
  '<div class="geapa-list-toolbar-box geapa-axis-admin-toolbar">'+
   '<div class="geapa-axis-status-badges">'+
    statusBadge('Versão '+current.revision,'info')+
    (isDraftActive?statusBadge('Rascunho em edição','pending'):statusBadge('Publicação em vigor','completed'))+
    statusBadge(displayItems.length+(displayItems.length===1?' eixo cadastrado':' eixos cadastrados'),'earth')+
   '</div>'+
   '<div class="geapa-axis-actions-row">'+
    (canManage?'<button type="button" class="primary-button" data-axis-new>+ Novo eixo</button>'+
    '<button type="button" class="secondary-button" data-axis-save-draft'+(dirty?'':' disabled')+'>Salvar rascunho</button>':'')+
    (showPublishControl?'<button type="button" class="primary-button" data-axis-publish-open'+(dirty||!current.draft||!canSubmitDraft?' disabled':'')+'>Publicar alterações</button>':'')+
    (canManage&&current.draft?'<button type="button" class="secondary-button" data-axis-discard-draft>Descartar rascunho</button>':'')+
    (admin&&current.proposal&&current.rights?.canManage===true&&!['OPEN','APPROVED'].includes(current.proposal.effectiveState)?'<button type="button" data-axis-discard-draft>Arquivar proposta e descartar rascunho</button>':'')+
   '</div>'+
  '</div>'
 :
  '<p class="geapa-axis-notice">Guia orientativo, sem valor normativo. A consulta não altera classificações ou regras das apresentações.</p>'
 )+
 (admin?renderAxisProposal(current):'')+
 '<div class="geapa-list-toolbar-box"><label class="geapa-axis-search"><span>Buscar eixos e assuntos</span><input type="search" data-axis-search placeholder="Nome, código, palavra-chave ou assunto"></label></div>'+
 '<p class="geapa-results" data-axis-count role="status">'+displayItems.length+' eixos · versão '+esc(current.revision)+'</p>'+
 '<div data-axis-results>'+renderAxes(displayItems,canManage,displayItems.length)+'</div></div>';
}

export function draftChanges(saved:Axis[],edited:Axis[]){
 const byCode=new Map(saved.map(item=>[item.code,item]));
 return edited.filter(item=>JSON.stringify(item)!==JSON.stringify(byCode.get(item.code))).map(({reference,documentedUpdatedAt,...item})=>item);
}
let pending=false;
async function submitAction(payload:Record<string,unknown>,feedback:HTMLElement|null){
 const allowed=payload.action==='VOTE'?current?.rights?.canVote===true:payload.action==='PUBLISH'?current?.rights?.canPublish===true:payload.action==='PROPOSE'?current?.rights?.canPropose===true:current?.rights?.canManage===true;
 if(!allowed||pending||route()!=='admin-eixos-tematicos')return;
 if(!current)return;
 const epoch=generation;
 pending=true;
 const busyTarget=feedback?.closest('form')||document.querySelector('.geapa-axis-actions-row');
 busyTarget?.setAttribute('aria-busy','true');
 try{
  const response=await (window as Host).PortalGeapaApi?.apiPost?.('/admin/eixos-tematicos/salvar',{payload:JSON.stringify({
   ...payload,expectedRevision:current.revision,expectedDraftRevision:current.draftRevision
  })});
  if(!response?.ok)throw Error(response?.message||'Operação indisponível.');
  if(epoch===generation)await load();
 }catch(error){if(epoch===generation&&feedback)feedback.textContent=error instanceof Error?error.message:'Falha ao registrar.';}
 finally{pending=false;busyTarget?.removeAttribute('aria-busy');}
}
function handleSaveDraft(){
 if(!current||!workingDraftItems)return;
 const items=draftChanges(current.draft?.items||current.items,workingDraftItems);
 if(items.length)void submitAction({action:'DRAFT_SAVE',items},document.querySelector('[data-axis-count]'));
}
function handleDiscardDraft(){
 void submitAction({action:'DISCARD_DRAFT'},document.querySelector('[data-axis-count]'));
}
function handlePublish(form:HTMLFormElement){
 if(!current?.draft)return;
 const fd=new FormData(form);
 const materiality=String(fd.get('materiality')||current.draft.changeType),structural=materiality==='STRUCTURAL',basis=String(fd.get('basis')||'').trim();
 if(structural&&basis.length<10){const feedback=form.querySelector('[data-feedback]');if(feedback)feedback.textContent='Informe o fundamento com pelo menos 10 caracteres.';return;}
 void submitAction({action:structural?'PROPOSE':'PUBLISH',basis,...(structural?{days:Number(fd.get('days'))}:{minutesRef:''}),materiality,contentHash:current.draft.contentHash},form.querySelector('[data-feedback]'));
}

if(typeof document!=='undefined'){
 document.addEventListener('portal:navigationchange',()=>{generation++;clear();if(active())void load();});
 for(const event of ['portal:act-session-cleared','portal:act-session-suspended','portal:navigationdenied'])document.addEventListener(event,()=>{generation++;clear();if(route()==='admin-eixos-tematicos')document.getElementById('placeholder-content')?.replaceChildren();});
 document.addEventListener('change',e=>{
  if(!(e.target instanceof HTMLSelectElement)||!e.target.matches('[data-axis-publish-form] select[name="materiality"]'))return;
  const form=e.target.closest('form'),basis=form?.querySelector<HTMLTextAreaElement>('textarea[name="basis"]');
  if(!basis)return;
  if(e.target.value==='STRUCTURAL')basis.setAttribute('minlength','10');
  else basis.removeAttribute('minlength');
 });
 document.addEventListener('input',e=>{
  if(!(e.target instanceof HTMLInputElement)||!e.target.matches('[data-axis-search]')||!current)return;
  const listToSearch=workingDraftItems||current.items;
  const items=filteredAxes(listToSearch,e.target.value),el=document.querySelector('[data-axis-results]'),count=document.querySelector('[data-axis-count]');
  if(el)el.innerHTML=renderAxes(items,route()==='admin-eixos-tematicos'&&current.rights?.canManage===true&&!current.proposal,listToSearch.length);
  if(count)count.textContent=items.length+(items.length===1?' eixo encontrado':' eixos encontrados');
 });
 
 document.addEventListener('submit',e=>{
  if(!(e.target instanceof HTMLFormElement))return;
  if(e.target.matches('[data-axis-vote-form]')){e.preventDefault();void submitAction({action:'VOTE',choice:String(new FormData(e.target).get('choice')),contentHash:current?.proposal?.contentHash},e.target.querySelector('[data-feedback]'));return;}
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
   const complementaryInfo=String(fd.get('complementaryInfo')||'').replace(/\r\n?/g,'\n').trim();
   const administrativeNotes=String(fd.get('administrativeNotes')||'').trim();
   const activeCheck=fd.get('active')!==null;
   
   if(!workingDraftItems)workingDraftItems=current?.items.map(x=>({...x}))||[];
   const existingIndex=workingDraftItems.findIndex(x=>x.code===code);
   if(existingIndex>=0&&e.target.dataset.new==='yes'){const field=e.target.elements.namedItem('code') as HTMLInputElement;field.setCustomValidity('Código já cadastrado.');field.reportValidity();field.oninput=()=>field.setCustomValidity('');return;}
   const original=workingDraftItems[existingIndex];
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
    examples:original?.examples||examples,
    keywords:original?.keywords||keywords,
    disciplines:original?.disciplines||disciplines,
    complementaryInfo,
    guide:{
     scope,
     examples,
     keywords,
     disciplines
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
  
 });

 document.addEventListener('click',e=>{
  if(!(e.target instanceof Element)||e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
  if(e.target.closest('[data-axis-refresh]')){void load();return;}
  if(e.target.closest('[data-axis-guide]')){void downloadGuide();return;}
  if(e.target.closest('[data-axis-enact]')&&current?.proposal){void submitAction({action:'PUBLISH',basis:current.proposal.basis,minutesRef:'',materiality:'STRUCTURAL',contentHash:current.proposal.contentHash},document.querySelector('[data-axis-count]'));return;}
  if(e.target.closest('[data-axis-save-draft]')){handleSaveDraft();return;}
  if(e.target.closest('[data-axis-discard-draft]')){handleDiscardDraft();return;}
  if(e.target.closest('[data-axis-publish-open]')&&current?.draft){openModal(renderPublishModal(current));return;}
  if(e.target.closest('[data-axis-history-open]')&&current){openModal(renderHistoryModal(current.history||[]));return;}
  
  if(e.target.closest('[data-axis-new]')){
   const nextOrder=1+Math.max(0,...(workingDraftItems||[]).map(item=>item.order));
   const newAxis:Axis={
    code:'EIXO_'+(nextOrder<10?'0'+nextOrder:nextOrder),
    order:nextOrder,
    roman:['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'][nextOrder-1]||String(nextOrder),
    name:'',shortName:'',formLabel:'',summary:'',active:true,
    documentedUpdatedAt:new Date().toISOString().slice(0,10),
    examples:[],keywords:[],disciplines:[],
    complementaryInfo:'',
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
 
 watchManifestationRestoration({container:()=>document.getElementById('placeholder-content'),isCurrent:()=>active(),onRestore:()=>{if(active())void load();}});

 if(active())void load();
}
