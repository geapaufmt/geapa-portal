import {mountDocumentManagement} from './institutional-document-management.mjs';
import {mountFileDownloads} from './institutional-document-files.mjs';
import {mountProcedures} from './board-procedures.mjs';
import {mountMinutes} from './institutional-minutes.mjs';
import {governanceSections,archiveCollections,governanceNavigation,scopedQuery,mountGovernanceSearch,emptyGovernanceQuery,type GovernanceQuery,type GovernanceSection,type ArchiveCollection} from './institutional-governance-search.mjs';
import {mountGovernance,type Governance} from './institutional-governance.mjs';
import {parameterCards,parameterDetail,parameterForm,parameterEvidenceDetail,type Parameter,type ParameterCategory} from './institutional-parameters.mjs';
import {renderNormView,normDetail,visibilityForm,type NormRecord,type NormView} from './institutional-norms.mjs';
import {mountNormManagement,type NormManagementView} from './institutional-norm-updates.mjs';
import {renderSectionEditorRow,syncDocFormatRequirements,renderManifestationSummaryPanel,type ManifestationSummaryView,type DocTab} from './institutional-documents-workspace.mjs';
import {suspendProtectedDialogs,esc,header,statusBadge,techDetails,detailFacts,detailSection,openDetailDialog,closeDetailDialog} from './design-system.mjs';
import {isManifestationBlockedResult,renderManifestationRestrictionNotice,watchManifestationRestoration} from './document-manifestations-dialog.mjs';
import {mountCourseCatalog} from './course-catalog.mjs';
import {renderRegistryWorkspace,REGISTRY_TABS,type InstitutionalRegistryView,type RegistryTab} from './institutional-registry-workspace.mjs';
export type InstitutionalRecord={parameter?:Parameter;parameterEvidence?:unknown;id:string;title:string;kind:string;status:string;classification:string;fields:{label:string;value:string}[];sources:{document:string;sheet:string;row:number;hash:string}[];issues:string[];canonical:null|{path:string;status:string;evidence:string}};
export type InstitutionalDirectory={schemaVersion:'institutional-consultation-v1'|'institutional-instruments-view-v1';governance?:Governance;normManagement?:NormManagementView|null;registry?:InstitutionalRegistryView|null;section:string;revision:number;nature:string;sourceHash:string;items:InstitutionalRecord[];total:number;page:number;pages:number;kinds:string[];editingEnabled:boolean;editableFields?:string[];validUntil:number;delegatedMinuteOnly?:boolean};
export const institutionalSections=[['identity','Identidade e referências institucionais'],['parameters','Parâmetros operacionais'],['norms','Normas e documentos'],['governance','Governança e deliberações']] as const;
const classifications:Record<string,string>={EDITORIAL:'Editorial',CONFIGURABLE:'Operacional configurável',NORMATIVE_CONDITIONAL:'Normativamente condicionado',TECHNICAL_RESTRICTED:'Técnico / restrito'};
let registryTab:RegistryTab='identity';
export function renderInstitutionalDirectory(v:InstitutionalDirectory,query='',kind='',tab:RegistryTab=registryTab):string{
 if(v.section==='parameters'&&v.items.some(r=>!r.parameter))return header('Parâmetros operacionais','Atualize a consulta após a atualização compatível do Core.')+'<p>Os parâmetros documentais continuam vinculados a Normas e documentos.</p>';
 if(v.section==='parameters')return parameterCards(v.items as (InstitutionalRecord&{parameter:Parameter})[],query,kind,parameterFilters,parameterTab);
 if(v.section==='identity'&&v.registry)return renderRegistryWorkspace(v.registry,tab,v.items?.length||0);
 const title=institutionalSections.find(([id])=>id===v.section)?.[1]||'Gestão Institucional';
 return '<div class="geapa-pattern geapa-pattern-list">'+header(title,'Gestão Institucional · consulta documental e referências canônicas.','<button type="button" data-institutional-refresh>Atualizar consulta</button>'+ (v.section==='identity'?'<button type="button" data-institutional-recover>Consultar último envio</button>':''))+
 '<p class="geapa-board-notice">Um registro documental não altera regras nem comprova aprovação por si só. Edição e publicação dependem de competência e autorização específicas.</p>'+
 `<form data-institutional-search class="geapa-list-toolbar-box institutional-search"><label>Buscar nesta seção<input type="search" name="query" maxlength="80" value="${esc(query)}"></label><label>Tipo<select name="kind"><option value="">Todos</option>${v.kinds.map(k=>`<option ${k===kind?'selected':''}>${esc(k)}</option>`).join('')}</select></label><button type="submit">Buscar</button></form>`+
 `<p class="geapa-results" role="status">${v.total} registros · revisão ${v.revision} · página ${v.page} de ${v.pages}</p><div class="geapa-record-grid">${v.items.map((r,i)=>`<article class="geapa-record" data-institutional-card="${i}"><header class="geapa-record-head"><h3>${esc(r.title)}</h3>${statusBadge(r.status,r.issues.length?'pending':'info')}</header><p class="geapa-record-subid">${esc(r.id)}</p><p>${esc(classifications[r.classification]||r.classification)}</p>${r.issues.length?`<p>${r.issues.length} observação(ões) para conferência</p>`:''}<footer class="geapa-record-foot"><span>${esc(r.kind)}</span><button type="button" class="secondary-button compact-button" data-institutional-detail="${i}" aria-haspopup="dialog" aria-label="Ver detalhes: ${esc(r.title)}">Ver detalhes</button></footer></article>`).join('')||'<p>Nenhum registro corresponde à consulta.</p>'}</div>`+
 `<div class="institutional-pagination"><button type="button" data-institutional-page="${v.page-1}" ${v.page<=1?'disabled':''}>Anterior</button><button type="button" data-institutional-page="${v.page+1}" ${v.page>=v.pages?'disabled':''}>Próxima</button></div></div>`;
}
export function renderInstitutionalDetail(r:InstitutionalRecord,editable=false):string{
 return `<section class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="institutional-detail-title"><header class="modal-topbar"><h2 id="institutional-detail-title">${esc(r.title)}</h2><button type="button" data-admin-modal-close aria-label="Fechar detalhes">×</button></header>`+
 detailFacts([['Estado documental',r.status],['Classificação',classifications[r.classification]||r.classification]])+
 detailSection('Registro documental',detailFacts(r.fields.map(f=>[f.label,f.value])))+
 detailSection('Autoridade operacional',r.canonical?`<p>${esc(r.canonical.status)}</p><p>${esc(r.canonical.evidence)}</p><small class="geapa-record-subid">${esc(r.canonical.path)}</small>`:'<p>Não há uso operacional comprovado nesta referência. A consulta não ativa regras.</p>')+
 (r.issues.length?detailSection('Pendências documentais','<ul>'+r.issues.map(i=>`<li>${esc(i)}</li>`).join('')+'</ul>'):'')+
 (r.parameter?parameterDetail(r.parameter):'')+(r.parameterEvidence?parameterEvidenceDetail(r.parameterEvidence):'')+
 (editable?'<button type="button" class="primary-button" data-institutional-edit>Editar contato institucional</button>':'')+
 techDetails('Identificadores técnicos',[['Identificador',r.id]])+detailSection('Proveniência',r.sources.map(s=>`<p>${esc(s.document)} · ${esc(s.sheet)} · linha ${s.row}</p><small class="institutional-hash">SHA-256 ${esc(s.hash)}</small>`).join(''))+'</section>';
}
type Host=Window&{PortalGeapaApi?:{apiPost:(route:string,params:{payload:string})=>Promise<{ok:boolean;data:any;message?:string}>;apiGet:(route:string,params:Record<string,string|number>)=>Promise<{ok:boolean;data:InstitutionalDirectory;code?:string;message?:string}>};PortalGeapaNavigation?:{getRotaAtual:()=>string}};
let instrument='',visibility='VISIBLE',parameterFilters={type:'',status:'',competence:''};
let parameterTab:ParameterCategory='PORTAL';
function navigateParameters(tab:ParameterCategory){
 if(section()!=='parameters'||tab===parameterTab)return;
 parameterTab=tab;query='';kind='';parameterFilters={type:'',status:'',competence:''};page=1;
 void load().then(()=>document.querySelector<HTMLElement>('[data-parameter-tab][aria-selected="true"]')?.focus());
}
let governanceSession=0;
let governanceTab:GovernanceSection='procedures',archiveCollection:ArchiveCollection='completed';
let pendingOpenMinute:{minuteId:string;number?:string}|null=null;
let pendingOpenMinutesMine=false;
const governanceFilters=new Map<string,GovernanceQuery>();
const filterKey=()=>governanceTab==='archive'?'archive-'+archiveCollection:governanceTab;
function governanceQuery(){return scopedQuery(governanceTab,archiveCollection,governanceFilters.get(filterKey())||emptyGovernanceQuery());}
function resetGovernance(){governanceTab='procedures';archiveCollection='completed';pendingOpenMinute=null;pendingOpenMinutesMine=false;governanceFilters.clear();}
function restoreGovernanceNavigation(){
 if(pendingOpenMinutesMine){governanceTab='minutes';governanceFilters.set('minutes',{...emptyGovernanceQuery(),bucket:'mine',page:1});pendingOpenMinutesMine=false;return;}
 if(pendingOpenMinute){governanceTab='minutes';return;}
 const state=window.history?.state;
 const same=state?.governanceSession===governanceSession;
 governanceTab=same&&Object.hasOwn(governanceSections,state.governanceTab)?state.governanceTab:'procedures';
 archiveCollection=same&&Object.hasOwn(archiveCollections,state.archiveCollection)?state.archiveCollection:'completed';
}
function governanceShell(el:HTMLElement){
 el.innerHTML=header('Governança e deliberações','','<button type="button" data-institutional-refresh>Atualizar consulta</button>')+governanceNavigation(governanceTab,archiveCollection);
 return el.querySelector<HTMLElement>('[data-governance-panel]')!;
}
function governanceView(v:Governance):Governance {
 return governanceTab==='archive'?{...v,procedureTypes:[],canCreateMinute:false,canEdit:false,records:v.records.map(r=>({...r,actions:[]}))}:v;
}
function paintGovernance(panel:HTMLElement,data:InstitutionalDirectory){
 panel.replaceChildren();
 if(data.delegatedMinuteOnly===true&&data.governance?.delegatedMinuteView===true){
  const root=document.getElementById('placeholder-content')||panel;
  root.replaceChildren();
  const headerHost=document.createElement('div');
  headerHost.innerHTML=header('Minutas atribuídas à minha assessoria','Acesso restrito exclusivamente à redação da minuta comum delegada. Nenhum acesso geral ao Diretório institucional foi concedido.','<button type="button" data-institutional-refresh>Atualizar consulta</button>');
  const rows=document.createElement('div');
  root.append(headerHost,rows);
  const refreshAfterSave=async()=>{const expected=generation+1;await load();return generation===expected&&!!current;};
  governanceCleanup=mountMinutes(rows,data.governance as any,refreshAfterSave,'',root);
  return;
 }
 if(governanceTab==='archive'&&archiveCollection==='index'){
  panel.innerHTML=data.schemaVersion==='institutional-instruments-view-v1'?renderNormView(data as unknown as NormView,query,visibility,true):renderInstitutionalDirectory(data,query,kind);
  return;
 }
 const v=data.governance,q=governanceQuery();
 if(!v?.pagination||!v.filters||v.filters.section!==q.section||v.filters.bucket!==q.bucket||v.filters.state!==q.state){
  panel.textContent='Consulta desta seção indisponível. Atualize para tentar novamente.';return;
 }
 mountGovernanceSearch(panel,q,v.boards||[],v.normativeVersions||[],v.pagination,next=>{governanceFilters.set(filterKey(),next);void load();},governanceTab==='archive'&&['minutes','cancelled'].includes(archiveCollection));
 const rows=document.createElement('div');panel.append(rows);
 const receiptHost=document.getElementById('placeholder-content')!;
 const refreshAfterSave=async()=>{const expected=generation+1;await load();return generation===expected&&!!current;};
 const view=governanceView(v);
 if(q.section==='procedures')governanceCleanup=mountProcedures(rows,view,load,governanceTab==='archive');
 else if(q.section==='minutes'){
  const openTarget=pendingOpenMinute;
  const found=openTarget?view.records?.some((r:any)=>r?.id===openTarget.minuteId):false;
  governanceCleanup=mountMinutes(rows,view,refreshAfterSave,'',receiptHost,found&&openTarget?openTarget.minuteId:'');
  if(openTarget){
   if(found)pendingOpenMinute=null;
   else if(openTarget.number&&q.query!==openTarget.number){
    pendingOpenMinute={minuteId:openTarget.minuteId};
    governanceFilters.set('minutes',{...emptyGovernanceQuery(),query:openTarget.number,page:1});
    void load();
   }else pendingOpenMinute=null;
  }
 }
 else governanceCleanup=mountGovernance(rows,view,refreshAfterSave,'',receiptHost);
 if(v.pagination.total===0)rows.insertAdjacentHTML('beforeend','<p role="status">Nenhum registro encontrado nesta consulta autorizada.</p>');
}
function navigateGovernance(tab:GovernanceSection,collection:ArchiveCollection,remember=true){
 if(section()!=='governance'||(tab===governanceTab&&collection===archiveCollection))return;
 const modal=document.querySelector<HTMLElement>('.modal-backdrop:not([hidden])');
 if(modal){modal.querySelector<HTMLElement>('button')?.focus();return;}
 governanceTab=tab;archiveCollection=collection;
 const focusCollection=document.activeElement?.matches('[data-governance-collection]');
 if(remember)window.history.pushState({...window.history.state,governanceSession,governanceTab:tab,archiveCollection:collection},'');
 void load();
 document.querySelector<HTMLElement>(tab==='archive'&&focusCollection?'[data-governance-collection]':'[data-governance-tab][aria-current="page"]')?.focus();
}
let governanceCleanup:(()=>void)|undefined;
let normManagementCleanup:(()=>void)|undefined;
let courseCatalogHandle:{reload:()=>Promise<void>;destroy:()=>void}|undefined;
let generation=0,current:InstitutionalDirectory|undefined,timer:ReturnType<typeof setTimeout>|undefined,dialog:HTMLElement|undefined,query='',kind='',page=1,editing:InstitutionalRecord|undefined,prepared:any,busy=false;
let loading=false,accessNotice:HTMLElement|undefined;
const registryDrafts=new Map<RegistryTab,Record<string,string|boolean>>();
let docTab:DocTab='NORMATIVE';
const DOC_TABS_IDS:readonly DocTab[]=['NORMATIVE','POLICY','GUIDANCE','REFERENCE'];
interface SavedDocFormState{builderOpen:boolean;sectionCount:number;singles:Record<string,string|boolean>;arrays:Record<string,string[]>}
const docDrafts=new Map<string,SavedDocFormState>();
function snapshotSectionArrays(form:HTMLFormElement,prev:SavedDocFormState){
 prev.sectionCount=form.querySelectorAll('[data-doc-section-row]').length;
 for(const name of ['secId','secHeading','secBody','secItems','secLinks']){
  prev.arrays[name]=[...form.querySelectorAll<HTMLInputElement|HTMLTextAreaElement>(`[name="${name}"]`)].map(el=>el.value);
 }
 prev.arrays.manifestAudience=[...form.querySelectorAll<HTMLInputElement>('input[name="manifestAudience"]:checked')].map(el=>el.value);
}
function saveDocFormDraft(target:Element){
 const form=target.closest('form');if(!form)return;
 const formKey=form.getAttribute('data-doc-draft-key');if(!formKey)return;
 const bucketKey=docTab+'::'+formKey;
 const prev=docDrafts.get(bucketKey)||{builderOpen:Boolean(form.closest('details[open]')),sectionCount:form.querySelectorAll('[data-doc-section-row]').length,singles:{},arrays:{}};
 prev.builderOpen=Boolean(form.closest('details[open]'));
 snapshotSectionArrays(form,prev);
 const arrayNames=new Set(['secId','secHeading','secBody','secItems','secLinks','manifestAudience']);
 if(target instanceof HTMLInputElement||target instanceof HTMLSelectElement||target instanceof HTMLTextAreaElement){
  const name=target.name;
  if(name&&!arrayNames.has(name)){
   if(target instanceof HTMLInputElement&&target.type==='checkbox'){
    prev.singles[name]=target.checked;
   }else{
    prev.singles[name]=target.value;
   }
  }
 }
 docDrafts.set(bucketKey,prev);
}
function restoreDocDrafts(container:Element,tab:DocTab){
 let restored=0;
 for(const [key,state] of docDrafts.entries()){
  if(!key.startsWith(tab+'::'))continue;
  const formKey=key.slice(tab.length+2);
  const form=container.querySelector<HTMLFormElement>(`form[data-doc-draft-key="${formKey}"]`);
  if(!form)continue;
  const det=form.closest<HTMLDetailsElement>('[data-doc-register-builder]');
  if(det&&state.builderOpen)det.open=true;
  const secBox=form.querySelector<HTMLElement>('[data-doc-sections-container]');
  if(secBox){
   while(secBox.querySelectorAll('[data-doc-section-row]').length<state.sectionCount){
    const idx=secBox.querySelectorAll('[data-doc-section-row]').length;
    secBox.insertAdjacentHTML('beforeend',renderSectionEditorRow(idx));
   }
   while(secBox.querySelectorAll('[data-doc-section-row]').length>state.sectionCount){
    const rows=secBox.querySelectorAll('[data-doc-section-row]');
    rows.item(rows.length-1)?.remove();
   }
  }
  for(const [name,val] of Object.entries(state.singles)){
   const el=form.elements.namedItem(name);
   if(el instanceof HTMLInputElement&&el.type==='checkbox'){el.checked=Boolean(val);restored++;}
   else if(el instanceof HTMLInputElement||el instanceof HTMLSelectElement||el instanceof HTMLTextAreaElement){el.value=String(val);restored++;}
  }
  for(const [name,vals] of Object.entries(state.arrays)){
   if(name==='manifestAudience'){
    const wanted=new Set(vals);
    form.querySelectorAll<HTMLInputElement>('input[name="manifestAudience"]').forEach(cb=>{cb.checked=wanted.has(cb.value);restored++;});
   }else{
    const els=[...form.querySelectorAll<HTMLInputElement|HTMLTextAreaElement>(`[name="${name}"]`)];
    vals.forEach((v,idx)=>{if(els[idx]){els[idx]!.value=v;restored++;}});
   }
  }
  syncDocFormatRequirements(form);
 }
 if(restored>0){
  const fb=container.querySelector<HTMLElement>('[data-norm-form-feedback]');
  if(fb){fb.textContent='Rascunho não salvo desta aba restaurado.';fb.className='geapa-board-notice';}
 }
}
function bindNormTabMount(el:HTMLElement,data:InstitutionalDirectory){
 if(section()!=='norms'||!data.normManagement)return;
 normManagementCleanup?.();
 normManagementCleanup=mountNormManagement(el,data.normManagement,async(nextInst)=>{if(typeof nextInst==='string'){instrument=nextInst;page=1;}await load();},()=>{for(const k of [...docDrafts.keys()])if(k.startsWith(docTab+'::'))docDrafts.delete(k);});
 restoreDocDrafts(el,docTab);
 const slot=el.querySelector<HTMLElement>('[data-doc-summary-slot]');
 const api=(window as Host).PortalGeapaApi;
 const reqEpoch=generation;
 if(slot&&api){
  const titles=Object.fromEntries((data.normManagement?.instruments||[]).map(inst=>[inst.id,inst.title||inst.shortName||inst.id]));
  void api.apiGet('/admin/gestao-institucional/manifestacoes/resumo',{}).then(r=>{
   if(reqEpoch!==generation||!el.contains(slot)||!r?.ok)return;
   slot.innerHTML=renderManifestationSummaryPanel(r.data as unknown as ManifestationSummaryView,titles);
  }).catch(()=>{});
 }
}
function registryFormKey(el:Element):string{const form=el.closest('form');if(!form)return '';return [...form.attributes].find(a=>a.name.startsWith('data-registry-')&&a.name.endsWith('-form'))?.name||'';}
function saveRegistryFieldDraft(target:Element){const form=target.closest('form');if(!form)return;const name=(target as HTMLInputElement).name;if(!name)return;const fKey=registryFormKey(target);if(!fKey)return;const bucket=registryDrafts.get(registryTab)||{};bucket[fKey+'::'+name]=target instanceof HTMLInputElement&&target.type==='checkbox'?target.checked:(target as HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement).value;registryDrafts.set(registryTab,bucket);}
function restoreRegistryDraft(container:Element,tab:RegistryTab){const bucket=registryDrafts.get(tab);if(!bucket)return;let restored=0;for(const [k,val] of Object.entries(bucket)){const sep=k.indexOf('::');if(sep<0)continue;const fKey=k.slice(0,sep),name=k.slice(sep+2);const form=container.querySelector<HTMLFormElement>(`form[${fKey}]`);const field=form?.elements.namedItem(name);if(field instanceof HTMLInputElement&&field.type==='checkbox'){field.checked=Boolean(val);restored++;}else if(field instanceof HTMLInputElement||field instanceof HTMLSelectElement||field instanceof HTMLTextAreaElement){field.value=String(val);restored++;}}if(restored>0){const box=container.querySelector<HTMLElement>('[data-registry-feedback]');if(box){box.textContent='Rascunho não salvo desta aba restaurado. Salve ou limpe o formulário quando concluir.';box.className='geapa-board-notice';}}}
let expiryTimer:ReturnType<typeof setTimeout>|undefined,renewing:Promise<void>|undefined;
const section=()=>{const id=(window as Host).PortalGeapaNavigation?.getRotaAtual();return institutionalSections.find(([s])=>id==='institutional-'+s)?.[0];};
let proofDownloads:(()=>void)[]=[];
 function close(){proofDownloads.forEach(f=>f());proofDownloads=[];const opened=dialog;if(opened){dialog=undefined;closeDetailDialog(opened,true);opened.remove();}}
