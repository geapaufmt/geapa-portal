import {bindCorrections} from './profile-corrections.mjs';
import {DEFAULT_ACADEMIC_ID_LABEL,SEMESTER_REVIEW_STATUS_LABELS,resolveAcademicIdLabel} from '../services/profile-fields.mjs';
// Preserve the existing Meu perfil sections and Editar perfil / Salvar alterações
// interaction. Only the DTO and writer behind that flow are canonical.
const escape=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels={givenNames:'Nome(s)',cpf:'CPF',rga:DEFAULT_ACADEMIC_ID_LABEL,courseId:'Curso',entrySemester:'Semestre de ingresso acadêmico',phone:'Telefone/WhatsApp',contactEmail:'E-mail de contato',birthDate:'Data de nascimento',countryCode:'País de origem',stateCode:'UF de origem',city:'Cidade de origem',birthplace:'Naturalidade',sex:'Sexo'};
 const DECLINE_FIELDS={declineSex:'sex',declineBirthDate:'birthDate',declineBirthplace:'birthplace'};
function formatDate(v){const s=String(v||'').trim();const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s);return m?m[3]+'/'+m[2]+'/'+m[1]:s;}
function formatPhone(v){const s=String(v||'').trim();const m=/^\+55(\d{2})(\d{4,5})(\d{4})$/.exec(s.replace(/\s+/g,''));return m?'('+m[1]+') '+m[2]+'-'+m[3]:s;}
function item(label,value){const empty=value===null||value===undefined||String(value).trim()==='';return '<div class="summary-item"><dt>'+escape(label)+'</dt><dd>'+(empty?'<span class="geapa-empty-value">Não informado</span>':escape(value))+'</dd></div>';}
function linkItem(label,value,kind){const url=kind==='orcid'&&/^\d{4}-\d{4}-\d{4}-[\dX]{4}$/.test(value||'')?'https://orcid.org/'+value:value;return /^https:\/\/[^\s/@]+(?:\/[^\s]*)?$/.test(url||'')?'<div class="summary-item"><dt>'+escape(label)+'</dt><dd><a href="'+escape(url)+'" target="_blank" rel="noopener noreferrer">'+escape(value)+'</a></dd></div>':item(label,value);}
function profileStatusBadge(comp,legacyIncomplete){
 const ds=globalThis.PortalDesign;
 if(comp?.status==='ESSENTIAL_PENDING'||(!comp&&legacyIncomplete))return ds?.statusBadge?ds.statusBadge('Pendências essenciais','pending'):'<span class="geapa-badge geapa-badge--pending">Pendências essenciais</span>';
 if(comp?.status==='VALID_COMPLEMENTARY_PENDING')return ds?.statusBadge?ds.statusBadge('Cadastro válido (complementares pendentes)','info'):'<span class="geapa-badge geapa-badge--pending">Cadastro válido</span>';
 return ds?.statusBadge?ds.statusBadge('Cadastro completo','completed'):'<span class="geapa-badge geapa-badge--completed">Cadastro completo</span>';
}
function formatNaturalness(d,f){
 if(d?.naturalness?.label)return d.naturalness.label;
 const bp=f?.birthplace;
 if(bp&&typeof bp==='object'){
  const parts=[bp.municipalityName,bp.stateCode||bp.subdivisionName,bp.countryCode&&bp.countryCode!=='BR'?bp.countryCode:''].filter(Boolean);
  if(parts.length)return parts.join(' · ');
 }
 return [f?.city||f?.birthCity,f?.stateCode,f?.countryCode&&f.countryCode!=='BR'?f.countryCode:''].filter(Boolean).join(' · ');
}
function completenessBannerHtml(d,canEdit){
 const comp=d.completeness;
 const acadLbl=resolveAcademicIdLabel(d);
 const formatList=arr=>(arr||[]).map(k=>k==='rga'?acadLbl:(labels[k]||k)).join(', ');
 const editBtn=canEdit?'<div class="profile-form-actions"><button class="secondary-button compact-button" type="button" data-profile-edit>Atualizar dados</button></div>':'';
 if(comp&&typeof comp==='object'){
  if(comp.status==='ESSENTIAL_PENDING'){
   return '<div class="geapa-completeness-banner" data-completeness-status="ESSENTIAL_PENDING" role="status"><strong>Cadastro com pendências essenciais</strong><p>Campos essenciais pendentes: '+escape(formatList(comp.essentialMissing))+'.'+(comp.complementaryMissing?.length?' Dados complementares pendentes: '+escape(formatList(comp.complementaryMissing))+'.':'')+'</p>'+editBtn+'</div>';
  }
  if(comp.status==='VALID_COMPLEMENTARY_PENDING'){
   return '<div class="geapa-completeness-banner" data-completeness-status="VALID_COMPLEMENTARY_PENDING" role="status"><strong>Cadastro válido (dados complementares pendentes)</strong><p>Dados complementares usados apenas para estatísticas e relatórios institucionais: '+escape(formatList(comp.complementaryMissing))+'. Caso prefira, você pode optar por não informar.</p>'+editBtn+'</div>';
  }
  return '<div class="geapa-completeness-banner" data-completeness-status="COMPLETE" role="status"><strong>Cadastro completo</strong><p>Todas as informações essenciais e complementares aplicáveis estão regulares. Campos facultativos não reduzem sua completude.</p></div>';
 }
 const incomplete=Array.isArray(d.missing)&&d.missing.length>0;
 return incomplete
  ?'<div class="geapa-completeness-banner" data-completeness-status="ESSENTIAL_PENDING" role="status"><strong>Pendências cadastrais identificadas</strong><p>Campos pendentes: '+escape(formatList(d.missing))+'.</p></div>'
  :'<div class="geapa-completeness-banner" data-completeness-status="COMPLETE" role="status"><strong>Cadastro completo</strong><p>Nenhuma pendência nos campos conferidos.</p></div>';
}
export function renderProfile(v){
 const d=v.profileDetails,f=d?.fields||{};
 if(!d)return '<div class="member-header"><p class="simulation-title">'+escape(v.everydayName||v.nickname||v.preferredName||v.displayLabel)+'</p>'+(v.institutionalCode?'<p class="member-subtitle">Código GEAPA: '+escape(v.institutionalCode)+'</p>':'')+'</div><p class="section-note">Os dados cadastrais detalhados ainda não estão disponíveis. Atualize o acesso para consultar novamente.</p>';
 const incomplete=d.missing.length>0;
 const comp=d.completeness||null;
 const declined=new Set(Array.isArray(d.declinedComplementary)?d.declinedComplementary:(Array.isArray(f.declinedComplementary)?f.declinedComplementary:[]));
 const purgedIds=new Set(Array.isArray(d.purgedIdentifiers)?d.purgedIdentifiers:[]);
 const acadIdLabel=resolveAcademicIdLabel(d);
 const acadSem=d.academicSemester&&typeof d.academicSemester==='object'?d.academicSemester:null;
 const cpfDisplay=d.cpf||(purgedIds.has('CPF')?'Descartado (RET-03)':null);
 const rgaDisplay=d.rga||(purgedIds.has('RGA')?'Descartado (RET-03)':null);
 const isEgress=typeof document!=='undefined'&&document.getElementById('estado-acesso')?.dataset?.accessState==='egresso';
 const canEdit=Array.isArray(d.editableFields)&&d.editableFields.length>0;
 const banner=completenessBannerHtml(d,canEdit);
 const phoneStatus=f.phoneConfirmationStatus||'';
 const canConfirmPhone=phoneStatus==='HISTORICAL_UNCONFIRMED'&&Boolean(f.phone)&&d.editableFields.includes('phoneConfirmationStatus');
 const phoneConfirmCard=canConfirmPhone?'<div class="geapa-phone-confirm-card" role="status"><div><strong>Confirme seu número recuperado do cadastro histórico</strong><p class="section-note">Verifique se o telefone '+escape(formatPhone(f.phone))+' continua atual ou edite-o no perfil.</p></div><button type="button" class="primary-button compact-button" data-phone-confirm-oneclick>Confirmar número</button></div>':'';
 const phoneBadge=f.phone?(phoneStatus==='CONFIRMED'?'Confirmado':phoneStatus==='HISTORICAL_UNCONFIRMED'?'Aguardando confirmação':'Informado'):'';
 const naturalLabel=declined.has('birthplace')?'Optou por não informar':(formatNaturalness(d,f)||'');
 const sexDisplay=declined.has('sex')?'Optou por não informar':(f.sex||'');
 const birthDisplay=declined.has('birthDate')?'Optou por não informar':formatDate(f.birthDate);
 const entrySemester=f.entrySemester||d.derivedEntrySemester||'';
 const semReviewLabel=acadSem?(SEMESTER_REVIEW_STATUS_LABELS[acadSem.reviewStatus]||acadSem.reviewStatus):'';
 const semReviewBadge=acadSem&&acadSem.reviewStatus!=='NONE'?(globalThis.PortalDesign?.statusBadge?globalThis.PortalDesign.statusBadge(semReviewLabel,acadSem.reviewStatus==='APPROVED_OVERRIDE'?'completed':acadSem.reviewStatus==='PENDING_CONTESTATION'?'pending':'info'):semReviewLabel):'';
 const contestSemBtn=(!isEgress&&!acadSem?.hasPendingContestation)?'<div class="profile-form-actions"><button type="button" class="secondary-button compact-button" data-profile-correction="academicSemester">Contestar semestre</button></div>':'';
 const academicPeriodBlock=acadSem
  ?item('Semestre acadêmico atual',acadSem.applicableSemesterLabel||'Base insuficiente — conferência recomendada')
   +item('Período letivo de referência',acadSem.referencePeriod||'Não disponível')
   +item('Origem do cálculo',acadSem.originLabel||'Não disponível')
   +(semReviewBadge?'<div class="summary-item"><dt>Situação da revisão</dt><dd>'+semReviewBadge+'</dd></div>':'')
  :'';
 const academicNotice=acadSem?'<p class="section-note">'+escape(acadSem.electoralSufficiencyNote||'Estimativa ou progressão cadastral não comprova matrícula regular; a suficiência eleitoral depende do critério admitido pela Diretoria (Regimento Interno, art. 28, § 8º).')+'</p>':'';
 const subtitleText=isEgress?'Consulta cadastral (Egresso) · Privacidade, comunicações e dados em Configurações':'Dados cadastrais e solicitações de correção';
 return '<div class="member-header"><div><p class="geapa-eyebrow">Perfil pessoal</p><p class="simulation-title">'+escape(v.everydayName||v.socialName||f.nickname||f.preferredName||v.displayLabel)+'</p><p class="member-subtitle">'+escape([v.fullName||v.displayLabel,v.institutionalCode,subtitleText].filter(Boolean).join(' · '))+'</p></div><div class="profile-header-actions">'+profileStatusBadge(comp,incomplete)+(canEdit?'<button class="primary-button compact-button" type="button" data-profile-edit>Editar perfil</button>':'')+'</div></div><div id="profile-persistent-feedback" class="portal-feedback-slot" role="status" hidden></div>'+banner+phoneConfirmCard+
 '<div class="geapa-profile-sections">'+
 '<section class="geapa-profile-card"><h3 class="profile-section-title">Identificação</h3><dl class="summary-grid">'+(v.givenNames?item('Nome(s)',v.givenNames)+(Object.hasOwn(v,'familyNames')?item('Sobrenome(s)',v.familyNames||'Não possui (monônimo)'):''):'')+item('Nome completo',v.fullName||v.displayLabel)+(v.socialName||f.socialName?item('Nome social',v.socialName||f.socialName):'')+item('Apelido',f.nickname||'Não informado')+(f.preferredName?item('Nome de preferência (legado)',f.preferredName):'')+item('Código GEAPA',v.institutionalCode||'Aguardando atribuição institucional')+item('CPF',cpfDisplay)+'</dl></section>'+
 '<section class="geapa-profile-card"><h3 class="profile-section-title">Informações acadêmicas</h3><dl class="summary-grid">'+item(acadIdLabel,rgaDisplay)+item('Instituição de ensino',d.courseInstitution||'Não informado')+item('Campus',d.courseCampus||'Não informado')+item('Curso',d.courseLabel)+item('Semestre de ingresso acadêmico',entrySemester)+academicPeriodBlock+(f.academicReference?item('Referência acadêmica',f.academicReference):'')+'</dl>'+academicNotice+contestSemBtn+'</section>'+
 '<section class="geapa-profile-card"><h3 class="profile-section-title">Contato</h3><dl class="summary-grid">'+item('E-mail de contato',f.contactEmail)+item('Telefone/WhatsApp',f.phone?formatPhone(f.phone)+(phoneBadge?' ('+phoneBadge+')':''):'')+'</dl><p class="section-note">Alterar o e-mail de contato não modifica sua conta Google usada para acessar o Portal.</p></section>'+
 '<section class="geapa-profile-card"><h3 class="profile-section-title">Dados demográficos e naturalidade</h3><p class="section-note">Finalidade: caracterização demográfica e estatísticas institucionais. Campos complementares podem ser dispensados sem prejuízo.</p><dl class="summary-grid">'+item('Sexo',sexDisplay)+item('Data de nascimento',birthDisplay)+item('Naturalidade',naturalLabel)+'</dl></section>'+
 '<section class="geapa-profile-card"><h3 class="profile-section-title">Perfil acadêmico e profissional</h3><p class="section-note">Links e descrições opcionais. A divulgação pública depende de autorização específica.</p><dl class="summary-grid">'+item('Instagram',f.instagram)+[['Currículo Lattes','lattes'],['LinkedIn','linkedin'],['ORCID','orcid'],['Site pessoal','website'],['Foto de perfil','photoUrl']].map(([n,k])=>linkItem(n,f[k],k)).join('')+item('Biografia acadêmica',f.academicBio)+item('Histórico de atividades acadêmicas',f.academicHistory)+'</dl></section>'+
 '<section class="geapa-profile-card"><h3 class="profile-section-title">Interesses temáticos</h3><dl class="summary-grid">'+item('Eixos temáticos de interesse',Array.isArray(f.interestAxisIds)&&f.interestAxisIds.length?f.interestAxisIds.length+' selecionado(s)':'Nenhum selecionado')+'</dl></section>'+
 '<section class="geapa-profile-card" data-profile-settings-shortcuts><h3 class="profile-section-title">Configurações da conta e privacidade</h3><p class="section-note">Preferências de comunicações, visibilidade pública, exportação e solicitações LGPD e histórico de manifestações documentais ficam centralizados em Configurações.</p><div class="profile-form-actions"><button type="button" class="secondary-button compact-button" data-route-target="configuracoes/notificacoes">Notificações e comunicações</button><button type="button" class="secondary-button compact-button" data-route-target="configuracoes/privacidade">Privacidade e visibilidade</button><button type="button" class="secondary-button compact-button" data-route-target="configuracoes/meus-dados">Meus dados</button><button type="button" class="secondary-button compact-button" data-route-target="configuracoes/documentos-autorizacoes">Documentos e autorizações</button></div></section>'+
 '</div>';
}
const inputs=[['socialName','Nome social (autodeclarado, opcional)','text',180],['nickname','Apelido (opcional)','text',80],['preferredName','Nome de preferência (legado)','text',120],['contactEmail','E-mail de contato','email',180],['phone','Telefone/WhatsApp','tel',20],['instagram','Instagram','text',30],['lattes','Currículo Lattes','url',2000],['linkedin','LinkedIn','url',2000],['orcid','ORCID','text',19],['website','Site pessoal','url',2000],['photoUrl','Link da foto de perfil','url',2000]];
export function profileEditHtml(v){
 const d=v.profileDetails,f=d.fields,allowed=d.editableFields,hasLegacyPref=Boolean(typeof f.preferredName==='string'&&f.preferredName.trim());
 const declined=new Set(Array.isArray(d.declinedComplementary)?d.declinedComplementary:(Array.isArray(f.declinedComplementary)?f.declinedComplementary:[]));
 const hasAuthHint=typeof v.authEmail==='string'&&v.authEmail.includes('@');
 const baseFields=inputs.filter(([k])=>allowed.includes(k)&&(k!=='preferredName'||hasLegacyPref)).map(([k,n,t,max])=>{
  const extra=k==='contactEmail'&&hasAuthHint?'<button type="button" class="secondary-button compact-button" data-use-auth-email="'+escape(v.authEmail)+'">Usar mesmo e-mail da conta ('+escape(v.authEmail)+')</button>':'';
  return '<label><span>'+n+'</span><input name="'+k+'" type="'+t+'" maxlength="'+max+'" value="'+escape(k==='contactEmail'?(f[k]||''):(f[k]||''))+'">'+extra+'</label>';
 }).join('');
 const sexField=allowed.includes('sex')
  ?'<div><label><span>Sexo (complementar)</span><select name="sex"><option value="">Não informado</option>'+['Feminino','Masculino','Outro'].map(o=>'<option value="'+o+'"'+(f.sex===o?' selected':'')+'>'+o+'</option>').join('')+'</select></label>'+(allowed.includes('declinedComplementary')?'<input type="hidden" name="declineSexPresent" value="true"><label class="member-registration-check"><input type="checkbox" name="declineSex" value="true"'+(declined.has('sex')?' checked':'')+'><span>Prefiro não informar sexo</span></label>':'')+'</div>'
  :'';
 const birthDeclineHtml=allowed.includes('declinedComplementary')
  ?'<div class="profile-form-wide"><input type="hidden" name="declineBirthDatePresent" value="true"><label class="member-registration-check"><input type="checkbox" name="declineBirthDate" value="true"'+(declined.has('birthDate')?' checked':'')+'><span>Prefiro não informar data de nascimento (comprovação dispensada para estatística)</span></label></div>'
  :'';
 const geoFallback=allowed.includes('birthplace')||allowed.includes('city')||allowed.includes('countryCode')
  ?'<div class="profile-form-wide"><h4>Naturalidade (complementar)</h4><div data-geo-picker-root><div class="profile-form-grid">'+(allowed.includes('city')?'<label><span>Cidade/Município de naturalidade</span><input name="city" type="text" maxlength="180" value="'+escape(f.city||f.birthCity||'')+'"></label>':'')+(allowed.includes('stateCode')?'<label><span>UF de naturalidade</span><input name="stateCode" type="text" maxlength="2" value="'+escape(f.stateCode||'')+'"></label>':'')+'</div></div>'+(allowed.includes('declinedComplementary')?'<input type="hidden" name="declineBirthplacePresent" value="true"><label class="member-registration-check"><input type="checkbox" name="declineBirthplace" value="true"'+(declined.has('birthplace')?' checked':'')+'><span>Prefiro não informar naturalidade</span></label>':'')+'</div>'
  :'';
 return '<div class="member-header"><div><p class="geapa-eyebrow">Atualização cadastral</p><p class="simulation-title">Editar meu perfil</p><p class="member-subtitle">Atualizações ordinárias não exigem justificativa nem aprovação administrativa. Campos de identificação protegida podem ser contestados via solicitação de correção.</p></div></div><div id="profile-persistent-feedback" class="portal-feedback-slot" role="status" hidden></div><div class="geapa-pattern geapa-pattern-form"><div class="geapa-pattern-form-surface"><form class="profile-edit-form" data-profile-edit-form><div class="profile-form-grid">'+baseFields+sexField+'</div>'+birthDeclineHtml+geoFallback+(allowed.includes('academicBio')?'<label class="profile-form-wide"><span>Biografia acadêmica (opcional)</span><textarea name="academicBio" rows="4" maxlength="3000">'+escape(f.academicBio||'')+'</textarea></label>':'')+(allowed.includes('academicHistory')?'<label class="profile-form-wide"><span>Histórico de atividades acadêmicas anteriores (opcional)</span><textarea name="academicHistory" rows="4" maxlength="3000">'+escape(f.academicHistory||'')+'</textarea></label>':'')+'<div class="profile-form-actions"><button class="secondary-button" type="button" data-profile-cancel>Cancelar</button><button class="primary-button" type="submit">Salvar alterações</button></div></form></div></div>';
}
export function profilePatch(entries,details){
 const patch={};
 const rows=Array.isArray(entries)?entries:[...entries];
 const declined=new Set(Array.isArray(details.declinedComplementary)?details.declinedComplementary:(Array.isArray(details.fields?.declinedComplementary)?details.fields.declinedComplementary:[]));
 let hasDeclineSex=false,hasDeclineBd=false,hasDeclineBp=false,hasDeclineSexPresent=false,hasDeclineBdPresent=false,hasDeclineBpPresent=false,birthplaceJson='';
 for(const [k,raw]of rows){
  if(k==='optionalCommunications'||k==='optionalCommunicationsPresent')continue;
  if(k==='declineSexPresent'){hasDeclineSexPresent=true;continue;}
  if(k==='declineBirthDatePresent'){hasDeclineBdPresent=true;continue;}
  if(k==='declineBirthplacePresent'){hasDeclineBpPresent=true;continue;}
  if(k==='declineSex'){hasDeclineSex=true;if(raw)declined.add('sex');continue;}
  if(k==='declineBirthDate'){hasDeclineBd=true;if(raw)declined.add('birthDate');continue;}
  if(k==='declineBirthplace'){hasDeclineBp=true;if(raw)declined.add('birthplace');continue;}
  if(k==='birthplaceJson'){birthplaceJson=String(raw||'').trim();continue;}
  if(k==='subdivisionName')continue;
  if(!details.editableFields.includes(k))continue;
  let value=String(raw??'').trim();
  if(k==='phone'&&value){value=value.replace(/[\s()+.-]/g,'');if(value.length===10||value.length===11)value='55'+value;value='+'+value;}
  if(k==='stateCode')value=value.toUpperCase();
  if(k==='socialName'){
   const prev=details.fields.socialName??'';
   if((value||null)!==(prev||null))patch.socialName=value||null;
   continue;
  }
  if(value!==(details.fields[k]||''))patch[k]=value;
 }
 if(!hasDeclineSex&&(hasDeclineSexPresent||rows.some(([k])=>k==='sex'))){declined.delete('sex');}
 if(!hasDeclineSex&&rows.some(([k,r])=>k==='sex'&&String(r||'').trim()!==''))declined.delete('sex');
 if(!hasDeclineBd&&details.editableFields.includes('declinedComplementary')&&(hasDeclineBdPresent||details.fields.birthDate!==null))declined.delete('birthDate');
 if(!hasDeclineBp&&((hasDeclineBpPresent)||(birthplaceJson&&birthplaceJson!=='null'))){declined.delete('birthplace');}
 if(details.editableFields.includes('birthplace')&&birthplaceJson&&!declined.has('birthplace')){
  try{
   const nextBp=JSON.parse(birthplaceJson);
   if(nextBp&&typeof nextBp==='object'&&JSON.stringify(nextBp)!==JSON.stringify(details.fields.birthplace||null)){
    patch.birthplace=nextBp;
    if(details.editableFields.includes('stateCode')&&nextBp.stateCode!==undefined)patch.stateCode=nextBp.stateCode||'';
    if(details.editableFields.includes('city')&&nextBp.municipalityName!==undefined)patch.city=nextBp.municipalityName||'';
    if(details.editableFields.includes('municipalityCode')&&nextBp.municipalityCode!==undefined)patch.municipalityCode=nextBp.municipalityCode||'';
   }
  }catch{}
 }
 if(declined.has('sex')&&details.editableFields.includes('sex')&&(details.fields.sex||''))patch.sex='';
 if(declined.has('birthplace')&&details.editableFields.includes('birthplace')&&details.fields.birthplace)patch.birthplace=null;
 const prevDeclined=Array.isArray(details.declinedComplementary)?details.declinedComplementary:(Array.isArray(details.fields?.declinedComplementary)?details.fields.declinedComplementary:[]);
 const nextDeclined=[...declined].sort();
 if(details.editableFields.includes('declinedComplementary')&&JSON.stringify(nextDeclined)!==JSON.stringify([...prevDeclined].sort())){
  patch.declinedComplementary=nextDeclined;
 }
 if((Object.hasOwn(patch,'city')||Object.hasOwn(patch,'stateCode'))&&!Object.hasOwn(patch,'birthplace')&&details.fields.municipalityCode&&details.editableFields.includes('municipalityCode'))patch.municipalityCode='';
 return patch;
}
export function bindProfile(target,v,{save,reload,readCorrections,writeCorrections,isCurrent=()=>true}){
 const isEgress=typeof document!=='undefined'&&document.getElementById('estado-acesso')?.dataset?.accessState==='egresso';
 let pendingFocus=String(globalThis.__geapaFocusProfileSection||'');
 if(pendingFocus)delete globalThis.__geapaFocusProfileSection;
 let disposeCorrections=()=>{},geoHandle=null;
 const corrections=()=>{disposeCorrections();disposeCorrections=isEgress?(()=>{}):bindCorrections(target,v,{read:readCorrections,write:writeCorrections,isCurrent});};
 function message(text){const el=target.querySelector('#profile-persistent-feedback');if(el){el.hidden=false;el.textContent=text;}}
 function bindViewButtons(){
  target.querySelectorAll('[data-profile-edit]').forEach(btn=>btn.addEventListener('click',edit));
  target.querySelector('[data-phone-confirm-oneclick]')?.addEventListener('click',async ev=>{
   const btn=ev.currentTarget;btn.disabled=true;message('Confirmando telefone…');
   try{
    const result=await save({patch:{phoneConfirmationStatus:'CONFIRMED'},profileRevision:v.profileDetails.profileRevision,personRevision:v.sourceRevision});
    if(!isCurrent())return;
    if(!result?.ok){message(result?.message||'Não foi possível confirmar o telefone.');btn.disabled=false;return;}
    globalThis.PortalPrivacySelf?.clearPrivacySelfCache?.();
    if(typeof globalThis.document?.dispatchEvent==='function'&&typeof globalThis.CustomEvent==='function')globalThis.document.dispatchEvent(new globalThis.CustomEvent('portal:profile-updated',{detail:{scope:'phone'}}));
    await reload();
   }catch{if(isCurrent()){message('Não foi possível confirmar o envio. Tente novamente.');btn.disabled=false;}}
  });
 }
 function show(){if(!isCurrent())return;geoHandle?.destroy?.();geoHandle=null;target.dataset.editing='false';target.innerHTML=renderProfile(v);bindViewButtons();corrections();}
 function edit(){
  if(!isCurrent())return;disposeCorrections();target.dataset.editing='true';target.innerHTML=profileEditHtml(v);
  const form=target.querySelector('form');
  target.querySelector('[data-profile-cancel]').addEventListener('click',show);
  target.querySelector('[data-use-auth-email]')?.addEventListener('click',ev=>{
   const authEmail=ev.currentTarget.getAttribute('data-use-auth-email')||'';
   if(form?.elements?.contactEmail&&authEmail)form.elements.contactEmail.value=authEmail;
  });
  const geoRoot=target.querySelector('[data-geo-picker-root]');
  const declineBp=form?.elements?.declineBirthplace;
  const declineSexEl=form?.elements?.declineSex;
  if(declineSexEl&&form?.elements?.sex){
   form.elements.sex.disabled=Boolean(declineSexEl.checked);
   declineSexEl.addEventListener('change',()=>{form.elements.sex.disabled=Boolean(declineSexEl.checked);});
  }
  if(geoRoot&&globalThis.PortalGeoPicker?.mountGeoPicker){
   const d=v.profileDetails,f=d.fields||{};
   void globalThis.PortalGeoPicker.mountGeoPicker(geoRoot,{
    initial:f.birthplace||{countryCode:f.countryCode||'BR',stateCode:f.stateCode||null,municipalityCode:f.municipalityCode||null,municipalityName:f.city||f.birthCity||null},
    disabled:Boolean(declineBp?.checked)
   }).then(h=>{if(!isCurrent()||!target.contains(geoRoot)){h.destroy();return;}geoHandle=h;});
  }
  declineBp?.addEventListener('change',()=>{geoHandle?.setDisabled(declineBp.checked);});
  form.addEventListener('submit',async event=>{
   event.preventDefault();const patch=profilePatch(new FormData(form),v.profileDetails);if(!Object.keys(patch).length){message('Nenhuma alteração para salvar.');return;}
   const buttons=[...form.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);message('Salvando alterações…');
   try{const result=await save({patch,profileRevision:v.profileDetails.profileRevision,personRevision:v.sourceRevision});if(!isCurrent())return;if(!result?.ok){message(result?.message||'Não foi possível salvar. Os dados preenchidos foram preservados.');return;}globalThis.PortalPrivacySelf?.clearPrivacySelfCache?.();if(typeof globalThis.document?.dispatchEvent==='function'&&typeof globalThis.CustomEvent==='function')globalThis.document.dispatchEvent(new globalThis.CustomEvent('portal:profile-updated',{detail:{scope:'profile'}}));target.dataset.editing='false';geoHandle?.destroy?.();geoHandle=null;await reload();}
   catch{if(isCurrent())message('Não foi possível confirmar o envio. Tente novamente para recuperar a mesma operação.');}
   finally{if(isCurrent())buttons.forEach(b=>b.disabled=false);}
  });
 }
 bindViewButtons();corrections();
}
