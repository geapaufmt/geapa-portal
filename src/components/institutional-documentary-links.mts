import {esc,icon,statusBadge,formatDatePtBr,techDetails,detailFacts,detailSection} from './design-system.mjs';
import {computeFileSha256} from './institutional-document-files.mjs';
export type NormVersionOption={id:string;label:string;revision:number;hash:string};
export type DocumentaryRelation={normVersionId:string;expectedNormRevision:number;expectedNormHash:string;relation:string;evidence:string;verification?:string};
export type DocumentaryEvidence={modality:string;documentDate:string|null;documentDatePrecision:string;documentAuthors:string[];sourceDescription:string;sourceSha256:string;relations:DocumentaryRelation[]};
export type AttachedFileRef={name:string;sha256:string};
export type DocumentaryHashOrigin='NONE'|'ATTACHED_FILE'|'LOCAL_COPY'|'MANUAL'|'HISTORICAL';
export type DocumentaryDraftSnapshot={
 enabled:boolean;
 modality:string;
 documentDate:string|null;
 documentDatePrecision:string;
 documentAuthors:string;
 sourceDescription:string;
 sourceSha256:string;
 sourceOrigin?:DocumentaryHashOrigin;
 relations:DocumentaryRelation[];
 dirty:boolean;
};
const modalities:Record<string,string>={MEETING_MINUTES:'Ata de reunião',ELECTRONIC_DELIBERATION_TERM:'Termo de deliberação eletrônica'};
const purposes:Record<string,string>={APPROVAL:'Aprovação',AMENDMENT:'Alteração',REVOCATION:'Revogação'};
const precisionLabels:Record<string,string>={DAY:'Data completa (dia, mês e ano)',MONTH:'Mês e ano (AAAA-MM)',YEAR:'Apenas ano (AAAA)',UNKNOWN:'Data desconhecida'};
function formatDocDate(date:string|null,precision:string):string{
 if(!date||precision==='UNKNOWN')return 'Data desconhecida';
 if(precision==='DAY'&&/^\d{4}-\d{2}-\d{2}$/.test(date))return formatDatePtBr(date,'Data desconhecida');
 if(precision==='MONTH'&&/^\d{4}-\d{2}$/.test(date)){const [y,m]=date.split('-');return `${m}/${y}`;}
 return date;
}
function canonicalEvidenceJson(d?:DocumentaryEvidence|null):string{
 if(!d)return '';
 return JSON.stringify({
  modality:d.modality,
  documentDate:d.documentDate||null,
  documentDatePrecision:d.documentDatePrecision,
  documentAuthors:[...d.documentAuthors].map(x=>x.trim()).filter(Boolean),
  sourceDescription:d.sourceDescription.trim(),
  sourceSha256:d.sourceSha256.trim(),
  relations:d.relations.map(r=>({
   normVersionId:r.normVersionId,
   expectedNormRevision:r.expectedNormRevision,
   expectedNormHash:r.expectedNormHash,
   relation:r.relation,
   evidence:r.evidence.trim()
  }))
 });
}
function renderRelationCard(r:DocumentaryRelation,idx:number,options:NormVersionOption[],readOnlyUnavailable:boolean):string{
 const opt=options.find(x=>x.id===r.normVersionId);
 const normLabel=opt?opt.label:r.normVersionId;
 const purposeLabel=purposes[r.relation]||r.relation;
 const statusHtml=readOnlyUnavailable
  ?statusBadge('Versão temporariamente indisponível — vínculo preservado','pending')
  :statusBadge(purposeLabel,'info');
 return `<article class="minute-norm-card" data-norm-relation-item="${idx}">
  <div class="minute-attach-card-head">
   <span class="minute-attach-icon">${icon('scale',16)}</span>
   <div class="minute-attach-info">
    <strong class="minute-attach-name">${esc(normLabel)}</strong>
    <div class="minute-attach-meta">${statusHtml}${readOnlyUnavailable?statusBadge(purposeLabel,'neutral'):''}</div>
   </div>
  </div>
  <input type="hidden" data-norm-rel-id value="${esc(r.normVersionId)}">
  <input type="hidden" data-norm-rel-rev value="${esc(String(r.expectedNormRevision))}">
  <input type="hidden" data-norm-rel-hash value="${esc(r.expectedNormHash)}">
  <input type="hidden" data-norm-rel-purpose value="${esc(r.relation)}">
  <label>Trecho ou evidência da ${esc(purposeLabel.toLowerCase())}<textarea data-norm-rel-evidence maxlength="1500" minlength="10" required ${readOnlyUnavailable?'readonly':''}>${esc(r.evidence)}</textarea></label>
  ${readOnlyUnavailable?'':`<div class="minute-attach-actions"><button type="button" class="secondary-button compact-button" data-norm-rel-remove="${idx}">Remover vínculo</button></div>`}
 </article>`;
}
export function documentaryFields(options:NormVersionOption[],d?:DocumentaryEvidence,minute=false):string{
 const hasExisting=Boolean(d);
 const hasOptions=options.length>0;
 const modalityVal=minute?'MEETING_MINUTES':(d?.modality||'MEETING_MINUTES');
 const precisionVal=d?.documentDatePrecision||'DAY';
 const dateVal=d?.documentDate||'';
 const modalityHtml=minute
  ?`<input type="hidden" name="documentaryModality" value="MEETING_MINUTES">`
  :`<label>Modalidade do documento<select name="documentaryModality">${Object.entries(modalities).map(([id,label])=>`<option value="${id}" ${modalityVal===id?'selected':''}>${label}</option>`).join('')}</select></label>`;
 const partialOpen=precisionVal!=='DAY';
 const emptyNoOptions=!hasOptions&&!hasExisting;
 const collapsedState=!emptyNoOptions&&!hasExisting;
 const initialRelations=(d?.relations||[]).map((r,i)=>renderRelationCard(r,i,options,!options.some(o=>o.id===r.normVersionId))).join('');
 return `<section class="minute-section-card minute-norms-section" data-norm-section data-norm-minute="${minute?'true':'false'}" data-norm-has-old="${hasExisting?'true':'false'}" data-norm-dirty="false">
  <div class="geapa-section-head">
   <h3>Vinculação de normas (opcional)</h3>
   ${hasExisting?statusBadge((d?.relations.length||0)+' vínculo(s) registrado(s)','info'):''}
  </div>
  <p class="minute-inline-hint">Registra apenas a evidência documental. Não substitui votação nem altera a vigência da norma.</p>
  <input type="checkbox" name="documentaryEnabled" hidden ${hasExisting?'checked':''}>
  ${emptyNoOptions?'<p class="minute-inline-hint" data-norm-empty-options>Nenhuma versão normativa disponível para vinculação no momento.</p>':`
  <div data-norm-collapsed ${collapsedState?'':'hidden'}>
   <p class="minute-inline-hint">Nenhuma norma vinculada a este registro.</p>
   <button type="button" class="secondary-button" data-norm-link-open>${icon('scale',16)}<span>Vincular norma</span></button>
  </div>
  <div data-norm-active ${hasExisting?'':'hidden'}>
   <div class="minute-norm-builder" data-norm-builder ${hasOptions?'':'hidden'}>
    <h4>Adicionar relação normativa</h4>
    <div class="minute-grid">
     <label>Norma e versão<select data-norm-pick-version><option value="">Selecione a versão normativa</option>${options.map(n=>`<option value="${esc(n.id)}" data-revision="${n.revision}" data-hash="${esc(n.hash)}">${esc(n.label)}</option>`).join('')}</select></label>
     <label>Natureza da deliberação<select data-norm-pick-purpose>${Object.entries(purposes).map(([id,label])=>`<option value="${id}">${label}</option>`).join('')}</select></label>
    </div>
    <label>Trecho ou evidência da deliberação<textarea data-norm-pick-evidence maxlength="1500" placeholder="Ex.: Aprovada por unanimidade conforme deliberação registrada no item 3 da pauta."></textarea></label>
    <p class="minute-inline-feedback" data-norm-builder-feedback role="status" aria-live="polite"></p>
    <div class="minute-actions-row">
     <button type="button" class="secondary-button compact-button" data-norm-rel-add>${icon('plus',16)}<span>Adicionar vínculo</span></button>
    </div>
   </div>
   ${!hasOptions&&hasExisting?'<p class="minute-inline-hint">Nenhuma versão normativa está disponível nesta consulta. Os vínculos já registrados permanecem preservados.</p>':''}
   <div class="minute-attach-list" data-norm-relations-list>${initialRelations}</div>
   <div class="minute-subpanel minute-norm-metadata">
    <h4>Dados do documento comprobatório</h4>
    ${modalityHtml}
    <div data-norm-date-area>
     <label data-norm-date-day-wrap ${precisionVal==='DAY'?'':'hidden'}>Data do documento comprobatório<input type="date" data-norm-date-day value="${precisionVal==='DAY'?esc(dateVal):''}"></label>
     <p class="minute-inline-hint">Pode ser diferente da data da reunião. Se a deliberação ocorreu em data posterior, registre essa data na evidência do vínculo.</p>
     <details class="minute-subpanel" data-norm-date-precision-box ${partialOpen?'open':''}>
      <summary>Informar data parcial ou desconhecida</summary>
      <div class="minute-subpanel-body">
       <label>Precisão da data<select name="documentaryPrecision">${Object.entries(precisionLabels).map(([id,label])=>`<option value="${id}" ${precisionVal===id?'selected':''}>${label}</option>`).join('')}</select></label>
       <label data-norm-date-partial-wrap ${precisionVal==='MONTH'||precisionVal==='YEAR'?'':'hidden'}>${precisionVal==='MONTH'?'Mês e ano (AAAA-MM)':'Ano (AAAA)'}<input type="text" data-norm-date-partial maxlength="7" placeholder="${precisionVal==='MONTH'?'2026-11':'2026'}" value="${precisionVal==='MONTH'||precisionVal==='YEAR'?esc(dateVal):''}"></label>
      </div>
     </details>
     <input type="hidden" name="documentaryDate" value="${esc(dateVal)}">
    </div>
    <label>Autoria declarada no documento (um nome por linha)<textarea name="documentaryAuthors" maxlength="3220" placeholder="Um nome por linha">${esc(d?.documentAuthors.join('\n')||'')}</textarea></label>
    <p class="minute-inline-hint">Informe somente quem consta expressamente como autor(a) ou signatário(a) no documento comprobatório. Presença na reunião, redação da ata, assinatura e voto são registros distintos.</p>
    <label>Fonte e contexto da comprovação<textarea name="documentarySource" maxlength="1500" placeholder="Descreva onde o documento foi produzido ou obtido.">${esc(d?.sourceDescription||'')}</textarea></label>
    <div class="minute-norm-source-check">
     <label>Arquivo comprobatório anexado<select data-norm-source-file><option value="">Selecionar entre os anexos enviados…</option></select></label>
     <div class="minute-actions-row">
      <label class="secondary-button compact-button minute-upload-trigger">${icon('fileCheck',16)}<span>Calcular código de integridade de cópia local</span><input type="file" class="minute-upload-input" data-norm-compute-hash accept="application/pdf,image/png,image/jpeg,image/webp"></label>
     </div>
     <p class="minute-inline-hint" data-norm-hash-status role="status" aria-live="polite"></p>
     <details class="minute-subpanel">
      <summary>Detalhes técnicos (SHA-256)</summary>
      <div class="minute-subpanel-body">
       <label>Código SHA-256 da cópia conferida<input name="documentaryHash" maxlength="64" pattern="[a-f0-9]{64}" placeholder="64 caracteres hexadecimais" value="${esc(d?.sourceSha256||'')}"></label>
      </div>
     </details>
    </div>
   </div>
   ${hasExisting?'':`<div class="minute-actions-row"><button type="button" class="secondary-button compact-button" data-norm-link-cancel>Cancelar vinculação de normas</button></div>`}
  </div>`}
 </section>`;
}
function readRelationsFromDom(root:ParentNode):DocumentaryRelation[]{
 return [...root.querySelectorAll<HTMLElement>('[data-norm-relation-item]')].map(el=>({
  normVersionId:el.querySelector<HTMLInputElement>('[data-norm-rel-id]')?.value||'',
  expectedNormRevision:Number(el.querySelector<HTMLInputElement>('[data-norm-rel-rev]')?.value||0),
  expectedNormHash:el.querySelector<HTMLInputElement>('[data-norm-rel-hash]')?.value||'',
  relation:el.querySelector<HTMLInputElement>('[data-norm-rel-purpose]')?.value||'',
  evidence:(el.querySelector<HTMLTextAreaElement>('[data-norm-rel-evidence]')?.value||'').trim()
 })).filter(r=>Boolean(r.normVersionId));
}
export function shouldOmitDocumentaryEvidence(form:HTMLFormElement,old?:DocumentaryEvidence):boolean{
 if(!old)return false;
 const section=form.querySelector<HTMLElement>('[data-norm-section]');
 if(!section)return true;
 if(section.dataset.normHashing==='true')return false;
 return section.dataset.normDirty!=='true';
}
export function mountDocumentaryFields(
 host:HTMLElement,
 options:NormVersionOption[],
 old?:DocumentaryEvidence,
 minute=false,
 helpers?:{onChange?:()=>void}
){
 const section=host.querySelector<HTMLElement>('[data-norm-section]');
 if(!section){
  return {
   syncAttachedFiles:(_files:AttachedFileRef[])=>{},
   snapshot:():DocumentaryDraftSnapshot|null=>null,
   restore:(_saved:DocumentaryDraftSnapshot|null)=>{},
   dispose:()=>{}
  };
 }
 let alive=true;
 let docHashToken=0;
 let docHashing=false;
 let pendingReplaceHistorical=false;
 let preserveHashFeedback=false;
 const historicalHash=old?.sourceSha256?.trim()||'';
 let hashOrigin:DocumentaryHashOrigin=historicalHash?'HISTORICAL':'NONE';
 const setHashing=(active:boolean)=>{
  docHashing=active;
  section.dataset.normHashing=active?'true':'false';
 };
 let relations:DocumentaryRelation[]=old?structuredClone(old.relations):[];
 let attachedFiles:AttachedFileRef[]=[];
 const baseJson=canonicalEvidenceJson(old);
 const enabledInput=()=>section.querySelector<HTMLInputElement>('[name=documentaryEnabled]');
 const collapsedEl=()=>section.querySelector<HTMLElement>('[data-norm-collapsed]');
 const activeEl=()=>section.querySelector<HTMLElement>('[data-norm-active]');
 const builderFb=()=>section.querySelector<HTMLElement>('[data-norm-builder-feedback]');
 const hashStatus=()=>section.querySelector<HTMLElement>('[data-norm-hash-status]');
 const hashInput=()=>section.querySelector<HTMLInputElement>('[name=documentaryHash]');
 const hiddenDate=()=>section.querySelector<HTMLInputElement>('[name=documentaryDate]');
 const precisionSelect=()=>section.querySelector<HTMLSelectElement>('[name=documentaryPrecision]');
 const dayWrap=()=>section.querySelector<HTMLElement>('[data-norm-date-day-wrap]');
 const dayInput=()=>section.querySelector<HTMLInputElement>('[data-norm-date-day]');
 const partialWrap=()=>section.querySelector<HTMLElement>('[data-norm-date-partial-wrap]');
 const partialInput=()=>section.querySelector<HTMLInputElement>('[data-norm-date-partial]');
 const listEl=()=>section.querySelector<HTMLElement>('[data-norm-relations-list]');
 const markDirty=()=>{
  if(docHashing){section.dataset.normDirty='true';return;}
  if(!old){section.dataset.normDirty=enabledInput()?.checked?'true':'false';return;}
  const current:DocumentaryEvidence={
   modality:(section.querySelector<HTMLInputElement|HTMLSelectElement>('[name=documentaryModality]')?.value||'MEETING_MINUTES'),
   documentDate:hiddenDate()?.value.trim()||null,
   documentDatePrecision:precisionSelect()?.value||'DAY',
   documentAuthors:(section.querySelector<HTMLTextAreaElement>('[name=documentaryAuthors]')?.value||'').split('\n').map(x=>x.trim()).filter(Boolean),
   sourceDescription:(section.querySelector<HTMLTextAreaElement>('[name=documentarySource]')?.value||'').trim(),
   sourceSha256:(hashInput()?.value||'').trim(),
   relations:relations.map(r=>({...r,evidence:r.evidence.trim()}))
  };
  section.dataset.normDirty=canonicalEvidenceJson(current)===baseJson?'false':'true';
 };
 const syncHiddenDate=()=>{
  const p=precisionSelect()?.value||'DAY';
  const hd=hiddenDate();
  const dw=dayWrap();
  const pw=partialWrap();
  const pi=partialInput();
  if(dw)dw.hidden=p!=='DAY';
  if(pw)pw.hidden=p!=='MONTH'&&p!=='YEAR';
  if(pw&&pi){
   const labelNode=pw.firstChild;
   if(labelNode&&labelNode.nodeType===3)labelNode.textContent=p==='MONTH'?'Mês e ano (AAAA-MM)':'Ano (AAAA)';
   pi.placeholder=p==='MONTH'?'2026-11':'2026';
  }
  if(hd){
   if(p==='UNKNOWN')hd.value='';
   else if(p==='DAY')hd.value=dayInput()?.value.trim()||'';
   else hd.value=pi?.value.trim()||'';
  }
 };
 const setHashStatus=(msg:string,isWarning=false)=>{
  const hs=hashStatus();
  if(!hs)return;
  hs.textContent=msg;
  hs.classList.toggle('minute-inline-error',isWarning&&Boolean(msg));
 };
 let lastAttachedSig='';
 const syncAttachedSelect=()=>{
  const sel=section.querySelector<HTMLSelectElement>('[data-norm-source-file]');
  const hi=hashInput();
  let currentHash=(hi?.value||'').trim();
  const opts=attachedFiles.filter(f=>/^[a-f0-9]{64}$/.test(f.sha256));
  const sig=opts.map(f=>f.sha256+':'+f.name).join('|');
  if(sel){
   if(sig!==lastAttachedSig){
    lastAttachedSig=sig;
    preserveHashFeedback=false;
    sel.innerHTML='<option value="">Selecionar entre os anexos enviados…</option>'+opts.map(f=>`<option value="${esc(f.sha256)}">${esc(f.name)}</option>`).join('');
   }
   const wrap=sel.closest('label');
   if(wrap)wrap.hidden=opts.length===0;
  }
  const matchesAttached=/^[a-f0-9]{64}$/.test(currentHash)&&opts.some(f=>f.sha256===currentHash);
  if(hashOrigin==='ATTACHED_FILE'&&currentHash&&!matchesAttached){
   if(hi)hi.value='';
   currentHash='';
   hashOrigin='NONE';
   if(sel)sel.value='';
   setHashStatus('O anexo comprobatório selecionado foi removido ou substituído. Selecione outro anexo ou confirme a integridade da nova cópia antes de salvar.',true);
   markDirty();
   helpers?.onChange?.();
   return;
  }
  if(sel){
   if(currentHash&&matchesAttached)sel.value=currentHash;
   else if(document.activeElement!==sel)sel.value='';
  }
  if(hashOrigin==='HISTORICAL'&&currentHash){
   if(matchesAttached){
    preserveHashFeedback=false;
    setHashStatus('Correspondência confirmada com um anexo presente nesta versão.');
   }else if(enabledInput()?.checked&&!preserveHashFeedback){
    setHashStatus('O arquivo comprobatório deste vínculo histórico não está entre os anexos atuais desta versão. Para conferência documental futura, mantenha o arquivo anexado ou selecione o novo comprovante.',true);
   }
  }else if((hashOrigin==='LOCAL_COPY'||hashOrigin==='MANUAL')&&currentHash){
   if(matchesAttached){
    preserveHashFeedback=false;
    setHashStatus('Código de integridade corresponde a um anexo presente nesta versão.');
   }else if(enabledInput()?.checked&&!preserveHashFeedback){
    setHashStatus('O código informado não corresponde a um anexo desta versão. Anexe o mesmo arquivo em “Anexos” para permitir conferência documental posterior.',true);
   }
  }else if(hashOrigin==='ATTACHED_FILE'&&matchesAttached){
   preserveHashFeedback=false;
   setHashStatus('Código de integridade preenchido automaticamente a partir do anexo selecionado.');
  }
 };
 const renderRelations=()=>{
  const root=listEl();
  if(!root)return;
  if(!relations.length){
   root.innerHTML='<p class="minute-inline-hint">Nenhuma relação adicionada ainda. Selecione uma norma acima e clique em “Adicionar vínculo”.</p>';
   return;
  }
  root.innerHTML=relations.map((r,i)=>renderRelationCard(r,i,options,!options.some(o=>o.id===r.normVersionId))).join('');
 };
 const setOpen=(open:boolean)=>{
  const en=enabledInput();
  if(en)en.checked=open;
  const c=collapsedEl();
  const a=activeEl();
  if(c)c.hidden=open;
  if(a)a.hidden=!open;
  markDirty();
 };
 const setBuilderFb=(msg:string,isErr=false)=>{
  const fb=builderFb();
  if(!fb)return;
  fb.textContent=msg;
  fb.classList.toggle('minute-inline-error',isErr&&Boolean(msg));
 };
 const syncRelationTexts=()=>{
  section.querySelectorAll<HTMLElement>('[data-norm-relation-item]').forEach(el=>{
   const idx=Number(el.dataset.normRelationItem);
   const ta=el.querySelector<HTMLTextAreaElement>('[data-norm-rel-evidence]');
   if(Number.isInteger(idx)&&idx>=0&&idx<relations.length&&ta){
    relations[idx]!.evidence=ta.value;
   }
  });
 };
 const click=(e:Event)=>{
  if(!(e.target instanceof Element)||!section.contains(e.target))return;
  if(e.target.closest('[data-norm-link-open]')){
   setOpen(true);
   syncAttachedSelect();
   renderRelations();
   section.querySelector<HTMLSelectElement>('[data-norm-pick-version]')?.focus();
   helpers?.onChange?.();
   return;
  }
  if(e.target.closest('[data-norm-link-cancel]')&&!old){
   docHashToken++;
   pendingReplaceHistorical=false;
   preserveHashFeedback=false;
   setHashing(false);
   relations=[];
   hashOrigin='NONE';
   const hi=hashInput();
   if(hi)hi.value='';
   setHashStatus('');
   setBuilderFb('');
   setOpen(false);
   renderRelations();
   helpers?.onChange?.();
   return;
  }
  if(e.target.closest('[data-norm-rel-add]')){
   syncRelationTexts();
   const pickVer=section.querySelector<HTMLSelectElement>('[data-norm-pick-version]');
   const pickPurp=section.querySelector<HTMLSelectElement>('[data-norm-pick-purpose]');
   const pickEv=section.querySelector<HTMLTextAreaElement>('[data-norm-pick-evidence]');
   const opt=options.find(o=>o.id===pickVer?.value);
   const purpose=pickPurp?.value||'APPROVAL';
   const evidence=(pickEv?.value||'').trim();
   if(!opt){setBuilderFb('Selecione uma versão normativa.',true);return;}
   if(evidence.length<10){setBuilderFb('Descreva o trecho ou a evidência da deliberação (mínimo de 10 caracteres).',true);return;}
   if(relations.length>=10){setBuilderFb('Limite de 10 vínculos normativos atingido.',true);return;}
   if(relations.some(r=>r.normVersionId===opt.id&&r.relation===purpose)){
    setBuilderFb('Essa relação já foi adicionada para esta versão normativa.',true);
    return;
   }
   relations.push({
    normVersionId:opt.id,
    expectedNormRevision:opt.revision,
    expectedNormHash:opt.hash,
    relation:purpose,
    evidence
   });
   if(pickVer)pickVer.value='';
   if(pickEv)pickEv.value='';
   setBuilderFb('Vínculo adicionado. Preencha os dados do documento comprobatório abaixo se ainda não estiverem completos.');
   renderRelations();
   markDirty();
   helpers?.onChange?.();
   return;
  }
  const remBtn=e.target.closest<HTMLElement>('[data-norm-rel-remove]');
  if(remBtn){
   syncRelationTexts();
   const idx=Number(remBtn.dataset.normRelRemove);
   if(Number.isInteger(idx)&&idx>=0&&idx<relations.length){
    relations.splice(idx,1);
    renderRelations();
    markDirty();
    helpers?.onChange?.();
   }
  }
 };
 const input=(e:Event)=>{
  if(!(e.target instanceof Element)||!section.contains(e.target))return;
  if(e.target.matches('[data-norm-source-file]'))return;
  if(e.target.matches('[data-norm-rel-evidence]'))syncRelationTexts();
  if(e.target.matches('[data-norm-date-day],[data-norm-date-partial],[name=documentaryPrecision]'))syncHiddenDate();
  if(e.target.matches('[name=documentaryHash]')){
   docHashToken++;
   pendingReplaceHistorical=false;
   preserveHashFeedback=false;
   setHashing(false);
   const val=(e.target as HTMLInputElement).value.trim();
   hashOrigin=val?(historicalHash&&val===historicalHash?'HISTORICAL':'MANUAL'):'NONE';
   if(!val)setHashStatus('');
   syncAttachedSelect();
  }
  markDirty();
  helpers?.onChange?.();
 };
 const change=async(e:Event)=>{
  if(!(e.target instanceof Element)||!section.contains(e.target))return;
  if(e.target.matches('[name=documentaryPrecision]')){
   syncHiddenDate();
   markDirty();
   helpers?.onChange?.();
   return;
  }
  if(e.target.matches('[data-norm-source-file]')){
   docHashToken++;
   pendingReplaceHistorical=false;
   preserveHashFeedback=false;
   setHashing(false);
   const val=(e.target as HTMLSelectElement).value;
   const hi=hashInput();
   if(val&&hi){
    hi.value=val;
    hashOrigin='ATTACHED_FILE';
    syncAttachedSelect();
    markDirty();
    helpers?.onChange?.();
   }else if(!val&&hashOrigin==='ATTACHED_FILE'&&hi){
    hi.value='';
    hashOrigin='NONE';
    setHashStatus('');
    markDirty();
    helpers?.onChange?.();
   }
   return;
  }
  if(e.target instanceof HTMLInputElement&&e.target.matches('[data-norm-compute-hash]')){
   const file=e.target.files?.[0];
   e.target.value='';
   if(!file)return;
   const hi=hashInput();
   const prevVal=(hi?.value||'').trim();
   const wasHistorical=Boolean(historicalHash&&hashOrigin==='HISTORICAL'&&prevVal===historicalHash)||pendingReplaceHistorical;
   pendingReplaceHistorical=wasHistorical;
   if(!wasHistorical&&prevVal){
    if(hi)hi.value='';
    hashOrigin='NONE';
    const sel=section.querySelector<HTMLSelectElement>('[data-norm-source-file]');
    if(sel)sel.value='';
   }
   const token=++docHashToken;
   preserveHashFeedback=false;
   setHashing(true);
   setHashStatus('Calculando código de integridade da nova cópia…');
   markDirty();
   helpers?.onChange?.();
   try{
    const sha=await computeFileSha256(file);
    if(!alive||token!==docHashToken)return;
    const currentHi=hashInput();
    if(currentHi)currentHi.value=sha;
    hashOrigin='LOCAL_COPY';
    pendingReplaceHistorical=false;
    setHashing(false);
    syncAttachedSelect();
    markDirty();
    helpers?.onChange?.();
   }catch{
    if(!alive||token!==docHashToken)return;
    setHashing(false);
    const currentHi=hashInput();
    if(wasHistorical&&historicalHash){
     if(currentHi)currentHi.value=historicalHash;
     hashOrigin='HISTORICAL';
     pendingReplaceHistorical=false;
     preserveHashFeedback=true;
     setHashStatus(`Não foi possível ler o novo arquivo. O comprovante histórico anterior permanece válido e preservado (SHA-256 ${historicalHash.slice(0,12)}…). Selecione outra cópia válida se desejar substituí-lo.`,true);
    }else{
     if(currentHi)currentHi.value='';
     hashOrigin='NONE';
     preserveHashFeedback=true;
     const sel=section.querySelector<HTMLSelectElement>('[data-norm-source-file]');
     if(sel)sel.value='';
     setHashStatus('Não foi possível ler o novo arquivo. O código de integridade anterior foi limpo para evitar reutilização indevida; selecione um anexo ou outra cópia local válida antes de salvar.',true);
    }
    markDirty();
    helpers?.onChange?.();
   }finally{
    if(token===docHashToken&&docHashing)setHashing(false);
   }
  }
 };
 section.addEventListener('click',click);
 section.addEventListener('input',input);
 section.addEventListener('change',change);
 syncHiddenDate();
 syncAttachedSelect();
 if(enabledInput()?.checked)renderRelations();
 return {
  syncAttachedFiles:(files:AttachedFileRef[])=>{attachedFiles=files;syncAttachedSelect();},
  snapshot:():DocumentaryDraftSnapshot|null=>{
   if(!enabledInput()?.checked&&!old)return null;
   syncRelationTexts();
   syncHiddenDate();
   return {
    enabled:enabledInput()?.checked===true,
    modality:section.querySelector<HTMLInputElement|HTMLSelectElement>('[name=documentaryModality]')?.value||'MEETING_MINUTES',
    documentDate:hiddenDate()?.value.trim()||null,
    documentDatePrecision:precisionSelect()?.value||'DAY',
    documentAuthors:section.querySelector<HTMLTextAreaElement>('[name=documentaryAuthors]')?.value||'',
    sourceDescription:section.querySelector<HTMLTextAreaElement>('[name=documentarySource]')?.value||'',
    sourceSha256:hashInput()?.value||'',
    sourceOrigin:hashOrigin,
    relations:structuredClone(relations),
    dirty:section.dataset.normDirty==='true'
   };
  },
  restore:(saved:DocumentaryDraftSnapshot|null)=>{
   docHashToken++;
   pendingReplaceHistorical=false;
   preserveHashFeedback=false;
   setHashing(false);
   if(!saved){
    relations=old?structuredClone(old.relations):[];
    hashOrigin=old?.sourceSha256?'HISTORICAL':'NONE';
    setOpen(Boolean(old));
    syncAttachedSelect();
    renderRelations();
    return;
   }
   relations=structuredClone(saved.relations||[]);
   setOpen(saved.enabled);
   const mod=section.querySelector<HTMLInputElement|HTMLSelectElement>('[name=documentaryModality]');
   if(mod)mod.value=minute?'MEETING_MINUTES':saved.modality;
   const prec=precisionSelect();
   if(prec)prec.value=saved.documentDatePrecision||'DAY';
   const di=dayInput();
   if(di)di.value=saved.documentDatePrecision==='DAY'?(saved.documentDate||''):'';
   const pi=partialInput();
   if(pi)pi.value=saved.documentDatePrecision==='MONTH'||saved.documentDatePrecision==='YEAR'?(saved.documentDate||''):'';
   const pbox=section.querySelector<HTMLDetailsElement>('[data-norm-date-precision-box]');
   if(pbox)pbox.open=saved.documentDatePrecision!=='DAY';
   syncHiddenDate();
   const au=section.querySelector<HTMLTextAreaElement>('[name=documentaryAuthors]');
   if(au)au.value=saved.documentAuthors||'';
   const sr=section.querySelector<HTMLTextAreaElement>('[name=documentarySource]');
   if(sr)sr.value=saved.sourceDescription||'';
   const hi=hashInput();
   if(hi)hi.value=saved.sourceSha256||'';
   hashOrigin=saved.sourceOrigin||(saved.sourceSha256?(old?.sourceSha256===saved.sourceSha256?'HISTORICAL':'MANUAL'):'NONE');
   section.dataset.normDirty=saved.dirty?'true':'false';
   syncAttachedSelect();
   renderRelations();
  },
  dispose:()=>{
   alive=false;
   docHashToken++;
   pendingReplaceHistorical=false;
   setHashing(false);
   section.removeEventListener('click',click);
   section.removeEventListener('input',input);
   section.removeEventListener('change',change);
  }
 };
}
export function documentaryInput(form:HTMLFormElement,options:NormVersionOption[],old?:DocumentaryEvidence):DocumentaryEvidence|null{
 if(!form.querySelector<HTMLInputElement>('[name=documentaryEnabled]')?.checked){
  if(old)throw Error('Preserve a vinculação normativa já registrada.');
  return null;
 }
 if(form.querySelector<HTMLElement>('[data-norm-section]')?.dataset.normHashing==='true'){
  throw Error('Aguarde a conclusão do cálculo de integridade do documento comprobatório antes de salvar.');
 }
 const value=(n:string)=>(form.querySelector<HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement>('[name="'+n+'"]')?.value||'').trim();
 const relations=readRelationsFromDom(form);
 if(!relations.length)throw Error('Adicione ao menos um vínculo normativo ou cancele a vinculação de normas.');
 if(relations.some(r=>r.evidence.length<10))throw Error('Descreva a evidência de cada vínculo normativo (mínimo de 10 caracteres).');
 // Do not silently remove a relation whose source has become unavailable.
 if(old?.relations.some(r=>!options.some(n=>n.id===r.normVersionId)))throw Error('Uma versão normativa relacionada está indisponível. Os vínculos existentes permanecem preservados.');
 const precision=value('documentaryPrecision')||'DAY';
 const dateRaw=value('documentaryDate');
 const documentDate=precision==='UNKNOWN'?null:dateRaw||null;
 if(precision!=='UNKNOWN'&&!documentDate)throw Error('Informe a data do documento comprobatório ou selecione data parcial/desconhecida.');
 const documentAuthors=value('documentaryAuthors').split('\n').map(x=>x.trim()).filter(Boolean);
 if(!documentAuthors.length)throw Error('Informe ao menos um nome em autoria declarada no documento.');
 const sourceDescription=value('documentarySource');
 if(sourceDescription.length<10)throw Error('Informe a fonte e o contexto da comprovação (mínimo de 10 caracteres).');
 const sourceSha256=value('documentaryHash');
 if(!/^[a-f0-9]{64}$/.test(sourceSha256))throw Error('Selecione um anexo comprobatório ou calcule o código de integridade (SHA-256) da cópia documental.');
 return {modality:value('documentaryModality')||'MEETING_MINUTES',documentDate,documentDatePrecision:precision,documentAuthors,sourceDescription,sourceSha256,relations};
}
export function documentaryDetails(d?:DocumentaryEvidence,reviews?:{review:{norm:{id:string};relation:string;decision:string}}[]):string{
 if(!d)return detailSection('Vinculação de normas','<p>Pendente de vinculação documental.</p>');
 const reviewLabel=(decision?:string)=>({VERIFIED:'Vínculo conferido',REJECTED:'Relação não comprovada',REVOKED:'Conferência revogada'} as Record<string,string>)[decision||'']||'Pendente de verificação documental';
 return detailSection(
  'Vinculação de normas',
  detailFacts([
   ['Modalidade',modalities[d.modality]||d.modality],
   ['Data documentada',formatDocDate(d.documentDate,d.documentDatePrecision)],
   ['Autoria declarada',d.documentAuthors.join('; ')],
   ['Fonte e contexto',d.sourceDescription]
  ])+
  d.relations.map(r=>detailFacts([
   ['Versão normativa',r.normVersionId],
   ['Relação',purposes[r.relation]||r.relation],
   ['Conferência',reviewLabel(reviews?.find(v=>v.review.norm.id===r.normVersionId&&v.review.relation===r.relation)?.review.decision)],
   ['Evidência',r.evidence]
  ])).join('')+
  (d.sourceSha256?techDetails('Detalhes técnicos',[['Código de integridade (SHA-256)',d.sourceSha256]]):'')+
  '<p class="minute-inline-hint">Este registro não representa apuração de votos nem ativação normativa.</p>'
 );
}
