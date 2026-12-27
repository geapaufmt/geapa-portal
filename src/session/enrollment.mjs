const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels={cpf:'CPF',birthDate:'Data de nascimento',countryCode:'País de origem',stateCode:'Estado de origem',city:'Cidade de origem',birthplace:'Naturalidade',sex:'Sexo',courseId:'Curso',entrySemester:'Semestre de ingresso acadêmico'};
const states=['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];
const ESSENTIAL_KEYS=new Set(['cpf','courseId','entrySemester','rga','phone','contactEmail','givenNames']);
const COMPLEMENTARY_MAP={declineSex:'sex',declineBirthDate:'birthDate',declineBirthplace:'birthplace'};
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
 COURSE_NOT_ELIGIBLE:'O curso vinculado não está mais elegível para novos ingressos. Consulte a Diretoria.',
 COURSE_IDENTIFICATION_MISMATCH:'O código de identificação acadêmica informado não corresponde ao curso selecionado.',
 COURSE_AMBIGUOUS:'Mais de uma instituição corresponde a este código de identificação acadêmica. Confirme o curso correto.',
 RGA_FORMAT_INVALID:'Formato de código de identificação acadêmica inválido para o curso selecionado.',
 GEO_LOCALITY_INVALID:'Confira a localidade selecionada no seletor de naturalidade.',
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

export function enrollmentProfile(entries,previous={},communications=false){
 const profile={},axes=[],declined=[];
 let birthplaceJson='',subdivisionName='';
 for(const [key,value]of entries){
  if(key==='optionalCommunications'||key==='imageChoice'||key==='interestAxesAvailable')continue;
  if(key==='interestAxisIds'){axes.push(String(value));continue;}
  if(COMPLEMENTARY_MAP[key]){if(value)declined.push(COMPLEMENTARY_MAP[key]);continue;}
  if(key==='birthplaceJson'){birthplaceJson=String(value||'').trim();continue;}
  if(key==='subdivisionName'){subdivisionName=String(value||'').trim();continue;}
  profile[key]=String(value??'').trim();
 }
 profile.countryCode=(profile.countryCode||'').toUpperCase();
 if(profile.countryCode&&profile.countryCode!=='BR')profile.stateCode='';
 if(['countryCode','stateCode','city'].some(k=>profile[k]!==String(previous?.[k]||'')))profile.municipalityCode='';
 if(birthplaceJson&&!declined.includes('birthplace')){
  try{
   const parsed=JSON.parse(birthplaceJson);
   if(parsed&&typeof parsed==='object'&&parsed.countryCode){
    profile.birthplace={...parsed,...(subdivisionName&&!parsed.subdivisionName?{subdivisionName}:{})};
    profile.countryCode=String(parsed.countryCode||'').toUpperCase();
    profile.stateCode=String(parsed.stateCode||'').toUpperCase();
    profile.city=String(parsed.municipalityName||'');
    profile.municipalityCode=String(parsed.municipalityCode||'');
   }
  }catch{}
 }
 if(declined.includes('sex'))profile.sex='';
 if(declined.includes('birthDate'))profile.birthDate='';
 if(declined.includes('birthplace')){
  profile.countryCode='';profile.stateCode='';profile.city='';profile.municipalityCode='';profile.birthplace=null;
 }
 if(declined.length>0||Array.isArray(previous?.declinedComplementary))profile.declinedComplementary=[...new Set(declined)];
 if(entries.some(([k])=>k==='interestAxesAvailable'))profile.interestAxisIds=axes;
 profile.optionalCommunications=Boolean(communications);
 return profile;
}

export function enrollmentFieldErrors(p,today=new Date().toLocaleDateString('en-CA',{timeZone:'America/Cuiaba'})){
 const errors={};
 if(p.cpf){const n=p.cpf.replace(/[.\s-]/g,'');const digit=(size)=>{let sum=0;for(let i=0;i<size;i++)sum+=Number(n[i])*(size+1-i);const rest=(sum*10)%11;return rest===10?0:rest;};if(!/^\d{11}$/.test(n)||/^(\d)\1{10}$/.test(n)||digit(9)!==Number(n[9])||digit(10)!==Number(n[10]))errors.cpf='Informe um CPF válido.';}
 if(p.birthDate&&(!/^\d{4}-\d{2}-\d{2}$/.test(p.birthDate)||!Number.isFinite(Date.parse(p.birthDate))||new Date(p.birthDate).toISOString().slice(0,10)!==p.birthDate||p.birthDate<'1900-01-01'||p.birthDate>today))errors.birthDate='Confira a data de nascimento.';
 if(p.countryCode&&!/^[A-Z]{2}$/.test(p.countryCode))errors.countryCode='Use o código de duas letras do país, como BR.';
 if(p.stateCode){
  const cc=String(p.countryCode||'').toUpperCase();
  const isBr=cc==='BR'||(!cc&&!/^[A-Z]{2}-[A-Z0-9]{1,6}$/.test(p.stateCode));
  if(isBr&&!states.includes(p.stateCode))errors.stateCode='Selecione um estado válido.';
  else if(!isBr&&!/^[A-Z0-9-]{1,16}$/.test(p.stateCode))errors.stateCode='Selecione uma divisão administrativa válida.';
 }
 if(p.entrySemester&&!/^\d{4}\/[12]$/.test(p.entrySemester))errors.entrySemester='Use o formato AAAA/1 ou AAAA/2.';
 for(const key of ['lattes','linkedin','photoUrl'])if(p[key]&&!/^https:\/\/[^\s/@]+(?:\/[^\s]*)?$/.test(p[key]))errors[key]='Informe um link HTTPS válido.';
 if(p.instagram&&!/^@?[a-zA-Z0-9._]{1,30}$/.test(p.instagram))errors.instagram='Informe o nome do perfil no Instagram.';
 if(p.orcid&&!/^\d{4}-\d{4}-\d{4}-[\dX]{4}$/.test(p.orcid))errors.orcid='Use o formato 0000-0000-0000-0000.';
 return errors;
}

export function enrollmentHtml(v){
 if(v.terminal){const messages={DECLINED:'Seu convite foi recusado. Nenhum vínculo foi ativado.',CANCELLED:'O convite foi cancelado pela administração. Consulte a Diretoria.',EXPIRED:'O prazo deste convite expirou. Solicite o reenvio à Diretoria.',COMPLETED:'Seu cadastro foi concluído e o vínculo foi ativado.'};return '<h2>Situação do ingresso</h2><p>'+esc(messages[v.status]||'Convite indisponível.')+'</p>'+(v.status==='COMPLETED'?'<button class="primary-button" data-enrollment-enter>Entrar no Portal</button>':'');}
 const req='<span class="enrollment-required-mark" aria-hidden="true">*</span>';
 const field=(name,label,type='text',required=false,valOverride)=> `<label><span>${esc(label)}${required?req:''}</span><input name="${name}" type="${type}" value="${esc(valOverride!==undefined?valOverride:(v.profile[name]||''))}" ${name==='birthDate'?'max="'+new Date().toISOString().slice(0,10)+'"':''} ${required?'required':''}><small data-field-error="${name}"></small></label>`;
 const terms=(v.norms||[]).map(n=>`<li><a href="${/^https:\/\//.test(n.pdfUrl)?esc(n.pdfUrl):'#'}" target="_blank" rel="noopener noreferrer">${esc(n.label)} — ${esc(n.version)}</a></li>`).join('');
 const derivedEntry=v.entrySemester?`${v.entrySemester.year}/${v.entrySemester.semester}`:'';
 const acadIdLabel=v.academicIdLabel||v.rgaIdentification?.academicIdLabel||'Código de identificação acadêmica';
 const summary=`<h2>Ingresso no GEAPA</h2><dl class="summary-grid">${v.registration.givenNames?`<dt>Nome(s)</dt><dd>${esc(v.registration.givenNames)}</dd>${Object.hasOwn(v.registration,'familyNames')?`<dt>Sobrenome(s)</dt><dd>${esc(v.registration.familyNames||'Não possui (monônimo)')}</dd>`:''}`:''}<dt>Nome completo</dt><dd>${esc(v.registration.fullName)}</dd><dt>E-mail</dt><dd>${esc(v.registration.email)}</dd><dt>${esc(acadIdLabel)}</dt><dd>${esc(v.registration.rga)}</dd><dt>Categoria de ingresso</dt><dd>${esc(({MEMBRO_INGRESSANTE:'Membro ingressante',MEMBRO_EFETIVO:'Membro efetivo'})[v.membershipType]||'Ainda não definida')}</dd>${derivedEntry?`<dt>Semestre de entrada na universidade</dt><dd>${esc(derivedEntry)}</dd>`:''}<dt>Telefone/WhatsApp</dt><dd>${esc(v.registration.phone)}</dd></dl><p>Confira os dados. Se houver erro na identificação, solicite a correção à Diretoria.</p><p>Convite disponível até ${esc(date(v.expiresAt))}.</p>`;
 const course=v.courses?.find(c=>c.id===v.profile?.courseId);
 const courseLabel=c=>[c.name,c.institution,c.campus].filter(Boolean).join(' · ');
 const academic=(course&&(v.courseConfirmed||v.courses.length===1)?'<p>'+esc(courseLabel(course))+'</p>':
  `<label><span>Curso${req}</span><select name="courseId" required><option value="">Selecione</option>${(v.courses||[]).map(c=>`<option value="${esc(c.id)}" ${v.profile.courseId===c.id?'selected':''}>${esc(courseLabel(c))}</option>`).join('')}</select><small data-field-error="courseId"></small></label>`)
  +(v.profile?.entrySemester||derivedEntry?'':field('entrySemester','Semestre de ingresso na graduação (AAAA/1 ou AAAA/2)','text',false,v.profile?.entrySemester||derivedEntry));
 const footer='<div class="enrollment-status-banner" role="status" aria-live="polite" data-enrollment-feedback data-enrollment-state=""></div><div class="profile-form-actions" data-enrollment-recovery-actions hidden><button type="button" class="secondary-button" data-enrollment-recover>Verificar confirmação</button></div>';
 if(v.status==='INVITED')return summary+'<p>O aceite permite completar seu cadastro. O vínculo será ativado após a conclusão.</p><div class="profile-form-actions"><button class="primary-button" data-enrollment-action="ACCEPT">Aceitar convite</button><button class="secondary-button" data-enrollment-decline>Recusar convite</button></div><div data-decline-confirm hidden><p>Confirma a recusa do convite? Seu vínculo não será ativado.</p><button class="secondary-button" data-enrollment-action="DECLINE">Confirmar recusa</button><button class="secondary-button" data-decline-back>Voltar</button></div>'+footer;
 const imageStateLabels={GRANTED:'Autorizado',DECLINED:'Não autorizado',REVOKED:'Revogado'};
 const imageCurrent=imageStateLabels[v.imageManifestation?.state]||'Não informada';
 const normCurrent=Boolean(v.normAcknowledgementCurrent??v.normAcknowledgement);
 const declined=new Set(Array.isArray(v.profile?.declinedComplementary)?v.profile.declinedComplementary:[]);
 const sexVal=v.profile?.sex||'';
 return summary+`<p>${v.missing.length?'Pendências: '+esc(v.missing.map(k=>labels[k]||k).join(', '))+'.':'Dados essenciais preenchidos.'} Preencha os dados, revise as declarações e conclua em uma única etapa.</p>
 <p class="enrollment-legend">Campos com <span class="enrollment-required-mark" aria-hidden="true">*</span> e a ciência das normas são obrigatórios para ingresso.</p>
 ${v.courseEligibilityBlocked?'<p class="geapa-detail-note" role="alert">O curso vinculado não está elegível para novos ingressos no catálogo atual. Consulte a Diretoria.</p>':''}
 <form data-enrollment-form novalidate>
 <section class="member-registration-section"><h3>1. Identificação civil</h3><div class="member-registration-grid">${field('cpf','CPF','text',true)}</div></section>
 <section class="member-registration-section"><h3>2. Dados acadêmicos</h3>${academic}</section>
 <section class="member-registration-section"><h3>3. Dados complementares e naturalidade</h3>
 <p class="section-note">Finalidade institucional: caracterização demográfica, etária e geográfica do GEAPA e relatórios estatísticos agregados. Caso prefira, você pode optar por não informar sem qualquer impedimento ao ingresso.</p>
 <div class="member-registration-grid">
 <div>${field('birthDate','Data de nascimento','date',false)}<label class="member-registration-check"><input type="checkbox" name="declineBirthDate" value="true" ${declined.has('birthDate')?'checked':''}><span>Prefiro não informar data de nascimento</span></label></div>
 <div><label><span>Sexo</span><select name="sex"><option value="">Não informado</option>${['Feminino','Masculino','Outro'].map(opt=>`<option value="${opt}" ${sexVal===opt?'selected':''}>${opt}</option>`).join('')}</select></label><label class="member-registration-check"><input type="checkbox" name="declineSex" value="true" ${declined.has('sex')?'checked':''}><span>Prefiro não informar sexo</span></label></div>
 </div>
 <div data-geo-picker-root>
 <div class="member-registration-grid">
 ${field('countryCode','País de naturalidade (código ISO, ex: BR)','text',false)}
 <label data-origin-state><span>Estado de naturalidade (UF)</span><select name="stateCode"><option value="">Selecione</option>${states.map(s=>`<option value="${s}" ${v.profile.stateCode===s?'selected':''}>${s}</option>`).join('')}</select><small data-field-error="stateCode"></small></label>
 ${field('city','Cidade/Município de naturalidade','text',false)}
 </div>
 </div>
 <label class="member-registration-check"><input type="checkbox" name="declineBirthplace" value="true" ${declined.has('birthplace')?'checked':''}><span>Prefiro não informar naturalidade</span></label>
 </section>
 <section class="member-registration-section"><details><summary>4. Dados opcionais e perfil acadêmico</summary><div class="member-registration-grid">${field('socialName','Nome social (autodeclarado, opcional)')}${field('nickname','Apelido (opcional)')}${v.profile.displayName&&!v.profile.nickname?field('displayName','Nome de preferência (legado)'):''}${field('instagram','Instagram')}${field('lattes','Currículo Lattes','url')}${field('orcid','ORCID')}${field('linkedin','LinkedIn','url')}${field('photoUrl','Link da foto de perfil','url')}</div><label><span>Biografia acadêmica (opcional)</span><textarea name="academicBio" maxlength="3000">${esc(v.profile.academicBio)}</textarea></label><label><span>Histórico de atividades acadêmicas anteriores (opcional)</span><textarea name="academicHistory" maxlength="3000">${esc(v.profile.academicHistory||'')}</textarea></label><label class="member-registration-check"><input name="optionalCommunications" type="checkbox" ${v.profile.optionalCommunications===true?'checked':''}><span>Desejo receber comunicações não essenciais (opcional)</span></label><p>A foto de perfil e as preferências de comunicação são independentes da autorização de imagem.</p></details>
 ${v.interestAxes?.length?`<fieldset><legend>Eixos temáticos de interesse — opcional</legend><input type="hidden" name="interestAxesAvailable" value="true">${v.interestAxes.map(axis=>`<label class="member-registration-check"><input type="checkbox" name="interestAxisIds" value="${esc(axis.id)}" ${(v.profile.interestAxisIds||[]).includes(axis.id)?'checked':''}><span>${esc(axis.name)}</span></label>`).join('')}</fieldset>`:''}</section>
 <section class="member-registration-section"><h3>5. Ciência das normas institucionais — obrigatório</h3>${v.termsUnavailable?'<p>As versões vigentes estão indisponíveis no momento. Você pode salvar um rascunho e voltar para concluir.</p>':`<ul>${terms}</ul>${normCurrent?`<p class="member-registration-progress" data-norm-registered>Ciência das normas vigentes já registrada${v.normAcknowledgement?.at?' em '+esc(date(v.normAcknowledgement.at)):''}.</p>`:`${v.normAcknowledgement?'<p>As normas institucionais vigentes foram atualizadas desde sua ciência anterior em '+esc(date(v.normAcknowledgement.at))+'. Registre nova ciência para concluir.</p>':''}<label class="member-registration-check"><input type="checkbox" data-norm-ack><span>${esc(v.acknowledgement)}</span></label><small data-field-error="normAck"></small>`}`}</section>
 ${v.imageTerm?`<section class="member-registration-section"><h3>6. Uso de imagem, voz e nome — opcional</h3><p>${esc(v.imageTerm.text)}</p><p>Finalidade: ${esc(v.imageTerm.purpose)}</p><p>Esta manifestação é opcional e independente da ciência das normas. Recusar ou revogar não impede seu ingresso.</p><p>Manifestação atual: <strong>${esc(imageCurrent)}</strong></p><fieldset class="member-registration-modalities"><legend>Escolha opcional sobre uso de imagem</legend><label class="member-registration-modality"><input type="radio" name="imageChoice" value="GRANTED"><span class="member-registration-modality-title">Autorizo expressamente o uso descrito acima</span><span class="member-registration-modality-desc">Sua permissão para divulgação institucional nas finalidades informadas.</span></label><label class="member-registration-modality"><input type="radio" name="imageChoice" value="DECLINED"><span class="member-registration-modality-title">Não autorizo o uso de imagem, voz e nome</span><span class="member-registration-modality-desc">Você ingressa normalmente sem conceder autorização de imagem.</span></label>${v.imageManifestation?.state==='GRANTED'?'<label class="member-registration-modality"><input type="radio" name="imageChoice" value="REVOKED"><span class="member-registration-modality-title">Revogar autorização concedida anteriormente</span></label>':''}</fieldset></section>`:''}
 ${v.admissionApprovalPending?'<p role="status">Você pode salvar seu rascunho. A confirmação definitiva do ingresso aguarda análise institucional.</p>':`<p class="enrollment-submit-hint">Ao concluir, seus dados, a ciência das normas e suas manifestações serão registrados em uma única etapa.</p>`}
 <div class="profile-form-actions"><button type="button" class="primary-button" data-enrollment-action="COMPLETE" data-enrollment-submit-all ${v.termsUnavailable||v.admissionApprovalPending?'disabled':''}>Concluir cadastro e confirmar ingresso</button><button type="submit" class="secondary-button" data-enrollment-save-draft>Salvar rascunho</button><button type="button" class="secondary-button" data-enrollment-reload>Atualizar situação</button></div></form>${footer}`;
}

export function createEnrollmentView({target,client,auth,onActivated}){
 let data=null,dirty=false,busy=false,serial=0,active=false,pendingAction=null,pendingFormSnapshot=null,geoHandle=null,lastDeclineBp=null;
 const clear=()=>{geoHandle?.destroy?.();geoHandle=null;lastDeclineBp=null;serial++;data=null;dirty=false;busy=false;active=false;pendingAction=null;pendingFormSnapshot=null;target.replaceChildren();};
 const setStatus=(state,message,showRecover=false)=>{
  const box=target.querySelector('[data-enrollment-feedback]');
  if(box){box.dataset.enrollmentState=state||'';box.textContent=message||'';}
  const recWrap=target.querySelector('[data-enrollment-recovery-actions]');
  if(recWrap)recWrap.hidden=!showRecover;
 };
 const feedback=message=>setStatus('',message,false);
 function mountGeo(draftBirthplace=null){
  geoHandle?.destroy?.();geoHandle=null;
  const form=target.querySelector('[data-enrollment-form]');
  const root=target.querySelector('[data-geo-picker-root]');
  const picker=globalThis.PortalGeoPicker;
  if(!form||!root||!picker?.mountGeoPicker||data?.terminal||data?.status==='INVITED')return;
  const declineEl=form.elements.declineBirthplace;
  const initial=draftBirthplace||data.profile?.birthplace||{
   countryCode:data.profile?.countryCode||'BR',
   stateCode:data.profile?.stateCode||null,
   municipalityCode:data.profile?.municipalityCode||null,
   municipalityName:data.profile?.city||null
  };
  void picker.mountGeoPicker(root,{
   initial,
   disabled:Boolean(declineEl?.checked),
   onChange:()=>{dirty=true;}
  }).then(handle=>{
   if(!active||!target.contains(root)){handle.destroy();return;}
   geoHandle=handle;
   if(draftBirthplace)dirty=true;
  }).catch(()=>{});
 }
 function render(draftBirthplace=null){geoHandle?.destroy?.();geoHandle=null;lastDeclineBp=null;target.innerHTML=enrollmentHtml(data);dirty=false;adaptOrigin();mountGeo(draftBirthplace);}
 function profileChanged(next,prev){
  for(const k of Object.keys(next||{})){
   if(k==='municipalityCode')continue;
   if(k==='birthplace'){if(JSON.stringify(next?.[k]||null)!==JSON.stringify(prev?.[k]||null))return true;continue;}
   if(k==='declinedComplementary'){if([...(next?.[k]||[])].join('\u0000')!==[...(prev?.[k]||[])].join('\u0000'))return true;continue;}
   if(k==='interestAxisIds'){if([...(next?.interestAxisIds||[])].join('\u0000')!==[...(prev?.interestAxisIds||[])].join('\u0000'))return true;continue;}
   if(k==='optionalCommunications'){if(Boolean(next?.[k])!==Boolean(prev?.[k]))return true;continue;}
   if(String(next?.[k]??'')!==String(prev?.[k]??''))return true;
  }
  return false;
 }
 function captureFormDraft(){
  const form=target.querySelector('[data-enrollment-form]');
  if(!form||!dirty)return null;
  let birthplace=null;
  if(geoHandle)birthplace=geoHandle.getValue();
  else if(form.elements.birthplaceJson?.value){try{birthplace=JSON.parse(form.elements.birthplaceJson.value);}catch{}}
  return {
   values:Object.fromEntries([...form.elements].filter(el=>el.name&&el.type!=='checkbox'&&el.type!=='radio'&&el.type!=='hidden').map(el=>[el.name,el.value])),
   declinedComplementary:Object.keys(COMPLEMENTARY_MAP).filter(k=>Boolean(form.elements[k]?.checked)).map(k=>COMPLEMENTARY_MAP[k]),
   birthplace,
   optionalCommunications:Boolean(form.elements.optionalCommunications?.checked),
   interestAxisIds:[...form.querySelectorAll('input[name="interestAxisIds"]:checked')].map(el=>el.value),
   normAck:Boolean(target.querySelector('[data-norm-ack]')?.checked),
   imageChoice:target.querySelector('input[name="imageChoice"]:checked')?.value||''
  };
 }
 function restoreSelections({normAck,imageChoice}){
  const normEl=target.querySelector('[data-norm-ack]');if(normEl&&normAck){normEl.checked=true;dirty=true;}
  if(imageChoice){const radio=target.querySelector(`input[name="imageChoice"][value="${imageChoice}"]`);if(radio){radio.checked=true;dirty=true;}}
 }
 function restoreFormDraft(draft){
  if(!draft)return;
  const form=target.querySelector('[data-enrollment-form]');
  if(!form)return;
  for(const [name,val]of Object.entries(draft.values||{})){
   const el=form.elements[name];
   if(el&&typeof el.value==='string')el.value=val;
  }
  const declinedSet=new Set(draft.declinedComplementary||[]);
  for(const [name,compKey] of Object.entries(COMPLEMENTARY_MAP)){
   if(form.elements[name])form.elements[name].checked=declinedSet.has(compKey);
  }
  if(draft.birthplace&&geoHandle)void geoHandle.setValue(draft.birthplace);
  if(form.elements.optionalCommunications)form.elements.optionalCommunications.checked=draft.optionalCommunications;
  const axes=new Set(draft.interestAxisIds||[]);
  form.querySelectorAll('input[name="interestAxisIds"]').forEach(el=>{el.checked=axes.has(el.value);});
  restoreSelections(draft);
  dirty=true;adaptOrigin();
 }
 function adaptOrigin(){
  const form=target.querySelector('form');if(!form)return;
  const state=form.querySelector('[data-origin-state]');
  if(state&&form.elements.countryCode)state.hidden=!!form.elements.countryCode.value.trim()&&form.elements.countryCode.value.trim().toUpperCase()!=='BR';
  for(const [chkName,targetNames] of [['declineSex',['sex']],['declineBirthDate',['birthDate']],['declineBirthplace',['countryCode','stateCode','city']]]){
   const chk=form.elements[chkName];
   if(chk){
    for(const tName of targetNames){if(form.elements[tName])form.elements[tName].disabled=chk.checked;}
    if(chkName==='declineBirthplace'&&geoHandle&&lastDeclineBp!==chk.checked){
     lastDeclineBp=chk.checked;
     geoHandle.setDisabled(chk.checked);
    }
   }
  }
 }
 async function load(open=false,{preserveDraft=false}={}){
  const draft=preserveDraft?captureFormDraft():null;
  const ticket=auth.capture(),version=++serial;
  const answer=await (open?client.open():client.read());
  auth.assert(ticket);if(version!==serial)return false;
  if(!answer?.ok||!answer.data)throw {code:'SCHEMA_UNSUPPORTED'};
  data=answer.data;active=true;render(draft?.birthplace||null);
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
    const profileEq=(a,b)=>JSON.stringify({v:a?.values,o:a?.optionalCommunications,x:a?.interestAxisIds,d:a?.declinedComplementary,b:a?.birthplace??null})===JSON.stringify({v:b?.values,o:b?.optionalCommunications,x:b?.interestAxisIds,d:b?.declinedComplementary,b:b?.birthplace??null});
    const hasNewerEdits=Boolean(currentDraft)&&(actionKind!=='SAVE'||!pendingFormSnapshot||!profileEq(currentDraft,pendingFormSnapshot));
    pendingAction=null;pendingFormSnapshot=null;
    if(actionKind==='COMPLETE'){
     target.innerHTML='<h2 data-enrollment-state="COMPLETED">Cadastro concluído</h2><p>Seu cadastro foi concluído e o vínculo foi ativado.</p><button class="primary-button" data-enrollment-enter>Entrar no Portal</button>';
     data=null;await onActivated();return;
    }
    if(actionKind==='DECLINE'){
     target.innerHTML='<h2 data-enrollment-state="COMPLETED">Convite recusado</h2><p>Sua decisão foi registrada. Nenhum vínculo foi ativado.</p>';
     data=null;return;
    }
    const ok=await reloadInFlight({preserveDraft:hasNewerEdits});
    if(ok&&!hasNewerEdits&&currentDraft)restoreSelections({normAck:actionKind==='SAVE'&&currentDraft.normAck,imageChoice:actionKind!=='IMAGE'?currentDraft.imageChoice:''});
    setStatus('COMPLETED','Registro anterior confirmado e salvo.',false);return;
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
  if(kind==='COMPLETE'){return submitPipeline({finish:true});}
  const ticket=auth.capture();let version=serial;busy=true;target.querySelectorAll('button').forEach(b=>b.disabled=true);
  const reloadInFlight=opts=>{version=serial+1;return load(false,opts);};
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
   await reloadInFlight();setStatus('COMPLETED','Registro salvo.',false);
  }catch(error){
   if(version===serial){
    const code=normalizeCode(error);
    const state=classifyState(code);
    if(state==='PENDING_CONFIRMATION')pendingAction=kind;
    setStatus(state,errors[code]||('Não foi possível confirmar a operação ('+code+'). Os campos foram preservados.'),state==='PENDING_CONFIRMATION');
   }
  }
  finally{busy=false;if(version===serial)target.querySelectorAll('button').forEach(b=>b.disabled=b.dataset.enrollmentAction==='COMPLETE'&&!!(data?.termsUnavailable||data?.admissionApprovalPending));}
 }
 async function submitPipeline({finish}){
  if(busy||!data)return;
  if(finish&&data.admissionApprovalPending){setStatus('DEFINITIVE_ERROR',errors.ADMISSION_APPROVAL_REQUIRED,false);return;}
  if(finish&&data.termsUnavailable){setStatus('DEFINITIVE_ERROR',errors.NORM_ACKNOWLEDGEMENT_REQUIRED,false);return;}
  const form=target.querySelector('[data-enrollment-form]');if(!form)return;
  const profile=enrollmentProfile([...new FormData(form)],data.profile,Boolean(form.elements.optionalCommunications?.checked));
  const fieldErrs=enrollmentFieldErrors(profile);
  const normAlreadyAccepted=Boolean(data.normAcknowledgementCurrent??data.normAcknowledgement);
  const normAckEl=target.querySelector('[data-norm-ack]');
  const normChecked=Boolean(normAckEl?.checked);
  const imageChoice=target.querySelector('input[name="imageChoice"]:checked')?.value||'';
  if(finish){
   const reqKeys=new Set((data.missing||[]).filter(k=>ESSENTIAL_KEYS.has(k)));
   if(String(data.profile?.cpf??'').trim()||reqKeys.has('cpf')||(data.missing||[]).includes('cpf'))reqKeys.add('cpf');
   if(form.elements.courseId&&(String(data.profile?.courseId??'').trim()||(data.missing||[]).includes('courseId')))reqKeys.add('courseId');
   for(const k of reqKeys){
    if(!String(profile[k]??'').trim()&&!fieldErrs[k])fieldErrs[k]='Preencha este campo obrigatório.';
   }
   if(!profile.declinedComplementary?.includes('birthplace')&&profile.countryCode==='BR'&&!String(profile.stateCode??'').trim()&&!fieldErrs.stateCode){
    fieldErrs.stateCode='Selecione o estado (obrigatório quando país for BR).';
   }
  }
  const normMissing=finish&&!normAlreadyAccepted&&!normChecked;
  target.querySelectorAll('[data-field-error]').forEach(el=>{
   if(el.dataset.fieldError==='normAck'){el.textContent=normMissing?'Marque a ciência das normas institucionais.':'';return;}
   el.textContent=fieldErrs[el.dataset.fieldError]||'';
  });
  if(Object.keys(fieldErrs).length||normMissing){
   setStatus('DEFINITIVE_ERROR','Confira os campos e declarações indicados. Seus dados foram preservados.',false);
   const firstName=Object.keys(fieldErrs)[0];
   const focusEl=firstName?target.querySelector('[name="'+firstName+'"]'):normAckEl;
   const details=focusEl?.closest('details');if(details)details.open=true;
   focusEl?.focus();
   return;
  }
  const ticket=auth.capture();let version=serial;busy=true;target.querySelectorAll('button').forEach(b=>b.disabled=true);
  const reloadInFlight=opts=>{version=serial+1;return load(false,opts);};
  const reloadAfterStep=async stepKind=>{
   const ok=await reloadInFlight({preserveDraft:false});
   if(!ok||!data||version!==serial)return false;
   restoreSelections({normAck:stepKind==='SAVE'&&!normAlreadyAccepted&&normChecked,imageChoice:stepKind==='IMAGE'?'':imageChoice});
   return true;
  };
  let activeKind=finish?'COMPLETE':'SAVE',inSubmit=false;
  const runStep=async(kind,payload)=>{
   activeKind=kind;inSubmit=true;
   if(kind==='SAVE')pendingFormSnapshot=captureFormDraft();
   setStatus('SENDING',kind==='COMPLETE'?'Enviando confirmação de ingresso…':'Salvando alterações…',false);
   const answer=await client.submit(data.revision,kind,payload);auth.assert(ticket);if(version!==serial){inSubmit=false;return null;}
   if(answer.receipt?.state==='FAILED'){const code=answer.receipt.code||'VALIDATION_ERROR';throw {code:code==='DOMAIN_STATE_INVALID'?'INVALID_STATE_TRANSITION':code};}
   if(answer.receipt?.state!=='COMPLETED'){pendingAction=kind;setStatus('CONFIRMING','Confirmando processamento…',false);throw {code:'COMMAND_PENDING'};}
   inSubmit=false;pendingAction=null;pendingFormSnapshot=null;
   return answer;
  };
  setStatus('PREPARING','Preparando envio…',false);
  try{
   const needsSave=profileChanged(profile,data.profile);
   const needsAck=(finish||normChecked)&&!normAlreadyAccepted&&!data.termsUnavailable&&normChecked;
   const needsImage=Boolean(data.imageTerm&&imageChoice&&imageChoice!==(data.imageManifestation?.state||''));
   if(needsSave||(!finish&&!needsAck&&!needsImage)){
    const res=await runStep('SAVE',{profile});if(!res)return;
    if(!(await reloadAfterStep('SAVE')))return;
   }
   if(needsAck){
    const res=await runStep('ACKNOWLEDGE',{accepted:true,termVersion:data.normTermVersion,documents:(data.norms||[]).map(n=>({id:n.id,version:n.version}))});if(!res)return;
    if(!(await reloadAfterStep('ACKNOWLEDGE')))return;
   }
   if(needsImage){
    const res=await runStep('IMAGE',{choice:imageChoice,termVersion:data.imageTerm.version});if(!res)return;
    if(!(await reloadAfterStep('IMAGE')))return;
   }
   if(!finish){setStatus('COMPLETED','Rascunho salvo.',false);return;}
   const completeRes=await runStep('COMPLETE',{});if(!completeRes)return;
   target.innerHTML='<h2 data-enrollment-state="COMPLETED">Cadastro concluído</h2><p>Seu cadastro foi concluído e o vínculo foi ativado.</p><button class="primary-button" data-enrollment-enter>Entrar no Portal</button>';data=null;await onActivated();return;
  }catch(error){
   if(version===serial){
    const code=normalizeCode(error);
    const state=classifyState(code);
    if(!inSubmit){
     const uiState=state==='DEFINITIVE_ERROR'?'DEFINITIVE_ERROR':'RECOVERABLE_ERROR';
     setStatus(uiState,'Etapa registrada, mas não foi possível atualizar a tela ('+code+'). Clique em Atualizar situação antes de continuar.',false);
     return;
    }
    if(state==='PENDING_CONFIRMATION')pendingAction=activeKind;
    setStatus(state,errors[code]||('Não foi possível confirmar a operação ('+code+'). Os campos foram preservados.'),state==='PENDING_CONFIRMATION');
    if(activeKind==='COMPLETE'&&code==='VALIDATION_ERROR'){
     for(const name of (data?.missing||[]).filter(k=>ESSENTIAL_KEYS.has(k))){const el=target.querySelector('[data-field-error="'+name+'"]');if(el)el.textContent='Preencha este campo obrigatório.';}
    }
   }
  }finally{busy=false;if(version===serial)target.querySelectorAll('button').forEach(b=>b.disabled=b.dataset.enrollmentAction==='COMPLETE'&&!!(data?.termsUnavailable||data?.admissionApprovalPending));}
 }
 target.addEventListener('input',e=>{if(e.target.closest('form')){dirty=true;adaptOrigin();}});
 target.addEventListener('change',e=>{if(e.target.closest('form')||e.target.matches('[data-norm-ack],[name="imageChoice"]')){dirty=true;adaptOrigin();}});
 target.addEventListener('submit',e=>{const form=e.target.closest('[data-enrollment-form]');if(!form)return;e.preventDefault();void submitPipeline({finish:false});});
 target.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||busy)return;if(b.hasAttribute('data-enrollment-enter')){clear();void onActivated();return;}if(b.hasAttribute('data-enrollment-recover')){void verifyPending();return;}if(b.hasAttribute('data-decline-back')){target.querySelector('[data-decline-confirm]').hidden=true;return;}if(b.hasAttribute('data-enrollment-decline')){target.querySelector('[data-decline-confirm]').hidden=false;return;}if(b.hasAttribute('data-enrollment-reload')){void load(false,{preserveDraft:dirty}).catch(err=>{const code=normalizeCode(err);const state=classifyState(code);setStatus(state,errors[code]||'Não foi possível atualizar.',Boolean(pendingAction)&&(state==='PENDING_CONFIRMATION'||state==='RECOVERABLE_ERROR'));});return;}
  if(b.hasAttribute('data-enrollment-submit-all')||b.dataset.enrollmentAction==='COMPLETE'){void submitPipeline({finish:true});return;}
  const kind=b.dataset.enrollmentAction;
  if(kind)void action(kind,{});
 });
 return {open:()=>load(true),load:()=>load(false),verifyPending,clear,get active(){return active;},get busy(){return busy;}};
}
