const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels={cpf:'CPF',birthDate:'Data de nascimento',countryCode:'País de origem',stateCode:'Estado de origem',city:'Cidade de origem',courseId:'Curso'};
const states=['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];
const errors={
 NORM_ACKNOWLEDGEMENT_REQUIRED:'Registre a ciência das normas institucionais antes de concluir o cadastro.',
 NORMATIVE_VERSION_CONFLICT:'As normas institucionais vigentes foram atualizadas. Confira os documentos e registre novamente a ciência antes de concluir.',
 AUTH_BINDING_INVALID:'Não foi possível validar sua sessão ou vínculo de acesso. Atualize a situação e tente novamente.',
 COMMAND_PAYLOAD_INVALID:'Os dados informados não atendem ao formato esperado. Confira os campos e tente novamente.',
 VALIDATION_ERROR:'Confira os dados informados e as pendências indicadas.',
 REVISION_CONFLICT:'Os dados do cadastro mudaram. Atualize a situação antes de confirmar.',
 STALE_REVISION:'O cadastro mudou em outra aba. Atualize a situação antes de confirmar.',
 ADMISSION_APPROVAL_REQUIRED:'Seus dados foram preservados. A confirmação do ingresso aguarda análise institucional.',
 ADMISSION_APPROVAL_INACTIVE:'A decisão de admissão vinculada não está mais ativa. Consulte a Diretoria.',
 ADMISSION_APPROVAL_AMBIGUOUS:'Há uma inconsistência na decisão de admissão. Atualize a situação ou consulte a Diretoria.',
 ADMISSION_CATEGORY_INVALID:'A categoria de ingresso ainda não é válida para confirmação. Consulte a Diretoria.',
 ACCESS_REVOKED:'Este convite não está disponível. Consulte a Diretoria.',
 STALE_AUTHORIZATION:'Entre novamente ou atualize o acesso para confirmar sua identidade.',
 BINDING_CONFLICT:'Esta conta já está vinculada a outro cadastro. Consulte a Diretoria.',
 INVALID_STATE_TRANSITION:'O cadastro não está mais na etapa esperada. Atualize a situação para conferir o estado atual.',
 APP_CHECK_UNAVAILABLE:'A verificação de segurança está temporariamente indisponível. Seus dados foram preservados; tente novamente.',
 APP_CHECK_INVALID:'Não foi possível validar a verificação de segurança desta aba. Atualize o acesso e tente novamente.',
 SERVICE_UNAVAILABLE:'O serviço está temporariamente indisponível. Seus dados foram preservados; tente novamente em instantes.',
 REQUEST_TIMEOUT:'A confirmação demorou mais que o esperado. Clique em Verificar confirmação para consultar o mesmo envio, sem duplicá-lo.',
 RECONCILIATION_REQUIRED:'Não foi possível confirmar se o envio foi concluído. Clique em Verificar confirmação para consultar o estado real, sem duplicar o cadastro.',
 COMMAND_RECONCILIATION_REQUIRED:'Não foi possível confirmar se o envio foi concluído. Clique em Verificar confirmação para consultar o estado real, sem duplicar o cadastro.',
 COMMAND_PENDING:'O envio anterior ainda está sendo confirmado. Clique em Verificar confirmação para consultar o mesmo envio.',
 COMMAND_NOT_ADMITTED:'O envio anterior foi resolvido. Atualize a situação antes de uma nova alteração.',
 PILOT_RESOURCE_DENIED:'Este convite não está habilitado para finalização neste ambiente. Consulte a Diretoria.',
 PILOT_DISABLED:'A finalização de cadastro está temporariamente indisponível neste ambiente.'
};
const PENDING_CODES=new Set(['COMMAND_PENDING','COMMAND_RECONCILIATION_REQUIRED','RECONCILIATION_REQUIRED','REQUEST_TIMEOUT']);
const RECOVERABLE_CODES=new Set(['SERVICE_UNAVAILABLE','APP_CHECK_UNAVAILABLE','APP_CHECK_INVALID','REVISION_CONFLICT','STALE_REVISION','STALE_AUTHORIZATION','INVALID_STATE_TRANSITION']);
function normalizeCode(error){const code=error?.code;if(typeof code==='string'&&code.startsWith('appCheck/'))return 'APP_CHECK_UNAVAILABLE';return typeof code==='string'&&code?code:'COMMAND_RECONCILIATION_REQUIRED';}
function classifyState(code){if(PENDING_CODES.has(code))return 'PENDING_CONFIRMATION';if(RECOVERABLE_CODES.has(code))return 'RECOVERABLE_ERROR';return 'DEFINITIVE_ERROR';}
const date=v=>new Date(v).toLocaleString('pt-BR',{timeZone:'America/Cuiaba'});
export function enrollmentProfile(entries,previous,communications){
 const profile={},axes=[];
 for(const [key,value]of entries){if(key==='optionalCommunications')continue;if(key==='interestAxisIds'){axes.push(String(value));continue;}profile[key]=String(value).trim();}
 profile.countryCode=profile.countryCode.toUpperCase();if(profile.countryCode!=='BR')profile.stateCode='';
 if(['countryCode','stateCode','city'].some(k=>profile[k]!==String(previous[k]||'')))profile.municipalityCode='';
 if(entries.some(([k])=>k==='interestAxesAvailable')){delete profile.interestAxesAvailable;profile.interestAxisIds=axes;}
 profile.optionalCommunications=communications;return profile;
}
export function enrollmentFieldErrors(p,today=new Date().toLocaleDateString('en-CA',{timeZone:'America/Cuiaba'})){
 const errors={};
 if(p.cpf){const n=p.cpf.replace(/[.\s-]/g,'');const digit=(size)=>{let sum=0;for(let i=0;i<size;i++)sum+=Number(n[i])*(size+1-i);const rest=(sum*10)%11;return rest===10?0:rest;};if(!/^\d{11}$/.test(n)||/^(\d)\1{10}$/.test(n)||digit(9)!==Number(n[9])||digit(10)!==Number(n[10]))errors.cpf='Informe um CPF válido.';}
 if(p.birthDate&&(!/^\d{4}-\d{2}-\d{2}$/.test(p.birthDate)||!Number.isFinite(Date.parse(p.birthDate))||new Date(p.birthDate).toISOString().slice(0,10)!==p.birthDate||p.birthDate<'1900-01-01'||p.birthDate>today))errors.birthDate='Confira a data de nascimento.';
 if(p.countryCode&&!/^[A-Z]{2}$/.test(p.countryCode))errors.countryCode='Use o código de duas letras do país, como BR.';
 if(p.stateCode&&!states.includes(p.stateCode))errors.stateCode='Selecione um estado válido.';
 for(const key of ['lattes','linkedin','photoUrl'])if(p[key]&&!/^https:\/\/[^\s/@]+(?:\/[^\s]*)?$/.test(p[key]))errors[key]='Informe um link HTTPS válido.';
 if(p.instagram&&!/^@?[a-zA-Z0-9._]{1,30}$/.test(p.instagram))errors.instagram='Informe o nome do perfil no Instagram.';
 if(p.orcid&&!/^\d{4}-\d{4}-\d{4}-[\dX]{4}$/.test(p.orcid))errors.orcid='Use o formato 0000-0000-0000-0000.';
 return errors;
}
export function enrollmentHtml(v){
 if(v.terminal){const messages={DECLINED:'Seu convite foi recusado. Nenhum vínculo foi ativado.',CANCELLED:'O convite foi cancelado pela administração. Consulte a Diretoria.',EXPIRED:'O prazo deste convite expirou. Solicite o reenvio à Diretoria.',COMPLETED:'Seu cadastro foi concluído e o vínculo foi ativado.'};return '<h2>Situação do ingresso</h2><p>'+esc(messages[v.status]||'Convite indisponível.')+'</p>'+(v.status==='COMPLETED'?'<button class="primary-button" data-enrollment-enter>Entrar no Portal</button>':'');}
 const field=(name,label,type='text')=>`<label><span>${esc(label)}</span><input name="${name}" type="${type}" value="${esc(v.profile[name]||'')}" ${name==='birthDate'?'max="'+new Date().toISOString().slice(0,10)+'"':''}><small data-field-error="${name}"></small></label>`;
 const terms=(v.norms||[]).map(n=>`<li><a href="${/^https:\/\//.test(n.pdfUrl)?esc(n.pdfUrl):'#'}" target="_blank" rel="noopener noreferrer">${esc(n.label)} — ${esc(n.version)}</a></li>`).join('');
 const summary=`<h2>Ingresso no GEAPA</h2><dl class="summary-grid"><dt>Nome completo</dt><dd>${esc(v.registration.fullName)}</dd><dt>E-mail</dt><dd>${esc(v.registration.email)}</dd><dt>RGA</dt><dd>${esc(v.registration.rga)}</dd><dt>Categoria de ingresso</dt><dd>${esc(({MEMBRO_INGRESSANTE:'Membro ingressante',MEMBRO_EFETIVO:'Membro efetivo'})[v.membershipType]||'Ainda não definida')}</dd>${v.entrySemester?`<dt>Semestre de entrada na universidade</dt><dd>${esc(v.entrySemester.year)}/${esc(v.entrySemester.semester)}</dd>`:''}<dt>Telefone/WhatsApp</dt><dd>${esc(v.registration.phone)}</dd></dl><p>Confira os dados. Se houver erro na identificação, solicite a correção à Diretoria.</p><p>Convite disponível até ${esc(date(v.expiresAt))}.</p>`;
 const course=v.courses?.find(c=>c.id===v.profile?.courseId);
 const courseLabel=c=>[c.name,c.institution,c.campus].filter(Boolean).join(' · ');
 const academic=course&&(v.courseConfirmed||v.courses.length===1)?'<p>'+esc(courseLabel(course))+'</p>':
  `<label><span>Curso</span><select name="courseId"><option value="">Selecione</option>${(v.courses||[]).map(c=>`<option value="${esc(c.id)}" ${v.profile.courseId===c.id?'selected':''}>${esc(courseLabel(c))}</option>`).join('')}</select><small data-field-error="courseId"></small></label>`;
 const footer='<div role="status" aria-live="polite" data-enrollment-feedback data-enrollment-state=""></div><div class="profile-form-actions" data-enrollment-recovery-actions hidden><button type="button" class="secondary-button" data-enrollment-recover>Verificar confirmação</button></div>';
 if(v.status==='INVITED')return summary+'<p>O aceite permite completar seu cadastro. O vínculo será ativado após a conclusão.</p><div class="profile-form-actions"><button class="primary-button" data-enrollment-action="ACCEPT">Aceitar convite</button><button class="secondary-button" data-enrollment-decline>Recusar convite</button></div><div data-decline-confirm hidden><p>Confirma a recusa do convite? Seu vínculo não será ativado.</p><button class="secondary-button" data-enrollment-action="DECLINE">Confirmar recusa</button><button class="secondary-button" data-decline-back>Voltar</button></div>'+footer;
 return summary+`<p>${v.missing.length?'Pendências: '+esc(v.missing.map(k=>labels[k]||k).join(', '))+'.':'Dados obrigatórios preenchidos.'} Você pode salvar e continuar depois.</p>
 <form data-enrollment-form novalidate><h3>Dados pessoais e origem</h3><div class="member-registration-grid">${field('cpf','CPF')}${field('birthDate','Data de nascimento','date')}${field('countryCode','País de origem (código de duas letras)')}
 <label data-origin-state><span>Estado de origem (brasileiros)</span><select name="stateCode"><option value="">Selecione</option>${states.map(s=>`<option value="${s}" ${v.profile.stateCode===s?'selected':''}>${s}</option>`).join('')}</select><small data-field-error="stateCode"></small></label>${field('city','Cidade de origem')}</div>
 <h3>Dados acadêmicos</h3>${academic}
 <details><summary>Dados opcionais</summary><div class="member-registration-grid">${field('displayName','Nome de exibição')}${field('instagram','Instagram')}${field('lattes','Currículo Lattes','url')}${field('orcid','ORCID')}${field('linkedin','LinkedIn','url')}${field('photoUrl','Link da foto de perfil','url')}</div><label><span>Breve histórico acadêmico</span><textarea name="academicBio" maxlength="3000">${esc(v.profile.academicBio)}</textarea></label><label><input name="optionalCommunications" type="checkbox" ${v.profile.optionalCommunications===true?'checked':''}> Desejo receber comunicações não essenciais</label><p>A foto de perfil e as preferências de comunicação são independentes da autorização de imagem.</p></details>
 ${v.interestAxes?.length?`<fieldset><legend>Eixos temáticos de interesse — opcional</legend><input type="hidden" name="interestAxesAvailable" value="true">${v.interestAxes.map(axis=>`<label><input type="checkbox" name="interestAxisIds" value="${esc(axis.id)}" ${(v.profile.interestAxisIds||[]).includes(axis.id)?'checked':''}> ${esc(axis.name)}</label>`).join('')}</fieldset>`:''}<button type="submit" class="primary-button">Salvar cadastro e continuar depois</button></form>
 <section><h3>Ciência das normas</h3>${v.termsUnavailable?'<p>As versões vigentes estão indisponíveis. Você pode salvar seus dados e voltar para registrar a ciência.</p>':`<ul>${terms}</ul>${v.normAcknowledgement?'<p>Ciência registrada em '+esc(date(v.normAcknowledgement.at))+'.</p>':''}<label><input type="checkbox" data-norm-ack> ${esc(v.acknowledgement)}</label><button class="secondary-button" data-enrollment-action="ACKNOWLEDGE">Registrar ciência das normas</button>`}</section>
 ${v.imageTerm?`<section><h3>Uso de imagem, voz e nome — opcional</h3><p>${esc(v.imageTerm.text)}</p><p>Finalidade: ${esc(v.imageTerm.purpose)}</p><p>Recusar ou revogar esta autorização não impede seu ingresso.</p><p>Manifestação atual: ${esc(({GRANTED:'Autorizado',DECLINED:'Não autorizado',REVOKED:'Revogado'})[v.imageManifestation?.state]||'Não informada')}</p><label><input type="checkbox" data-image-ack> Autorizo expressamente o uso descrito acima.</label><div class="profile-form-actions"><button class="secondary-button" data-image-choice="GRANTED">Registrar autorização</button><button class="secondary-button" data-image-choice="DECLINED">Não autorizar</button>${v.imageManifestation?.state==='GRANTED'?'<button class="secondary-button" data-image-choice="REVOKED">Revogar autorização</button>':''}</div></section>`:''}
 ${v.admissionApprovalPending?'<p role="status">Você pode salvar seus dados. A confirmação do ingresso aguarda análise institucional.</p>':''}<div class="profile-form-actions"><button class="primary-button" data-enrollment-action="COMPLETE" ${v.termsUnavailable||v.admissionApprovalPending?'disabled':''}>Concluir cadastro e confirmar ingresso</button><button class="secondary-button" data-enrollment-reload>Atualizar situação</button></div>${footer}`;
}
 export function createEnrollmentView({target,client,auth,onActivated}){
 let data=null,dirty=false,busy=false,serial=0,active=false,pendingAction=null,pendingFormSnapshot=null;
 const clear=()=>{serial++;data=null;dirty=false;busy=false;active=false;pendingAction=null;pendingFormSnapshot=null;target.replaceChildren();};
 const setStatus=(state,message,showRecover=false)=>{
  const box=target.querySelector('[data-enrollment-feedback]');
  if(box){box.dataset.enrollmentState=state||'';box.textContent=message||'';}
  const recWrap=target.querySelector('[data-enrollment-recovery-actions]');
  if(recWrap)recWrap.hidden=!showRecover;
 };
 const feedback=message=>setStatus('',message,false);
 function render(){target.innerHTML=enrollmentHtml(data);dirty=false;adaptOrigin();}
 function captureFormDraft(){
  const form=target.querySelector('[data-enrollment-form]');
  if(!form||!dirty)return null;
  return {
   values:Object.fromEntries([...form.elements].filter(el=>el.name&&el.type!=='checkbox'&&el.type!=='hidden').map(el=>[el.name,el.value])),
   optionalCommunications:Boolean(form.elements.optionalCommunications?.checked),
   interestAxisIds:[...form.querySelectorAll('input[name="interestAxisIds"]:checked')].map(el=>el.value),
   normAck:Boolean(target.querySelector('[data-norm-ack]')?.checked),
   imageAck:Boolean(target.querySelector('[data-image-ack]')?.checked)
  };
 }
 function restoreFormDraft(draft){
  if(!draft)return;
  const form=target.querySelector('[data-enrollment-form]');
  if(!form)return;
  for(const [name,val]of Object.entries(draft.values||{})){
   const el=form.elements[name];
   if(el&&typeof el.value==='string')el.value=val;
  }
  if(form.elements.optionalCommunications)form.elements.optionalCommunications.checked=draft.optionalCommunications;
  const axes=new Set(draft.interestAxisIds||[]);
  form.querySelectorAll('input[name="interestAxisIds"]').forEach(el=>{el.checked=axes.has(el.value);});
  const normEl=target.querySelector('[data-norm-ack]');if(normEl)normEl.checked=draft.normAck;
  const imgEl=target.querySelector('[data-image-ack]');if(imgEl)imgEl.checked=draft.imageAck;
  dirty=true;adaptOrigin();
 }
 function adaptOrigin(){const form=target.querySelector('form'),state=form?.querySelector('[data-origin-state]');if(state)state.hidden=!!form.elements.countryCode.value.trim()&&form.elements.countryCode.value.trim().toUpperCase()!=='BR';}
 async function load(open=false,{preserveDraft=false}={}){
  const draft=preserveDraft?captureFormDraft():null;
  const ticket=auth.capture(),version=++serial;
  const answer=await (open?client.open():client.read());
  auth.assert(ticket);if(version!==serial)return false;
  if(!answer?.ok||!answer.data)throw {code:'SCHEMA_UNSUPPORTED'};
  data=answer.data;active=true;render();
  if(draft&&!data.terminal)restoreFormDraft(draft);
  if(data.terminal&&data.status==='COMPLETED'){
   const rootStatus=target.querySelector('h2');
   if(rootStatus)rootStatus.dataset.enrollmentState='COMPLETED';
   return true;
  }
  if(!data.terminal&&typeof client.pending==='function'){
   const pending=await client.pending().catch(()=>null);
   if(version===serial&&pending){
    pendingAction=pending.action||'COMPLETE';
    setStatus('PENDING_CONFIRMATION','Há uma tentativa anterior aguardando confirmação. Clique em Verificar confirmação para consultar o estado real, sem duplicar o envio.',true);
   }
  }
  return true;
 }
 async function verifyPending(){
  if(busy)return;
  const actionKind=pendingAction||'COMPLETE';
  const ticket=auth.capture();let version=serial;busy=true;
  const reloadInFlight=opts=>{version=serial+1;return load(false,opts);};
  target.querySelectorAll('button').forEach(b=>b.disabled=true);
  setStatus('CONFIRMING','Confirmando processamento no Core…',false);
  try{
   const result=typeof client.recover==='function'?await client.recover(actionKind):null;
   auth.assert(ticket);if(version!==serial)return;
   if(result?.data?.terminal){
    pendingAction=null;
    if(result.data.status==='COMPLETED'){
     target.innerHTML='<h2 data-enrollment-state="COMPLETED">Cadastro concluído</h2><p>Seu cadastro foi concluído e o vínculo foi ativado.</p><button class="primary-button" data-enrollment-enter>Entrar no Portal</button>';
     data=null;await onActivated();return;
    }
    data=result.data;active=true;render();return;
   }
   if(result?.status==='COMPLETED'||result?.dto?.receipt?.state==='COMPLETED'){
    const currentDraft=captureFormDraft();
    const hasNewerEdits=Boolean(currentDraft)&&(actionKind!=='SAVE'||!pendingFormSnapshot||JSON.stringify(currentDraft)!==JSON.stringify(pendingFormSnapshot));
    pendingAction=null;pendingFormSnapshot=null;
    if(actionKind==='COMPLETE'){
     target.innerHTML='<h2 data-enrollment-state="COMPLETED">Cadastro concluído</h2><p>Seu cadastro foi concluído e o vínculo foi ativado.</p><button class="primary-button" data-enrollment-enter>Entrar no Portal</button>';
     data=null;await onActivated();return;
    }
    if(actionKind==='DECLINE'){
     target.innerHTML='<h2 data-enrollment-state="COMPLETED">Convite recusado</h2><p>Sua decisão foi registrada. Nenhum vínculo foi ativado.</p>';
     data=null;return;
    }
    await reloadInFlight({preserveDraft:hasNewerEdits});setStatus('COMPLETED','Registro anterior confirmado e salvo.',false);return;
   }
   if(result?.status==='FAILED'||result?.dto?.receipt?.state==='FAILED'){
    const code=result?.dto?.receipt?.code||'VALIDATION_ERROR';
    const normCode=code==='DOMAIN_STATE_INVALID'?'INVALID_STATE_TRANSITION':code;
    pendingAction=null;pendingFormSnapshot=null;
    await reloadInFlight({preserveDraft:true});
    setStatus(classifyState(normCode),errors[normCode]||('Não foi possível concluir o envio ('+normCode+').'),false);
    return;
   }
   if(result?.status==='NOT_PERSISTED'){
    if(result.data){const draft=captureFormDraft();data=result.data;active=true;render();restoreFormDraft(draft);}
    else await reloadInFlight({preserveDraft:true});
    setStatus('RECOVERABLE_ERROR','O envio anterior ainda não foi confirmado no Core. Os campos preenchidos e a mesma operação foram preservados; envie novamente ou verifique a confirmação em instantes.',true);
    return;
   }
   setStatus('PENDING_CONFIRMATION','O envio ainda aguarda confirmação do Core. Tente Verificar confirmação novamente em instantes.',true);
  }catch(error){
   if(version===serial){
    const code=normalizeCode(error);
    const state=classifyState(code);
    const keepRecover=Boolean(pendingAction)&&(state==='PENDING_CONFIRMATION'||state==='RECOVERABLE_ERROR');
    setStatus(state,errors[code]||('Não foi possível consultar a confirmação ('+code+').'),keepRecover);
   }
  }finally{
   busy=false;
   if(version===serial)target.querySelectorAll('button').forEach(b=>b.disabled=b.dataset.enrollmentAction==='COMPLETE'&&!!(data?.termsUnavailable||data?.admissionApprovalPending));
  }
 }
 async function action(kind,payload={}){
  if(busy||!data)return;
  if(kind==='COMPLETE'&&data.admissionApprovalPending){setStatus('DEFINITIVE_ERROR',errors.ADMISSION_APPROVAL_REQUIRED,false);return;}
  if(kind==='SAVE'){
   const fieldErrs=enrollmentFieldErrors(payload.profile);target.querySelectorAll('[data-field-error]').forEach(el=>el.textContent=fieldErrs[el.dataset.fieldError]||'');
   if(Object.keys(fieldErrs).length){setStatus('DEFINITIVE_ERROR','Confira os campos indicados. Seus dados foram preservados.',false);target.querySelector('[name="'+Object.keys(fieldErrs)[0]+'"]')?.focus();return;}
  }
  if(dirty&&kind!=='SAVE'){setStatus('DEFINITIVE_ERROR','Salve os dados preenchidos antes de continuar.',false);return;}
  const ticket=auth.capture();let version=serial;busy=true;target.querySelectorAll('button').forEach(b=>b.disabled=true);
  const reloadInFlight=opts=>{version=serial+1;return load(false,opts);};
  if(kind==='SAVE')pendingFormSnapshot=captureFormDraft();
  setStatus('PREPARING','Preparando envio…',false);
  try{
   setStatus('SENDING','Enviando operação para o Core…',false);
   const answer=await client.submit(data.revision,kind,payload);auth.assert(ticket);if(version!==serial)return;
   if(answer.receipt?.state==='FAILED'){const code=answer.receipt.code||'VALIDATION_ERROR';throw {code:code==='DOMAIN_STATE_INVALID'?'INVALID_STATE_TRANSITION':code};}
   if(answer.receipt?.state!=='COMPLETED'){
    pendingAction=kind;
    setStatus('CONFIRMING','Confirmando processamento…',false);
    throw {code:'COMMAND_PENDING'};
   }
   pendingAction=null;pendingFormSnapshot=null;
   if(kind==='DECLINE'){target.innerHTML='<h2 data-enrollment-state="COMPLETED">Convite recusado</h2><p>Sua decisão foi registrada. Nenhum vínculo foi ativado.</p>';data=null;return;}
   if(kind==='COMPLETE'){target.innerHTML='<h2 data-enrollment-state="COMPLETED">Cadastro concluído</h2><p>Seu cadastro foi concluído e o vínculo foi ativado.</p><button class="primary-button" data-enrollment-enter>Entrar no Portal</button>';data=null;await onActivated();return;}
   await reloadInFlight();setStatus('COMPLETED','Registro salvo.',false);
  }catch(error){
   if(version===serial){
    const code=normalizeCode(error);
    const state=classifyState(code);
    if(state==='PENDING_CONFIRMATION')pendingAction=kind;
    setStatus(state,errors[code]||('Não foi possível confirmar a operação ('+code+'). Os campos foram preservados.'),state==='PENDING_CONFIRMATION');
    if(kind==='COMPLETE'&&code==='VALIDATION_ERROR'){
     for(const name of data?.missing||[]){const el=target.querySelector('[data-field-error="'+name+'"]');if(el)el.textContent='Preencha e salve este campo.';}
    }
   }
  }
  finally{busy=false;if(version===serial)target.querySelectorAll('button').forEach(b=>b.disabled=b.dataset.enrollmentAction==='COMPLETE'&&!!(data?.termsUnavailable||data?.admissionApprovalPending));}
 }
 target.addEventListener('input',e=>{if(e.target.closest('form')){dirty=true;adaptOrigin();}});
 target.addEventListener('submit',e=>{const form=e.target.closest('[data-enrollment-form]');if(!form)return;e.preventDefault();const profile=enrollmentProfile([...new FormData(form)],data.profile,form.elements.optionalCommunications.checked);void action('SAVE',{profile});});
 target.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||busy)return;if(b.hasAttribute('data-enrollment-enter')){clear();void onActivated();return;}if(b.hasAttribute('data-enrollment-recover')){void verifyPending();return;}if(b.hasAttribute('data-decline-back')){target.querySelector('[data-decline-confirm]').hidden=true;return;}if(b.hasAttribute('data-enrollment-decline')){target.querySelector('[data-decline-confirm]').hidden=false;return;}if(b.hasAttribute('data-enrollment-reload')){void load(false,{preserveDraft:dirty}).catch(err=>{const code=normalizeCode(err);const state=classifyState(code);setStatus(state,errors[code]||'Não foi possível atualizar.',Boolean(pendingAction)&&(state==='PENDING_CONFIRMATION'||state==='RECOVERABLE_ERROR'));});return;}
  let kind=b.dataset.enrollmentAction,payload={};if(b.dataset.imageChoice){kind='IMAGE';if(b.dataset.imageChoice==='GRANTED'&&!target.querySelector('[data-image-ack]').checked){setStatus('DEFINITIVE_ERROR','Confirme expressamente a autorização antes de registrá-la.',false);return;}payload={choice:b.dataset.imageChoice,termVersion:data.imageTerm.version};}
  if(kind==='ACKNOWLEDGE'){if(!target.querySelector('[data-norm-ack]').checked){setStatus('DEFINITIVE_ERROR','Marque a declaração de ciência das normas.',false);return;}payload={accepted:true,termVersion:data.normTermVersion,documents:data.norms.map(n=>({id:n.id,version:n.version}))};}
  if(kind)void action(kind,payload);
 });
 return {open:()=>load(true),load:()=>load(false),verifyPending,clear,get active(){return active;},get busy(){return busy;}};
}


