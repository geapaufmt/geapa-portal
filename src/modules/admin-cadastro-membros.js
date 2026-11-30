/** Pré-cadastro administrativo: rascunho sem vínculo ou aprovação prévia. */
(function configurarCadastroMembros(global) {
  'use strict';
  var api = global.PortalGeapaApi; var ui = global.PortalGeapaUi; var busy = false; var invitations = []; var invitationCursor = null; var mode = "registration"; var viewEpoch = 0; var refreshInvitationsWhenReady = false; var sessionSuspended = false; var membersUnavailable = false; var pendingReconciliation = false;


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

  function setFeedback(form, message, tone, kind) {
    var feedback = form && form.querySelector('[data-member-registration-feedback]');
    if (!feedback) return;
    feedback.textContent = message || '';
    feedback.className = 'member-registration-feedback' + (tone === 'error' ? ' is-error' : tone === 'status' ? ' is-status' : '');
    if (kind) feedback.dataset.feedbackKind = kind; else delete feedback.dataset.feedbackKind;
  }

  function syncRegistrationState() {
    var node = modal();
    if (!node || node.hidden || mode !== 'registration') return;
    var form = node.querySelector('[data-member-registration-form]');
    if (!form) return;
    var state = registrationAvailability();
    var button = form.querySelector('[data-member-registration-submit]');
    if (button) {
      button.disabled = !state.canSubmit;
      button.textContent = busy ? 'Cadastrando...' : 'Salvar pré-cadastro';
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

  function canSeeInvitations(){return enabled()||global.PortalGeapaConfig?.ENABLE_MEMBER_REGISTRATION===true&&global.PortalGeapaAuth?.hasPermissao('membros:supervisionar_ingressos');}
  function renderAction() {
    return (enabled() ? '<button class="primary-button compact-button" type="button" data-member-registration-open>Pré-cadastrar membro</button>' : '')+(canSeeInvitations()?'<button class="secondary-button compact-button" type="button" data-member-invitations-open>Convites de ingresso</button>' : '');
  }

  function esc(value) { return ui.escaparHtml(String(value == null ? '' : value)); }
  function modal() { return document.getElementById('member-registration-modal'); }

  function ensureModal() {
    if (modal()) return modal();
    var node = document.createElement('div'); node.id = 'member-registration-modal'; node.className = 'modal-backdrop member-registration-modal'; node.hidden = true;
    node.innerHTML = '<section class="modal-panel member-registration-card" role="dialog" aria-modal="true" aria-labelledby="member-registration-title"><header class="modal-topbar"><div><p class="eyebrow">Cadastro inicial</p><h2 id="member-registration-title">Pré-cadastrar membro</h2></div><button type="button" class="icon-button" data-member-registration-close aria-label="Fechar">&times;</button></header><div data-member-registration-content></div></section>';
    node.setAttribute('data-geapa-protect-draft','');node.setAttribute('data-members-dialog','');document.body.appendChild(node); return node;
  }

  function open() {
    if (busy) return toast('error', 'Operação em processamento. Aguarde a conclusão antes de abrir outro pré-cadastro.');
    if (!enabled()) {
      var availability = registrationAvailability();
      return toast('error', availability.message || 'O cadastro de membros não está disponível para esta sessão.');
    }
    mode='registration';pendingReconciliation=false;var epoch=++viewEpoch;var node = ensureModal();node.querySelector('#member-registration-title').textContent='Pré-cadastrar membro'; show(node);
    renderForm();
  }

  // Invitation commands must retain their view epoch while the session proof renews.
  // The shared dialog controller suspends actions; hard revocation still closes it.
  function show(node){node.setAttribute('data-geapa-protect-draft','');node.setAttribute('data-members-dialog','');node.removeAttribute('data-geapa-dirty');global.PortalDesign.openDetailDialog(node,function(){viewEpoch++;pendingReconciliation=false;invitations=[];invitationCursor=null;node.querySelector('[data-member-registration-content]').replaceChildren();});}
  function close() { if (busy) return; global.PortalDesign.closeDetailDialog(modal()); }
  function openInvitations(more) {
    if (!canSeeInvitations() || busy) return;
    mode='invitations';var epoch=++viewEpoch;
    var node = ensureModal(); show(node);
    node.querySelector('#member-registration-title').textContent = 'Convites de ingresso';
    if (!more) { invitations = []; invitationCursor = null; }
    renderLoading();
    api.apiGet('/admin/ingressos-membros', invitationCursor ? {cursor:invitationCursor} : {}).then(function(response) {
      if (!response || response.ok !== true) throw response || new Error('Não foi possível consultar os convites.');
      if(epoch!==viewEpoch||!canSeeInvitations())return;invitations = invitations.concat(response.data.items || []); invitationCursor = response.data.nextCursor;
      var ds=global.PortalDesign,labels=global.PortalMemberDesign.invitationLabels;
      var filters='<label>Status<select data-geapa-collection-filter><option value="">Todos</option>'+Object.entries(labels).map(function(v){return '<option value="'+esc(v[0])+'">'+esc(v[1])+'</option>';}).join('')+'</select></label>';
      content().innerHTML='<div class="geapa-admin">'+ds.collectionSearch('Buscar nos convites carregados','<div class="geapa-record-grid geapa-invitation-grid">'+invitations.map(global.PortalMemberDesign.invitationCard).join('')+'</div>','Busca e filtros consideram os convites já carregados. Use Carregar mais para consultar a próxima página.',filters)+(!invitations.length?'<p class="empty-state">Nenhum convite cadastrado.</p>':'')+'</div><div class="member-registration-feedback" data-member-registration-feedback role="status"></div><div class="portal-modal-actions">'+(invitationCursor?'<button type="button" class="secondary-button" data-member-invitations-more>Carregar mais</button>':'')+'<button type="button" class="secondary-button" data-member-registration-close>Fechar</button></div>';
      ds.mountCollectionSearch(content());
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
    }).catch(function(error) { if(epoch===viewEpoch&&canSeeInvitations())renderError(error); });
  }
  function invitationAction(button) {
    if (!canSeeInvitations() || busy) return;
    var card = button.closest('[data-enrollment-id]'),v=invitations.find(function(v){return v.enrollmentId===card.dataset.enrollmentId;}),action=button.dataset.invitationAction;
    if (!v) return;
    var reason=action==='ACKNOWLEDGE'?'Ciência da Presidência':'Envio administrativo de convite de ingresso';
    var patch={};
    if(action==='CONFIRM_ADMISSION'){
      if(!v.canConfirmAdmission)return;
      var decision=card.querySelector('[data-admission-decision]');
      if(!decision){
        decision=document.createElement('section');decision.dataset.admissionDecision='';
        decision.innerHTML='<h4>Confirmação da admissão pelo RH</h4><p>Registre sua decisão para este cadastro. O vínculo só será ativado após o aceite e a conclusão cadastral da pessoa.</p><label>Categoria de entrada<select data-admission-category required><option value="">Selecione a categoria</option><option value="MEMBRO_INGRESSANTE">Membro ingressante</option><option value="MEMBRO_EFETIVO">Membro efetivo</option></select></label><label>Data da decisão<input type="date" data-admission-date required></label><label>Observação da decisão<textarea data-admission-reason minlength="10" maxlength="500" required></textarea></label><label><input type="checkbox" data-admission-confirmed required>Confirmo a admissão desta pessoa na categoria informada.</label>';
        var options=button.closest('[data-geapa-options]');if(options)options.open=false;
        card.appendChild(decision);modal().setAttribute('data-geapa-dirty','');button.textContent='Registrar confirmação';button.classList.add('primary-button');decision.appendChild(button);decision.querySelector('select').focus();return;
      }
      var fields=Array.from(decision.querySelectorAll('input,select,textarea'));
      for(var item of fields)if(!item.reportValidity())return;
      reason=decision.querySelector('[data-admission-reason]').value.trim();if(!reason)return;
      patch={membershipType:decision.querySelector('[data-admission-category]').value,approvedOn:decision.querySelector('[data-admission-date]').value,confirmed:decision.querySelector('[data-admission-confirmed]').checked};
    }
    if(['CANCEL','AMEND','REQUEST_CORRECTION','RESOLVE_CORRECTION'].includes(action)){
      var field=card.querySelector('[data-invitation-cancel-reason]');
      if(!field||field.dataset.action!==action){if(field)field.parentElement.remove();modal().setAttribute('data-geapa-protect-draft','');var label=document.createElement('label');label.innerHTML='<span>Motivo ou correção cadastral</span><input type="text" maxlength="500" required data-invitation-cancel-reason>';if(action==='AMEND'){
        label.insertAdjacentHTML('afterbegin','<span>Campo a corrigir</span><select data-amend-field><option value="fullName">Nome completo</option><option value="phone">Telefone</option><option value="rga">RGA</option>'+(v.status==='ACCEPTED'?'':'<option value="email">E-mail</option>')+'</select><span>Valor correto</span><input data-amend-value maxlength="180" required>');
      }card.appendChild(label);button.textContent='Confirmar registro';label.querySelector('[data-invitation-cancel-reason]').dataset.action=action;label.querySelector('input').focus();return;}
      if(action==='AMEND'){var value=card.querySelector('[data-amend-value]');if(!value.reportValidity())return;patch={field:card.querySelector('[data-amend-field]').value,value:value.value.trim()};}
      reason=field.value; if(!reason.trim()){field.reportValidity();return;}
    }
    var epoch=viewEpoch;
    if (reason===null || !String(reason).trim()) return;
    busy=true;modal().setAttribute('aria-busy','true');var buttons=Array.from(content().querySelectorAll('button'));buttons.forEach(function(b){b.disabled=true;});
    api.apiPost('/admin/ingressos-membros/convite',{payload:JSON.stringify(Object.assign({enrollmentId:v.enrollmentId,revision:v.revision,action:action,reason:String(reason).trim()},patch))}).then(function(response){
      if(epoch!==viewEpoch)return;if(!canSeeInvitations()){refreshInvitationsWhenReady=true;return;}if(!response||response.ok!==true)throw response||new Error('Não foi possível confirmar o convite.');busy=false;modal().removeAttribute('aria-busy');modal().removeAttribute('data-geapa-dirty');toast('success',['SEND','RESEND'].includes(action)?'Convite disponível no Portal. Nenhum e-mail foi enviado.':response.message);openInvitations(false);
    }).catch(function(error){if(epoch!==viewEpoch)return;if(!canSeeInvitations()){refreshInvitationsWhenReady=true;return;}var feedback=content().querySelector('[data-member-registration-feedback]');if(feedback)feedback.textContent=error.message||'Não foi possível confirmar o envio. Tente novamente para recuperar a mesma operação.';}).finally(function(){if(epoch===viewEpoch){busy=false;modal()?.removeAttribute('aria-busy');}buttons.forEach(function(b){if(b.isConnected)b.disabled=false;});});
  }
  function content() { return ensureModal().querySelector('[data-member-registration-content]'); }
  function renderLoading() { content().innerHTML = '<div class="member-registration-state">Carregando catalogos oficiais...</div>'; }
  function renderError(error) { content().innerHTML = '<div class="member-registration-state member-registration-error"><strong>Nao foi possivel preparar o cadastro</strong><p>' + esc(error && error.message || 'Catalogo indisponivel.') + '</p><button type="button" class="secondary-button" data-member-registration-retry>Tentar novamente</button></div>'; }

  function renderForm() {

    content().innerHTML = [
      '<form data-member-registration-form novalidate>',
      '<div class="member-registration-scroll">',
      '<div class="member-registration-grid">',
      field('nomeCompleto', 'Nome completo', 'text', true),
      field('emailPrincipal', 'E-mail principal', 'email', true), field('telefone', 'Telefone/WhatsApp', 'tel', true),
      field('rga', 'RGA', 'text', true),
      '<p class="section-note">O pré-cadastro registra um rascunho. Não exige documento anterior e não ativa vínculo nem acesso institucional.</p>',
      '</div>',

      '</div>',
      '<div class="member-registration-feedback" data-member-registration-feedback role="status" aria-live="polite"></div>',
      '<div class="portal-modal-actions"><button type="button" class="secondary-button" data-member-registration-close>Cancelar</button><button type="submit" class="primary-button" data-member-registration-submit>Salvar pré-cadastro</button></div>',
      '</form>'
    ].join('');
    var form = content().querySelector('form');
    form.addEventListener('input', function() {
      var feedback = form.querySelector('[data-member-registration-feedback]');
      if (feedback && feedback.dataset.feedbackKind === 'validation') setFeedback(form, '', '', '');
    });
    syncRegistrationState();
    form.elements.nomeCompleto.focus();
  }

  function field(name, label, type, required, placeholder) {
    return '<label><span>' + esc(label) + '</span><input name="' + name + '" type="' + type + '"' + (required ? ' required' : '') + (placeholder ? ' placeholder="' + esc(placeholder) + '"' : '') + '></label>';
  }
  function payload(form) {
    var data = new FormData(form);
    return Object.fromEntries(['nomeCompleto','emailPrincipal','rga','telefone'].map(function(name) {
      return [name, String(data.get(name) || '').trim()];
    }));
  }

  function registrationError(error) {
    var code=error?.errorCode||error?.code;
    if(['ADMISSION_APPROVAL_REQUIRED','HUMAN_DECISION_REQUIRED','ADMISSION_APPROVAL_INACTIVE','ADMISSION_APPROVAL_AMBIGUOUS','ADMISSION_CATEGORY_INVALID'].includes(code))return 'Não foi possível confirmar este pré-cadastro. Seus dados foram preservados; atualize o acesso e tente novamente.';
    if(code==='REGISTRATION_IDENTITY_CONFLICT')return 'O e-mail e o RGA apresentam uma divergência de identidade cadastral. Confira os dados; nenhum novo cadastro será criado enquanto a divergência persistir.';
    if(['RECONCILIATION_REQUIRED','COMMAND_RECONCILIATION_REQUIRED','REQUEST_TIMEOUT','COMMAND_PENDING'].includes(code))return 'Operação anterior pendente de confirmação. Seus dados foram preservados. Tente salvar novamente para recuperar o mesmo envio, sem criar outro cadastro.';
    if(['SERVICE_UNAVAILABLE','OFFLINE_NOT_ALLOWED','APP_CHECK_UNAVAILABLE'].includes(code))return 'Serviço temporariamente indisponível. Seus dados foram preservados. Tente novamente em instantes.';
    if(['AUTH_REFRESH_REQUIRED','AUTH_BINDING_INVALID','STALE_AUTHORIZATION'].includes(code))return 'Acesso em revalidação. Seus dados foram preservados; aguarde a confirmação da sessão e tente novamente.';
    if(code==='OPERATION_CONFLICT')return 'Há um cadastro ou envio anterior que precisa ser conferido. Consulte os convites de ingresso antes de tentar cadastrar novamente.';
    if(['AUTHORIZATION_DENIED','ACCESS_REVOKED','M13_AUTHZ_DENIED','FORBIDDEN'].includes(code))return 'Sua autorização não permite este pré-cadastro. Nenhuma nova operação foi confirmada.';
    return error?.message||'Não foi possível confirmar o pré-cadastro. Seus dados foram preservados.';
  }
  function submit(form) {
    var state = registrationAvailability();
    if (!state.canSubmit) {
      setFeedback(form, state.message, state.reason === 'BUSY' || state.reason === 'REVALIDATING' ? 'status' : 'error', state.reason === 'BUSY' ? 'busy' : 'session');
      syncRegistrationState();
      return;
    }
    if (!form.reportValidity()) {
      setFeedback(form, 'Confira os campos obrigatórios: informe nome completo, e-mail principal válido, telefone e RGA.', 'error', 'validation');
      return;
    }

    var epoch=viewEpoch;busy = true;modal().setAttribute('aria-busy','true');
    setFeedback(form, 'Operação em processamento. Aguarde a confirmação do pré-cadastro.', 'status', 'busy');
    syncRegistrationState();
    api.apiPost('/admin/ingressos-membros/cadastrar', { payload: JSON.stringify(payload(form)) }).then(function(response) {
      if(epoch!==viewEpoch)return;if (!response || response.ok !== true) throw response || new Error('Nao foi possivel cadastrar.');
      pendingReconciliation = false;
      modal().removeAttribute('data-geapa-dirty');content().innerHTML = '<div class="member-registration-success"><strong>Pré-cadastro registrado</strong><p>' + esc(response.message || 'O vínculo será ativado somente após o aceite e a conclusão cadastral.') + '</p><dl><dt>Protocolo do ingresso</dt><dd>' + esc(response.data && response.data.idIngresso || '') + '</dd><dt>Status</dt><dd>Aguardando convite e conclusão</dd></dl><p>O cadastro ainda não gera presenças, faltas ou obrigações.</p><button type="button" class="primary-button" data-member-registration-close>Concluir</button></div>';
      toast('success', 'Pré-cadastro salvo. Vínculo ainda não ativado.');
      document.dispatchEvent(new CustomEvent('portal:memberregistered'));
    }).catch(function(error) {
      if(epoch!==viewEpoch)return;
      var code = error && (error.errorCode || error.code);
      if (['RECONCILIATION_REQUIRED','COMMAND_RECONCILIATION_REQUIRED','REQUEST_TIMEOUT','COMMAND_PENDING'].includes(code)) pendingReconciliation = true;
      setFeedback(form, registrationError(error), 'error', pendingReconciliation ? 'reconciliation' : 'error');
    }).then(function() { if(epoch===viewEpoch){busy=false;modal()?.removeAttribute('aria-busy');syncRegistrationState();} });
  }

  function toast(type, message) { if (ui && ui.mostrarToast) ui.mostrarToast({ type: type, title: 'Cadastro de membro', message: message, persistent: type === 'error' }); }
  document.addEventListener('click', function(event) { var target = event.target.closest('[data-member-registration-open],[data-member-registration-close],[data-member-registration-retry],[data-member-invitations-open],[data-member-invitations-more],[data-invitation-action]'); if (!target) return; if(target.hasAttribute('data-invitation-action'))invitationAction(target);else if(target.hasAttribute('data-member-invitations-open'))openInvitations(false);else if(target.hasAttribute('data-member-invitations-more'))openInvitations(true);else if (target.hasAttribute('data-member-registration-open')) { ensureModal().querySelector('#member-registration-title').textContent='Pré-cadastrar membro';open(); } else if (target.hasAttribute('data-member-registration-retry')) {if(mode==='invitations')openInvitations(false);else open();} else close(); });
  document.addEventListener('submit', function(event) { var form = event.target.closest('[data-member-registration-form]'); if (!form) return; event.preventDefault(); submit(form); });
  document.addEventListener('portal:act-session-suspended',function(){sessionSuspended=true;syncRegistrationState();});
  document.addEventListener('portal:members-session-unavailable',function(){membersUnavailable=true;syncRegistrationState();});
  document.addEventListener('portal:members-session-ready',function(){sessionSuspended=false;membersUnavailable=false;syncRegistrationState();if(refreshInvitationsWhenReady&&canSeeInvitations()&&!busy){refreshInvitationsWhenReady=false;var node=modal();if(node&&!node.hidden&&mode==='invitations')openInvitations(false);}});
  document.addEventListener('portal:dialog-session-state',function(event){if(event.target===modal())syncRegistrationState();});
  document.addEventListener('portal:act-session-cleared',function(){viewEpoch++;busy=false;sessionSuspended=false;membersUnavailable=false;pendingReconciliation=false;refreshInvitationsWhenReady=false;invitations=[];invitationCursor=null;var node=modal();if(node){global.PortalDesign.closeDetailDialog(node,true);node.removeAttribute('aria-busy');node.querySelector('[data-member-registration-content]').replaceChildren();}document.body.classList.remove('modal-open');});
  document.addEventListener('portal:navigationchange',function(){if(modal()&&!modal().hidden)global.PortalDesign.closeDetailDialog(modal(),true);});
  global.PortalGeapaMemberRegistration = Object.freeze({ renderAction: renderAction, open: open });
})(window);
