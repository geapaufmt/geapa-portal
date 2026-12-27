// Reuse the existing profile-correction dialog; commands never accept a person
// selector for SELF. The server supplies the fields, state and shown revisions.
export const DEFAULT_ACADEMIC_ID_LABEL='Código de identificação acadêmica';
export const CONTESTATION_EVIDENCE_OPTIONS=Object.freeze([
 {value:'ACADEMIC_DECLARATION',label:'Declaração acadêmica / comprovante de matrícula'},
 {value:'ACADEMIC_TRANSCRIPT',label:'Histórico escolar'},
 {value:'LEAVE_OR_RETURN_PROOF',label:'Comprovante de trancamento ou retorno'},
 {value:'EQUIVALENT_ACADEMIC_PROOF',label:'Outro comprovante acadêmico equivalente'}
]);
export const SEMESTER_REVIEW_STATUS_LABELS=Object.freeze({
 NONE:'Sem contestação',
 PENDING_CONTESTATION:'Contestação pendente',
 APPROVED_OVERRIDE:'Corrigido por contestação deferida',
 REJECTED:'Contestação indeferida'
});
export function resolveAcademicIdLabel(source){
 if(typeof source==='string'&&source.trim())return source.trim();
 if(source&&typeof source==='object'){
  if(typeof source.academicIdLabel==='string'&&source.academicIdLabel.trim())return source.academicIdLabel.trim();
  if(source.academicIdMeta&&typeof source.academicIdMeta.label==='string'&&source.academicIdMeta.label.trim())return source.academicIdMeta.label.trim();
  if(typeof source.label==='string'&&source.label.trim())return source.label.trim();
 }
 return DEFAULT_ACADEMIC_ID_LABEL;
}
const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const correctionLabels={displayName:'Nome completo',givenNames:'Nome(s)',familyNames:'Sobrenome(s)',cpf:'CPF',rga:DEFAULT_ACADEMIC_ID_LABEL,birthDate:'Data de nascimento',countryCode:'País de origem',courseId:'Curso',entrySemester:'Semestre de ingresso acadêmico',academicSemester:'Semestre acadêmico'};
const evidenceLabelMap=Object.fromEntries(CONTESTATION_EVIDENCE_OPTIONS.map(o=>[o.value,o.label]));
export function fieldLabelFor(field,source){return field==='rga'?resolveAcademicIdLabel(source):(correctionLabels[field]||field);}
function formatCorrectionDisplay(v){
 if(v.field==='academicSemester'&&v.contestationDetails){
  const c=v.contestationDetails;
  return `${c.correctedSemester}º semestre (${c.referencePeriod}) · ${evidenceLabelMap[c.evidenceType]||c.evidenceType}: ${c.evidenceReference}`;
 }
 return v.valorSolicitado;
}
const mounted=new WeakMap();
export function renderCorrections(data){return '<h3>Solicitações de correção</h3><p class="section-note">A alteração dos campos abaixo depende de conferência administrativa. Caso entregue comprovante em canal institucional restrito, informe o protocolo da solicitação.</p><div class="profile-form-actions">'+data.fields.map(k=>'<button type="button" class="secondary-button compact-button" data-profile-correction="'+escape(k)+'">'+(k==='academicSemester'?'Contestar semestre':'Corrigir '+escape(fieldLabelFor(k,data)))+'</button>').join('')+'</div><div role="status" data-corrections-feedback></div>'+data.items.map(v=>'<article class="situation-section"><h4>'+escape(fieldLabelFor(v.field,v.academicIdLabel?v:data))+' <span class="status-pill">'+escape(v.status.replaceAll('_',' '))+'</span></h4><p><small>Protocolo: <code>'+escape(v.id)+'</code></small></p><p>Valor solicitado: '+escape(formatCorrectionDisplay(v))+'</p>'+(v.historicoDecisoes||[]).map(h=>'<p>'+escape(h.motivoPublico)+'</p>').join('')+(v.canCancel||v.canComplement?'<form data-correction-action="'+escape(v.id)+'"><label>Observação<textarea name="reason" maxlength="1000"'+(v.canComplement?' required':'')+'></textarea></label><div class="profile-form-actions">'+(v.canComplement?'<button class="primary-button" name="action" value="COMPLEMENT">Enviar complemento</button>':'')+(v.canCancel?'<button class="secondary-button" name="action" value="CANCEL_SELF">Cancelar solicitação</button>':'')+'</div></form>':'')+'</article>').join('');}
export function correctionValue(field,value){if(field==='academicSemester')return value;const v=String(value).trim();return ['cpf','rga'].includes(field)?v.replace(/[.\s/-]/g,''):field==='countryCode'?v.toUpperCase():v;}
export function bindCorrections(target,profile,{read,write,isCurrent=()=>true}){
 mounted.get(target)?.();if(!read||!write)return ()=>{};
 const section=document.createElement('section');section.className='situation-section';section.innerHTML='<h3>Solicitações de correção</h3><p>Carregando solicitações…</p>';target.append(section);
 const modal=document.getElementById('profile-correction-modal'),form=modal?.querySelector('form');let active=true,data=null,loading=false;
 const valid=()=>active&&isCurrent()&&target.contains(section);
 function close(force=false){if(!modal)return;if(window.PortalDesign)window.PortalDesign.closeDetailDialog(modal,force===true);else modal.hidden=true;if(modal.hidden)form?.reset();}
 function dispose(){active=false;data=null;section.innerHTML='';close(true);document.removeEventListener('portal:act-session-cleared',dispose);document.removeEventListener('portal:navigationchange',dispose);if(form?.onsubmit===submit)form.onsubmit=null;}
 mounted.set(target,dispose);document.addEventListener('portal:act-session-cleared',dispose);document.addEventListener('portal:navigationchange',dispose);
 function feedback(text){const el=section.querySelector('[data-corrections-feedback]');if(el)el.textContent=text;}
 async function load(){if(loading||!valid())return;loading=true;section.dataset.correctionsState='loading';section.innerHTML='<h3>Solicitações de correção</h3><p>Carregando solicitações…</p>';try{const result=await read('/meu-perfil/correcoes',{});if(!valid())return;if(!result?.ok)throw Object.assign(Error('CORRECTION_READ_FAILED'),{code:result?.errorCode||result?.code});data=result.data;section.dataset.correctionsState='ready';section.innerHTML=renderCorrections(data);target.querySelectorAll('[data-profile-correction]').forEach(b=>b.onclick=()=>open(b.dataset.profileCorrection));section.querySelectorAll('[data-correction-action]').forEach(f=>f.onsubmit=async e=>{e.preventDefault();const row=data.items.find(v=>v.id===f.dataset.correctionAction),buttons=[...f.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);try{const answer=await write('/meu-perfil/correcoes/acao',{requestId:row.id,revision:row.revision,action:e.submitter.value,reason:new FormData(f).get('reason')||''});if(!valid())return;if(!answer?.ok)throw Error(answer?.message||'Não foi possível confirmar o envio.');await load();}catch(err){if(valid())feedback(err.message);}finally{if(valid())buttons.forEach(b=>b.disabled=false);}});}catch(e){if(valid()){data=null;const denied=['ACCESS_REVOKED','FORBIDDEN','AUTHORIZATION_DENIED','M13_AUTHZ_DENIED'].includes(e.code),disabled=['CONTRACT_NOT_AVAILABLE','CONFIG_CAPABILITY_DISABLED'].includes(e.code),session=['AUTH_REQUIRED','STALE_AUTHORIZATION'].includes(e.code);const message=denied?'Seu acesso não autoriza consultar ou solicitar correções cadastrais.':disabled?'As solicitações de correção não estão habilitadas neste ambiente.':session?'Sua sessão precisa ser atualizada para consultar as solicitações de correção.':'Não foi possível consultar as solicitações de correção. Tente novamente.';section.dataset.correctionsState=denied?'denied':disabled?'disabled':session?'session':'error';section.innerHTML='<h3>Solicitações de correção</h3><p>'+message+'</p>'+(!denied&&!disabled?'<button type="button" class="secondary-button compact-button" data-corrections-retry>Tentar novamente</button>':'');const retry=section.querySelector('[data-corrections-retry]');if(retry)retry.onclick=()=>void load();}}finally{loading=false;}}
 function open(field){if(!valid()||!modal||!data.fields.includes(field))return;form.reset();form.elements.campo.value=field;modal.querySelector('[data-profile-correction-label]').textContent=fieldLabelFor(field,data||profile.profileDetails);
  const semEval=profile.profileDetails?.academicSemester;
  form.elements.valorAtual.value=field==='academicSemester'?(semEval?.applicableSemesterLabel?semEval.applicableSemesterLabel+' ('+(semEval.referencePeriod||'')+')':'Sem base calculada'):field==='displayName'?(profile.fullName||profile.displayLabel):field==='givenNames'?(profile.givenNames||profile.profileDetails?.fields?.givenNames||''):field==='familyNames'?(profile.familyNames??profile.profileDetails?.fields?.familyNames??''):['cpf','rga'].includes(field)?profile.profileDetails[field]||'':profile.profileDetails.fields[field]||'';
  const oldExtra=form.querySelector('[data-semester-contestation-fields]');if(oldExtra)oldExtra.remove();
  const old=form.elements.valorSolicitado;
  if(field==='academicSemester'){
   const wrap=document.createElement('div');
   wrap.dataset.semesterContestationFields='';
   wrap.className='profile-form-grid';
   wrap.innerHTML='<input type="hidden" name="valorSolicitado" value="CONTESTATION"><label><span>Semestre correto (1 a 20)</span><input name="correctedSemester" type="number" min="1" max="20" required></label><label><span>Período letivo de referência (AAAA/1 ou AAAA/2)</span><input name="referencePeriod" type="text" maxlength="6" pattern="\\d{4}/[12]" value="'+escape(semEval?.referencePeriod||'')+'" placeholder="2026/2" required></label><label><span>Tipo de comprovante acadêmico</span><select name="evidenceType" required>'+CONTESTATION_EVIDENCE_OPTIONS.map(o=>'<option value="'+escape(o.value)+'">'+escape(o.label)+'</option>').join('')+'</select></label><label><span>Referência documental restrita</span><input name="evidenceReference" type="text" minlength="4" maxlength="240" placeholder="Ex.: Atestado de matrícula SIGA-2026-0001" required><small>Aceita declaração ou atestado acadêmico de matrícula (ex.: código autenticador do SIGA/UFMT ou protocolo entregue no canal institucional restrito, vinculado ao protocolo da solicitação). Não envie links públicos nem atestado médico, laudo ou diagnóstico.</small></label>';
   old.closest('label')?.replaceWith(wrap)||old.replaceWith(wrap);
  }else{
   const el=document.createElement(field==='courseId'?'select':'input');el.name='valorSolicitado';el.required=field!=='familyNames';if(field==='courseId')el.innerHTML='<option value="">Selecione</option>'+data.courses.map(c=>'<option value="'+escape(c.id)+'">'+escape(c.name)+'</option>').join('');else{el.type=field==='birthDate'?'date':'text';el.maxLength=field==='countryCode'?2:field==='entrySemester'?6:['givenNames','familyNames'].includes(field)?120:180;if(field==='entrySemester')el.placeholder='2024/1';}
   if(old.closest('label'))old.replaceWith(el);else{const lbl=document.createElement('label');lbl.innerHTML='<span>Valor correto solicitado</span>';lbl.appendChild(el);const curWrap=form.querySelector('[data-semester-contestation-fields]');if(curWrap)curWrap.replaceWith(lbl);}
  }
  modal.querySelector('[data-profile-correction-error]').hidden=true;modal.querySelector('[data-profile-correction-close]').onclick=()=>close();form.onsubmit=submit;modal.hidden=false;modal.removeAttribute('data-geapa-dirty');modal.setAttribute('data-geapa-protect-draft','');window.PortalDesign?.openDetailDialog(modal,()=>form.reset());
 }
 async function submit(e){e.preventDefault();if(!valid()||!data)return;const fields=new FormData(form),field=fields.get('campo'),button=form.querySelector('button[type="submit"]'),error=modal.querySelector('[data-profile-correction-error]');if(button.disabled)return;button.disabled=true;modal.setAttribute('aria-busy','true');error.hidden=true;try{
  const value=field==='academicSemester'
   ?JSON.stringify({correctedSemester:Number(fields.get('correctedSemester')),referencePeriod:String(fields.get('referencePeriod')||'').trim(),evidenceType:String(fields.get('evidenceType')||''),evidenceReference:String(fields.get('evidenceReference')||'').trim()})
   :correctionValue(field,fields.get('valorSolicitado'));
  const result=await write('/meu-perfil/correcoes/solicitar',{field,value,reason:String(fields.get('justificativa')).trim(),personRevision:data.personRevision});if(!valid())return;if(!result?.ok)throw Error(result?.message||'Não foi possível confirmar o envio. Tente novamente para recuperar a mesma operação.');close(true);await load();}catch(e){if(valid()){error.hidden=false;error.textContent=e.message;}}finally{modal.removeAttribute('aria-busy');button.disabled=false;}}
 void load();return dispose;
}
