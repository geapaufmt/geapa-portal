import {mountCycleParameters} from '../act-ui/cycle-parameters.mjs';
import {frequencySummary,mountFrequencyPlan} from '../act-ui/model-frequency-editor.mjs';
import {cycleDashboard,cycleDetail,semesterCard,interval,statusLabel,cycleEditable} from './admin-panels.mjs';
// Existing Portal facade and command journal. UI visibility grants no authority.
const esc=v=>window.PortalGeapaUi.escaparHtml(String(v??''));
const api=()=>window.PortalGeapaApi;
const canWriteRoute=route=>typeof api()?.isWriteRouteAvailable==='function'?api().isWriteRouteAvailable(route):true;
const createPager=()=>{
 if(typeof window.PortalDesign?.createCursorPaginationState==='function')return window.PortalDesign.createCursorPaginationState({status:'',search:'',order:'canonical'});
 let page=1,pageSize=null,currentCursor=null,prevCursors=[],nextCursor=null,hasMore=false,filters={status:'',search:'',order:'canonical'},selectedId=null,loading=false,notice='';
 return {
  snapshot:()=>({page,pageSize,currentCursor,prevCursors:[...prevCursors],nextCursor,hasMore,hasPrev:prevCursors.length>0,filters:{...filters},selectedId,loading,notice}),
  queryParams:()=>({...filters,...(currentCursor?{cursor:currentCursor}:{})}),
  applyPage(p,sz){page=p?.page||prevCursors.length+1;pageSize=p?.pageSize??sz??pageSize;nextCursor=p?.hasMore&&p?.nextCursor?p.nextCursor:null;hasMore=!!nextCursor;loading=false;},
  goNext(){if(loading||!hasMore||!nextCursor)return false;prevCursors.push(currentCursor);currentCursor=nextCursor;page++;notice='';return true;},
  goPrev(){if(loading||!prevCursors.length)return false;currentCursor=prevCursors.pop()??null;page=Math.max(1,prevCursors.length+1);notice='';return true;},
  setFilters(nf){filters={...filters,...nf};currentCursor=null;prevCursors=[];nextCursor=null;hasMore=false;page=1;notice='';},
  reset(n=''){currentCursor=null;prevCursors=[];nextCursor=null;hasMore=false;page=1;loading=false;notice=n;},
  select(id){selectedId=id||null;},
  setLoading(v){loading=v;},
  isStaleCursorError:err=>/STALE_REVISION|PAGINATION_|INVALID_CURSOR/.test(String(err?.reasonCode||err?.errorCode||err?.code||'')),
  recoverFromStaleCursor(n=''){this.reset(n);}
 };
};
let generation=0,shown=null,pager=createPager(),selectedCycleSnapshot=null;
const field=(name,label,type='text',value='')=>`<label>${label}<input name="${name}" type="${type}" value="${esc(value)}" required></label>`;
const reason=()=>'<label>Motivo<textarea name="reason" required maxlength="2000"></textarea></label>';
const dates=x=>`${esc(x.civilStart)} – ${esc(x.civilEnd)}`;
async function get(route,params={}){const r=await api().apiGet(route,params);if(!r.ok){const err=Error(r.message||'Consulta indisponível.');err.code=r.errorCode;err.reasonCode=r.reasonCode;throw err;}return r.data;}
async function send(route,payload){const r=await api().apiPost(route,{payload:JSON.stringify(payload)});if(!r.ok){const err=Error(r.message||'Não foi possível confirmar. Tente novamente para recuperar o mesmo envio.');err.code=r.errorCode;err.reasonCode=r.reasonCode;throw err;}return r.data;}
function panel(){return document.getElementById('functional-governance-content');}
function findCycle(id){return shown?.cycles.find(x=>x.id===id)||(selectedCycleSnapshot?.id===id?selectedCycleSnapshot:null);}
function syncCycleSelection(id){
 const root=panel();if(!root)return;
 root.querySelectorAll('article[data-cycle-id]').forEach(card=>{
  const match=Boolean(id&&card.dataset.cycleId===id);
  if(match){
   card.setAttribute('data-selected','true');card.setAttribute('aria-current','true');
   const st=card.querySelector('.geapa-record-status');
   if(st&&!st.querySelector('[data-cycle-selected-badge]')){
    const s=document.createElement('span');s.setAttribute('data-cycle-selected-badge','true');
    const inner=window.PortalDesign?.statusBadge?window.PortalDesign.statusBadge('Selecionado','info'):'<span class="geapa-status geapa-status-info">Selecionado</span>';
    s.innerHTML=inner;st.querySelector('small')?.before(s)||st.append(s);
   }
  }else{
   card.removeAttribute('data-selected');card.removeAttribute('aria-current');
   card.querySelector('[data-cycle-selected-badge]')?.remove();
  }
 });
}
function rememberCycle(id){pager.select(id);syncCycleSelection(id);const c=shown?.cycles.find(x=>x.id===id);if(c)selectedCycleSnapshot=c;return findCycle(id);}
function cycleQueryParams(){
 const raw=pager.queryParams(),out={};
 if(raw.cursor)out.cursor=raw.cursor;
 if(raw.status)out.status=raw.status;
 if(raw.search)out.search=raw.search;
 if(raw.order&&raw.order!=='canonical')out.order=raw.order;
 return out;
}
function paintDashboard(loading=false){
 const el=panel();if(!el||!shown)return;
 const snap=pager.snapshot();
 const section=window.PortalGeapaNavigation?.getRotaAtual()==='admin-semestres-letivos'?'semesters':'cycles';
 el.classList.add('geapa-admin','geapa-governance');
 el.setAttribute('aria-busy',loading?'true':'false');
 el.innerHTML=cycleDashboard(shown,section,{semesterWriteAvailable:canWriteRoute('/admin/ciclos-semestres/semestre'),filters:snap.filters,page:snap.page,hasPrev:snap.hasPrev,selectedCycleId:snap.selectedId,loading,notice:snap.notice});
}
async function loadCycles(retried=false){
 const g=++generation,el=panel();if(!el)return;
 pager.setLoading(true);
 if(shown){
  el.setAttribute('aria-busy','true');
  el.querySelectorAll('[data-cycles-page]').forEach(b=>{b.disabled=true;});
  const statusEl=el.querySelector('[data-cycle-loading-status]');
  if(statusEl)statusEl.hidden=false;
 }else{
  el.setAttribute('aria-busy','true');
  el.textContent='Carregando ciclos e semestres…';
 }
 try{
  const d=await get('/admin/ciclos-semestres',cycleQueryParams());
  if(g!==generation)return;
  shown=d;
  pager.applyPage(d.pagination,d.paginationConfig?.pageSize);
  const selectedId=pager.snapshot().selectedId;
  if(selectedId){const updated=d.cycles.find(x=>x.id===selectedId);if(updated)selectedCycleSnapshot=updated;}
  paintDashboard(false);
 }catch(e){
  if(g!==generation)return;
  if(!retried&&pager.isStaleCursorError(e)){
   pager.recoverFromStaleCursor('A listagem ou o limite de ciclos por página mudou. Exibindo a página 1.');
   return loadCycles(true);
  }
  pager.setLoading(false);
  el.setAttribute('aria-busy','false');
  const message=document.createElement('p');message.setAttribute('role','alert');message.textContent=e.message;
  const retry=document.createElement('button');retry.type='button';retry.textContent='Atualizar consulta';
  retry.addEventListener('click',()=>{pager.reset();void loadCycles();},{once:true});el.replaceChildren(message,retry);
 }
}

