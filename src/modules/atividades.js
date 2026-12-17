/**
 * Tela inicial de Atividades do Portal GEAPA.
 *
 * Esta tela usa a fachada canônica Auth/App Check e os leitores Node publicados.
 * Permissoes visuais nao substituem o backend.
 */

(function configurarAtividadesPortal(global) {
  var api = global.PortalGeapaApi;
  var auth = global.PortalGeapaAuth;
  var navigation = global.PortalGeapaNavigation;
  var ui = global.PortalGeapaUi;
  var ATIVIDADES_CACHE_TTL_MS = Math.min(
    60000,
    Number(global.PortalGeapaConfig && global.PortalGeapaConfig.ATIVIDADES_CACHE_TTL_MS || 60000)
  );
  var CHAMADA_ANTECEDENCIA_PADRAO_MINUTOS = 60;
  var CHAMADA_TOLERANCIA_PADRAO_MINUTOS = 240;
  var PRELOAD_DETALHES_LIMITE_PADRAO = 2;
  var PRELOAD_DETALHES_CONCORRENCIA = 2;
  var MODO_ATIVIDADES_PROXIMAS = 'proximas';
  var MODO_ATIVIDADES_HISTORICO = 'historico';
  var detalhesCache = {};
  var atividadesResumoCache = {};
  var atividadesBundleCache = null;
  var atividadesBundleCacheSalvoEm = 0;
  var atividadesBundleCacheOrigem = '';
  var filtrosHistoricoAtividades = {
    tipoSubtipo: '',
    somenteApresentacoes: false,
    eixo: '',
    cicloSemestre: ''
  };
  var filtrosProximasAtividades = {
    mes: ''
  };
  var detalhesPreloadPromise = null;
  var enriquecimentoOperacionalPromise = null;
  var detalhesPreloadTimer = null;
  var detalhesPreloadFila = [];
  var detalhesPreloadIds = {};
  var detalhesPreloadEmExecucao = 0;
  var detalhesRequisicoesEmVoo = {};
  var detalhesIntersectionObserver = null;
  var chamadaAtual = null;
  var atividadesCicloEstado = {
    activeScope: false,
    catalog: null,
    cycleId: null,
    unclassified: false,
    requiresCycleSelection: false,
    semesterId: '',
    search: '',
    cursor: null,
    cursorStack: [],
    pagination: null,
    pageCache: {},
    requestSeq: 0,
    listRequestSeq: 0,
    searchTimer: null
  };
  function resetPaginacaoCicloMembro_() {
    atividadesCicloEstado.cursor = null;
    atividadesCicloEstado.cursorStack = [];
    atividadesCicloEstado.pagination = null;
  }
  var isChamadaLoading = false;
  var isChamadaSaving = false;
  var isChamadaFinalizing = false;
  var isChamadaConfirming = false;
  var isCriandoAtividade = false;
  var modelosCriacaoAtividadeCache = [];
  var modelosCriacaoAtividadeExpiraEm = 0;
  var modelosCriacaoAtividadePromise = null;
  var eixosCriacaoAtividadeCache = [];
  var eixosCriacaoAtividadeExpiraEm = 0;
  var eixosCriacaoAtividadePromise = null;
  var membrosApresentadoresCache = {};
  var filtroChamadaAtual = 'TODOS';
  var justificativasConfig = null;
  var justificativasConfigExpiraEm = 0;
  var justificativasConfigPromise = null;
  var JUSTIFICATIVAS_CONFIG_TTL_MS = 20 * 60 * 1000;
  var MOTIVOS_JUSTIFICATIVA_PADRAO = [
    { valor: 'SAUDE', rotulo: 'Saude' },
    { valor: 'COMPROMISSO_ACADEMICO', rotulo: 'Compromisso academico' },
    { valor: 'COMPROMISSO_PROFISSIONAL', rotulo: 'Compromisso profissional' },
    { valor: 'MOTIVO_PESSOAL_RELEVANTE', rotulo: 'Motivo pessoal relevante' },
    { valor: 'FORCA_MAIOR', rotulo: 'Forca maior' },
    { valor: 'OUTRO', rotulo: 'Outro' }
  ];
  var JUSTIFICATIVA_UPLOAD_PADRAO = {
    formatosAceitos: ['PDF', 'JPG', 'JPEG', 'PNG', 'DOC', 'DOCX'],
    mimeTypesAceitos: [
      'application/pdf',
      'image/jpeg',
      'image/png',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ],
    // Technical UI ceiling; the Core still enforces the activity's file policy.
    tamanhoMaximoBytes: 50 * 1024 * 1024
  };
  var STATUS_CHAMADA = [
    { valor: 'PRESENTE_PRESENCIAL', rotulo: 'Presente presencial', codigo: 'P' },
    { valor: 'PRESENTE_REMOTO', rotulo: 'Presente remoto', codigo: 'R' }
  ];

  document.addEventListener('portal:atividade-configurada',function(){modelosCriacaoAtividadeCache=[];modelosCriacaoAtividadeExpiraEm=0;});
  document.addEventListener('portal:act-session-cleared', function() {
    invalidarCacheAtividades(); atividadesCicloEstado.activeScope=false; atividadesCicloEstado.catalog=null; atividadesCicloEstado.cycleId=null; atividadesCicloEstado.unclassified=false; atividadesCicloEstado.requiresCycleSelection=false; atividadesCicloEstado.semesterId=''; atividadesCicloEstado.search=''; resetPaginacaoCicloMembro_(); atividadesCicloEstado.requestSeq++; atividadesCicloEstado.listRequestSeq++; if(atividadesCicloEstado.searchTimer){global.clearTimeout(atividadesCicloEstado.searchTimer);atividadesCicloEstado.searchTimer=null;}
    modelosCriacaoAtividadeCache=[]; modelosCriacaoAtividadeExpiraEm=0; eixosCriacaoAtividadeCache=[]; eixosCriacaoAtividadeExpiraEm=0; membrosApresentadoresCache={}; justificativasConfig=null; justificativasConfigExpiraEm=0; chamadaAtual=null;
    if(detalhesPreloadTimer) global.clearTimeout(detalhesPreloadTimer); detalhesPreloadFila=[]; detalhesPreloadIds={};
    ['atividades-lista','atividade-modal-content'].forEach(function(id){var el=document.getElementById(id);if(el)el.textContent='';});
    var modal=document.getElementById('atividade-modal');if(modal)modal.hidden=true;document.body.classList.remove('modal-open');
  });
  function iniciarAtividades() {
    var telaAtividades = document.getElementById('tela-atividades');
    var lista = document.getElementById('atividades-lista');
    var status = document.getElementById('atividades-status');
    var modal = document.getElementById('atividade-modal');
    var botoesAbrir = document.querySelectorAll('[data-open-atividades]');
    var botoesVoltar = document.querySelectorAll('[data-voltar-situacao]');
    var botaoFecharModal = document.getElementById('fechar-atividade-modal');
    var botaoCriar = document.querySelector('[data-create-activity]');

    if (!telaAtividades || !lista || !status || !modal || !api || !auth || !ui) {
      return;
    }

    if (navigation) {
      document.addEventListener('portal:navigationchange', function carregarAoNavegar(evento) {
        var rota = evento.detail && evento.detail.rota;
        var modo;

        if (!rota || !ehRotaDaTelaAtividades(rota.id)) {
          return;
        }

        modo = obterModoAtividadesPorRota(rota);
        configurarTelaAtividades(modo);
        atualizarAcoesDaTela(botaoCriar, modo);
        carregarAtividades(lista, status, modo);
      });
      global.PortalDocumentManifestations?.watchRestoration?.({
        container: lista,
        isCurrent: function () {
          var rotaAtual = navigation.getRotaAtual && navigation.getRotaAtual();
          return ehRotaDaTelaAtividades(rotaAtual);
        },
        onRestore: function () {
          invalidarCacheAtividades();
          carregarAtividadesComLista(lista, status, obterModoAtividadesAtual());
        }
      });

      if (typeof navigation.getRotaAtual === 'function' && ehRotaDaTelaAtividades(navigation.getRotaAtual())) {
        configurarTelaAtividades(obterModoAtividadesAtual());
        atualizarAcoesDaTela(botaoCriar, obterModoAtividadesAtual());
        carregarAtividades(lista, status, obterModoAtividadesAtual());
      }
    } else {
      Array.prototype.forEach.call(botoesAbrir, function registrarBotao(botao) {
        botao.addEventListener('click', function abrirAtividades() {
          mostrarTelaAtividades();
          configurarTelaAtividades(MODO_ATIVIDADES_PROXIMAS);
          atualizarAcoesDaTela(botaoCriar, MODO_ATIVIDADES_PROXIMAS);
          carregarAtividades(lista, status, MODO_ATIVIDADES_PROXIMAS);
        });
      });

      Array.prototype.forEach.call(botoesVoltar, function registrarBotao(botao) {
        botao.addEventListener('click', mostrarTelaSituacaoOuAcesso);
      });
    }

    botaoFecharModal.addEventListener('click', fecharModal);
    modal.addEventListener('click', function fecharAoClicarFora(event) {
      if (event.target === modal) {
        fecharModal();
      }
    });
    document.addEventListener('keydown', function fecharComEsc(event) {
      if (event.key === 'Escape' && !modal.hidden) {
        fecharModal();
      }
    });
    document.addEventListener('click', tratarCliqueAtividades);
    document.addEventListener('submit', tratarSubmitAtividades);
    document.addEventListener('portal:apresentacoes-atualizadas', function invalidarDetalhesApresentacoes() {
      invalidarCacheAtividades();
    });
    document.addEventListener('portal:atividades-atualizadas', function invalidarDadosAtividades() {
      invalidarCacheAtividades();
    });
    document.addEventListener('portal:institutional-parameter-updated', function aoAtualizarParametro(evento) {
      var pid = evento && evento.detail && evento.detail.parameterId;
      if (pid && pid !== 'ATIVIDADES_ITENS_POR_PAGINA' && pid !== 'ATIVIDADES_DESTACAR_PROXIMA') return;
      invalidarCacheAtividades();
      resetPaginacaoCicloMembro_();
      if (navigation && typeof navigation.getRotaAtual === 'function' && ehRotaDaTelaAtividades(navigation.getRotaAtual())) {
        carregarAtividades(lista, status, obterModoAtividadesAtual());
      }
    });
  }

  function ehRotaDaTelaAtividades(idRota) {
    return ['atividades', 'historico-atividades'].indexOf(idRota) >= 0;
  }

  function obterModoAtividadesAtual() {
    var idRota = navigation && typeof navigation.getRotaAtual === 'function'
      ? navigation.getRotaAtual()
      : '';

    return obterModoAtividadesPorRota({ id: idRota });
  }

  function obterModoAtividadesPorRota(rota) {
    return rota && rota.id === 'historico-atividades'
      ? MODO_ATIVIDADES_HISTORICO
      : MODO_ATIVIDADES_PROXIMAS;
  }

  function tratarCliqueAtividades(evento) {
    var botaoCriar = evento.target.closest('[data-create-activity]');
    var botaoJustificar = evento.target.closest('[data-activity-justify-future]');
    var botaoFechar = evento.target.closest('[data-activity-modal-close]');
    var botaoAbrirCriada = evento.target.closest('[data-feedback-open-activity]');
    var botaoCriarOutra = evento.target.closest('[data-feedback-create-activity]');

    if (botaoAbrirCriada) {
      carregarDetalheAtividade(botaoAbrirCriada.getAttribute('data-feedback-open-activity'));
      return;
    }

    if (botaoCriarOutra) {
      ui.limparMensagemPersistente('#atividades-feedback');
      abrirModalCriarAtividade();
      return;
    }

    if (botaoCriar) {
      abrirModalCriarAtividade();
      return;
    }

    if (botaoJustificar) {
      abrirModalJustificativaPrevia(botaoJustificar.getAttribute('data-activity-justify-future'));
      return;
    }

    if (botaoFechar) {
      fecharModal();
    }
  }

  function tratarSubmitAtividades(evento) {
    var form = evento.target;
    var tipoFormulario = form ? form.getAttribute('data-activity-form') : '';

    if (!form || !tipoFormulario) {
      return;
    }

    evento.preventDefault();

    if (tipoFormulario === 'justificativa-previa') {
      salvarJustificativaPrevia(form);
      return;
    }

    if (tipoFormulario === 'criar-atividade') {
      salvarNovaAtividade(form);
    }
  }

  function configurarTelaAtividades(modo) {
    var titulo = document.getElementById('atividades-title');
    var descricao = document.getElementById('atividades-descricao');
    var tituloToolbar = document.getElementById('atividades-toolbar-title');
    var status = document.getElementById('atividades-status');
    var historico = modo === MODO_ATIVIDADES_HISTORICO;

    if (ui && typeof ui.limparMensagemPersistente === 'function') {
      ui.limparMensagemPersistente('#atividades-feedback');
    }

    if (titulo) {
      titulo.textContent = historico ? 'Histórico de atividades' : 'Próximas atividades';
    }

    if (descricao) {
      descricao.textContent = historico
        ? 'Esta tela reúne atividades realizadas já disponíveis para consulta interna. Os detalhes continuam sendo carregados sob demanda.'
        : 'Consulte a agenda e os detalhes das atividades.';
    }

    if (tituloToolbar) {
      tituloToolbar.textContent = historico ? 'Atividades realizadas' : 'Agenda futura';
    }

    if (status && !status.textContent.trim()) {
      status.textContent = historico
        ? 'Pronta para carregar o histórico de atividades.'
        : 'Pronta para carregar próximas atividades.';
    }
  }

  function atualizarAcoesDaTela(botaoCriar, modo) {
    if (!botaoCriar) {
      return;
    }

    botaoCriar.hidden = true;
    botaoCriar.disabled = true;
    botaoCriar.title = 'Crie e gerencie atividades em Gestao -> Atividades.';
  }

  function mostrarTelaAtividades() {
    var app = document.getElementById('portal-app');
    var telaAcesso = document.getElementById('tela-acesso');
    var telaSituacao = document.getElementById('tela-situacao');
    var telaAtividades = document.getElementById('tela-atividades');

    app.classList.remove('view-login', 'view-situacao');
    app.classList.add('view-atividades');
    telaAcesso.hidden = true;
    telaSituacao.hidden = true;
    telaAtividades.hidden = false;
  }

  function mostrarTelaSituacaoOuAcesso() {
    var app = document.getElementById('portal-app');
    var telaAcesso = document.getElementById('tela-acesso');
    var telaSituacao = document.getElementById('tela-situacao');
    var telaAtividades = document.getElementById('tela-atividades');
    var possuiSessao = false;

    try {
      possuiSessao = Boolean(window.sessionStorage.getItem('geapaPortal.sessionToken'));
    } catch (erro) {
      possuiSessao = false;
    }

    app.classList.remove('view-login', 'view-situacao', 'view-atividades');
    telaAtividades.hidden = true;

    if (possuiSessao) {
      app.classList.add('view-situacao');
      telaAcesso.hidden = true;
      telaSituacao.hidden = false;
      return;
    }

    app.classList.add('view-login');
    telaAcesso.hidden = false;
    telaSituacao.hidden = true;
  }

  function carregarAtividades(lista, status, modo) {
    carregarAtividadesComLista(lista, status, modo || MODO_ATIVIDADES_PROXIMAS);
  }

  function carregarAtividadesComLista(lista, status, modo) {
    var inicio = obterTempoAtual();
    var listaReqSeq = ++atividadesCicloEstado.listRequestSeq;
    var usaCicloCanonico = !!(global.PortalDevContext && global.PortalDevContext.act && global.PortalDevContext.act.available);
    var bundleCache = (readerCanonicoNovoSelecionado_() || usaCicloCanonico) ? null : lerBundleAtividadesCacheValido();
    var rotulos = obterRotulosAtividades(modo);

    if (bundleCache && bundleCache.calendarioCarregado) {
      aplicarBundleAtividades(bundleCache);
      renderizarAtividades(lista, bundleCache.calendario, modo);
      status.textContent = configEmModoMock()
        ? 'Dados simulados. Nenhuma atividade real foi consultada.'
        : rotulos.cache;
      registrarPerfAtividades('atividades.aba.cache', inicio, {
        total: bundleCache.calendario.length,
        detalhesCache: Object.keys(bundleCache.detalhesPorId || {}).length,
        payloadBytes: estimarPayloadBytes(bundleCache.calendario),
        origemCache: atividadesBundleCacheOrigem || 'memoria',
        tempoPrimeiraRenderizacaoMs: Math.round(obterTempoAtual() - inicio)
      });
      iniciarPreloadDetalhesAtividades(bundleCache, status);
      iniciarEnriquecimentoOperacionalAtividades(bundleCache, lista, status, modo);
      return;
    }

    renderizarLoadingLocal(lista, rotulos.carregando);
    status.textContent = rotulos.buscando;
    ui.mostrarLoading(rotulos.carregando);

    return buscarAtividadesComFirestoreFallback_(modo)
      .then(function tratarResposta(resposta) {
        if (listaReqSeq !== atividadesCicloEstado.listRequestSeq || (resposta && resposta.superseded === true)) {
          return;
        }
        if (!resposta || !resposta.ok) {
          var falha = new Error((resposta && resposta.message) || 'Não foi possível carregar atividades.');
          falha.code = (resposta && resposta.errorCode) || 'READ_UNAVAILABLE';
          throw falha;
        }

        var origemDados = obterOrigemDadosAtividades_(resposta);
        if (origemDados) {
          registrarFonteDadosAtividades_(
            origemDados,
            resposta.meta && resposta.meta.desempenho || {}
          );
        }
        var bundle = normalizarBundleAtividades({
          calendario: resposta.data || [],
          detalhesPorId: {},
          ultimaAtualizacao: new Date().toISOString(),
          // Firestore e a autoridade da atividade. Metadados operacionais
          // dependentes da sessao sao aplicados depois, por allowlist, sem
          // sobrescrever nenhum campo canonico.
          operacionalCarregado: !origemDadosRequerEnriquecimentoOperacional_(origemDados)
        });

        aplicarBundleAtividades(bundle);
        salvarBundleAtividadesCache(bundle);
        renderizarAtividades(lista, bundle.calendario, modo);
        status.textContent = configEmModoMock()
          ? 'Dados simulados. Nenhuma atividade real foi consultada.'
          : rotulos.carregado;
        registrarPerfAtividades('atividades.lista.renderizada', inicio, mesclarMetaPerfAtividades(resposta, {
          total: bundle.calendario.length,
          payloadBytes: estimarPayloadBytes(resposta.data || {}),
          detalhesPreCarregados: 0,
          origemCache: 'backend',
          tempoPrimeiraRenderizacaoMs: Math.round(obterTempoAtual() - inicio)
        }));
        iniciarPreloadDetalhesAtividades(bundle, status);
        iniciarEnriquecimentoOperacionalAtividades(bundle, lista, status, modo);
      })
      .catch(function tratarErro(erro) {
        if (listaReqSeq !== atividadesCicloEstado.listRequestSeq) {
          return;
        }
        if (global.PortalDocumentManifestations?.isManifestationBlockedResult?.(erro)) {
          lista.innerHTML = global.PortalDocumentManifestations.renderRestrictionNotice();
          lista.dataset.readOutcome = 'ERROR';
          lista.dataset.readError = 'DOCUMENT_MANIFESTATION_REQUIRED';
          status.textContent = rotulos.falha;
          return;
        }
        lista.innerHTML = '<p class="empty-state">' + ui.escaparHtml(erro.message) + '</p>';
        lista.dataset.readOutcome = 'ERROR';
        lista.dataset.readError = /^[A-Z_]{1,64}$/.test(erro.code || '') ? erro.code : 'READ_UNAVAILABLE';
        status.textContent = rotulos.falha;
      })
      .finally(function finalizarLoadingAtividades() {
        if (listaReqSeq === atividadesCicloEstado.listRequestSeq) {
          ui.ocultarLoading();
        }
      });
  }

  function carregarAtividadesPorCicloCanonico_(modo) {
    var reqSeq = ++atividadesCicloEstado.requestSeq;
    atividadesCicloEstado.activeScope = true;
    var catPromise = atividadesCicloEstado.catalog
      ? Promise.resolve({ ok: true, data: atividadesCicloEstado.catalog })
      : api.apiGet('/atividades/listar', { catalogOnly: true });
    return catPromise.then(function afterCatalog(catResp) {
      if (reqSeq !== atividadesCicloEstado.requestSeq) return { ok: true, superseded: true, data: [] };
        if (!catResp || !catResp.ok || !catResp.data) {
          var catErr = new Error((catResp && catResp.message) || 'Nao foi possivel carregar o catalogo de ciclos.');
          catErr.code = (catResp && (catResp.errorCode || catResp.code)) || 'READ_UNAVAILABLE';
          throw catErr;
        }
      if (Array.isArray(catResp.data)) {
        atividadesCicloEstado.activeScope = false;
        return catResp;
      }
      atividadesCicloEstado.catalog = catResp.data;
      if (!atividadesCicloEstado.unclassified && !atividadesCicloEstado.cycleId) {
        if (catResp.data.currentCycleId) {
          atividadesCicloEstado.cycleId = catResp.data.currentCycleId;
          atividadesCicloEstado.requiresCycleSelection = false;
        } else {
          atividadesCicloEstado.requiresCycleSelection = true;
          atividadesCicloEstado.pagination = null;
          return { ok: true, data: [], meta: { desempenho: { origemDados: 'CYCLES_CATALOG_SELECTION_REQUIRED' } } };
        }
      }
      var params = { scope: 'CYCLE' };
      if (atividadesCicloEstado.unclassified) params.unclassified = true;
      else if (atividadesCicloEstado.cycleId) params.cycleId = atividadesCicloEstado.cycleId;
      if (modo) params.modo = modo;
      if (atividadesCicloEstado.cursor) params.cursor = atividadesCicloEstado.cursor;
      if (atividadesCicloEstado.semesterId) params.semesterId = atividadesCicloEstado.semesterId;
      if (atividadesCicloEstado.search) params.search = String(atividadesCicloEstado.search).trim();
      var cacheKey = JSON.stringify(params);
      var cached = atividadesCicloEstado.pageCache[cacheKey];
      if (cached && (Date.now() - cached.at) < 15000) {
        atividadesCicloEstado.pagination = cached.pagination || null;
        return cached.resposta;
      }
      return api.apiGet('/atividades/listar', params).then(function onListResp(resp) {
        if (reqSeq !== atividadesCicloEstado.requestSeq) return { ok: true, superseded: true, data: [] };
        if (resp && !resp.ok && resp.errorCode === 'STALE_REVISION' && params.cursor && !atividadesCicloEstado._cursorResetRetrying) {
          atividadesCicloEstado._cursorResetRetrying = true;
          invalidarCacheAtividades();
          resetPaginacaoCicloMembro_();
          return carregarAtividadesPorCicloCanonico_(modo).then(function(retryResp) {
            atividadesCicloEstado._cursorResetRetrying = false;
            return retryResp;
          }, function(err) {
            atividadesCicloEstado._cursorResetRetrying = false;
            throw err;
          });
        }
        if (resp && resp.ok) {
          atividadesCicloEstado._cursorResetRetrying = false;
          var pag = resp.pagination || (resp.data && !Array.isArray(resp.data) ? resp.data.pagination : null) || null;
          var list = Array.isArray(resp.data) ? resp.data : (resp.data && Array.isArray(resp.data.calendario) ? resp.data.calendario : []);
          var normalizedResp = Object.assign({}, resp, { data: list, pagination: pag });
          atividadesCicloEstado.pagination = pag;
          atividadesCicloEstado.pageCache[cacheKey] = { resposta: normalizedResp, pagination: pag, at: Date.now() };
          return normalizedResp;
        }
        return resp;
      });
    });
  }

  function buscarAtividadesComFirestoreFallback_(modo) {
    // The installed canonical facade is the source for every institutional
    // profile. A legacy Firestore adapter must not choose another scope/cache.
    if (global.PortalDevContext && global.PortalDevContext.act && global.PortalDevContext.act.available) {
      return typeof carregarAtividadesPorCicloCanonico_ === 'function'
        ? carregarAtividadesPorCicloCanonico_(modo)
        : api.apiGet('/atividades/listar', {});
    }
    var client = global.PortalGeapaFirestoreActivities;
    if (!configEmModoMock() && readerCanonicoNovoSelecionado_()) {
      // The contract decides the order: legacy-first only in shadow and
      // Firestore-first (legacy only on failure) in canonical-primary mode.
      return client.buscarComRespostaOficial(function lerContratoOficial() {
        return api.apiGet('/atividades/listar', {});
      });
    }
    if (configEmModoMock() || !client || typeof client.buscarCalendario !== 'function') {
      if (!appsScriptFallbackAtivo_()) {
        return Promise.resolve({
          ok: false,
          errorCode: 'APPS_SCRIPT_FALLBACK_DESATIVADO',
          message: 'Fonte de atividades indisponivel neste ambiente.'
        });
      }
      return api.apiGet('/atividades/listar', {}).then(function marcarFallbackSemCliente(resposta) {
        resposta = resposta || {};
        resposta.meta = resposta.meta || {};
        resposta.meta.desempenho = Object.assign({}, resposta.meta.desempenho || {}, {
          origemDados: 'APPS_SCRIPT_FALLBACK'
        });
        registrarFonteDadosAtividades_('APPS_SCRIPT_FALLBACK', resposta.meta.desempenho);
        return resposta;
      });
    }

    return Promise.resolve(client.buscarCalendario())
      .then(function validarFirestore(resultado) {
        if (!resultado || resultado.ok !== true || !Array.isArray(resultado.data) || !resultado.data.length) {
          throw new Error(resultado && resultado.code ? resultado.code : 'FIRESTORE_SEM_DADOS_VALIDOS');
        }
        return {
          ok: true,
          data: resultado.data,
          meta: {
            desempenho: {
              origemDados: resultado.origem || 'FIRESTORE_COLLECTION',
              cacheHit: true,
              payloadBytes: estimarPayloadBytes(resultado.data),
              readsEstimados: Number(resultado.readsEstimados || 0),
              schemaVersion: resultado.schemaVersion || '',
              cacheUpdatedAt: resultado.cacheUpdatedAt || ''
            }
          }
        };
      })
      .catch(function usarAppsScriptFallback(erro) {
        if (!appsScriptFallbackAtivo_()) throw erro;
        registrarPerfAtividades('atividades.lista.firestore_fallback', obterTempoAtual(), {
          origemDados: 'APPS_SCRIPT_FALLBACK',
          motivo: erro && erro.message ? erro.message : 'FIRESTORE_INDISPONIVEL'
        });
        return api.apiGet('/atividades/listar', {}).then(function marcarOrigemFallback(resposta) {
          resposta = resposta || {};
          resposta.meta = resposta.meta || {};
          resposta.meta.desempenho = Object.assign({}, resposta.meta.desempenho || {}, {
            origemDados: 'APPS_SCRIPT_FALLBACK'
          });
          registrarFonteDadosAtividades_('APPS_SCRIPT_FALLBACK', resposta.meta.desempenho);
          return resposta;
        });
      });
  }

  function readerCanonicoNovoSelecionado_() {
    var client = global.PortalGeapaFirestoreActivities;
    return Boolean(client && client.novoReaderSelecionado && client.novoReaderSelecionado());
  }

  function registrarFonteDadosAtividades_(origem, desempenho) {
    var debug = global.PortalGeapaDebug;
    if (!debug || typeof debug.registerDataSource !== 'function') return;
    debug.registerDataSource('atividades', {
      origem: origem,
      fallbackUsado: origem === 'APPS_SCRIPT_FALLBACK',
      cacheLocal: Boolean(desempenho && (desempenho.cacheHit === true || desempenho.origemCache === 'local'))
    });
  }

  function obterOrigemDadosAtividades_(resposta) {
    return String(
      resposta && resposta.meta && resposta.meta.desempenho && resposta.meta.desempenho.origemDados || ''
    ).trim().toUpperCase();
  }

  function origemDadosEhFirestore_(origem) {
    return String(origem || '').trim().toUpperCase().indexOf('FIRESTORE_') === 0;
  }

  function origemDadosRequerEnriquecimentoOperacional_(origem) {
    var normalizada = String(origem || '').trim().toUpperCase();
    return origemDadosEhFirestore_(normalizada);
  }

  function iniciarEnriquecimentoOperacionalAtividades(bundle, lista, status, modo) {
    var dados = normalizarBundleAtividades(bundle);
    var inicio;

    if (dados.operacionalCarregado || configEmModoMock() || enriquecimentoOperacionalPromise) {
      return enriquecimentoOperacionalPromise;
    }

    inicio = obterTempoAtual();
    enriquecimentoOperacionalPromise = api.apiGet('/atividades/listar', {})
      .then(function aplicarCalendarioOperacional(resposta) {
        if (!resposta || resposta.ok !== true || !Array.isArray(resposta.data)) {
          throw new Error(resposta && resposta.message || 'Metadados operacionais indisponiveis.');
        }

        dados.calendario = aplicarOverlayOperacionalAtividades_(dados.calendario, resposta.data);
        dados.calendarioCarregado = true;
        dados.operacionalCarregado = true;
        dados.ultimaAtualizacao = new Date().toISOString();
        aplicarBundleAtividades(dados);
        salvarBundleAtividadesCache(dados);
        renderizarAtividades(lista, dados.calendario, modo);
        iniciarPreloadDetalhesAtividades(dados, status);
        registrarPerfAtividades('atividades.lista.enriquecida', inicio, mesclarMetaPerfAtividades(resposta, {
          total: dados.calendario.length,
          payloadBytes: estimarPayloadBytes(resposta.data),
          origemInicial: 'FIRESTORE'
        }));
        return dados;
      })
      .catch(function registrarFalhaEnriquecimento(erro) {
        registrarPerfAtividades('atividades.lista.enriquecimento_falhou', inicio, {
          erro: erro && erro.message ? erro.message : 'METADADOS_OPERACIONAIS_INDISPONIVEIS'
        });
        return null;
      })
      .then(function finalizarEnriquecimento(resultado) {
        enriquecimentoOperacionalPromise = null;
        return resultado;
      });

    return enriquecimentoOperacionalPromise;
  }

  function aplicarOverlayOperacionalAtividades_(canonicalRows, operationalRows) {
    var firestoreClient = global.PortalGeapaFirestoreActivities;
    var merged;
    if (!firestoreClient || typeof firestoreClient.mesclarEnriquecimentoOperacional !== 'function') {
      throw new Error('METADADOS_OPERACIONAIS_CONTRATO_INDISPONIVEL');
    }
    merged = firestoreClient.mesclarEnriquecimentoOperacional(canonicalRows, operationalRows);
    if (merged.some(function(item) {
      return item && item.operationalMetadataPending === true;
    })) {
      throw new Error('METADADOS_OPERACIONAIS_INCOMPLETOS');
    }
    return merged;
  }

  function carregarAtividadesComBundle(lista, status, modo) {
    var inicio = obterTempoAtual();
    var bundleCache = lerBundleAtividadesCacheValido();
    var rotulos = obterRotulosAtividades(modo);

    if (bundleCache && bundleCache.calendarioCarregado) {
      aplicarBundleAtividades(bundleCache);
      renderizarAtividades(lista, bundleCache.calendario, modo);
      status.textContent = configEmModoMock()
        ? 'Dados simulados. Nenhuma atividade real foi consultada.'
        : rotulos.cache;
      registrarPerfAtividades('atividades.aba.cache', inicio, {
        total: bundleCache.calendario.length,
        payloadBytes: estimarPayloadBytes(bundleCache.calendario),
        origemCache: atividadesBundleCacheOrigem || 'memoria',
        tempoPrimeiraRenderizacaoMs: Math.round(obterTempoAtual() - inicio)
      });
      iniciarPreloadDetalhesAtividades(bundleCache, status);
      return;
    }

    renderizarLoadingLocal(lista, rotulos.carregando);
    status.textContent = rotulos.buscando;
    ui.mostrarLoading(rotulos.carregando);

    return api.apiGet('/atividades/bundle', {})
      .then(function tratarResposta(resposta) {
        if (!resposta.ok) {
          throw new Error(resposta.message || 'Não foi possível carregar atividades.');
        }

        var bundle = normalizarBundleAtividades(resposta.data || {});
        aplicarBundleAtividades(bundle);
        salvarBundleAtividadesCache(bundle);
        renderizarAtividades(lista, bundle.calendario, modo);
        status.textContent = configEmModoMock()
          ? 'Dados simulados. Nenhuma atividade real foi consultada.'
          : rotulos.carregado;
        registrarPerfAtividades('atividades.lista.renderizada', inicio, mesclarMetaPerfAtividades(resposta, {
          total: bundle.calendario.length,
          payloadBytes: estimarPayloadBytes(resposta.data || {}),
          detalhesPreCarregados: Object.keys(bundle.detalhesPorId).length,
          origemCache: 'backend',
          tempoPrimeiraRenderizacaoMs: Math.round(obterTempoAtual() - inicio)
        }));
        iniciarPreloadDetalhesAtividades(bundle, status);
      })
      .catch(function tratarErro(erro) {
        registrarPerfAtividades('atividades.lista.falhou', inicio, {
          erro: erro.message
        });
        return carregarAtividadesFallback(lista, status, inicio, true, modo);
      })
      .finally(function finalizarLoadingAtividades() {
        ui.ocultarLoading();
      });
  }

  function carregarAtividadesFallback(lista, status, inicioOriginal, manterLoadingAtual, modo) {
    var inicio = obterTempoAtual();
    var rotulos = obterRotulosAtividades(modo);

    if (!manterLoadingAtual) {
      ui.mostrarLoading(rotulos.carregando);
    }

    return api.apiGet('/atividades/listar', {})
      .then(function tratarResposta(resposta) {
        if (!resposta.ok) {
          throw new Error(resposta.message || 'Não foi possível carregar atividades.');
        }

        var bundle = normalizarBundleAtividades({
          calendario: resposta.data || [],
          detalhesPorId: {},
          ultimaAtualizacao: new Date().toISOString()
        });
        aplicarBundleAtividades(bundle);
        salvarBundleAtividadesCache(bundle);
        renderizarAtividades(lista, bundle.calendario, modo);
        status.textContent = configEmModoMock()
          ? 'Dados simulados. Nenhuma atividade real foi consultada.'
          : rotulos.carregadoFallback;
        registrarPerfAtividades('atividades.aba.fallback_lista', inicioOriginal || inicio, {
          total: bundle.calendario.length,
          tempoFallbackMs: Math.round(obterTempoAtual() - inicio),
          origemCache: 'backend_fallback',
          tempoPrimeiraRenderizacaoMs: Math.round(obterTempoAtual() - (inicioOriginal || inicio))
        });
      })
      .catch(function tratarErro(erro) {
        if (global.PortalDocumentManifestations?.isManifestationBlockedResult?.(erro)) {
          lista.innerHTML = global.PortalDocumentManifestations.renderRestrictionNotice();
          lista.dataset.readOutcome = 'ERROR';
          lista.dataset.readError = 'DOCUMENT_MANIFESTATION_REQUIRED';
          status.textContent = rotulos.falha;
          return;
        }
        lista.innerHTML = '<p class="empty-state">' + ui.escaparHtml(erro.message) + '</p>';
        status.textContent = rotulos.falha;
      })
      .finally(function finalizarLoadingFallback() {
        if (!manterLoadingAtual) {
          ui.ocultarLoading();
        }
      });
  }

  function iniciarPreloadDetalhesAtividades(bundle, status) {
    // Canonical list cards already contain their display fields. Details are
    // fetched on explicit open; an idle viewport must not rebuild private views.
    if (!featureAtiva_('ACTIVITY_DETAIL_PREFETCH_ENABLED', false)) return;
    var dados = normalizarBundleAtividades(bundle);

    if (chamadaOperacionalAtiva()) {
      registrarPerfAtividades('atividades.detalhe.preload_skip_chamada_ativa', obterTempoAtual(), {
        origemPreload: 'iniciar',
        fila: detalhesPreloadFila.length
      });
      return;
    }

    if (!dados.calendario.length || todosDetalhesCarregados(dados.calendario)) {
      return;
    }

    if (detalhesPreloadPromise) {
      return;
    }

    if (detalhesPreloadTimer) {
      global.clearTimeout(detalhesPreloadTimer);
    }

    detalhesPreloadTimer = global.setTimeout(function iniciarDepoisDaPintura() {
      detalhesPreloadTimer = null;
      agendarQuandoOcioso(function planejarQuandoOcioso() {
        planejarPreloadDetalhesPrioritarios(dados, status);
      }, 1200);
    }, 900);
  }

  function planejarPreloadDetalhesPrioritarios(bundle, status) {
    if (!featureAtiva_('ACTIVITY_DETAIL_PREFETCH_ENABLED', false)) return;
    var dados = normalizarBundleAtividades(bundle);
    var prioridade = obterAtividadesParaPreload(dados.calendario);

    if (chamadaOperacionalAtiva()) {
      registrarPerfAtividades('atividades.detalhe.preload_skip_chamada_ativa', obterTempoAtual(), {
        origemPreload: 'planejar',
        candidatos: prioridade.length
      });
      return;
    }

    prioridade.forEach(function enfileirar(atividade) {
      if (atividade && atividade.idAtividade) {
        enfileirarPreloadDetalhe(atividade.idAtividade, 'prioridade');
      }
    });

    if (status && prioridade.length && !configEmModoMock()) {
      status.textContent = 'Agenda carregada. Detalhes prioritários sendo preparados.';
    }
  }

  function obterAtividadesParaPreload(atividades) {
    var lista = Array.isArray(atividades) ? atividades.slice() : [];
    var proxima = obterProximaAtividade(lista);
    var selecionadas = [];
    var usados = {};

    if (proxima && proxima.idAtividade) {
      selecionadas.push(proxima);
      usados[proxima.idAtividade] = true;
    }

    lista
      .filter(function filtrarPreload(atividade) {
        return atividade &&
          atividade.idAtividade &&
          !usados[atividade.idAtividade] &&
          obterInicioAtividadeMs(atividade) >= obterTempoCacheAtual();
      })
      .sort(compararAtividadesPorInicio)
      .slice(0, Math.max(PRELOAD_DETALHES_LIMITE_PADRAO - selecionadas.length, 0))
      .forEach(function adicionar(atividade) {
        selecionadas.push(atividade);
        usados[atividade.idAtividade] = true;
      });

    return selecionadas;
  }

  function observarPreloadDetalhes(container) {
    if (detalhesIntersectionObserver && typeof detalhesIntersectionObserver.disconnect === 'function') {
      detalhesIntersectionObserver.disconnect();
    }

    if (!featureAtiva_('ACTIVITY_DETAIL_PREFETCH_ENABLED', false) || !global.IntersectionObserver) {
      return;
    }

    detalhesIntersectionObserver = new global.IntersectionObserver(function tratarEntradas(entradas) {
      entradas.forEach(function tratarEntrada(entrada) {
        var idAtividade = entrada.target && entrada.target.getAttribute('data-id-atividade');

        if (!entrada.isIntersecting || !idAtividade) {
          return;
        }

        enfileirarPreloadDetalhe(idAtividade, 'viewport');
        detalhesIntersectionObserver.unobserve(entrada.target);
      });
    }, {
      root: null,
      rootMargin: '420px 0px',
      threshold: 0.01
    });

    Array.prototype.forEach.call(
      container.querySelectorAll('[data-id-atividade]'),
      function observarCard(card) {
        detalhesIntersectionObserver.observe(card);
      }
    );
  }

  function enfileirarPreloadDetalhe(idAtividade, origem) {
    if (!featureAtiva_('ACTIVITY_DETAIL_PREFETCH_ENABLED', false)) return;
    var id = String(idAtividade || '').trim();

    if (!id) {
      return;
    }

    if (chamadaOperacionalAtiva()) {
      registrarPerfAtividades('atividades.detalhe.preload_skip_chamada_ativa', obterTempoAtual(), {
        idAtividade: id,
        origemPreload: origem || 'background'
      });
      return;
    }

    if (obterDetalheAtividadeCacheValido(id).detalhe || detalhesPreloadIds[id] || detalhesRequisicoesEmVoo[id]) {
      return;
    }

    detalhesPreloadIds[id] = true;
    detalhesPreloadFila.push({
      idAtividade: id,
      origem: origem || 'background'
    });
    agendarProcessamentoPreloadDetalhes(0);
  }

  function processarFilaPreloadDetalhes() {
    return processarFilaPreloadDetalhesControlada();
  }

  function agendarProcessamentoPreloadDetalhes(atrasoMs) {
    if (chamadaOperacionalAtiva()) {
      registrarPerfAtividades('atividades.detalhe.preload_pausado_chamada_ativa', obterTempoAtual(), {
        fila: detalhesPreloadFila.length,
        emExecucao: detalhesPreloadEmExecucao
      });
      return;
    }

    global.setTimeout(processarFilaPreloadDetalhesControlada, Number(atrasoMs) || 0);
  }

  function processarFilaPreloadDetalhesControlada() {
    var item;

    if (chamadaOperacionalAtiva()) {
      registrarPerfAtividades('atividades.detalhe.preload_pausado_chamada_ativa', obterTempoAtual(), {
        fila: detalhesPreloadFila.length,
        emExecucao: detalhesPreloadEmExecucao
      });
      return;
    }

    while (detalhesPreloadEmExecucao < PRELOAD_DETALHES_CONCORRENCIA && detalhesPreloadFila.length) {
      item = detalhesPreloadFila.shift();

      if (!item || obterDetalheAtividadeCacheValido(item.idAtividade).detalhe) {
        if (item && item.idAtividade) {
          delete detalhesPreloadIds[item.idAtividade];
        }
        continue;
      }

      executarPreloadDetalhe(item);
    }
  }

  function executarPreloadDetalhe(item) {
    var inicio = obterTempoAtual();

    detalhesPreloadEmExecucao += 1;
    carregarDetalheAtividadeBackend(item.idAtividade, 'preload:' + (item.origem || 'background'))
      .then(function tratarResultado(resultado) {
        if (!resultado || resultado.reutilizada) {
          return;
        }

        registrarPerfAtividades('atividades.detalhe.preload_unitario', inicio, mesclarMetaPerfAtividades(resultado.resposta, {
          idAtividade: item.idAtividade,
          origemPreload: item.origem,
          payloadBytes: estimarPayloadBytes(resultado.detalhe || {})
        }));
      }).catch(function tratarErro(erro) {
        registrarPerfAtividades('atividades.detalhe.preload_unitario_falhou', inicio, {
          idAtividade: item.idAtividade,
          origemPreload: item.origem,
          erro: erro.message
        });
      }).then(function finalizarPreload() {
        detalhesPreloadEmExecucao = Math.max(detalhesPreloadEmExecucao - 1, 0);
        delete detalhesPreloadIds[item.idAtividade];
        agendarProcessamentoPreloadDetalhes(350);
      });
  }

  function executarPreloadDetalhesAtividades(status) {
    if (!featureAtiva_('ACTIVITY_DETAIL_PREFETCH_ENABLED', false)) return;
    var inicio = obterTempoAtual();

    if (chamadaOperacionalAtiva()) {
      registrarPerfAtividades('atividades.detalhe.preload_skip_chamada_ativa', inicio, {
        origemPreload: 'preload_lote'
      });
      return;
    }

    detalhesPreloadPromise = api.apiGet('/atividades/detalhes-preload', {})
      .then(function tratarResposta(resposta) {
        if (!resposta.ok) {
          throw new Error(resposta.message || 'Não foi possível preparar os detalhes.');
        }

        var detalhes = normalizarDetalhesPorId((resposta.data || {}).detalhesPorId);
        mesclarDetalhesNoCache(detalhes, (resposta.data || {}).ultimaAtualizacao);
        registrarPerfAtividades('atividades.detalhes.preload', inicio, mesclarMetaPerfAtividades(resposta, {
          totalDetalhes: Object.keys(detalhes).length,
          payloadBytes: estimarPayloadBytes(resposta.data || {})
        }));

        if (status && !configEmModoMock()) {
          status.textContent = 'Atividades e detalhes preparados para consulta rápida.';
        }
      })
      .catch(function tratarErro(erro) {
        registrarPerfAtividades('atividades.detalhes.preload_falhou', inicio, {
          erro: erro.message
        });
      })
      .then(function limparPreload() {
        detalhesPreloadPromise = null;
      });
  }

  function todosDetalhesCarregados(calendario) {
    return calendario.every(function verificarDetalhe(atividade) {
      return atividade && atividade.idAtividade && obterDetalheAtividadeCacheValido(atividade.idAtividade).detalhe;
    });
  }

  function obterDetalheAtividadeCacheValido(idAtividade) {
    var id = String(idAtividade || '').trim();
    var bundle;

    if (!id) {
      return { detalhe: null, origem: '' };
    }

    if (cacheAtividadesMemoriaValido() && detalhesCache[id]) {
      return {
        detalhe: detalhesCache[id],
        origem: 'cache_memoria'
      };
    }

    bundle = lerBundleAtividadesCacheValido();

    if (bundle && bundle.detalhesPorId && bundle.detalhesPorId[id]) {
      detalhesCache[id] = bundle.detalhesPorId[id];
      return {
        detalhe: bundle.detalhesPorId[id],
        origem: 'cache_sessao'
      };
    }

    return { detalhe: null, origem: '' };
  }

  function carregarDetalheAtividadeBackend(idAtividade, origemSolicitante) {
    var id = String(idAtividade || '').trim();
    var inicio = obterTempoAtual();
    var promise;

    if (!id) {
      return Promise.reject(new Error('Informe a atividade para carregar detalhes.'));
    }

    if (detalhesRequisicoesEmVoo[id]) {
      registrarPerfAtividades('atividades.detalhe.inflight_reuse', inicio, {
        idAtividade: id,
        origemSolicitante: origemSolicitante || ''
      });
      return detalhesRequisicoesEmVoo[id].then(function marcarReuso(resultado) {
        return Object.assign({}, resultado, {
          reutilizada: true
        });
      });
    }

    promise = api.apiGet('/atividades/detalhe', {
      idAtividade: id
    }).then(function tratarResposta(resposta) {
      if (!resposta.ok) {
        throw new Error(resposta.message || 'Nao foi possivel carregar detalhes.');
      }

      var detalheCanonico = mesclarDetalheComResumoCanonico_(id, resposta.data);
      detalhesCache[id] = detalheCanonico;
      atualizarDetalheNoBundleCache(id, detalheCanonico);
      return {
        resposta: resposta,
        detalhe: detalheCanonico,
        reutilizada: false
      };
    }).finally(function limparInflight() {
      delete detalhesRequisicoesEmVoo[id];
    });

    detalhesRequisicoesEmVoo[id] = promise;
    return promise;
  }

  function mesclarDetalhesNoCache(detalhesPorId, ultimaAtualizacao) {
    var bundle = atividadesBundleCache || normalizarBundleAtividades({});
    var detalhes = normalizarDetalhesPorId(detalhesPorId);

    Object.keys(detalhes).forEach(function guardarDetalhe(idAtividade) {
      var detalheCanonico = mesclarDetalheComResumoCanonico_(idAtividade, detalhes[idAtividade]);
      detalhesCache[idAtividade] = detalheCanonico;
      bundle.detalhesPorId[idAtividade] = detalheCanonico;
    });

    if (ultimaAtualizacao) {
      bundle.ultimaAtualizacao = ultimaAtualizacao;
    }

    salvarBundleAtividadesCache(bundle);
  }

  function mesclarDetalheComResumoCanonico_(idAtividade, detalhe) {
    var resumo = atividadesResumoCache[String(idAtividade || '').trim()] || null;
    var value = resumo ? Object.assign({}, detalhe || {}, resumo) : Object.assign({}, detalhe || {});
    // Calendar summaries do not carry the separately authorized documentary DTO.
    if (detalhe && detalhe.documentosConsultados === true) {
      ['apresentacoes','apresentacoesPublicas','documentosConsultados','documentosEstado'].forEach(function(key) { value[key] = detalhe[key]; });
    }
    return value;
  }

  function configEmModoMock() {
    return Boolean(global.PortalGeapaConfig && global.PortalGeapaConfig.MOCK_MODE);
  }

  function featureAtiva_(name, defaultValue) {
    var environment = global.PortalGeapaEnvironment;
    if (environment && typeof environment.flagEnabled === 'function') {
      return environment.flagEnabled(name, defaultValue);
    }
    var config = global.PortalGeapaConfig || {};
    return Object.prototype.hasOwnProperty.call(config, name) ? config[name] === true : defaultValue === true;
  }

  function appsScriptFallbackAtivo_() {
    return featureAtiva_('APPS_SCRIPT_FALLBACK_ENABLED', true);
  }

  function portalSomenteLeitura_() {
    var environment = global.PortalGeapaEnvironment;
    return environment && typeof environment.isReadOnly === 'function'
      ? environment.isReadOnly()
      : Boolean(global.PortalGeapaConfig && global.PortalGeapaConfig.READ_ONLY_MODE);
  }

  function normalizarBundleAtividades(dados) {
    var origem = dados || {};
    var calendario = Array.isArray(origem.calendario)
      ? origem.calendario.slice()
      : [];

    return {
      modo: origem.modo || 'LEVE',
      calendario: calendario,
      calendarioCarregado: origem.calendarioCarregado === true || Array.isArray(origem.calendario),
      operacionalCarregado: origem.operacionalCarregado !== false,
      detalhesPorId: normalizarDetalhesPorId(origem.detalhesPorId),
      ultimaAtualizacao: origem.ultimaAtualizacao || ''
    };
  }

  function normalizarDetalhesPorId(valor) {
    var detalhes = {};

    if (Array.isArray(valor)) {
      valor.forEach(function guardarDetalhe(item) {
        if (item && item.idAtividade) {
          detalhes[item.idAtividade] = item;
        }
      });
      return detalhes;
    }

    Object.keys(valor || {}).forEach(function copiarDetalhe(idAtividade) {
      if (valor[idAtividade]) {
        detalhes[idAtividade] = valor[idAtividade];
      }
    });

    return detalhes;
  }

  function aplicarBundleAtividades(bundle) {
    var dados = normalizarBundleAtividades(bundle);

    atividadesBundleCache = dados;
    dados.calendario.forEach(function guardarResumo(atividade) {
      if (atividade && atividade.idAtividade) {
        atividadesResumoCache[atividade.idAtividade] = atividade;
      }
    });

    Object.keys(dados.detalhesPorId).forEach(function guardarDetalhe(idAtividade) {
      detalhesCache[idAtividade] = dados.detalhesPorId[idAtividade];
    });
  }

  function lerBundleAtividadesCacheValido() {
    if (global.PortalDevContext && global.PortalDevContext.act) return null;
    if (cacheAtividadesMemoriaValido()) {
      atividadesBundleCacheOrigem = 'memoria';
      return atividadesBundleCache;
    }

    var chave = '';
    try {
      chave = obterChaveCacheAtividades();
      var bruto = chave ? window.sessionStorage.getItem(chave) : '';

      if (!bruto) {
        return null;
      }

      var registro = JSON.parse(bruto);
      var expirado = !registro.salvoEm || obterTempoCacheAtual() - registro.salvoEm > ATIVIDADES_CACHE_TTL_MS;
      var bundleValido = registro && registro.bundle &&
        typeof registro.bundle === 'object' &&
        Array.isArray(registro.bundle.calendario);

      if (expirado || !bundleValido) {
        window.sessionStorage.removeItem(chave);
        return null;
      }

      atividadesBundleCache = normalizarBundleAtividades(registro.bundle);
      atividadesBundleCacheSalvoEm = registro.salvoEm;
      atividadesBundleCacheOrigem = 'sessionStorage';
      return atividadesBundleCache;
    } catch (erro) {
      try {
        if (chave) window.sessionStorage.removeItem(chave);
      } catch (erroRemocao) {
        // Cache corrompido sera simplesmente ignorado.
      }
      return null;
    }
  }

  function cacheAtividadesMemoriaValido() {
    if (global.PortalDevContext && global.PortalDevContext.act) return false;
    return Boolean(
      atividadesBundleCache &&
      atividadesBundleCacheSalvoEm &&
      obterTempoCacheAtual() - atividadesBundleCacheSalvoEm <= ATIVIDADES_CACHE_TTL_MS
    );
  }

  function salvarBundleAtividadesCache(bundle) {
    atividadesBundleCache = normalizarBundleAtividades(bundle);
    atividadesBundleCacheSalvoEm = obterTempoCacheAtual();
    atividadesBundleCacheOrigem = 'memoria';

    try {
      var chave = obterChaveCacheAtividades();

      if (!chave) {
        return;
      }

      window.sessionStorage.setItem(chave, JSON.stringify({
        salvoEm: atividadesBundleCacheSalvoEm,
        ttlMs: ATIVIDADES_CACHE_TTL_MS,
        bundle: atividadesBundleCache
      }));
    } catch (erro) {
      // O portal continua funcionando sem cache local.
    }
  }

  function invalidarCacheAtividades() {
    atividadesBundleCache = null;
    atividadesBundleCacheSalvoEm = 0;
    atividadesBundleCacheOrigem = '';
    detalhesCache = {};
    atividadesResumoCache = {};
    atividadesCicloEstado.pageCache = {};
    atividadesCicloEstado.catalog = null;

    try {
      var chave = obterChaveCacheAtividades();

      if (chave) {
        window.sessionStorage.removeItem(chave);
      }
    } catch (erro) {
      // O proximo carregamento fara nova consulta ao backend.
    }
  }

  function atualizarDetalheNoBundleCache(idAtividade, detalhe) {
    var bundle = atividadesBundleCache || normalizarBundleAtividades({});

    if (!idAtividade || !detalhe) {
      return;
    }

    bundle.detalhesPorId[idAtividade] = detalhe;
    salvarBundleAtividadesCache(bundle);
  }

  function obterChaveCacheAtividades() { return '';
  }
  function chaveLegadaDesativada() {
    var token = '';
    var usuario = auth.getUsuarioAtual ? auth.getUsuarioAtual() : {};
    var usuarioId = usuario && (usuario.idPessoa || usuario.id || usuario.rga || usuario.emailCadastrado || usuario.email)
      ? String(usuario.idPessoa || usuario.id || usuario.rga || usuario.emailCadastrado || usuario.email)
      : '';
    var perfil = String(
      usuario && (usuario.perfilPortalEfetivo || usuario.perfil) ||
      (usuario && Array.isArray(usuario.perfisPortal) ? usuario.perfisPortal.join('|') : '') ||
      'MEMBRO'
    ).toUpperCase();

    try {
      token = window.sessionStorage.getItem('geapaPortal.sessionToken') || '';
    } catch (erro) {
      token = '';
    }

    if (!token || !usuarioId) {
      return '';
    }

    var config = global.PortalGeapaConfig || {};
    var env = String(config.DATA_ENVIRONMENT || 'INVALID');
    var readMode = String(config['FIRESTORE_ACTIVITIES_' + env + '_READ_MODE'] || 'LEGACY');
    return 'geapaPortal.atividadesLeitura.v17.' + hashCurto(env + ':' + readMode + ':' + usuarioId + ':' + perfil);
  }

  function hashCurto(valor) {
    var texto = String(valor || '');
    var hash = 0;

    for (var i = 0; i < texto.length; i++) {
      hash = ((hash << 5) - hash) + texto.charCodeAt(i);
      hash |= 0;
    }

    return Math.abs(hash).toString(36);
  }

  function obterTempoAtual() {
    if (global.performance && typeof global.performance.now === 'function') {
      return global.performance.now();
    }

    return Date.now();
  }

  function obterTempoCacheAtual() {
    return Date.now();
  }

  function chamadaOperacionalAtiva() {
    return isChamadaLoading || isChamadaSaving || isChamadaFinalizing || isChamadaConfirming;
  }

  function pausarPreloadsPorChamada(motivo) {
    if (detalhesPreloadTimer) {
      global.clearTimeout(detalhesPreloadTimer);
      detalhesPreloadTimer = null;
    }

    registrarPerfAtividades('atividades.detalhe.preload_pausado_chamada_ativa', obterTempoAtual(), {
      motivo: motivo || 'chamada',
      fila: detalhesPreloadFila.length,
      emExecucao: detalhesPreloadEmExecucao
    });
  }

  function retomarPreloadsAposChamada() {
    if (!chamadaOperacionalAtiva() && detalhesPreloadFila.length) {
      agendarProcessamentoPreloadDetalhes(600);
    }
  }

  function agendarQuandoOcioso(callback, timeoutMs) {
    if (typeof callback !== 'function') {
      return;
    }

    if (global.requestIdleCallback) {
      global.requestIdleCallback(function executarOcioso() {
        if (!chamadaOperacionalAtiva()) {
          callback();
        }
      }, {
        timeout: timeoutMs || 1200
      });
      return;
    }

    global.setTimeout(function executarFallbackOcioso() {
      if (!chamadaOperacionalAtiva()) {
        callback();
      }
    }, Math.min(Number(timeoutMs) || 1200, 1200));
  }

  function registrarPerfAtividades(evento, inicio, detalhes) {
    if (!diagnosticoPerfAtividadesAtivo() || !global.console || typeof global.console.debug !== 'function') {
      return;
    }

    global.console.debug('[GEAPA-PORTAL-PERF]', evento, Object.assign({
      tempoMs: Math.round(obterTempoAtual() - inicio)
    }, detalhes || {}));
  }

  function diagnosticoPerfAtividadesAtivo() {
    var config = global.PortalGeapaConfig || {};
    return config.MOCK_MODE === true ||
      config.DEBUG_PERFORMANCE === true ||
      String(config.ENVIRONMENT || '').trim().toUpperCase() === 'DEV';
  }

  function mesclarMetaPerfAtividades(resposta, detalhes) {
    var meta = resposta && resposta.meta ? resposta.meta : {};
    var desempenho = meta.desempenho || {};
    var atividades = meta.atividades || {};
    var performanceBackend = meta.performance ||
      (resposta && resposta.data && resposta.data.performance ? resposta.data.performance : {});
    var dados = Object.assign({}, detalhes || {});
    var tempoBackend = Number(desempenho.tempoBackendMs || performanceBackend.totalMs || desempenho.tempoMs);
    var origemBackend = desempenho.origemBackend || desempenho.origemDados || atividades.origemDados || '';

    if (!Number.isNaN(tempoBackend) && tempoBackend >= 0) {
      dados.tempoBackendMs = Math.round(tempoBackend);
    }

    if (origemBackend) {
      dados.origemBackend = origemBackend;
    }

    if (typeof desempenho.cacheHit === 'boolean') {
      dados.cacheHitBackend = desempenho.cacheHit;
    }

    if (!dados.payloadBytes && Number(desempenho.payloadBytes) > 0) {
      dados.payloadBytes = Number(desempenho.payloadBytes);
    }

    if (Array.isArray(performanceBackend.etapas)) {
      dados.etapasBackend = performanceBackend.etapas.length;
    }

    return dados;
  }

  function estimarPayloadBytes(valor) {
    try {
      return JSON.stringify(valor || {}).length;
    } catch (erro) {
      return 0;
    }
  }

  function obterRotulosAtividades(modo) {
    var historico = modo === MODO_ATIVIDADES_HISTORICO;

    return historico
      ? {
        carregando: 'Carregando histórico de atividades...',
        buscando: 'Buscando histórico de atividades no Portal GEAPA.',
        cache: 'Histórico de atividades carregado em cache local.',
        carregado: 'Histórico de atividades carregado. Detalhes serão preparados em segundo plano.',
        carregadoFallback: 'Histórico de atividades carregado pelo backend do Portal GEAPA.',
        falha: 'Falha ao carregar o histórico de atividades.',
        vazio: 'Nenhuma atividade histórica publicada para seu acesso. Registros internos da Gestão não aparecem nesta consulta.'
      }
      : {
        carregando: 'Carregando próximas atividades...',
        buscando: 'Buscando próximas atividades no Portal GEAPA.',
        cache: 'Próximas atividades carregadas em cache local.',
        carregado: 'Próximas atividades carregadas. Detalhes serão preparados em segundo plano.',
        carregadoFallback: 'Próximas atividades carregadas pelo backend do Portal GEAPA.',
        falha: 'Falha ao carregar próximas atividades.',
        vazio: 'Nenhuma próxima atividade publicada para seu acesso. Registros internos da Gestão não aparecem nesta consulta.'
      };
  }

  var ultimaAgendaRenderizada = null;
  document.addEventListener('portal:act-session-cleared', function () { ultimaAgendaRenderizada = null; });
  document.addEventListener('portal:act-context-ready', function () {
    var atual = ultimaAgendaRenderizada;
    if (atual && atual.container.isConnected) renderizarAtividades(atual.container, atual.atividades, atual.modo);
  });
  function renderizarAtividades(container, atividades, modo) {
    ultimaAgendaRenderizada = { container: container, atividades: atividades, modo: modo };
    var todas = Array.isArray(atividades) ? atividades.slice() : [];
    var historico = modo === MODO_ATIVIDADES_HISTORICO;
    var base = historico ? obterHistoricoAtividades(todas) : obterAgendaOperacionalAtividades(todas);
    var dados = historico ? aplicarFiltrosHistoricoAtividades(base) : aplicarFiltrosProximasAtividades(base);
    var preferencias = global.PortalDevContext && global.PortalDevContext.act;
    var destacar = !preferencias || preferencias.validUntil > Date.now() && preferencias.operationalPreferences && preferencias.operationalPreferences.highlightNext === true;
    var proxima = historico || !destacar ? null : obterProximaAtividade(dados);
    var rotulos = obterRotulosAtividades(modo);
    var avisoHistorico = historico ? montarAvisoEscopoHistoricoAtividades() : '';
    var barraCicloMembro = typeof montarBarraCicloMembro_ === 'function' ? montarBarraCicloMembro_(modo) : '';
    var filtrosHistorico = historico ? montarFiltrosHistoricoAtividades(base) : '';
    var filtrosProximas = historico ? '' : montarFiltrosProximasAtividades(base);
    var paginacaoMembro = typeof montarPaginacaoCicloMembro_ === 'function' ? montarPaginacaoCicloMembro_() : '';
    var cicloAtivoScoped = typeof atividadesCicloEstado !== 'undefined' && atividadesCicloEstado.activeScope;

    // Counts only: no IDs, names, tokens or private fields in diagnostics.
    container.dataset.readOutcome = !todas.length ? 'EMPTY_AUTHORIZED_SCOPE' : !base.length ? 'EMPTY_DATE_STATUS' : !dados.length ? 'EMPTY_USER_FILTERS' : 'OK';
    container.dataset.receivedCount = String(todas.length);
    container.dataset.eligibleCount = String(base.length);
    container.dataset.renderedCount = String(dados.length);
    delete container.dataset.readError;

    if (cicloAtivoScoped && atividadesCicloEstado.requiresCycleSelection && !atividadesCicloEstado.cycleId && !atividadesCicloEstado.unclassified) {
      var promptTexto = atividadesCicloEstado.catalog && atividadesCicloEstado.catalog.currentCycleResolution === 'MULTIPLE_OPEN_CYCLES'
        ? 'Existem vários ciclos abertos neste ambiente. Selecione o ciclo institucional para consultar as atividades.'
        : 'Selecione um ciclo institucional para consultar as atividades.';
      container.innerHTML = barraCicloMembro + '<p class="empty-state" data-member-cycle-prompt>' + ui.escaparHtml(promptTexto) + '</p>';
      if (typeof registrarEventosCicloMembro_ === 'function') registrarEventosCicloMembro_(container, modo);
      return;
    }

    if (!dados.length) {
      container.innerHTML = barraCicloMembro + avisoHistorico + filtrosHistorico + filtrosProximas + '<p class="empty-state">' +
        ui.escaparHtml(todas.length
          ? (historico
            ? 'Nenhuma atividade realizada atende aos filtros selecionados.'
            : 'Nenhuma próxima atividade atende ao filtro selecionado.')
          : rotulos.vazio) +
        '</p>' + paginacaoMembro;
      if (typeof registrarEventosCicloMembro_ === 'function') registrarEventosCicloMembro_(container, modo);
      registrarEventosFiltrosHistorico(container, todas, modo);
      registrarEventosFiltrosProximas(container, todas, modo);
      return;
    }

    dados.forEach(function guardarResumo(atividade) {
      if (atividade && atividade.idAtividade) {
        atividadesResumoCache[atividade.idAtividade] = atividade;
      }
    });

    container.innerHTML = [
      barraCicloMembro,
      avisoHistorico,
      filtrosHistorico,
      filtrosProximas,
      proxima
        ? [
          '<section class="next-activity-section" aria-labelledby="proxima-atividade-title">',
          '<div class="activity-section-heading">',
          '<p class="eyebrow">Próxima atividade</p>',
          '<h3 id="proxima-atividade-title">' + ui.escaparHtml(proxima.tituloPublico || 'Atividade') + '</h3>',
          '</div>',
          montarCardAtividade(proxima, true, modo),
          '</section>'
        ].join('')
        : '',
      '<section class="activities-list-section" aria-label="' + ui.escaparHtml(historico ? 'Histórico de atividades' : 'Lista de próximas atividades') + '">',
      historico ? '<h3 class="activity-list-title">Atividades realizadas</h3>' : (proxima ? '<h3 class="activity-list-title">Agenda futura</h3>' : ''),
      dados.map(function montarAtividade(atividade) {
        return montarCardAtividade(atividade, false, modo);
      }).join(''),
      '</section>',
      paginacaoMembro
    ].join('');

    if (typeof registrarEventosCicloMembro_ === 'function') registrarEventosCicloMembro_(container, modo);

    Array.prototype.forEach.call(
      container.querySelectorAll('[data-activity-details]'),
      function registrarDetalhe(botao) {
        botao.addEventListener('click', function abrirDetalhe() {
          carregarDetalheAtividade(botao.getAttribute('data-activity-details'));
        });
      }
    );

    Array.prototype.forEach.call(
      container.querySelectorAll('[data-activity-attendance]'),
      function registrarChamada(botao) {
        botao.addEventListener('click', function abrirChamada() {
          carregarChamadaAtividade(botao.getAttribute('data-activity-attendance'));
        });
      }
    );

    registrarEventosFiltrosHistorico(container, todas, modo);
    registrarEventosFiltrosProximas(container, todas, modo);
    observarPreloadDetalhes(container);
  }

  function montarBarraCicloMembro_(modo) {
    var cat = atividadesCicloEstado.catalog;
    if (!atividadesCicloEstado.activeScope || !cat) return '';
    var cycles = Array.isArray(cat.cycles) ? cat.cycles : [];
    var currentVal = atividadesCicloEstado.unclassified ? 'SEM_CICLO_RECONSTRUIDO' : String(atividadesCicloEstado.cycleId || '');
    var activeCycle = !atividadesCicloEstado.unclassified && atividadesCicloEstado.cycleId
      ? cycles.find(function(c) { return c.id === atividadesCicloEstado.cycleId; })
      : null;
    var sems = Array.isArray(activeCycle && activeCycle.semesters) ? activeCycle.semesters : [];
    var cycleOpts = ['<option value="">Selecione um ciclo</option>'].concat(cycles.map(function(c) {
      var suffix = c.isCurrent ? ' (Ciclo atual)' : c.status === 'CLOSED' ? ' (Encerrado)' : '';
      return '<option value="' + ui.escaparHtml(c.id) + '"' + (c.id === currentVal ? ' selected' : '') + '>' + ui.escaparHtml((c.label || c.id) + suffix) + '</option>';
    }));
    if (modo === MODO_ATIVIDADES_HISTORICO) {
      var uncat = cat.unclassifiedCategory || {};
      cycleOpts.push('<option value="SEM_CICLO_RECONSTRUIDO"' + (currentVal === 'SEM_CICLO_RECONSTRUIDO' ? ' selected' : '') + '>' + ui.escaparHtml(uncat.label || 'Registros históricos sem ciclo canônico') + '</option>');
    }
    return [
      '<div class="geapa-list-toolbar-box geapa-cycle-scope-bar" aria-label="Escopo e busca por ciclo">',
      '<label><span>Ciclo institucional</span><select data-pwa-ignore-dirty data-member-cycle-select>' + cycleOpts.join('') + '</select></label>',
      '<label><span>Semestre letivo</span><select data-pwa-ignore-dirty data-member-semester-select><option value="">Todos</option>' + sems.map(function(s) {
        return '<option value="' + ui.escaparHtml(s.id) + '"' + (s.id === atividadesCicloEstado.semesterId ? ' selected' : '') + '>' + ui.escaparHtml(s.label || s.id) + '</option>';
      }).join('') + '</select></label>',
      '<label><span>Buscar no ciclo</span><input data-pwa-ignore-dirty type="search" data-member-cycle-search value="' + ui.escaparHtml(atividadesCicloEstado.search || '') + '" placeholder="Título, tipo ou local"></label>',
      '</div>'
    ].join('');
  }

  function montarPaginacaoCicloMembro_() {
    var pag = atividadesCicloEstado.pagination;
    if (!atividadesCicloEstado.activeScope || !pag) return '';
    var pgNum = Number(pag.page) || 1;
    var hasPrev = !!pag.hasPrev || atividadesCicloEstado.cursorStack.length > 0;
    var hasMore = !!pag.hasMore;
    if (global.PortalDesign && typeof global.PortalDesign.cursorPagination === 'function') {
      return global.PortalDesign.cursorPagination({
        page: pgNum,
        totalPages: pag.totalPages,
        hasPrev: hasPrev,
        hasMore: hasMore,
        ariaLabel: 'Paginação de atividades',
        attr: 'data-member-activities-page',
        prevValue: 'prev',
        nextValue: 'next'
      });
    }
    return '<nav class="geapa-pagination" aria-label="Paginação de atividades">' +
      '<button type="button" class="secondary-button" data-member-activities-page="prev"' + (!hasPrev ? ' disabled' : '') + '>Anterior</button>' +
      '<span>Página ' + pgNum + (Number.isInteger(pag.totalPages) ? ' de ' + pag.totalPages : '') + '</span>' +
      '<button type="button" class="secondary-button" data-member-activities-page="next"' + (!hasMore ? ' disabled' : '') + '>Próxima</button>' +
      '</nav>';
  }

  function registrarEventosCicloMembro_(container, modo) {
    var listaEl = document.getElementById('atividades-lista') || container;
    var statusEl = document.getElementById('atividades-status');
    var cycleSel = container.querySelector('[data-member-cycle-select]');
    if (cycleSel) {
      cycleSel.addEventListener('change', function() {
        var val = String(cycleSel.value || '');
        atividadesCicloEstado.unclassified = val === 'SEM_CICLO_RECONSTRUIDO';
        atividadesCicloEstado.cycleId = atividadesCicloEstado.unclassified ? null : (val || null);
        atividadesCicloEstado.requiresCycleSelection = !atividadesCicloEstado.cycleId && !atividadesCicloEstado.unclassified;
        atividadesCicloEstado.semesterId = '';
        resetPaginacaoCicloMembro_();
        carregarAtividadesComLista(listaEl, statusEl, modo);
      });
    }
    var semSel = container.querySelector('[data-member-semester-select]');
    if (semSel) {
      semSel.addEventListener('change', function() {
        atividadesCicloEstado.semesterId = String(semSel.value || '');
        resetPaginacaoCicloMembro_();
        carregarAtividadesComLista(listaEl, statusEl, modo);
      });
    }
    var searchInput = container.querySelector('[data-member-cycle-search]');
    if (searchInput) {
      searchInput.addEventListener('input', function() {
        atividadesCicloEstado.search = searchInput.value;
        resetPaginacaoCicloMembro_();
        if (atividadesCicloEstado.searchTimer) global.clearTimeout(atividadesCicloEstado.searchTimer);
        atividadesCicloEstado.searchTimer = global.setTimeout(function() {
          atividadesCicloEstado.searchTimer = null;
          carregarAtividadesComLista(listaEl, statusEl, modo);
        }, 300);
      });
    }
    Array.prototype.forEach.call(container.querySelectorAll('[data-member-activities-page]'), function(btn) {
      btn.addEventListener('click', function() {
        if (btn.disabled) return;
        var dir = btn.getAttribute('data-member-activities-page');
        var pag = atividadesCicloEstado.pagination;
        if (dir === 'next' && pag && pag.nextCursor) {
          atividadesCicloEstado.cursorStack.push(atividadesCicloEstado.cursor);
          atividadesCicloEstado.cursor = pag.nextCursor;
          carregarAtividadesComLista(listaEl, statusEl, modo);
        } else if (dir === 'prev') {
          atividadesCicloEstado.cursor = atividadesCicloEstado.cursorStack.length ? atividadesCicloEstado.cursorStack.pop() : null;
          carregarAtividadesComLista(listaEl, statusEl, modo);
        }
      });
    });
  }

  function montarAvisoEscopoHistoricoAtividades() {
    return '';
  }

  function obterAgendaOperacionalAtividades(atividades) {
    return (Array.isArray(atividades) ? atividades.slice() : [])
      .filter(atividadeEhFuturaOuEmAndamento)
      .sort(compararAtividadesPorInicio);
  }

  function atividadeEhFuturaOuEmAndamento(atividade) {
    var inicio = obterInicioAtividadeMs(atividade) || obterDataAtividadeMs(atividade);
    var fim = obterFimAtividadeMs(atividade) || obterFimDoDiaAtividadeMs(atividade);
    var agora = obterTempoCacheAtual();

    if (!inicio || ehAtividadeCancelada(atividade) || ehAtividadeRealizadaOuEncerrada(atividade)) {
      return false;
    }

    if (fim) {
      return fim >= agora;
    }

    return inicio > agora;
  }

  function obterHistoricoAtividades(atividades) {
    var agora = obterTempoCacheAtual();

    return (Array.isArray(atividades) ? atividades : [])
      .filter(function filtrarHistorico(atividade) {
        var inicio = obterInicioAtividadeMs(atividade) || obterDataAtividadeMs(atividade);
        var fim = obterFimAtividadeMs(atividade);

        if (ehAtividadeCancelada(atividade)) {
          return false;
        }

        if (ehAtividadeRealizadaOuEncerrada(atividade)) {
          return true;
        }

        if (!inicio) return false;

        return fim ? fim < agora : inicio < agora;
      })
      .sort(compararAtividadesPorInicioDesc);
  }

  function aplicarFiltrosProximasAtividades(atividades) {
    var filtroMes = String(filtrosProximasAtividades.mes || '').trim();

    return (Array.isArray(atividades) ? atividades : []).filter(function filtrar(atividade) {
      return !filtroMes || obterValorFiltroMesAtividade(atividade) === filtroMes;
    });
  }

  function aplicarFiltrosHistoricoAtividades(atividades) {
    var filtroTipo = String(filtrosHistoricoAtividades.tipoSubtipo || '').trim();
    var filtroEixo = String(filtrosHistoricoAtividades.eixo || '').trim();
    var filtroCicloSemestre = String(filtrosHistoricoAtividades.cicloSemestre || '').trim();

    return (Array.isArray(atividades) ? atividades : []).filter(function filtrar(atividade) {
      if (filtrosHistoricoAtividades.somenteApresentacoes && !atividadePossuiApresentacoes(atividade)) {
        return false;
      }

      if (filtroTipo && obterValorFiltroTipoAtividade(atividade) !== filtroTipo) {
        return false;
      }

      if (filtroEixo && obterValorFiltroEixoAtividade(atividade) !== filtroEixo) {
        return false;
      }

      if (filtroCicloSemestre && obterValorFiltroCicloSemestreAtividade(atividade) !== filtroCicloSemestre) {
        return false;
      }

      return true;
    });
  }

  function montarFiltrosHistoricoAtividades(atividades) {
    var ciclosSemestres = obterOpcoesUnicas(atividades, obterValorFiltroCicloSemestreAtividade);
    var tipos = obterOpcoesUnicas(atividades, obterValorFiltroTipoAtividade);
    var eixos = obterOpcoesUnicas(atividades, obterValorFiltroEixoAtividade);

    return [
      '<div class="activity-history-filters" aria-label="Filtros do historico de atividades">',
      '<label>',
      '<span>Semestre letivo</span>',
      '<select data-history-filter="cicloSemestre">',
      '<option value="">Todos</option>',
      ciclosSemestres.map(function montarOpcao(valor) {
        return '<option value="' + ui.escaparHtml(valor) + '"' +
          (valor === filtrosHistoricoAtividades.cicloSemestre ? ' selected' : '') +
          '>' + ui.escaparHtml(valor) + '</option>';
      }).join(''),
      '</select>',
      '</label>',
      '<label>',
      '<span>Tipo/subtipo</span>',
      '<select data-history-filter="tipoSubtipo">',
      '<option value="">Todos</option>',
      tipos.map(function montarOpcao(valor) {
        return '<option value="' + ui.escaparHtml(valor) + '"' +
          (valor === filtrosHistoricoAtividades.tipoSubtipo ? ' selected' : '') +
          '>' + ui.escaparHtml(valor) + '</option>';
      }).join(''),
      '</select>',
      '</label>',
      '<label>',
      '<span>Eixo tematico</span>',
      '<select data-history-filter="eixo">',
      '<option value="">Todos</option>',
      eixos.map(function montarOpcao(valor) {
        return '<option value="' + ui.escaparHtml(valor) + '"' +
          (valor === filtrosHistoricoAtividades.eixo ? ' selected' : '') +
          '>' + ui.escaparHtml(valor) + '</option>';
      }).join(''),
      '</select>',
      '</label>',
      '<label class="activity-history-check">',
      '<input type="checkbox" data-history-filter="somenteApresentacoes"' +
        (filtrosHistoricoAtividades.somenteApresentacoes ? ' checked' : '') +
        '>',
      '<span>Somente apresentacoes</span>',
      '</label>',
      '</div>'
    ].join('');
  }

  function montarFiltrosProximasAtividades(atividades) {
    var meses = obterOpcoesUnicas(atividades, obterValorFiltroMesAtividade);

    if (!meses.length) {
      return '';
    }

    return [
      '<div class="activity-history-filters activity-upcoming-filters" aria-label="Filtros de próximas atividades">',
      '<label>',
      '<span>Mês</span>',
      '<select data-upcoming-filter="mes">',
      '<option value="">Todos</option>',
      meses.map(function montarOpcao(valor) {
        return '<option value="' + ui.escaparHtml(valor) + '"' +
          (valor === filtrosProximasAtividades.mes ? ' selected' : '') +
          '>' + ui.escaparHtml(formatarRotuloMesAtividade(valor)) + '</option>';
      }).join(''),
      '</select>',
      '</label>',
      '</div>'
    ].join('');
  }

  function registrarEventosFiltrosHistorico(container, atividades, modo) {
    if (modo !== MODO_ATIVIDADES_HISTORICO) {
      return;
    }

    Array.prototype.forEach.call(
      container.querySelectorAll('[data-history-filter]'),
      function registrarFiltro(campo) {
        campo.addEventListener('change', function atualizarFiltro() {
          var chave = campo.getAttribute('data-history-filter');

          if (chave === 'somenteApresentacoes') {
            filtrosHistoricoAtividades.somenteApresentacoes = campo.checked === true;
          } else {
            filtrosHistoricoAtividades[chave] = campo.value || '';
          }

          renderizarAtividades(container, atividades, modo);
        });
      }
    );
  }

  function registrarEventosFiltrosProximas(container, atividades, modo) {
    if (modo === MODO_ATIVIDADES_HISTORICO) {
      return;
    }

    Array.prototype.forEach.call(
      container.querySelectorAll('[data-upcoming-filter]'),
      function registrarFiltro(campo) {
        campo.addEventListener('change', function atualizarFiltro() {
          var chave = campo.getAttribute('data-upcoming-filter');
          filtrosProximasAtividades[chave] = campo.value || '';
          renderizarAtividades(container, atividades, modo);
        });
      }
    );
  }

  function obterOpcoesUnicas(atividades, extrator) {
    var mapa = {};

    (Array.isArray(atividades) ? atividades : []).forEach(function guardar(atividade) {
      var valor = extrator(atividade);

      if (valor) {
        mapa[valor] = true;
      }
    });

    return Object.keys(mapa).sort(function ordenar(a, b) {
      return a.localeCompare(b);
    });
  }

  function obterValorFiltroTipoAtividade(atividade) {
    return [
      obterCampoTextoAtividade(atividade, ['tipoPublico', 'tipoAtividade']),
      obterCampoTextoAtividade(atividade, ['subtipoAtividade'])
    ].filter(Boolean).join(' / ');
  }

  function obterValorFiltroEixoAtividade(atividade) {
    return obterCampoTextoAtividade(atividade, ['eixoTematicoPrincipal', 'eixoPrincipal', 'eixoTematico']);
  }

  function obterValorFiltroMesAtividade(atividade) {
    var inicio = obterInicioAtividadeMs(atividade) || obterDataAtividadeMs(atividade);
    var data;
    var ano;
    var mes;

    if (!inicio) {
      return '';
    }

    data = new Date(inicio);
    if (Number.isNaN(data.getTime())) {
      return '';
    }

    ano = data.getFullYear();
    mes = String(data.getMonth() + 1).padStart(2, '0');
    return ano + '-' + mes;
  }

  function formatarRotuloMesAtividade(valor) {
    var partes = String(valor || '').split('-');
    var nomes = [
      'Janeiro',
      'Fevereiro',
      'Março',
      'Abril',
      'Maio',
      'Junho',
      'Julho',
      'Agosto',
      'Setembro',
      'Outubro',
      'Novembro',
      'Dezembro'
    ];
    var ano = partes[0];
    var mes = Number(partes[1]) - 1;

    if (!ano || mes < 0 || mes > 11) {
      return valor || '';
    }

    return nomes[mes] + '/' + ano;
  }

  function obterValorFiltroCicloSemestreAtividade(atividade) {
    if (!atividade) return 'Semestre não definido';
    // A reference without its resolved label must not silently fall back.
    if (atividade.academicSemesterId) return String(atividade.academicSemesterLabel || '').trim() || 'Semestre não definido';
    if (atividade.semesterResolution === 'HISTORICAL_DECLARED') return String(atividade.historicalSemesterLabel || '').trim() || 'Semestre não definido';
    // Compatibility with a literal semester supplied by an older authorized reader.
    var rotulo = String(atividade.rotuloSemestre || '').trim();
    return /^\d{4}\/[12]$/.test(rotulo) ? rotulo : 'Semestre não definido';
  }

  function ehAtividadeRealizadaOuCancelada(atividade) {
    return ehAtividadeRealizadaOuEncerrada(atividade) || ehAtividadeCancelada(atividade);
  }

  function ehAtividadeRealizadaOuEncerrada(atividade) {
    var status = obterStatusAtividadeNormalizado(atividade);

    return [
      'REALIZADA',
      'ENCERRADA',
      'FINALIZADA',
      'ARQUIVADA'
    ].indexOf(status) >= 0;
  }

  function ehAtividadeCancelada(atividade) {
    var status = obterStatusAtividadeNormalizado(atividade);

    return [
      'CANCELADA',
      'CANCELADO',
      'INATIVA',
      'EXCLUIDA',
      'SUSPENSA'
    ].indexOf(status) >= 0;
  }

  function obterStatusAtividade(atividade) {
    var chaves = [
      'statusOperacional',
      'statusPublico',
      'status'
    ];

    for (var i = 0; i < chaves.length; i++) {
      var status = obterCampoTextoAtividade(atividade, [chaves[i]]);
      if (status) return status;
    }

    return '';
  }

  function obterStatusAtividadeNormalizado(atividade) {
    return String(obterStatusAtividade(atividade) || '').trim().toUpperCase();
  }

  function montarCardAtividade(atividade, destaque, modo) {
    var historico = modo === MODO_ATIVIDADES_HISTORICO;
    var possuiApresentacao = atividadePossuiApresentacoes(atividade);
    var statusAtividade = obterStatusAtividadeParaExibicao_(atividade);
    var detalhe = montarBotaoDetalhes(atividade);

    return [
      '<article class="activity-card' + (destaque ? ' activity-card-featured' : '') +
        (possuiApresentacao ? ' activity-card-with-presentation' : '') +
        '" data-id-atividade="' + ui.escaparHtml(atividade.idAtividade) + '"' + (detalhe ? ' data-geapa-card tabindex="0" aria-label="' + ui.escaparHtml(atividade.tituloPublico) + '"' : '') + '>',
      '<div class="activity-card-main">',
      '<div>',
      '<p class="activity-date">' + ui.escaparHtml(ui.formatarData(atividade.dataAtividade)) + ' · ' + ui.escaparHtml(atividade.diaSemana) + '</p>',
      '<h3>' + ui.escaparHtml(atividade.tituloPublico) + '</h3>',
      '<p class="activity-meta">' + ui.escaparHtml(montarMetaAtividade(atividade)) + '</p>',
      '</div>',
      '<div class="activity-status-stack">',
      statusAtividade
        ? '<span class="status-pill">' + ui.escaparHtml(ui.formatarRotulo(statusAtividade)) + '</span>'
        : '',
      atividade.statusChamadaRotulo
        ? '<span class="status-pill status-pill-muted">' + ui.escaparHtml(atividade.statusChamadaRotulo) + '</span>'
        : '',
      '</div>',
      '</div>',
      '<dl class="activity-metadata">',
      montarFato('Tipo', atividade.tipoPublico),
      montarFato('Formato', ui.formatarRotulo(atividade.formato)),
      montarFatoOpcional('Eixo principal', obterCampoTextoAtividade(atividade, ['eixoTematicoPrincipal', 'eixoPrincipal', 'eixoTematico'])),
      montarPessoaPrincipalCard(atividade),
      '</dl>',
      montarIndicadoresAtividade_(atividade),
      montarBlocoApresentacoesCard(atividade),
      historico ? '' : montarAvisoChamada(atividade, destaque),
      '<div class="activity-actions">',
      detalhe,
      montarAcaoJustificativaPrevia(atividade, modo),
      montarBotaoChamada(atividade, modo),
      '</div>',
      '</article>'
    ].join('');
  }

  function obterStatusAtividadeParaExibicao_(atividade) {
    return obterCampoTextoAtividade(atividade, ['statusPublico', 'statusPublicacaoPortal']) ||
      obterStatusAtividade(atividade);
  }

  function montarIndicadoresAtividade_(atividade) {
    if (atividade && atividade.operationalMetadataPending === true) {
      return [
        '<div class="activity-indicators" aria-label="Indicadores da atividade">',
        '<span class="activity-indicator-chip" data-operational-metadata-pending="true">',
        'Carregando indicadores operacionais...',
        '</span>',
        '<span class="activity-indicator-chip">',
        ui.escaparHtml(atividade.cargaHoraria ? atividade.cargaHoraria + ' h' : 'Carga horária não informada'),
        '</span>',
        '</div>'
      ].join('');
    }

    return [
      '<div class="activity-indicators" aria-label="Indicadores da atividade">',
      montarChipOperacional(atividade.contaPresenca, 'Conta presença', 'Não conta presença'),
      montarChipOperacional(atividade.contaFalta, 'Conta falta', 'Não conta falta'),
      montarChipOperacional(atividade.geraCertificado, 'Certificável', 'Não certificável'),
      '<span class="activity-indicator-chip">' + ui.escaparHtml(atividade.cargaHoraria ? atividade.cargaHoraria + ' h' : 'Carga horária não informada') + '</span>',
      '</div>'
    ].join('');
  }

  function montarMetaAtividade(atividade) {
    var horarios = [
      atividade.horarioInicio,
      atividade.horarioFim
    ].filter(Boolean).join(' às ');
    var partes = [
      horarios || atividade.horarioCompleto,
      atividade.local
    ].filter(Boolean);

    return partes.join(' · ');
  }

  function obterProximaAtividade(atividades) {
    return (Array.isArray(atividades) ? atividades : [])
      .filter(atividadeEhFuturaOuEmAndamento)
      .sort(compararAtividadesPorInicio)[0] || null;
  }

  function compararAtividadesPorInicio(a, b) {
    var inicioA = obterInicioAtividadeMs(a) || Number.MAX_SAFE_INTEGER;
    var inicioB = obterInicioAtividadeMs(b) || Number.MAX_SAFE_INTEGER;

    return inicioA - inicioB;
  }

  function compararAtividadesPorInicioDesc(a, b) {
    var inicioA = obterInicioAtividadeMs(a) || obterDataAtividadeMs(a) || 0;
    var inicioB = obterInicioAtividadeMs(b) || obterDataAtividadeMs(b) || 0;

    return inicioB - inicioA;
  }

  function obterInicioAtividadeMs(atividade) {
    return obterTimestampAtividade(atividade, [
      'dataHoraInicio',
      'inicioEm',
      'inicio',
      'horarioInicio'
    ]);
  }

  function obterFimAtividadeMs(atividade) {
    return obterTimestampAtividade(atividade, [
      'dataHoraFim',
      'fimEm',
      'fim',
      'horarioFim'
    ]);
  }

  function obterDataAtividadeMs(atividade) {
    var data = String((atividade && (atividade.dataAtividade || atividade.data)) || '').trim();
    var dataHora;

    if (!data) {
      return 0;
    }

    dataHora = new Date(data + 'T00:00:00');
    return Number.isNaN(dataHora.getTime()) ? 0 : dataHora.getTime();
  }

  function obterFimDoDiaAtividadeMs(atividade) {
    var data = String((atividade && (atividade.dataAtividade || atividade.data)) || '').trim();
    var dataHora;

    if (!data) {
      return 0;
    }

    dataHora = new Date(data + 'T23:59:59');
    return Number.isNaN(dataHora.getTime()) ? 0 : dataHora.getTime();
  }

  function obterTimestampAtividade(atividade, campos) {
    var dados = atividade || {};
    var direto = campos
      .map(function obterCampo(campo) {
        return dados[campo];
      })
      .filter(Boolean)[0];
    var data = String(dados.dataAtividade || dados.data || '').trim();
    var dataHora;

    if (direto && String(direto).indexOf('-') >= 0) {
      dataHora = new Date(direto);
      return Number.isNaN(dataHora.getTime()) ? 0 : dataHora.getTime();
    }

    if (!data || !direto) {
      return 0;
    }

    dataHora = new Date(data + 'T' + normalizarHorario(direto));
    return Number.isNaN(dataHora.getTime()) ? 0 : dataHora.getTime();
  }

  function normalizarHorario(valor) {
    var texto = String(valor || '').trim().toLowerCase();
    var match = texto.match(/(\d{1,2})(?:h|:)?(\d{2})?/);
    var hora;
    var minuto;

    if (!match) {
      return '00:00:00';
    }

    hora = Math.max(Math.min(Number(match[1]) || 0, 23), 0);
    minuto = Math.max(Math.min(Number(match[2]) || 0, 59), 0);

    return String(hora).padStart(2, '0') + ':' + String(minuto).padStart(2, '0') + ':00';
  }

  function montarAvisoChamada(atividade, destaque) {
    var acao = avaliarAcaoChamada(atividade);

    if (!destaque || acao.visivel || !acao.disponivelEm) {
      return '';
    }

    return '<p class="activity-attendance-note">' +
      ui.escaparHtml('Chamada disponível a partir de ' + formatarDataHoraCurta(acao.disponivelEm) + '.') +
      '</p>';
  }

  function montarFato(rotulo, valor) {
    return [
      '<div>',
      '<dt>' + ui.escaparHtml(rotulo) + '</dt>',
      '<dd>' + ui.escaparHtml(valor || '-') + '</dd>',
      '</div>'
    ].join('');
  }

  function montarFatoOpcional(rotulo, valor) {
    return valor ? montarFato(rotulo, valor) : '';
  }

  function formatarNomeCotidiano(nome, nomePreferencia, everydayName, socialName, nickname) {
    var canonical = String(everydayName || '').trim();
    if (canonical) return canonical;
    var social = String(socialName || '').trim();
    if (social) return social;
    var nick = String(nickname || '').trim();
    if (nick) return nick;
    var dsRoot = typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : null;
    if (dsRoot && dsRoot.PortalDesign && typeof dsRoot.PortalDesign.shortName === 'function') {
      return dsRoot.PortalDesign.shortName(nome, nomePreferencia);
    }
    return String(nomePreferencia || nome || '').trim();
  }

  function montarPessoaPrincipalCard(atividade) {
    var nomeBruto = obterCampoTextoAtividade(atividade, ['nomePessoaPrincipalPublico', 'pessoaPrincipalPublica']);
    var pref = obterCampoTextoAtividade(atividade, ['nomePreferencia', 'nomePreferenciaApresentador']);
    var everyday = obterCampoTextoAtividade(atividade, ['everydayNameApresentador', 'everydayName']);
    var social = obterCampoTextoAtividade(atividade, ['socialNameApresentador', 'socialName']);
    var nick = obterCampoTextoAtividade(atividade, ['nicknameApresentador', 'nickname']);
    var nome = formatarNomeCotidiano(nomeBruto, pref, everyday, social, nick);
    var papel = obterCampoTextoAtividade(atividade, ['papelPessoaPrincipal', 'papelApresentador']);
    var tipo = obterCampoTextoAtividade(atividade, ['tipoPessoaPrincipal', 'tipoApresentador']);
    var complemento = [papel, tipo]
      .filter(Boolean)
      .map(function (valor) { return ui.formatarRotulo(valor); })
      .join(' · ');

    if (!nome && !complemento) return '';

    return [
      '<div class="activity-person-metadata">',
      '<dt>Pessoa principal</dt>',
      '<dd>',
      nome ? '<span>' + ui.escaparHtml(nome) + '</span>' : '',
      complemento ? '<small>' + ui.escaparHtml(complemento) + '</small>' : '',
      '</dd>',
      '</div>'
    ].join('');
  }

  function montarChipOperacional(valor, rotuloPositivo, rotuloNegativo) {
    if (valor === null || valor === undefined) return '';
    var positivo = Boolean(valor);

    return '<span class="activity-indicator-chip' + (positivo ? ' activity-indicator-chip-positive' : '') + '">' +
      (positivo ? ((global.PortalDesign && global.PortalDesign.icon) ? global.PortalDesign.icon('check', 13) : '<svg class="geapa-svg-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>') : '') +
      ui.escaparHtml(positivo ? rotuloPositivo : rotuloNegativo) +
      '</span>';
  }

  function montarBlocoApresentacoesCard(atividade) {
    var qtd = obterQtdApresentacoesAtividade(atividade);
    var resumo = obterCampoTextoAtividade(atividade, ['resumoApresentacoesPublico', 'resumoApresentacoes']);
    var pessoa = montarPessoaPrincipalAtividade(atividade);
    var eixo = [
      obterCampoTextoAtividade(atividade, ['eixoTematicoPrincipal', 'eixoPrincipal', 'eixoTematico']),
      obterCampoTextoAtividade(atividade, ['eixoTematicoSecundario', 'eixoSecundario'])
    ].filter(Boolean).join(' / ');

    if (!atividadePossuiApresentacoes(atividade)) {
      return '';
    }

    return [
      '<div class="activity-presentation-summary">',
      '<span class="status-pill status-pill-muted">' +
        ui.escaparHtml(qtd > 1 ? 'Apresentacoes vinculadas' : 'Apresentacao vinculada') +
        '</span>',
      qtd > 1
        ? '<strong>' + ui.escaparHtml(qtd + ' apresentacoes vinculadas') + '</strong>'
        : '<strong>' + ui.escaparHtml(resumo || 'Apresentacao vinculada') + '</strong>',
      pessoa ? '<small>' + ui.escaparHtml(pessoa) + '</small>' : '',
      qtd > 1 && resumo ? '<small>' + ui.escaparHtml(resumo) + '</small>' : '',
      eixo ? '<small>' + ui.escaparHtml(eixo) + '</small>' : '',
      '</div>'
    ].join('');
  }

  function obterTituloApresentacao(apresentacao) {
    return obterCampoTextoAtividade(apresentacao, ['titulo', 'tema', 'tituloPublico', 'resumoPublico']);
  }

  function montarPessoaPrincipalApresentacao(apresentacao) {
    var nomeBruto = obterCampoTextoAtividade(apresentacao, ['nomeApresentador', 'apresentadorPublico', 'nomePessoaPrincipalPublico', 'nomePublico', 'nome']);
    var pref = obterCampoTextoAtividade(apresentacao, ['nomePreferenciaApresentador', 'nomePreferencia']);
    var nome = formatarNomeCotidiano(nomeBruto, pref);
    var papel = obterCampoTextoAtividade(apresentacao, ['papelPessoaPrincipal', 'papelApresentador', 'papel']);
    var tipo = obterCampoTextoAtividade(apresentacao, ['tipoPessoaPrincipal', 'tipoApresentador', 'tipoPessoa']);

    return [
      nome,
      [papel, tipo].filter(Boolean).join(' / ')
    ].filter(Boolean).join(' - ');
  }

  function montarEixoApresentacao(apresentacao) {
    return [
      obterCampoTextoAtividade(apresentacao, ['eixoTematicoPrincipal', 'eixoPrincipal', 'eixoTematico']),
      obterCampoTextoAtividade(apresentacao, ['eixoTematicoSecundario', 'eixoSecundario'])
    ].filter(Boolean).join(' / ');
  }

  function montarPessoaPrincipalAtividade(atividade) {
    var nomeBruto = obterCampoTextoAtividade(atividade, ['nomePessoaPrincipalPublico', 'pessoaPrincipalPublica']);
    var pref = obterCampoTextoAtividade(atividade, ['nomePreferencia', 'nomePreferenciaApresentador']);
    var nome = formatarNomeCotidiano(nomeBruto, pref);
    var papel = obterCampoTextoAtividade(atividade, ['papelPessoaPrincipal', 'papelApresentador']);
    var tipo = obterCampoTextoAtividade(atividade, ['tipoPessoaPrincipal', 'tipoApresentador']);

    return [
      nome,
      [papel, tipo].filter(Boolean).join(' / ')
    ].filter(Boolean).join(' - ');
  }

  function atividadePossuiApresentacoes(atividade) {
    var qtd = obterQtdApresentacoesAtividade(atividade);
    var flag = atividade && atividade.possuiApresentacoes === true;

    return Boolean(flag || qtd > 0);
  }

  function obterQtdApresentacoesAtividade(atividade) {
    var direto = Number(atividade && atividade.qtdApresentacoes);
    var apresentacoes = obterApresentacoesPublicas(atividade);

    if (Number.isFinite(direto) && direto > 0) {
      return direto;
    }

    return apresentacoes.length;
  }

  function obterCampoTextoAtividade(dados, chaves) {
    var origem = dados || {};
    var keys = Object.keys(origem);

    for (var i = 0; i < chaves.length; i++) {
      var alvo = normalizarChaveAtividade(chaves[i]);

      for (var j = 0; j < keys.length; j++) {
        if (normalizarChaveAtividade(keys[j]) === alvo) {
          return String(origem[keys[j]] || '').trim();
        }
      }
    }

    return '';
  }

  function normalizarChaveAtividade(chave) {
    return String(chave || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  }

  function obterApresentacoesPublicas(dados) {
    return normalizarListaPublicaAtividade(
      (dados && (dados.apresentacoesPublicas || dados.apresentacoesPublicasJson || dados.APRESENTACOES_PUBLICAS_JSON)) || []
    );
  }

  function obterEnvolvidosPublicos(dados) {
    return normalizarListaPublicaAtividade(
      (dados && (dados.envolvidosPublicos || dados.envolvidosPublicosJson || dados.ENVOLVIDOS_PUBLICOS_JSON)) || []
    );
  }

  function normalizarListaPublicaAtividade(valor) {
    if (Array.isArray(valor)) {
      return valor.filter(Boolean);
    }

    if (valor && typeof valor === 'object') {
      return [valor];
    }

    if (typeof valor === 'string' && valor.trim()) {
      try {
        var parsed = JSON.parse(valor);
        return Array.isArray(parsed) ? parsed.filter(Boolean) : [];
      } catch (erro) {
        return [];
      }
    }

    return [];
  }

  function montarBotaoDetalhes(atividade) {
    if (!auth.canViewActivityDetails(atividade)) {
      return '';
    }

    return [
      '<button class="secondary-button compact-button" type="button" data-geapa-primary data-activity-details="',
      ui.escaparHtml(atividade.idAtividade),
      '">Ver detalhes</button>'
    ].join('');
  }

  function montarAcaoJustificativaPrevia(atividade, modo) {
    if (modo === MODO_ATIVIDADES_HISTORICO) {
      return '';
    }

    if (atividade.justificativaPreviaEnviada === true) {
      return [
        '<span class="status-pill status-pill-muted" title="',
        ui.escaparHtml(atividade.mensagemJustificativaPrevia || 'Acompanhe em Meu vinculo > Minha frequencia.'),
        '">',
        ui.escaparHtml(formatarStatusJustificativaPrevia(atividade.statusJustificativaPrevia)),
        '</span>'
      ].join('');
    }

    if (!featureAtiva_('ENABLE_JUSTIFICATIVAS', true) || portalSomenteLeitura_()) {
      return '';
    }

    if (atividade.podeJustificarAusenciaFutura !== true) {
      return '';
    }

    return [
      '<button class="secondary-button compact-button" type="button" data-activity-justify-future="',
      ui.escaparHtml(atividade.idAtividade),
      '">Justificar ausencia futura</button>'
    ].join('');
  }

  function formatarStatusJustificativaPrevia(status) {
    var normalizado = String(status || '').trim();

    if (!normalizado) {
      return 'Justificativa previa enviada';
    }

    return 'Justificativa previa: ' + ui.formatarRotulo(normalizado);
  }

  function montarBotaoChamada(atividade, modo) {
    var acao = modo === MODO_ATIVIDADES_HISTORICO
      ? avaliarVisualizacaoChamadaHistorica(atividade)
      : avaliarAcaoChamada(atividade);

    if (!acao.visivel) {
      return '';
    }

    return [
      '<button class="secondary-button compact-button" type="button" data-activity-attendance="',
      ui.escaparHtml(atividade.idAtividade),
      '"',
      acao.desabilitado ? ' disabled' : '',
      acao.motivo ? ' title="' + ui.escaparHtml(acao.motivo) + '"' : '',
      '>' + ui.escaparHtml(acao.rotulo) + '</button>'
    ].join('');
  }

  function avaliarVisualizacaoChamadaHistorica(atividade) {
    if (!auth.canRegisterAttendance(atividade) || !podeVisualizarChamada(atividade)) {
      return { visivel: false };
    }

    return {
      visivel: true,
      desabilitado: false,
      rotulo: 'Visualizar chamada'
    };
  }

  function avaliarAcaoChamada(atividade) {
    var janela;

    if (!auth.canRegisterAttendance(atividade)) {
      return { visivel: false };
    }

    if (podeVisualizarChamada(atividade)) {
      return {
        visivel: true,
        desabilitado: false,
        rotulo: 'Visualizar chamada'
      };
    }

    if (atividade && atividade.podeRegistrarChamadaAgora === true) {
      return {
        visivel: true,
        desabilitado: false,
        rotulo: 'Registrar chamada'
      };
    }

    janela = avaliarJanelaChamada(atividade);

    if (janela.dentro) {
      return {
        visivel: true,
        desabilitado: false,
        rotulo: 'Registrar chamada'
      };
    }

    return {
      visivel: false,
      disponivelEm: janela.disponivelEm,
      motivo: janela.motivo
    };
  }

  function podeVisualizarChamada(atividade) {
    var status = String((atividade && atividade.statusChamada) || '').trim().toUpperCase();

    return Boolean(
      atividade &&
      (
        atividade.podeVisualizarChamada === true ||
        atividade.chamadaFinalizada === true ||
        status === 'SALVA' ||
        status === 'FINALIZADA' ||
        status === 'ENCERRADA'
      )
    );
  }

  function avaliarJanelaChamada(atividade) {
    var inicio = obterInicioAtividadeMs(atividade);
    var fim = obterFimAtividadeMs(atividade) || inicio;
    var agora = obterTempoCacheAtual();
    var antecedencia = obterNumeroConfigAtividade(
      atividade,
      ['chamadaAntecedenciaMinutos', 'janelaChamadaMinutos', 'atividadesChamadaAntecedenciaMinutos'],
      CHAMADA_ANTECEDENCIA_PADRAO_MINUTOS
    );
    var tolerancia = obterNumeroConfigAtividade(
      atividade,
      ['chamadaToleranciaPosMinutos', 'atividadesChamadaToleranciaPosMinutos'],
      CHAMADA_TOLERANCIA_PADRAO_MINUTOS
    );
    var disponivelEm = obterTimestampDireto(atividade && atividade.chamadaDisponivelEm) ||
      (inicio ? inicio - antecedencia * 60 * 1000 : 0);
    var encerraEm = fim ? fim + tolerancia * 60 * 1000 : 0;

    if (!inicio || !disponivelEm) {
      return {
        dentro: atividade && atividade.podeRegistrarChamada === true,
        disponivelEm: 0,
        motivo: ''
      };
    }

    if (agora >= disponivelEm && (!encerraEm || agora <= encerraEm)) {
      return {
        dentro: true,
        disponivelEm: disponivelEm,
        motivo: ''
      };
    }

    return {
      dentro: false,
      disponivelEm: disponivelEm,
      motivo: agora < disponivelEm
        ? 'Chamada ainda fora da janela operacional.'
        : 'Janela operacional da chamada encerrada.'
    };
  }

  function obterNumeroConfigAtividade(atividade, chaves, padrao) {
    var dados = atividade || {};
    var config = dados.portalConfig || dados.config || {};
    var valor;

    for (var i = 0; i < chaves.length; i++) {
      valor = dados[chaves[i]];

      if (valor === undefined && config) {
        valor = config[chaves[i]];
      }

      if (valor !== undefined && valor !== null && valor !== '') {
        valor = Number(valor);
        return Number.isFinite(valor) && valor >= 0 ? valor : padrao;
      }
    }

    return padrao;
  }

  function obterTimestampDireto(valor) {
    var data;

    if (!valor) {
      return 0;
    }

    data = new Date(valor);
    return Number.isNaN(data.getTime()) ? 0 : data.getTime();
  }

  function montarBotaoMock(rotulo, permitido) {
    if (!permitido) {
      return '';
    }

    return '<button class="secondary-button compact-button" type="button" disabled>' +
      ui.escaparHtml(rotulo) +
      '</button>';
  }

  function abrirModalCriarAtividade() {
    var modal = document.getElementById('atividade-modal');
    var conteudo = document.getElementById('atividade-modal-content');

    if (!modal || !conteudo) return;
    if (!auth.canCreateActivity()) {
      definirTituloModal('Nova atividade');
      conteudo.innerHTML = '<p class="empty-state">A criação de atividades não está habilitada para seu acesso neste ambiente.</p>';
      modal.hidden = false;
      document.body.classList.add('modal-open');
      return;
    }

    definirTituloModal('Nova atividade');
    conteudo.innerHTML = '<p class="loading-state">Carregando modelos homologados...</p>';
    modal.hidden = false;
    document.body.classList.add('modal-open');

    var eixosPromise = carregarEixosCriacaoAtividade();
    carregarModelosCriacaoAtividade().then(function renderizar(modelos) {
      if (!modelos.length) {
        conteudo.innerHTML = '<p class="empty-state">Nenhum modelo homologado esta disponivel para seu perfil.</p>';
        return;
      }
      conteudo.innerHTML = montarFormularioCriarAtividade(modelos);
      var form = conteudo.querySelector('[data-activity-form="criar-atividade"]');
      eixosPromise.then(function aplicarEixos(eixos) {
        aplicarEixosCriacaoNoFormulario(form, eixos);
      }).catch(function falharEixos(erro) {
        mostrarFalhaEixosCriacao(form, erro);
      });
      var select = form && form.querySelector('[name="idConfig"]');
      if (select) {
        select.addEventListener('change', function atualizarModelo() {
          var modelo = obterModeloCriacaoPorId(select.value);
          atualizarFormularioCriacaoPorModelo(form, modelo);
          if (ehModeloApresentacaoMembro(modelo)) {
            carregarMembrosApresentadores(form, modelo).catch(function ignorarFalhaExibida() {});
          }
        });
      }
      var campoData = form && form.elements.dataAtividade;
      if (campoData) {
        campoData.addEventListener('change', function atualizarMembrosPorCiclo() {
          var modelo = obterModeloCriacaoPorId(form.elements.idConfig.value);
          if (ehModeloApresentacaoMembro(modelo)) {
            carregarMembrosApresentadores(form, modelo, true).catch(function ignorarFalhaExibida() {});
          }
        });
      }
    }).catch(function falhar(erro) {
      conteudo.innerHTML = '<p class="error-state">' + ui.escaparHtml(erro.message || 'Nao foi possivel carregar os modelos.') + '</p>';
    });
  }

  function carregarModelosCriacaoAtividade() {
    if (modelosCriacaoAtividadeCache.length && modelosCriacaoAtividadeExpiraEm > Date.now()) {
      return Promise.resolve(modelosCriacaoAtividadeCache.slice());
    }
    if (modelosCriacaoAtividadePromise) return modelosCriacaoAtividadePromise;

    modelosCriacaoAtividadePromise = api.apiGet('/atividades/modelos', {}).then(function tratar(resposta) {
      if (!resposta.ok) throw criarErroAtividade(resposta);
      modelosCriacaoAtividadeCache = resposta.data && Array.isArray(resposta.data.modelos)
        ? resposta.data.modelos.slice()
        : [];
      modelosCriacaoAtividadeExpiraEm = Date.now() + ATIVIDADES_CACHE_TTL_MS;
      return modelosCriacaoAtividadeCache.slice();
    }).finally(function finalizar() {
      modelosCriacaoAtividadePromise = null;
    });
    return modelosCriacaoAtividadePromise;
  }

  function carregarEixosCriacaoAtividade() {
    if (eixosCriacaoAtividadeCache.length && eixosCriacaoAtividadeExpiraEm > Date.now()) {
      return Promise.resolve(eixosCriacaoAtividadeCache.slice());
    }
    if (eixosCriacaoAtividadePromise) return eixosCriacaoAtividadePromise;

    eixosCriacaoAtividadePromise = api.apiGet('/v2/apresentacoes/eixos', {}).then(function tratar(resposta) {
      if (!resposta.ok) throw criarErroAtividade(resposta);
      var eixos = resposta.data && Array.isArray(resposta.data.eixos) ? resposta.data.eixos : [];
      eixosCriacaoAtividadeCache = eixos.map(function normalizar(eixo) {
        return {
          valor: String(eixo.valor || eixo.rotuloFormulario || eixo.nomeOficial || eixo.nomeCurto || '').trim(),
          rotulo: String(eixo.rotuloFormulario || eixo.nomeOficial || eixo.nomeCurto || '').trim()
        };
      }).filter(function filtrar(eixo) { return !!eixo.valor; });
      if (!eixosCriacaoAtividadeCache.length) {
        throw new Error('Nenhum eixo tematico oficial ativo foi encontrado.');
      }
      eixosCriacaoAtividadeExpiraEm = Date.now() + ATIVIDADES_CACHE_TTL_MS;
      return eixosCriacaoAtividadeCache.slice();
    }).finally(function finalizar() {
      eixosCriacaoAtividadePromise = null;
    });
    return eixosCriacaoAtividadePromise;
  }

  function aplicarEixosCriacaoNoFormulario(form, eixos) {
    if (!form) return;
    var principal = form.elements.eixoTematicoPrincipal;
    var secundario = form.elements.eixoTematicoSecundario;
    var status = form.querySelector('[data-modelo-eixos-status]');
    var opcoes = (eixos || []).map(function montar(eixo) {
      return '<option value="' + ui.escaparHtml(eixo.valor) + '">' + ui.escaparHtml(eixo.rotulo) + '</option>';
    }).join('');
    form._eixosOficiais = (eixos || []).slice();
    principal.innerHTML = '<option value="">Selecione o eixo principal</option>' + opcoes;
    secundario.innerHTML = '<option value="">Sem eixo secundario</option>' + opcoes;
    principal.disabled = false;
    secundario.disabled = false;
    if (status) status.textContent = 'Opcoes carregadas da base oficial de eixos tematicos.';
  }

  function mostrarFalhaEixosCriacao(form, erro) {
    if (!form) return;
    var status = form.querySelector('[data-modelo-eixos-status]');
    form.elements.eixoTematicoPrincipal.disabled = true;
    form.elements.eixoTematicoSecundario.disabled = true;
    if (status) status.textContent = erro && erro.message
      ? erro.message
      : 'Nao foi possivel carregar os eixos oficiais.';
  }

  function obterModeloCriacaoPorId(idConfig) {
    return modelosCriacaoAtividadeCache.find(function encontrar(modelo) {
      return modelo.idConfig === idConfig;
    }) || null;
  }

  function montarFormularioCriarAtividade(modelos) {
    return [
      '<p class="eyebrow">Gestao de atividades</p>',
      '<h3>Criar atividade por modelo</h3>',
      '<p class="section-note">As regras desta atividade vem do modelo homologado. Alteracoes sensiveis devem seguir fluxo de excecao.</p>',
      '<form class="readonly-form activity-create-form" data-activity-form="criar-atividade">',
      '<section class="activity-detail-section">',
      '<h4>Modelo da atividade</h4>',
      '<label><span>Modelo <span class="required-marker">*</span></span>',
      '<select name="idConfig" required>',
      '<option value="">Selecione um modelo homologado</option>',
      montarOpcoesModelosCriacao(modelos),
      '</select>',
      '</label>',
      '<div data-modelo-padroes><p class="section-note">Selecione um modelo para conferir os padroes aplicados.</p></div>',
      '</section>',
      '<section class="activity-detail-section">',
      '<h4>Dados da ocorrencia</h4>',
      '<label data-modelo-titulo><span>Titulo publico <span class="required-marker" data-required-titulo>*</span></span>',
      '<input name="tituloPublico" type="text" required maxlength="180">',
      '</label>',
      '<label data-modelo-descricao-publica>Descricao publica',
      '<textarea name="descricaoPublica" rows="3"></textarea>',
      '</label>',
      '<label data-modelo-descricao-interna>Descricao interna',
      '<textarea name="descricaoInterna" rows="3"></textarea>',
      '</label>',
      '<label><span>Formato <span class="required-marker">*</span></span>',
      '<select name="formato" required>',
      montarOpcoesSelecao([
        ['PRESENCIAL', 'Presencial'],
        ['REMOTO', 'Remoto'],
        ['HIBRIDO', 'Hibrido']
      ], 'PRESENCIAL'),
      '</select>',
      '</label>',
      '<label><span>Local <span class="required-marker">*</span></span>',
      '<input name="local" type="text" required>',
      '</label>',
      '</section>',
      '<section class="activity-detail-section">',
      '<h4>Data e horario</h4>',
      '<label><span>Data da atividade <span class="required-marker">*</span></span>',
      '<input name="dataAtividade" type="date" required>',
      '</label>',
      '<label><span>Horario de inicio <span class="required-marker">*</span></span>',
      '<input name="horarioInicio" type="time" required>',
      '</label>',
      '<label><span>Horario de fim <span class="required-marker">*</span></span>',
      '<input name="horarioFim" type="time" required>',
      '</label>',
      '</section>',
      '<section class="activity-detail-section" data-modelo-eixos hidden>',
      '<h4>Eixo tematico</h4>',
      '<label data-modelo-eixo-principal><span>Eixo tematico principal <span class="required-marker" data-required-eixo>*</span></span>',
      '<select name="eixoTematicoPrincipal" disabled><option value="">Carregando eixos oficiais...</option></select>',
      '</label>',
      '<label data-modelo-eixo-secundario>Eixo tematico secundario',
      '<select name="eixoTematicoSecundario" disabled><option value="">Carregando eixos oficiais...</option></select>',
      '</label>',
      '<small data-modelo-eixos-status>Carregando opcoes da base oficial...</small>',
      '</section>',
      '<section class="activity-detail-section" data-modelo-pessoa hidden>',
      '<h4 data-modelo-pessoa-titulo>Pessoa principal</h4>',
      '<label data-modelo-membro-apresentador hidden><span>Membro apresentador <span class="required-marker">*</span></span>',
      '<select data-modelo-membro-select><option value="">Selecione o membro apresentador</option></select>',
      '<small data-modelo-membro-status></small>',
      '</label>',
      '<label data-modelo-tipo-pessoa><span>Tipo da pessoa principal <span class="required-marker" data-required-tipo-pessoa>*</span></span>',
      '<select name="tipoPessoaPrincipal"></select>',
      '</label>',
      '<label data-modelo-nome-pessoa><span>Nome publico da pessoa principal <span class="required-marker" data-required-pessoa>*</span></span>',
      '<input name="nomePessoaPrincipalPublico" type="text">',
      '</label>',
      '<label data-modelo-id-pessoa>ID_PESSOA do membro',
      '<input name="idPessoaPrincipal" type="text">',
      '</label>',
      '<label data-modelo-rga-pessoa>RGA para conferencia',
      '<input name="rgaPessoaPrincipal" type="text">',
      '</label>',
      '<label data-modelo-email-pessoa><span>E-mail da pessoa principal <span class="required-marker" data-required-email-pessoa>*</span></span>',
      '<input name="emailPessoaPrincipal" type="email">',
      '</label>',
      '<label data-modelo-papel-pessoa>Papel da pessoa principal',
      '<input name="papelPessoaPrincipal" type="text" placeholder="Ex.: PALESTRANTE">',
      '</label>',
      '<label data-modelo-instituicao-pessoa><span>Instituicao da pessoa principal <span class="required-marker" data-required-instituicao-pessoa>*</span></span>',
      '<input name="instituicaoPessoaPrincipal" type="text">',
      '</label>',
      '</section>',
      '<section class="activity-detail-section">',
      '<h4>Dados complementares</h4>',
      '<label data-modelo-responsavel-interno>Responsavel interno',
      '<input name="responsavelInterno" type="text">',
      '</label>',
      '<label data-modelo-responsavel-email>E-mail do responsavel',
      '<input name="responsavelEmail" type="email">',
      '</label>',
      '<label>Publico-alvo',
      '<input name="publicoAlvo" type="text">',
      '</label>',
      '<label>Observacoes internas',
      '<textarea name="observacoes" rows="3"></textarea>',
      '</label>',
      '</section>',
      '<section class="activity-detail-section">',
      '<h4>Publicacao inicial</h4>',
      '<dl class="activity-detail-grid">',
      montarFato('Status operacional', 'Planejada'),
      montarFato('Publicacao no portal', 'Rascunho'),
      montarFato('Visibilidade', 'Diretoria'),
      '</dl>',
      '<p class="simulation-warning">Esses valores sao fixos neste pacote e serao validados novamente pelo backend.</p>',
      '</section>',
      '<p class="section-note"><span class="required-marker">*</span> campo obrigatorio</p>',
      '<div class="presentation-card-actions">',
      '<button type="submit">Validar e criar rascunho</button>',
      '<button class="secondary-button" type="button" data-activity-modal-close>Cancelar</button>',
      '</div>',
      '</form>'
    ].join('');
  }

  function montarOpcoesModelosCriacao(modelos) {
    var grupos = {};
    (modelos || []).forEach(function agrupar(modelo) {
      var grupo = modelo.grupoModelo || 'Outros';
      if (!grupos[grupo]) grupos[grupo] = [];
      grupos[grupo].push(modelo);
    });
    return Object.keys(grupos).sort().map(function montarGrupo(grupo) {
      var opcoes = grupos[grupo].map(function montarModelo(modelo) {
        return '<option value="' + ui.escaparHtml(modelo.idConfig) + '">' +
          ui.escaparHtml(modelo.nomeModeloPortal) +
          '</option>';
      }).join('');
      return '<optgroup label="' + ui.escaparHtml(grupo) + '">' + opcoes + '</optgroup>';
    }).join('');
  }

  function montarOpcoesSelecao(opcoes, valorAtual) {
    return (opcoes || []).map(function montar(opcao) {
      var valor = opcao[0];
      var rotulo = opcao[1];
      var selecionado = valor === valorAtual ? ' selected' : '';

      return '<option value="' + ui.escaparHtml(valor) + '"' + selecionado + '>' +
        ui.escaparHtml(rotulo) +
        '</option>';
    }).join('');
  }

  function atualizarFormularioCriacaoPorModelo(form, modelo) {
    form._membrosReqSeq = (form._membrosReqSeq || 0) + 1;
    var painel = form.querySelector('[data-modelo-padroes]');
    var secaoEixos = form.querySelector('[data-modelo-eixos]');
    var secaoPessoa = form.querySelector('[data-modelo-pessoa]');
    var eixoPrincipal = form.elements.eixoTematicoPrincipal;
    var eixoSecundario = form.elements.eixoTematicoSecundario;
    var titulo = form.elements.tituloPublico;
    var tipoPessoa = form.elements.tipoPessoaPrincipal;
    var idPessoa = form.elements.idPessoaPrincipal;
    var nomePessoa = form.elements.nomePessoaPrincipalPublico;
    var emailPessoa = form.elements.emailPessoaPrincipal;
    var instituicaoPessoa = form.elements.instituicaoPessoaPrincipal;
    var isMemberPresentation = ehModeloApresentacaoMembro(modelo);
    var tipoPessoaLabel = form.querySelector('[data-modelo-tipo-pessoa]');
    var nomePessoaLabel = form.querySelector('[data-modelo-nome-pessoa]');
    var idPessoaLabel = form.querySelector('[data-modelo-id-pessoa]');
    var rgaPessoaLabel = form.querySelector('[data-modelo-rga-pessoa]');
    var emailPessoaLabel = form.querySelector('[data-modelo-email-pessoa]');
    var papelPessoaLabel = form.querySelector('[data-modelo-papel-pessoa]');
    var instituicaoPessoaLabel = form.querySelector('[data-modelo-instituicao-pessoa]');
    var membroApresentadorLabel = form.querySelector('[data-modelo-membro-apresentador]');
    var pessoaTitulo = form.querySelector('[data-modelo-pessoa-titulo]');
    var responsavelInternoLabel = form.querySelector('[data-modelo-responsavel-interno]');
    var responsavelEmailLabel = form.querySelector('[data-modelo-responsavel-email]');
    var tituloLabel = form.querySelector('[data-modelo-titulo]');
    var descricaoPublicaLabel = form.querySelector('[data-modelo-descricao-publica]');
    var descricaoInternaLabel = form.querySelector('[data-modelo-descricao-interna]');

    if (!modelo) {
      painel.innerHTML = '<p class="section-note">Selecione um modelo para conferir os padroes aplicados.</p>';
      secaoEixos.hidden = true;
      secaoPessoa.hidden = true;
      return;
    }

    painel.innerHTML = montarPainelPadroesModelo(modelo);
    var contexts=modelo.usageContexts||[];if(contexts.length){painel.insertAdjacentHTML('beforeend','<label>Ciclo de atividades<select name="cycleId" required><option value="">Selecione o ciclo</option>'+contexts.map(function(c){return '<option value="'+ui.escaparHtml(c.id)+'">'+ui.escaparHtml(c.label)+'</option>';}).join('')+'</select></label><div data-cycle-attendance-policy></div><p data-cycle-time-note></p>');var cycleSelect=form.elements.cycleId;cycleSelect.onchange=function(){var c=contexts.find(function(c){return c.id===cycleSelect.value});if(isMemberPresentation&&form.elements.dataAtividade.value)carregarMembrosApresentadores(form,modelo,true).catch(function ignorarFalhaExibida(){});if(!c)return;var policyHost=painel.querySelector('[data-cycle-attendance-policy]'),policies=c.attendancePolicies||[];policyHost.innerHTML=c.attendanceRequired?'<label>Política de chamada do ciclo<select name="attendancePolicyId" required><option value="">Selecione</option>'+policies.map(function(p){return '<option value="'+ui.escaparHtml(p.id)+'">'+ui.escaparHtml(p.label)+' · revisão '+p.revision+'</option>';}).join('')+'</select></label><p class="section-note">A frequência e os prazos da chamada seguem esta política aprovada para o ciclo.</p>':'';if(c.attendanceRequired){var preferred=policies.find(function(p){return p.preferred});if(preferred||policies.length===1)form.elements.attendancePolicyId.value=(preferred||policies[0]).id;if(!policies.length)policyHost.insertAdjacentHTML('beforeend','<p role="status">Este ciclo ainda não possui política de chamada aprovada.</p>');}['horarioInicio','horarioFim'].forEach(function(key,i){var v=i?c.meetingEndTime:c.meetingStartTime;if(v&&!form.elements[key].value)form.elements[key].value=v;});painel.querySelector('[data-cycle-time-note]').textContent=c.configRevision?'Horários sugeridos pela configuração '+c.configRevision+'. A ocorrência pode ter horário próprio.':'Horário-padrão do ciclo não estabelecido.';};if(contexts.length===1){cycleSelect.value=contexts[0].id;cycleSelect.onchange();}}else painel.insertAdjacentHTML('beforeend','<p class="geapa-detail-note">O ciclo vigente e o semestre letivo serão identificados pelo Core ao validar a data da atividade.</p>');
    titulo.required = !isMemberPresentation && modelo.exigeTituloPublico === true;
    tituloLabel.hidden = isMemberPresentation;
    descricaoPublicaLabel.hidden = isMemberPresentation;
    descricaoInternaLabel.hidden = isMemberPresentation;
    if (isMemberPresentation) {
      titulo.value = '';
      form.elements.descricaoPublica.value = '';
      form.elements.descricaoInterna.value = '';
    }
    form.querySelector('[data-required-titulo]').hidden = !titulo.required;
    secaoEixos.hidden = isMemberPresentation || (!modelo.exigeEixoTematico && !modelo.permiteEixoSecundario);
    eixoPrincipal.required = !isMemberPresentation && modelo.exigeEixoTematico === true;
    form.querySelector('[data-required-eixo]').hidden = !eixoPrincipal.required;
    eixoSecundario.closest('label').hidden = isMemberPresentation || modelo.permiteEixoSecundario !== true;
    if (secaoEixos.hidden) {
      eixoPrincipal.value = '';
      eixoSecundario.value = '';
    }

    secaoPessoa.hidden = modelo.exigePessoaPrincipal !== true;
    pessoaTitulo.textContent = isMemberPresentation ? 'Membro apresentador' : 'Pessoa principal';
    membroApresentadorLabel.hidden = !isMemberPresentation;
    tipoPessoaLabel.hidden = isMemberPresentation || (modelo.tipoPessoaPrincipalPadrao || []).length === 1;
    nomePessoaLabel.hidden = isMemberPresentation;
    idPessoaLabel.hidden = isMemberPresentation;
    rgaPessoaLabel.hidden = isMemberPresentation;
    emailPessoaLabel.hidden = isMemberPresentation;
    papelPessoaLabel.hidden = isMemberPresentation;
    instituicaoPessoaLabel.hidden = isMemberPresentation;
    nomePessoa.required = !isMemberPresentation && modelo.exigePessoaPrincipal === true;
    emailPessoa.required = !isMemberPresentation && modelo.exigeEmailPessoaPrincipal === true;
    instituicaoPessoa.required = !isMemberPresentation && modelo.exigeInstituicaoPessoaPrincipal === true;
    montarTiposPessoaPrincipal(tipoPessoa, modelo.tipoPessoaPrincipalPadrao || []);
    idPessoa.required = !isMemberPresentation && (modelo.exigePessoaPrincipal === true &&
      (modelo.tipoPessoaPrincipalPadrao || []).indexOf('MEMBRO') >= 0 &&
      (modelo.tipoPessoaPrincipalPadrao || []).length === 1);
    form.querySelector('[data-required-pessoa]').hidden = !nomePessoa.required;
    form.querySelector('[data-required-email-pessoa]').hidden = !emailPessoa.required;
    form.querySelector('[data-required-instituicao-pessoa]').hidden = !instituicaoPessoa.required;
    form.querySelector('[data-required-tipo-pessoa]').hidden = !tipoPessoa.required;
    responsavelInternoLabel.hidden = isMemberPresentation;
    responsavelEmailLabel.hidden = isMemberPresentation;
    if (isMemberPresentation) {
      preencherMembroApresentadorSelecionado(form, '');
      form.elements.responsavelInterno.value = 'Secretaria GEAPA';
      form.elements.responsavelEmail.value = '';
      tipoPessoa.value = 'MEMBRO';
      form.elements.papelPessoaPrincipal.value = 'APRESENTADOR';
    } else if (form._membrosApresentadores) {
      preencherMembroApresentadorSelecionado(form, '');
      form._membrosApresentadores = null;
    }
  }

  function montarTiposPessoaPrincipal(select, tipos) {
    var lista = Array.isArray(tipos) ? tipos : [];
    select.innerHTML = '<option value="">Selecione</option>' + lista.map(function montar(tipo) {
      return '<option value="' + ui.escaparHtml(tipo) + '">' + ui.escaparHtml(tipo) + '</option>';
    }).join('');
    if (lista.length === 1) select.value = lista[0];
    select.required = lista.length > 1;
  }

  function ehModeloApresentacaoMembro(modelo) {
    return !!modelo && String(modelo.subtipoAtividade || '').toUpperCase() === 'APRESENTACAO_MEMBRO';
  }

  function carregarMembrosApresentadores(form, modelo, forceRefresh) {
    var reqSeq = (form._membrosReqSeq || 0) + 1;
    form._membrosReqSeq = reqSeq;
    var select = form.querySelector('[data-modelo-membro-select]');
    var status = form.querySelector('[data-modelo-membro-status]');
    var referencia = form.elements.dataAtividade.value || '';
    var cycleId = form.elements.cycleId ? String(form.elements.cycleId.value || '').trim() : '';
    var cacheKey = modelo.idConfig + '|' + (cycleId || 'AUTO') + '|' + (referencia || 'ATUAL');
    var isCurrent = function () {
      var curRef = form.elements.dataAtividade ? (form.elements.dataAtividade.value || '') : '';
      var curCycle = form.elements.cycleId ? String(form.elements.cycleId.value || '').trim() : '';
      return form._membrosReqSeq === reqSeq && curRef === referencia && curCycle === cycleId;
    };
    if (!forceRefresh && membrosApresentadoresCache[cacheKey]) {
      aplicarMembrosApresentadoresNoFormulario(form, membrosApresentadoresCache[cacheKey]);
      select.disabled = false;
      return Promise.resolve(membrosApresentadoresCache[cacheKey]);
    }

    form._membrosApresentadores = [];
    preencherMembroApresentadorSelecionado(form, '');
    select.disabled = true;
    select.innerHTML = '<option value="">Carregando membros...</option>';
    status.textContent = '';
    return api.apiGet('/atividades/modelo/membros-apresentadores', Object.assign({
      idConfig: modelo.idConfig,
      referencia: referencia
    }, cycleId ? { cycleId: cycleId } : {})).then(function tratar(resposta) {
      if (!resposta.ok) throw criarErroAtividade(resposta);
      var membros = resposta.data && Array.isArray(resposta.data.membros) ? resposta.data.membros : [];
      membrosApresentadoresCache[cacheKey] = membros;
      if (!isCurrent()) return membros;
      aplicarMembrosApresentadoresNoFormulario(form, membros);
      return membros;
    }).catch(function falhar(erro) {
      if (isCurrent()) {
        select.innerHTML = '<option value="">Nao foi possivel carregar os membros</option>';
        status.textContent = erro.message || 'Falha ao carregar membros apresentadores.';
      }
      throw erro;
    }).finally(function finalizar() {
      if (isCurrent()) {
        select.disabled = false;
      }
    });
  }

  function aplicarMembrosApresentadoresNoFormulario(form, membros) {
    var select = form.querySelector('[data-modelo-membro-select]');
    var status = form.querySelector('[data-modelo-membro-status]');
    form._membrosApresentadores = membros || [];
    preencherMembroApresentadorSelecionado(form, '');
    select.innerHTML = '<option value="">Selecione o membro apresentador</option>' +
      (membros || []).map(function montar(member) {
        var suffix = member.elegivelApresentacao
          ? ''
          : ' - ' + (member.situacaoApresentacaoNoCicloRotulo ||
            ('ja agendado no ciclo ' + (member.idCiclo || 'GEAPA')));
        var dsRoot = typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : null;
        return '<option value="' + ui.escaparHtml(member.idPessoa) + '"' +
          (member.elegivelApresentacao ? '' : ' disabled') + '>' +
          ui.escaparHtml((dsRoot && dsRoot.PortalDesign && typeof dsRoot.PortalDesign.adminOptionLabel === 'function'
            ? dsRoot.PortalDesign.adminOptionLabel(member.nomeExibicao, member.institutionalCode)
            : member.nomeExibicao + (member.institutionalCode ? ' · ' + member.institutionalCode : '')) + suffix) +
          '</option>';
      }).join('');
    select.required = true;
    var totalElegiveis = (membros || []).filter(function(member) {
      return member.elegivelApresentacao === true;
    }).length;
    status.textContent = totalElegiveis
      ? 'Selecione pelo nome completo e código GEAPA.'
      : 'Nenhum membro elegivel foi encontrado para o ciclo.';
    select.onchange = function selecionar() {
      preencherMembroApresentadorSelecionado(form, select.value);
    };
  }

  function preencherMembroApresentadorSelecionado(form, idPessoa) {
    var member = (form._membrosApresentadores || []).find(function encontrar(item) {
      return item.idPessoa === idPessoa;
    }) || {};
    form.elements.idPessoaPrincipal.value = member.idPessoa || '';
    form.elements.nomePessoaPrincipalPublico.value = member.nomeExibicao || '';
    form.elements.rgaPessoaPrincipal.value = member.rga || '';
    form.elements.emailPessoaPrincipal.value = member.email || '';
    form.elements.tipoPessoaPrincipal.value = member.idPessoa ? 'MEMBRO' : '';
    form.elements.papelPessoaPrincipal.value = member.idPessoa ? 'APRESENTADOR' : '';
  }

  function montarPainelPadroesModelo(modelo) {
    var arquivos = (modelo.tiposArquivoMaterialPermitidos || []).join(', ') || 'Nao informado';
    return [
      '<div class="activity-detail-section">',
      '<h4>Padroes aplicados</h4>',
      '<dl class="activity-detail-grid">',
      montarFato('Tipo / subtipo', [modelo.tipoAtividade, modelo.subtipoAtividade].filter(Boolean).join(' / ')),
      montarFato('Conta presenca', rotuloSimNao(modelo.contaPresencaPadrao)),
      montarFato('Conta falta', rotuloSimNao(modelo.contaFaltaPadrao)),
      montarFato('Gera certificado', rotuloSimNao(modelo.geraCertificadoPadrao)),
      montarFato('Permite justificativa', rotuloSimNao(modelo.permiteJustificativa)),
      montarFato('Carga horaria padrao', modelo.cargaHorariaPadrao || 'Calculada pelo horario'),
      montarFato('Exige eixo no agendamento', rotuloSimNao(modelo.exigeEixoTematico)),
      montarFato('Exige pessoa principal', rotuloSimNao(modelo.exigePessoaPrincipal)),
      montarFato('Papel principal', modelo.papelPadraoPessoaPrincipal || 'Nao aplicavel'),
      montarFato('Exige material no agendamento', rotuloSimNao(modelo.exigeMaterialPadrao)),
      montarFato('Titulo/eixo posterior', rotuloSimNao(modelo.tituloEixoPosterior)),
      montarFato('Material posterior', rotuloSimNao(modelo.materialPosterior)),
      montarFato('Arquivos permitidos', arquivos),
      montarFato('Limite do material', modelo.tamanhoMaxMaterialMb ? modelo.tamanhoMaxMaterialMb + ' MB' : 'Nao informado'),
      montarFato('Publicacao inicial', modelo.statusPublicacaoPortalPadrao || 'RASCUNHO'),
      montarFato('Visibilidade inicial', modelo.visibilidadePortalPadrao || 'DIRETORIA'),
      '</dl>',
      '</div>'
    ].join('');
  }

  function rotuloSimNao(value) {
    return value === true ? 'Sim' : 'Nao';
  }

  function salvarNovaAtividade(form) {
    var payload;
    var fieldErrors;
    var toastId;

    if (isCriandoAtividade) {
      return;
    }

    ui.limparErrosCampos(form);
    removerFeedbackErroModalAtividade();
    payload = montarPayloadCriarAtividade(form);
    fieldErrors = validarPayloadCriarAtividade(payload, obterModeloCriacaoPorId(payload.idConfig));

    if (Object.keys(fieldErrors).length) {
      mostrarErroModalAtividade(
        'Nao foi possivel concluir a acao. Verifique os campos destacados.',
        form,
        fieldErrors
      );
      ui.mostrarToast({
        type: 'error',
        message: 'Nao foi possivel concluir a acao. Verifique os campos destacados.'
      });
      return;
    }

    isCriandoAtividade = true;
    alternarFormularioAtividadeOcupado(form, true);
    toastId = ui.mostrarToast({
      type: 'pending',
      title: 'Criando atividade',
      message: 'Validando os dados com o backend...',
      persistent: true
    });
    ui.mostrarLoading('Validando atividade...');

    api.apiPost('/atividades/modelo/validar', {
      payload: JSON.stringify(payload)
    }).then(function tratarPrevia(resposta) {
      if (!resposta.ok) {
        throw criarErroAtividade(resposta);
      }

      var dadosPrevia = resposta.data || {};
      // Creating a reversible draft still uses the canonical validation and seal.

      ui.atualizarMensagemLoading('Criando atividade...');
      ui.atualizarToast(toastId, {
        type: 'pending',
        title: 'Criando atividade',
        message: 'A atividade esta sendo criada como rascunho.',
        persistent: true
      });
      return api.apiPost('/atividades/modelo/criar', {
        payload: JSON.stringify(Object.assign({}, payload, {
          dryRun: false,
          confirmacaoToken: dadosPrevia.confirmacaoToken || ''
        }))
      });
    }).then(function tratarCriacao(resposta) {
      if (!resposta.ok) {
        throw criarErroAtividade(resposta);
      }

      fecharModal();
      invalidarCacheAtividades();
      recarregarAtividadesAposCriacao();
      mostrarStatusCriacaoAtividade(resposta);
      ui.atualizarToast(toastId, {
        type: 'success',
        title: 'Atividade criada',
        message: 'Atividade criada com sucesso como rascunho.'
      });
    }).catch(function falhar(erro) {
      var mensagemErro;

      if (erro.cancelado) {
        ui.atualizarToast(toastId, {
          type: 'info',
          message: 'Criacao cancelada. Nenhuma atividade foi gravada.'
        });
        return;
      }

      mensagemErro = ui.obterMensagemErroAmigavel({
        message: erro.message,
        fieldErrors: erro.fieldErrors || {}
      }, 'Nao foi possivel criar a atividade. Tente novamente.');
      mostrarErroModalAtividade(
        mensagemErro,
        form,
        erro.fieldErrors || {}
      );
      ui.atualizarToast(toastId, {
        type: 'error',
        title: 'Atividade nao criada',
        message: mensagemErro
      });
    }).finally(function finalizar() {
      isCriandoAtividade = false;
      alternarFormularioAtividadeOcupado(form, false);
      ui.ocultarLoading();
    });
  }

  function montarPayloadCriarAtividade(form) {
    var dados = new FormData(form);
    var atividade = {
      tituloPublico: obterValorFormulario(dados, 'tituloPublico'),
      dataAtividade: obterValorFormulario(dados, 'dataAtividade'),
      horarioInicio: normalizarHorarioFormulario(obterValorFormulario(dados, 'horarioInicio')),
      horarioFim: normalizarHorarioFormulario(obterValorFormulario(dados, 'horarioFim')),
      formato: obterValorFormulario(dados, 'formato'),
      local: obterValorFormulario(dados, 'local')
    };
    var opcionais = [
      'cycleId','academicSemesterId','attendancePolicyId',
      'descricaoPublica',
      'descricaoInterna',
      'eixoTematicoPrincipal',
      'eixoTematicoSecundario',
      'idPessoaPrincipal',
      'nomePessoaPrincipalPublico',
      'rgaPessoaPrincipal',
      'emailPessoaPrincipal',
      'tipoPessoaPrincipal',
      'papelPessoaPrincipal',
      'instituicaoPessoaPrincipal',
      'responsavelInterno',
      'responsavelEmail',
      'publicoAlvo',
      'observacoes'
    ];

    opcionais.forEach(function copiar(campo) {
      var valor = obterValorFormulario(dados, campo);

      if (valor) {
        atividade[campo] = valor;
      }
    });

    return {
      idConfig: obterValorFormulario(dados, 'idConfig'),
      dryRun: true,
      atividade: atividade
    };
  }

  function validarPayloadCriarAtividade(payload, modelo) {
    var erros = {};
    var atividade = payload.atividade || {};
    var inicio = converterHorarioMinutos(atividade.horarioInicio);
    var fim = converterHorarioMinutos(atividade.horarioFim);

    if (!payload.idConfig || !modelo) erros.idConfig = 'Selecione um modelo homologado.';

    [
      ['dataAtividade', 'Informe a data da atividade.'],
      ['horarioInicio', 'Informe o horario de inicio.'],
      ['horarioFim', 'Informe o horario de fim.'],
      ['formato', 'Informe o formato.'],
      ['local', 'Informe o local.']
    ].forEach(function validar(item) {
      if (!atividade[item[0]]) {
        erros[item[0]] = item[1];
      }
    });

    if (inicio >= 0 && fim >= 0 && fim <= inicio) {
      erros.horarioFim = 'O horario de fim deve ser posterior ao inicio.';
    }

    var isMemberPresentation = ehModeloApresentacaoMembro(modelo);
    if (modelo && !isMemberPresentation && modelo.exigeTituloPublico && !atividade.tituloPublico) erros.tituloPublico = 'Informe o titulo publico.';
    if (modelo && !isMemberPresentation && modelo.exigeEixoTematico && !atividade.eixoTematicoPrincipal) erros.eixoTematicoPrincipal = 'Informe o eixo tematico principal.';
    var eixosOficiais = eixosCriacaoAtividadeCache.map(function mapear(eixo) { return eixo.valor; });
    if (!isMemberPresentation && atividade.eixoTematicoPrincipal && eixosOficiais.indexOf(atividade.eixoTematicoPrincipal) < 0) {
      erros.eixoTematicoPrincipal = 'Selecione um eixo tematico oficial.';
    }
    if (!isMemberPresentation && atividade.eixoTematicoSecundario && eixosOficiais.indexOf(atividade.eixoTematicoSecundario) < 0) {
      erros.eixoTematicoSecundario = 'Selecione um eixo tematico oficial.';
    }
    if (!isMemberPresentation && atividade.eixoTematicoPrincipal &&
        atividade.eixoTematicoPrincipal === atividade.eixoTematicoSecundario) {
      erros.eixoTematicoSecundario = 'O eixo secundario deve ser diferente do principal.';
    }
    if (isMemberPresentation && !atividade.idPessoaPrincipal) {
      erros.idPessoaPrincipal = 'Selecione o membro apresentador.';
    } else if (modelo && modelo.exigePessoaPrincipal && !atividade.idPessoaPrincipal && !atividade.nomePessoaPrincipalPublico) {
      erros.nomePessoaPrincipalPublico = 'Informe a pessoa principal.';
    }
    if (modelo && modelo.exigeEmailPessoaPrincipal && !atividade.emailPessoaPrincipal) erros.emailPessoaPrincipal = 'Informe o e-mail da pessoa principal.';
    if (modelo && modelo.exigeInstituicaoPessoaPrincipal && !atividade.instituicaoPessoaPrincipal) {
      erros.instituicaoPessoaPrincipal = 'Informe a instituicao da pessoa principal.';
    }

    return erros;
  }

  function criarErroAtividade(resposta) {
    var feedback = ui.normalizarFeedbackResposta(resposta, {
      fallbackMessage: 'Nao foi possivel criar a atividade.'
    });
    var erro = new Error(ui.obterMensagemErroAmigavel(
      feedback,
      'Nao foi possivel criar a atividade. Tente novamente.'
    ));
    var fieldErrors = feedback.fieldErrors;
    erro.cancelado = resposta.cancelado === true;
    erro.fieldErrors = fieldErrors;
    erro.warnings = feedback.warnings;
    erro.nextActions = feedback.nextActions;
    return erro;
  }

  function montarMensagemConfirmacaoCriarAtividade(preview) {
    return [
      'Criar atividade como rascunho visivel apenas para Diretoria?',
      '',
      'ID previsto: ' + (preview.idAtividade || 'gerado pelo backend'),
      'Titulo: ' + (preview.tituloPublico || 'nao informado'),
      'Data: ' + (preview.dataAtividade || 'nao informada'),
      'Ciclo: ' + (preview.cycleLabel || preview.cycleId || 'Conferir contexto'),
      'Semestre letivo: ' + (preview.academicSemesterLabel || 'Semestre não definido'),
      'Horario: ' + [preview.horarioInicio, preview.horarioFim].filter(Boolean).join(' as '),
      'Status: ' + (preview.statusOperacional || 'PLANEJADA') + ' / ' + (preview.statusPublicacaoPortal || 'RASCUNHO')
    ].join('\n');
  }

  function mostrarStatusCriacaoAtividade(resposta) {
    var feedback = ui.normalizarFeedbackResposta(resposta);
    var atividade = obterAtividadeCriadaResposta(feedback.data);
    var idAtividade = atividade.idAtividade || atividade.ID_ATIVIDADE || '';
    var detalhes = [];

    if (idAtividade) detalhes.push('ID da atividade: ' + idAtividade);
    detalhes.push('Status operacional: ' + (atividade.statusOperacional || atividade.STATUS_OPERACIONAL || 'PLANEJADA'));
    detalhes.push('Publicacao no portal: ' + (atividade.statusPublicacaoPortal || atividade.STATUS_PUBLICACAO_PORTAL || 'RASCUNHO'));
    detalhes.push('Visibilidade: ' + (atividade.visibilidadePortal || atividade.VISIBILIDADE_PORTAL || 'DIRETORIA'));
    if (feedback.message && feedback.message !== 'Atividade criada com sucesso como rascunho.') {
      detalhes.push(feedback.message);
    }
    feedback.warnings.forEach(function adicionar(aviso) {
      detalhes.push(typeof aviso === 'string' ? aviso : (aviso.message || aviso.mensagem || ''));
    });

    if (navigation && typeof navigation.getRotaAtual === 'function' && navigation.getRotaAtual() === 'admin-atividades') {
      document.dispatchEvent(new CustomEvent('portal:atividade-criada', {
        detail: {
          atividade: atividade,
          resposta: resposta,
          avisos: feedback.warnings || []
        }
      }));
      return;
    }

    ui.mostrarMensagemPersistente('#atividades-feedback', {
      type: feedback.warnings.length ? 'warning' : 'success',
      title: 'Atividade criada',
      message: 'Atividade criada com sucesso como rascunho.',
      details: detalhes.filter(Boolean),
      actions: [
        idAtividade ? {
          label: 'Abrir atividade',
          attributes: { 'data-feedback-open-activity': idAtividade }
        } : null,
        {
          label: 'Criar outra',
          className: 'secondary-button compact-button',
          attributes: { 'data-feedback-create-activity': 'true' }
        }
      ].filter(Boolean)
    });
  }

  function obterAtividadeCriadaResposta(data) {
    var dados = data || {};
    return dados.atividade || dados.atividadeCriada || dados.atividadePreview || dados;
  }

  function alternarFormularioAtividadeOcupado(form, ocupado) {
    Array.prototype.forEach.call(form.elements || [], function alternar(campo) {
      campo.disabled = ocupado;
    });
  }

  function obterValorFormulario(dados, campo) {
    return String(dados.get(campo) || '').trim();
  }

  function normalizarHorarioFormulario(valor) {
    return String(valor || '').trim().replace(':', 'h');
  }

  function converterHorarioMinutos(valor) {
    var partes = String(valor || '').trim().replace('h', ':').split(':');
    var horas = Number(partes[0]);
    var minutos = Number(partes[1]);

    if (!Number.isFinite(horas) || !Number.isFinite(minutos)) {
      return -1;
    }

    return horas * 60 + minutos;
  }

  function abrirModalJustificativaPrevia(idAtividade) {
    var atividade = atividadesResumoCache[idAtividade] || {};
    var modal = document.getElementById('atividade-modal');
    var conteudo = document.getElementById('atividade-modal-content');

    if (!idAtividade || !modal || !conteudo) {
      return;
    }

    definirTituloModal('Justificar ausencia futura');
    conteudo.innerHTML = '<p class="empty-state readonly-skeleton">Carregando configuracao de justificativas...</p>';
    modal.hidden = false;
    document.body.classList.add('modal-open');

    carregarJustificativasConfig()
      .then(function renderizar(config) {
        renderizarModalJustificativaPrevia(idAtividade, atividade, config);
      })
      .catch(function renderizarFallback() {
        renderizarModalJustificativaPrevia(idAtividade, atividade, normalizarJustificativasConfig({}));
      });
  }

  function renderizarModalJustificativaPrevia(idAtividade, atividade, config) {
    var conteudo = document.getElementById('atividade-modal-content');

    if (!conteudo) {
      return;
    }

    conteudo.innerHTML = [
      '<p class="eyebrow">Justificativa previa</p>',
      '<h3>' + ui.escaparHtml(atividade.tituloPublico || 'Atividade') + '</h3>',
      '<p class="section-note">' + ui.escaparHtml(montarDescricaoAtividadeJustificativaPrevia(atividade)) + '</p>',
      atividade.mensagemJustificativaPrevia
        ? '<p class="status-message">' + ui.escaparHtml(atividade.mensagemJustificativaPrevia) + '</p>'
        : '',
      '<form class="readonly-form" data-activity-form="justificativa-previa">',
      '<input type="hidden" name="idAtividade" value="' + ui.escaparHtml(idAtividade) + '">',
      '<input type="hidden" name="idRegistroPresenca" value="">',
      '<p class="simulation-warning">Voce esta enviando uma justificativa antes da atividade. Ela sera registrada como justificativa previa e sera analisada pela Diretoria/Secretaria caso a falta seja confirmada na chamada.</p>',
      montarCampoMotivoJustificativa(config, ''),
      '<label>Descricao da justificativa',
      '<textarea name="descricaoJustificativa" rows="5" required></textarea>',
      '</label>',
      '<label>Possui documento comprobatorio?',
      '<select name="possuiDocumentoComprobatorio">',
      '<option value="NAO">Nao</option>',
      '<option value="SIM">Sim</option>',
      '</select>',
      '</label>',
      montarCamposDocumentoJustificativa(config, {}),
      '<label>Observacoes',
      '<textarea name="observacoes" rows="3"></textarea>',
      '</label>',
      '<div class="presentation-card-actions">',
      '<button type="submit">Enviar justificativa previa</button>',
      '<button class="secondary-button" type="button" data-activity-modal-close>Cancelar</button>',
      '</div>',
      '</form>'
    ].join('');
  }

  function carregarJustificativasConfig() {
    if (justificativasConfig && justificativasConfigExpiraEm > Date.now()) {
      return Promise.resolve(justificativasConfig);
    }

    if (justificativasConfigPromise) {
      return justificativasConfigPromise;
    }

    justificativasConfigPromise = api.apiGet('/v2/justificativas/config', {})
      .then(function tratar(resposta) {
        if (!resposta.ok) {
          throw new Error(resposta.message || 'Nao foi possivel carregar configuracao de justificativas.');
        }

        justificativasConfig = normalizarJustificativasConfig(resposta.data || {});
        justificativasConfigExpiraEm = Date.now() + JUSTIFICATIVAS_CONFIG_TTL_MS;
        return justificativasConfig;
      })
      .finally(function limpar() {
        justificativasConfigPromise = null;
      });

    return justificativasConfigPromise;
  }

  function normalizarJustificativasConfig(config) {
    var dados = config || {};

    return {
      motivos: obterMotivosJustificativa(dados),
      upload: Object.assign({}, JUSTIFICATIVA_UPLOAD_PADRAO, dados.upload || dados.regrasUpload || {}),
      regras: Object.assign({
        descricaoMinimaOutro: 20,
        permiteLinkDocumento: true,
        permiteUploadDocumento: true
      }, dados.regras || {})
    };
  }

  function obterMotivosJustificativa(config) {
    var motivos = (config && Array.isArray(config.motivos) && config.motivos.length)
      ? config.motivos
      : MOTIVOS_JUSTIFICATIVA_PADRAO;

    return motivos.map(function normalizar(motivo) {
      if (typeof motivo === 'string') {
        return {
          valor: motivo,
          rotulo: motivo
        };
      }

      return {
        valor: String((motivo || {}).valor || (motivo || {}).codigo || (motivo || {}).rotulo || '').trim(),
        rotulo: String((motivo || {}).rotulo || (motivo || {}).label || (motivo || {}).valor || (motivo || {}).codigo || '').trim()
      };
    }).filter(function filtrar(motivo) {
      return motivo.valor;
    });
  }

  function montarCampoMotivoJustificativa(config, valorAtual) {
    var motivos = obterMotivosJustificativa(config);

    return [
      '<label>Motivo',
      '<select name="motivoDeclarado" required>',
      '<option value="">Selecionar</option>',
      motivos.map(function montar(motivo) {
        var selecionado = motivo.valor === valorAtual ? ' selected' : '';
        return '<option value="' + ui.escaparHtml(motivo.valor) + '"' + selecionado + '>' + ui.escaparHtml(motivo.rotulo || motivo.valor) + '</option>';
      }).join(''),
      '</select>',
      '</label>'
    ].join('');
  }

  function montarCamposDocumentoJustificativa(config, item) {
    var upload = obterUploadJustificativa(config);
    var formatos = obterFormatosJustificativa(upload);
    var limiteMb = Math.round((upload.tamanhoMaximoBytes || JUSTIFICATIVA_UPLOAD_PADRAO.tamanhoMaximoBytes) / 1024 / 1024);
    var accept = formatos.map(function montar(extensao) {
      return '.' + extensao.toLowerCase();
    }).join(',');

    return [
      '<label>Arquivo comprobatorio',
      '<input name="arquivoDocumentoComprobatorio" type="file" accept="' + ui.escaparHtml(accept) + '">',
      '</label>',
      '<label>Link do documento',
      '<input name="linkDocumentoComprobatorio" type="url" value="' + ui.escaparHtml((item || {}).linkDocumentoComprobatorio || '') + '">',
      '</label>',
      '<p class="muted-inline">Formatos aceitos: ' + ui.escaparHtml(formatos.join(', ')) + '. Limite: ' + ui.escaparHtml(limiteMb) + ' MB. Use arquivo ou link quando houver comprovante.</p>'
    ].join('');
  }

  function obterUploadJustificativa(config) {
    return Object.assign({}, JUSTIFICATIVA_UPLOAD_PADRAO, (config || {}).upload || {});
  }

  function obterFormatosJustificativa(upload) {
    var formatos = Array.isArray((upload || {}).formatosAceitos)
      ? upload.formatosAceitos
      : JUSTIFICATIVA_UPLOAD_PADRAO.formatosAceitos;

    return formatos.map(function normalizar(formato) {
      return String(formato || '').replace(/^\./, '').toUpperCase();
    }).filter(Boolean);
  }

  function montarDescricaoAtividadeJustificativaPrevia(atividade) {
    var partes = [
      ui.formatarData(atividade.dataAtividade),
      montarMetaAtividade(atividade)
    ].filter(Boolean);

    return partes.length ? partes.join(' - ') : 'Atividade futura';
  }

  function arquivoJustificativaPermitido(arquivo, config) {
    var upload = obterUploadJustificativa(config);
    var nome = String((arquivo && arquivo.name) || '').toLowerCase();
    var tipo = String((arquivo && arquivo.type) || '').toLowerCase();
    var formatos = obterFormatosJustificativa(upload).map(function minusculo(formato) {
      return formato.toLowerCase();
    });
    var mimeTypes = Array.isArray(upload.mimeTypesAceitos) && upload.mimeTypesAceitos.length
      ? upload.mimeTypesAceitos.map(function minusculo(mime) {
        return String(mime || '').toLowerCase();
      })
      : JUSTIFICATIVA_UPLOAD_PADRAO.mimeTypesAceitos;
    var limite = Number(upload.tamanhoMaximoBytes || JUSTIFICATIVA_UPLOAD_PADRAO.tamanhoMaximoBytes);
    var extensaoOk = formatos.some(function comparar(formato) {
      return nome.endsWith('.' + formato);
    });
    var mimeOk = !tipo || tipo === 'application/octet-stream' || mimeTypes.indexOf(tipo) >= 0;

    return arquivo && arquivo.name && arquivo.size <= limite && extensaoOk && mimeOk;
  }

  function montarPayloadDocumentoJustificativa(arquivo) {
    if (!arquivo || !arquivo.name) {
      return Promise.resolve(null);
    }

    ui.mostrarLoading('Lendo comprovante...');
    return lerArquivoBase64(arquivo).then(function montar(conteudoBase64) {
      return {
        nomeArquivo: arquivo.name,
        mimeType: arquivo.type || inferirMimeJustificativa(arquivo.name),
        conteudoBase64: conteudoBase64
      };
    });
  }

  function lerArquivoBase64(arquivo) {
    return new Promise(function criar(resolve, reject) {
      var leitor = new FileReader();

      leitor.onload = function aoCarregar() {
        resolve(String(leitor.result || '').split(',').pop() || '');
      };
      leitor.onerror = function aoErro() {
        reject(new Error('Nao foi possivel ler o arquivo.'));
      };
      leitor.readAsDataURL(arquivo);
    });
  }

  function inferirMimeJustificativa(nomeArquivo) {
    var nome = String(nomeArquivo || '').toLowerCase();

    if (nome.endsWith('.pdf')) {
      return 'application/pdf';
    }
    if (nome.endsWith('.jpg') || nome.endsWith('.jpeg')) {
      return 'image/jpeg';
    }
    if (nome.endsWith('.png')) {
      return 'image/png';
    }
    if (nome.endsWith('.docx')) {
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    }
    if (nome.endsWith('.doc')) {
      return 'application/msword';
    }

    return '';
  }

  function obterDescricaoMinimaOutro(config) {
    var regras = (config || {}).regras || {};
    var minimo = Number(regras.descricaoMinimaOutro || 20);

    return Number.isFinite(minimo) && minimo > 0 ? minimo : 20;
  }

  function salvarJustificativaPrevia(form) {
    var dados = new FormData(form);
    var possuiDocumento = dados.get('possuiDocumentoComprobatorio') || 'NAO';
    var linkDocumento = String(dados.get('linkDocumentoComprobatorio') || '').trim();
    var motivo = String(dados.get('motivoDeclarado') || '').trim();
    var descricao = String(dados.get('descricaoJustificativa') || '').trim();
    var arquivo = dados.get('arquivoDocumentoComprobatorio');
    var config = justificativasConfig || normalizarJustificativasConfig({});

    if (motivo === 'OUTRO' && descricao.length < obterDescricaoMinimaOutro(config)) {
      mostrarErroModalAtividade('Descreva melhor o motivo quando selecionar Outro.');
      return;
    }

    if (possuiDocumento === 'SIM' && (!arquivo || !arquivo.name) && !linkDocumento) {
      mostrarErroModalAtividade('Anexe um arquivo ou informe o link do documento comprobatorio.');
      return;
    }

    if (arquivo && arquivo.name && !arquivoJustificativaPermitido(arquivo, config)) {
      mostrarErroModalAtividade('Formato ou tamanho do comprovante nao permitido.');
      return;
    }

    definirFormularioAtividadeEnviando(form, true);
    montarPayloadDocumentoJustificativa(arquivo, config)
      .then(function enviar(documentoComprobatorio) {
        var payload = {
        idAtividade: dados.get('idAtividade'),
        idRegistroPresenca: '',
          motivoDeclarado: motivo,
          descricaoJustificativa: descricao,
        possuiDocumentoComprobatorio: possuiDocumento,
        linkDocumentoComprobatorio: linkDocumento,
        confirmouCienciaForaPrazo: false,
        observacoes: dados.get('observacoes')
        };

        if (documentoComprobatorio) {
          payload.documentoComprobatorio = documentoComprobatorio;
        }

        ui.mostrarLoading('Enviando justificativa previa...');
        return api.apiPost('/v2/justificativas/enviar', {
          payload: JSON.stringify(payload)
        });
      })
      .then(function tratar(resposta) {
        var feedback = ui.normalizarFeedbackResposta(resposta);
        if (!feedback.ok) {
          throw new Error(feedback.message || 'Nao foi possivel enviar a justificativa previa.');
        }

        ui.mostrarToast({
          type: feedback.warnings.length ? 'warning' : 'success',
          title: 'Justificativa registrada',
          message: feedback.warnings.length
            ? (feedback.warnings[0].message || feedback.warnings[0].mensagem || feedback.message)
            : (feedback.message || 'Justificativa previa recebida e registrada.')
        });
        fecharModal();
        invalidarCacheAtividades();
        notificarJustificativasAtualizadas();
        recarregarAtividadesAposJustificativa();
      })
      .catch(function falhar(erro) {
        mostrarErroModalAtividade(erro.message || 'Erro controlado ao enviar justificativa previa.');
      })
      .finally(function finalizar() {
        definirFormularioAtividadeEnviando(form, false);
        ui.ocultarLoading();
      });
  }

  function renderizarLoadingLocal(container, mensagem) {
    if (!container) {
      return;
    }

    if (ui.montarLoadingLocal) {
      container.innerHTML = ui.montarLoadingLocal(mensagem);
      if (ui.hidratarLoadersLocais) {
        ui.hidratarLoadersLocais(container);
      }
      return;
    }

    container.innerHTML = '<p class="empty-state">' + ui.escaparHtml(mensagem || 'Carregando...') + '</p>';
  }

  function definirFormularioAtividadeEnviando(form, enviando) {
    if (!form) return;
    Array.prototype.forEach.call(form.querySelectorAll('button[type="submit"]'), function atualizar(botao) {
      if (enviando) {
        if (!botao.hasAttribute('data-texto-original')) botao.setAttribute('data-texto-original', botao.textContent || 'Enviar');
        botao.disabled = true;
        botao.textContent = 'Enviando...';
      } else {
        botao.disabled = false;
        botao.textContent = botao.getAttribute('data-texto-original') || 'Enviar';
        botao.removeAttribute('data-texto-original');
      }
    });
  }

  function recarregarAtividadesAposJustificativa() {
    var lista = document.getElementById('atividades-lista');
    var status = document.getElementById('atividades-status');

    if (lista && status) {
      carregarAtividadesComLista(lista, status, obterModoAtividadesAtual());
    }
  }

  function notificarJustificativasAtualizadas() {
    try {
      document.dispatchEvent(new CustomEvent('portal:justificativas-atualizadas'));
    } catch (erro) {
      // O evento e apenas uma otimizacao para invalidar caches da aba Meu vinculo.
    }
  }

  function mostrarErroModalAtividade(mensagem, form, fieldErrors) {
    var conteudo = document.getElementById('atividade-modal-content');
    var alerta = conteudo ? conteudo.querySelector('[data-activity-modal-error]') : null;

    if (!conteudo) {
      return;
    }

    if (!alerta) {
      alerta = document.createElement('div');
      alerta.setAttribute('data-activity-modal-error', 'true');
      conteudo.insertBefore(alerta, conteudo.firstChild);
    }

    ui.mostrarMensagemPersistente(alerta, {
      type: 'error',
      title: 'Revise os dados',
      message: mensagem
    });
    ui.aplicarErrosCampos(form, fieldErrors || {});
  }

  function removerFeedbackErroModalAtividade() {
    var alerta = document.querySelector('[data-activity-modal-error]');

    if (alerta) {
      alerta.remove();
    }
  }

  function carregarDetalheAtividade(idAtividade) {
    var inicio = obterTempoAtual();
    var cache = obterDetalheAtividadeCacheValido(idAtividade);
    var detalheCache = cache.detalhe;
    var resumo = atividadesResumoCache[idAtividade];

    definirTituloModal('Detalhes da atividade');

    if (detalheCache && detalheCache.documentosConsultados === true) {
      abrirModal(detalheCache);
      registrarPerfAtividades('atividades.detalhe.' + (cache.origem || 'cache_memoria'), inicio, {
        idAtividade: idAtividade,
        payloadBytes: estimarPayloadBytes(detalheCache),
        origemCache: cache.origem || 'cache_memoria'
      });
      return;
    }

    if (chamadaOperacionalAtiva()) {
      abrirModal({
        idAtividade: idAtividade,
        tituloPublico: 'Detalhes temporariamente adiados',
        descricaoPublica: 'A chamada operacional esta em andamento. Aguarde a chamada carregar ou salvar para buscar detalhes da atividade.'
      });
      registrarPerfAtividades('atividades.detalhe.fallback_skip_chamada_ativa', inicio, {
        idAtividade: idAtividade
      });
      return;
    }

    abrirModalCarregando(idAtividade, resumo);

    carregarDetalheAtividadeBackend(idAtividade, 'fallback')
      .then(function tratarResultado(resultado) {
        var resposta = resultado.resposta;

        abrirModal(resultado.detalhe);

        if (resultado.reutilizada) {
          return;
        }

        registrarPerfAtividades('atividades.detalhe.fallback_backend', inicio, mesclarMetaPerfAtividades(resposta, {
          idAtividade: idAtividade,
          payloadBytes: estimarPayloadBytes(resultado.detalhe),
          origemCache: 'backend'
        }));
      }).catch(function tratarErro(erro) {
        abrirModal({
          idAtividade: idAtividade,
          tituloPublico: 'Erro ao carregar atividade',
          descricaoPublica: erro.message
        });
      });
  }

  document.addEventListener('portal:open-attendance',event=>{var id=event.detail?.idAtividade;if(typeof id==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(id))carregarChamadaAtividade(id,event.detail?.readOnly===true);});
  function carregarChamadaAtividade(idAtividade, somenteLeitura) {
    var inicio = obterTempoAtual();

    isChamadaLoading = true;
    pausarPreloadsPorChamada('carregar_chamada');
    definirTituloModal(somenteLeitura ? 'Visualizar chamada' : 'Registrar chamada');
    abrirModal({
      idAtividade: idAtividade,
      tituloPublico: 'Carregando chamada',
      descricaoPublica: 'Buscando participantes aplicáveis no backend do Portal GEAPA...',
      carregando: true
    });

    api.apiGet('/atividades/chamada', {
      idAtividade: idAtividade,
      readOnly: somenteLeitura===true
    }).then(function tratarResposta(resposta) {
      if (!resposta.ok) {
        throw new Error(resposta.message || 'Não foi possível carregar a chamada.');
      }

      chamadaAtual = normalizarChamada(resposta.data);
      if(somenteLeitura){chamadaAtual.somenteLeitura=true;chamadaAtual.podeSalvar=false;chamadaAtual.podeFinalizar=false;chamadaAtual.podeReabrir=false;chamadaAtual.podeAjustarRegistro=false;}
      renderizarChamada(chamadaAtual);
      registrarPerfAtividades('atividades.chamada.carregada', inicio, mesclarMetaPerfAtividades(resposta, {
        idAtividade: idAtividade,
        totalParticipantes: chamadaAtual.participantes.length,
        payloadBytes: estimarPayloadBytes(resposta.data || {})
      }));
    }).catch(function tratarErro(erro) {
      definirTituloModal('Registrar chamada');
      abrirModal({
        idAtividade: idAtividade,
        tituloPublico: 'Erro ao carregar chamada',
        descricaoPublica: erro.message
      });
    }).then(function finalizarCarregamentoChamada() {
      isChamadaLoading = false;
      retomarPreloadsAposChamada();
    });
  }

  function normalizarChamada(dados) {
    var origem = dados || {};
    var atividade = origem.atividade || {};
    var participantes = Array.isArray(origem.participantes)
      ? origem.participantes
      : [];

    var listaBaseParticipantes = participantes.map(function prepararItem(participante, indice) {
      var idP = String(participante.idPessoa || participante.id || participante.ID_PESSOA || '').trim();
      var nomeBruto = String(participante.nome || 'Participante').trim();
      var pref = String(participante.preferredName || '').trim();
      var code = String(participante.institutionalCode || '').trim();
      return {
        id: idP || ('row-' + indice),
        name: nomeBruto,
        givenNames: participante.givenNames,
        familyNames: participante.familyNames,
        nickname: participante.nickname,
        socialName: participante.socialName,
        preferredName: pref,
        everydayName: participante.everydayName,
        institutionalCode: code
      };
    });
    var dsRoot = typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : null;
    var nomesCurtos = dsRoot && dsRoot.PortalDesign && typeof dsRoot.PortalDesign.disambiguateShortNames === 'function'
      ? dsRoot.PortalDesign.disambiguateShortNames(listaBaseParticipantes, { admin: true })
      : listaBaseParticipantes.map(function (x) {
          var directSocial = String(x.everydayName || x.socialName || x.nickname || '').trim();
          if (directSocial) return directSocial;
          if (dsRoot && dsRoot.PortalDesign && typeof dsRoot.PortalDesign.shortName === 'function') {
            return dsRoot.PortalDesign.shortName(x.name, x.preferredName) || x.name;
          }
          return String(x.preferredName || x.name || '').trim();
        });

    return {
      atividade: atividade,
      somenteLeitura: origem.somenteLeitura===true,
      origemChamada: origem.origemChamada||'',
      finalizacao: origem.finalizacao||null,
      participantes: participantes.map(function normalizarParticipante(participante, indice) {
        return {
          indice: indice,
          attendanceId: participante.attendanceId,
          attendanceRevision: participante.attendanceRevision,
          canonicalStatus: participante.canonicalStatus,
          tipoParticipante: String(participante.tipoParticipante || '').trim() || 'MEMBRO',
          idPessoa: String(participante.idPessoa || participante.id || participante.ID_PESSOA || '').trim(),
          institutionalCode: String(participante.institutionalCode || '').trim(),
          preferredName: String(participante.preferredName || '').trim(),
          rga: String(participante.rga || '').trim(),
          nome: String(participante.nome || 'Participante').trim(),
          nomeCotidiano: nomesCurtos[indice] || String(participante.nome || 'Participante').trim(),
          instituicao: String(participante.instituicao || '').trim(),
          statusPresenca: String(participante.statusPresenca || '').trim(),
          codigoPresenca: String(participante.codigoPresenca || '').trim(),
          observacoes: String(participante.observacoes || '').trim(),
          aplicavelNaData: participante.aplicavelNaData !== false,
          contaPresenca: participante.contaPresenca === true,
          contaFalta: participante.contaFalta === true,
          bloqueado: participante.bloqueado === true,
          motivoBloqueio: String(participante.motivoBloqueio || '').trim()
        };
      }),
      resumo: origem.resumo || {},
      podeAjustarRegistro: origem.podeAjustarRegistro === true,
      podeSalvar: origem.podeSalvar === true,
      podeFinalizar: origem.podeFinalizar === true,
      podeReconhecerRealizacaoNaChamada: origem.podeReconhecerRealizacaoNaChamada === true,
      activityRevisionParaRealizacao: origem.activityRevisionParaRealizacao || null,
      podeReabrir: origem.podeReabrir === true,
      autorizacaoExtraordinaria: origem.autorizacaoExtraordinaria === true,
      statusChamada: origem.statusChamada || 'RASCUNHO',
      statusChamadaRotulo: origem.statusChamadaRotulo || 'Chamada pendente',
      chamadaFinalizada: origem.chamadaFinalizada === true,
      statusChamadaAtualizadoEm: origem.statusChamadaAtualizadoEm || '',
      statusChamadaAtualizadoPor: origem.statusChamadaAtualizadoPor || '',
      statusOperacional: obterCampoTextoAtividade(origem, ['statusOperacional', 'statusAtividadeOperacional']),
      statusPublico: obterCampoTextoAtividade(origem, ['statusPublico']),
      rascunhoRestaurado: origem.rascunhoRestaurado === true,
      temRascunhoSalvo: origem.rascunhoRestaurado === true || origem.rascunhoSalvo === true || Boolean(origem.rascunhoSalvoEm),
      rascunhoSalvoEm: origem.rascunhoSalvoEm || '',
      rascunhoSalvoPor: origem.rascunhoSalvoPor || '',
      resumoSalvo: origem.resumoSalvo || {},
      performance: origem.performance || {},
      modo: origem.modo || 'DEV',
      ultimaAtualizacao: origem.ultimaAtualizacao || '',
      mensagemOperacao: ''
    };
  }

  function renderizarChamada(chamada) {
    var conteudo = document.getElementById('atividade-modal-content');
    var atividade = chamada.atividade || {};
    var participantesVisiveis = filtrarParticipantesChamada(chamada.participantes || []);

    definirTituloModal(chamada.chamadaFinalizada ? 'Visualizar chamada' : 'Registrar chamada');
    conteudo.innerHTML = [
      '<div class="attendance-shell">',
      '<p class="eyebrow">' + ui.escaparHtml(atividade.idAtividade || 'Atividade') + '</p>',
      '<h3>' + ui.escaparHtml(atividade.tituloPublico || 'Chamada') + '</h3>',
      '<p class="section-note">',
      ui.escaparHtml([
        ui.formatarData(atividade.dataAtividade),
        atividade.ciclo || (chamada.somenteLeitura ? 'Ciclo não definido' : ''),
        atividade.horarioCompleto,
        atividade.local,
        atividade.formato
      ].filter(Boolean).join(' · ')),
      '</p>',
      chamada.somenteLeitura?'<p class="section-note">Consulta dos registros preservados. Nenhuma alteração é realizada nesta tela.</p>':'',
      chamada.origemChamada?'<p class="section-note">Origem: '+ui.escaparHtml(chamada.origemChamada==='IMPORTADA'?'Chamada importada':'Registro canônico')+'</p>':'',
      chamada.finalizacao?'<p class="section-note">'+ui.escaparHtml(descreverFinalizacaoChamada(chamada.finalizacao))+'</p>':'',
      montarEstadoChamada(chamada),
      montarResumoChamada(chamada.somenteLeitura?chamada.resumo:calcularResumoChamada(chamada.participantes),chamada.somenteLeitura),
      montarFerramentasChamada(chamada),
      '<div class="attendance-list">',
      participantesVisiveis.length
        ? participantesVisiveis.map(montarParticipanteChamada).join('')
        : '<p class="empty-state">Nenhum participante atende ao filtro selecionado.</p>',
      '</div>',
      '<div class="attendance-footer">',
      '<p id="chamada-status" class="section-note" role="status" aria-live="polite">' + ui.escaparHtml(chamada.mensagemOperacao || '') + '</p>',
      !chamada.chamadaFinalizada && chamada.podeFinalizar && chamada.podeReconhecerRealizacaoNaChamada
        ? '<label class="attendance-joint-realization"><input type="checkbox" data-finalize-recognize-realization> Também confirmar que a atividade ocorreu (marcar como realizada)</label>'
        : '',
      '<div class="attendance-actions">',
      chamada.chamadaFinalizada && chamada.podeReabrir
        ? '<button class="secondary-button compact-button" type="button" data-reopen-attendance>Reabrir chamada</button>'
        : '',
      !chamada.chamadaFinalizada
        ? '<button class="secondary-button compact-button" type="button" data-save-attendance ' +
          (chamada.podeSalvar ? '' : 'disabled') +
          '>Salvar rascunho</button>'
        : '',
      !chamada.chamadaFinalizada
        ? '<button class="primary-button compact-button" type="button" data-finalize-attendance ' +
          (chamada.podeFinalizar ? '' : 'disabled') +
          '>Finalizar chamada</button>'
        : '',
      '</div>',
      '</div>',
      '</div>'
    ].join('');

    registrarEventosChamada(conteudo);
    atualizarResumoChamada();
  }

  function descreverFinalizacaoChamada(finalizacao) {
    if (!finalizacao.em) return 'Importação sem metadados completos de encerramento; isso não habilita operações de frequência.';
    var data = formatarDataHoraCurta(finalizacao.em);
    var reconciliacao = finalizacao.reconciliadaEm ? ' Reconciliação atual: ' + formatarDataHoraCurta(finalizacao.reconciliadaEm) + '.' : '';
    if (finalizacao.tipo === 'REFERENCIA_CONVENCIONAL') return 'Referência administrativa convencional: ' + data + ' — 21h de Cuiabá; não corresponde ao instante real de finalização.' + reconciliacao;
    if (finalizacao.tipo === 'RECONCILIACAO_HISTORICA') return 'Reconhecimento histórico de encerramento registrado: ' + data + '. É a data da reconciliação anterior, não necessariamente a finalização original.' + reconciliacao;
    if (finalizacao.tipo === 'RECUPERACAO_HISTORICA') return 'Encerramento documentado na recuperação administrativa: ' + data + '. É a data da recuperação anterior, não necessariamente a finalização original.' + reconciliacao;
    if (finalizacao.tipo === 'FINALIZACAO_DOCUMENTADA') return 'Finalização registrada no Portal anterior: ' + data + '.' + reconciliacao;
    return 'Encerramento registrado: ' + data + '.' + reconciliacao;
  }

  function montarEstadoChamada(chamada) {
    var partes = [
      '<div class="attendance-state">',
      '<span class="status-pill">' + ui.escaparHtml(chamada.statusChamadaRotulo || 'Chamada pendente') + '</span>'
    ];

    if (chamada.autorizacaoExtraordinaria && !chamada.chamadaFinalizada) partes.push('<small>Registro mediante autorização extraordinária.</small>');
    if (chamada.statusChamadaAtualizadoEm) {
      partes.push('<small>Atualizada em ' + ui.escaparHtml(formatarDataHoraCurta(chamada.statusChamadaAtualizadoEm)) + '</small>');
    }

    if (chamada.statusChamadaAtualizadoPor) {
      partes.push('<small>Por ' + ui.escaparHtml(chamada.statusChamadaAtualizadoPor) + '</small>');
    }

    if (!chamada.chamadaFinalizada && chamada.rascunhoRestaurado) {
      partes.push('<small>Rascunho restaurado' + montarSufixoRascunhoChamada(chamada) + '.</small>');
    } else if (!chamada.chamadaFinalizada && chamada.temRascunhoSalvo) {
      partes.push('<small>Rascunho salvo' + montarSufixoRascunhoChamada(chamada) + '. A frequencia so muda ao finalizar.</small>');
    }

    if (chamada.chamadaFinalizada) {
      partes.push('<small>Esta chamada está finalizada e aberta apenas para consulta.</small>');
    }

    if (chamada.performance && Number(chamada.performance.totalMs) >= 0) {
      partes.push('<small>Backend DEV: ' + ui.escaparHtml(Math.round(Number(chamada.performance.totalMs))) + ' ms.</small>');
    }

    partes.push('</div>');
    return partes.join('');
  }

  function montarSufixoRascunhoChamada(chamada) {
    var partes = [];

    if (chamada.rascunhoSalvoEm) {
      partes.push('em ' + formatarDataHoraCurta(chamada.rascunhoSalvoEm));
    }

    if (chamada.rascunhoSalvoPor) {
      partes.push('por ' + chamada.rascunhoSalvoPor);
    }

    return partes.length ? ' ' + partes.join(' ') : '';
  }

  function montarResumoChamada(resumo, somenteLeitura) {
    if(somenteLeitura)return '<dl class="attendance-summary" data-attendance-summary>'+[
      ['Total',resumo.totalParticipantes],['Presenças',resumo.totalPresentes],['Faltas',resumo.totalFaltas],
      ['Justificadas',resumo.totalJustificadas],['Abonadas',resumo.totalAbonadas],['Não se aplica',resumo.totalNaoSeAplica]
    ].map(function(item){return montarFato(item[0],item[1] == null ? 'Não informado' : item[1]);}).join('')+'</dl>';
    return [
      '<dl class="attendance-summary" data-attendance-summary>',
      montarFato('Total', resumo.totalParticipantes),
      montarFato('Presenciais', resumo.totalPresenciais),
      montarFato('Remotos', resumo.totalRemotos),
      montarFato('Faltas previstas', resumo.totalFaltasPrevistas),
      montarFato('N/A', resumo.totalNaoSeAplica),
      montarFato('Sem marcação', resumo.totalSemMarcacao),
      '</dl>'
    ].join('');
  }

  function montarFerramentasChamada(chamada) {
    var filtros = [
      ['TODOS', 'Todos'],
      ['SEM_MARCACAO', 'Sem marcação'],
      ['PRESENCIAL', 'Presencial'],
      ['REMOTO', 'Remoto'],
      ['FALTA', 'Falta']
    ];

    return [
      '<div class="attendance-toolbar">',
      '<div class="attendance-filters" aria-label="Filtros da chamada">',
      filtros.map(function montarFiltro(filtro) {
        return '<button class="secondary-button compact-button ' + (filtroChamadaAtual === filtro[0] ? 'is-active' : '') + '" type="button" data-attendance-filter="' + ui.escaparHtml(filtro[0]) + '">' +
          ui.escaparHtml(filtro[1]) +
          '</button>';
      }).join(''),
      '</div>',
      !chamada.chamadaFinalizada
        ? '<div class="attendance-bulk-actions">' +
          '<button class="secondary-button compact-button" type="button" data-attendance-bulk="PRESENTE_PRESENCIAL">Marcar todos como presencial</button>' +
          '<button class="secondary-button compact-button" type="button" data-attendance-bulk="LIMPAR">Limpar marcações</button>' +
          '</div>'
        : '',
      '</div>'
    ].join('');
  }

  function montarParticipanteChamada(participante) {
    var nomeVisivel = participante.nomeCotidiano || participante.nome;
    if(chamadaAtual?.somenteLeitura){var status={PRESENTE_PRESENCIAL:'Presente presencial',PRESENTE_REMOTO:'Presente remoto',FALTA:'Falta',JUSTIFICADA:'Justificada',ABONADA:'Abonada',NAO_SE_APLICA:'Não se aplica',SEM_REGISTRO:'Sem registro'}[participante.statusPresenca]||'Sem registro';return '<article class="attendance-row"><div><strong>'+ui.escaparHtml(nomeVisivel)+'</strong>'+(participante.institutionalCode||participante.idPessoa?'<small>'+ui.escaparHtml(participante.institutionalCode||participante.idPessoa)+'</small>':'')+'</div><span class="status-pill">'+ui.escaparHtml(status)+'</span></article>';}
    var bloqueado = participante.bloqueado || participante.aplicavelNaData === false;
    var somenteLeitura = chamadaAtual && chamadaAtual.chamadaFinalizada;
    var desabilitado = bloqueado || somenteLeitura;

    return [
      '<article class="attendance-row" data-attendance-row data-index="' + participante.indice + '" data-status-presenca="' + ui.escaparHtml(statusLeituraChamada(participante.statusPresenca)) + '">',
      '<div class="attendance-person">',
      '<strong>' + ui.escaparHtml(nomeVisivel) + '</strong>',
      '<small>' + ui.escaparHtml(montarSubtituloParticipante(participante)) + '</small>',
      bloqueado
        ? '<small class="attendance-lock">' + ui.escaparHtml(participante.motivoBloqueio || 'Não aplicável nesta data.') + '</small>'
        : '',
      !bloqueado && rotuloStatusNaoOperacionalChamada(participante.statusPresenca)
        ? '<small class="attendance-lock">' + ui.escaparHtml(rotuloStatusNaoOperacionalChamada(participante.statusPresenca)) + '</small>'
        : '',
      '</div>',
      '<div class="attendance-toggle-group" role="group" aria-label="Presença de ' + ui.escaparHtml(nomeVisivel) + '">',
      montarBotaoMarcacaoChamada(participante, 'PRESENTE_PRESENCIAL', 'Presencial', desabilitado),
      montarBotaoMarcacaoChamada(participante, 'PRESENTE_REMOTO', 'Remoto', desabilitado),
      '</div>',
      '<label class="attendance-field attendance-note">',
      '<span>Observação</span>',
      '<input data-attendance-note type="text" maxlength="300" value="' + ui.escaparHtml(participante.observacoes) + '" ' +
        (desabilitado ? 'disabled' : '') +
        '>',
      '</label>',
      chamadaAtual.podeAjustarRegistro && participante.attendanceId
        ? '<details><summary>Ajustar registro individual</summary><label>Registro<select data-individual-status>' + ['PRESENT','ABSENT','NOT_APPLICABLE'].filter(function(v){return participante.aplicavelNaData!==false||v==='NOT_APPLICABLE'}).filter(function(v){return v!=='ABSENT'||participante.contaFalta}).map(function(v){return '<option value="'+v+'"'+(v===participante.canonicalStatus?' selected':'')+'>'+({PRESENT:'Presença',ABSENT:'Falta',NOT_APPLICABLE:'Não se aplica'}[v])+'</option>'}).join('') + '</select></label><label>Motivo<textarea data-individual-reason maxlength="2000" required></textarea></label><button type="button" data-individual-attendance>Salvar ajuste individual</button><p role="status" data-individual-feedback></p></details>'
        : '',
      '</article>'
    ].join('');
  }

  function montarBotaoMarcacaoChamada(participante, status, rotulo, desabilitado) {
    var ativo = participante.statusPresenca === status;

    return '<button class="attendance-mark-button ' + (ativo ? 'is-active' : '') + '" type="button" data-attendance-mark="' + ui.escaparHtml(status) + '" aria-pressed="' + (ativo ? 'true' : 'false') + '" ' +
      (desabilitado ? 'disabled' : '') +
      '>' + ui.escaparHtml(rotulo) + '</button>';
  }

  function rotuloStatusNaoOperacionalChamada(status) {
    if (status === 'FALTA') {
      return 'Falta registrada';
    }

    if (status === 'NAO_SE_APLICA') {
      return 'Não se aplica';
    }

    return '';
  }

  function montarSubtituloParticipante(participante) {
    var partes = [
      participante.tipoParticipante,
      participante.tipoParticipante === 'MEMBRO' ? participante.institutionalCode : '',
      participante.instituicao
    ].filter(Boolean);

    return partes.join(' · ');
  }

  function registrarEventosChamada(container) {
    container.querySelectorAll('[data-individual-attendance]').forEach(function(button){button.addEventListener('click',function(){
      var row=button.closest('[data-attendance-row]'),person=chamadaAtual.participantes[Number(row.dataset.index)],feedback=row.querySelector('[data-individual-feedback]'),reason=row.querySelector('[data-individual-reason]').value.trim(),activityId=chamadaAtual.atividade.idAtividade;
      if(!reason){feedback.textContent='Informe o motivo do ajuste.';return;}button.disabled=true;
      var payload={idAtividade:activityId,operacao:chamadaAtual.chamadaFinalizada?'CORRIGIR':'REGISTRAR',attendanceId:person.attendanceId,attendanceRevision:person.attendanceRevision,status:row.querySelector('[data-individual-status]').value,reason:reason};
      api.apiPost('/atividades/chamada/salvar',{payload:JSON.stringify(payload)}).then(function(answer){if(!answer.ok)throw Error(answer.message||'Não foi possível concluir o ajuste.');carregarChamadaAtividade(activityId);}).catch(function(error){feedback.textContent=error.message;button.disabled=false;});
    });});
    Array.prototype.forEach.call(
      container.querySelectorAll('[data-attendance-note]'),
      function registrarCampo(campo) {
        campo.addEventListener('input', atualizarResumoChamada);
      }
    );

    Array.prototype.forEach.call(
      container.querySelectorAll('[data-attendance-mark]'),
      function registrarBotao(botao) {
        botao.addEventListener('click', function marcar() {
          alternarMarcacaoParticipante(botao);
        });
      }
    );

    Array.prototype.forEach.call(
      container.querySelectorAll('[data-attendance-filter]'),
      function registrarFiltro(botao) {
        botao.addEventListener('click', function filtrar() {
          filtroChamadaAtual = botao.getAttribute('data-attendance-filter') || 'TODOS';
          sincronizarParticipantesChamadaDoModal();
          renderizarChamada(chamadaAtual);
        });
      }
    );

    Array.prototype.forEach.call(
      container.querySelectorAll('[data-attendance-bulk]'),
      function registrarAcaoMassa(botao) {
        botao.addEventListener('click', function executar() {
          aplicarAcaoMassaChamada(botao.getAttribute('data-attendance-bulk'));
        });
      }
    );

    var botaoSalvar = container.querySelector('[data-save-attendance]');
    if (botaoSalvar) {
      botaoSalvar.addEventListener('click', function salvar() {
        salvarChamadaAtual('SALVAR');
      });
    }

    var botaoFinalizar = container.querySelector('[data-finalize-attendance]');
    if (botaoFinalizar) {
      botaoFinalizar.addEventListener('click', function finalizar() {
        salvarChamadaAtual('FINALIZAR');
      });
    }

    var botaoReabrir = container.querySelector('[data-reopen-attendance]');
    if (botaoReabrir) {
      botaoReabrir.addEventListener('click', reabrirChamadaAtual);
    }
  }

  function alternarMarcacaoParticipante(botao) {
    var linha = botao.closest('[data-attendance-row]');
    var status = botao.getAttribute('data-attendance-mark') || '';

    if (!linha || botao.disabled) {
      return;
    }

    Array.prototype.forEach.call(linha.querySelectorAll('[data-attendance-mark]'), function limpar(outro) {
      var ativo = outro === botao && !outro.classList.contains('is-active');
      outro.classList.toggle('is-active', ativo);
      outro.setAttribute('aria-pressed', ativo ? 'true' : 'false');
    });

    if (botao.classList.contains('is-active')) {
      linha.setAttribute('data-status-presenca', status);
    } else {
      linha.setAttribute('data-status-presenca', '');
    }

    atualizarResumoChamada();
  }

  function aplicarAcaoMassaChamada(acao) {
    var linhas = document.querySelectorAll('[data-attendance-row]');

    Array.prototype.forEach.call(linhas, function aplicar(linha) {
      var indice = Number(linha.getAttribute('data-index'));
      var participante = chamadaAtual && chamadaAtual.participantes[indice];

      if (!participante || participante.bloqueado || participante.aplicavelNaData === false || chamadaAtual.chamadaFinalizada) {
        return;
      }

      if (acao === 'LIMPAR') {
        definirMarcacaoLinhaChamada(linha, '');
        return;
      }

      if (acao === 'PRESENTE_PRESENCIAL') {
        definirMarcacaoLinhaChamada(linha, 'PRESENTE_PRESENCIAL');
      }
    });

    atualizarResumoChamada();
  }

  function definirMarcacaoLinhaChamada(linha, status) {
    Array.prototype.forEach.call(linha.querySelectorAll('[data-attendance-mark]'), function atualizar(botao) {
      var ativo = Boolean(status) && botao.getAttribute('data-attendance-mark') === status;
      botao.classList.toggle('is-active', ativo);
      botao.setAttribute('aria-pressed', ativo ? 'true' : 'false');
    });

    linha.setAttribute('data-status-presenca', status || '');
  }

  function atualizarResumoChamada() {
    if(chamadaAtual?.somenteLeitura)return;
    sincronizarParticipantesChamadaDoModal();
    var resumo = calcularResumoChamada(chamadaAtual ? chamadaAtual.participantes : []);
    var containerResumo = document.querySelector('[data-attendance-summary]');

    if (containerResumo) {
      containerResumo.outerHTML = montarResumoChamada(resumo);
    }
  }

  function lerParticipantesChamadaDoModal() {
    var participantesBase = chamadaAtual ? chamadaAtual.participantes : [];
    var linhas = document.querySelectorAll('[data-attendance-row]');

    return Array.prototype.map.call(linhas, function lerLinha(linha) {
      var indice = Number(linha.getAttribute('data-index'));
      var base = participantesBase[indice] || {};
      var observacao = linha.querySelector('[data-attendance-note]');
      var statusValor = linha.getAttribute('data-status-presenca') || '';

      return Object.assign({}, base, {
        statusPresenca: statusValor,
        codigoPresenca: obterCodigoPresenca(statusValor),
        observacoes: observacao ? observacao.value.trim() : base.observacoes
      });
    });
  }

  function sincronizarParticipantesChamadaDoModal() {
    var participantes = lerParticipantesChamadaDoModal();

    participantes.forEach(function atualizar(participante) {
      if (chamadaAtual && chamadaAtual.participantes[participante.indice]) {
        chamadaAtual.participantes[participante.indice] = participante;
      }
    });
  }

  function calcularResumoChamada(participantes) {
    var resumo = {
      totalParticipantes: participantes.length,
      totalPresenciais: 0,
      totalRemotos: 0,
      totalFaltasPrevistas: 0,
      totalNaoSeAplica: 0,
      totalSemMarcacao: 0
    };

    participantes.forEach(function contarParticipante(participante) {
      if (participante.bloqueado || participante.aplicavelNaData === false) {
        resumo.totalNaoSeAplica++;
        return;
      }

      if (participante.statusPresenca === 'PRESENTE_PRESENCIAL') {
        resumo.totalPresenciais++;
      } else if (participante.statusPresenca === 'PRESENTE_REMOTO') {
        resumo.totalRemotos++;
      } else if (participante.statusPresenca === 'FALTA') {
        resumo.totalFaltasPrevistas++;
      } else if (participante.statusPresenca === 'NAO_SE_APLICA') {
        resumo.totalNaoSeAplica++;
      } else {
        resumo.totalSemMarcacao++;
        resumo.totalFaltasPrevistas++;
      }
    });

    return resumo;
  }

  function obterCodigoPresenca(status) {
    if (status === 'PRESENTE_PRESENCIAL') {
      return 'P';
    }

    if (status === 'PRESENTE_REMOTO') {
      return 'R';
    }

    return '';
  }

  function statusOperacionalChamada(status) {
    return status === 'PRESENTE_PRESENCIAL' || status === 'PRESENTE_REMOTO'
      ? status
      : '';
  }

  function statusLeituraChamada(status) {
    return status === 'PRESENTE_PRESENCIAL' ||
      status === 'PRESENTE_REMOTO' ||
      status === 'FALTA' ||
      status === 'NAO_SE_APLICA'
      ? status
      : '';
  }

  function filtrarParticipantesChamada(participantes) {
    var filtro = filtroChamadaAtual || 'TODOS';

    return (participantes || []).filter(function filtrar(participante) {
      var status = participante.statusPresenca || '';
      if(chamadaAtual?.somenteLeitura)return filtro==='TODOS'||({SEM_MARCACAO:'SEM_REGISTRO',PRESENCIAL:'PRESENTE_PRESENCIAL',REMOTO:'PRESENTE_REMOTO',FALTA:'FALTA'}[filtro]===status);
      var bloqueado = participante.bloqueado || participante.aplicavelNaData === false || status === 'NAO_SE_APLICA';

      if (filtro === 'SEM_MARCACAO') {
        return !bloqueado && !statusOperacionalChamada(status) && status !== 'FALTA';
      }

      if (filtro === 'PRESENCIAL') {
        return status === 'PRESENTE_PRESENCIAL';
      }

      if (filtro === 'REMOTO') {
        return status === 'PRESENTE_REMOTO';
      }

      if (filtro === 'FALTA') {
        return !bloqueado && (status === 'FALTA' || !statusOperacionalChamada(status));
      }

      return true;
    });
  }

  function formatarDataHoraCurta(valor) {
    var data = new Date(valor);

    if (Number.isNaN(data.getTime())) {
      return valor || '';
    }

    return data.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  async function salvarChamadaAtual(operacao) {
    if (isChamadaSaving || isChamadaFinalizing || isChamadaConfirming || !chamadaAtual || !chamadaAtual.atividade) {
      return;
    }

    var operacaoNormalizada = operacao === 'FINALIZAR' ? 'FINALIZAR' : 'SALVAR';
    sincronizarParticipantesChamadaDoModal();
    var participantes = chamadaAtual.participantes || [];
    var resumo = calcularResumoChamada(participantes);
    var status = document.getElementById('chamada-status');
    var botao = document.querySelector(operacaoNormalizada === 'FINALIZAR'
      ? '[data-finalize-attendance]'
      : '[data-save-attendance]');

    if (operacaoNormalizada === 'FINALIZAR' && resumo.totalSemMarcacao > 0) {
      var reviewedAttendance = chamadaAtual;
      isChamadaConfirming = true;
      var accepted;
      try { accepted = await global.PortalDesign.confirmAdministrative({title:'Finalizar chamada?',message:'Os membros sem marcação serão registrados como falta. Confira a chamada antes de finalizar.',confirmLabel:'Finalizar chamada',cancelLabel:'Conferir chamada',parent:document.getElementById('atividade-modal')}); } finally { isChamadaConfirming = false; }
      if (!accepted || chamadaAtual !== reviewedAttendance) return;
    }

    var payload = montarPayloadSalvarChamada(chamadaAtual.atividade.idAtividade, participantes, operacaoNormalizada);
    payload.operacao = operacaoNormalizada;
    var finalizeRecognizeEl = document.querySelector('[data-finalize-recognize-realization]');
    var reconhecerNaChamada = operacaoNormalizada === 'FINALIZAR' && Boolean(finalizeRecognizeEl && finalizeRecognizeEl.checked);
    if (reconhecerNaChamada) {
      payload.reconhecerRealizacao = true;
      if (chamadaAtual.atividade && chamadaAtual.atividade.dataAtividade) {
        payload.dataOcorrencia = chamadaAtual.atividade.dataAtividade;
      }
    }
    var inicio = obterTempoAtual();

    isChamadaSaving = operacaoNormalizada !== 'FINALIZAR';
    isChamadaFinalizing = operacaoNormalizada === 'FINALIZAR';
    pausarPreloadsPorChamada(operacaoNormalizada === 'FINALIZAR' ? 'finalizar_chamada' : 'salvar_rascunho');

    if (botao) {
      botao.disabled = true;
      botao.textContent = operacaoNormalizada === 'FINALIZAR' ? 'Finalizando...' : 'Salvando rascunho...';
    }
    if (status) {
      status.textContent = operacaoNormalizada === 'FINALIZAR'
        ? 'Finalizando chamada oficial.'
        : 'Salvando rascunho da chamada. Isso não altera a frequência.';
    }

    api.apiPost('/atividades/chamada/salvar', {
      payload: JSON.stringify(payload)
    }).then(function tratarResposta(resposta) {
      if (!resposta.ok) {
        throw new Error(resposta.message || 'Não foi possível salvar a chamada.');
      }

      chamadaAtual.participantes = participantes;
      aplicarStatusChamadaAtual(resposta.data || {}, operacaoNormalizada);
      sincronizarStatusChamadaNaLista(chamadaAtual.atividade.idAtividade, chamadaAtual);
      chamadaAtual.mensagemOperacao = resposta.message || (operacaoNormalizada === 'FINALIZAR'
        ? (resposta.data && resposta.data.realizacaoReconhecida
          ? 'Chamada finalizada e realização da atividade reconhecida.'
          : 'Chamada finalizada com sucesso.')
        : 'Rascunho salvo. A frequencia so sera atualizada quando a chamada for finalizada.');
      if (operacaoNormalizada === 'FINALIZAR') {
        notificarJustificativasAtualizadas();
        invalidarCacheAtividades();
      }
      renderizarChamada(chamadaAtual);
      if (operacaoNormalizada === 'FINALIZAR') {
        recarregarAtividadesAposChamada();
        // The receipt confirms the write. Refresh the roster separately so the
        // modal shows the canonical F/N/A results, never just the old clicks.
        atualizarChamadaConfirmada(chamadaAtual);
      }
      registrarPerfAtividades('atividades.chamada.salva', inicio, mesclarMetaPerfAtividades(resposta, {
        idAtividade: payload.idAtividade,
        totalRegistros: payload.registros.length + payload.externos.length,
        operacao: operacaoNormalizada,
        payloadBytes: estimarPayloadBytes(payload)
      }));
    }).catch(function tratarErro(erro) {
      if (status) {
        status.textContent = erro.message;
      }
    }).then(function finalizar() {
      isChamadaSaving = false;
      isChamadaFinalizing = false;
      retomarPreloadsAposChamada();
      if (botao) {
        botao.disabled = false;
        botao.textContent = operacaoNormalizada === 'FINALIZAR' ? 'Finalizar chamada' : 'Salvar rascunho';
      }
    });
  }

  function reabrirChamadaAtual() {
    if (!chamadaAtual || !chamadaAtual.atividade) {
      return;
    }

    var status = document.getElementById('chamada-status');
    var botao = document.querySelector('[data-reopen-attendance]');
    var payload = {
      idAtividade: chamadaAtual.atividade.idAtividade,
      operacao: 'REABRIR',
      registros: [],
      externos: []
    };

    isChamadaSaving = true;
    pausarPreloadsPorChamada('reabrir_chamada');

    if (botao) {
      botao.disabled = true;
      botao.textContent = 'Reabrindo...';
    }
    if (status) {
      status.textContent = 'Reabrindo chamada para ajustes.';
    }

    api.apiPost('/atividades/chamada/salvar', {
      payload: JSON.stringify(payload)
    }).then(function tratarResposta(resposta) {
      if (!resposta.ok) {
        throw new Error(resposta.message || 'Não foi possível reabrir a chamada.');
      }

      aplicarStatusChamadaAtual(resposta.data || {}, 'REABRIR');
      sincronizarStatusChamadaNaLista(chamadaAtual.atividade.idAtividade, chamadaAtual);
      chamadaAtual.mensagemOperacao = resposta.message || 'Chamada reaberta para ajustes.';
      invalidarCacheAtividades();
      renderizarChamada(chamadaAtual);
      recarregarAtividadesAposChamada();
    }).catch(function tratarErro(erro) {
      if (status) {
        status.textContent = erro.message;
      }
    }).then(function finalizar() {
      isChamadaSaving = false;
      retomarPreloadsAposChamada();
      if (botao) {
        botao.disabled = false;
        botao.textContent = 'Reabrir chamada';
      }
    });
  }

  function atualizarChamadaConfirmada(confirmada) {
    return api.apiGet('/atividades/chamada', { idAtividade: confirmada.atividade.idAtividade })
      .then(function aplicarLeituraCanonica(resposta) {
        if (chamadaAtual !== confirmada) return;
        if (!resposta.ok || resposta.data.chamadaFinalizada !== true) throw new Error('READBACK_PENDING');
        chamadaAtual = normalizarChamada(resposta.data);
        chamadaAtual.mensagemOperacao = confirmada.mensagemOperacao;
        renderizarChamada(chamadaAtual);
      }).catch(function manterConfirmacao() {
        if (chamadaAtual !== confirmada) return;
        confirmada.mensagemOperacao = 'Chamada finalizada. A atualização dos registros ainda não pôde ser consultada. Feche e abra a chamada para conferir; não é necessário finalizar novamente.';
        renderizarChamada(confirmada);
      });
  }

  function aplicarStatusChamadaAtual(dados, operacao) {
    var statusRecebido = String(dados.statusChamada || '').toUpperCase();
    var finalizada = dados.chamadaFinalizada === true || operacao === 'FINALIZAR' || statusRecebido === 'FINALIZADA';
    var rascunhoSalvo = dados.rascunhoSalvo === true || operacao === 'SALVAR';
    var reaberta = operacao === 'REABRIR';

    chamadaAtual.statusChamada = dados.statusChamada || (finalizada ? 'FINALIZADA' : (reaberta ? 'REABERTA' : (rascunhoSalvo ? 'SALVA' : chamadaAtual.statusChamada)));
    chamadaAtual.statusChamadaRotulo = dados.statusChamadaRotulo || (finalizada ? 'Chamada finalizada' : (reaberta ? 'Chamada reaberta' : (rascunhoSalvo ? 'Rascunho salvo' : chamadaAtual.statusChamadaRotulo)));
    chamadaAtual.chamadaFinalizada = finalizada;
    chamadaAtual.statusChamadaAtualizadoEm = dados.statusChamadaAtualizadoEm || dados.rascunhoSalvoEm || new Date().toISOString();
    chamadaAtual.statusChamadaAtualizadoPor = dados.statusChamadaAtualizadoPor || chamadaAtual.statusChamadaAtualizadoPor;
    aplicarStatusOperacionalChamadaAtual(dados);
    chamadaAtual.rascunhoRestaurado = false;
    chamadaAtual.temRascunhoSalvo = !finalizada && (rascunhoSalvo || Boolean(dados.rascunhoSalvoEm) || (chamadaAtual.temRascunhoSalvo && !reaberta));
    chamadaAtual.rascunhoSalvoEm = dados.rascunhoSalvoEm || (rascunhoSalvo ? chamadaAtual.statusChamadaAtualizadoEm : chamadaAtual.rascunhoSalvoEm);
    chamadaAtual.rascunhoSalvoPor = dados.rascunhoSalvoPor || chamadaAtual.rascunhoSalvoPor;
    chamadaAtual.performance = dados.performance || chamadaAtual.performance || {};
    chamadaAtual.podeSalvar = !chamadaAtual.chamadaFinalizada;
    chamadaAtual.podeFinalizar = !chamadaAtual.chamadaFinalizada;
    chamadaAtual.podeReabrir = chamadaAtual.chamadaFinalizada;
  }

  function aplicarStatusOperacionalChamadaAtual(dados) {
    var origem = dados || {};
    var atividade = origem.atividade || {};
    var statusOperacional = obterCampoTextoAtividade(origem, ['statusOperacional', 'statusAtividadeOperacional']) ||
      obterCampoTextoAtividade(atividade, ['statusOperacional', 'statusAtividadeOperacional']);
    var statusPublico = obterCampoTextoAtividade(origem, ['statusPublico']) ||
      obterCampoTextoAtividade(atividade, ['statusPublico']);

    if (statusOperacional) {
      chamadaAtual.statusOperacional = statusOperacional;
      if (chamadaAtual.atividade) {
        chamadaAtual.atividade.statusOperacional = statusOperacional;
      }
    }

    if (statusPublico) {
      chamadaAtual.statusPublico = statusPublico;
      if (chamadaAtual.atividade) {
        chamadaAtual.atividade.statusPublico = statusPublico;
      }
    }
  }

  function sincronizarStatusChamadaNaLista(idAtividade, chamada) {
    var resumo = atividadesResumoCache[idAtividade];
    var lista = document.getElementById('atividades-lista');

    if (resumo) {
      resumo.statusChamada = chamada.statusChamada;
      resumo.statusChamadaRotulo = chamada.statusChamadaRotulo;
      resumo.chamadaFinalizada = chamada.chamadaFinalizada;
      resumo.statusChamadaAtualizadoEm = chamada.statusChamadaAtualizadoEm;
      if (chamada.statusOperacional) {
        resumo.statusOperacional = chamada.statusOperacional;
      }
      if (chamada.statusPublico) {
        resumo.statusPublico = chamada.statusPublico;
      }
    }

    if (atividadesBundleCache && Array.isArray(atividadesBundleCache.calendario)) {
      atividadesBundleCache.calendario.forEach(function atualizarItem(item) {
        if (item && item.idAtividade === idAtividade) {
          item.statusChamada = chamada.statusChamada;
          item.statusChamadaRotulo = chamada.statusChamadaRotulo;
          item.chamadaFinalizada = chamada.chamadaFinalizada;
          item.statusChamadaAtualizadoEm = chamada.statusChamadaAtualizadoEm;
          if (chamada.statusOperacional) {
            item.statusOperacional = chamada.statusOperacional;
          }
          if (chamada.statusPublico) {
            item.statusPublico = chamada.statusPublico;
          }
        }
      });
      salvarBundleAtividadesCache(atividadesBundleCache);
    }

    if (lista && atividadesBundleCache && Array.isArray(atividadesBundleCache.calendario)) {
      renderizarAtividades(lista, atividadesBundleCache.calendario, obterModoAtividadesAtual());
    }
  }

  function recarregarAtividadesAposChamada() {
    var lista = document.getElementById('atividades-lista');
    var status = document.getElementById('atividades-status');

    if (lista && status) {
      carregarAtividadesComLista(lista, status, obterModoAtividadesAtual());
    }
  }

  function recarregarAtividadesAposCriacao() {
    var lista = document.getElementById('atividades-lista');
    var status = document.getElementById('atividades-status');
    var rotaAtual = navigation && typeof navigation.getRotaAtual === 'function'
      ? navigation.getRotaAtual()
      : '';

    if (lista && status && ehRotaDaTelaAtividades(rotaAtual)) {
      carregarAtividadesComLista(lista, status, MODO_ATIVIDADES_PROXIMAS);
    }
  }

  function montarPayloadSalvarChamada(idAtividade, participantes, operacao) {
    var payload = {
      idAtividade: idAtividade,
      operacao: operacao === 'FINALIZAR' ? 'FINALIZAR' : 'SALVAR',
      registros: [],
      externos: []
    };

    participantes.forEach(function adicionarParticipante(participante) {
      var status = statusOperacionalChamada(participante.statusPresenca);

      if (participante.bloqueado || participante.aplicavelNaData === false || !status) {
        return;
      }

      var item = {
        tipoParticipante: participante.tipoParticipante,
        idPessoa: participante.idPessoa,
        rga: participante.rga,
        nome: participante.nome,
        statusPresenca: status,
        codigoPresenca: obterCodigoPresenca(status),
        observacoes: participante.observacoes
      };

      if (participante.tipoParticipante === 'MEMBRO') {
        payload.registros.push(item);
        return;
      }

      payload.externos.push(Object.assign({}, item, {
        email: '',
        instituicao: participante.instituicao
      }));
    });

    return payload;
  }

  function abrirModalCarregando(idAtividade, resumo) {
    abrirModal({
      idAtividade: idAtividade,
      tituloPublico: resumo && resumo.tituloPublico ? resumo.tituloPublico : 'Carregando atividade',
      descricaoPublica: 'Buscando detalhes no backend do Portal GEAPA...',
      dataAtividade: resumo && resumo.dataAtividade,
      horarioCompleto: resumo && resumo.horarioInicio && resumo.horarioFim
        ? resumo.horarioInicio + ' às ' + resumo.horarioFim
        : '',
      local: resumo && resumo.local,
      formato: resumo && resumo.formato,
      tipoAtividade: resumo && resumo.tipoPublico,
      subtipoAtividade: resumo && resumo.subtipoAtividade,
      classificacaoAcesso: resumo && resumo.classificacaoAcesso,
      contaPresenca: resumo && resumo.contaPresenca,
      contaFalta: resumo && resumo.contaFalta,
      geraCertificado: resumo && resumo.geraCertificado,
      cargaHoraria: resumo && resumo.cargaHoraria,
      statusOperacional: resumo && resumo.statusOperacional,
      statusPublico: resumo && resumo.statusPublico,
      carregando: true
    });
  }

  function abrirModal(detalhe) {
    var modal = document.getElementById('atividade-modal');
    var conteudo = document.getElementById('atividade-modal-content');
    var possuiApresentacao = obterApresentacoesPublicas(detalhe).length > 0;

    conteudo.innerHTML = [
      '<p class="eyebrow">' + ui.escaparHtml(detalhe.idAtividade || 'Atividade') + '</p>',
      '<h3>' + ui.escaparHtml(detalhe.tituloPublico || 'Atividade') + '</h3>',
      '<p class="section-note">' + ui.escaparHtml(detalhe.descricaoPublica || '') + '</p>',
      detalhe.carregando
        ? '<p class="status-message">Carregando detalhes completos...</p>'
        : '',
      '<dl class="activity-detail-grid">',
      montarFato('Data', ui.formatarData(detalhe.dataAtividade)),
      montarFato('Semestre letivo', global.PortalDesign.academicSemesterLabel(detalhe)),
      montarFato('Ciclo de atividades', detalhe.cycleId || detalhe.historicalCycleId || 'Ciclo não definido'),
      montarFato('Horário', detalhe.horarioCompleto),
      montarFato('Local', detalhe.local),
      montarFato('Formato', ui.formatarRotulo(detalhe.formato)),
      montarFato('Tipo', ui.formatarRotulo(detalhe.tipoAtividade)),
      montarFato('Subtipo', ui.formatarRotulo(detalhe.subtipoAtividade)),
      montarFato('Reunião', ui.formatarRotulo(detalhe.classificacaoReuniao)),
      montarFato('Acesso', ui.formatarRotulo(detalhe.classificacaoAcesso)),
      montarFato('Responsável', detalhe.responsavelPublico || 'Não informado'),
      possuiApresentacao ? '' : montarFatoOpcional('Eixo principal', obterCampoTextoAtividade(detalhe, ['eixoTematicoPrincipal', 'eixoPrincipal', 'eixoTematico'])),
      possuiApresentacao ? '' : montarFatoOpcional('Eixo secundario', obterCampoTextoAtividade(detalhe, ['eixoTematicoSecundario', 'eixoSecundario'])),
      possuiApresentacao ? '' : montarFatoOpcional('Pessoa principal', montarPessoaPrincipalAtividade(detalhe)),
      montarFato('Conta presença', detalhe.contaPresenca == null ? 'Não informado' : ui.formatarBooleano(detalhe.contaPresenca)),
      montarFato('Conta falta', detalhe.contaFalta == null ? 'Não informado' : ui.formatarBooleano(detalhe.contaFalta)),
      montarFato('Gera certificado', detalhe.geraCertificado == null ? 'Não informado' : ui.formatarBooleano(detalhe.geraCertificado)),
      montarFato('Carga horária', detalhe.cargaHoraria ? detalhe.cargaHoraria + ' h' : '-'),
      montarFato('Status', ui.formatarRotulo(obterStatusAtividade(detalhe))),
      '</dl>',
      montarLinksPublicosDetalhe(detalhe),
      montarEnvolvidosPublicosDetalhe(detalhe),
      montarApresentacoesVinculadasDetalhe(detalhe)
    ].join('');

    modal.hidden = false;
    document.body.classList.add('modal-open');
  }

  function montarLinksPublicosDetalhe(detalhe) {
    var links = [
      { rotulo: 'Material geral da atividade', href: obterCampoTextoAtividade(detalhe, ['linkMaterialPublico']) },
      { rotulo: 'Pasta geral da atividade', href: obterCampoTextoAtividade(detalhe, ['linkPastaDrive']), classe: 'activity-folder-link' },
      { rotulo: 'Ata publica', href: obterCampoTextoAtividade(detalhe, ['linkAtaPublica']) },
      { rotulo: 'Fotos publicas', href: obterCampoTextoAtividade(detalhe, ['linkFotosPublico']) }
    ].filter(function filtrar(link) {
      return link.href;
    });

    if (!links.length) {
      return '';
    }

    return [
      '<section class="activity-detail-section">',
      '<h4>Materiais publicos</h4>',
      '<div class="activity-detail-links">',
      links.map(function montarLink(link) {
        return '<a class="secondary-button compact-button ' + ui.escaparHtml(link.classe || '') + '" href="' + ui.escaparHtml(link.href) +
          '" target="_blank" rel="noopener noreferrer">' + ui.escaparHtml(link.rotulo) + '</a>';
      }).join(''),
      '</div>',
      '</section>'
    ].join('');
  }

  function montarEnvolvidosPublicosDetalhe(detalhe) {
    var envolvidos = obterEnvolvidosPublicos(detalhe);

    if (!envolvidos.length) {
      return '';
    }

    return [
      '<section class="activity-detail-section">',
      '<h4>Envolvidos publicos</h4>',
      '<div class="activity-detail-list">',
      envolvidos.map(function montarEnvolvido(item) {
        var nome = obterCampoTextoAtividade(item, ['nomePublico', 'nome', 'nomePessoaPublico']);
        var papel = obterCampoTextoAtividade(item, ['papel', 'papelPublico']);
        var tipo = obterCampoTextoAtividade(item, ['tipoPessoa', 'tipo']);

        return [
          '<article>',
          '<strong>' + ui.escaparHtml(nome || 'Pessoa vinculada') + '</strong>',
          [papel, tipo].filter(Boolean).length
            ? '<small>' + ui.escaparHtml([papel, tipo].filter(Boolean).join(' / ')) + '</small>'
            : '',
          '</article>'
        ].join('');
      }).join(''),
      '</div>',
      '</section>'
    ].join('');
  }

  function montarApresentacoesVinculadasDetalhe(detalhe) {
    var apresentacoes = obterApresentacoesPublicas(detalhe);

    if (detalhe.documentosEstado === 'RESTRICTED') {
      return '<section class="activity-detail-section"><h4>Materiais e fotografias</h4><p>A consulta documental desta atividade é restrita às permissões da sua conta.</p></section>';
    }

    if (!apresentacoes.length) {
      return '';
    }

    return [
      '<section class="activity-detail-section">',
      '<h4>' + ui.escaparHtml(apresentacoes.length > 1 ? 'Apresentacoes vinculadas' : 'Apresentacao vinculada') + '</h4>',
      '<div class="activity-presentation-list">',
      apresentacoes.map(montarApresentacaoDetalhe).join(''),
      '</div>',
      '</section>'
    ].join('');
  }

  function montarApresentacaoDetalhe(apresentacao) {
    var apresentadorBruto = obterCampoTextoAtividade(apresentacao, ['nomeApresentador', 'apresentadorPublico', 'nomePessoaPrincipalPublico', 'nomePublico', 'nome']);
    var apresentadorPref = obterCampoTextoAtividade(apresentacao, ['nomePreferenciaApresentador', 'nomePreferencia']);
    var apresentadorEveryday = obterCampoTextoAtividade(apresentacao, ['everydayNameApresentador', 'everydayName']);
    var apresentadorSocial = obterCampoTextoAtividade(apresentacao, ['socialNameApresentador', 'socialName']);
    var apresentadorNick = obterCampoTextoAtividade(apresentacao, ['nicknameApresentador', 'nickname']);
    var dsRoot = typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : null;
    var apresentador = apresentadorEveryday || apresentadorSocial || apresentadorNick || (dsRoot && dsRoot.PortalDesign && typeof dsRoot.PortalDesign.shortName === 'function'
      ? dsRoot.PortalDesign.shortName(apresentadorBruto, apresentadorPref)
      : String(apresentadorPref || apresentadorBruto || '').trim());
    var titulo = obterTituloApresentacao(apresentacao);
    var eixoPrincipal = obterCampoTextoAtividade(apresentacao, ['eixoTematicoPrincipal', 'eixoPrincipal']);
    var eixoSecundario = obterCampoTextoAtividade(apresentacao, ['eixoTematicoSecundario', 'eixoSecundario']);
    var statusApresentacao = obterCampoTextoAtividade(apresentacao, ['statusApresentacao', 'statusPublico', 'status']);
    var statusTituloEixo = obterCampoTextoAtividade(apresentacao, ['statusTituloEixo']);
    var statusMaterial = obterCampoTextoAtividade(apresentacao, ['statusMaterial']);
    var nomeArquivoMaterial = obterCampoTextoAtividade(apresentacao, ['nomeArquivoMaterial']);
    var idArquivoMaterial = obterCampoTextoAtividade(apresentacao, ['idArquivoMaterial']);
    var versaoMaterial = obterCampoTextoAtividade(apresentacao, ['versaoMaterial']);
    var linkMaterial = obterCampoTextoAtividade(apresentacao, ['linkMaterialPublico']);

    return [
      '<article class="activity-presentation-detail">',
      apresentador ? '<small>' + ui.escaparHtml(apresentador) + '</small>' : '',
      '<strong>' + ui.escaparHtml(titulo || 'Apresentacao') + '</strong>',
      eixoPrincipal || eixoSecundario
        ? '<span>' + ui.escaparHtml([eixoPrincipal, eixoSecundario].filter(Boolean).join(' / ')) + '</span>'
        : '',
      statusApresentacao || statusTituloEixo || statusMaterial || versaoMaterial
        ? '<span>' + ui.escaparHtml([statusApresentacao, statusTituloEixo, statusMaterial, versaoMaterial].filter(Boolean).join(' - ')) + '</span>'
        : '',
      idArquivoMaterial && !linkMaterial
        ? '<span>' + ui.escaparHtml(nomeArquivoMaterial || 'Material cadastrado sem link publico') + '</span>'
        : '',
      Array.isArray(apresentacao.documentos) ? montarDocumentosApresentacao(apresentacao) : linkMaterial
        ? '<a href="' + ui.escaparHtml(linkMaterial) + '" target="_blank" rel="noopener noreferrer">' +
          ui.escaparHtml(nomeArquivoMaterial || 'Abrir material da apresentacao') + '</a>'
        : '<small>Material nao disponivel</small>',
      '</article>'
    ].join('');
  }

  function montarDocumentosApresentacao(apresentacao) {
    return ['SLIDE_APRESENTACAO','FOTO_REUNIAO'].map(function(kind) {
      var files = apresentacao.documentos.filter(function(d) { return d.kind === kind; });
      var label = kind === 'FOTO_REUNIAO' ? 'Foto da reunião' : 'Material da apresentação';
      if (!files.length) return '<small>' + label + ' não disponível</small>';
      return files.map(function(d, index) {
        var text = label + (files.length > 1 ? ' ' + (index + 1) : '') + (d.name ? ': ' + d.name : '');
        if (d.delivery === 'LEGACY_DRIVE' && /^https:\/\/(drive\.google\.com|docs\.google\.com)\//.test(d.href || '')) {
          return '<a href="' + ui.escaparHtml(d.href) + '" target="_blank" rel="noopener noreferrer">' + ui.escaparHtml(text) + '</a>';
        }
        if (['PRIVATE_STORAGE','CANONICAL'].indexOf(d.delivery) >= 0 && /^[A-Za-z0-9_-]{1,128}$/.test(d.idApresentacao || '')) {
          return '<button type="button" class="secondary-button compact-button" data-portal-v2-action="' + (kind === 'FOTO_REUNIAO' ? 'abrir-foto-canonica' : 'abrir-material-canonico') + '" data-id-apresentacao="' + ui.escaparHtml(d.idApresentacao) + '"' + (d.idArquivo ? ' data-id-arquivo="' + ui.escaparHtml(d.idArquivo) + '"' : '') + '>' + ui.escaparHtml(text) + '</button>';
        }
        return '<small>' + ui.escaparHtml(text) + ' indisponível</small>';
      }).join('');
    }).join('');
  }

  function definirTituloModal(titulo) {
    var tituloModal = document.getElementById('atividade-modal-title');

    if (tituloModal) {
      tituloModal.textContent = titulo;
    }
  }

  function fecharModal() {
    var modal = document.getElementById('atividade-modal');

    modal.hidden = true;
    document.body.classList.remove('modal-open');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciarAtividades);
  } else {
    iniciarAtividades();
  }
})(window);

