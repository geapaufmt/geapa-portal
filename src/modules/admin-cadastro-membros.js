/** Pré-cadastro administrativo: rascunho sem vínculo ou aprovação prévia. */
(function configurarCadastroMembros(global) {
  'use strict';
  var api = global.PortalGeapaApi; var ui = global.PortalGeapaUi; var busy = false; var invitations = []; var invitationCursor = null; var mode = "registration"; var viewEpoch = 0; var refreshInvitationsWhenReady = false; var sessionSuspended = false; var membersUnavailable = false; var pendingReconciliation = false; var pendingInvitationReconciliation = false; var pendingInvitationNotice = null; var onboardingProgress = null;

  function memberPermissions() {
    return (global.PortalDevContext && global.PortalDevContext.members) || null;
  }

  function canConfirmAdmission() {
    var perms = memberPermissions();
    return !!(perms && perms.canConfirmAdmission === true);
  }

  function canSendInvitation() {
    var perms = memberPermissions();
    return !!(perms && perms.canSendInvitation !== false && !perms.presidencyReviewRequired);
  }

  function notificationMode() {
    var perms = memberPermissions();
    return perms && perms.notificationMode === 'DISABLED' ? 'DISABLED' : 'DRY_RUN';
  }

  function availableModalities() {
    if (!canConfirmAdmission()) return ['PRE_REGISTER_ONLY'];
    if (canSendInvitation()) return ['CONFIRM_AND_SEND', 'CONFIRM_ONLY', 'PRE_REGISTER_ONLY'];
    return ['CONFIRM_ONLY', 'PRE_REGISTER_ONLY'];
  }

  function selectedModality(form) {
    var allowed = availableModalities();
    var checked = form && form.querySelector('input[name="ingressoModalidade"]:checked');
    if (checked && allowed.includes(checked.value)) return checked.value;
    return allowed[0];
  }

  function modalityCtaLabel(mod, isBusy) {
    if (isBusy) {
      if (mod === 'CONFIRM_AND_SEND') return 'Registrando ingresso...';
      if (mod === 'CONFIRM_ONLY') return 'Confirmando admissão...';
      return 'Cadastrando...';
    }
    if (mod === 'CONFIRM_AND_SEND') return 'Confirmar admissão e disponibilizar convite';
    if (mod === 'CONFIRM_ONLY') return 'Confirmar admissão';
    return 'Salvar pré-cadastro';
  }


  function enabled() {
    return !!(global.PortalGeapaConfig && global.PortalGeapaConfig.ENABLE_MEMBER_REGISTRATION === true &&
      global.PortalGeapaAuth && global.PortalGeapaAuth.hasPermissao('membros:cadastrar_novos_membros'));
  }

  function registrationAvailability() {
    if (busy) return { canSubmit: false, reason: 'BUSY', message: 'Operação em processamento. Aguarde a confirmação do pré-cadastro.' };
    var node = modal();
    var suspendedNow = sessionSuspended || !!(node && node.dataset && node.dataset.geapaSuspended === 'true');
    if (membersUnavailable) return { canSubmit: false, reason: 'UNAVAILABLE', message: 'Serviço temporariamente indisponível. Seus dados foram preservados nesta aba. Tente novamente em instantes.' };
    if (suspendedNow) return { canSubmit: false, reason: 'REVALIDATING', message: 'Acesso em revalidação. Seus dados foram preservados nesta aba; aguarde a confirmação da sessão.' };
    if (!enabled()) {
      var devCtx = global.PortalDevContext;
      if (devCtx && devCtx.act && devCtx.act.available === true && devCtx.members == null) {
        return { canSubmit: false, reason: 'REVALIDATING', message: 'Acesso em revalidação. Aguardando confirmação das permissões de membros; seus dados estão preservados.' };
      }
      return { canSubmit: false, reason: 'UNAUTHORIZED', message: 'Sua autorização não permite pré-cadastrar membros. Nenhuma nova operação foi confirmada.' };
    }
    if (pendingReconciliation) {
      return { canSubmit: true, reason: 'PENDING_RECONCILIATION', message: 'Operação anterior pendente de confirmação. Seus dados foram preservados. Tente salvar novamente para recuperar o mesmo envio, sem criar outro cadastro.' };
    }
    return { canSubmit: true, reason: 'READY', message: '' };
  }

  function todayCuiaba() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Cuiaba', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  }

  function isValidCivilDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    var parsed = new Date(value + 'T00:00:00Z');
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }

  function setElementFeedback(feedback, message, tone, kind) {
    if (!feedback) return;
    feedback.textContent = message || '';
    feedback.className = 'member-registration-feedback' + (tone === 'error' ? ' is-error' : tone === 'status' ? ' is-status' : tone === 'success' ? ' is-success' : '');
    if (kind) feedback.dataset.feedbackKind = kind; else delete feedback.dataset.feedbackKind;
  }

  function setFeedback(form, message, tone, kind) {
    setElementFeedback(form && form.querySelector('[data-member-registration-feedback]'), message, tone, kind);
  }

  function syncRegistrationState() {
    var node = modal();
    if (!node || node.hidden || mode !== 'registration') return;
    var form = node.querySelector('[data-member-registration-form]');
    if (!form) return;
    var allowAdmission = canConfirmAdmission();
    var renderedAllow = form.dataset.allowsAdmission === 'true';
    if (allowAdmission !== renderedAllow && !busy && !onboardingProgress) {
      var preserved = payload(form);
      renderForm(preserved);
      return;
    }
    var state = registrationAvailability();
    var currentMod = selectedModality(form);
    var admissionWrap = form.querySelector('[data-registration-admission-fields]');
    var confirmationText = form.querySelector('[data-registration-confirmation-text]');
    var notifNote = form.querySelector('[data-registration-notification-note]');
    if (admissionWrap) {
      var needsAdmission = currentMod !== 'PRE_REGISTER_ONLY';
      admissionWrap.hidden = !needsAdmission;
      ['admissionCategory', 'admissionDate', 'admissionReason', 'admissionConfirmed'].forEach(function(name) {
        var el = form.elements[name];
        if (!el) return;
        el.disabled = !needsAdmission || !!(onboardingProgress && onboardingProgress.admissionConfirmed);
        el.required = needsAdmission;
      });
    }
    if (confirmationText) {
      confirmationText.textContent = currentMod === 'CONFIRM_AND_SEND'
        ? 'Confirmo a admissão desta pessoa na categoria informada e autorizo a disponibilização do convite no Portal.'
        : 'Confirmo a admissão desta pessoa na categoria informada (sem disponibilizar convite nesta etapa).';
    }
    if (notifNote) {
      notifNote.hidden = currentMod !== 'CONFIRM_AND_SEND';
      notifNote.textContent = notificationMode() === 'DRY_RUN'
        ? 'O convite ficará disponível no Portal (/#/ingresso). Nenhuma comunicação por e-mail será enviada automaticamente neste ambiente (modo DRY_RUN).'
        : 'O convite ficará disponível no Portal (/#/ingresso). Nenhuma comunicação por e-mail será enviada automaticamente.';
    }
    if (onboardingProgress && onboardingProgress.preRegistered) {
      ['givenNames', 'familyNames', 'nomeCompleto', 'emailPrincipal', 'telefone', 'rga'].forEach(function(name) {
        if (form.elements[name]) form.elements[name].readOnly = true;
      });
      Array.from(form.querySelectorAll('input[name="ingressoModalidade"]')).forEach(function(radio) {
        radio.disabled = true;
      });
    }
    var button = form.querySelector('[data-member-registration-submit]');
    if (button) {
      button.disabled = !state.canSubmit;
      button.textContent = modalityCtaLabel(currentMod, busy);
    }
    var feedback = form.querySelector('[data-member-registration-feedback]');
    if (!feedback) return;
    if (state.reason === 'REVALIDATING') {
      setFeedback(form, state.message, 'status', 'session');
    } else if (state.reason === 'UNAVAILABLE' || state.reason === 'UNAUTHORIZED') {
      setFeedback(form, state.message, 'error', 'session');
    } else if (state.reason === 'PENDING_RECONCILIATION') {
      if (feedback.dataset.feedbackKind !== 'reconciliation') setFeedback(form, state.message, 'error', 'reconciliation');
    } else if (state.reason === 'READY' && (feedback.dataset.feedbackKind === 'session' || feedback.dataset.feedbackKind === 'busy')) {
      setFeedback(form, '', '', '');
    }
  }

  function invitationAvailability() {
    if (busy) return { canSubmit: false, reason: 'BUSY', message: 'Operação em processamento. Aguarde a confirmação.' };
    var node = modal();
    var suspendedNow = sessionSuspended || !!(node && node.dataset && node.dataset.geapaSuspended === 'true');
    if (membersUnavailable) return { canSubmit: false, reason: 'UNAVAILABLE', message: 'Serviço temporariamente indisponível. Seus dados foram preservados nesta aba. Tente novamente em instantes.' };
    if (suspendedNow) return { canSubmit: false, reason: 'REVALIDATING', message: 'Acesso em revalidação. Seus dados foram preservados nesta aba; aguarde a confirmação da sessão.' };
    if (!canSeeInvitations()) {
      var devCtx = global.PortalDevContext;
      if (devCtx && devCtx.act && devCtx.act.available === true && devCtx.members == null) {
        return { canSubmit: false, reason: 'REVALIDATING', message: 'Acesso em revalidação. Aguardando confirmação das permissões; seus dados estão preservados.' };
      }
      return { canSubmit: false, reason: 'UNAUTHORIZED', message: 'Sua autorização não permite executar esta ação. Nenhuma confirmação foi registrada.' };
    }
    if (pendingInvitationReconciliation) {
      return { canSubmit: true, reason: 'PENDING_RECONCILIATION', message: 'Operação anterior pendente de confirmação. Seus dados foram preservados. Tente confirmar novamente para recuperar o mesmo envio.' };
    }
    return { canSubmit: true, reason: 'READY', message: '' };
  }

  function syncInvitationState() {
    var node = modal();
    if (!node || node.hidden || mode !== 'invitations') return;
    var state = invitationAvailability();
    var container = content();
    var globalFeedback = container.querySelector('[data-member-registration-feedback]');
    Array.from(container.querySelectorAll('form[data-admission-decision]')).forEach(function(form) {
      var button = form.querySelector('[data-invitation-action="CONFIRM_ADMISSION"]');
      if (button) {
        button.disabled = !state.canSubmit;
        if (!busy) button.textContent = 'Registrar confirmação';
      }
      var feedback = form.querySelector('[data-admission-feedback]');
      if (!feedback) return;
      if (state.reason === 'REVALIDATING') {
        setElementFeedback(feedback, state.message, 'status', 'session');
      } else if (state.reason === 'UNAVAILABLE' || state.reason === 'UNAUTHORIZED') {
        setElementFeedback(feedback, state.message, 'error', 'session');
      } else if (state.reason === 'PENDING_RECONCILIATION') {
        if (feedback.dataset.feedbackKind !== 'reconciliation') setElementFeedback(feedback, state.message, 'error', 'reconciliation');
      } else if (state.reason === 'READY' && (feedback.dataset.feedbackKind === 'session' || feedback.dataset.feedbackKind === 'busy')) {
        setElementFeedback(feedback, '', '', '');
      }
    });
    if (globalFeedback) {
      if (state.reason === 'REVALIDATING') setElementFeedback(globalFeedback, state.message, 'status', 'session');
      else if (state.reason === 'UNAVAILABLE' || state.reason === 'UNAUTHORIZED') setElementFeedback(globalFeedback, state.message, 'error', 'session');
      else if (state.reason === 'READY' && (globalFeedback.dataset.feedbackKind === 'session' || globalFeedback.dataset.feedbackKind === 'busy')) setElementFeedback(globalFeedback, '', '', '');
    }
  }

  function canSeeInvitations(){return enabled()||global.PortalGeapaConfig?.ENABLE_MEMBER_REGISTRATION===true&&global.PortalGeapaAuth?.hasPermissao('membros:supervisionar_ingressos');}
  function renderAction() {
    return (enabled() ? '<button class="primary-button compact-button" type="button" data-member-registration-open>Registrar ingresso</button>' : '')+(canSeeInvitations()?'<button class="secondary-button compact-button" type="button" data-member-invitations-open>Acompanhamento de ingressos</button>' : '');
  }

  function esc(value) { return ui.escaparHtml(String(value == null ? '' : value)); }
  function modal() { return document.getElementById('member-registration-modal'); }

  function ensureModal() {
    if (modal()) return modal();
    var node = document.createElement('div'); node.id = 'member-registration-modal'; node.className = 'modal-backdrop member-registration-modal'; node.hidden = true;
    node.innerHTML = '<section class="modal-panel member-registration-card geapa-dialog-shell" role="dialog" aria-modal="true" aria-labelledby="member-registration-title"><header class="modal-topbar"><div><p class="eyebrow">Ingresso de membros</p><h2 id="member-registration-title">Registrar ingresso</h2></div><button type="button" class="icon-button" data-member-registration-close aria-label="Fechar">&times;</button></header><div class="geapa-dialog-shell-content" data-member-registration-content></div></section>';
    node.setAttribute('data-geapa-protect-draft','');node.setAttribute('data-members-dialog','');document.body.appendChild(node); return node;
  }

  function open() {
    if (busy) return toast('error', 'Operação em processamento. Aguarde a conclusão antes de iniciar outro registro.');
    if (!enabled()) {
      var availability = registrationAvailability();
      return toast('error', availability.message || 'O cadastro de membros não está disponível para esta sessão.');
    }
    mode='registration';pendingReconciliation=false;onboardingProgress=null;var epoch=++viewEpoch;var node = ensureModal();node.querySelector('#member-registration-title').textContent='Registrar ingresso'; show(node);
    renderForm();
  }

  // Invitation commands must retain their view epoch while the session proof renews.
  // The shared dialog controller suspends actions; hard revocation still closes it.
  function show(node){node.setAttribute('data-geapa-protect-draft','');node.setAttribute('data-members-dialog','');node.removeAttribute('data-geapa-dirty');global.PortalDesign.openDetailDialog(node,function(){viewEpoch++;pendingReconciliation=false;pendingInvitationReconciliation=false;pendingInvitationNotice=null;onboardingProgress=null;invitations=[];invitationCursor=null;node.querySelector('[data-member-registration-content]').replaceChildren();});}
  function close() { if (busy) return; global.PortalDesign.closeDetailDialog(modal()); }
  function openInvitations(more) {
    if (!canSeeInvitations() || busy) return;
    mode='invitations';var epoch=++viewEpoch;
    var node = ensureModal(); show(node);
    node.querySelector('#member-registration-title').textContent = 'Acompanhamento de ingressos';
    if (!more) { invitations = []; invitationCursor = null; pendingInvitationReconciliation = false; }
    renderLoading();
    api.apiGet('/admin/ingressos-membros', invitationCursor ? {cursor:invitationCursor} : {}).then(function(response) {
      if (!response || response.ok !== true) throw response || new Error('Não foi possível consultar os ingressos.');
      if(epoch!==viewEpoch||!canSeeInvitations())return;invitations = invitations.concat(response.data.items || []); invitationCursor = response.data.nextCursor;
      var ds=global.PortalDesign,labels=global.PortalMemberDesign.invitationLabels;
      var filters='<label>Status<select data-geapa-collection-filter><option value="">Todos</option>'+Object.entries(labels).map(function(v){return '<option value="'+esc(v[0])+'">'+esc(v[1])+'</option>';}).join('')+'</select></label>';
      content().innerHTML='<div class="geapa-dialog-body"><div class="geapa-admin">'+ds.collectionSearch('Buscar nos ingressos carregados','<div class="geapa-record-grid geapa-invitation-grid">'+invitations.map(global.PortalMemberDesign.invitationCard).join('')+'</div>','Busca e filtros consideram os ingressos já carregados. Use Carregar mais para consultar a próxima página.',filters)+(!invitations.length?'<p class="empty-state">Nenhum ingresso cadastrado.</p>':'')+'</div></div><div class="member-registration-feedback" data-member-registration-feedback role="status" aria-live="polite"></div><div class="portal-modal-actions geapa-dialog-footer">'+(invitationCursor?'<button type="button" class="secondary-button" data-member-invitations-more>Carregar mais</button>':'')+'<button type="button" class="secondary-button" data-member-registration-close>Fechar</button></div>';
      ds.mountCollectionSearch(content());
      if (pendingInvitationNotice) {
        setElementFeedback(content().querySelector('[data-member-registration-feedback]'), pendingInvitationNotice, 'success', 'success');
        pendingInvitationNotice = null;
      }
      syncInvitationState();
      if(content().querySelector('[data-batch-review]')){
        var batch=document.createElement('button');batch.type='button';batch.textContent='Registrar ciência dos selecionados';
        batch.addEventListener('click',async function(){
          if(busy)return;busy=true;batch.disabled=true;
          var selected=Array.from(content().querySelectorAll('[data-batch-review]:checked'));
          var count=0;
          try{
            for(var checkbox of selected){
              if(epoch!==viewEpoch||!canSeeInvitations())return;
              var item=invitations.find(function(row){return row.enrollmentId===checkbox.closest('[data-enrollment-id]').dataset.enrollmentId;});
              var answer=await api.apiPost('/admin/ingressos-membros/convite',{payload:JSON.stringify({enrollmentId:item.enrollmentId,revision:item.revision,action:'ACKNOWLEDGE',reason:'Ciência da Presidência'})});
              if(!answer.ok)throw Error(answer.message);count++;
            }
            if(epoch===viewEpoch)toast('success','Ciência registrada em '+count+' pré-cadastro(s).');
          }catch(error){if(epoch===viewEpoch)toast('error',count+' registro(s) confirmado(s). '+error.message);}
          finally{if(epoch===viewEpoch){busy=false;openInvitations(false);}}
        });content().querySelector('.portal-modal-actions').prepend(batch);
      }
    }).catch(function(error) {
      if (epoch === viewEpoch && canSeeInvitations()) renderError(error);
    });
  }
  function invitationError(error, action) {
    var code = error && (error.errorCode || error.code);
    if (code === 'COMMAND_PAYLOAD_INVALID' || code === 'VALIDATION_ERROR') {
      return action === 'CONFIRM_ADMISSION'
        ? 'Confira os campos da confirmação: selecione a categoria, informe uma data válida (não futura) e preencha a observação com ao menos 10 caracteres.'
        : 'Confira os dados informados antes de confirmar a operação.';
    }
    if (code === 'ADMISSION_CATEGORY_INVALID') return 'Selecione uma categoria de entrada válida (Membro ingressante ou Membro efetivo).';
    if (code === 'REVISION_CONFLICT' || code === 'STALE_REVISION') return 'Os dados deste convite foram atualizados. Atualize a lista antes de confirmar novamente.';
    if (code === 'DOMAIN_STATE_INVALID' || code === 'INVALID_STATE_TRANSITION') return 'Este cadastro não está mais no estado esperado para esta ação. Atualize a lista de convites.';
    if (['RECONCILIATION_REQUIRED','COMMAND_RECONCILIATION_REQUIRED','REQUEST_TIMEOUT','COMMAND_PENDING'].includes(code)) {
      return 'Operação anterior pendente de confirmação. Seus dados foram preservados. Tente confirmar novamente para recuperar o mesmo envio.';
    }
    if (['SERVICE_UNAVAILABLE','OFFLINE_NOT_ALLOWED','APP_CHECK_UNAVAILABLE'].includes(code)) {
      return 'Serviço temporariamente indisponível. Seus dados foram preservados. Tente novamente em instantes.';
    }
    if (['AUTH_REFRESH_REQUIRED','AUTH_BINDING_INVALID','STALE_AUTHORIZATION'].includes(code)) {
      return 'Acesso em revalidação. Seus dados foram preservados; aguarde a confirmação da sessão e tente novamente.';
    }
    if (['AUTHORIZATION_DENIED','ACCESS_REVOKED','M13_AUTHZ_DENIED','FORBIDDEN','PILOT_RESOURCE_DENIED'].includes(code)) {
      return 'Sua autorização não permite concluir esta operação. Nenhuma decisão foi registrada.';
    }
    return (error && error.message) || 'Não foi possível concluir a operação. Seus dados foram preservados; tente novamente.';
  }
  function validateDecisionInputs(category, dateInput, reasonInput, confirmed, fb) {
    [category, dateInput, reasonInput, confirmed].forEach(function(el) {
      if (el) el.removeAttribute('aria-invalid');
    });
    function failField(el, msg) {
      if (el) {
        el.setAttribute('aria-invalid', 'true');
        if (typeof el.focus === 'function') el.focus();
      }
      setElementFeedback(fb, msg, 'error', 'validation');
      if (fb && typeof fb.scrollIntoView === 'function') fb.scrollIntoView({ block: 'nearest' });
      return null;
    }
    if (!category || !['MEMBRO_INGRESSANTE', 'MEMBRO_EFETIVO'].includes(category.value)) {
      return failField(category, 'Selecione a categoria de entrada (Membro ingressante ou Membro efetivo).');
    }
    var approvedOn = dateInput ? String(dateInput.value || '').trim() : '';
    if (!approvedOn) {
      return failField(dateInput, 'Informe a data da decisão de admissão.');
    }
    if (!isValidCivilDate(approvedOn) || approvedOn < '1900-01-01') {
      return failField(dateInput, 'Informe uma data civil válida para a decisão.');
    }
    if (approvedOn > todayCuiaba()) {
      return failField(dateInput, 'A data da decisão não pode ser posterior à data de hoje.');
    }
    var reason = reasonInput ? String(reasonInput.value || '').trim() : '';
    if (reason.length < 10) {
      return failField(reasonInput, 'Informe a observação da decisão com pelo menos 10 caracteres válidos.');
    }
    if (reason.length > 500 || /[<>]/.test(reason)) {
      return failField(reasonInput, 'A observação deve ter até 500 caracteres e não pode conter os símbolos < ou >.');
    }
    if (!confirmed || !confirmed.checked) {
      return failField(confirmed, 'Marque a caixa de confirmação da admissão para registrar a decisão.');
    }
    return { membershipType: category.value, approvedOn: approvedOn, reason: reason, confirmed: true };
  }

  function validateAdmissionDecision(decision) {
    return !!validateDecisionInputs(
      decision.querySelector('[data-admission-category]'),
      decision.querySelector('[data-admission-date]'),
      decision.querySelector('[data-admission-reason]'),
      decision.querySelector('[data-admission-confirmed]'),
      decision.querySelector('[data-admission-feedback]')
    );
  }
  function invitationAction(button) {
    if (!button) return;
    var card = button.closest('[data-enrollment-id]'),v=card&&invitations.find(function(v){return v.enrollmentId===card.dataset.enrollmentId;}),action=button.dataset.invitationAction;
    if (!v) return;
    var decision=card.querySelector('[data-admission-decision]');
    var decisionFeedback=decision&&decision.querySelector('[data-admission-feedback]');
    var globalFeedback=content().querySelector('[data-member-registration-feedback]');
    var availability=invitationAvailability();
    if (!availability.canSubmit) {
      var tone = availability.reason === 'BUSY' || availability.reason === 'REVALIDATING' ? 'status' : 'error';
      var kind = availability.reason === 'BUSY' ? 'busy' : 'session';
      if (decisionFeedback) setElementFeedback(decisionFeedback, availability.message, tone, kind);
      setElementFeedback(globalFeedback, availability.message, tone, kind);
      syncInvitationState();
      return;
    }
    var reason=action==='ACKNOWLEDGE'?'Ciência da Presidência':'Envio administrativo de convite de ingresso';
    var patch={};
    if(action==='CONFIRM_ADMISSION'){
      if(!v.canConfirmAdmission){
        var deniedMsg='Sua autorização ou o estado atual do cadastro não permite confirmar esta admissão.';
        setElementFeedback(decisionFeedback || globalFeedback, deniedMsg, 'error', 'session');
        toast('error', deniedMsg);
        return;
      }
      if(!decision){
        decision=document.createElement('form');
        decision.className='geapa-admission-decision-form';
        decision.dataset.admissionDecision='';
        decision.noValidate=true;
        var maxDate=todayCuiaba();
        decision.innerHTML='<h4>Confirmação da admissão pelo RH</h4><p>Registre sua decisão para este cadastro. O vínculo só será ativado após o aceite e a conclusão cadastral da pessoa.</p><label><span>Categoria de entrada</span><select data-admission-category required><option value="">Selecione a categoria</option><option value="MEMBRO_INGRESSANTE">Membro ingressante</option><option value="MEMBRO_EFETIVO">Membro efetivo</option></select></label><label><span>Data da decisão</span><input type="date" data-admission-date min="1900-01-01" max="'+esc(maxDate)+'" required><span class="geapa-admission-field-hint">Aceita a data real da decisão, inclusive anterior ao pré-cadastro.</span></label><label class="geapa-admission-field-wide"><span>Observação da decisão</span><textarea data-admission-reason minlength="10" maxlength="500" placeholder="Descreva a decisão competente (mínimo 10 caracteres)" required></textarea></label><label class="geapa-admission-field-wide"><input type="checkbox" data-admission-confirmed required>Confirmo a admissão desta pessoa na categoria informada.</label><div class="member-registration-feedback" data-admission-feedback role="status" aria-live="polite"></div><div class="geapa-admission-decision-actions"></div>';
        var options=button.closest('[data-geapa-options]');if(options)options.open=false;
        card.appendChild(decision);modal().setAttribute('data-geapa-dirty','');
        button.type='submit';button.textContent='Registrar confirmação';button.classList.add('primary-button');
        decision.querySelector('.geapa-admission-decision-actions').appendChild(button);
        var clearDecisionValidation=function(ev){
          if(ev&&ev.target&&ev.target.removeAttribute)ev.target.removeAttribute('aria-invalid');
          var fb=decision.querySelector('[data-admission-feedback]');
          if(fb&&fb.dataset.feedbackKind==='validation')setElementFeedback(fb,'','','');
        };
        decision.addEventListener('input',clearDecisionValidation);
        decision.addEventListener('change',clearDecisionValidation);
        syncInvitationState();
        if(typeof decision.scrollIntoView==='function')decision.scrollIntoView({block:'nearest'});
        decision.querySelector('select').focus();return;
      }
      if(!validateAdmissionDecision(decision))return;
      reason=decision.querySelector('[data-admission-reason]').value.trim();
      patch={membershipType:decision.querySelector('[data-admission-category]').value,approvedOn:decision.querySelector('[data-admission-date]').value,confirmed:decision.querySelector('[data-admission-confirmed]').checked};
    }
    if(['CANCEL','AMEND','REQUEST_CORRECTION','RESOLVE_CORRECTION'].includes(action)){
      var field=card.querySelector('[data-invitation-cancel-reason]');
      if(!field||field.dataset.action!==action){if(field)field.parentElement.remove();modal().setAttribute('data-geapa-protect-draft','');var label=document.createElement('label');label.innerHTML='<span>Motivo ou correção cadastral</span><input type="text" maxlength="500" required data-invitation-cancel-reason>';if(action==='AMEND'){
        var hasStruct=Object.hasOwn(v,'givenNames')||Boolean(v.registration&&Object.hasOwn(v.registration,'givenNames'));
        var nameOpts=hasStruct?'<option value="givenNames">Nome(s)</option><option value="familyNames">Sobrenome(s) (vazio se monônimo)</option>':'<option value="fullName">Nome completo</option>';
        var amendAcadLbl = (v && (v.academicIdLabel || (v.rgaIdentification && v.rgaIdentification.academicIdLabel))) || 'Código de identificação acadêmica';
        label.insertAdjacentHTML('afterbegin','<span>Campo a corrigir</span><select data-amend-field>'+nameOpts+'<option value="phone">Telefone</option><option value="rga">'+esc(amendAcadLbl)+'</option>'+(v.status==='ACCEPTED'?'':'<option value="email">E-mail</option>')+'</select><span>Valor correto</span><input data-amend-value maxlength="180" required>');
        var amendSel=label.querySelector('[data-amend-field]'),amendVal=label.querySelector('[data-amend-value]');
        if(amendSel&&amendVal)amendSel.addEventListener('change',function(){amendVal.required=amendSel.value!=='familyNames';amendVal.maxLength=['givenNames','familyNames'].includes(amendSel.value)?120:180;});
      }card.appendChild(label);button.textContent='Confirmar registro';label.querySelector('[data-invitation-cancel-reason]').dataset.action=action;label.querySelector('input,select').focus();return;}
      if(action==='AMEND'){var amendField=card.querySelector('[data-amend-field]').value;var value=card.querySelector('[data-amend-value]');value.required=amendField!=='familyNames';if(!value.reportValidity()){setElementFeedback(globalFeedback,'Informe o valor correto para a alteração cadastral.','error','validation');return;}var trimmedVal=value.value.trim();patch={field:amendField,value:amendField==='familyNames'&&trimmedVal===''?null:trimmedVal};}
      reason=field.value; if(!reason.trim()){field.reportValidity();setElementFeedback(globalFeedback,'Informe o motivo ou a justificativa da ação.','error','validation');return;}
    }
    var epoch=viewEpoch;
    if (reason===null || !String(reason).trim()) return;
    busy=true;modal().setAttribute('aria-busy','true');
    if(action==='CONFIRM_ADMISSION'){
      button.textContent='Registrando confirmação...';
      setElementFeedback(decisionFeedback,'Operação em processamento. Aguarde a confirmação da admissão.','status','busy');
    }
    setElementFeedback(globalFeedback,'Operação em processamento. Aguarde a confirmação.','status','busy');
    var buttons=Array.from(content().querySelectorAll('button'));buttons.forEach(function(b){b.disabled=true;});
    api.apiPost('/admin/ingressos-membros/convite',{payload:JSON.stringify(Object.assign({enrollmentId:v.enrollmentId,revision:v.revision,action:action,reason:String(reason).trim()},patch))}).then(function(response){
      if(epoch!==viewEpoch)return;if(!response||response.ok!==true)throw response||new Error('Não foi possível confirmar a operação.');
      busy=false;pendingInvitationReconciliation=false;modal().removeAttribute('aria-busy');modal().removeAttribute('data-geapa-dirty');
      var successMsg=['SEND','RESEND'].includes(action)?'Convite disponível no Portal. Nenhum e-mail foi enviado.':((response.message||'Operação confirmada.')+(response.data&&response.data.decisionRef?' Referência: '+response.data.decisionRef+'.':''));
      toast('success',successMsg);
      pendingInvitationNotice=successMsg;
      if(!canSeeInvitations()){refreshInvitationsWhenReady=true;return;}
      openInvitations(false);
    }).catch(function(error){
      if(epoch!==viewEpoch)return;
      var code=error&&(error.errorCode||error.code);
      if(['RECONCILIATION_REQUIRED','COMMAND_RECONCILIATION_REQUIRED','REQUEST_TIMEOUT','COMMAND_PENDING'].includes(code))pendingInvitationReconciliation=true;
      var errMsg=invitationError(error,action);
      if(decisionFeedback){
        setElementFeedback(decisionFeedback,errMsg,'error',pendingInvitationReconciliation?'reconciliation':'error');
        if(typeof decisionFeedback.scrollIntoView==='function')decisionFeedback.scrollIntoView({block:'nearest'});
      }
      setElementFeedback(globalFeedback,errMsg,'error',pendingInvitationReconciliation?'reconciliation':'error');
      toast('error',errMsg);
      if(!canSeeInvitations()){refreshInvitationsWhenReady=true;}
    }).finally(function(){
      if(epoch===viewEpoch){
        busy=false;
        modal()?.removeAttribute('aria-busy');
        if(action==='CONFIRM_ADMISSION'&&button.isConnected)button.textContent='Registrar confirmação';
        buttons.forEach(function(b){if(b.isConnected)b.disabled=false;});
        syncInvitationState();
      }
    });
  }
  function content() { return ensureModal().querySelector('[data-member-registration-content]'); }
  function renderLoading() { content().innerHTML = '<div class="member-registration-state">Carregando catalogos oficiais...</div>'; }
  function renderError(error) {
    if (global.PortalDocumentManifestations?.isManifestationBlockedResult?.(error)) {
      content().innerHTML = '<div class="member-registration-state">' + global.PortalDocumentManifestations.renderRestrictionNotice() + '</div><div class="portal-modal-actions geapa-dialog-footer"><button type="button" class="secondary-button" data-member-registration-close>Fechar</button></div>';
      return;
    }
    content().innerHTML = '<div class="member-registration-state member-registration-error"><strong>Nao foi possivel preparar o cadastro</strong><p>' + esc(error && error.message || 'Catalogo indisponivel.') + '</p><button type="button" class="secondary-button" data-member-registration-retry>Tentar novamente</button></div>';
  }

  function renderForm(initialValues) {
    var allowAdmission = canConfirmAdmission();
    var modalities = availableModalities();
    var defaultMod = modalities[0];
    var maxDate = todayCuiaba();
    var vals = initialValues || {};
    var modalityChoices = [];
    if (modalities.includes('CONFIRM_AND_SEND')) {
      modalityChoices.push(
        '<label class="member-registration-modality">' +
        '<input type="radio" name="ingressoModalidade" value="CONFIRM_AND_SEND"' + (defaultMod === 'CONFIRM_AND_SEND' ? ' checked' : '') + '>' +
        '<span class="member-registration-modality-title">Confirmar admissão e disponibilizar convite</span>' +
        '<span class="member-registration-modality-desc">Fluxo ordinário: registra o pré-cadastro, confirma a decisão do RH e disponibiliza o convite no Portal.</span>' +
        '</label>'
      );
    }
    if (modalities.includes('CONFIRM_ONLY')) {
      modalityChoices.push(
        '<label class="member-registration-modality">' +
        '<input type="radio" name="ingressoModalidade" value="CONFIRM_ONLY"' + (defaultMod === 'CONFIRM_ONLY' ? ' checked' : '') + '>' +
        '<span class="member-registration-modality-title">Confirmar admissão sem disponibilizar convite</span>' +
        '<span class="member-registration-modality-desc">Registra o pré-cadastro e confirma a admissão pelo RH; a disponibilização do convite ficará para depois.</span>' +
        '</label>'
      );
    }
    if (modalities.includes('PRE_REGISTER_ONLY')) {
      modalityChoices.push(
        '<label class="member-registration-modality">' +
        '<input type="radio" name="ingressoModalidade" value="PRE_REGISTER_ONLY"' + (defaultMod === 'PRE_REGISTER_ONLY' ? ' checked' : '') + '>' +
        '<span class="member-registration-modality-title">Salvar apenas pré-cadastro</span>' +
        '<span class="member-registration-modality-desc">Salva somente os dados iniciais em rascunho; a confirmação do RH e o convite ficam pendentes.</span>' +
        '</label>'
      );
    }

    var sectionTwoHtml = allowAdmission
      ? [
          '<section class="member-registration-section" data-registration-procedure-section>',
          '<h3>2. Procedimento de ingresso</h3>',
          '<div class="member-registration-modalities" role="radiogroup" aria-label="Modalidade do ingresso">',
          modalityChoices.join(''),
          '</div>',
          (!canSendInvitation() ? '<p class="section-note">A revisão prévia da Presidência está exigida no momento: após confirmar a admissão, a disponibilização do convite dependerá de ciência presidencial.</p>' : ''),
          '<div class="member-registration-grid" data-registration-admission-fields>',
          '<label><span>Categoria de entrada</span><select name="admissionCategory" data-registration-admission-category required><option value="">Selecione a categoria</option><option value="MEMBRO_INGRESSANTE">Membro ingressante</option><option value="MEMBRO_EFETIVO">Membro efetivo</option></select></label>',
          '<label><span>Data da decisão</span><input name="admissionDate" type="date" data-registration-admission-date min="1900-01-01" max="' + esc(maxDate) + '" required><span class="geapa-admission-field-hint">Aceita a data real da decisão, inclusive anterior ao pré-cadastro.</span></label>',
          '<label class="member-registration-wide"><span>Observação da decisão</span><textarea name="admissionReason" data-registration-admission-reason minlength="10" maxlength="500" placeholder="Descreva a decisão competente (mínimo 10 caracteres)" required></textarea></label>',
          '<label class="member-registration-wide member-registration-check"><input name="admissionConfirmed" type="checkbox" data-registration-admission-confirmed required><span data-registration-confirmation-text>Confirmo a admissão desta pessoa na categoria informada e autorizo a disponibilização do convite no Portal.</span></label>',
          '</div>',
          '<p class="section-note" data-registration-notification-note></p>',
          '</section>'
        ].join('')
      : '<p class="section-note">O pré-cadastro registra um rascunho. Não exige documento anterior e não ativa vínculo nem acesso institucional.</p>';

    content().innerHTML = [
      '<form data-member-registration-form data-allows-admission="' + (allowAdmission ? 'true' : 'false') + '" novalidate>',
      '<div class="geapa-dialog-body member-registration-scroll">',
      (allowAdmission ? '<section class="member-registration-section"><h3>1. Dados iniciais da pessoa</h3><div class="member-registration-grid">' : '<div class="member-registration-grid">'),
      field('givenNames', 'Nome(s)', 'text', false, '', vals.givenNames),
      field('familyNames', 'Sobrenome(s) (opcional se monônimo)', 'text', false, '', vals.familyNames),
      '<label><span>Nome completo (preenchido automaticamente)</span><input name="nomeCompleto" type="text" readonly' + (vals.nomeCompleto ? ' value="' + esc(vals.nomeCompleto) + '"' : '') + '></label>',
      field('emailPrincipal', 'E-mail principal', 'email', true, '', vals.emailPrincipal),
      field('telefone', 'Telefone/WhatsApp', 'tel', true, '', vals.telefone),
      field('rga', 'Código de identificação acadêmica', 'text', true, '', vals.rga),
      '<input type="hidden" name="instituicaoAcademica" value="">',
      '<input type="hidden" name="campusAcademico" value="">',
      '<input type="hidden" name="metodoIdentificacaoCurso" value="">',
      '<div class="member-registration-wide" data-rga-inspection-root></div>',
      (allowAdmission ? '</div><p class="section-note">O vínculo institucional só é ativado quando o candidato aceita e conclui o ingresso no Portal.</p></section>' : '</div>'),
      sectionTwoHtml,
      '<div class="member-registration-progress" data-registration-progress hidden role="status" aria-live="polite"></div>',
      '</div>',
      '<div class="member-registration-feedback" data-member-registration-feedback role="status" aria-live="polite"></div>',
      '<div class="portal-modal-actions geapa-dialog-footer"><button type="button" class="secondary-button" data-member-registration-close>Cancelar</button><button type="submit" class="primary-button" data-member-registration-submit>' + esc(modalityCtaLabel(defaultMod, false)) + '</button></div>',
      '</form>'
    ].join('');
    var form = content().querySelector('form');
    var syncFullPreview = function() {
      var gEl = form.elements.givenNames;
      var fEl = form.elements.familyNames;
      var nEl = form.elements.nomeCompleto;
      if (gEl && nEl && (gEl.value.trim() || (fEl && fEl.value.trim()))) {
        nEl.value = [gEl.value.trim(), fEl ? fEl.value.trim() : ''].filter(Boolean).join(' ').replace(/\s+/g, ' ');
      }
    };
    var rgaTimer = null;
    var rgaReqGen = 0;
    function runRgaInspect() {
      var rgaBox = form.querySelector('[data-rga-inspection-root]');
      if (!rgaBox || !api || typeof api.apiGet !== 'function') return;
      var rgaVal = String(form.elements.rga && form.elements.rga.value || '').trim();
      var rgaLabelEl = form.elements.rga && form.elements.rga.closest('label') ? form.elements.rga.closest('label').querySelector('span') : null;
      if (!rgaVal || rgaVal.replace(/[^A-Za-z0-9]/g, '').length < 5) {
        if (rgaLabelEl) rgaLabelEl.textContent = 'Código de identificação acadêmica';
        rgaBox.innerHTML = '';
        return;
      }
      var reqId = ++rgaReqGen;
      var params = { rga: rgaVal };
      var instVal = String(form.elements.instituicaoAcademica?.value || '').trim();
      var campVal = String(form.elements.campusAcademico?.value || '').trim();
      var methVal = String(form.elements.metodoIdentificacaoCurso?.value || '').trim();
      if (instVal) params.institution = instVal;
      if (campVal) params.campus = campVal;
      if (methVal) params.identificationMethod = methVal;
      Promise.resolve(api.apiGet('/admin/ingressos-membros/rga', params)).then(function(res) {
        if (reqId !== rgaReqGen || !rgaBox.isConnected) return;
        if (!res || !res.ok || !res.data) { rgaBox.innerHTML = ''; return; }
        var d = res.data;
        var resolvedAcadLbl = d.academicIdLabel || (d.academicIdMeta && d.academicIdMeta.label) || 'Código de identificação acadêmica';
        if (rgaLabelEl) rgaLabelEl.textContent = resolvedAcadLbl;
        if (d.classification === 'AMBIGUOUS_COURSE' && Array.isArray(d.matchedCourses) && d.matchedCourses.length) {
          rgaBox.innerHTML = '<div class="geapa-rga-preview-box"><strong>Mais de um curso corresponde a este ' + esc(resolvedAcadLbl.toLowerCase()) + '. Selecione a instituição/campus:</strong><select data-rga-disambiguate><option value="">Selecione para desambiguar</option>' +
            d.matchedCourses.map(function(c, i) {
              return '<option value="' + i + '" data-inst="' + esc(c.university || c.institution || '') + '" data-camp="' + esc(c.campus || '') + '">' + esc([c.name || c.id, c.university || c.institution, c.campus].filter(Boolean).join(' · ')) + '</option>';
            }).join('') + '</select></div>';
          var sel = rgaBox.querySelector('[data-rga-disambiguate]');
          if (sel) sel.addEventListener('change', function() {
            var opt = sel.options[sel.selectedIndex];
            if (!opt || !opt.value) return;
            if (form.elements.instituicaoAcademica) form.elements.instituicaoAcademica.value = opt.getAttribute('data-inst') || '';
            if (form.elements.campusAcademico) form.elements.campusAcademico.value = opt.getAttribute('data-camp') || '';
            if (form.elements.metodoIdentificacaoCurso) form.elements.metodoIdentificacaoCurso.value = 'MASK';
            runRgaInspect();
          });
          return;
        }
        if (d.classification === 'KNOWN_NOT_ELIGIBLE' || d.classification === 'INVALID_FORMAT' || d.classification === 'UNKNOWN_COURSE') {
          var blockedName = d.course && (d.course.name || d.course.id) ? ' (' + d.course.name + ')' : '';
          var blockedMsg = d.message || (d.classification === 'KNOWN_NOT_ELIGIBLE' ? 'O curso correspondente' + blockedName + ' não está elegível para novos ingressos no catálogo.' : 'O ' + resolvedAcadLbl.toLowerCase() + ' informado não corresponde ao formato cadastrado para o curso.');
          rgaBox.innerHTML = '<div class="geapa-rga-preview-box"><span>' + esc(blockedMsg) + '</span></div>';
          return;
        }
        if (d.classification === 'ELIGIBLE' || (!d.classification && d.course)) {
          var cname = (d.course && (d.course.name || d.course.id)) || '';
          var inst = (d.course && (d.course.university || d.course.institution)) || d.institution || '';
          var camp = (d.course && d.course.campus) || d.campus || '';
          var rawSem = d.derivedEntrySemester || d.entrySemester;
          var sem = rawSem ? (rawSem.year ? rawSem.year + '/' + rawSem.semester : String(rawSem)) : '';
          if (inst && form.elements.instituicaoAcademica && !form.elements.instituicaoAcademica.value) form.elements.instituicaoAcademica.value = inst;
          if (camp && form.elements.campusAcademico && !form.elements.campusAcademico.value) form.elements.campusAcademico.value = camp;
          rgaBox.innerHTML = '<div class="geapa-rga-preview-box"><strong>Identificação acadêmica reconhecida pelo catálogo</strong><span>' + esc([cname, inst, camp, sem ? 'Semestre estimado: ' + sem : ''].filter(Boolean).join(' · ')) + '</span></div>';
          return;
        }
        rgaBox.innerHTML = '';
      }).catch(function() { if (reqId === rgaReqGen && rgaBox.isConnected) rgaBox.innerHTML = ''; });
    }
    var clearFormValidation = function(ev) {
      if (ev && ev.target && (ev.target.name === 'givenNames' || ev.target.name === 'familyNames')) syncFullPreview();
      if (ev && ev.target && ev.target.name === 'rga') {
        if (form.elements.instituicaoAcademica) form.elements.instituicaoAcademica.value = '';
        if (form.elements.campusAcademico) form.elements.campusAcademico.value = '';
        if (form.elements.metodoIdentificacaoCurso) form.elements.metodoIdentificacaoCurso.value = '';
        clearTimeout(rgaTimer);
        rgaTimer = setTimeout(runRgaInspect, 250);
      }
      if (ev && ev.target && ev.target.removeAttribute) ev.target.removeAttribute('aria-invalid');
      var feedback = form.querySelector('[data-member-registration-feedback]');
      if (feedback && feedback.dataset.feedbackKind === 'validation') setFeedback(form, '', '', '');
      if (ev && ev.target && ev.target.name === 'ingressoModalidade') syncRegistrationState();
    };
    form.addEventListener('input', clearFormValidation);
    form.addEventListener('change', clearFormValidation);
    syncFullPreview();
    syncRegistrationState();
    (form.elements.givenNames || form.elements.nomeCompleto).focus();
  }

  function field(name, label, type, required, placeholder, initialValue) {
    return '<label><span>' + esc(label) + '</span><input name="' + name + '" type="' + type + '"' + (required ? ' required' : '') + (placeholder ? ' placeholder="' + esc(placeholder) + '"' : '') + (initialValue ? ' value="' + esc(initialValue) + '"' : '') + '></label>';
  }
  function payload(form) {
    var data = new FormData(form);
    var givenNames = String(data.get('givenNames') || '').trim().replace(/\s+/g, ' ');
    var familyNames = String(data.get('familyNames') || '').trim().replace(/\s+/g, ' ');
    var legacyFull = String(data.get('nomeCompleto') || '').trim().replace(/\s+/g, ' ');
    var nomeCompleto = givenNames ? [givenNames, familyNames].filter(Boolean).join(' ') : legacyFull;
    var out = {
      nomeCompleto: nomeCompleto,
      emailPrincipal: String(data.get('emailPrincipal') || '').trim(),
      rga: String(data.get('rga') || '').trim(),
      telefone: String(data.get('telefone') || '').trim()
    };
    if (givenNames) {
      out.givenNames = givenNames;
      out.familyNames = familyNames || null;
    }
    var instAcad = String(data.get('instituicaoAcademica') || '').trim();
    var campAcad = String(data.get('campusAcademico') || '').trim();
    var methAcad = String(data.get('metodoIdentificacaoCurso') || '').trim();
    if (instAcad) out.instituicaoAcademica = instAcad;
    if (campAcad) out.campusAcademico = campAcad;
    if (methAcad) out.metodoIdentificacaoCurso = methAcad;
    return out;
  }

  function renderProgressBanner(form) {
    var box = form && form.querySelector('[data-registration-progress]');
    if (!box) return;
    if (!onboardingProgress || !onboardingProgress.preRegistered) {
      box.hidden = true;
      box.textContent = '';
      return;
    }
    var doneParts = ['Pré-cadastro salvo (protocolo ' + onboardingProgress.enrollmentId + ')'];
    if (onboardingProgress.admissionConfirmed) {
      doneParts.push('Admissão confirmada' + (onboardingProgress.decisionRef ? ' (' + onboardingProgress.decisionRef + ')' : ''));
    }
    box.hidden = false;
    box.textContent = 'Etapas já confirmadas no Core: ' + doneParts.join(' · ') + '. Tente novamente para concluir apenas a etapa pendente sem duplicar registros.';
  }

  function formatDateDisplay(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '';
    var p = iso.split('-');
    return p[2] + '/' + p[1] + '/' + p[0];
  }

  function renderUnifiedCompletion(mod, progress, lastResponse) {
    var title = mod === 'CONFIRM_AND_SEND'
      ? 'Ingresso confirmado e convite disponibilizado'
      : mod === 'CONFIRM_ONLY'
        ? 'Admissão confirmada e pré-cadastro salvo'
        : 'Pré-cadastro registrado';
    var subtitle = mod === 'CONFIRM_AND_SEND'
      ? 'O candidato já pode acessar seu ingresso com a Conta Google do e-mail cadastrado. O vínculo será ativado somente após aceite e conclusão cadastral.'
      : (lastResponse && lastResponse.message) || 'O vínculo será ativado somente após o aceite e a conclusão cadastral.';
    var categoryText = progress.membershipType === 'MEMBRO_EFETIVO'
      ? 'Membro efetivo'
      : progress.membershipType === 'MEMBRO_INGRESSANTE'
        ? 'Membro ingressante'
        : 'Aguardando definição do RH';
    var invitationText = progress.invitationSent
      ? 'Convite disponível no Portal (/#/ingresso)'
      : mod === 'CONFIRM_ONLY'
        ? 'Não disponibilizado nesta etapa'
        : 'Aguardando confirmação/envio';
    var rows = [
      '<dt>Protocolo do ingresso</dt><dd>' + esc(progress.enrollmentId || '') + '</dd>',
      '<dt>Pré-cadastro</dt><dd>Registrado no Core</dd>',
      '<dt>Admissão pelo RH</dt><dd>' + esc(progress.admissionConfirmed ? categoryText + (progress.decisionRef ? ' · ' + progress.decisionRef : '') + (progress.approvedOn ? ' (' + formatDateDisplay(progress.approvedOn) + ')' : '') : 'Aguardando confirmação pelo RH') + '</dd>',
      '<dt>Convite no Portal</dt><dd>' + esc(invitationText) + '</dd>'
    ];
    if (progress.invitationSent) {
      rows.push('<dt>Comunicação por e-mail</dt><dd>' + esc(notificationMode() === 'DRY_RUN' ? 'Nenhum e-mail enviado automaticamente (modo DRY_RUN)' : 'Nenhum e-mail enviado automaticamente') + '</dd>');
    } else {
      rows.push('<dt>Status</dt><dd>Aguardando convite e conclusão</dd>');
    }
    content().innerHTML =
      '<div class="member-registration-success">' +
      '<strong>' + esc(title) + '</strong>' +
      '<p>' + esc(subtitle) + '</p>' +
      '<dl>' + rows.join('') + '</dl>' +
      '<p>O cadastro ainda não gera presenças, faltas ou obrigações.</p>' +
      '<div class="member-registration-success-actions">' +
      '<button type="button" class="primary-button" data-member-registration-close>Concluir</button>' +
      (canSeeInvitations() ? '<button type="button" class="secondary-button" data-member-invitations-open>Abrir Acompanhamento de ingressos</button>' : '') +
      '</div></div>';
  }

  function registrationError(error) {
    var code=error?.errorCode||error?.code;
    if(code==='ADMISSION_APPROVAL_REQUIRED')return 'Este pré-cadastro exige uma aprovação de admissão vinculada ou seleção do fluxo sem aprovação prévia. Seus dados foram preservados; confira os dados de admissão antes de tentar novamente.';
    if(code==='HUMAN_DECISION_REQUIRED')return 'É necessário registrar e confirmar expressamente a decisão humana de admissão (categoria, data, justificativa e confirmação). Seus dados foram preservados.';
    if(code==='ADMISSION_APPROVAL_INACTIVE')return 'A aprovação de admissão informada está inativa ou revogada. Seus dados foram preservados; verifique a aprovação vigente com o RH antes de tentar novamente.';
    if(code==='ADMISSION_APPROVAL_AMBIGUOUS')return 'Foram encontradas múltiplas aprovações compatíveis para este candidato. Seus dados foram preservados; verifique a referência de aprovação no Acompanhamento de ingressos antes de prosseguir.';
    if(code==='ADMISSION_CATEGORY_INVALID')return 'A categoria de ingresso informada não corresponde à aprovação de admissão ou não é permitida para este cadastro. Seus dados foram preservados; ajuste a categoria e tente novamente.';
    if(code==='REGISTRATION_IDENTITY_CONFLICT')return 'O e-mail e o RGA apresentam uma divergência de identidade cadastral. Confira os dados; nenhum novo cadastro será criado enquanto a divergência persistir.';
    if(['RECONCILIATION_REQUIRED','COMMAND_RECONCILIATION_REQUIRED','REQUEST_TIMEOUT','COMMAND_PENDING'].includes(code))return 'Operação anterior pendente de confirmação. Seus dados foram preservados. Tente salvar novamente para recuperar o mesmo envio, sem criar outro cadastro.';
    if(['SERVICE_UNAVAILABLE','OFFLINE_NOT_ALLOWED','APP_CHECK_UNAVAILABLE'].includes(code))return 'Serviço temporariamente indisponível. Seus dados foram preservados. Tente novamente em instantes.';
    if(['AUTH_REFRESH_REQUIRED','AUTH_BINDING_INVALID','STALE_AUTHORIZATION'].includes(code))return 'Acesso em revalidação. Seus dados foram preservados; aguarde a confirmação da sessão e tente novamente.';
    if(code==='OPERATION_CONFLICT')return 'Há um cadastro ou envio anterior que precisa ser conferido. Consulte o Acompanhamento de ingressos antes de tentar cadastrar novamente.';
    if(['AUTHORIZATION_DENIED','ACCESS_REVOKED','M13_AUTHZ_DENIED','FORBIDDEN'].includes(code))return 'Sua autorização não permite este pré-cadastro. Nenhuma nova operação foi confirmada.';
    return error?.message||'Não foi possível confirmar o pré-cadastro. Seus dados foram preservados.';
  }
  async function submit(form) {
    var state = registrationAvailability();
    if (!state.canSubmit) {
      setFeedback(form, state.message, state.reason === 'BUSY' || state.reason === 'REVALIDATING' ? 'status' : 'error', state.reason === 'BUSY' ? 'busy' : 'session');
      syncRegistrationState();
      return;
    }
    var hasNameInput = Boolean(String(form.elements.givenNames?.value || '').trim() || String(form.elements.nomeCompleto?.value || '').trim());
    var identityEls = ['emailPrincipal', 'telefone', 'rga'].map(function(n) { return form.elements[n]; });
    var identityOk = hasNameInput && identityEls.every(function(el) { return !el || typeof el.checkValidity !== 'function' || el.checkValidity(); });
    if (!identityOk) {
      if (!hasNameInput && form.elements.givenNames?.setAttribute) form.elements.givenNames.setAttribute('aria-invalid', 'true');
      if (typeof form.reportValidity === 'function') form.reportValidity();
      setFeedback(form, 'Confira os campos obrigatórios: informe nome(s), e-mail principal válido, telefone e RGA.', 'error', 'validation');
      return;
    }
    var selectedMod = selectedModality(form);
    if (selectedMod !== 'PRE_REGISTER_ONLY' && !canConfirmAdmission()) {
      setFeedback(form, 'Sua autorização não permite confirmar admissão pelo RH. Selecione "Salvar apenas pré-cadastro".', 'error', 'session');
      return;
    }
    var decision = null;
    if (selectedMod !== 'PRE_REGISTER_ONLY' && !(onboardingProgress && onboardingProgress.admissionConfirmed)) {
      decision = validateDecisionInputs(
        form.elements.admissionCategory,
        form.elements.admissionDate,
        form.elements.admissionReason,
        form.elements.admissionConfirmed,
        form.querySelector('[data-member-registration-feedback]')
      );
      if (!decision) return;
    }

    var epoch = viewEpoch;
    busy = true;
    modal().setAttribute('aria-busy', 'true');
    syncRegistrationState();
    try {
      var identityPayload = onboardingProgress && onboardingProgress.identity ? onboardingProgress.identity : payload(form);
      var lastResponse = null;

      if (!onboardingProgress || !onboardingProgress.preRegistered) {
        setFeedback(form, selectedMod === 'PRE_REGISTER_ONLY'
          ? 'Operação em processamento. Aguarde a confirmação do pré-cadastro.'
          : 'Operação em processamento (etapa 1: registrando pré-cadastro no Core)...', 'status', 'busy');
        var regRes = await api.apiPost('/admin/ingressos-membros/cadastrar', { payload: JSON.stringify(identityPayload) });
        if (epoch !== viewEpoch) return;
        if (!regRes || regRes.ok !== true) throw regRes || new Error('Nao foi possivel cadastrar.');
        lastResponse = regRes;
        onboardingProgress = {
          identity: identityPayload,
          enrollmentId: regRes.data && regRes.data.idIngresso || '',
          revision: Number(regRes.data && regRes.data.revision || 1),
          preRegistered: true,
          admissionConfirmed: false,
          decisionRef: null,
          approvedOn: null,
          membershipType: null,
          invitationSent: false
        };
        pendingReconciliation = false;
        document.dispatchEvent(new CustomEvent('portal:memberregistered'));
      }

      if (selectedMod !== 'PRE_REGISTER_ONLY' && !onboardingProgress.admissionConfirmed) {
        if (!onboardingProgress.enrollmentId) throw new Error('Protocolo do pré-cadastro ausente para confirmação da admissão.');
        setFeedback(form, 'Etapa 2: confirmando admissão pelo RH...', 'status', 'busy');
        var admRes = await api.apiPost('/admin/ingressos-membros/convite', {
          payload: JSON.stringify({
            enrollmentId: onboardingProgress.enrollmentId,
            revision: onboardingProgress.revision,
            action: 'CONFIRM_ADMISSION',
            reason: decision.reason,
            membershipType: decision.membershipType,
            approvedOn: decision.approvedOn,
            confirmed: true
          })
        });
        if (epoch !== viewEpoch) return;
        if (!admRes || admRes.ok !== true) throw admRes || new Error('Não foi possível confirmar a admissão.');
        lastResponse = admRes;
        onboardingProgress.admissionConfirmed = true;
        onboardingProgress.revision += 1;
        onboardingProgress.decisionRef = admRes.data && admRes.data.decisionRef || null;
        onboardingProgress.approvedOn = decision.approvedOn;
        onboardingProgress.membershipType = decision.membershipType;
      }

      if (selectedMod === 'CONFIRM_AND_SEND' && !onboardingProgress.invitationSent) {
        if (!canSendInvitation()) throw Object.assign(new Error('Disponibilização imediata indisponível nesta sessão.'), { errorCode: 'ADMISSION_APPROVAL_REQUIRED' });
        setFeedback(form, 'Etapa 3: disponibilizando convite no Portal...', 'status', 'busy');
        var sendRes = await api.apiPost('/admin/ingressos-membros/convite', {
          payload: JSON.stringify({
            enrollmentId: onboardingProgress.enrollmentId,
            revision: onboardingProgress.revision,
            action: 'SEND',
            reason: 'Disponibilização integrada de convite no Portal'
          })
        });
        if (epoch !== viewEpoch) return;
        if (!sendRes || sendRes.ok !== true) throw sendRes || new Error('Não foi possível disponibilizar o convite.');
        lastResponse = sendRes;
        onboardingProgress.invitationSent = true;
        onboardingProgress.revision += 1;
      }

      pendingReconciliation = false;
      var completedProgress = onboardingProgress;
      onboardingProgress = null;
      modal().removeAttribute('data-geapa-dirty');
      renderUnifiedCompletion(selectedMod, completedProgress, lastResponse);
      toast('success', selectedMod === 'CONFIRM_AND_SEND'
        ? 'Ingresso confirmado e convite disponível no Portal.'
        : selectedMod === 'CONFIRM_ONLY'
          ? 'Pré-cadastro salvo e admissão confirmada pelo RH.'
          : 'Pré-cadastro salvo. Vínculo ainda não ativado.');
    } catch (error) {
      if (epoch !== viewEpoch) return;
      var code = error && (error.errorCode || error.code);
      if (['RECONCILIATION_REQUIRED', 'COMMAND_RECONCILIATION_REQUIRED', 'REQUEST_TIMEOUT', 'COMMAND_PENDING'].includes(code)) {
        pendingReconciliation = true;
      }
      renderProgressBanner(form);
      var errMessage = onboardingProgress && onboardingProgress.preRegistered
        ? invitationError(error, onboardingProgress.admissionConfirmed ? 'SEND' : 'CONFIRM_ADMISSION')
        : registrationError(error);
      setFeedback(form, errMessage, 'error', pendingReconciliation ? 'reconciliation' : 'error');
    } finally {
      if (epoch === viewEpoch) {
        busy = false;
        modal()?.removeAttribute('aria-busy');
        syncRegistrationState();
      }
    }
  }

  function toast(type, message) { if (ui && ui.mostrarToast) ui.mostrarToast({ type: type, title: 'Cadastro de membro', message: message, persistent: type === 'error' }); }
  document.addEventListener('click', function(event) { var target = event.target.closest('[data-member-registration-open],[data-member-registration-close],[data-member-registration-retry],[data-member-invitations-open],[data-member-invitations-more],[data-invitation-action]'); if (!target) return; if(target.hasAttribute('data-invitation-action')){ if(target.dataset.invitationAction==='CONFIRM_ADMISSION'&&target.closest('form[data-admission-decision]'))return; invitationAction(target); } else if(target.hasAttribute('data-member-invitations-open'))openInvitations(false);else if(target.hasAttribute('data-member-invitations-more'))openInvitations(true);else if (target.hasAttribute('data-member-registration-open')) { ensureModal().querySelector('#member-registration-title').textContent='Registrar ingresso';open(); } else if (target.hasAttribute('data-member-registration-retry')) {if(mode==='invitations')openInvitations(false);else open();} else close(); });
  document.addEventListener('submit', function(event) { var decisionForm = event.target.closest('form[data-admission-decision]'); if (decisionForm) { event.preventDefault(); var submitBtn = decisionForm.querySelector('[data-invitation-action="CONFIRM_ADMISSION"]'); if (submitBtn) invitationAction(submitBtn); return; } var form = event.target.closest('[data-member-registration-form]'); if (!form) return; event.preventDefault(); submit(form); });
  document.addEventListener('portal:act-session-suspended',function(){sessionSuspended=true;syncRegistrationState();syncInvitationState();});
  document.addEventListener('portal:members-session-unavailable',function(){membersUnavailable=true;syncRegistrationState();syncInvitationState();});
  document.addEventListener('portal:members-session-ready',function(){sessionSuspended=false;membersUnavailable=false;syncRegistrationState();syncInvitationState();if(refreshInvitationsWhenReady&&canSeeInvitations()&&!busy){refreshInvitationsWhenReady=false;var node=modal();if(node&&!node.hidden&&mode==='invitations')openInvitations(false);}});
  document.addEventListener('portal:dialog-session-state',function(event){if(event.target===modal()){syncRegistrationState();syncInvitationState();}});
  document.addEventListener('portal:act-session-cleared',function(){viewEpoch++;busy=false;sessionSuspended=false;membersUnavailable=false;pendingReconciliation=false;pendingInvitationReconciliation=false;pendingInvitationNotice=null;onboardingProgress=null;refreshInvitationsWhenReady=false;invitations=[];invitationCursor=null;var node=modal();if(node){global.PortalDesign.closeDetailDialog(node,true);node.removeAttribute('aria-busy');node.querySelector('[data-member-registration-content]').replaceChildren();}document.body.classList.remove('modal-open');});
  document.addEventListener('portal:navigationchange',function(){if(modal()&&!modal().hidden)global.PortalDesign.closeDetailDialog(modal(),true);});
  global.PortalGeapaMemberRegistration = Object.freeze({ renderAction: renderAction, open: open });
})(window);