function clear(){registryDrafts.clear();docDrafts.clear();accessNotice?.remove();accessNotice=undefined;loading=false;governanceCleanup?.();governanceCleanup=undefined;normManagementCleanup?.();normManagementCleanup=undefined;courseCatalogHandle?.destroy();courseCatalogHandle=undefined;generation++;current=undefined;editing=undefined;prepared=undefined;clearTimeout(timer);clearTimeout(expiryTimer);renewing=undefined;close();}
function mountRegistryCourses(el:HTMLElement){courseCatalogHandle?.destroy();courseCatalogHandle=undefined;if(section()!=='identity'||registryTab!=='courses'||!current?.registry)return;const host=el.querySelector<HTMLElement>('[data-registry-courses-mount]'),api=(window as Host).PortalGeapaApi;if(!host||!api)return;courseCatalogHandle=mountCourseCatalog(host,{apiGet:(route,params)=>api.apiGet(route,(params||{}) as Record<string,string|number>),apiPost:(route,params)=>api.apiPost(route,params),onMutated:()=>{void load();}});}
function expired(_el:HTMLElement,reason='PROOF_EXPIRED'){
 _el.hidden=true;
 if(section()==='governance'&&_el.after){
  accessNotice?.remove();accessNotice=document.createElement('div');accessNotice.setAttribute('role','status');
  accessNotice.textContent=reason==='READER_DENIED'?'Conteúdo não autorizado para esta sessão.':reason==='READER_UNAVAILABLE'?'Consulta indisponível no momento.':'Acesso em revalidação.';
  const retry=document.createElement('button');retry.type='button';retry.dataset.institutionalRefresh='';retry.textContent='Atualizar consulta';accessNotice.append(retry);_el.after(accessNotice);
 }
 suspendProtectedDialogs(true,reason==='READER_DENIED'?'A consulta não está autorizada neste momento. Seu texto permanece nesta aba; nenhum envio está liberado.':'Acesso em revalidação. Seu texto permanece nesta aba; aguarde antes de enviar.');
}
function readerParams():Record<string,string|number>{const s=section()||'governance';return ['norms','governance'].includes(s)?{section:s,view:'instruments',instrument,query,visibility,page,...(s==='governance'?{governanceQuery:JSON.stringify(governanceQuery())}:{})}:{section:s,query,kind,page};}
function renew(el:HTMLElement,epoch:number):Promise<void>{
 if(renewing)return renewing;if(document.hidden)return Promise.resolve();const s=section();let succeeded=false;
 const task=Promise.resolve().then(async()=>{try{
  const r=await (window as Host).PortalGeapaApi?.apiGet('/admin/gestao-institucional',readerParams());
  if(epoch!==generation||section()!==s)return;
  if(!r?.ok||r.data.validUntil<=Date.now()){expired(el,['AUTHORIZATION_DENIED','M13_AUTHZ_DENIED','ACCESS_REVOKED','PERMISSION_DENIED'].includes(r?.code||'')?'READER_DENIED':'READER_UNAVAILABLE');return;}
  // Listing and document revisions are not authorization revisions. The editor
  // retains its original CAS base; a concurrent edit is reported by the writer.
  const changed=JSON.stringify(r.data.governance)!==JSON.stringify(current?.governance);
  accessNotice?.remove();accessNotice=undefined;current=r.data;el.hidden=false;suspendProtectedDialogs(false);const detail=s==='governance'&&r.data.governance?{...r.data,governance:governanceView(r.data.governance)}:r.data;
  document.dispatchEvent(new CustomEvent('portal:institutional-view-renewed',{detail}));
  if(s==='governance'&&changed&&!document.querySelector('.modal-backdrop:not([hidden])')){
   const panel=el.querySelector<HTMLElement>('[data-governance-panel]');
   if(panel){governanceCleanup?.();governanceCleanup=undefined;paintGovernance(panel,r.data);}
  }
  if(changed)document.querySelectorAll('[data-minutes-dialog] form').forEach(f=>{if(!f.querySelector('[data-document-update]')){const p=document.createElement('p');p.dataset.documentUpdate='';p.setAttribute('role','status');p.textContent='O acervo foi atualizado. Seu texto está preservado; o salvamento conferirá a revisão do documento.';f.prepend(p);}});
  succeeded=true;scheduleExpiry(el,epoch);
 }catch{if(epoch===generation)expired(el,'READER_UNAVAILABLE');}finally{
  if(renewing===task)renewing=undefined;
  if(epoch===generation&&!succeeded){clearTimeout(timer);timer=setTimeout(()=>{void renew(el,epoch);},15000);}
 }});renewing=task;return task;
}
function scheduleExpiry(el:HTMLElement,epoch:number){
 const remaining=Math.max(0,(current?.validUntil||0)-Date.now());clearTimeout(timer);clearTimeout(expiryTimer);
 expiryTimer=setTimeout(()=>{if(epoch===generation)expired(el);},remaining);
 timer=setTimeout(()=>{if(epoch===generation)void renew(el,epoch);},Math.max(0,remaining-Math.min(30000,remaining/2)));
}
async function load(){const s=section(),el=document.getElementById('placeholder-content');if(!s||!el)return;if(document.querySelector('[data-geapa-protect-draft][data-geapa-dirty="true"]')){await renew(el,generation);return;}clear();loading=true;el.hidden=false;const epoch=generation;el.classList.add('geapa-admin');const panel=s==='governance'?governanceShell(el):el;panel.textContent='Consultando informações institucionais…';
 try{const r=await (window as Host).PortalGeapaApi?.apiGet('/admin/gestao-institucional',readerParams());if(epoch!==generation||section()!==s)return;if(!r?.ok){if(typeof isManifestationBlockedResult==='function'&&isManifestationBlockedResult(r))throw Object.assign(Error(r?.message||'Acesso restrito por manifestação institucional pendente.'),{code:(r as {errorCode?:string;code?:string})?.errorCode||r?.code||'DOCUMENT_MANIFESTATION_REQUIRED'});throw Error(['AUTHORIZATION_DENIED','ACCESS_REVOKED','M13_AUTHZ_DENIED','PERMISSION_DENIED'].includes(r?.code||'')?'Conteúdo não autorizado para esta sessão.':['FEATURE_DISABLED','PILOT_DISABLED','PROJECTION_NOT_READY'].includes(r?.code||'')?'A consulta aguarda a aprovação de sua base documental e do escopo de acesso.':r?.message||'Consulta institucional indisponível.');}if(!['institutional-consultation-v1','institutional-instruments-view-v1'].includes(r.data.schemaVersion)||r.data.validUntil<=Date.now())throw Error('A autorização da consulta expirou.');current=r.data;el.hidden=false;suspendProtectedDialogs(false);if(s==='governance')paintGovernance(panel,current);else{el.innerHTML=current.schemaVersion==='institutional-instruments-view-v1'?renderNormView(current as unknown as NormView,query,visibility,false,docTab):renderInstitutionalDirectory(current,query,kind);if(s==='identity'&&current.registry&&registryTab==='courses')mountRegistryCourses(el);bindNormTabMount(el,current);}scheduleExpiry(el,epoch);}
 catch(e){if(epoch===generation){el.hidden=false;panel.replaceChildren();if(typeof isManifestationBlockedResult==='function'&&isManifestationBlockedResult(e)){panel.innerHTML=renderManifestationRestrictionNotice();}else{const message=document.createElement('p');message.setAttribute('role','alert');message.textContent=e instanceof Error?e.message:'Consulta indisponível.';const button=document.createElement('button');button.type='button';button.dataset.institutionalRefresh='';button.textContent='Atualizar';panel.append(message,button);}}}finally{if(epoch===generation)loading=false;}
}
export function renderInstitutionalEdit(r:InstitutionalRecord,revision:number):string{
 return '<section class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="institutional-edit-title"><header class="modal-topbar"><h2 id="institutional-edit-title">Editar '+esc(r.title)+'</h2><button type="button" data-admin-modal-close aria-label="Fechar edição">×</button></header><p>Alteração interna, sem publicação pública. Revisão '+revision+'.</p><form data-institutional-edit-form data-source-revision="'+revision+'"><label>Novo valor<input name="value" maxlength="300" required value="'+esc(r.fields.find(f=>f.label==='Valor')?.value||'')+'"></label><label>Motivo administrativo<textarea name="reason" minlength="10" maxlength="1000" required></textarea></label><div data-institutional-edit-feedback role="status" aria-live="polite"></div><button type="submit">Revisar alteração</button></form></section>';
}
async function editCall(phase:string,payload:unknown){const api=(window as Host).PortalGeapaApi;if(!api)throw Error('Sessão indisponível.');const r=await api.apiPost((section()==='parameters'?'/admin/gestao-institucional/parametros/editar':['norms','governance'].includes(section()||'')?'/admin/gestao-institucional/visibilidade':'/admin/gestao-institucional/editar'),{payload:JSON.stringify({phase,payload})});if(!r.ok)throw Error(r.message||'A operação foi recusada. Consulte o último envio antes de tentar novamente.');return r.data;}
async function editAction(phase:'preview'|'execute'|'status',payload:unknown){
 if(busy)return;busy=true;const epoch=generation,feedback=dialog?.querySelector<HTMLElement>('[data-institutional-edit-feedback]');const opened=dialog;opened?.setAttribute('aria-busy','true');const buttons=[...(dialog?.querySelectorAll<HTMLButtonElement|HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement>('button,input,textarea,select')||[])];buttons.forEach(b=>b.disabled=true);
 try{const answer=await editCall(phase,payload);if(epoch!==generation)return;
  if(phase==='preview'){prepared=answer.request;if(feedback)feedback.innerHTML='<p>De: '+esc(answer.preview.beforeValue===false?'NAO':answer.preview.beforeValue===true?'SIM':typeof answer.preview.beforeValue==='number'?String(answer.preview.beforeValue):answer.preview.beforeValue??(answer.preview.beforeHidden?'Oculto':'Visível'))+'</p><p>Para: '+esc(answer.preview.value===false?'NAO':answer.preview.value===true?'SIM':typeof answer.preview.value==='number'?String(answer.preview.value):answer.preview.value??(answer.preview.hidden?'Oculto':'Visível'))+'</p><p>Motivo: '+esc(answer.preview.reason)+'</p><button type="button" data-institutional-confirm>Confirmar alteração interna</button>';}
  else if(answer.state==='COMPLETED'){prepared=undefined;close();await load();if(section()==='parameters'&&answer.activated!==false)document.dispatchEvent(new CustomEvent('portal:institutional-parameter-updated',{detail:{parameterId:answer.parameterId||'',value:answer.value,revision:answer.revision}}));const el=document.getElementById('placeholder-content');if(el&&section()){const p=document.createElement('p');p.setAttribute('role','status');p.textContent=answer.state==='COMPLETED'?(answer.proposalState?'Etapa registrada: '+answer.proposalState+'. Recibo '+answer.operationId+'.':'Alteração confirmada. Nenhum conteúdo público foi modificado.'):'Nenhuma alteração admitida para o último envio.';el.prepend(p);}}
  else if(feedback){feedback.textContent='Resultado ainda não confirmado ('+(answer.state||'desconhecido')+'). Seu texto está preservado.';feedback.insertAdjacentHTML('beforeend','<button type="button" data-institutional-recover>Consultar último envio</button>');}
 }catch(e){if(epoch!==generation)return;prepared=undefined;const message='Não foi possível confirmar a operação. Consulte o último envio antes de repetir. '+(e instanceof Error?e.message:'');if(feedback){feedback.textContent=message;feedback.insertAdjacentHTML('beforeend','<button type="button" data-institutional-recover>Consultar último envio</button>');}else{const p=document.createElement('p');p.setAttribute('role','alert');p.textContent=message;document.getElementById('placeholder-content')?.prepend(p);}}
 finally{busy=false;opened?.removeAttribute('aria-busy');buttons.forEach(b=>b.disabled=false);}
}
if(typeof document!=='undefined'){
 document.addEventListener('click',e=>{
  const tab=e.target instanceof Element?e.target.closest<HTMLElement>('[data-parameter-tab]')?.dataset.parameterTab:null;
  if(tab==='GEAPA'||tab==='PORTAL')navigateParameters(tab);
 });
 document.addEventListener('keydown',e=>{
  if(!(e.target instanceof HTMLElement)||!e.target.matches('[data-parameter-tab]'))return;
  if(['Home','End','ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();navigateParameters(e.key==='Home'?'GEAPA':e.key==='End'?'PORTAL':parameterTab==='GEAPA'?'PORTAL':'GEAPA');}
 });
 document.addEventListener('portal:institutional-dialog-opened',()=>{const el=document.getElementById('placeholder-content');if(el&&current&&['governance','norms'].includes(section()||'')){if(current.validUntil<=Date.now())expired(el);else scheduleExpiry(el,generation);}});
 document.addEventListener('click',e=>{if(!(e.target instanceof Element))return;const button=e.target.closest<HTMLElement>('[data-parameter-action]');if(!button||!editing?.parameter||!current||current.validUntil<=Date.now())return;prepared=undefined;close();dialog=document.createElement('div');dialog.className='modal-backdrop';dialog.dataset.institutionalDialog='';dialog.hidden=true;dialog.setAttribute('data-geapa-protect-draft','');dialog.innerHTML=parameterForm(editing.parameter,button.dataset.parameterAction||'',button.dataset.parameterProposal||'');document.body.append(dialog);const opened=dialog;openDetailDialog(opened,()=>{opened.remove();if(dialog===opened)dialog=undefined;});});
 document.addEventListener('submit',e=>{if(!(e.target instanceof HTMLFormElement)||!e.target.matches('[data-parameter-form]'))return;e.preventDefault();const p=editing?.parameter;if(!p||!current||current.validUntil<=Date.now())return;const rawVal=e.target.querySelector<HTMLSelectElement>('[name=value]')?.value;const val=p.type==='INTEGER'?Number(rawVal):rawVal==='true';void editAction('preview',{parameterId:p.id,action:e.target.dataset.action,proposalId:e.target.dataset.proposal||'',expectedRevision:p.revision,expectedProposalRevision:Number(e.target.dataset.proposalRevision),value:val,reason:String(new FormData(e.target).get('reason')||'').trim()});});

 document.addEventListener('change',e=>{if(e.target instanceof HTMLSelectElement&&e.target.name==='instrument'&&e.target.closest('[data-institutional-search]')){instrument=e.target.value;query='';page=1;void load();}});
 document.addEventListener('submit',e=>{if(!(e.target instanceof HTMLFormElement)||!e.target.matches('[data-institutional-visibility-form]'))return;e.preventDefault();const r=editing as NormRecord;if(!r?.canChangePresentation||!current||current.validUntil<=Date.now())return;void editAction('preview',{section:r.section,recordId:r.id,hidden:!r.presentation?.hidden,expectedRevision:r.presentationRevision,expectedSourceRevision:r.sourceRevision,reason:String(new FormData(e.target).get('reason')||'').trim()});});
 document.addEventListener('click',e=>{if(!(e.target instanceof Element)||!e.target.closest('[data-institutional-visibility]'))return;const r=editing as NormRecord;if(!r?.canChangePresentation||!current||current.validUntil<=Date.now())return;prepared=undefined;close();dialog=document.createElement('div');dialog.className='modal-backdrop';dialog.dataset.institutionalDialog='';dialog.hidden=true;dialog.setAttribute('data-geapa-protect-draft','');dialog.innerHTML=visibilityForm(r);document.body.append(dialog);const opened=dialog;openDetailDialog(opened,()=>{opened.remove();if(dialog===opened)dialog=undefined;});});

 document.addEventListener('submit',e=>{if(!(e.target instanceof HTMLFormElement)||!e.target.matches('[data-institutional-edit-form]'))return;e.preventDefault();if(!current||!editing||current.validUntil<=Date.now())return;const f=new FormData(e.target);void editAction('preview',{fieldId:editing.id,value:String(f.get('value')||'').trim(),reason:String(f.get('reason')||'').trim(),expectedRevision:Number(e.target.dataset.sourceRevision)});});
 document.addEventListener('input',e=>{if(e.target instanceof Element&&e.target.closest('[data-institutional-edit-form],[data-institutional-visibility-form],[data-parameter-form]')){prepared=undefined;dialog?.querySelector('[data-institutional-edit-feedback]')?.replaceChildren();}if(section()==='identity'&&e.target instanceof Element&&e.target.closest('[data-registry-workspace] form')){saveRegistryFieldDraft(e.target);}if(section()==='norms'&&e.target instanceof Element&&e.target.closest('[data-doc-workspace] form')){saveDocFormDraft(e.target);}});
 document.addEventListener('change',e=>{if(section()==='identity'&&e.target instanceof Element&&e.target.closest('[data-registry-workspace] form')){saveRegistryFieldDraft(e.target);}if(section()==='norms'&&e.target instanceof Element&&e.target.closest('[data-doc-workspace] form')){saveDocFormDraft(e.target);}});
 document.addEventListener('portal:doc-structure-changed',e=>{if(section()==='norms'&&e.target instanceof Element&&e.target.closest('[data-doc-workspace] form')){saveDocFormDraft(e.target);}});
 document.addEventListener('click',e=>{if(!(e.target instanceof Element)||!section())return;if(e.target.closest('[data-institutional-recover]')){void editAction('status',{});return;}if(e.target.closest('[data-institutional-confirm]')){if(prepared)void editAction('execute',prepared);return;}if(e.target.closest('[data-institutional-edit]')&&editing&&current&&current.validUntil>Date.now()&&current.editableFields?.includes(editing.id)&&dialog){prepared=undefined;const html=renderInstitutionalEdit(editing,current.revision);close();dialog=document.createElement('div');dialog.className='modal-backdrop';dialog.dataset.institutionalDialog='';dialog.hidden=true;dialog.setAttribute('data-geapa-protect-draft','');dialog.innerHTML=html;document.body.append(dialog);const opened=dialog;openDetailDialog(opened,()=>{opened.remove();if(dialog===opened)dialog=undefined;});dialog.querySelector<HTMLElement>('input')?.focus();}});
 document.addEventListener('click',event=>{
  if(!(event.target instanceof Element))return;
  const tab=event.target.closest<HTMLElement>('[data-governance-tab]')?.dataset.governanceTab;
  if(tab&&Object.hasOwn(governanceSections,tab))navigateGovernance(tab as GovernanceSection,archiveCollection);
 });
 document.addEventListener('keydown',event=>{
  if(!(event.target instanceof HTMLElement)||!event.target.matches('[data-governance-tab]'))return;
  const tabs=Object.keys(governanceSections) as GovernanceSection[],i=tabs.indexOf(governanceTab);
  const next:Record<string,number>={Home:0,End:tabs.length-1,ArrowRight:(i+1)%tabs.length,ArrowLeft:(i+tabs.length-1)%tabs.length};
  if(Object.hasOwn(next,event.key)){event.preventDefault();navigateGovernance(tabs[next[event.key]!]!,archiveCollection);}
 });
 document.addEventListener('change',event=>{
  if(event.target instanceof HTMLSelectElement&&event.target.matches('[data-governance-collection]')&&Object.hasOwn(archiveCollections,event.target.value))navigateGovernance('archive',event.target.value as ArchiveCollection);
 });
 window.addEventListener?.('popstate',()=>{
  if(section()!=='governance')return;
  const state=window.history.state?.governanceSession===governanceSession?window.history.state:null;
  navigateGovernance(state?.governanceTab&&Object.hasOwn(governanceSections,state.governanceTab)?state.governanceTab:'procedures',state?.archiveCollection&&Object.hasOwn(archiveCollections,state.archiveCollection)?state.archiveCollection:'completed',false);
 });
 document.addEventListener('portal:open-institutional-minute',event=>{
  const d=(event as CustomEvent<{minuteId?:string;number?:string;mode?:string}>).detail;
  if(d?.mode==='mine'){
   pendingOpenMinute=null;
   governanceFilters.set('minutes',{...emptyGovernanceQuery(),bucket:'mine',page:1});
   if(section()==='governance'){
    pendingOpenMinutesMine=false;
    if(governanceTab!=='minutes')navigateGovernance('minutes',archiveCollection);
    else void load();
   }else{
    pendingOpenMinutesMine=true;
    governanceTab='minutes';
   }
   return;
  }
  if(!d?.minuteId||!/^GOV_[a-f0-9]{32}$/.test(d.minuteId))return;
  pendingOpenMinutesMine=false;
  pendingOpenMinute={minuteId:d.minuteId,...(d.number?{number:d.number}:{})};
  if(section()==='governance'){
   if(governanceTab!=='minutes')navigateGovernance('minutes',archiveCollection);
   else void load();
  }else{
   governanceTab='minutes';
   governanceFilters.delete('minutes');
  }
 });
 document.addEventListener('portal:navigationchange',()=>{clear();if(section()==='governance')restoreGovernanceNavigation();query='';kind='';instrument='';visibility='VISIBLE';page=1;if(section())void load();else{const el=document.getElementById('placeholder-content');if(el)el.hidden=false;}});
 if(typeof watchManifestationRestoration==='function')watchManifestationRestoration({container:()=>document.getElementById('placeholder-content'),isCurrent:()=>Boolean(section()),onRestore:()=>{if(section())void load();}});
 document.addEventListener('visibilitychange',()=>{const el=section()?document.getElementById('placeholder-content'):null;if(!document.hidden&&el&&current)void renew(el,generation);});
 document.addEventListener('portal:act-context-ready',()=>{const el=section()?document.getElementById('placeholder-content'):null;if(el){if(current)void renew(el,generation);else if(!loading)void load();}});
 document.addEventListener('portal:act-session-suspended',()=>{const el=section()?document.getElementById('placeholder-content'):null;if(el)expired(el);});
 document.addEventListener('portal:act-session-cleared',()=>{governanceSession++;resetGovernance();docTab='NORMATIVE';parameterTab='PORTAL';parameterFilters={type:'',status:'',competence:''};const el=section()?document.getElementById('placeholder-content'):null;clear();query='';kind='';instrument='';visibility='VISIBLE';page=1;if(el)el.replaceChildren();});
 document.addEventListener('submit',e=>{if(!(e.target instanceof HTMLFormElement)||!e.target.matches('[data-institutional-search]'))return;e.preventDefault();const data=new FormData(e.target);query=String(data.get('query')||'');kind=String(data.get('kind')||'');parameterFilters={type:String(data.get('parameterType')||''),status:String(data.get('parameterStatus')||''),competence:String(data.get('parameterCompetence')||'')};instrument=String(data.get('instrument')||'');visibility=String(data.get('visibility')||'VISIBLE');page=1;void load();});
 document.addEventListener('click',e=>{if(!section()||!(e.target instanceof Element)||e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey)return;if(e.target.closest('[data-institutional-refresh]')){void load();return;}const pg=e.target.closest<HTMLElement>('[data-institutional-page]');if(pg){page=pg.dataset.institutionalPage==='prev'?Math.max(1,page-1):pg.dataset.institutionalPage==='next'?page+1:Number(pg.dataset.institutionalPage);void load();return;}const button=e.target.closest<HTMLElement>('[data-institutional-detail]'),card=e.target.closest<HTMLElement>('[data-institutional-card]');if(!card||(!button&&(e.target.closest('button,a,input,select')||window.getSelection()?.toString())))return;
  if(!current||current.validUntil<=Date.now()){void load();return;}const r=current.items[Number(button?.dataset.institutionalDetail??card.dataset.institutionalCard)];if(!r)return;close();if(!button)card.querySelector<HTMLElement>('button')?.focus();dialog=document.createElement('div');dialog.className='modal-backdrop';dialog.dataset.institutionalDialog='';dialog.hidden=true;editing=r;dialog.innerHTML=renderInstitutionalDetail(r,current.editingEnabled===true&&current.editableFields?.includes(r.id)===true);if(current.schemaVersion==='institutional-instruments-view-v1')dialog.querySelector('.modal-panel')?.insertAdjacentHTML('beforeend',normDetail(r as NormRecord));document.body.append(dialog);proofDownloads.push(mountDocumentManagement(dialog,r as NormRecord,load));for(const proof of (r as NormRecord).documentaryProofs||[]){const root=dialog.querySelector<HTMLElement>('[data-norm-proof="'+proof.id+'"]');if(root)proofDownloads.push(mountFileDownloads(root,proof,async(phase,payload)=>{const answer=await (window as Host).PortalGeapaApi?.apiPost('/admin/gestao-institucional/governanca/editar',{payload:JSON.stringify({phase,payload})});if(!answer?.ok)throw Error(answer?.message||'Arquivo indisponível.');return answer.data;}));}const opened=dialog;openDetailDialog(opened,()=>{proofDownloads.forEach(f=>f());proofDownloads=[];opened.remove();if(dialog===opened)dialog=undefined;});document.dispatchEvent(new CustomEvent('portal:institutional-dialog-opened'));
 });

 function registryFeedback(message:string,isError=false){
  const box=document.querySelector<HTMLElement>('[data-registry-feedback]');
  if(!box)return;
  box.textContent=message;
  box.className='geapa-board-notice'+(isError?' is-error':'');
 }
 async function runRegistryCommand(input:Record<string,unknown>,confirmReview=false){
  const api=(window as Host).PortalGeapaApi;
  if(!api||busy)return;
  busy=true;
  try{
   registryFeedback('Preparando operação no Core…');
   const prev=await api.apiPost('/admin/gestao-institucional/registro',{payload:JSON.stringify({phase:'preview',payload:input})});
   if(!prev.ok)throw Error(prev.message||'A preparação da alteração foi recusada.');
   const warnings:Array<{message:string}>=prev.data?.preview?.warnings||[];
   if(confirmReview&&typeof window!=='undefined'&&warnings.length){
    registryFeedback('Avisos do catálogo: '+warnings.map(w=>w.message).join(' ')+' Salvando…');
   }
   const exec=await api.apiPost('/admin/gestao-institucional/registro',{payload:JSON.stringify({phase:'execute',payload:prev.data.request})});
   if(!exec.ok||exec.data?.state!=='COMPLETED')throw Error(exec.message||'Não foi possível confirmar a gravação.');
   await load();
   registryFeedback(exec.data.publicUpdate?'Registro atualizado e projeção pública sincronizada (revisão '+exec.data.revision+').':'Registro atualizado com sucesso (revisão '+exec.data.revision+').');
  }catch(err){
   registryFeedback(err instanceof Error?err.message:'Erro ao gravar no Core. Consulte o último envio antes de repetir.',true);
  }finally{busy=false;}
 }

 document.addEventListener('click',e=>{
  if(section()==='norms'&&e.target instanceof Element&&current?.schemaVersion==='institutional-instruments-view-v1'){
   const docBtn=e.target.closest<HTMLElement>('[data-doc-tab]');
   if(docBtn){
    const next=docBtn.dataset.docTab as DocTab;
    if(DOC_TABS_IDS.includes(next)&&next!==docTab){
     docTab=next;
     instrument='';
     const el=document.getElementById('placeholder-content');
     if(el){
      el.innerHTML=renderNormView(current as unknown as NormView,query,visibility,false,docTab);
      bindNormTabMount(el,current);
      el.querySelector<HTMLElement>(`[data-doc-tab="${docTab}"]`)?.focus();
     }
    }
    return;
   }
  }
  if(section()!=='identity'||!(e.target instanceof Element)||!current?.registry)return;
  const reg=current.registry;
  const tabBtn=e.target.closest<HTMLElement>('[data-registry-tab]');
  if(tabBtn){
   const next=tabBtn.dataset.registryTab as RegistryTab;
   if(['identity','channels','affiliation','courses'].includes(next)){
    if(next===registryTab)return;
    registryTab=next;
    courseCatalogHandle?.destroy();courseCatalogHandle=undefined;
    const el=document.getElementById('placeholder-content');
    if(el){
     el.innerHTML=renderRegistryWorkspace(reg,registryTab,current.items?.length||0);
     if(registryTab==='courses')mountRegistryCourses(el);
     else restoreRegistryDraft(el,registryTab);
     el.querySelector<HTMLElement>(`[data-registry-tab="${registryTab}"]`)?.focus();
    }
   }
   return;
  }
  if(e.target.closest('[data-registry-recover]')){
   const api=(window as Host).PortalGeapaApi;
   if(api)void api.apiPost('/admin/gestao-institucional/registro',{payload:JSON.stringify({phase:'status',payload:{}})}).then(r=>{registryFeedback(r.ok?('Último envio: '+JSON.stringify(r.data)):(r.message||'Sem envio pendente.'),!r.ok);});
   return;
  }
  const cfEdit=e.target.closest<HTMLElement>('[data-registry-cf-edit]');
  if(cfEdit){
   const f=reg.customFields.find(x=>x.id===cfEdit.dataset.registryCfEdit);if(!f)return;
   const b=document.querySelector<HTMLDetailsElement>(`[data-cf-builder="${f.scope}"]`);if(b)b.open=true;
   const form=b?.querySelector<HTMLFormElement>('[data-registry-cf-form]');if(!form)return;
   (['id','key','label','type','visibility','value','description'] as const).forEach(k=>{const el=form.elements.namedItem(k) as HTMLInputElement|HTMLSelectElement|null;if(el)el.value=String(f[k]??'');});
   const act=form.elements.namedItem('active') as HTMLInputElement|null;if(act)act.checked=f.active;
   form.querySelector<HTMLElement>('input[name="label"]')?.focus();
   return;
  }
  if(e.target.closest('[data-registry-cf-reset]')){registryDrafts.delete(registryTab);e.target.closest('form')?.reset();const hid=e.target.closest('form')?.querySelector<HTMLInputElement>('[name="id"]');if(hid)hid.value='';return;}
  const renderedRevision = (el?:Element|null)=>Number(el?.closest('[data-registry-workspace]')?.getAttribute('data-registry-revision')??reg.revision);
  const cfRemove=e.target.closest<HTMLElement>('[data-registry-cf-remove]');
  if(cfRemove){void runRegistryCommand({action:'CUSTOM_FIELD_REMOVE',expectedRevision:renderedRevision(cfRemove),fieldId:cfRemove.dataset.registryCfRemove});return;}
  const cfMove=e.target.closest<HTMLElement>('[data-registry-cf-move]');
  if(cfMove){
   const id=cfMove.dataset.registryCfMove||'',dir=Number(cfMove.dataset.dir||'0'),target=reg.customFields.find(x=>x.id===id);if(!target)return;
   const scoped=reg.customFields.filter(x=>x.scope===target.scope).sort((a,b)=>a.order-b.order).map(x=>x.id);
   const idx=scoped.indexOf(id),swap=idx+dir;if(idx<0||swap<0||swap>=scoped.length)return;
   [scoped[idx],scoped[swap]]=[scoped[swap]!,scoped[idx]!];
   void runRegistryCommand({action:'CUSTOM_FIELD_REORDER',expectedRevision:renderedRevision(cfMove),scope:target.scope,orderedIds:scoped});return;
  }
  const chEdit=e.target.closest<HTMLElement>('[data-registry-ch-edit]');
  if(chEdit){
   const ch=reg.channels.find(x=>x.id===chEdit.dataset.registryChEdit);if(!ch)return;
   const form=document.querySelector<HTMLFormElement>('[data-registry-channel-form]');if(!form)return;
   (['id','purpose','type','visibility','label','value','description'] as const).forEach(k=>{const el=form.elements.namedItem(k) as HTMLInputElement|HTMLSelectElement|null;if(el)el.value=String(ch[k]??'');});
   (['active','showInPublic','showInMemberArea','showInCommunications'] as const).forEach(k=>{const el=form.elements.namedItem(k) as HTMLInputElement|null;if(el)el.checked=ch[k]===true;});
   const ing=form.elements.namedItem('audienceIngressante') as HTMLInputElement|null;if(ing)ing.checked=ch.audienceTypes.includes('MEMBRO_INGRESSANTE');
   const efe=form.elements.namedItem('audienceEfetivo') as HTMLInputElement|null;if(efe)efe.checked=ch.audienceTypes.includes('MEMBRO_EFETIVO');
   form.querySelector<HTMLElement>('[name="label"]')?.focus();
   return;
  }
  if(e.target.closest('[data-registry-ch-reset]')){registryDrafts.delete(registryTab);const form=document.querySelector<HTMLFormElement>('[data-registry-channel-form]');form?.reset();const hid=form?.querySelector<HTMLInputElement>('[name="id"]');if(hid)hid.value='';return;}
  const chToggle=e.target.closest<HTMLElement>('[data-registry-ch-toggle]');
  if(chToggle){void runRegistryCommand({action:'CHANNEL_SET_ACTIVE',expectedRevision:renderedRevision(chToggle),channelId:chToggle.dataset.registryChToggle,active:chToggle.dataset.nextActive==='true'});return;}
  const chRemove=e.target.closest<HTMLElement>('[data-registry-ch-remove]');
  if(chRemove){void runRegistryCommand({action:'CHANNEL_REMOVE',expectedRevision:renderedRevision(chRemove),channelId:chRemove.dataset.registryChRemove});return;}
  const chMove=e.target.closest<HTMLElement>('[data-registry-ch-move]');
  if(chMove){
   const id=chMove.dataset.registryChMove||'',dir=Number(chMove.dataset.dir||'0');
   const ordered=[...reg.channels].sort((a,b)=>a.order-b.order).map(c=>c.id);
   const idx=ordered.indexOf(id),swap=idx+dir;if(idx<0||swap<0||swap>=ordered.length)return;
   [ordered[idx],ordered[swap]]=[ordered[swap]!,ordered[idx]!];
   void runRegistryCommand({action:'CHANNEL_REORDER',expectedRevision:renderedRevision(chMove),orderedIds:ordered});return;
  }
 });

 document.addEventListener('keydown',e=>{
  if(section()==='norms'&&e.target instanceof HTMLElement&&e.target.matches('[data-doc-tab]')){
   const i=DOC_TABS_IDS.indexOf(docTab);
   const next:Record<string,number>={Home:0,End:DOC_TABS_IDS.length-1,ArrowRight:(i+1)%DOC_TABS_IDS.length,ArrowLeft:(i+DOC_TABS_IDS.length-1)%DOC_TABS_IDS.length};
   if(Object.hasOwn(next,e.key)){e.preventDefault();document.querySelector<HTMLElement>(`[data-doc-tab="${DOC_TABS_IDS[next[e.key]!]!}"]`)?.click();}
   return;
  }
  if(section()!=='identity'||!(e.target instanceof HTMLElement)||!e.target.matches('[data-registry-tab]'))return;
  const ids=REGISTRY_TABS.map(([id])=>id),i=ids.indexOf(registryTab);
  const next:Record<string,number>={Home:0,End:ids.length-1,ArrowRight:(i+1)%ids.length,ArrowLeft:(i+tabsLengthFallback(ids.length)-1)%ids.length};
  function tabsLengthFallback(n:number){return n;}
  if(Object.hasOwn(next,e.key)){e.preventDefault();document.querySelector<HTMLElement>(`[data-registry-tab="${ids[next[e.key]!]!}"]`)?.click();}
 });

 document.addEventListener('submit',e=>{
  if(section()!=='identity'||!(e.target instanceof HTMLFormElement)||!current?.registry)return;
  const reg=current.registry,form=e.target;
  const expectedRevision=Number(form.closest('[data-registry-workspace]')?.getAttribute('data-registry-revision')??reg.revision);
  if(form.matches('[data-registry-editorial-form]')){
   e.preventDefault();const f=new FormData(form),s=(k:string)=>String(f.get(k)||'').trim();
   void runRegistryCommand({action:'IDENTITY_EDITORIAL_UPDATE',expectedRevision,patch:{mission:s('mission'),vision:s('vision'),values:s('values'),slogan:s('slogan'),shortDescription:s('shortDescription'),institutionalDescription:s('institutionalDescription'),logoUrl:s('logoUrl'),logoAlt:s('logoAlt'),brandIdentity:{primaryColor:s('primaryColor'),secondaryColor:s('secondaryColor'),accentColor:s('accentColor'),darkColor:s('darkColor'),signatureText:s('signatureText')}}});
  }else if(form.matches('[data-registry-constitutive-form]')){
   e.preventDefault();const f=new FormData(form),s=(k:string)=>String(f.get(k)||'').trim();
   void runRegistryCommand({action:'IDENTITY_CONSTITUTIVE_UPDATE',expectedRevision,basis:s('basis'),confirmBasis:f.get('confirmBasis')==='on',patch:{officialName:s('officialName'),officialAcronym:s('officialAcronym'),foundedAt:s('foundedAt'),institutionalNature:s('institutionalNature'),purposes:s('purposes')}},true);
  }else if(form.matches('[data-registry-cf-form]')){
   e.preventDefault();const f=new FormData(form),s=(k:string)=>String(f.get(k)||'').trim(),id=s('id');
   void runRegistryCommand({action:'CUSTOM_FIELD_UPSERT',expectedRevision,customField:{...(id?{id}:{}),key:s('key'),label:s('label'),type:s('type'),visibility:s('visibility'),value:s('value'),description:s('description'),scope:s('scope'),active:f.get('active')==='on'}});
  }else if(form.matches('[data-registry-channel-form]')){
   e.preventDefault();const f=new FormData(form),s=(k:string)=>String(f.get(k)||'').trim(),id=s('id');
   const audienceTypes=[...(f.get('audienceIngressante')==='on'?['MEMBRO_INGRESSANTE']:[]),...(f.get('audienceEfetivo')==='on'?['MEMBRO_EFETIVO']:[])];
   void runRegistryCommand({action:'CHANNEL_UPSERT',expectedRevision,channel:{...(id?{id}:{}),purpose:s('purpose'),type:s('type'),visibility:s('visibility'),label:s('label'),value:s('value'),description:s('description'),active:f.get('active')==='on',showInPublic:f.get('showInPublic')==='on',showInMemberArea:f.get('showInMemberArea')==='on',showInCommunications:f.get('showInCommunications')==='on',audienceTypes}});
  }else if(form.matches('[data-registry-affiliation-form]')){
   e.preventDefault();const f=new FormData(form),s=(k:string)=>String(f.get(k)||'').trim();
   const links=s('institutionalLinksRaw').split(/\r?\n/).map(l=>l.trim()).filter(Boolean).map(l=>{const [label='',url='',unit='']=l.split('|').map(x=>x.trim());return {label,url,unit};});
   const others=s('otherAffiliationsRaw').split(/\r?\n/).map(l=>l.trim()).filter(Boolean).map(l=>{const [label='',acronym='',unitType='',url='']=l.split('|').map(x=>x.trim());return {label,acronym,unitType,url};});
   const basis=s('basis');
   void runRegistryCommand({action:'AFFILIATION_UPDATE',expectedRevision,...(basis?{basis}:{}),affiliation:{university:s('university'),universityAcronym:s('universityAcronym'),campus:s('campus'),institute:s('institute'),instituteAcronym:s('instituteAcronym'),primaryCourseId:s('primaryCourseId')||null,otherAffiliations:others,municipality:s('municipality'),stateCode:s('stateCode'),address:s('address'),meetingPlace:s('meetingPlace'),institutionalLinks:links,publicVisibility:{showAddress:f.get('showAddress')==='on',showUniversity:f.get('showUniversity')==='on',showInstitute:f.get('showInstitute')==='on',showPrimaryCourse:f.get('showPrimaryCourse')==='on'}}},!!basis);
  }
 });
}
