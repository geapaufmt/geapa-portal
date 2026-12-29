/**
 * Diretório administrativo de pessoas; consulta e ações autorizadas separadamente.
 * O navegador consome apenas o contrato sanitizado do Core canônico.
 */
(function configurarAdminMembros(global) {
  var api = global.PortalGeapaApi;
  var ui = global.PortalGeapaUi;
  var navigation = global.PortalGeapaNavigation;
  var state = {
    active: false,
    loading: false,
    filters: {},
    people: false, snapshot: null, detailGeneration: 0, order: "title-asc", filtersOpen: false, generation: 0,
    page: 1,
    pageSize: 25,
    items: [],
    pagination: {},
    options: {},
    lastUpdate: '',
    debounce: null
  };
  var cadastral = null;
  var cadastralTimer = null;
  var cadastralGeneration = 0;
  var rgaState = null;
  var rgaTimer = null;
  var rgaGeneration = 0;
  var detailRgaContext = { available: false, status: null, academicIdLabel: '' };

  var catalogHandle = null;
  var showCourseCatalog = false;
  var classifyRgaErrorKind = function(code, isNetworkError) {
    var c = String(code || '').toUpperCase();
    if (c === 'ACCESS_REVOKED' || c === 'CAPABILITY_REQUIRED' || c === 'ACESSO_NEGADO' || c === 'AUTHORIZATION_DENIED' || c === 'M13_AUTHZ_DENIED') return 'denied';
    if (c === 'RATE_LIMIT_EXCEEDED') return 'rate_limit';
    if (c === 'COMMAND_PAYLOAD_INVALID' || c === 'PRIVACY_PII_PROHIBITED') return 'validation';
    if (isNetworkError || c === 'INTERNAL' || c === 'UNAVAILABLE' || c === 'DEADLINE_EXCEEDED' || c === 'SERVICE_UNAVAILABLE') return 'transient';
    return null;
  };
  var clearRga = function() {
    rgaGeneration++;
    if (rgaTimer) {
      clearTimeout(rgaTimer);
      rgaTimer = null;
    }
    if (rgaState && rgaState.data) { try { delete rgaState.data.rga; } catch {} }
    rgaState = null;
    detailRgaContext = { available: false, status: null, academicIdLabel: '' };
    var rgaRootClear = typeof document.querySelector === 'function' ? document.querySelector('#membro-admin-modal [data-person-rga-root]') : null;
    if (rgaRootClear && global.PortalPeople?.rga) { rgaRootClear.innerHTML = global.PortalPeople.rga({ status: 'idle' }); }
  };
  var clearCadastral = function(keepMessage) {
    cadastralGeneration++;
    if (cadastralTimer) {
      clearTimeout(cadastralTimer);
      cadastralTimer = null;
    }
    if (cadastral && cadastral.data && cadastral.data.fields) {
      try {
        delete cadastral.data.fields.cpf;
        delete cadastral.data.fields.birthDate;
        delete cadastral.data.fields.naturalness;
        delete cadastral.data.fields.sex;
        cadastral.data.fields = {};
      } catch {}
    }
    cadastral = null;
    var root = typeof document.querySelector === 'function' ? document.querySelector('#membro-admin-modal [data-person-cadastral-root]') : null;
    if (root) {
      root.innerHTML = keepMessage && global.PortalPeople?.cadastral
        ? global.PortalPeople.cadastral({ status: 'error', message: keepMessage })
        : '';
    }
  }

  var pendingSessionReload = false;
  var isRegistrationWriteBusy = function() {
    return typeof document.querySelector === 'function' && Boolean(document.querySelector('#member-registration-modal[aria-busy="true"]'));
  };

  document.addEventListener('portal:act-session-cleared',function(){pendingSessionReload=false;state.generation++;clearTimeout(state.debounce);state.items=[];state.options={};state.pagination={};state.loading=false;clearCadastral();clearRga();var el=getContainer();if(el)el.textContent='';closeDetail();state.active=false;});
  document.addEventListener('portal:act-session-suspended',function(){clearCadastral();clearRga();});
  document.addEventListener('portal:members-session-unavailable',function(){clearCadastral();clearRga();});

  /** Inicializa eventos da rota e dos controles da tela. */
  function start() {
    if (!api || !ui || !navigation) return;
    document.addEventListener('portal:navigationchange', function onNavigation(event) {
      var route = event.detail && event.detail.rota;
      var nextActive = !!(route && route.id === 'admin-membros');
      if (!nextActive && state.active) { clearCadastral(); clearRga(); closeDetail(); }
      state.active = nextActive;
      if (state.active) loadMembers();
    });
    document.addEventListener('submit', handleSubmit);
    document.addEventListener('change', handleChange);
    document.addEventListener('input', handleInput);
    document.addEventListener('click', handleClick);
    global.PortalDocumentManifestations?.watchRestoration?.({
      container: getContainer,
      isCurrent: function () { return state.active; },
      onRestore: function () { loadMembers(); }
    });
    document.addEventListener('portal:memberregistered', function reloadAfterRegistration() { pendingSessionReload = false; state.page = 1; loadMembers(); });
    document.addEventListener('portal:members-session-ready', function reloadOnMembersReady() {
      if (!state.active) return;
      if (isRegistrationWriteBusy()) { pendingSessionReload = true; return; }
      if (!state.loading) { pendingSessionReload = false; loadMembers(); }
    });
    document.addEventListener('portal:member-registration-write-settled', function reloadPendingAfterRegistrationWrite() {
      if (!pendingSessionReload) return;
      pendingSessionReload = false;
      if (!state.active || state.loading || isRegistrationWriteBusy()) return;
      loadMembers();
    });
    if (navigation.getRotaAtual && navigation.getRotaAtual() === 'admin-membros') {
      state.active = true;
      loadMembers();
    }
  }

  /** Solicita ao backend uma pagina filtrada de membros. */
  function loadMembers() {
    if (!state.active) return;
    var permissions=global.PortalDevContext?.members;
    if(permissions===null||(permissions&&permissions.available===false)){
      state.generation++;state.loading=false;
      if(!getContainer()?.querySelector('[data-admin-members-filters]')&&!getContainer()?.querySelector('[data-member-registration-open]'))renderLoading();
      return;
    }
    if(permissions?.available&&!permissions.canReadDirectory&&!permissions.canReadPeople&&(permissions.canSuperviseEnrollment||permissions.canRegister)){
      state.generation++;state.loading=false;state.items=[];
      getContainer().innerHTML=global.PortalDesign.header('Ingresso de membros','',global.PortalGeapaMemberRegistration.renderAction(),'admin-membros-title');return;
    }
    state.people=permissions?.canReadPeople===true;
    state.loading = true;
    var generation=++state.generation;
    var focusName=document.activeElement?.closest('[data-admin-members-filters]')?document.activeElement.name:null;
    if(!getContainer()?.querySelector('[data-admin-members-filters]'))renderLoading();
    getContainer()?.setAttribute('aria-busy','true');
    api.apiGet(state.people?'/admin/pessoas':'/admin/membros', state.people?Object.assign({query:state.filters.texto||'',category:state.filters.category||'',state:state.filters.state||'',role:state.filters.role||'',order:state.order==='title-desc'?'name-desc':'name-asc',page:state.page,pageSize:state.pageSize},state.page>1&&state.snapshot?{snapshot:state.snapshot}:{}):{
      filtros: JSON.stringify(Object.assign({}, state.filters, {
        ordem: state.order,
        pagina: state.page,
        pageSize: state.pageSize
      }))
    }).then(function onResponse(response) {
      if(generation!==state.generation)return;
      if (!response || response.ok !== true) {
        var error = new Error(response && response.message || 'Não foi possível carregar as pessoas.');
        error.code = response && (response.code || response.errorCode) || '';
        throw error;
      }
      var data = response.data || {};
      state.items = state.people?(data.items||[]):Array.isArray(data.itens) ? data.itens : [];
      state.snapshot=state.people?data.snapshot:null;
      state.pagination = state.people?{totalItens:data.total,pagina:data.page,totalPaginas:data.pages}:data.paginacao || {};
      state.options = state.people?(data.options||{}):data.opcoesFiltros || {};
      state.lastUpdate = data.ultimaAtualizacaoResumo || '';
      renderContent();
      if(focusName){var focus=getContainer()?.querySelector('[name="'+focusName+'"]');focus?.focus();if(focus?.type==='search')focus.setSelectionRange(focus.value.length,focus.value.length);}
    }).catch(function onError(error) {
      if(generation!==state.generation)return;
      if(error.code==='DIRECTORY_CHANGED'){state.page=1;state.snapshot=null;error.message='O cadastro mudou durante a consulta. Atualize para retornar à primeira página.';}
      renderError(error);
    }).then(function done() {
      if(generation===state.generation){state.loading=false;getContainer()?.setAttribute('aria-busy','false');}
    });
  }

  /** Renderiza o cabecalho compartilhado pelos estados da tela. */
  function renderShell(content) {
    var container = getContainer();
    if (!container || !state.active) return;
    container.classList.add('geapa-admin');
    var canManageCourses = !!global.PortalGeapaAuth?.hasPermissao?.('membros:gerenciar_cursos');
    var actions=(showCourseCatalog
      ?'<button type="button" class="secondary-button" data-admin-members-catalog-close>Voltar para pessoas</button>'
      :'<button type="button" data-admin-members-refresh>Atualizar</button>'+
      (global.PortalGeapaMemberRegistration?global.PortalGeapaMemberRegistration.renderAction():'')+
      (canManageCourses?'<button type="button" class="secondary-button" data-admin-members-catalog-open>Catálogo acadêmico</button>':'')+
      (global.PortalAdminNavigation?.isDirector()&&!global.PortalDevContext?.members?.canRegister&&!canManageCourses?global.PortalAdminNavigation.restricted('Cadastrar pessoa aprovada'):''));
    container.innerHTML='<div class="geapa-pattern geapa-pattern-list">'+global.PortalDesign.header('Pessoas',showCourseCatalog?'Catálogo acadêmico de cursos e máscaras de RGA.':state.people?'Diretório institucional: relações e dados autorizados.':'Consulta atual de Membros. O diretório completo aguarda autorização específica.',actions,'admin-membros-title')+content+'</div>';
    if (ui.hidratarLoadersLocais) ui.hidratarLoadersLocais(container);
  }

  /** Exibe o estado de carregamento sem apagar o contexto da rota. */
  function renderLoading() {
    renderShell('<div class="admin-members-state">' + montarLoadingLocal('Carregando pessoas...') + '</div>');
  }

  /** Renderiza filtros, resumo, tabela, cards e paginacao. */
  function renderContent() {
    // Keep the latest disclosure choice when a slower query replaces the cards.
    var filterPanel = getContainer()?.querySelector('[data-geapa-filters]');
    if (filterPanel) state.filtersOpen = filterPanel.open;
    var pagination = state.pagination || {};
    var total = Number(pagination.totalItens || 0);
    renderShell([
      renderFreshness(),
      renderFilters(),
      global.PortalDesign.summary(total,total===1?'pessoa encontrada':'pessoas encontradas',Number(pagination.pagina||1),Number(pagination.totalPaginas||1)),
      state.items.length ? renderCards(state.items) : renderEmpty(),
      renderPagination()
    ].join(''));
  }

  /** Exibe aviso quando o cache operacional nao possui atualizacao recente. */
  function renderFreshness() {
    if(state.people)return '<p class="geapa-detail-note">Consulta validada pelo Core. Nenhum dado privado é incluído na listagem.</p>';
    var update = parseDate(state.lastUpdate);
    var stale = !update || Date.now() - update.getTime() > 48 * 60 * 60 * 1000;
    if (!stale) {
      return '<p class="admin-members-updated">Resumo atualizado em ' + escape(formatDateTime(update)) + '.</p>';
    }
    return '<div class="admin-members-stale"><strong>Resumo em atualizacao</strong><span>Alguns indicadores podem estar vazios ou desatualizados.</span></div>';
  }

  /** Monta os controles de busca e filtros enviados ao backend. */
  function renderFilters() {
    var ds=global.PortalDesign;
    return '<form class="geapa-list-toolbar-box" data-admin-members-filters>'+ds.filters(fieldText('texto','Buscar pessoas','Nome, Código GEAPA ou ID da pessoa'),ds.sortField(state.order,false),
      state.people?global.PortalPeople.filters(state.filters,state.options):fieldSelect('tipoVinculo','Categoria',state.options.tiposVinculo)+fieldSelect('statusVinculo','Situação do vínculo',state.options.statusVinculo),
      ds.activeFilters(state.filters),state.filtersOpen,'<button type="button" data-admin-members-clear>Limpar filtros</button>')+'</form>';
  }

  function contarFiltrosAtivos() {
    return Object.keys(state.filters || {}).filter(function active(key) {
      return String(state.filters[key] || '').trim() !== '';
    }).length;
  }

  /** Monta um campo de busca preservando o valor atual. */
  function fieldText(name, label, placeholder) {
    return '<label class="admin-members-search"><span>' + escape(label) + '</span><input type="search" name="' + name + '" value="' + escape(state.filters[name] || '') + '" placeholder="' + escape(placeholder) + '"></label>';
  }

  /** Monta um filtro select com opcoes fornecidas pelo Core. */
  function fieldSelect(name, label, values) {
    var selected = String(state.filters[name] || '');
    var list = Array.isArray(values) ? values : [];
    return [
      '<label><span>' + escape(label) + '</span><select name="' + name + '"><option value="">Todos</option>',
      list.map(function option(value) {
        return '<option value="' + escape(value) + '"' + (String(value) === selected ? ' selected' : '') + '>' + escape(formatLabel(value)) + '</option>';
      }).join(''),
      '</select></label>'
    ].join('');
  }

  function renderCards(items) {
    if(state.people)return global.PortalPeople.cards(items);
    var ds=global.PortalDesign;
    return '<div class="geapa-record-grid">'+items.map(function(item){return ds.card({id:item.idPessoa,displayId:item.institutionalCode||'Código em regularização',title:item.nomeExibicao||'Membro',titleAttribute:'data-admin-member-detail',
      headHtml:ds.statusBadge?ds.statusBadge(item.statusVinculoAtual,ds.statusToneFor(item.statusVinculoAtual,'tenure')):ds.badge(item.statusVinculoAtual),factsHtml:ds.fact('Vínculo',formatLabel(item.tipoVinculoAtual))+ds.fact('Função',item.cargoFuncaoAtual)+ds.fact('Perfil',item.perfilPortalCalculado)+
        ds.fact('RGA',item.rga)+ds.fact('E-mail',item.email)+ds.fact('Frequência',item.frequenciaResumida)+ds.fact('Semestres',item.qtdSemestresNoGrupo)+ds.fact('Apresentações',item.qtdApresentacoesRealizadas),
      footerHtml:'<span>Consulta autorizada</span><button type="button" data-admin-member-detail="'+escape(item.idPessoa)+'">Ver detalhes</button>'
    });}).join('')+'</div>';
  }
  function renderPagination(){var p=state.pagination||{};return global.PortalDesign.pagination(Number(p.pagina||1),Number(p.totalPaginas||1),'data-admin-members-page');}

  /** Exibe o estado vazio mantendo os filtros visiveis. */
  function renderEmpty() {
    return '<div class="admin-members-state portal-empty-state"><strong>Nenhuma pessoa encontrada</strong><p>Ajuste ou limpe os filtros para ampliar a busca.</p></div>';
  }

  /** Exibe erros de autorizacao, publicacao ou indisponibilidade sem detalhes tecnicos sensiveis. */
  function renderError(error) {
    if (global.PortalDocumentManifestations?.isManifestationBlockedResult?.(error)) {
      renderShell(global.PortalDocumentManifestations.renderRestrictionNotice());
      return;
    }
    var code = String(error && (error.code || error.errorCode) || '').toUpperCase();
    var message = String(error && error.message || 'Não foi possível carregar as pessoas.');
    if (code === 'ACAO_NAO_RECONHECIDA') message = 'O backend publicado ainda nao possui a area de membros. Atualize o Web App.';
    if (code === 'ACESSO_NEGADO') message = 'Seu perfil nao possui permissao para consultar membros.';
    renderShell('<div class="admin-members-state admin-members-error"><strong>Falha ao carregar</strong><p>' + escape(message) + '</p><button class="secondary-button compact-button" type="button" data-admin-members-retry>Tentar novamente</button></div>');
  }

  function effectivation(content,personId,stateKey,refresh) {
    if(stateKey!=='MEMBRO_INGRESSANTE'||personId===global.PortalGeapaAuth.getUsuarioAtual?.()?.idPessoa||!global.PortalGeapaAuth.hasPermissao('membros:cadastrar_novos_membros'))return;
    var section=document.createElement('details');
    var modal=content.closest('.modal-backdrop');modal?.setAttribute('data-geapa-protect-draft','');
    section.innerHTML='<summary>Efetivar membro</summary><form><label>Data de efetivação<input type="date" name="recognizedOn" required></label><label>Referência ou observação, se necessária<input name="reference" maxlength="500"></label><button type="submit">Confirmar efetivação</button><p role="status"></p></form>';
    content.appendChild(section);
    var form=section.querySelector('form'),date=form.elements.recognizedOn;
    date.value=date.max=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Cuiaba',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    date.addEventListener('input',function(){
      var historical=!!date.value&&date.value<date.max;
      form.elements.reference.required=historical;
      form.querySelector('[role=status]').textContent=historical?'Informe o fundamento da data reconhecida. O Portal atualizará as permissões e obrigações a partir de hoje.':'';
    });
    form.addEventListener('submit',async function(event){
      event.preventDefault();var button=form.querySelector('button');if(button.disabled)return;button.disabled=true;modal?.setAttribute('aria-busy','true');
      try {
        var answer=await api.apiPost('/admin/membros/efetivar',{payload:JSON.stringify({personId:personId,recognizedOn:date.value,reference:form.elements.reference.value.trim()})});
        if(!answer.ok)throw Error(answer.message||'Efetivação não confirmada.');
        if(section.isConnected){modal?.removeAttribute('data-geapa-dirty');refresh();}
      } catch(error){form.querySelector('[role=status]').textContent=error.message;button.disabled=false;}
      finally{modal?.removeAttribute('aria-busy');}
    });
  }
  function openPersonDetail(personId){
    var modal=document.getElementById('membro-admin-modal'),content=document.getElementById('membro-admin-modal-content'),title=document.getElementById('membro-admin-modal-title'),generation=++state.detailGeneration,session=state.generation;
    if(!modal||!content)return;clearCadastral();clearRga();if(title)title.textContent='Pessoa';content.innerHTML=montarLoadingLocal('Consultando pessoa...');
    global.PortalDesign.openDetailDialog(modal,function(){state.detailGeneration++;clearCadastral();clearRga();content.textContent='';modal.removeAttribute('data-geapa-protect-draft');modal.removeAttribute('aria-busy');});
    function currentDetail(){return state.active&&generation===state.detailGeneration;}
    function scheduleRgaExpiry(validUntil,token){
      if(rgaTimer){clearTimeout(rgaTimer);rgaTimer=null;}
      if(!Number.isFinite(validUntil))return;
      var ms=Math.max(0,Math.min(2147483647,Math.trunc(validUntil-Date.now())));
      rgaTimer=setTimeout(function(){if(token===rgaGeneration&&currentDetail())clearRga();},ms);
    }
    function scheduleCadastralExpiry(validUntil,token){
      if(cadastralTimer){clearTimeout(cadastralTimer);cadastralTimer=null;}
      if(!Number.isFinite(validUntil))return;
      var ms=Math.max(0,Math.min(2147483647,Math.trunc(validUntil-Date.now())));
      cadastralTimer=setTimeout(function(){if(token===cadastralGeneration&&currentDetail())clearCadastral('A autorização desta consulta cadastral expirou. Clique em Tentar novamente para revalidar.');},ms);
    }
    function renderCadastralState(){
      var root=content.querySelector('[data-person-cadastral-root]');
      if(!root||!global.PortalPeople?.cadastral)return;
      var payload=Object.assign({},cadastral||{status:'idle'},{
        rgaConsultationAvailable:detailRgaContext.available===true,
        rgaConsultationStatus:detailRgaContext.status||null,
        academicIdLabel:detailRgaContext.academicIdLabel||''
      });
      root.innerHTML=global.PortalPeople.cadastral(payload);
    }
    function fetchCadastral(revealCpf,purpose,includeDemographics){
      if(!currentDetail())return;
      var reqCadastralGen=++cadastralGeneration;
      var preservedMask=cadastral?.maskedCpf??cadastral?.data?.fields?.cpfMasked??null;
      var keepDemographics=Boolean(includeDemographics===true||(revealCpf&&cadastral?.demographicsIncluded));
      var effectivePurpose=purpose||(revealCpf?cadastral?.purpose:keepDemographics?cadastral?.demographicsPurpose:null)||'CIVIL_IDENTITY_VERIFICATION';
      if(!cadastral)cadastral={status:'loading',revealedVisible:false,demographicsIncluded:keepDemographics,purpose:'CIVIL_IDENTITY_VERIFICATION',demographicsPurpose:'CADASTRAL_REGULARIZATION',cpfPending:false,demographicsPending:false,maskedCpf:preservedMask};
      else if(revealCpf){cadastral.cpfPending=true;if(purpose)cadastral.purpose=purpose;}
      else if(includeDemographics){cadastral.demographicsPending=true;if(purpose)cadastral.demographicsPurpose=purpose;}
      else{cadastral.status='loading';cadastral.revealedVisible=false;cadastral.demographicsIncluded=false;}
      renderCadastralState();
      var params={personId:personId};
      if(revealCpf){params.revealCpf=true;params.purpose=cadastral.purpose||'CIVIL_IDENTITY_VERIFICATION';}
      if(keepDemographics){params.includeDemographics=true;if(!params.purpose)params.purpose=cadastral?.demographicsPurpose||effectivePurpose||'CADASTRAL_REGULARIZATION';}
      api.apiGet('/admin/pessoas/dados-cadastrais',params).then(function(res){
        if(!currentDetail()||reqCadastralGen!==cadastralGeneration)return;
        if(!res?.ok||!res.data){
          var msg=(res&&res.message)||'Não foi possível consultar os dados cadastrais.';
          if((revealCpf||includeDemographics)&&cadastral?.data){cadastral.cpfPending=false;cadastral.demographicsPending=false;renderCadastralState();var errBox=content.querySelector('[data-person-cadastral-root]');if(errBox){var alertEl=document.createElement('p');alertEl.setAttribute('role','alert');alertEl.className='geapa-detail-note';alertEl.textContent=msg;errBox.appendChild(alertEl);}return;}
          cadastral={status:'error',message:msg};
          renderCadastralState();
          return;
        }
        var nextMask=Object.hasOwn(res.data.fields||{},'cpfMasked')?res.data.fields.cpfMasked:preservedMask;
        cadastral={status:'ready',data:res.data,maskedCpf:nextMask,revealedVisible:Boolean(revealCpf&&res.data.cpfRevealed),demographicsIncluded:Boolean(res.data.demographicsAccess?.disclosed===true||res.data.demographicsDisclosed===true),purpose:res.data.purpose||cadastral?.purpose||'ADMINISTRATIVE_CADASTRAL_CONSULTATION',demographicsPurpose:(keepDemographics&&res.data.purpose)||cadastral?.demographicsPurpose||'CADASTRAL_REGULARIZATION',cpfPending:false,demographicsPending:false};
        scheduleCadastralExpiry(res.validUntil,reqCadastralGen);
        renderCadastralState();
      }).catch(function(err){
        if(!currentDetail()||reqCadastralGen!==cadastralGeneration)return;
        cadastral={status:'error',message:(err&&err.message)||'Falha temporária ao consultar dados cadastrais.'};
        renderCadastralState();
      });
    }
    api.apiGet('/admin/pessoas/detalhe',{personId:personId}).then(function(response){
      if(!currentDetail())return;
      if(!response?.ok)throw new Error(response?.message||'Consulta não autorizada.');
      detailRgaContext={
        available:response.data.rgaConsultationAvailable===true,
        status:response.data.rgaConsultationStatus||null,
        academicIdLabel:response.data.academicSummary?.academicIdLabel||response.data.academicSummary?.course?.academicIdLabel||''
      };
      if(title)title.textContent=response.data.displayLabel;content.innerHTML=global.PortalPeople.detail(response.data);
      var extras=content.querySelector('[data-person-overview-extras]')||content;
      effectivation(extras,personId,response.data.state,function(){openPersonDetail(personId);});
      var accounts=document.createElement('section');accounts.className='geapa-detail-section';extras.appendChild(accounts);
      global.PortalPeople.accounts(accounts,personId,{current:currentDetail,call:async function(phase,payload){var answer=await api.apiPost('/admin/pessoas/contas',{payload:JSON.stringify({phase:phase,payload:payload})});if(!answer.ok)throw Object.assign(Error('Consulta não autorizada'),{code:answer.errorCode});return answer.data;}});
      var tablist=content.querySelector('[role="tablist"]');
      var activateOverviewTab=null;
      if(tablist){
        var tabs=[].slice.call(tablist.querySelectorAll('[data-person-tab]'));
        function activateTab(tabId){
          tabs.forEach(function(btn){
            var on=btn.getAttribute('data-person-tab')===tabId;
            btn.setAttribute('aria-selected',on?'true':'false');
            btn.tabIndex=on?0:-1;
          });
          content.querySelectorAll('[data-person-panel]').forEach(function(panel){
            panel.hidden=panel.getAttribute('data-person-panel')!==tabId;
          });
          if(tabId==='cadastral'&&!cadastral)fetchCadastral(false);
        }
        activateOverviewTab=function(){activateTab('overview');};
        tablist.addEventListener('click',function(ev){
          var btn=ev.target.closest('[data-person-tab]');
          if(btn)activateTab(btn.getAttribute('data-person-tab'));
        });
        tablist.addEventListener('keydown',function(ev){
          var currentBtn=ev.target.closest('[data-person-tab]');if(!currentBtn)return;
          var idx=tabs.indexOf(currentBtn);if(idx<0)return;
          var nextIdx=-1;
          if(ev.key==='ArrowRight')nextIdx=(idx+1)%tabs.length;
          else if(ev.key==='ArrowLeft')nextIdx=(idx-1+tabs.length)%tabs.length;
          else if(ev.key==='Home')nextIdx=0;
          else if(ev.key==='End')nextIdx=tabs.length-1;
          if(nextIdx>=0){ev.preventDefault();tabs[nextIdx].focus();activateTab(tabs[nextIdx].getAttribute('data-person-tab'));}
        });
      }
      var rgaRoot=content.querySelector('[data-person-rga-root]');
      if(rgaRoot&&global.PortalPeople?.rga){
        var renderRga=function(){
          if(!currentDetail()||!global.PortalPeople?.rga)return;
          var base=Object.assign({status:'idle'},rgaState||{},{
            academicIdLabel:(rgaState&&rgaState.data&&rgaState.data.academicIdLabel)||detailRgaContext.academicIdLabel||'',
            availabilityStatus:detailRgaContext.status||null
          });
          rgaRoot.innerHTML=global.PortalPeople.rga(base);
        };
        rgaRoot.addEventListener('click',function(ev){
          if(ev.target.closest('[data-rga-hide]')){
            if(rgaState&&rgaState.data){try{delete rgaState.data.rga;}catch{}}
            rgaState={status:'idle'};
            renderRga();
            return;
          }
          if(ev.target.closest('[data-rga-consult]')){
            var sel=rgaRoot.querySelector('[data-rga-purpose]');
            var inp=rgaRoot.querySelector('[data-rga-justification]');
            var purpose=sel?sel.value:'ACADEMIC_ACTIVITY_REGISTRATION';
            var justification=inp?inp.value.trim():'';
            if(justification.length<10){rgaState={status:'error',errorKind:'validation',purpose:purpose,justification:justification,message:'Informe uma justificativa objetiva com pelo menos 10 caracteres.'};renderRga();return;}
            var reqGen=++rgaGeneration;
            rgaState={status:'loading',purpose:purpose,justification:justification};
            renderRga();
            api.apiGet('/admin/pessoas/rga',{personId:personId,purpose:purpose,justification:justification}).then(function(res){
              if(!currentDetail()||reqGen!==rgaGeneration)return;
              if(!res?.ok||!res.data){
                var code=res&&(res.errorCode||res.code)||'';
                var kind=classifyRgaErrorKind(code,false);
                if(kind==='denied'&&rgaState&&rgaState.data){try{delete rgaState.data.rga;}catch{}}
                rgaState={status:'error',errorKind:kind,purpose:purpose,justification:kind==='denied'?'':justification,message:(res&&res.message)||(kind==='denied'?'Consulta de código acadêmico não autorizada.':kind==='transient'?'Falha temporária ao consultar código acadêmico.':'Consulta ao código acadêmico indisponível no momento.')};
                renderRga();
                return;
              }
              rgaState={status:'ready',data:res.data,purpose:purpose,justification:''};
              scheduleRgaExpiry(res.validUntil,reqGen);
              renderRga();
            }).catch(function(err){
              if(!currentDetail()||reqGen!==rgaGeneration)return;
              var code=err&&(err.errorCode||err.code)||'';
              var kind=classifyRgaErrorKind(code,true)||'transient';
              rgaState={status:'error',errorKind:kind,purpose:purpose,justification:justification,message:(err&&err.message)||'Falha temporária ao consultar código acadêmico.'};
              renderRga();
            });
          }
        });
      }
      var cadRoot=content.querySelector('[data-person-cadastral-root]');
      if(cadRoot){
        cadRoot.addEventListener('click',function(ev){
          if(ev.target.closest('[data-cadastral-goto-rga]')){
            if(activateOverviewTab)activateOverviewTab();
            var targetRoot=content.querySelector('[data-person-rga-root]');
            if(targetRoot){
              if(typeof targetRoot.scrollIntoView==='function'){try{targetRoot.scrollIntoView({block:'nearest'});}catch{}}
              var focusEl=targetRoot.querySelector('[data-rga-purpose]')||targetRoot.querySelector('[data-rga-consult]')||targetRoot.querySelector('[data-rga-hide]')||targetRoot;
              if(focusEl===targetRoot&&!targetRoot.hasAttribute('tabindex'))targetRoot.setAttribute('tabindex','-1');
              if(typeof focusEl.focus==='function'){try{focusEl.focus();}catch{}}
            }
            return;
          }
          if(ev.target.closest('[data-cadastral-retry]')){cadastral=null;fetchCadastral(false);return;}
          if(ev.target.closest('[data-cadastral-reveal-cpf]')){
            var sel=cadRoot.querySelector('[data-cadastral-purpose]');
            fetchCadastral(true,sel?sel.value:'CIVIL_IDENTITY_VERIFICATION');
            return;
          }
          if(ev.target.closest('[data-cadastral-reveal-demographics]')){
            var demoSel=cadRoot.querySelector('[data-cadastral-demographics-purpose]');
            fetchCadastral(false,demoSel?demoSel.value:'CADASTRAL_REGULARIZATION',true);
            return;
          }
          if(ev.target.closest('[data-cadastral-hide-demographics]')){
            if(cadastral&&cadastral.data&&cadastral.data.fields){
              cadastral.data.fields.birthDate=null;
              cadastral.data.fields.naturalness=null;
              cadastral.data.fields.sex=null;
              if(cadastral.data.demographicsAccess)cadastral.data.demographicsAccess.disclosed=false;
              cadastral.data.demographicsDisclosed=false;
            }
            if(cadastral)cadastral.demographicsIncluded=false;
            renderCadastralState();
            return;
          }
          if(ev.target.closest('[data-cadastral-hide-cpf]')){
            if(cadastral&&cadastral.data&&cadastral.data.fields){
              delete cadastral.data.fields.cpf;
              if(cadastral.maskedCpf!==undefined&&cadastral.maskedCpf!==null)cadastral.data.fields.cpfMasked=cadastral.maskedCpf;
              cadastral.data.cpfRevealed=false;
            }
            if(cadastral)cadastral.revealedVisible=false;
            renderCadastralState();
          }
        });
      }
    }).catch(function(error){if(generation===state.detailGeneration&&session===state.generation)content.innerHTML='<p role="alert">'+escape(error.message||'Não foi possível consultar a pessoa.')+'</p>';});
  }
  function montarLoadingLocal(message) {
    if (ui.montarLoadingLocal) {
      return ui.montarLoadingLocal(message);
    }

    return '<p>' + escape(message || 'Carregando...') + '</p>';
  }

  /** Abre o detalhe usando exclusivamente o item ja retornado na pagina atual. */
  function openDetail(idPessoa) {
    if(state.people){openPersonDetail(idPessoa);return;}
    var item = state.items.filter(function(member) { return String(member.idPessoa) === String(idPessoa); })[0];
    if (!item) return;
    var modal = document.getElementById('membro-admin-modal');
    var content = document.getElementById('membro-admin-modal-content');
    var title = document.getElementById('membro-admin-modal-title');
    if (!modal || !content) return;
    if (title) title.textContent = item.nomeExibicao || 'Detalhes do membro';
    var ds=global.PortalDesign,updated=parseDate(item.ultimaAtualizacao);
    content.innerHTML = ds.detailHeader(item.idPessoa,[formatLabel(item.statusVinculoAtual),formatLabel(item.tipoVinculoAtual)])+
      ds.detailSection('Identificação',ds.detailFacts([['Nome',item.nomeExibicao||'Membro'],item.institutionalCode?['Código GEAPA',item.institutionalCode]:null,['RGA',item.rga],['E-mail',item.email]].filter(Boolean)))+
      ds.detailSection('Vínculo e acesso',ds.detailFacts([['Função atual',item.cargoFuncaoAtual],['Perfil no Portal',item.perfilPortalCalculado],['Portal ativo',item.portalAtivo],['Tempo efetivo no grupo',item.tempoEfetivoNoGrupo],['Semestres no grupo',item.qtdSemestresNoGrupo]]))+
      ds.detailSection('Atuação e indicadores',ds.detailFacts([['Apresentações realizadas',item.qtdApresentacoesRealizadas],['Ciclo da última apresentação',item.cicloUltimaApresentacao],['Frequência resumida',item.frequenciaResumida],['Pendências abertas',item.pendenciasAbertas],['Já foi suspenso',item.flagJaFoiSuspenso],['Elegibilidade para Diretoria',item.statusElegibilidadeDiretoria],['Última atualização',updated?ds.formatDateTimePtBr(updated):null]]))+
      ds.techDetails('Referência técnica',[['ID da pessoa',item.idPessoa]])+
      '<p class="geapa-detail-note">Somente informações autorizadas para seu perfil. Campos não disponíveis nesta consulta não são exibidos. Este detalhe é de consulta; não altera cadastro ou vínculo.</p>';
    effectivation(content,idPessoa,item.tipoVinculoAtual,function(){closeDetail();document.dispatchEvent(new CustomEvent('portal:memberregistered'));});
    ds.openDetailDialog(modal,function(){content.textContent='';});
  }

  /** Fecha o detalhe e devolve o foco à origem. */
  function closeDetail() {
    state.detailGeneration++;
    clearCadastral();
    clearRga();
    var modal=document.getElementById('membro-admin-modal');
    global.PortalDesign?.closeDetailDialog(modal);
    if(modal)modal.hidden=true;
    document.body.classList.remove('modal-open');
  }

  /** Monta um campo do detalhe com fallback amigavel. */
  function detail(label, rawValue) {
    var empty = rawValue === '' || rawValue === null || rawValue === undefined;
    return '<div' + (empty ? ' class="is-updating"' : '') + '><dt>' + escape(label) + '</dt><dd>' + value(rawValue) + '</dd></div>';
  }

  /** Trata envio do formulario de filtros. */
  function handleSubmit(event) {
    if (!event.target.closest('[data-admin-members-filters]')) return;
    event.preventDefault();
    state.page = 1;
    loadMembers();
  }

  /** Aplica filtros de selecao imediatamente no backend. */
  function handleChange(event) {
    if (!state.active || !event.target.closest('[data-admin-members-filters]')) return;
    state.filtersOpen=!!event.target.closest("form")?.querySelector("[data-geapa-filters]")?.open;
    if(event.target.name==="ordem")state.order=event.target.value;else state.filters[event.target.name] = event.target.value;
    state.page = 1;
    loadMembers();
  }

  /** Aplica busca textual com debounce para evitar chamadas a cada tecla. */
  function handleInput(event) {
    if (!state.active || event.target.name !== 'texto' || !event.target.closest('[data-admin-members-filters]')) return;
    state.filtersOpen=!!event.target.closest("form")?.querySelector("[data-geapa-filters]")?.open;
    state.filters.texto = event.target.value;
    state.generation++;
    state.page = 1;
    clearTimeout(state.debounce);
    state.debounce = setTimeout(loadMembers, 350);
  }

  /** Trata detalhe, limpeza, repeticao e navegacao de paginas. */
  function handleClick(event) {
    var detailButton = event.target.closest('[data-admin-member-detail]');
    var closeButton = event.target.closest('[data-admin-member-close]');
    var clearButton = event.target.closest('[data-admin-members-clear]');
    var refreshButton = event.target.closest('[data-admin-members-refresh]');
    var retryButton = event.target.closest('[data-admin-members-retry]');
    var pageButton = event.target.closest('[data-admin-members-page]');
    var catalogOpen = event.target.closest('[data-admin-members-catalog-open]');
    var catalogClose = event.target.closest('[data-admin-members-catalog-close]');
    if (catalogOpen && state.active) {
      showCourseCatalog = true;
      renderShell('<div data-admin-course-catalog-root></div>');
      var catRoot = getContainer()?.querySelector('[data-admin-course-catalog-root]');
      catalogHandle?.destroy?.();
      catalogHandle = catRoot && global.PortalCourseCatalog?.mountCourseCatalog
        ? global.PortalCourseCatalog.mountCourseCatalog(catRoot, { apiGet: api.apiGet, apiPost: api.apiPost })
        : null;
      return;
    }
    if (catalogClose && state.active) {
      catalogHandle?.destroy?.();
      catalogHandle = null;
      showCourseCatalog = false;
      loadMembers();
      return;
    }
    if (detailButton) return openDetail(detailButton.getAttribute('data-admin-member-detail'));
    if (closeButton) return closeDetail();
    if (!state.active) return;
    if (refreshButton) return loadMembers();
    if (clearButton) { state.filters = {}; state.page = 1; return loadMembers(); }
    if (retryButton) return loadMembers();
    if (pageButton && !pageButton.disabled) {
      state.page += pageButton.getAttribute('data-admin-members-page') === 'next' ? 1 : -1;
      loadMembers();
    }
  }

  /** Converte valores vazios em aviso legivel. */
  function value(rawValue) {
    return escape(rawValue === '' || rawValue === null || rawValue === undefined ? 'Não disponível nesta consulta' : rawValue);
  }

  /** Formata indicadores numericos sem recalcula-los. */
  function numeric(rawValue) {
    return rawValue === '' || rawValue === null || rawValue === undefined ? 'Em atualizacao' : escape(rawValue);
  }

  /** Monta um chip textual para estados de vinculo. */
  function chip(rawValue) {
    return '<span class="admin-member-chip">' + value(rawValue) + '</span>';
  }

  /** Monta a frequencia ja calculada pelo Core, sem derivar percentuais. */
  function frequency(rawValue) {
    return '<span class="admin-member-frequency">' + value(rawValue) + '</span>';
  }

  /** Traduz booleanos do contrato para texto de interface. */
  function booleanLabel(rawValue) {
    if (rawValue === true) return 'Sim';
    if (rawValue === false) return 'Nao';
    return '';
  }

  /** Formata rotulos tecnicos preservando o valor institucional recebido. */
  function formatLabel(rawValue) {
    return ui.formatarRotulo ? ui.formatarRotulo(rawValue || '') : String(rawValue || '').replace(/_/g, ' ');
  }

  /** Converte datas serializadas pelo Apps Script em Date quando validas. */
  function parseDate(rawValue) {
    if (!rawValue) return null;
    var date = rawValue instanceof Date ? rawValue : new Date(rawValue);
    return isNaN(date.getTime()) ? null : date;
  }

  /** Formata data e hora para o fuso visual do navegador. */
  function formatDateTime(date) {
    if (!date) return 'Em atualizacao';
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(date);
  }

  /** Escapa todo valor inserido em HTML. */
  function escape(rawValue) {
    return ui.escaparHtml(String(rawValue === null || rawValue === undefined ? '' : rawValue));
  }

  /** Retorna o container exclusivo da rota administrativa. */
  function getContainer() {
    return document.getElementById('admin-membros-content');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})(window);
