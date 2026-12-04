/**
 * Gestao administrativa de Atividades V2.
 *
 * O front-end renderiza contratos sanitizados. Permissao, modelo e campos
 * editaveis sao sempre revalidados no backend antes de qualquer escrita.
 */
(function configurarGestaoAtividades(global) {
  var api = global.PortalGeapaApi;
  var ui = global.PortalGeapaUi;
  var navigation = global.PortalGeapaNavigation;
  var state = {
    active: false,
    loading: false,
    activities: [],
    filterOptions: {},
    details: {},
    filters: {},
    order: "date-desc", page: 1, filtersOpen: false,
    detailRequest: 0, sessionGeneration: 0, pendingFocus: null
  };

  function clearAdminAtividadesState(event){state.sessionGeneration++;state.details={};if(event?.type==='portal:act-session-suspended'&&event.detail?.transient===true)return;state.loading=false;state.activities=[];state.filterOptions={};if(state.active){var el=getContainer();if(el)el.textContent='';}state.active=false;}
  document.addEventListener('portal:act-session-cleared',clearAdminAtividadesState);
  document.addEventListener('portal:act-session-suspended',clearAdminAtividadesState);
  document.addEventListener('portal:act-context-restored',function(){if(state.active&&!state.loading)loadActivities(true);});
  function start() {
    if (!api || !ui || !navigation) return;
    document.addEventListener('portal:navigationchange', function onNavigation(event) {
      var route = event.detail && event.detail.rota;
      state.active = !!(route && route.id === 'admin-atividades');
      if(!state.active)getContainer()?.classList.remove('geapa-admin');
      if (state.active) loadActivities(false);
    });
    document.addEventListener('click', handleClick);
    document.addEventListener('submit', handleSubmit);
    document.addEventListener('change', handleFormControlChange);
    document.addEventListener('input', handleFormControlInput);
    document.addEventListener('portal:atividade-criada', function onActivityCreated(event) {
      state.details = {};
      var activity = event.detail && event.detail.atividade || {};
      toast('success', 'Atividade ' + (activity.idAtividade || '') + ' criada como rascunho.');
      if (state.active) loadActivities(true);
    });
    document.addEventListener('portal:apresentacoes-atualizadas', function onPresentationsUpdated() {
      state.details = {};
      if (state.active) loadActivities(true);
    });
    document.addEventListener('portal:open-activity-realize', function onOpenActivityRealize(event) {
      var idAtividade = event.detail && event.detail.idAtividade;
      if (typeof idAtividade !== 'string' || !idAtividade.trim()) return;
      idAtividade = idAtividade.trim();
      if (state.active) {
        openDetail(idAtividade, true, 'realize');
        return;
      }
      state.pendingFocus = { idAtividade: idAtividade, focusAction: 'realize' };
      if (typeof navigation.irPara === 'function') {
        navigation.irPara('admin-atividades');
      }
    });
    document.addEventListener('portal:open-admin-activity', function onOpenAdminActivity(event) {
      var idAtividade = event.detail && event.detail.idAtividade;
      if (typeof idAtividade !== 'string' || !idAtividade.trim()) return;
      idAtividade = idAtividade.trim();
      if (state.active) {
        openDetail(idAtividade, true, 'rectification');
        return;
      }
      state.pendingFocus = { idAtividade: idAtividade, focusAction: 'rectification' };
      if (typeof navigation.irPara === 'function') {
        navigation.irPara('admin-atividades');
      }
    });
    if (typeof navigation.getRotaAtual === 'function' && navigation.getRotaAtual() === 'admin-atividades') {
      state.active = true;
      loadActivities(false);
    }
  }

  function loadActivities(background) {
    var container = getContainer();
    if (!container || state.loading) return;
    state.loading = true;
    var generation = state.sessionGeneration;
    if (!background) renderShell('<p class="empty-state">Carregando atividades administrativas...</p>');
    api.apiGet('/admin/atividades', { filtros: JSON.stringify({}) })
      .then(function onResponse(response) {
        if(generation!==state.sessionGeneration)return;
        if (!response.ok) throw new Error(response.message || 'Nao foi possivel carregar as atividades.');
        var data = response.data || {};
        state.activities = Array.isArray(data.atividades) ? data.atividades : [];
        state.filterOptions = data.opcoesFiltros || {};
        renderContent();
      })
      .catch(function onError(error) {
        if(generation!==state.sessionGeneration)return;
        renderShell('<p class="empty-state readonly-error">' + escape(adminErrorMessage(error, 'Erro ao carregar atividades.')) + '</p>');
      })
      .then(function done() { if(generation===state.sessionGeneration)state.loading = false; });
  }

  function renderShell(content) {
    var container = getContainer();
    if (!container || !state.active) return;
    container.classList.add('geapa-admin');
    var actions=(global.PortalGeapaAuth?.canCreateActivity?.()?'<button type="button" class="primary-button" data-create-activity>Criar atividade</button>':'')+
      (global.PortalGeapaAuth?.canConfigureActivity?.()?'<button type="button" class="secondary-button" data-admin-config-open>Modelos e regras</button>':'')+
      (global.PortalAdminNavigation?.isDirector()&&!global.PortalGeapaAuth?.canCreateActivity?.()?global.PortalAdminNavigation.restricted('Criar atividade'):'')+
      (global.PortalAdminNavigation?.isDirector()&&!global.PortalGeapaAuth?.canConfigureActivity?.()?global.PortalAdminNavigation.restricted('Modelos e regras'):'');
    container.innerHTML = '<div class="geapa-pattern geapa-pattern-list">' + global.PortalDesign.header('Atividades','Calendário, organização, realização e acompanhamento das atividades.',actions)+
      '<div class="portal-feedback-slot" data-admin-activities-feedback hidden></div>'+content+'</div>';
  }

  function renderContent() {
    var ds=global.PortalDesign, filtered=filterActivities(state.activities,state.filters);
    var sorted=ds.ordered(filtered,state.order,{title:v=>v.tituloPublico||'',date:v=>/^\d{4}-\d{2}-\d{2}/.test(v.dataAtividade||'')?v.dataAtividade:'',id:v=>v.idAtividade});
    var page=ds.pageOf(sorted,state.page);state.page=page.page;
    renderShell(renderFilters()+ds.summary(page.total,page.total===1?'atividade encontrada':'atividades encontradas',page.page,page.pages)+renderTable(page.items)+ds.pagination(page.page,page.pages,'data-admin-activities-page'));
    if (state.pendingFocus && state.pendingFocus.idAtividade) {
      var pending = state.pendingFocus;
      state.pendingFocus = null;
      openDetail(pending.idAtividade, true, pending.focusAction || 'realize');
    }
  }

  function renderFilters() {
    var options=state.filterOptions||{},ds=global.PortalDesign;
    var fields=[filterSelect('statusOperacional','Status operacional',options.statusOperacionais),filterSelect('statusPublicacao','Publicação',options.statusPublicacao),
      filterSelect('visibilidade','Visibilidade',options.visibilidades),filterSelect('ciclo','Semestre letivo',options.ciclos),filterSelect('modelo','Modelo',options.modelos),
      filterSelect('tipo','Tipo',options.tipos),filterSelect('subtipo','Subtipo',options.subtipos),filterSelect('pendencia','Pendência',['TITULO_EIXO','MATERIAL','FOTO_REUNIAO'])].join('');
    return '<form class="geapa-list-toolbar-box" data-admin-activity-filters>'+ds.filters(filterText('texto','Buscar atividades','Título, ID, modelo ou responsável'),ds.sortField(state.order),fields,ds.activeFilters(state.filters),state.filtersOpen,
      '<button type="button" data-admin-clear-filters>Limpar filtros</button>')+'</form>';
  }

  function filterText(name, label, placeholder) {
    return '<label><span>' + escape(label) + '</span><input data-pwa-ignore-dirty type="search" name="' + name + '" value="' + escape(state.filters[name] || '') + '" placeholder="' + escape(placeholder) + '"></label>';
  }

  function filterSelect(name, label, values) {
    var selected = String(state.filters[name] || '');
    var list = Array.isArray(values) ? values : [];
    return [
      '<label><span>' + escape(label) + '</span><select data-pwa-ignore-dirty name="' + name + '">',
      '<option value="">Todos</option>',
      list.map(function option(value) {
        return '<option value="' + escape(value) + '"' + (String(value) === selected ? ' selected' : '') + '>' + escape(formatLabel(value)) + '</option>';
      }).join(''),
      '</select></label>'
    ].join('');
  }

  function renderDimensionBadges(dims) {
    if (!dims || typeof dims !== 'object') return '';
    var ds = global.PortalDesign;
    var order = [
      ['planejamento', 'Planej.'],
      ['publicacao', 'Public.'],
      ['realizacao', 'Realiz.'],
      ['frequencia', 'Chamada'],
      ['documentacao', 'Docum.']
    ];
    return order.map(function(entry) {
      var d = dims[entry[0]];
      if (!d || !d.rotulo) return '';
      var label = entry[1] + ': ' + d.rotulo;
      if (ds && ds.statusBadge && ds.statusToneFor) return ds.statusBadge(label, ds.statusToneFor(d.estado || d.rotulo, 'activity'));
      return '<span class="geapa-badge geapa-badge--neutral">' + escape(label) + '</span>';
    }).filter(Boolean).join('');
  }

  function renderTable(items) {
    var ds=global.PortalDesign;
    if(!items.length)return ds.emptyState({title:'Nenhuma atividade encontrada',description:'Ajuste os filtros ou crie uma nova atividade.'});
    return '<div class="geapa-record-grid">'+items.map(function(item){
      var dataFmt=ds.formatDatePtBr?ds.formatDatePtBr(item.dataAtividade,'Não informada'):(ui.formatarData(item.dataAtividade)||'Não informada');
      var opBadge=ds.statusBadge?ds.statusBadge(formatLabel(item.statusOperacional),ds.statusToneFor(item.statusOperacional,'activity')):ds.badge(formatLabel(item.statusOperacional));
      var confBadge=item.estadoConferencia==='CONFERIDA'?(ds.statusBadge?ds.statusBadge('CONFERIDA',ds.statusToneFor('CONFERIDA','activity')):ds.badge('CONFERIDA',true)):'';
      var dimBadges=renderDimensionBadges(item.dimensoesOperacionais);
      return ds.card({id:item.idAtividade,title:item.tituloPublico||'Atividade',titleAttribute:'data-admin-open',
        headHtml:'<button type="button" class="secondary-button compact-button" data-admin-options="'+escape(item.idAtividade)+'" aria-haspopup="dialog" aria-expanded="false" aria-label="Opções de '+escape(item.tituloPublico||item.idAtividade)+'">Opções</button>',
        factsHtml:ds.fact('Data',dataFmt)+ds.fact('Horário',[item.horarioInicio,item.horarioFim].filter(Boolean).join(' – '))+
          ds.fact('Modelo',item.nomeModeloPortal||formatLabel(item.subtipoAtividade))+ds.fact('Responsável',item.nomePessoaPrincipalPublico),
        statusHtml:opBadge+confBadge+dimBadges,
        footerHtml:'<span>'+escape(formatLabel(item.statusPublicacaoPortal))+' · '+escape(formatLabel(item.visibilidadePortal))+'</span><span>'+renderPending(getActivePendencies(item))+'</span>'
      });
    }).join('')+'</div>';
  }

  function translatePendingChip(item) {
    var kind = pendingKind(item);
    var status = item && typeof item === 'object' && typeof item.status === 'string' ? item.status : '';
    var statusUpper = status.toUpperCase();
    if (kind === 'CONTINUIDADE') {
      var contLabels = {
        BLOCKED: 'Continuidade pré-realização bloqueada',
        CONNECTED: 'Continuidade operacional vinculada',
        PLANNING_REFERENCE_REQUIRED: 'Aguardando conclusão do planejamento'
      };
      return (item && item.statusRotulo) || contLabels[statusUpper] || ('Continuidade: ' + formatLabel(status));
    }
    var statusLabels = {
      OPCIONAL: 'Opcional neste ciclo',
      NAO_SE_APLICA: 'Sem obrigatoriedade',
      NAO_RECONSTRUIDO: 'Não reconstruído no histórico',
      REGISTRO_DOCUMENTAL: 'Registrado documentalmente',
      REFERENCIA_HISTORICA: 'Referência histórica'
    };
    var labelStatus = statusLabels[statusUpper] || formatLabel(status);
    return formatLabel(kind || 'PENDENCIA') + (labelStatus ? ': ' + labelStatus : '');
  }

  function renderPending(pending) {
    var items = Array.isArray(pending) ? pending : [];
    return items.length ? items.map(function(item) {
      var statusUpper = String((item && item.status) || '').toUpperCase();
      var badgeCls = ['OPCIONAL', 'NAO_SE_APLICA', 'CONNECTED'].indexOf(statusUpper) >= 0 ? 'geapa-badge geapa-badge--neutral' : 'geapa-badge geapa-badge--pending';
      return '<span class="' + badgeCls + '">' + escape(translatePendingChip(item)) + '</span>';
    }).join('') : '<span class="geapa-badge geapa-badge--neutral">Sem pendências</span>';
  }

  function renderQuickActions(item) {
    if (item.somenteConsulta || !item.podeEditar) return '';
    if (item.somenteConsulta) return '';
    var operational = String(item.statusOperacional || '').toUpperCase();
    var publication = String(item.statusPublicacaoPortal || '').toUpperCase();
    if (operational === 'CANCELADA' || operational === 'ARQUIVADA') {
      return '<button class="secondary-button compact-button" type="button" data-admin-state-action="reabrir" data-id-atividade="' + escape(item.idAtividade) + '">Reabrir</button>';
    }
    if (publication === 'PUBLICADA') {
      return '<button class="secondary-button compact-button" type="button" data-admin-state-action="ocultar" data-id-atividade="' + escape(item.idAtividade) + '">Ocultar</button>';
    }
    return '<button class="secondary-button compact-button" type="button" data-admin-state-action="publicar" data-id-atividade="' + escape(item.idAtividade) + '">Publicar</button>';
  }

  function handleClick(event) {
    var configTarget=event.target.closest('[data-admin-config-open],[data-admin-config-kind],[data-admin-config-edit]');
    if(configTarget){event.preventDefault();if(configTarget.hasAttribute('data-admin-config-edit'))editActivityConfig(configTarget.getAttribute('data-admin-config-edit'));else openActivityConfig(configTarget.getAttribute('data-admin-config-kind')||'models');return;}
    if (!state.active) return;
    var optionsButton=event.target.closest('[data-admin-options]');
    if(optionsButton){event.preventDefault();var id=optionsButton.getAttribute('data-admin-options'),row=state.activities.find(v=>v.idAtividade===id);global.PortalRecordActions.open({anchor:optionsButton,title:row?.tituloPublico||id,load:async()=>{const r=await api.apiGet('/act/context',{idAtividade:id});if(!r.ok)throw Error(r.message);return r.data;},onSelect:(action,data)=>{
      if(action==='attendance-authorization'){global.PortalRecordActions.attendanceAuthorization({activityId:id,anchor:optionsButton,api});return;}
      if(action==='window'){global.PortalRecordActions.window({activityId:id,anchor:optionsButton,api});return;}
      if(action==='attendance'||action==='attendance-view'){document.dispatchEvent(new CustomEvent('portal:open-attendance',{detail:{idAtividade:id,readOnly:action==='attendance-view'}}));return;}
      if(action==='presentation-regularize'){document.dispatchEvent(new CustomEvent('portal:open-presentation-regularize',{detail:{idAtividade:id,anchor:optionsButton}}));return;}
      const command={publish:'publicar',hide:'ocultar',cancel:'cancelar',reopen:'reabrir'}[action];
      if(command){state.details[id]={...(state.details[id]||{}),canonicalActivityRevision:data.revision};executeStateAction(command,id,optionsButton);return;}
      openDetail(id,true,action);
    }});return;}
    var regularizeFocusButton = event.target.closest('[data-admin-presentation-regularize]');
    if (regularizeFocusButton) {
      event.preventDefault();
      document.dispatchEvent(new CustomEvent('portal:open-presentation-regularize', {
        detail: {
          idAtividade: regularizeFocusButton.getAttribute('data-id-atividade') || '',
          idApresentacao: regularizeFocusButton.getAttribute('data-id-apresentacao') || '',
          anchor: regularizeFocusButton
        }
      }));
      return;
    }
    var realizeFocusButton = event.target.closest('[data-admin-focus-realize]');
    if (realizeFocusButton) {
      event.preventDefault();
      var formRealize = document.querySelector('[data-admin-realization-form]');
      if (formRealize) {
        formRealize.scrollIntoView?.({ block: 'start' });
        var firstInput = formRealize.querySelector('select,input,textarea,button');
        if (firstInput) firstInput.focus();
      }
      return;
    }
    var rectifyToggle = event.target.closest('[data-admin-rectify-toggle]');
    if (rectifyToggle) {
      event.preventDefault();
      var section = rectifyToggle.closest('[data-admin-rectification-section]');
      var formRect = section && section.querySelector('[data-admin-rectification-propose-form]');
      if (formRect) {
        formRect.hidden = !formRect.hidden;
        if (!formRect.hidden) formRect.querySelector('input,select,textarea')?.focus();
      }
      return;
    }
    var openButton = event.target.closest('[data-admin-open]');
    var actionButton = event.target.closest('[data-admin-state-action]');
    var clearButton = event.target.closest('[data-admin-clear-filters]');
    var closeButton = event.target.closest('[data-admin-modal-close]');
    if (openButton) return openDetail(openButton.getAttribute('data-admin-open'));
    if (actionButton) return executeStateAction(actionButton.getAttribute('data-admin-state-action'), actionButton.getAttribute('data-id-atividade'), actionButton);
    var pageButton=event.target.closest('[data-admin-activities-page]');
    if(pageButton&&!pageButton.disabled){state.page+=pageButton.dataset.adminActivitiesPage==='next'?1:-1;renderContent();getContainer().querySelector('.geapa-record-title')?.focus();return;}
    if (clearButton) { state.filters = {}; state.page=1; renderContent(); return; }
    if (closeButton) closeModal();
  }

  function handleFormControlChange(event) {
    if (event.target.closest('[data-admin-activity-edit-form]')) {
      syncEditForm(event.target.closest('[data-admin-activity-edit-form]'));
      return;
    }
    if (event.target.closest('[data-admin-realization-form]')) {
      syncRealizationForm(event.target.closest('[data-admin-realization-form]'));
      return;
    }
    handleFilterChange(event);
  }

  function handleFormControlInput(event) {
    if (event.target.closest('[data-admin-activity-edit-form]')) {
      syncEditForm(event.target.closest('[data-admin-activity-edit-form]'));
      return;
    }
    if (event.target.closest('[data-admin-realization-form]')) {
      syncRealizationForm(event.target.closest('[data-admin-realization-form]'));
      return;
    }
    handleFilterInput(event);
  }

  function handleFilterChange(event) {
    if (!state.active || !event.target.closest('[data-admin-activity-filters]')) return;
    state.filtersOpen=!!event.target.closest('form')?.querySelector('[data-geapa-filters]')?.open;
    if(event.target.name==='ordem')state.order=event.target.value;else state.filters[event.target.name]=event.target.value;
    state.page=1;renderContent();
    getContainer().querySelector('[name="'+event.target.name+'"]')?.focus();
  }

  function handleFilterInput(event) {
    if (!state.active || event.target.name !== 'texto' || !event.target.closest('[data-admin-activity-filters]')) return;
    state.filtersOpen=!!event.target.closest("form")?.querySelector("[data-geapa-filters]")?.open;
    state.page=1;state.filters.texto = event.target.value;
    renderContent();
    var input = document.querySelector('[data-admin-activity-filters] [name="texto"]');
    if (input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
  }

  function handleSubmit(event) {
    if(event.target.matches('[data-admin-activity-filters]')){event.preventDefault();return;}
    var rectifyPropose=event.target.closest('[data-admin-rectification-propose-form]');if(rectifyPropose){event.preventDefault();proposeRectification(rectifyPropose);return;}
    var rectifyDecide=event.target.closest('[data-admin-rectification-decide-form]');if(rectifyDecide){event.preventDefault();decideRectification(rectifyDecide,event.submitter&&event.submitter.value);return;}
    var rectifyRevoke=event.target.closest('[data-admin-rectification-revoke-form]');if(rectifyRevoke){event.preventDefault();revokeRectification(rectifyRevoke);return;}
    var configForm=event.target.closest('[data-admin-config-form]');if(configForm){event.preventDefault();saveActivityConfig(configForm);return;}
    var realization=event.target.closest('[data-admin-realization-form]');
    if(realization){event.preventDefault();saveRealization(realization);return;}
    var form = event.target.closest('[data-admin-activity-edit-form]');
    if (!form) return;
    event.preventDefault();
    saveEdit(form);
  }

  function openDetail(idAtividade, force,focusAction) {
    if (!idAtividade) return;
    var generation = state.sessionGeneration, request = ++state.detailRequest;
    if (!force && state.details[idAtividade]) return renderDetail(state.details[idAtividade]);
    openModal('Gestao da atividade', '<p class="empty-state">Carregando detalhe administrativo...</p>');
    api.apiGet('/admin/atividades/detalhe', { idAtividade: idAtividade })
      .then(function onResponse(response) {
        if(generation!==state.sessionGeneration||request!==state.detailRequest)return;
        if (!response.ok) throw new Error(response.message || 'Nao foi possivel carregar o detalhe.');
        state.details[idAtividade] = response.data || {};
        renderDetail(state.details[idAtividade]);
        var selector={edit:'[data-admin-activity-edit-form]',realize:'[data-admin-realization-form]',rectification:'[data-admin-rectification-section]',history:'.admin-detail-relations'}[focusAction];var focus=selector&&document.querySelector(selector);if(focus){focus.scrollIntoView?.({block:'start'});focus.querySelector('select,input,textarea,button')?.focus();}
      })
      .catch(function(error){if(generation===state.sessionGeneration&&request===state.detailRequest)showModalError(error);});
  }

  function buildEditPolicy(detail) {
    if (detail && detail.politicaEdicao && detail.politicaEdicao.campos) return detail.politicaEdicao;
    var editable = Array.isArray(detail && detail.camposEditaveis) ? detail.camposEditaveis : [];
    var campos = {};
    editable.forEach(function(field) {
      campos[field] = {
        campo: field, rotulo: field,
        nivel: ['dataAtividade','idConfigModelo','cargaHoraria'].indexOf(field) >= 0 ? 3 : ['horarioInicio','horarioFim','academicSemesterId'].indexOf(field) >= 0 ? 2 : 1,
        modo: 'DIRECT', editavel: true, exigeJustificativa: false, exigeConfirmacao: false,
        requerAutorizacaoPresidencial: false, podePropor: false, motivoBloqueio: '', impactos: []
      };
    });
    return {
      schemaVersion: 'activity-edit-policy-fallback',
      fase: 'PRE_REALIZATION', realizada: false, bloqueioGeral: '',
      podeEditar: editable.length > 0, camposEditaveisLista: editable,
      podeProporRetificacaoNivel3: false, podeDecidirRetificacaoNivel3: false,
      campos: campos
    };
  }

  function renderOperationalDimensions(detail) {
    var dims = detail.dimensoesOperacionais || (detail.atividade && detail.atividade.dimensoesOperacionais);
    if (!dims || typeof dims !== 'object') return '';
    var ds = global.PortalDesign;
    var defs = [
      ['planejamento', 'Planejamento'],
      ['publicacao', 'Publicação'],
      ['realizacao', 'Realização'],
      ['frequencia', 'Chamada / Frequência'],
      ['documentacao', 'Documentação']
    ];
    var rows = defs.map(function(item) {
      var d = dims[item[0]];
      if (!d) return '';
      var badgeHtml = ds && ds.statusBadge && ds.statusToneFor
        ? ds.statusBadge(d.rotulo || d.estado || '-', ds.statusToneFor(d.estado || d.rotulo, 'activity'))
        : '<span class="geapa-badge geapa-badge--neutral">' + escape(d.rotulo || d.estado || '-') + '</span>';
      return '<div><dt>' + escape(item[1]) + '</dt><dd>' + badgeHtml + (d.detalhe ? ' <span class="section-note">' + escape(d.detalhe) + '</span>' : '') + '</dd></div>';
    }).filter(Boolean).join('');
    if (!rows) return '';
    return (ds && ds.detailSection ? ds.detailSection('Dimensões operacionais', '<dl class="admin-dimensions-list">' + rows + '</dl>') : '<section class="geapa-detail-section"><h3>Dimensões operacionais</h3><dl>' + rows + '</dl></section>');
  }

  function renderHistoricalReviewNote(detail) {
    var v = detail.atividade || {};
    var hist = detail.conferenciaHistorica || {};
    var stateConf = hist.estado || v.estadoConferencia;
    if (stateConf !== 'CONFERIDA') return '';
    var confEm = (hist.conferidaEm || v.conferenciaEm) && (global.PortalDesign?.formatDateTimePtBr ? global.PortalDesign.formatDateTimePtBr(hist.conferidaEm || v.conferenciaEm, '') : (hist.conferidaEm || v.conferenciaEm));
    var resp = hist.responsavel || v.conferenciaResponsavel || '';
    return '<section class="admin-detail-relations"><h3>Conferência histórica preservada</h3>' +
      '<p><strong>CONFERIDA</strong>' + (resp ? ' por ' + escape(resp) : '') + (confEm ? ' em ' + escape(confEm) : '') + '. Registro histórico preservado somente para consulta.</p></section>';
  }

  function renderPolicyGuidance(policy) {
    var lockedLevel3 = Object.values(policy.campos || {}).filter(function(c) { return c.nivel === 3 && !c.editavel; });
    var level4 = Object.values(policy.campos || {}).filter(function(c) { return c.nivel === 4; });
    var parts = [];
    if (policy.bloqueioGeral) {
      parts.push('<p class="section-note" role="status">' + escape(policy.bloqueioGeral) + '</p>');
    } else if (policy.fase === 'POST_REALIZATION' && lockedLevel3.length) {
      parts.push('<p class="section-note">Em atividades já realizadas, alterações estruturais de <strong>Nível 3</strong> (' + escape(lockedLevel3.map(function(c) { return c.rotulo; }).join(', ')) + ') exigem proposta formal e autorização da Presidência.</p>');
    }
    if (level4.length && policy.schemaVersion === 'activity-edit-policy-v1') {
      parts.push('<p class="section-note">Campos de <strong>Nível 4</strong> (' + escape(level4.slice(0, 4).map(function(c) { return c.rotulo; }).join(', ')) + ') são protegidos e imutáveis nesta interface.</p>');
    }
    return parts.join('');
  }

  function renderDetail(detail) {
    var activity = detail.atividade || {};
    var policy = buildEditPolicy(detail);
    var editable = policy.camposEditaveisLista || [];
    var proposeL3InUnified = Object.keys(policy.campos || {}).filter(function(k) {
      var r = policy.campos[k];
      return r && r.nivel === 3 && r.requerAutorizacaoPresidencial && r.podePropor && editable.indexOf(k) < 0;
    });
    var unifiedFields = editable.concat(proposeL3InUnified);
    var ds=global.PortalDesign;
    var tags = [formatLabel(activity.statusOperacional), activity.estadoConferencia === 'CONFERIDA' ? 'CONFERIDA' : null, formatLabel(activity.statusPublicacaoPortal), formatLabel(activity.visibilidadePortal)].filter(Boolean);
    var content = [
      ds.detailHeader(activity.idAtividade,tags,activity.descricaoPublica),
      ds.detailSection('Informações da atividade',ds.detailFacts([['Data',ds.formatDatePtBr?ds.formatDatePtBr(activity.dataAtividade,'Não informada'):ui.formatarData(activity.dataAtividade)],['Horário inicial',activity.horarioInicio],['Horário final',activity.horarioFim],['Local',activity.local],['Formato',formatLabel(activity.formato)],['Ciclo canônico',activity.cycleId],['Semestre letivo',activity.academicSemesterId?(activity.academicSemesterLabel||'Semestre não definido'):(activity.historicalSemesterLabel||'Semestre não definido')],['Responsável',activity.responsavelInterno],['Público-alvo',activity.publicoAlvo]])),
      renderOperationalDimensions(detail),
      unifiedFields.length ? [
        '<section class="geapa-detail-section"><h3>Editar atividade</h3>',
        policy.realizada ? (policy.podeRetificarDiretoNivel3 ? '<p class="section-note">Presidência em exercício: ajustes de Nível 1 são diretos e ajustes de Nível 2 ou Nível 3 aplicáveis exigem justificativa única com ciência dos impactos (controles independentes permanecem protegidos).</p>' : '<p class="section-note">Atividade realizada: ajustes de Nível 1 são diretos, Nível 2 exige justificativa com ciência dos impactos e Nível 3 segue para autorização da Presidência.</p>') : '',
        '<form class="admin-activity-edit-form" data-admin-activity-edit-form data-edit-id="' + escape(activity.idAtividade || '') + '" data-edit-fase="' + escape(policy.fase || '') + '">',
        '<input type="hidden" name="idAtividade" value="' + escape(activity.idAtividade || '') + '"><input type="hidden" name="revision" value="' + detail.canonicalActivityRevision + '">',
        renderEditableFields(activity, unifiedFields, detail, policy, proposeL3InUnified),
        '<div class="admin-edit-justification" data-admin-edit-justification hidden>',
        '<div class="geapa-callout geapa-callout--info" data-admin-edit-impacts hidden></div>',
        '<label class="admin-field-wide"><span>Justificativa da alteração</span><textarea name="motivo" maxlength="2000"></textarea></label>',
        '<label><input type="checkbox" name="confirmado" value="1"> Confirmo os ajustes preenchidos e estou ciente dos impactos operacionais desta alteração.</label>',
        '</div>',
        '<p data-edit-feedback role="status"></p>',
        '<div class="admin-form-actions"><button type="submit">Salvar alterações</button></div></form>',
        renderPolicyGuidance(policy),
        '</section>'
      ].join('') : (policy.schemaVersion === 'activity-edit-policy-v1' ? '<section class="geapa-detail-section"><h3>Editar atividade</h3>' + renderPolicyGuidance(policy) + '</section>' : ''),
      renderHistoricalReviewNote(detail),
      renderProtectedFields(activity, detail.modeloAplicado),
      renderRelations(detail),
      renderRealization(detail),
      renderRectifications(detail, policy),
      ds.techDetails('Referências técnicas',[['ID da atividade',activity.idAtividade],['ID do modelo',activity.idConfigModelo],['ID do semestre canônico',activity.academicSemesterId],['Ciclo histórico declarado',activity.historicalCycleId],['Semestre histórico declarado',activity.historicalSemesterLabel],['Proveniência do semestre',activity.semesterProvenanceRef?.id]]),
      '<div class="admin-detail-actions">',
      detail.podePublicar ? '<button type="button" data-admin-state-action="publicar" data-id-atividade="' + escape(activity.idAtividade) + '">Publicar</button>' : '',
      detail.podeOcultar ? '<button class="secondary-button" type="button" data-admin-state-action="ocultar" data-id-atividade="' + escape(activity.idAtividade) + '">Ocultar</button>' : '',
      detail.podeCancelar ? '<button class="secondary-button admin-danger-button" type="button" data-admin-state-action="cancelar" data-id-atividade="' + escape(activity.idAtividade) + '">Cancelar atividade</button>' : '',
      detail.podeReabrir ? '<button class="secondary-button" type="button" data-admin-state-action="reabrir" data-id-atividade="' + escape(activity.idAtividade) + '">Reabrir como rascunho</button>' : '',
      '</div>'
    ].join('');
    openModal(activity.tituloPublico || 'Detalhes da atividade', content);
  }

  function renderEditableFields(activity, editable, detail, policy, mixedL3List) {
    function has(name) { return editable.indexOf(name) >= 0; }
    var mixedSet = new Set(Array.isArray(mixedL3List) ? mixedL3List : []);
    var campos = (policy && policy.campos) || {};
    var applied = (detail && detail.modeloAplicado) || {};
    function metaAttr(name, val) {
      var rule = campos[name] || {};
      var badge = rule.requerAutorizacaoPresidencial
        ? ' (Nível 3 · requer autorização da Presidência)'
        : rule.retificacaoPresidencialDireta
          ? ' (Nível 3 · retificação presidencial direta)'
          : rule.nivel === 2
            ? ' (Nível 2 · exige justificativa)'
            : rule.nivel === 3
              ? ' (Nível 3)'
              : '';
      return { badge: badge, initial: val === null || val === undefined ? '' : String(val), mixedAttr: mixedSet.has(name) ? ' data-mixed-level3-field="1"' : '' };
    }
    function taggedInput(name, label, value, type) {
      var m = metaAttr(name, value);
      return '<label><span>' + escape(label + m.badge) + '</span><input type="' + (type || 'text') + '" name="' + name + '" data-edit-field="' + name + '"' + m.mixedAttr + ' data-initial-value="' + escape(m.initial) + '" value="' + escape(m.initial) + '"></label>';
    }
    function taggedTextarea(name, label, value) {
      var m = metaAttr(name, value);
      return '<label class="admin-field-wide"><span>' + escape(label + m.badge) + '</span><textarea name="' + name + '" rows="3" data-edit-field="' + name + '"' + m.mixedAttr + ' data-initial-value="' + escape(m.initial) + '">' + escape(m.initial) + '</textarea></label>';
    }
    function taggedSelect(name, label, optionsList, selectedVal) {
      var m = metaAttr(name, selectedVal);
      return '<label><span>' + escape(label + m.badge) + '</span><select name="' + name + '" data-edit-field="' + name + '"' + m.mixedAttr + ' data-initial-value="' + escape(m.initial) + '">' + optionsList.map(function(opt) {
        var val = Array.isArray(opt) ? opt[0] : opt;
        var textLabel = Array.isArray(opt) ? opt[1] : formatLabel(opt);
        return '<option value="' + escape(val) + '"' + (String(val) === m.initial ? ' selected' : '') + '>' + escape(textLabel) + '</option>';
      }).join('') + '</select></label>';
    }
    var fields = [];
    if (has('tituloPublico')) fields.push(taggedInput('tituloPublico', 'Título público', activity.tituloPublico));
    if (has('descricaoPublica')) fields.push(taggedTextarea('descricaoPublica', 'Descrição pública', activity.descricaoPublica));
    if (has('descricaoInterna')) fields.push(taggedTextarea('descricaoInterna', 'Descrição interna', activity.descricaoInterna));
    if (has('dataAtividade')) fields.push(taggedInput('dataAtividade', 'Data', activity.dataAtividade, 'date'));
    if (has('horarioInicio')) fields.push(taggedInput('horarioInicio', 'Horário inicial', normalizeTimeInput(activity.horarioInicio), 'time'));
    if (has('horarioFim')) fields.push(taggedInput('horarioFim', 'Horário final', normalizeTimeInput(activity.horarioFim), 'time'));
    if (has('local')) fields.push(taggedInput('local', 'Local', activity.local));
    if (has('formato')) fields.push(taggedSelect('formato', 'Formato', ['PRESENCIAL', 'REMOTO', 'HIBRIDO'], activity.formato));
    if (has('responsavelEmail')) fields.push(taggedInput('responsavelEmail', 'E-mail do responsável', activity.responsavelEmail, 'email'));
    if (has('responsavelInterno')) fields.push(taggedInput('responsavelInterno', 'Responsável interno', activity.responsavelInterno));
    if (has('publicoAlvo')) fields.push(taggedInput('publicoAlvo', 'Público-alvo', activity.publicoAlvo));
    if (has('observacoes')) fields.push(taggedTextarea('observacoes', 'Observações internas', activity.observacoes));
    if (has('cycleId')) {
      var cycList = Array.isArray(detail && detail.ciclosDisponiveis) ? detail.ciclosDisponiveis.map(function(cy) { return [cy.id, cy.label || cy.id]; }) : [];
      if (cycList.length) fields.push(taggedSelect('cycleId', 'Ciclo institucional', cycList, activity.cycleId || ''));
    }
    if (has('academicSemesterId')) {
      var semList = Array.isArray(detail && detail.semestresDisponiveis) ? detail.semestresDisponiveis.map(function(s) { return [s.id, s.label || s.id]; }) : [];
      fields.push(taggedSelect('academicSemesterId', 'Semestre letivo', [['', 'Manter / selecionar']].concat(semList), activity.academicSemesterId || ''));
    }
    if (has('idConfigModelo')) {
      var modList = Array.isArray(detail && detail.modelosDisponiveis) ? detail.modelosDisponiveis.map(function(m) { return [m.idConfig, m.nome || m.idConfig]; }) : [];
      if (modList.length) fields.push(taggedSelect('idConfigModelo', 'Modelo de atividade', modList, activity.idConfigModelo || ''));
    }
    if (has('cargaHoraria')) {
      var ch = activity.cargaHoraria != null ? activity.cargaHoraria : (applied.cargaHoraria != null ? applied.cargaHoraria : '');
      var mCh = metaAttr('cargaHoraria', ch);
      fields.push('<label><span>' + escape('Carga horária (horas)' + mCh.badge) + '</span><input type="number" step="0.25" min="0.25" max="24" name="cargaHoraria" data-edit-field="cargaHoraria"' + mCh.mixedAttr + ' data-initial-value="' + escape(mCh.initial) + '" value="' + escape(mCh.initial) + '"></label>');
    }
    if (has('contaPresenca')) {
      fields.push(taggedSelect('contaPresenca', 'Contabiliza presença', [['true', 'Sim'], ['false', 'Não']], String(applied.contaPresenca != null ? applied.contaPresenca === true : activity.contaPresenca === true)));
    }
    if (has('contaFalta')) {
      fields.push(taggedSelect('contaFalta', 'Contabiliza falta', [['true', 'Sim'], ['false', 'Não']], String(applied.contaFalta != null ? applied.contaFalta === true : activity.contaFalta === true)));
    }
    if (has('permiteJustificativa')) {
      fields.push(taggedSelect('permiteJustificativa', 'Permite justificativa', [['true', 'Sim'], ['false', 'Não']], String(applied.permiteJustificativa === true)));
    }
    return '<div class="admin-activity-form-grid">' + fields.join('') + '</div>';
  }

  function syncEditForm(form) {
    if (!form) return;
    var id = form.getAttribute('data-edit-id') || '';
    var detail = state.details[id] || {};
    var policy = buildEditPolicy(detail);
    var campos = policy.campos || {};
    var needsReason = false, needsConfirm = false, impacts = [];
    Array.prototype.forEach.call(form.querySelectorAll('[data-edit-field]'), function(ctrl) {
      var key = ctrl.getAttribute('data-edit-field');
      var initial = ctrl.getAttribute('data-initial-value') || '';
      var current = String(ctrl.value ?? '');
      if (current !== initial) {
        var rule = campos[key] || {};
        if (rule.exigeJustificativa) needsReason = true;
        if (rule.exigeConfirmacao) needsConfirm = true;
        if (Array.isArray(rule.impactos)) {
          rule.impactos.forEach(function(imp) { if (impacts.indexOf(imp) < 0) impacts.push(imp); });
        }
      }
    });
    var box = form.querySelector('[data-admin-edit-justification]');
    var impBox = form.querySelector('[data-admin-edit-impacts]');
    var motivoEl = form.querySelector('textarea[name="motivo"]');
    var confEl = form.querySelector('input[name="confirmado"]');
    if (box) box.hidden = !(needsReason || needsConfirm);
    if (motivoEl) motivoEl.required = needsReason;
    if (confEl) confEl.required = needsConfirm;
    if (impBox) {
      if (impacts.length) {
        impBox.hidden = false;
        impBox.innerHTML = '<div class="geapa-callout-body"><strong>Impactos da alteração:</strong><ul>' + impacts.map(function(t) { return '<li>' + escape(t) + '</li>'; }).join('') + '</ul></div>';
      } else {
        impBox.hidden = true;
        impBox.textContent = '';
      }
    }
  }

  function renderRealization(detail) {
    if(!Number.isSafeInteger(detail.canonicalActivityRevision))return '';
    var activity=detail.atividade||{},history=detail.historicoRealizacao||[];
    var canFinalize = detail.podeFinalizarChamadaNaRealizacao === true && Number.isSafeInteger(detail.collectionRevisionParaRealizacao);
    var firstRecord = !history.length;
    return '<section class="admin-related-data"><h3>Realização</h3>' +
      (history.length?'<ol>'+history.map(function(v){return '<li>'+escape(ui.formatarData(v.dataOcorrencia))+' — '+(v.ocorreu?'Ocorreu':'Não ocorreu')+'<p>'+escape(v.motivo)+'</p></li>';}).join('')+'</ol>':'<p>A realização ainda não foi reconhecida.</p>') +
      (detail.podeRegistrarRealizacao?'<form data-admin-realization-form data-scheduled-date="'+escape(activity.dataAtividade||'')+'" data-has-history="'+(history.length?'1':'0')+'"><input type="hidden" name="idAtividade" value="'+escape(activity.idAtividade)+'"><input type="hidden" name="revision" value="'+detail.canonicalActivityRevision+'">'+(canFinalize?'<input type="hidden" name="collectionRevision" value="'+detail.collectionRevisionParaRealizacao+'">':'')+'<div class="admin-activity-form-grid"><label>Resultado<select name="ocorreu" required>'+(firstRecord?'<option value="SIM" selected>Ocorreu</option><option value="NAO">Não ocorreu</option>':'<option value="">Selecionar</option><option value="SIM">Ocorreu</option><option value="NAO">Não ocorreu</option>')+'</select></label><label>Data da ocorrência<input name="dataOcorrencia" type="date" required value="'+escape(activity.dataAtividade||'')+'"></label><label class="admin-field-wide">Observação ou fundamento <span class="section-note" data-realization-reason-hint>'+(firstRecord?'(opcional para confirmação na data prevista)':'(obrigatório para revisão)')+'</span><textarea name="motivo" maxlength="2000"'+(firstRecord?'':' required')+'></textarea></label>'+(canFinalize?'<label class="admin-field-wide" data-admin-finalize-wrap><input type="checkbox" name="finalizarChamada" value="1"> Também finalizar a chamada agora</label>':'')+'</div><p data-realization-feedback role="status"></p><button type="submit">'+(history.length?'Registrar revisão da realização':'Marcar como realizada')+'</button></form>':'') + '</section>';
  }

  function syncRealizationForm(form) {
    if (!form) return;
    var ocorreu = form.querySelector('select[name="ocorreu"]')?.value || '';
    var dataOcorrencia = form.querySelector('input[name="dataOcorrencia"]')?.value || '';
    var scheduledDate = form.getAttribute('data-scheduled-date') || '';
    var hasHistory = form.getAttribute('data-has-history') === '1';
    var reasonRequired = hasHistory || ocorreu !== 'SIM' || dataOcorrencia !== scheduledDate;
    var motivo = form.querySelector('textarea[name="motivo"]');
    var hint = form.querySelector('[data-realization-reason-hint]');
    if (motivo) motivo.required = reasonRequired;
    if (hint) hint.textContent = reasonRequired ? '(obrigatório)' : '(opcional para confirmação na data prevista)';
    var finalizeWrap = form.querySelector('[data-admin-finalize-wrap]');
    if (finalizeWrap) {
      var showFinalize = ocorreu === 'SIM';
      finalizeWrap.hidden = !showFinalize;
      var cb = finalizeWrap.querySelector('input[name="finalizarChamada"]');
      if (cb && !showFinalize) cb.checked = false;
    }
  }

  function renderRectifications(detail, policy) {
    var proposals = Array.isArray(detail.propostasRetificacao) ? detail.propostasRetificacao : [];
    var canPropose = !!(policy && policy.podeProporRetificacaoNivel3);
    if (!canPropose && !proposals.length) return '';
    var ds = global.PortalDesign;
    var activity = detail.atividade || {};
    var modList = Array.isArray(detail.modelosDisponiveis) ? detail.modelosDisponiveis : [];
    var applied = detail.modeloAplicado || {};
    var curHours = activity.cargaHoraria != null ? activity.cargaHoraria : (applied.cargaHoraria != null ? applied.cargaHoraria : '');
    var proposeFormHtml = canPropose ? [
      '<div><button type="button" class="secondary-button" data-admin-rectify-toggle="1">Propor retificação Nível 3</button></div>',
      '<form class="admin-activity-edit-form" data-admin-rectification-propose-form hidden>',
      '<input type="hidden" name="idAtividade" value="' + escape(activity.idAtividade || '') + '">',
      '<input type="hidden" name="revision" value="' + detail.canonicalActivityRevision + '">',
      '<div class="admin-activity-form-grid">',
      '<label><span>Data da atividade</span><input type="date" name="dataAtividade" data-rect-initial="' + escape(activity.dataAtividade || '') + '" value="' + escape(activity.dataAtividade || '') + '"></label>',
      modList.length ? '<label><span>Modelo de atividade</span><select name="idConfigModelo" data-rect-initial="' + escape(activity.idConfigModelo || '') + '">' + modList.map(function(m) { return '<option value="' + escape(m.idConfig) + '"' + (m.idConfig === activity.idConfigModelo ? ' selected' : '') + '>' + escape(m.nome || m.idConfig) + '</option>'; }).join('') + '</select></label>' : '',
      '<label><span>Carga horária (horas)</span><input type="number" step="0.25" min="0.25" max="24" name="cargaHoraria" data-rect-initial="' + escape(curHours === null || curHours === undefined ? '' : String(curHours)) + '" value="' + escape(curHours === null || curHours === undefined ? '' : String(curHours)) + '"></label>',
      '<label><span>Contabiliza presença</span><select name="contaPresenca" data-rect-initial="' + escape(String(applied.contaPresenca === true)) + '"><option value="true"' + (applied.contaPresenca === true ? ' selected' : '') + '>Sim</option><option value="false"' + (applied.contaPresenca === false ? ' selected' : '') + '>Não</option></select></label>',
      '<label><span>Contabiliza falta</span><select name="contaFalta" data-rect-initial="' + escape(String(applied.contaFalta === true)) + '"><option value="true"' + (applied.contaFalta === true ? ' selected' : '') + '>Sim</option><option value="false"' + (applied.contaFalta === false ? ' selected' : '') + '>Não</option></select></label>',
      '<label><span>Permite justificativa</span><select name="permiteJustificativa" data-rect-initial="' + escape(String(applied.permiteJustificativa === true)) + '"><option value="true"' + (applied.permiteJustificativa === true ? ' selected' : '') + '>Sim</option><option value="false"' + (applied.permiteJustificativa === false ? ' selected' : '') + '>Não</option></select></label>',
      '<label class="admin-field-wide"><span>Justificativa formal da proposta</span><textarea name="motivo" maxlength="2000" required></textarea></label>',
      '</div>',
      '<p class="section-note">A alteração estrutural Nível 3 somente será aplicada após autorização da Presidência. Nenhuma falta retroativa será gerada.</p>',
      '<p data-rectify-propose-feedback role="status"></p>',
      '<div class="admin-form-actions"><button type="submit">Enviar proposta à Presidência</button></div>',
      '</form>'
    ].join('') : '';

    var cardsHtml = proposals.map(function(pr) {
      var badge = ds && ds.statusBadge && ds.statusToneFor
        ? ds.statusBadge(formatLabel(pr.estado), ds.statusToneFor(pr.estado, 'activity'))
        : '<span class="geapa-badge geapa-badge--neutral">' + escape(formatLabel(pr.estado)) + '</span>';
      var criadaFmt = pr.criadaEm && ds?.formatDateTimePtBr ? ds.formatDateTimePtBr(pr.criadaEm, pr.criadaEm) : (pr.criadaEm || '');
      var decididaFmt = pr.decididaEm && ds?.formatDateTimePtBr ? ds.formatDateTimePtBr(pr.decididaEm, pr.decididaEm) : (pr.decididaEm || '');
      var diffRows = Array.isArray(pr.alteracoes) ? '<ul>' + pr.alteracoes.map(function(ch) {
        return '<li><strong>' + escape(ch.rotulo || ch.campo) + ':</strong> ' + escape(ch.antes == null || ch.antes === '' ? '-' : formatLabel(ch.antes)) + ' -&gt; ' + escape(ch.depois == null || ch.depois === '' ? '-' : formatLabel(ch.depois)) + '</li>';
      }).join('') + '</ul>' : '';
      var decideForm = pr.podeDecidir ? '<form data-admin-rectification-decide-form><input type="hidden" name="idProposta" value="' + escape(pr.id) + '"><input type="hidden" name="idAtividade" value="' + escape(activity.idAtividade || '') + '"><label><span>Despacho presidencial</span><textarea name="motivo" maxlength="2000" required></textarea></label><p data-rectify-decide-feedback role="status"></p><div class="admin-form-actions"><button type="submit" value="APPROVE">Aprovar e aplicar</button><button type="submit" class="secondary-button" value="REJECT">Indeferir</button></div></form>' : '';
      var revokeForm = pr.podeRevogar ? '<form data-admin-rectification-revoke-form><input type="hidden" name="idProposta" value="' + escape(pr.id) + '"><input type="hidden" name="idAtividade" value="' + escape(activity.idAtividade || '') + '"><label><span>Motivo da revogação</span><textarea name="motivo" maxlength="2000" required></textarea></label><p data-rectify-revoke-feedback role="status"></p><div class="admin-form-actions"><button type="submit" class="secondary-button">Revogar proposta</button></div></form>' : '';
      return '<article class="admin-related-file">' +
        '<div class="admin-form-actions">' + badge + ' <strong>Proposta ' + escape(pr.id) + '</strong></div>' +
        '<p><strong>Proponente:</strong> ' + escape(pr.proponenteNome || pr.proponentePessoaId) + (criadaFmt ? ' · <strong>Em:</strong> ' + escape(criadaFmt) : '') + ' · <strong>Revisão base:</strong> ' + escape(pr.baseActivityRevision) + '</p>' +
        '<p><strong>Justificativa:</strong> ' + escape(pr.motivo) + '</p>' +
        diffRows +
        (pr.decisorNome || decididaFmt || pr.motivoDecisao ? '<p><strong>Despacho:</strong> ' + escape(pr.decisorNome || '') + (decididaFmt ? ' em ' + escape(decididaFmt) : '') + (pr.motivoDecisao ? ' — ' + escape(pr.motivoDecisao) : '') + '</p>' : '') +
        decideForm + revokeForm +
        '</article>';
    }).join('');

    return '<section class="admin-related-data" data-admin-rectification-section><h3>Retificações Nível 3 (Autorização Presidencial)</h3>' +
      proposeFormHtml + (cardsHtml || '<p class="section-note">Nenhuma proposta de retificação Nível 3 registrada para esta atividade.</p>') + '</section>';
  }

  function proposeRectification(form) {
    var data = new FormData(form);
    var id = String(data.get('idAtividade') || '');
    var revision = Number(data.get('revision'));
    var motivo = String(data.get('motivo') || '').trim();
    var feedback = form.querySelector('[data-rectify-propose-feedback]');
    var campos = {};
    Array.prototype.forEach.call(form.querySelectorAll('[data-rect-initial]'), function(ctrl) {
      var name = ctrl.name;
      var initial = ctrl.getAttribute('data-rect-initial') || '';
      var val = String(ctrl.value ?? '');
      if (val !== initial) {
        if (name === 'cargaHoraria') campos[name] = Number(val);
        else if (['contaPresenca', 'contaFalta', 'permiteJustificativa'].indexOf(name) >= 0) campos[name] = val === 'true';
        else campos[name] = val;
      }
    });
    if (!Object.keys(campos).length) { if (feedback) feedback.textContent = 'Altere pelo menos um campo Nível 3 antes de enviar a proposta.'; return; }
    if (!motivo) { if (feedback) feedback.textContent = 'Informe a justificativa formal da retificação.'; return; }
    setFormBusy(form, true); if (feedback) feedback.textContent = 'Enviando proposta à Presidência...';
    api.apiPost('/admin/atividades/retificacao/propor', { payload: JSON.stringify({ idAtividade: id, revision: revision, campos: campos, motivo: motivo }) })
      .then(function(res) {
        if (!res.ok) throw res;
        delete state.details[id];
        notificarAtividadesAtualizadas(id, 'RETIFICACAO_PROPOR');
        toast('success', 'Proposta de retificação Nível 3 enviada à Presidência.');
        openDetail(id, true, 'rectification');
      })
      .catch(function(err) {
        var msg = adminErrorMessage(err, 'Não foi possível enviar a proposta de retificação.');
        if (feedback) feedback.textContent = msg;
        toast('error', msg);
      })
      .finally(function() { setFormBusy(form, false); });
  }

  function decideRectification(form, decisao) {
    if (!['APPROVE', 'REJECT'].includes(decisao)) return;
    var data = new FormData(form);
    var idProposta = String(data.get('idProposta') || '');
    var idAtividade = String(data.get('idAtividade') || '');
    var motivo = String(data.get('motivo') || '').trim();
    var feedback = form.querySelector('[data-rectify-decide-feedback]');
    if (!motivo) { if (feedback) feedback.textContent = 'Informe o despacho presidencial.'; return; }
    setFormBusy(form, true); if (feedback) feedback.textContent = 'Registrando decisão presidencial...';
    api.apiPost('/admin/atividades/retificacao/decidir', { payload: JSON.stringify({ idProposta: idProposta, decisao: decisao, motivo: motivo }) })
      .then(function(res) {
        if (!res.ok) throw res;
        delete state.details[idAtividade];
        notificarAtividadesAtualizadas(idAtividade, 'RETIFICACAO_' + decisao);
        var invalidated = res.data?.code === 'PROPOSAL_INVALIDATED' || res.data?.state === 'INVALIDATED';
        toast(invalidated ? 'warning' : 'success', invalidated
          ? 'A proposta foi invalidada porque a atividade sofreu alteração concorrente.'
          : (decisao === 'APPROVE' ? 'Retificação Nível 3 aprovada e aplicada.' : 'Proposta de retificação indeferida.'));
        openDetail(idAtividade, true, 'rectification');
        loadActivities(true);
      })
      .catch(function(err) {
        var msg = adminErrorMessage(err, 'Não foi possível registrar a decisão presidencial.');
        if (feedback) feedback.textContent = msg;
        toast('error', msg);
      })
      .finally(function() { setFormBusy(form, false); });
  }

  function revokeRectification(form) {
    var data = new FormData(form);
    var idProposta = String(data.get('idProposta') || '');
    var idAtividade = String(data.get('idAtividade') || '');
    var motivo = String(data.get('motivo') || '').trim();
    var feedback = form.querySelector('[data-rectify-revoke-feedback]');
    if (!motivo) { if (feedback) feedback.textContent = 'Informe o motivo da revogação.'; return; }
    setFormBusy(form, true); if (feedback) feedback.textContent = 'Revogando proposta...';
    api.apiPost('/admin/atividades/retificacao/revogar', { payload: JSON.stringify({ idProposta: idProposta, motivo: motivo }) })
      .then(function(res) {
        if (!res.ok) throw res;
        delete state.details[idAtividade];
        notificarAtividadesAtualizadas(idAtividade, 'RETIFICACAO_REVOKE');
        toast('success', 'Proposta de retificação revogada.');
        openDetail(idAtividade, true, 'rectification');
      })
      .catch(function(err) {
        var msg = adminErrorMessage(err, 'Não foi possível revogar a proposta.');
        if (feedback) feedback.textContent = msg;
        toast('error', msg);
      })
      .finally(function() { setFormBusy(form, false); });
  }

  function saveRealization(form) {
    var data=new FormData(form);
    var ocorreuVal = data.get('ocorreu');
    var dataOcorrencia = String(data.get('dataOcorrencia') || '');
    var scheduledDate = form.getAttribute('data-scheduled-date') || '';
    var hasHistory = form.getAttribute('data-has-history') === '1';
    var rawReason = String(data.get('motivo') || '').trim();
    var reasonRequired = hasHistory || ocorreuVal !== 'SIM' || dataOcorrencia !== scheduledDate;
    var feedback=form.querySelector('[data-realization-feedback]');
    if(!['SIM','NAO'].includes(ocorreuVal))return;
    if(reasonRequired && !rawReason){feedback.textContent='Informe o motivo ao revisar a realização, marcar como não ocorreu ou alterar a data.';return;}
    var payload={idAtividade:String(data.get('idAtividade')),revision:Number(data.get('revision')),ocorreu:ocorreuVal==='SIM',dataOcorrencia:dataOcorrencia};
    if (rawReason) payload.motivo = rawReason;
    if (ocorreuVal === 'SIM' && data.has('finalizarChamada')) {
      payload.finalizarChamada = true;
      payload.collectionRevision = Number(data.get('collectionRevision'));
    }
    setFormBusy(form,true);feedback.textContent='Registrando realização...';
    api.apiPost('/admin/atividades/realizacao',{payload:JSON.stringify(payload)}).then(function(answer){if(!answer.ok)throw Error(answer.message||'Não foi possível registrar a realização.');delete state.details[payload.idAtividade];notificarAtividadesAtualizadas(payload.idAtividade,'REALIZACAO');toast('success',answer.projection?.state==='PENDING'?'Realização registrada pelo Core. Atualizando listagem em segundo plano.':'Realização registrada.');openDetail(payload.idAtividade,true);loadActivities(true);}).catch(function(error){feedback.textContent=error.message||'Não foi possível registrar a realização. Atualize os dados antes de tentar novamente.';}).finally(function(){setFormBusy(form,false);});
  }
  var activityConfig={kind:'models',items:[],related:[],proofDestinations:[],generation:0};
  var configKinds={models:'Modelos de atividade',windows:'Prazos de chamada'};
  var configFields={models:[['name','Nome do modelo','text'],['type','Tipo','text'],['subtype','Subtipo','text'],['durationMinutes','Carga horária em minutos','number'],['visibility','Visibilidade permitida','visibility'],['countsAttendance','Contabiliza presença?','boolean'],['countsAbsence','Contabiliza falta?','boolean'],['allowsJustification','Permite justificativa?','boolean'],['status','Status','status'],['attendancePolicyId','Prazos de chamada','related'],...[["group","Grupo do modelo","text"],["description","Descrição do modelo","text"],["principalRole","Papel da pessoa principal","text"],["requiresPrincipal","Exige pessoa principal?","boolean"],["allowedPrincipalTypes","Tipos de pessoa: MEMBRO, PROFESSOR, CONVIDADO, EXTERNO, EGRESSO","text"],["requiresPrincipalEmail","Exige e-mail da pessoa principal?","boolean"],["requiresPrincipalInstitution","Exige instituição da pessoa principal?","boolean"],["requiresAxis","Exige eixo temático?","boolean"],["allowsSecondaryAxis","Permite eixo secundário?","boolean"],["memberPresentation","Apresentação de membro com título e material posteriores?","boolean"],["requiresMaterial","Exige material?","boolean"],["materialExtensions","Extensões do material, separadas por vírgula","text"],["maxMaterialMb","Limite do material em MB","number"],["materialInstructions","Orientação sobre o material","text"],["showCalendar","Exibir no calendário?","boolean"],["showUpcoming","Exibir em próximas atividades?","boolean"]]],periods:[['label','Nome do período','text'],['civilStart','Primeiro dia','date'],['civilEnd','Último dia','date'],['unit','Unidade de frequência','unit'],['justifiedMode','Falta justificada','mode'],['excusedMode','Falta abonada','mode']],windows:[['cycleId','Ciclo de atividades','related'],['opensBeforeMinutes','Abrir chamada: minutos antes do início','number'],['closesAfterMinutes','Fechar chamada: minutos depois do término','number'],['previousJustificationDays','Justificativa prévia: dias antes','number'],['justificationAfterDays','Justificativa: dias depois','number'],['acceptLateJustification','Aceitar envio de justificativa fora do prazo para análise?','boolean'],['proofUploadPolicyId','Destino privado dos comprovantes','proofDestinations']]};
  var configOptions={visibility:[['BOARD','Diretoria'],['MEMBERS','Membros'],['PUBLIC','Pública']],status:[['ACTIVE','Ativo'],['INACTIVE','Inativo']],unit:[['ACTIVITY','Por atividade'],['MINUTE','Por minuto']],mode:[['EXCLUDE','Excluir do cálculo'],['COUNT_PRESENT','Contar como presença'],['COUNT_ABSENT','Contar como falta']],boolean:[['true','Sim'],['false','Não']]};
  function clearActivityConfigState(event){activityConfig.generation++;if(event?.type==='portal:act-session-suspended'&&event.detail?.transient===true)return;activityConfig.items=[];activityConfig.related=[];activityConfig.proofDestinations=[];activityConfig.modelCreation=null;closeModal();}
  document.addEventListener('portal:act-session-cleared',clearActivityConfigState);
  document.addEventListener('portal:act-session-suspended',clearActivityConfigState);
  function configLabel(v){return v.name||v.label||'Abre '+v.opensBeforeMinutes+' min antes / fecha '+v.closesAfterMinutes+' min depois';}
  async function configRows(kind){var rows=[],cursor;do{var answer=await api.apiGet('/admin/atividades/configuracoes',Object.assign({kind:kind},cursor?{cursor:cursor}:{}));if(!answer.ok)throw Error(answer.message||'Não foi possível consultar a configuração.');if(kind==='models'){activityConfig.modelCreation=answer.data.modelCreation||null;activityConfig.originalModels=answer.data.originalModels||{};}rows=rows.concat(answer.data.items);cursor=answer.data.nextCursor;if(rows.length>=200&&cursor)throw Error('Há muitas configurações para esta consulta.');}while(cursor);return rows;}
  async function openActivityConfig(kind,confirmedModelId){
    if(!configKinds[kind])return;var gen=++activityConfig.generation;activityConfig.kind=kind;openModal('Modelos e regras','<p>Carregando configurações...</p>');
    try{var rows=await configRows(kind),related=kind==='models'?await configRows('windows'):kind==='windows'?await configRows('cycles'):[];var proofDestinations=kind==='windows'?await configRows('proofDestinations'):[];if(gen!==activityConfig.generation)return;activityConfig.proofDestinations=proofDestinations;activityConfig.items=rows;activityConfig.related=related;openModal('Modelos e regras','<div class="admin-form-actions">'+Object.keys(configKinds).map(function(k){return '<button type="button" class="secondary-button" data-admin-config-kind="'+k+'">'+configKinds[k]+'</button>';}).join('')+'</div><h3>'+configKinds[kind]+'</h3>'+(confirmedModelId?'<p role="status">'+(rows.some(function(v){return v.id===confirmedModelId;})?'Modelo salvo e confirmado na lista.':'Modelo salvo pelo Core. A lista ainda não confirmou sua leitura; atualize a consulta, sem repetir o salvamento.')+'</p>':'')+'<p>As alterações valem para novos registros. Atividades e chamadas existentes preservam sua base.</p>'+(!activityConfig.modelCreation||kind==='models'&&(activityConfig.modelCreation.enabled||activityConfig.originalModels?.canDraft)?'<button type="button" data-admin-config-edit="">Adicionar</button>':'')+'<ul>'+rows.map(function(v){return '<li>'+escape(configLabel(v))+(kind==='models'?' — '+escape(v.governance?.state==='DRAFT'?'Rascunho · inativo':v.status==='ACTIVE'?'Ativo':'Inativo'):'')+' <button type="button" class="secondary-button" data-admin-config-edit="'+escape(v.id)+'">'+(v.inUse||activityConfig.modelCreation?'Consultar':'Editar')+'</button></li>';}).join('')+'</ul>');}catch(e){if(gen===activityConfig.generation)showModalError(e);}
  }
  async function originalModelEditor(row){var gen=activityConfig.generation;try{var module=await import('/assets/act-ui/model-frequency-editor.mjs'),usageContexts=activityConfig.originalModels?.canManageUsage?await configRows('cycles'):[];if(gen!==activityConfig.generation)return;openModal(row?'Modelo de atividade':'Criar modelo do zero','<div data-original-model-editor></div>');module.mountOriginalModel(document.querySelector('[data-original-model-editor]'),row,activityConfig.related,activityConfig.originalModels,async function(route,payload){var result=await api.apiPost(route,{payload:JSON.stringify(payload)});if(!result.ok){var message=result.message||'Registro não confirmado. O formulário foi preservado.';toast('error',message);throw Error(message);}if(!result.data?.typeRef?.id)throw Error('Resposta sem identificação do modelo. Consulte o mesmo envio antes de tentar novamente.');activityConfig.lastConfirmedModelId=result.data.typeRef.id;return result.data;},function(){if(gen===activityConfig.generation){document.dispatchEvent(new CustomEvent('portal:atividade-configurada'));toast('success','Modelo salvo pelo Core.');openActivityConfig('models',activityConfig.lastConfirmedModelId);}},usageContexts);}catch(e){if(gen===activityConfig.generation)showModalError(e);}}
  function editActivityConfig(id,base){if(activityConfig.kind==='models'){var original=id&&activityConfig.items.find(function(v){return v.id===id&&v.governance});if(original){originalModelEditor(original);return;}if(!id&&!base&&activityConfig.originalModels?.canDraft){openModal('Novo modelo de atividade','<p>Escolha como preparar o modelo. O Core verifica sua autorização e os critérios na confirmação.</p><button type="button" data-create-original> Criar modelo do zero</button>'+(activityConfig.modelCreation?.enabled?'<div data-derived-picker></div>':''));document.querySelector('[data-create-original]').onclick=function(){originalModelEditor();};if(activityConfig.modelCreation?.enabled)import('/assets/act-ui/activity-model-template.mjs').then(function(module){var box=document.querySelector('[data-derived-picker]');if(box)module.mountTemplatePicker(box,activityConfig.items,activityConfig.modelCreation.templateIds,function(template){editActivityConfig('',template);});}).catch(showModalError);return;}}if(!id&&!base&&activityConfig.kind==='models'&&activityConfig.modelCreation){var configGeneration=activityConfig.generation;import('/assets/act-ui/activity-model-template.mjs').then(function(module){if(configGeneration!==activityConfig.generation)return;openModal('Novo modelo de atividade','<div data-model-template-picker></div>');module.mountTemplatePicker(document.querySelector('[data-model-template-picker]'),activityConfig.items,activityConfig.modelCreation.templateIds,function(template){editActivityConfig('',template);});}).catch(showModalError);return;}var kind=activityConfig.kind,row=id?activityConfig.items.find(function(v){return v.id===id}):{id:'',revision:0};if(base)row=Object.assign({},base,{id:'',revision:0,templateId:base.id});else if(row&&activityConfig.modelCreation)row=Object.assign({},row,{inUse:true});if(!row)return;var fields=configFields[kind].map(function(field){var key=field[0],label=field[1],type=field[2],value=row[key]==null?'':String(row[key]),choices=type==='proofDestinations'?activityConfig.proofDestinations.map(function(v){return [v.id,v.label||v.id]}):type==='related'?activityConfig.related.map(function(v){return [v.id,configLabel(v)]}):configOptions[type],required=['durationMinutes','attendancePolicyId','proofUploadPolicyId','group','description','principalRole','allowedPrincipalTypes','materialExtensions','materialInstructions'].includes(key)?'':' required',control;
      if(choices)control='<select name="'+key+'"'+required+(row.inUse?' disabled':'')+'><option value="">Selecionar</option>'+choices.map(function(v){return '<option value="'+escape(v[0])+'"'+(value===String(v[0])?' selected':'')+'>'+escape(v[1])+'</option>';}).join('')+'</select>';else control='<input name="'+key+'" type="'+type+'" value="'+escape(value)+'"'+required+(type==='number'?' min="0" step="1"':'')+(row.inUse?' disabled':'')+'>';if(base&&!['name','description','group','materialInstructions','showCalendar','showUpcoming'].includes(key))control='<input type="hidden" name="'+key+'" value="'+escape(value)+'"><span class="section-note">'+escape((choices&&choices.find(function(v){return String(v[0])===value})||[])[1]||value||'—')+' (herdado do modelo-base)</span>';return '<label>'+label+control+'</label>';}).join('');
    openModal(configKinds[kind],'<form data-admin-config-form>'+(row.templateId?'<input type="hidden" name="templateId" value="'+escape(row.templateId)+'"><p>Os critérios institucionais do modelo-base são preservados. Defina o nome e as orientações do novo modelo.</p>':'')+'<input type="hidden" name="kind" value="'+kind+'"><input type="hidden" name="id" value="'+escape(row.id)+'"><input type="hidden" name="revision" value="'+row.revision+'"><div class="admin-activity-form-grid">'+fields+'</div>'+(row.inUse?'<p>Consulta da configuração vigente. A edição deste registro não está habilitada neste fluxo.</p>':'<label>Motivo da configuração<textarea name="reason" required maxlength="2000"></textarea></label>')+'<p data-config-feedback role="status"></p><div class="admin-form-actions"><button type="button" class="secondary-button" data-admin-config-kind="'+kind+'">Voltar</button>'+(row.inUse?'':'<button type="submit">Salvar configuração</button>')+'</div></form>');
  }
  function saveActivityConfig(form){var data=new FormData(form),kind=String(data.get('kind')),payload={kind:kind,id:String(data.get('id')),revision:Number(data.get('revision')),reason:String(data.get('reason'))},gen=activityConfig.generation;if(data.get('templateId'))payload.templateId=String(data.get('templateId'));configFields[kind].forEach(function(f){var v=String(data.get(f[0])||'');payload[f[0]]=f[0]==='durationMinutes'&&v===''?null:f[2]==='number'?Number(v):f[2]==='boolean'?v==='true':v;});setFormBusy(form,true);var feedback=form.querySelector('[data-config-feedback]');feedback.textContent='Salvando configuração...';api.apiPost('/admin/atividades/configuracoes/salvar',{payload:JSON.stringify(payload)}).then(function(answer){if(gen!==activityConfig.generation)return;if(!answer.ok)throw Error(answer.message||'Não foi possível salvar.');document.dispatchEvent(new CustomEvent('portal:atividade-configurada'));toast('success','Configuração salva.');openActivityConfig(kind);}).catch(function(e){if(gen===activityConfig.generation)feedback.textContent=e.message;}).finally(function(){setFormBusy(form,false)});}
  function renderProtectedFields(activity, model) {
    var values = [
      ['Modelo', activity.nomeModeloPortal || (model && model.nomeModeloPortal)],
      ['ID do modelo', activity.idConfigModelo],
      ['Tipo', activity.tipoAtividade], ['Subtipo', activity.subtipoAtividade],
      ['Acesso', activity.classificacaoAcesso], ['Conta presenca', activity.contaPresenca],
      ['Conta falta', activity.contaFalta], ['Gera certificado', activity.geraCertificado],
      ['Carga horaria', activity.cargaHoraria]
    ];
    return '<section class="admin-protected-fields"><h3>Regras herdadas do modelo</h3><dl>' + values.map(function(item) {
      return '<div><dt>' + escape(item[0]) + '</dt><dd>' + escape(formatLabel(item[1]) || '-') + '</dd></div>';
    }).join('') + '</dl><p class="section-note">Esses campos sao protegidos e exigem fluxo proprio para alteracao.</p></section>';
  }

  function describeSectionState(kind, status, hasLink) {
    var s = String(status || 'PENDENTE').toUpperCase();
    if (s === 'OPCIONAL') return 'Opcional neste ciclo (sem obrigatoriedade)';
    if (s === 'NAO_SE_APLICA') return 'Sem obrigatoriedade configurada';
    if (s === 'NAO_RECONSTRUIDO') return 'Informação não reconstruída no histórico';
    if (['APROVADO', 'DISPENSADO', 'RECEBIDO', 'REENVIADO', 'REGISTRO_DOCUMENTAL', 'REFERENCIA_HISTORICA'].indexOf(s) >= 0) {
      return 'Regularizada / registrada (' + formatLabel(s) + ')';
    }
    if (hasLink) return 'Referência histórica disponível';
    return 'Pendência documental (' + formatLabel(s) + ')';
  }

  function renderRelations(detail) {
    var activity = detail.atividade || {};
    var presentations = Array.isArray(detail.apresentacoes) ? detail.apresentacoes : [];
    var involved = Array.isArray(detail.envolvidos) ? detail.envolvidos : [];
    var pending = getActivePendencies({
      statusOperacional: activity.statusOperacional,
      pendencias: Array.isArray(detail.pendencias) ? detail.pendencias : []
    });
    return [
      '<section class="admin-related-data"><h3>Vinculos e pendencias</h3>',
      '<p><strong>Apresentacoes:</strong> ' + presentations.length + ' &nbsp; <strong>Envolvidos:</strong> ' + involved.length + '</p>',
      presentations.map(function(presentation) {
        var diag = presentation.diagnosticoRegularizacao || null;
        var slideLink = presentation.linkMaterialPublico || presentation.linkMaterial || '';
        var temaTexto = presentation.tituloPlaceholder ? '' : (presentation.tituloApresentacao || presentation.tema || '');
        var impHtml = (diag && Array.isArray(diag.impedimentos) && diag.impedimentos.length && !presentation.acoesGestao?.podeRegistrarRegularizacaoTema)
          ? '<div class="admin-diagnostic-block geapa-callout geapa-callout--info" data-admin-diagnostic><div class="geapa-callout-body">' +
              (diag.pendencias && diag.pendencias.length ? '<p><strong>Pendências obrigatórias:</strong> ' + escape(diag.pendencias.join('; ')) + '</p>' : '') +
              (diag.complementares && diag.complementares.length ? '<p><strong>Informações complementares ausentes:</strong> ' + escape(diag.complementares.join('; ')) + '</p>' : '') +
              (diag.naoReconstruidos && diag.naoReconstruidos.length ? '<p><strong>Não reconstruído no histórico:</strong> ' + escape(diag.naoReconstruidos.join('; ')) + '</p>' : '') +
              (diag.opcionais && diag.opcionais.length ? '<p><strong>Itens opcionais neste ciclo:</strong> ' + escape(diag.opcionais.join('; ')) + '</p>' : '') +
              (diag.regularizados && diag.regularizados.length ? '<p><strong>Já regularizado:</strong> ' + escape(diag.regularizados.join('; ')) + '</p>' : '') +
              diag.impedimentos.map(function(imp) {
                return '<div class="admin-impediment-item"><p><strong>Impedimento operacional:</strong> ' + escape(imp.titulo) + ' — ' + escape(imp.motivo) + '</p>' +
                  '<p><strong>Como resolver:</strong> ' + escape(imp.procedimento) + '</p>' +
                  '<p><strong>Competência necessária:</strong> ' + escape(imp.competencia) + '</p>' +
                  (imp.acaoDireta === 'realize' && detail.podeRegistrarRealizacao ? '<button type="button" class="secondary-button compact-button" data-admin-focus-realize="1">Ir para Marcar como realizada</button>' : '') +
                  '</div>';
              }).join('') +
            '</div></div>'
          : '';
        var regularizeBtn = presentation.acoesGestao && presentation.acoesGestao.podeRegistrarRegularizacaoTema === true
          ? '<div><button type="button" class="secondary-button compact-button" data-admin-presentation-regularize="1" data-id-atividade="' + escape(activity.idAtividade || '') + '" data-id-apresentacao="' + escape(presentation.idApresentacao || '') + '">Regularizar apresentação</button></div>'
          : '';
        return '<article class="admin-related-file"><strong>' + escape(presentation.idApresentacao || 'Apresentacao') + '</strong>' +
          (presentation.nomeApresentador ? '<p><strong>Apresentador:</strong> ' + escape(presentation.nomeApresentador) + '</p>' : '') +
          '<p><strong>Tema/título:</strong> ' + escape(temaTexto || (presentation.tituloPlaceholder ? 'Não informado (marcador genérico "Apresentação de Membro")' : 'Não informado')) + ' — ' + escape(describeSectionState('tema', presentation.statusTituloEixo, !!temaTexto)) + '</p>' +
          '<div><span>Slide: ' + escape(describeSectionState('material', presentation.statusMaterial, !!slideLink)) + '</span>' +
          (presentation.canonicalMaterialFile ? '<a class="secondary-button compact-button" href="#" data-portal-v2-action="abrir-material-canonico" data-id-apresentacao="' + escape(presentation.idApresentacao) + '" target="_blank" rel="noopener noreferrer">Abrir slide</a>' : slideLink ? '<a class="secondary-button compact-button" href="' + escape(slideLink) + '" target="_blank" rel="noopener noreferrer">Abrir slide</a>' : '') + '</div>' +
          '<div><span>Foto da reuniao: ' + escape(describeSectionState('foto', presentation.statusFotoReuniao, !!presentation.linkFotoReuniao)) + '</span>' +
          (presentation.canonicalPhotoFile ? '<a class="secondary-button compact-button" href="#" data-portal-v2-action="abrir-foto-canonica" data-id-apresentacao="' + escape(presentation.idApresentacao) + '" target="_blank" rel="noopener noreferrer">Abrir foto</a>' : presentation.linkFotoReuniao ? '<a class="secondary-button compact-button" href="' + escape(presentation.linkFotoReuniao) + '" target="_blank" rel="noopener noreferrer">Abrir foto</a>' : '') + '</div>' +
          regularizeBtn +
          impHtml +
          '</article>';
      }).join(''),
      pending.length ? '<div>' + pending.map(function(item) {
        var extra = Array.isArray(item.motivosDescritos) && item.motivosDescritos.length
          ? ' (' + item.motivosDescritos.map(function(m) { return m.label || m.code; }).join('; ') + ')'
          : '';
        return '<span class="geapa-badge geapa-badge--pending">' + escape(translatePendingChip(item) + extra) + '</span>';
      }).join('') + '</div>' : '<p class="geapa-badge geapa-badge--neutral">Sem pendências vinculadas</p>',
      '</section>'
    ].join('');
  }

  function saveEdit(form) {
    var data = new FormData(form);
    var id = String(data.get('idAtividade') || '');
    var revision = Number(data.get('revision'));
    var detail = state.details[id] || {};
    var policy = buildEditPolicy(detail);
    var camposPolicy = policy.campos || {};
    var fields = {}, proposeFields = {}, needsReason = false, needsConfirm = false, presDirectL3 = false;
    function coerceEditVal(key, value) {
      if (key === 'cargaHoraria' && value !== '') return Number(value);
      if (['contaPresenca', 'contaFalta', 'permiteJustificativa'].indexOf(key) >= 0) return value === 'true';
      return value;
    }
    Array.prototype.forEach.call(form.querySelectorAll('[data-edit-field]'), function(ctrl) {
      var key = ctrl.getAttribute('data-edit-field');
      var initial = ctrl.getAttribute('data-initial-value') || '';
      var value = String(ctrl.value ?? '');
      if (value !== initial) {
        var rule = camposPolicy[key] || {};
        if (ctrl.hasAttribute('data-mixed-level3-field')) {
          proposeFields[key] = coerceEditVal(key, value);
        } else {
          fields[key] = coerceEditVal(key, value);
          if (rule.retificacaoPresidencialDireta) presDirectL3 = true;
        }
        if (rule.exigeJustificativa) needsReason = true;
        if (rule.exigeConfirmacao) needsConfirm = true;
      }
    });
    var feedback = form.querySelector('[data-edit-feedback]');
    var hasDirect = Object.keys(fields).length > 0;
    var hasPropose = Object.keys(proposeFields).length > 0;
    if (!hasDirect && !hasPropose) {
      if (feedback) feedback.textContent = 'Nenhuma alteração detectada para salvar.';
      return;
    }
    var motivo = String(data.get('motivo') || '').trim();
    var confirmado = data.has('confirmado');
    if (needsReason && !motivo) {
      if (feedback) feedback.textContent = 'Informe a justificativa para salvar esta alteração.';
      return;
    }
    if (needsConfirm && !confirmado) {
      if (feedback) feedback.textContent = 'Marque a confirmação ciente dos impactos operacionais.';
      return;
    }
    setFormBusy(form, true);
    if (feedback) feedback.textContent = hasPropose && !hasDirect ? 'Enviando proposta Nível 3 à Presidência...' : 'Salvando alterações...';
    var promise;
    if (hasDirect) {
      var reqPayload = { idAtividade: id, revision: revision, campos: fields };
      if (presDirectL3) reqPayload.retificacaoPresidencialDireta = true;
      if (motivo) reqPayload.motivo = motivo;
      if (confirmado) reqPayload.confirmado = true;
      promise = api.apiPost('/admin/atividades/salvar', { payload: JSON.stringify(reqPayload) })
        .then(function(response) {
          if (!response.ok) throw response;
          if (!hasPropose) return { kind: 'direct', response: response };
          return api.apiPost('/admin/atividades/retificacao/propor', {
            payload: JSON.stringify({ idAtividade: id, revision: revision + 1, campos: proposeFields, motivo: motivo })
          }).then(function(propRes) {
            if (!propRes.ok) return { kind: 'partial_mixed', saveResponse: response, proposeError: propRes };
            return { kind: 'mixed', saveResponse: response, propRes: propRes };
          }, function(propErr) {
            return { kind: 'partial_mixed', saveResponse: response, proposeError: propErr };
          });
        });
    } else {
      promise = api.apiPost('/admin/atividades/retificacao/propor', {
        payload: JSON.stringify({ idAtividade: id, revision: revision, campos: proposeFields, motivo: motivo })
      }).then(function(propRes) {
        if (!propRes.ok) throw propRes;
        return { kind: 'propose_only', propRes: propRes };
      });
    }
    promise.then(function onResponse(outcome) {
        delete state.details[id];
        notificarAtividadesAtualizadas(id, outcome.kind === 'propose_only' ? 'RETIFICACAO_PROPOR' : 'SALVAR');
        if (outcome.kind === 'mixed') {
          toast('success', 'Alterações diretas/Nível 2 salvas e proposta Nível 3 enviada à Presidência.');
        } else if (outcome.kind === 'partial_mixed') {
          var errMsg = adminErrorMessage(outcome.proposeError, 'Falha ao propor Nível 3.');
          toast('warning', 'Alterações diretas salvas, mas a proposta Nível 3 requer revisão: ' + errMsg);
        } else if (outcome.kind === 'propose_only') {
          toast('success', 'Proposta de retificação Nível 3 enviada à Presidência.');
        } else {
          var response = outcome.response;
          toast('success', response.projection?.state === 'PENDING' ? 'Alteração salva pelo Core. A listagem será atualizada em instantes.' : (response.message || 'Atividade atualizada.'));
        }
        openDetail(id, true);
        loadActivities(true);
      })
      .catch(function onError(error) {
        var message = adminErrorMessage(error, error && error.message ? error.message : 'Nao foi possivel salvar a atividade.');
        var fieldErrors = error && error.data && error.data.fieldErrors ? error.data.fieldErrors : {};
        if (Object.keys(fieldErrors).length && ui.aplicarErrosCampos) {
          ui.aplicarErrosCampos(form, fieldErrors);
        }
        if (feedback) feedback.textContent = message;
        toast('error', message);
      })
      .finally(function done() { setFormBusy(form, false); });
  }

  function confirmActionDialog(title, message, confirmLabel, onConfirm, returnFocus) {
    var existing = document.getElementById('admin-state-confirm-dialog');
    if (existing) existing.remove();
    var dialog = document.createElement('dialog');
    dialog.id = 'admin-state-confirm-dialog';
    dialog.className = 'geapa-detail-dialog';
    dialog.setAttribute('role', 'alertdialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.innerHTML = '<header class="geapa-detail-dialog-header"><h2>' + escape(title) + '</h2></header>' +
      '<p>' + escape(message) + '</p>' +
      '<div class="admin-form-actions">' +
      '<button type="button" class="secondary-button" data-confirm-cancel>Cancelar</button>' +
      '<button type="button" class="primary-button" data-confirm-ok>' + escape(confirmLabel || 'Confirmar') + '</button>' +
      '</div>';
    document.body.appendChild(dialog);
    function cleanup(confirmed) {
      dialog.removeEventListener('cancel', onCancel);
      if (typeof dialog.close === 'function' && dialog.open) dialog.close();
      dialog.remove();
      if (returnFocus && returnFocus.isConnected && typeof returnFocus.focus === 'function') returnFocus.focus();
      if (confirmed) onConfirm();
    }
    function onCancel(e) { e.preventDefault(); cleanup(false); }
    dialog.addEventListener('cancel', onCancel);
    dialog.querySelector('[data-confirm-cancel]').addEventListener('click', function() { cleanup(false); });
    dialog.querySelector('[data-confirm-ok]').addEventListener('click', function() { cleanup(true); });
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    dialog.querySelector('[data-confirm-cancel]').focus();
  }

  function executeStateAction(action, idAtividade, button) {
    if (!idAtividade) return;
    var titles = {
      publicar: 'Confirmar publicação',
      ocultar: 'Ocultar atividade',
      cancelar: 'Cancelar atividade',
      reabrir: 'Reabrir atividade'
    };
    var messages = {
      publicar: 'Publicar esta atividade no Portal?',
      ocultar: 'Ocultar esta atividade do Portal?',
      cancelar: 'Cancelar esta atividade sem apagar seus dados?',
      reabrir: 'Reabrir esta atividade como rascunho?'
    };
    var shown = state.details[idAtividade] || state.activities.find(function(item) { return item.idAtividade === idAtividade; });
    var revision = shown && shown.canonicalActivityRevision;
    if (!Number.isSafeInteger(revision)) { toast('error', 'Atualize os dados da atividade antes de confirmar.'); return; }
    confirmActionDialog(titles[action] || 'Confirmar ação', messages[action] || 'Confirmar esta ação?', 'Confirmar', function() {
      var originalText = button && button.textContent || '';
      if (button) {
        button.disabled = true;
        button.textContent = 'Enviando...';
      }
      ui.mostrarLoading('Atualizando atividade...');
      api.apiPost('/admin/atividades/' + action, { payload: JSON.stringify({ idAtividade: idAtividade, revision: revision }) })
        .then(function onResponse(response) {
          if (!response.ok) throw response;
          delete state.details[idAtividade];
          notificarAtividadesAtualizadas(idAtividade, action.toUpperCase());
          var warnings = response.warnings || response.avisos || response.data && response.data.warnings || [];
          toast(warnings.length ? 'warning' : 'success', warnings.length
            ? (warnings[0].message || warnings[0].mensagem || response.message || 'Acao registrada com pendencias secundarias.')
            : (response.projection?.state === 'PENDING' ? 'Ação confirmada pelo Core. Listagem em atualização.' : (response.message || 'Acao concluida.')));
          closeModal();
          loadActivities(true);
        })
        .catch(function onError(error) { toast('error', error && error.message ? error.message : 'Nao foi possivel concluir a acao.'); })
        .finally(function done() {
          if (button) {
            button.disabled = false;
            button.textContent = originalText;
          }
          ui.ocultarLoading();
        });
    }, button);
  }

  function filterActivities(items, filters) {
    return (items || []).filter(function(item) {
      if (filters.statusOperacional && item.statusOperacional !== filters.statusOperacional) return false;
      if (filters.statusPublicacao && item.statusPublicacaoPortal !== filters.statusPublicacao) return false;
      if (filters.visibilidade && item.visibilidadePortal !== filters.visibilidade) return false;
      if (filters.ciclo && (item.ciclo || item.rotuloSemestre) !== filters.ciclo) return false;
      if (filters.modelo && item.idConfigModelo !== filters.modelo) return false;
      if (filters.tipo && item.tipoAtividade !== filters.tipo) return false;
      if (filters.subtipo && item.subtipoAtividade !== filters.subtipo) return false;
      if (filters.pendencia && !getActivePendencies(item).some(function(pending) { return pendingKind(pending) === filters.pendencia; })) return false;
      if (filters.texto) {
        var search = String(filters.texto).toLowerCase();
        var text = [item.idAtividade, item.tituloPublico, item.nomeModeloPortal, item.nomePessoaPrincipalPublico].join(' ').toLowerCase();
        if (text.indexOf(search) < 0) return false;
      }
      return true;
    });
  }

  function notificarAtividadesAtualizadas(idAtividade, acao) {
    document.dispatchEvent(new CustomEvent('portal:atividades-atualizadas', {
      detail: {
        idAtividade: String(idAtividade || ''),
        acao: String(acao || '')
      }
    }));
  }

  function getActivePendencies(item) {
    var status = String((item || {}).statusOperacional || '').toUpperCase();
    if (['CANCELADA', 'CANCELADO', 'ARQUIVADA', 'ARQUIVADO'].indexOf(status) >= 0) return [];
    return Array.isArray((item || {}).pendencias) ? item.pendencias : [];
  }

  function pendingKind(value) {
    return typeof value === 'string' ? value : value && typeof value.tipo === 'string' ? value.tipo : '';
  }

  function textField(name, label, value, type) {
    return '<label><span>' + escape(label) + '</span><input type="' + (type || 'text') + '" name="' + name + '" value="' + escape(value || '') + '"></label>';
  }

  function textareaField(name, label, value) {
    return '<label class="admin-field-wide"><span>' + escape(label) + '</span><textarea name="' + name + '" rows="3">' + escape(value || '') + '</textarea></label>';
  }

  function selectField(name, label, values, selected) {
    return '<label><span>' + escape(label) + '</span><select name="' + name + '">' + values.map(function(value) {
      return '<option value="' + escape(value) + '"' + (value === selected ? ' selected' : '') + '>' + escape(formatLabel(value)) + '</option>';
    }).join('') + '</select></label>';
  }

  function openModal(title, content) {
    var modal = document.getElementById('atividade-modal');
    var titleNode = document.getElementById('atividade-modal-title');
    var contentNode = document.getElementById('atividade-modal-content');
    if (!modal || !contentNode) return;
    if (titleNode) titleNode.textContent = title;
    contentNode.innerHTML = content;
    global.PortalDesign.openDetailDialog(modal,function(){state.detailRequest++;contentNode.textContent='';});
  }

  function closeModal() {
    var modal = document.getElementById('atividade-modal');
    global.PortalDesign.closeDetailDialog(modal);
    if (modal) modal.hidden = true;
    document.body.classList.remove('modal-open');
  }

  function showModalError(error) {
    openModal('Gestao da atividade', '<p class="empty-state readonly-error">' + escape(adminErrorMessage(error, 'Erro ao carregar detalhe.')) + '</p><button class="secondary-button" type="button" data-admin-modal-close>Fechar</button>');
  }

  function setFormBusy(form, busy) {
    Array.prototype.forEach.call(form.querySelectorAll('button, input, select, textarea'), function(control) { control.disabled = !!busy; });
  }

  function normalizeTimeInput(value) { return String(value || '').trim().replace('h', ':'); }
  function adminErrorMessage(error, fallback) {
    var code = String(error && (error.code || error.errorCode) || '').toUpperCase();
    var message = String(error && error.message || '');
    if (code === 'ACAO_NAO_RECONHECIDA' || /acao nao reconhecida/i.test(message.normalize ? message.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : message)) {
      return 'O backend publicado ainda nao possui a gestao de atividades. Atualize o Apps Script e publique uma nova versao da API.';
    }
    return message || fallback;
  }
  function formatLabel(value) { if (typeof value === 'boolean') return value ? 'Sim' : 'Nao'; return ui.formatarRotulo ? ui.formatarRotulo(value || '') : String(value || ''); }
  function toast(type, message) { ui.mostrarToast({ type: type, message: message }); }
  function escape(value) { return ui.escaparHtml(String(value === null || value === undefined ? '' : value)); }
  function getContainer() { return document.getElementById('placeholder-content'); }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})(window);