let governanceModal=null;
function editor(title,body){
 if(!governanceModal){governanceModal=document.createElement('div');governanceModal.className='modal-backdrop';governanceModal.hidden=true;governanceModal.innerHTML='<section class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="governance-dialog-title"><div class="modal-topbar"><h2 id="governance-dialog-title"></h2><button type="button" data-admin-modal-close>Fechar</button></div><div id="governance-editor"></div></section>';document.body.append(governanceModal);}
 governanceModal.classList.remove('geapa-parameter-dialog');governanceModal.removeAttribute('data-geapa-dirty');governanceModal.querySelector('[data-discard-prompt]')?.remove();governanceModal.setAttribute('data-geapa-protect-draft','');governanceModal.querySelector('h2').textContent=title;const content=governanceModal.querySelector('#governance-editor');content.innerHTML=body;window.PortalDesign.openDetailDialog(governanceModal,()=>{content.replaceChildren();});return content;
}
async function parameters(id,cursor){
 const g=generation;rememberCycle(id);const box=editor('Gerenciar parâmetros','<p>Carregando configuração e histórico…</p>');
 try{const d=await get('/admin/ciclos-semestres/parametros',{cycleId:id,...(cursor?{cursor}:{})});if(g!==generation||!box.isConnected)return;
 const c=findCycle(id);mountCycleParameters(box,d,send,async next=>{await Promise.all([loadCycles(),parameters(id,next)]);},c?frequencySummary(c,canWriteRoute):'',typeof api()?.isReadRouteBlocked==='function'?api().isReadRouteBlocked('/admin/apresentacoes/cotas'):true);
 }catch(e){if(g===generation)box.textContent=e.message;}
}
document.addEventListener('portal:cycle-parameters',e=>void parameters(e.detail.cycleId));
function detailsCycle(id){const c=rememberCycle(id);if(c){editor(c.label,cycleDetail(c,shown)+frequencySummary(c));}}
function detailsSemester(id){const s=shown?.semesters.find(x=>x.id===id);if(!s)return;const c=shown.cycles.find(x=>x.id===s.cycleId);const cycleLabel=c?.label||s.cycleLabel||(s.cycleId?'Vínculo informado; ciclo em outra página ('+s.cycleId+')':'Sem associação');editor('Semestre '+s.label,window.PortalDesign.detailFacts([['Identificação',s.label],['Período',interval(s)],['Status',statusLabel(s.status)],['Revisão',s.revision],['Ciclo',cycleLabel],['ID',s.id]])+(c&&cycleEditable(c,shown)?'<button type="button" data-cycle-associate="'+esc(c.id)+'">Editar associação no ciclo</button>':''));}
function associationPicker(){if(!shown)return;editor('Associar semestres a ciclo','<p>Selecione o ciclo desta página para revisar seus semestres vinculados.</p><div class="geapa-choice-list">'+shown.cycles.filter(c=>cycleEditable(c,shown)).map(c=>'<button type="button" data-cycle-associate="'+esc(c.id)+'">'+esc(c.label)+' · '+dates(c)+'</button>').join('')+'</div>');}

function editCycle(id,association=false){
 if(!shown||(!id&&!shown.canCreateCycle))return;
 const c=(id?rememberCycle(id):null)||{id:'',revision:0,label:'',civilStart:'',civilEnd:'',status:'DRAFT'};
 if(id&&!cycleEditable(c,shown))return;
 const form=editor(association?'Associar semestres':id?'Editar ciclo':'Novo ciclo de atividades','');
 form.innerHTML=`<form data-cycle-form class="readonly-form"><input name="id" type="hidden" value="${esc(c.id)}"><input name="revision" type="hidden" value="${c.revision}">${field('label','Identificação / nome','text',c.label)}${field('civilStart','Data inicial','date',c.civilStart)}${field('civilEnd','Data final','date',c.civilEnd)}${!id?'<label>Configuração institucional de referência<select name="policyId" required><option value="">Selecione</option>'+shown.policies.map(p=>`<option value="${esc(p.id)}">${esc(p.label)}</option>`).join('')+'</select></label>':''}<fieldset><legend>Semestres associados</legend><p class="geapa-detail-note">Marque para associar; desmarque para desassociar. O Core revalida as datas e os vínculos ao salvar.</p><div data-semester-choices></div></fieldset>${!id?'<p>Após salvar, defina os parâmetros neste mesmo fluxo. O ciclo permanece em rascunho até validação, aprovação e abertura.</p>':''}${reason()}<button type="submit">${association?'Salvar associação':'Salvar ciclo'}</button><p data-feedback role="status"></p></form>`;
 const f=form.querySelector('form');if(association)f.elements.label.readOnly=true;if(association||(id&&c.status!=='DRAFT')){f.elements.civilStart.readOnly=true;f.elements.civilEnd.readOnly=true;}
 const selected=new Set(shown.semesters.filter(s=>s.cycleId===id).map(s=>s.id));f.addEventListener('change',e=>{if(e.target.name==='semesterIds'){if(e.target.checked)selected.add(e.target.value);else selected.delete(e.target.value);}});
 const render=()=>{const start=f.elements.civilStart.value,end=f.elements.civilEnd.value;f.querySelector('[data-semester-choices]').innerHTML=shown.semesters.filter(s=>(!s.cycleId||s.cycleId===id)&&start&&end&&s.civilStart>=start&&s.civilEnd<=end).map(s=>`<label><input type="checkbox" name="semesterIds" value="${esc(s.id)}" ${selected.has(s.id)?'checked':''}>${esc(s.label)} · ${dates(s)}</label>`).join('')||'<p>Nenhum semestre disponível integralmente contido nestas datas.</p>';};
 f.elements.civilStart.onchange=render;f.elements.civilEnd.onchange=render;render();
}
function newSemester(){if(!shown?.canSaveSemester||!canWriteRoute('/admin/ciclos-semestres/semestre'))return;editor('Novo semestre letivo','').innerHTML=`<form data-semester-form class="readonly-form">${field('label','Identificação')}${field('civilStart','Data inicial','date')}${field('civilEnd','Data final','date')}<p>O semestre será salvo sem vínculo com ciclo.</p>${reason()}<button type="submit">Salvar semestre</button><p data-feedback role="status"></p></form>`;}
let dialog;
async function windows(notice=''){const time=v=>new Date(v).toLocaleString('pt-BR',{timeZone:'America/Cuiaba'});
 if(!dialog){dialog=document.createElement('dialog');dialog.className='situation-card';document.body.append(dialog);}dialog.innerHTML='<button data-window-dismiss>Fechar formulário</button><p>Carregando prazos…</p>';if(!dialog.open)dialog.showModal();
 try{const d=await get('/admin/justificativas/janelas');if(!dialog.open)return;dialog.innerHTML=`<button data-window-dismiss>Fechar formulário</button><h2>Prazos extraordinários de justificativas</h2><p role="status">${esc(notice)}</p><p>Fechar este formulário não encerra nenhum prazo.</p><p>Para abrir um prazo, acesse Atividades → Opções na atividade desejada.</p><h3>Histórico de prazos</h3>${d.windows.map(w=>`<article><p>${esc(w.status)} · até ${esc(new Date(w.deadline).toLocaleString('pt-BR',{timeZone:'America/Cuiaba'}))}</p><p>${esc(w.reason)}</p><p>${esc(w.openedAt?'Aberto em '+time(w.openedAt)+(w.openedByLabel?' por '+w.openedByLabel:' · autoria não disponível'):'Data de abertura não disponível')}</p>${w.closedAt?'<p>'+esc('Encerrado em '+time(w.closedAt)+(w.closedByLabel?' por '+w.closedByLabel:''))+'</p>':''}${w.status==='OPEN'&&d.canClose?`<form data-window-close><input type="hidden" name="id" value="${esc(w.id)}"><input type="hidden" name="revision" value="${w.revision}"><label>Ação<select name="action"><option value="CLOSE">Encerrar</option><option value="CANCEL">Cancelar</option></select></label>${reason()}<button type="submit">Encerrar prazo extraordinário</button><p data-feedback role="status"></p></form>`:''}</article>`).join('')}`;
 }catch(e){dialog.innerHTML='<button data-window-dismiss>Fechar formulário</button><p>'+esc(e.message)+'</p>';}
}
document.addEventListener('click',e=>{
 const pageBtn=e.target.closest('[data-cycles-page]');
 if(pageBtn){
  const act=pageBtn.dataset.cyclesPage;
  if(act==='next'&&pager.goNext())void loadCycles();
  else if(act==='prev'&&pager.goPrev())void loadCycles();
  else if(act==='refresh'){pager.reset();void loadCycles();}
  return;
 }
 if(e.target.closest('[data-cycle-filters-clear]')){
  pager.setFilters({status:'',search:'',order:'canonical'});
  void loadCycles();
  return;
 }
 const parameter=e.target.closest('button[data-cycle-parameters]');if(parameter)void parameters(parameter.dataset.cycleParameters);
 const frequency=e.target.closest('[data-cycle-frequency]');if(frequency){const c=rememberCycle(frequency.dataset.cycleFrequency);if(c){const box=editor('Planejamento e frequência — '+c.label,'');mountFrequencyPlan(box,c,shown.frequencyPolicies||[],send,()=>{governanceModal.removeAttribute('data-geapa-dirty');window.PortalDesign.closeDetailDialog(governanceModal);void loadCycles();},canWriteRoute);}}
 if(e.target.closest('[data-semester-new]'))newSemester();
 const detail=e.target.closest('[data-cycle-detail]');if(detail)detailsCycle(detail.dataset.cycleDetail);
 const sem=e.target.closest('[data-semester-detail]');if(sem)detailsSemester(sem.dataset.semesterDetail);
 const association=e.target.closest('[data-cycle-associate]');if(association)editCycle(association.dataset.cycleAssociate,true);
 if(e.target.closest('[data-cycle-association-picker]'))associationPicker();
 const cycle=e.target.closest('[data-cycle-edit]');if(cycle)editCycle(cycle.dataset.cycleEdit);
 if(e.target.closest('[data-exceptional-window]'))void windows();
 if(e.target.closest('[data-window-dismiss]'))dialog.close();
});
document.addEventListener('submit',async e=>{
 const f=e.target;
 if(f.matches('[data-cycle-filters]')){
  e.preventDefault();
  const fd=new FormData(f);
  pager.setFilters({status:String(fd.get('status')||'').trim(),search:String(fd.get('search')||'').trim(),order:String(fd.get('order')||'canonical').trim()});
  void loadCycles();
  return;
 }
 if(!f.matches('[data-semester-form],[data-cycle-form],[data-window-open],[data-window-close]'))return;e.preventDefault();if(f.dataset.saving==='true')return;f.dataset.saving='true';const epoch=generation,busyModal=governanceModal?.contains(f)?governanceModal:null;busyModal?.setAttribute('aria-busy','true');const values=new FormData(f),v=Object.fromEntries(values),feedback=f.querySelector('[data-feedback]'),buttons=f.querySelectorAll('button');buttons.forEach(b=>b.disabled=true);feedback.textContent='Salvando…';
 try{let route,payload;
  if(f.matches('[data-semester-form]')){if(!canWriteRoute('/admin/ciclos-semestres/semestre'))throw Error('O registro de semestre letivo não está habilitado neste ambiente.');route='/admin/ciclos-semestres/semestre';payload={...v,id:'',revision:0,status:'PLANNED'};}
  else if(f.matches('[data-cycle-form]')){route='/admin/ciclos-semestres/ciclo';payload={...v,revision:Number(v.revision),policyId:v.policyId||'',semesterIds:values.getAll('semesterIds')};}
  else if(f.matches('[data-window-open]')){route='/admin/justificativas/janelas/abrir';payload={activityIds:values.getAll('activityIds'),deadline:Date.parse(v.deadline+':00-04:00'),reasonCode:v.reasonCode,reason:v.reason};if(!payload.activityIds.length)throw Error('Selecione pelo menos uma atividade.');}
  else{route='/admin/justificativas/janelas/encerrar';payload={...v,revision:Number(v.revision)};}
  const result=await send(route,payload);if(epoch!==generation)return;busyModal?.removeAttribute('aria-busy');feedback.textContent='Salvo.';document.dispatchEvent(new CustomEvent('portal:justificativas-atualizadas'));if(route.startsWith('/admin/ciclos')){governanceModal.removeAttribute('data-geapa-dirty');window.PortalDesign.closeDetailDialog(governanceModal);if(payload.id)pager.select(payload.id);await loadCycles();if(route==='/admin/ciclos-semestres/ciclo'&&!payload.id){const id=result?.result?.cycleRef?.id||result?.cycleRef?.id||shown?.cycles.find(c=>c.label===payload.label&&c.civilStart===payload.civilStart&&c.status==='DRAFT')?.id;if(id){pager.select(id);await parameters(id);}}}else await windows(payload.action==='CANCEL'?'Prazo extraordinário cancelado e confirmado.':'Prazo extraordinário encerrado e confirmado. Nenhum novo prazo foi aberto.');
 }catch(error){if(epoch===generation)feedback.textContent=error.message;}finally{f.dataset.saving='false';busyModal?.removeAttribute('aria-busy');buttons.forEach(b=>b.disabled=false);}
});
document.addEventListener('portal:institutional-parameter-updated',()=>{
 const id=window.PortalGeapaNavigation?.getRotaAtual();
 pager.reset('Parâmetro operacional atualizado. Exibindo a página inicial.');
 if(['admin-ciclos-semestres','admin-semestres-letivos'].includes(id))void loadCycles();
});
document.addEventListener('portal:navigationchange',e=>{const id=e.detail?.rota?.id;generation++;window.PortalDesign.closeDetailDialog(governanceModal,true);document.getElementById('exceptional-window-entry')?.remove();if(['admin-ciclos-semestres','admin-semestres-letivos'].includes(id))void loadCycles();if(id==='admin-justificativas'&&window.PortalGeapaAuth?.canRegisterAttendance()){const bar=document.createElement('p');bar.id='exceptional-window-entry';bar.innerHTML='<button data-exceptional-window>Histórico de prazos extraordinários</button>';document.getElementById('placeholder-content').before(bar);}});
document.addEventListener('portal:act-session-cleared',()=>{generation++;shown=null;selectedCycleSnapshot=null;pager=createPager();window.PortalDesign.closeDetailDialog(governanceModal,true);dialog?.close();if(dialog)dialog.textContent='';if(panel())panel().textContent='';document.getElementById('exceptional-window-entry')?.remove();});
// Creation resolves the current cycle and the dated canonical semester in Core.
