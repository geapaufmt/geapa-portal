import {accessIsPending} from './bootstrap-state.mjs';
/**
 * Navegacao centralizada e politica visual de rotas do Portal GEAPA.
 *
 * Esta camada apenas consome perfil/permissoes vindos da sessao resolvida pelo
 * GEAPA-CORE. O Portal nao calcula cargo, vinculo, perfil institucional ou
 * permissao administrativa.
 */
(function configurarNavegacaoPortal(global) {
  var MODELO = global.PortalGeapaModel || {};
  var PERFIS = {
    ADMIN: 'ADMIN',
    ADMIN_TECNICO: 'ADMIN_TECNICO',
    DIRETORIA: 'DIRETORIA',
    SECRETARIA: 'SECRETARIA',
    COMUNICACAO: 'COMUNICACAO',
    CONSELHO: 'CONSELHO',
    MEMBRO_INGRESSANTE: 'MEMBRO_INGRESSANTE',
    MEMBRO: 'MEMBRO',
    EGRESSO: 'EGRESSO',
    COLABORADOR: 'COLABORADOR',
    EXTERNO: 'EXTERNO',
    VISITANTE: 'VISITANTE'
  };
  var TODOS_PERFIS = [
    PERFIS.ADMIN,
    PERFIS.ADMIN_TECNICO,
    PERFIS.DIRETORIA,
    PERFIS.SECRETARIA,
    PERFIS.COMUNICACAO,
    PERFIS.CONSELHO,
    PERFIS.MEMBRO_INGRESSANTE,
    PERFIS.MEMBRO,
    PERFIS.EGRESSO,
    PERFIS.COLABORADOR,
    PERFIS.EXTERNO,
    PERFIS.VISITANTE
  ];
  var PUBLICO = [];
  var OPERACIONAIS = [PERFIS.ADMIN, PERFIS.ADMIN_TECNICO, PERFIS.DIRETORIA, PERFIS.SECRETARIA, PERFIS.COMUNICACAO];
  var LOGADOS = TODOS_PERFIS;
  var GRUPOS_MENU = [
    { id: 'publico', label: 'Área Pública', ordem: 10, abertoPadrao: false },
    { id: 'agenda', label: 'Atividades', ordem: 20, abertoPadrao: false },
    { id: 'gestao-geapa', label: 'Gestão do GEAPA', ordem: 40, abertoPadrao: false }
  ];
  var NAV_ICON_PATHS = {
    globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    fileCheck: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="m9 15 2 2 4-4"/>',
    fileText: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
    sprout: '<path d="M7 20h10"/><path d="M10 20c5.5-2.5.8-6.4 3-10"/><path d="M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8Z"/><path d="M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2Z"/>',
    calendar: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
    clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
    edit: '<path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z"/>',
    book: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20"/>',
    layers: '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
    clipboard: '<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>',
    settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>'
  };
  var GRUPO_ICONES = { publico: 'globe', agenda: 'calendar', 'gestao-geapa': 'shield' };
  var ROTA_ICONES = {
    inicio: 'home',
    sobre: 'info',
    historia: 'history',
    equipe: 'users',
    normas: 'fileCheck',
    parceiros: 'layers',
    'eixos-tematicos': 'sprout',
    atividades: 'calendar',
    'historico-atividades': 'history',
    'admin-membros': 'users',
    'admin-atividades': 'calendar',
    'admin-ciclos-semestres': 'clock',
    'diretoria-competencias': 'clock',
    'institutional-identity': 'book',
    'admin-conteudo-publico': 'edit',
    'admin-frequencia-rh': 'clipboard',
    'admin-apresentacoes': 'layers',
    'pendencias-diretoria': 'shield',
    'status-v2': 'info',
    configuracoes: 'settings'
  };
  function navIconSvg(name, size) {
    var path = NAV_ICON_PATHS[name] || NAV_ICON_PATHS.fileText;
    var s = size || 16;
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="geapa-svg-icon" aria-hidden="true" focusable="false">' + path + '</svg>';
  }
  var MOTIVOS_ACESSO = {
    NOT_AUTHENTICATED: 'NOT_AUTHENTICATED',
    PORTAL_INATIVO: 'PORTAL_INATIVO',
    PERFIL_NAO_AUTORIZADO: 'PERFIL_NAO_AUTORIZADO',
    PERMISSAO_INSUFICIENTE: 'PERMISSAO_INSUFICIENTE',
    FEATURE_DISABLED: 'FEATURE_DISABLED',
    ROTA_INEXISTENTE: 'ROTA_INEXISTENTE'
  };
  var ROTAS_PORTAL = [
    rota('admin-conteudo-publico', 'Conteúdo Público', 'admin/conteudo-publico', 'gestao-geapa', 72,
      'tela-public-admin', 'view-public-admin', true, [PERFIS.ADMIN, PERFIS.ADMIN_TECNICO, PERFIS.DIRETORIA, PERFIS.COMUNICACAO],
      ['PUBLIC_CONTENT_MANAGE'], 'Gestão editorial de Início, Sobre e História.', 'implementado'),
    rota('inicio', 'Início', 'inicio', 'publico', 10, 'tela-inicio', 'view-inicio', false, PUBLICO, [], 'Home pública do Portal GEAPA.', 'implementado'),
    rota('sobre', 'Sobre o GEAPA', 'sobre', 'publico', 20, 'tela-placeholder', 'view-placeholder', false, PUBLICO, [], 'Apresentação institucional pública do GEAPA.', 'implementado'),
    rota('historia', 'História', 'historia', 'publico', 30, 'tela-placeholder', 'view-placeholder', false, PUBLICO, [], 'Histórico público do grupo e marcos institucionais.', 'implementado'),
    rota('diretoria-publica', 'Diretoria', 'diretoria', 'publico', 40, 'tela-placeholder', 'view-placeholder', false, PUBLICO, [], 'Composição pública da diretoria, sem dados privados.', 'implementado'),
    rota('orientadores', 'Orientadores', 'orientadores', 'publico', 50, 'tela-placeholder', 'view-placeholder', false, PUBLICO, [], 'Orientadores e professores colaboradores publicados pelo CMS editorial.', 'implementado'),
    rota('membros-publicos', 'Membros', 'membros', 'publico', 60, 'tela-placeholder', 'view-placeholder', false, PUBLICO, [], 'Membros, egressos e destaques publicados com autorização editorial.', 'implementado'),
    rota('normas', 'Documentos e normas', 'documentos', 'publico', 70, 'tela-placeholder', 'view-placeholder', false, PUBLICO, [], 'Normas públicas e documentos orientativos do GEAPA.', 'implementado'),
    rota('parceiros', 'Parceiros', 'parceiros', 'publico', 80, 'tela-placeholder', 'view-placeholder', false, PUBLICO, [], 'Instituições e parceiros públicos do GEAPA.', 'implementado'),
    rota('processo-seletivo', 'Processo seletivo', 'processo-seletivo', 'publico', 90, 'tela-placeholder', 'view-placeholder', false, PUBLICO, [], 'Informações públicas sobre ingresso e processo seletivo.', 'placeholder'),
    rota('contato', 'Contato', 'contato', 'publico', 100, 'tela-placeholder', 'view-placeholder', false, PUBLICO, [], 'Canais públicos de contato e referências institucionais do GEAPA.', 'implementado'),
    rota('avaliacao-egresso', 'Avaliação de egresso', 'avaliacao-egresso', 'publico', 105, 'tela-avaliacao-egresso', 'view-avaliacao-egresso', false, PUBLICO, [], 'Formulário voluntário e protegido por token.', 'implementado', false),
    rota('ingresso', 'Meu ingresso', 'ingresso', 'meu-vinculo', 5, 'tela-ingresso', 'view-ingresso', false, PUBLICO, [], 'Aceite e complementação cadastral.', 'implementado', false),
    rota('login', 'Entrar', 'login', 'publico', 110, 'tela-acesso', 'view-login', false, PUBLICO, [], 'Entrada com e-mail e senha.', 'implementado', false),
    rota('interesse', 'Tenho interesse', 'interesse', 'publico', 120, 'tela-placeholder', 'view-placeholder', false, PUBLICO, [], 'Formulário futuro para cadastro de interesse sem conceder acesso interno automaticamente.', 'placeholder'),
    rota('configuracoes', 'Configurações', 'configuracoes', 'publico', 130, 'tela-configuracoes', 'view-configuracoes', false, PUBLICO, [], 'Aparência, informações do Portal, documentos públicos e gestão pessoal de comunicações, privacidade e dados.', 'implementado', false),

    rota('meu-perfil', 'Meu perfil', 'app/meu-perfil', 'meu-vinculo', 10, 'tela-meu-perfil', 'view-meu-perfil', true, LOGADOS, ['portal:acessar'], 'Dados cadastrais proprios em modo somente leitura.', 'implementado'),
    rota('minha-situacao', 'Meu vínculo', 'app/meu-vinculo', 'meu-vinculo', 20, 'tela-situacao', 'view-situacao', true, [PERFIS.MEMBRO_INGRESSANTE, PERFIS.MEMBRO, PERFIS.DIRETORIA, PERFIS.SECRETARIA, PERFIS.COMUNICACAO, PERFIS.CONSELHO, PERFIS.ADMIN], ['situacao:ver_propria'], 'Painel operacional resumido do usuario logado.', 'implementado'),
    rota('frequencia', 'Minha frequência', 'app/frequencia', 'meu-vinculo', 40, 'tela-placeholder', 'view-placeholder', true, [PERFIS.MEMBRO, PERFIS.DIRETORIA, PERFIS.SECRETARIA, PERFIS.ADMIN], ['situacao:ver_propria', 'presencas:ler'], 'Frequência própria carregada pela view V2 filtrada no backend.', 'implementado'),
    rota('minhas-apresentacoes', 'Minhas apresentações', 'app/minhas-apresentacoes', 'meu-vinculo', 60, 'tela-placeholder', 'view-placeholder', true, [PERFIS.MEMBRO, PERFIS.DIRETORIA, PERFIS.SECRETARIA, PERFIS.COMUNICACAO, PERFIS.CONSELHO, PERFIS.EGRESSO, PERFIS.ADMIN], ['situacao:ver_propria', 'apresentacoes:ver_propria', 'apresentacoes:ver_ate_saida'], 'Apresentações próprias ou histórico permitido pelo backend.', 'implementado'),
    rota('certificados', 'Meus certificados', 'app/certificados', 'meu-vinculo', 70, 'tela-placeholder', 'view-placeholder', true, LOGADOS, ['certificados:ver_proprios'], 'Certificados próprios emitidos ou liberados.', 'placeholder'),
    rota('inscricoes', 'Minhas inscrições', 'app/inscricoes', 'meu-vinculo', 80, 'tela-placeholder', 'view-placeholder', true, LOGADOS, ['inscricoes:ver_proprias'], 'Inscrições próprias em atividades e processo seletivo.', 'placeholder'),
    rota('participacoes', 'Minhas participações', 'app/participacoes', 'meu-vinculo', 90, 'tela-placeholder', 'view-placeholder', true, LOGADOS, ['participacoes:ver_proprias'], 'Participações próprias em atividades permitidas.', 'placeholder'),
    rota('preferencias', 'Preferências de comunicação', 'app/preferencias', 'meu-vinculo', 100, 'tela-placeholder', 'view-placeholder', false, LOGADOS, ['comunicacoes:preferencias_proprias'], 'Preferências de comunicação e privacidade centralizadas em Configurações.', 'implementado', false),

    rota('atividades', 'Próximas atividades', 'atividades', 'agenda', 10, 'tela-atividades', 'view-atividades', false, PUBLICO, [], 'Atividades futuras ou em andamento, filtradas conforme vínculo e permissões.', 'implementado'),
    rota('historico-atividades', 'Histórico de atividades', 'agenda/historico-atividades', 'agenda', 20, 'tela-atividades', 'view-atividades', true, [PERFIS.MEMBRO, PERFIS.DIRETORIA, PERFIS.SECRETARIA, PERFIS.COMUNICACAO, PERFIS.CONSELHO, PERFIS.ADMIN], [], 'Histórico interno de atividades realizadas, com filtros por ciclo, semestre, tipo e eixo. Participações externas ficam em Meu Vínculo.', 'implementado'),
    rota('calendario', 'Calendário', 'agenda/calendario', 'agenda', 30, 'tela-placeholder', 'view-placeholder', false, PUBLICO, [], 'Visão futura para agenda mensal, eventos, reuniões, simpósios, confraternizações e apresentações.', 'placeholder'),

    rota('admin', 'Painel administrativo', 'admin', 'gestao-geapa', 10, 'tela-placeholder', 'view-placeholder', true, OPERACIONAIS, ['gestao:acessar'], 'Painel operacional conforme perfil e permissões.', 'placeholder'),
    rota('admin-membros', 'Pessoas', 'admin/pessoas', 'gestao-geapa', 20, 'tela-admin-membros', 'view-admin-membros', true, [PERFIS.SECRETARIA, PERFIS.DIRETORIA, PERFIS.ADMIN], ['membros:ler'], 'Consulta operacional de membros autorizada pelo backend.', 'implementado'),
    rota('admin-correcoes-cadastrais', 'Correções cadastrais', 'admin/correcoes-cadastrais', 'gestao-geapa', 25, 'tela-admin-correcoes-cadastrais', 'view-admin-correcoes-cadastrais', true, [PERFIS.SECRETARIA, PERFIS.DIRETORIA, PERFIS.ADMIN], ['membros:analisar_correcoes'], 'Análise e aplicação de solicitações cadastrais autorizadas pelo Core.', 'implementado'),
    rota('admin-solicitacoes-vinculo', 'Solicitações de vínculo', 'admin/membros/solicitacoes-vinculo', 'gestao-geapa', 27, 'tela-admin-solicitacoes-vinculo', 'view-admin-solicitacoes-vinculo', true, [PERFIS.SECRETARIA, PERFIS.DIRETORIA, PERFIS.ADMIN], ['membros:analisar_solicitacoes_vinculo'], 'Análise humana de suspensões e desligamentos voluntários.', 'implementado'),
    rota('admin-atividades', 'Atividades', 'admin/atividades', 'gestao-geapa', 30, 'tela-placeholder', 'view-placeholder', true, OPERACIONAIS, ['atividades:gerir'], 'Criação, edição e operação de atividades.', 'implementado'),
    rota('admin-chamadas', 'Chamadas', 'admin/chamadas', 'gestao-geapa', 40, 'tela-placeholder', 'view-placeholder', true, [PERFIS.SECRETARIA, PERFIS.DIRETORIA, PERFIS.ADMIN], ['presencas:gerir'], 'Registro e acompanhamento de chamadas/presenças.', 'placeholder'),
    rota('admin-frequencia-rh', 'Frequência e RH', 'admin/frequencia-rh', 'gestao-geapa', 50, 'tela-placeholder', 'view-placeholder', true, [PERFIS.SECRETARIA, PERFIS.DIRETORIA, PERFIS.ADMIN], ['justificativas:analisar'], 'Análise operacional e decisão de justificativas conforme permissão.', 'implementado'),
    rota('consulta-providencia', 'Consultar providência individual', 'frequencia/providencia', 'gestao-geapa', 51, 'tela-placeholder', 'view-placeholder', true, [], [], 'Consulta autorizada por pessoa e ciclo.', 'implementado', false),
    rota('admin-justificativas', 'Justificativas', 'admin/justificativas', 'gestao-geapa', 50, 'tela-placeholder', 'view-placeholder', false, [PERFIS.SECRETARIA, PERFIS.DIRETORIA, PERFIS.ADMIN], ['justificativas:analisar'], 'Análise operacional e decisão de justificativas conforme permissão.', 'implementado', false),
    rota('admin-apresentacoes', 'Apresentações', 'admin/apresentacoes', 'gestao-geapa', 60, 'tela-placeholder', 'view-placeholder', true, [PERFIS.SECRETARIA, PERFIS.DIRETORIA, PERFIS.ADMIN], ['apresentacoes:gerir'], 'Gestão operacional de apresentações e materiais.', 'implementado'),
    rota('admin-comunicacoes', 'Comunicações', 'admin/comunicacoes', 'gestao-geapa', 70, 'tela-placeholder', 'view-placeholder', true, [PERFIS.COMUNICACAO, PERFIS.DIRETORIA, PERFIS.ADMIN], ['comunicacoes:gerir', 'mensageria:ler'], 'Comunicados institucionais e comunicações automáticas.', 'implementado'),
    rota('admin-processo-seletivo', 'Processo seletivo', 'admin/processo-seletivo', 'gestao-geapa', 80, 'tela-placeholder', 'view-placeholder', true, [PERFIS.DIRETORIA, PERFIS.SECRETARIA, PERFIS.ADMIN], ['processo_seletivo:gerir'], 'Gestão de processo seletivo e classificações autorizadas.', 'placeholder'),
    rota('painel-diretoria-v2', 'Painel da Diretoria', 'admin/painel-diretoria-v2', 'gestao-geapa', 85, 'tela-placeholder', 'view-placeholder', true, [PERFIS.DIRETORIA, PERFIS.SECRETARIA, PERFIS.ADMIN, PERFIS.ADMIN_TECNICO], ['diretoria:painel_v2', 'diretoria:pendencias', 'sistema:status_v2', 'sistema:admin', 'atividades:gerir', 'membros:ler', 'justificativas:analisar'], 'Painel agregado de pendências, inconsistências e status das rotinas V2.', 'implementado'),
    rota('pendencias-diretoria', 'Pendências da Diretoria', 'admin/pendencias-diretoria', 'gestao-geapa', 90, 'tela-placeholder', 'view-placeholder', true, [PERFIS.DIRETORIA, PERFIS.SECRETARIA, PERFIS.ADMIN], ['diretoria:pendencias', 'membros:ler', 'atividades:gerir', 'justificativas:analisar'], 'Pendências consolidadas em views V2, conforme permissão do backend.', 'implementado'),
    rota('status-v2', 'Status do Sistema V2', 'admin/status-v2', 'gestao-geapa', 100, 'tela-placeholder', 'view-placeholder', true, [PERFIS.DIRETORIA, PERFIS.SECRETARIA, PERFIS.ADMIN], ['sistema:status_v2', 'sistema:admin', 'atividades:gerir', 'membros:ler'], 'Status de atualização das views V2 consumidas pelo Portal.', 'implementado'),
    rota('admin-normas-parametros', 'Normas e parâmetros', 'admin/normas-parametros', 'gestao-geapa', 110, 'tela-placeholder', 'view-placeholder', true, [PERFIS.DIRETORIA, PERFIS.ADMIN], ['parametros:gerir'], 'Normas e parâmetros operacionais sujeitos à autorização.', 'placeholder'),
    rota('admin-configuracoes', 'Configurações', 'admin/configuracoes', 'gestao-geapa', 120, 'tela-placeholder', 'view-placeholder', true, [PERFIS.ADMIN], ['sistema:admin'], 'Configurações técnicas, integrações, usuários, segurança e logs.', 'placeholder')
  ];
  var ALIASES_ROTAS = {
    'admin/comunicacao': 'admin-comunicacoes',
    'admin-comunicacao': 'admin-comunicacoes',
    situacao: 'minha-situacao',
    'minha_situacao': 'minha-situacao',
    app: 'minha-situacao',
    'resumo-vinculo': 'minha-situacao',
    'resumo_do_vinculo': 'minha-situacao',
    'meu-cadastro': 'meu-perfil',
    'app/meu-cadastro': 'meu-perfil',
    cadastro: 'meu-perfil',
    perfil: 'meu-perfil',
    preferencias: 'configuracoes',
    'app/preferencias': 'configuracoes',
    justificativas: 'frequencia',
    'app/justificativas': 'frequencia',
    atividades: 'atividades',
    agenda: 'atividades',
    'atividades-abertas': 'atividades',
    'atividades-internas': 'historico-atividades',
    documentos: 'normas',
    'termos-de-uso': 'normas',
    'politica-de-privacidade': 'normas',
    materiais: 'atividades',
    membros: 'membros-publicos',
    gestao: 'admin',
    diretoria: 'diretoria-publica',
    administracao: 'admin-configuracoes',
    logs: 'admin-configuracoes'
  };
  var rotaAtual = 'inicio';
  var inicializado = false;
  var ignorarProximoHash = false;
  var ultimaAssinaturaSidebar = null;
  var ultimaAssinaturaShell = null;
  var ultimoEscopoMenu = '';
  var ultimoAutenticadoMenu = false;
  var ultimoNavElemento = null;

  ROTAS_PORTAL.push(rota('eixos-tematicos','Eixos temáticos','eixos-tematicos','publico',75,'tela-placeholder','view-placeholder',false,[],[],'Guia orientativo dos oito eixos oficiais.','implementado'));
  ROTAS_PORTAL.push(rota('admin-eixos-tematicos','Eixos temáticos','admin/eixos-tematicos','gestao-geapa',31,'tela-placeholder','view-placeholder',true,[],[],'Consulta dos eixos oficiais.','implementado',false));
  [['identity','Identidade e referências institucionais'],['parameters','Parâmetros operacionais'],['norms','Normas e documentos'],['governance','Governança e deliberações'],['privacy','Privacidade e LGPD']].forEach(([id,label],i)=>ROTAS_PORTAL.push(rota('institutional-'+id,label,'admin/gestao-institucional/'+id,'gestao-geapa',27+i,'tela-placeholder','view-placeholder',true,[],[],'Gestão centralizada da identidade institucional, canais, vinculações e catálogo acadêmico.','implementado',i===0)));
  ROTAS_PORTAL.push(rota('perfis-permissoes','Perfis e permissões','admin/pessoas/perfis-permissoes','gestao-geapa',26,'tela-placeholder','view-placeholder',true,[],[],'Consulta dos perfis e condições de acesso.','implementado',false));
  ROTAS_PORTAL.push(rota('diretoria-competencias','Cargos e competências','admin/vigencias/cargos','gestao-geapa',25,'tela-placeholder','view-placeholder',true,[],[],'Atribuições e acessos efetivos da gestão.','implementado'));
  ROTAS_PORTAL.push(rota('historico-diretorias','Histórico de Diretorias','admin/vigencias/diretorias','gestao-geapa',25,'tela-placeholder','view-placeholder',true,[],[],'Gestões, composições e documentos históricos.','implementado',false));
  ROTAS_PORTAL.push(rota('admin-ciclos-semestres','Ciclos de atividades','admin/vigencias','gestao-geapa',25,'tela-ciclos-semestres','view-ciclos-semestres',true,[],[],'Cadastro e parâmetros dos ciclos.','implementado'));
  ROTAS_PORTAL.push(rota('admin-semestres-letivos','Semestres letivos','admin/vigencias/semestres','gestao-geapa',25,'tela-ciclos-semestres','view-ciclos-semestres',true,[],[],'Cadastro de semestres e associações aos ciclos.','implementado',false));
  ROTAS_PORTAL.push(rota('minha-atuacao','Minha atuação','app/minha-atuacao','meu-vinculo',25,'tela-minha-atuacao','view-minha-atuacao',true,[],[],'Vínculo e funções próprias.','implementado',false));
  function publicV2Enabled(page) {
    return global.PortalPublicData && global.PortalPublicData.isEnabled(page);
  }

    ROTAS_PORTAL.push(rota('equipe', 'Equipe', 'equipe', 'publico', 40,
      'tela-placeholder', 'view-placeholder', false, PUBLICO, [], 'Composição institucional com publicação autorizada.', 'implementado'));

  if (publicV2Enabled()) {
    ROTAS_PORTAL.push(rota('producao-cientifica', 'Produção Científica', 'producao-cientifica', 'publico', 30,
      'tela-placeholder', 'view-placeholder', false, PUBLICO, [], 'Em preparação.', 'placeholder'));

    ROTAS_PORTAL.forEach(function(item) {
      if (item.id === 'parceiros') { item.label = 'Apoio e Parcerias'; item.ordem = 50; }
      if (item.id === 'processo-seletivo') { item.label = 'Processo Seletivo'; item.ordem = 60; }
      if (item.id === 'contato') item.ordem = 80;
    });
  }

  function publicV2MenuVisible(item) {
    if (['diretoria-publica', 'orientadores', 'membros-publicos'].includes(item.id)) return false;
    if (!publicV2Enabled()) return true;
    if (publicV2Enabled('about') && ['historia', 'normas'].indexOf(item.id) >= 0) return false;
    if (['diretoria-publica', 'orientadores', 'membros-publicos', 'interesse'].indexOf(item.id) >= 0) return false;
    var futureFlags = { parceiros: 'partners', 'producao-cientifica': 'science',
      'processo-seletivo': 'selection', contato: 'contact' };
    return !futureFlags[item.id] || publicV2Enabled(futureFlags[item.id]);
  }

  function iniciar() {
    if (inicializado || typeof document === 'undefined') {
      return;
    }

    inicializado = true;
    renderizarMenu();
    registrarEventos();
    sincronizarRotaComHash();
    if (!obterRotaPorHash()) {
      irPara('inicio', { atualizarHash: false, origem: 'inicial' });
    }
    atualizarMenu();
  }

  function rota(id, label, path, grupoMenu, ordem, sectionId, viewClass, requerLogin, perfisPermitidos, permissoesNecessarias, descricao, status, mostrarNoMenu) {
    return {
      id: id,
      label: label,
      path: path,
      viewClass: viewClass,
      sectionId: sectionId,
      grupoMenu: grupoMenu,
      perfisPermitidos: perfisPermitidos || [],
      permissoesNecessarias: permissoesNecessarias || [],
      requerLogin: requerLogin === true,
      mostrarNoMenu: mostrarNoMenu !== false,
      ordem: ordem,
      descricao: descricao || '',
      status: status || 'placeholder'
    };
  }

  function registrarEventos() {
    document.addEventListener('click', function navegarPorAtributo(evento) {
      var alvo = evento.target.closest('[data-route-target]');

      if (!alvo || alvo.disabled) {
        return;
      }

      evento.preventDefault();
      irPara(alvo.getAttribute('data-route-target'));
    });

    global.addEventListener('hashchange', function navegarPorHash() {
      if (ignorarProximoHash) {
        ignorarProximoHash = false;
        return;
      }

      sincronizarRotaComHash();
    });
  }

  function sincronizarRotaComHash() {
    var hashBruto = obterHashBruto_();
    var idRota = obterRotaPorHash();

    if (['app/minhas-funcoes','minhas-funcoes','app/minha-diretoria','minha-diretoria'].includes(hashBruto)) { irPara('minha-atuacao',{atualizarHash:true,substituirHash:true}); return; }
    if (hashBruto === 'app/preferencias' || hashBruto === 'preferencias') {
      irPara('configuracoes', {
        atualizarHash: true,
        substituirHash: true,
        subpath: 'notificacoes',
        motivo: 'preferencias-centralizadas'
      });
      return;
    }
    if (hashBruto === 'app/justificativas' || hashBruto === 'justificativas') {
      irPara('frequencia', {
        atualizarHash: true,
        substituirHash: true,
        motivo: 'justificativas-redirecionadas'
      });
      return;
    }

    if (idRota) {
      irPara(idRota, { atualizarHash: false, origem: 'hash' });
    }
  }

  function restoreCurrentRoute(options) {
    var routeId = obterRotaPorHash();
    if (!routeId) return irPara('inicio', { atualizarHash: false, motivo: 'sem-rota-restauravel' });
    return irPara(routeId, Object.assign({}, options || {}, { atualizarHash: false }));
  }

  function irPara(idRota, opcoes) {
    var idBruto = String(idRota || '').trim();
    var subpathDerivado = '';
    if (idBruto === 'preferencias' || idBruto === 'app/preferencias') {
      subpathDerivado = 'notificacoes';
      opcoes = Object.assign({}, opcoes || {}, { atualizarHash: true, substituirHash: true, subpath: 'notificacoes', motivo: 'preferencias-centralizadas' });
    } else if (/^configuracoes\/([a-z0-9-]+)$/i.test(idBruto)) {
      subpathDerivado = idBruto.split('/')[1].toLowerCase();
      opcoes = Object.assign({}, opcoes || {}, { subpath: subpathDerivado });
    } else if (opcoes && opcoes.subpath) {
      subpathDerivado = String(opcoes.subpath).trim().toLowerCase();
    }
    var rota = resolverRota(idRota);
    var anterior = rotaAtual;
    var detalhes = opcoes || {};
    var sessao = getSessaoAtual();
    var acesso;

    if (!rota) {
      renderAccessDenied({ label: String(idRota || 'Rota') }, MOTIVOS_ACESSO.ROTA_INEXISTENTE);
      aplicarViewAcessoNegado();
      fecharMenu();
      return false;
    }

    acesso = resolveRouteAccess(sessao, rota);
    // The unified landing page may select an allowed section; legacy and explicit
    // subsection links still fail closed under their own original authorization.
    if (!acesso.ok && String(idRota) === 'admin/vigencias') {
      var boardRoute = resolverRota('diretoria-competencias');
      var boardAccess = resolveRouteAccess(sessao, boardRoute);
      if (boardAccess.ok) { rota = boardRoute; acesso = boardAccess; }
    }

    if (!acesso.ok && acesso.reason === MOTIVOS_ACESSO.PORTAL_INATIVO && rota.id !== 'inicio') {
      rota = resolverRota('inicio');
      acesso = resolveRouteAccess(sessao, rota);
      detalhes = Object.assign({}, detalhes, {
        atualizarHash: true,
        motivo: 'portal-inativo-redirecionado',
        substituirHash: true
      });
    }

    if (!acesso.ok && accessIsPending(global.PortalDevContext)) {
      var pending = document.getElementById('access-denied-content');
      if(pending){pending.innerHTML='<p class="intro" role="status" aria-busy="true">Validando acesso…</p>';}
      aplicarViewAcessoNegado();
      atualizarHashDaRota(rota, detalhes);
      fecharMenu();
      return false;
    }

    if (!acesso.ok) {
      renderAccessDenied(rota, acesso.reason);
      aplicarViewAcessoNegado();
      atualizarMenu();
      atualizarHashDaRota(rota, detalhes);
      fecharMenu();
      emitirEvento('portal:navigationdenied', {
        rota: rota,
        anterior: anterior,
        motivo: acesso.reason,
        sessao: sessao
      });
      return false;
    }

    aplicarRota(rota);
    rotaAtual = rota.id;
    atualizarMenu();
    atualizarHashDaRota(rota, detalhes);
    fecharMenu();
    emitirEvento('portal:navigationchange', {
      rota: rota,
      anterior: anterior,
      motivo: detalhes.motivo || '',
      subpath: subpathDerivado || (rota.id === 'configuracoes' ? obterCategoriaConfiguracoesDaHash_() : ''),
      sessao: sessao
    });

    return true;
  }

  function aplicarRota(rota) {
    var app = document.getElementById('portal-app');

    if (!app) {
      return;
    }

    limparViews(app);

    if (rota.viewClass) {
      app.classList.add(rota.viewClass);
    }
    if (app.dataset) {
      app.dataset.routePublic = (!rota.requerLogin && rota.id !== 'login') ? 'true' : 'false';
      app.dataset.routeId = rota.id || '';
    }

    mostrarSecao(rota.sectionId);

    if (rota.status === 'placeholder') {
      renderPlaceholderRoute(rota, getSessaoAtual());
    }
  }

  function aplicarViewAcessoNegado() {
    var app = document.getElementById('portal-app');

    if (!app) {
      return;
    }

    limparViews(app);
    app.classList.add('view-access-denied');
    mostrarSecao('tela-acesso-negado');
  }

  function limparViews(app) {
    getRotasInternas().forEach(function limpar(rota) {
      if (rota.viewClass) {
        app.classList.remove(rota.viewClass);
      }

      if (rota.sectionId) {
        var secaoRota = document.getElementById(rota.sectionId);

        if (secaoRota) {
          secaoRota.hidden = true;
        }
      }
    });

    app.classList.remove('view-access-denied');
  }

  function mostrarSecao(sectionId) {
    var secao = sectionId ? document.getElementById(sectionId) : null;

    if (secao) {
      secao.hidden = false;
    }

    if (sectionId === 'tela-placeholder') {
      var placeholderContent = document.getElementById('placeholder-content');

      if (placeholderContent) {
        placeholderContent.hidden = false;
      }
    }
  }

  function resolveRouteAccess(sessao, rota) {
 // A rota global de configuracoes locais e publica para visitantes e membros, mesmo durante transicoes de vinculo.
 if(rota?.id==='configuracoes')return {ok:true,reason:''};
 // Subsections inherit the exact existing authorization, including expiring hints.
 if(rota?.id==='admin-semestres-letivos')return resolveRouteAccess(sessao,resolverRota('admin-ciclos-semestres'));
 if(rota?.id==='historico-diretorias')return resolveRouteAccess(sessao,resolverRota('diretoria-competencias'));
 const hints=global.PortalDevContext?.act?.navigation;
 if(rota?.grupoMenu==='gestao-geapa'&&hints?.schemaVersion==='admin-navigation-hints-v1'&&Object.prototype.hasOwnProperty.call(hints.routes||{},rota.id)&&(!(hints.validUntil>Date.now())||hints.routes[rota.id]!==true))return {ok:false,reason:'PERMISSAO_INSUFICIENTE'};
 if(global.PortalDevContext?.enrollment&&!['ingresso','login'].includes(rota?.id))return {ok:false,reason:'FEATURE_DISABLED'};
  if(['ingresso','sobre','historia','normas','contato','eixos-tematicos','equipe','diretoria-publica','membros-publicos','orientadores'].includes(rota?.id))return {ok:true,reason:''};
 if(rota?.id==='admin-conteudo-publico'){if(!global.PortalDevContext?.authenticated)return {ok:false,reason:MOTIVOS_ACESSO.NOT_AUTHENTICATED};return {ok:!!global.PortalDevContext?.act?.available&&hints?.routes?.['admin-conteudo-publico']===true&&hints.validUntil>Date.now(),reason:'PERMISSAO_INSUFICIENTE'};}
 if(rota?.id==='admin-comunicacoes'){if(!global.PortalDevContext?.authenticated)return {ok:false,reason:MOTIVOS_ACESSO.NOT_AUTHENTICATED};return {ok:hints?.schemaVersion==='admin-navigation-hints-v1'&&hints.routes?.['admin-comunicacoes']===true&&hints.validUntil>Date.now(),reason:'PERMISSAO_INSUFICIENTE'};}
 if(global.PortalDevContext?.members?.restrictedTracking&&!['inicio','login','minha-situacao'].includes(rota?.id)&&!(rota?.id==='minhas-apresentacoes'&&global.PortalDevContext?.act?.materialOnly))return {ok:false,reason:'FEATURE_DISABLED'};

 if(rota?.id==='admin-correcoes-cadastrais')return {ok:!!global.PortalDevContext?.members?.available&&!!global.PortalDevContext.members.canReviewCorrections,reason:'FEATURE_DISABLED'};
 if(rota?.id==='admin-membros')return {ok:!!global.PortalDevContext?.members?.available&&!!(global.PortalDevContext.members.canRegister||global.PortalDevContext.members.canSuperviseEnrollment||global.PortalDevContext.members.canReadDirectory),reason:'FEATURE_DISABLED'};
 if(rota?.id==='admin-solicitacoes-vinculo')return {ok:!!global.PortalDevContext?.members?.available&&!!global.PortalDevContext.members.canReview,reason:'FEATURE_DISABLED'};
 if(rota?.id==='consulta-providencia')return {ok:!!global.PortalDevContext?.authenticated,reason:'NOT_AUTHENTICATED'};
 // The shell contains no private data; its independent reader validates its own policy.
 if(rota?.id?.startsWith('institutional-'))return {ok:!!global.PortalDevContext?.authenticated,reason:'NOT_AUTHENTICATED'};
 if(['perfis-permissoes','diretoria-competencias','admin-eixos-tematicos'].includes(rota?.id))return {ok:!!global.PortalDevContext?.act?.available&&global.PortalDevContext.act.board,reason:'FEATURE_DISABLED'};
 if(rota?.id==='admin-ciclos-semestres')return {ok:!!global.PortalDevContext?.act?.available&&!!global.PortalGeapaAuth?.canConfigureActivity(),reason:'FEATURE_DISABLED'};
 if(!rota)return {ok:false,reason:MOTIVOS_ACESSO.ROTA_INEXISTENTE};
 if(['inicio','login'].includes(rota.id))return {ok:true,reason:''};
 if(['atividades','historico-atividades','frequencia','minhas-apresentacoes','admin-apresentacoes','admin-justificativas','admin-frequencia-rh','admin-atividades'].includes(rota.id))return {ok:!!global.PortalDevContext?.act?.available&&(!global.PortalDevContext.act.materialOnly||rota.id==='minhas-apresentacoes')&&(!['admin-atividades','admin-justificativas','admin-frequencia-rh','admin-apresentacoes'].includes(rota.id)||global.PortalDevContext.act.board),reason:'FEATURE_DISABLED'};
 if(!['meu-perfil','minha-situacao','minha-atuacao'].includes(rota.id))return {ok:false,reason:'PENDENTE_DE_MIGRACAO_PRIVILEGIADA'};
 return {ok:!!global.PortalDevContext?.authenticated,reason:global.PortalDevContext?.authenticated?'':'NOT_AUTHENTICATED'};
 }

  function hasPermission(sessao, permissao) {
    var mapa = sessao && sessao.permissoesMapa ? sessao.permissoesMapa : {};

    return mapa[permissao] === true;
  }

  function hasAnyProfile(sessao, perfis) {
    var perfisSessao = sessao && Array.isArray(sessao.perfisPortal)
      ? sessao.perfisPortal
      : [PERFIS.VISITANTE];

    if (!perfis || !perfis.length) {
      return true;
    }

    return perfis.some(function verificarPerfil(perfil) {
      return perfisSessao.indexOf(perfil) >= 0;
    });
  }

  function hasRoutePermission(sessao, rota) {
    var necessarias = rota.permissoesNecessarias || [];

    if (!necessarias.length) {
      return true;
    }

    if (!sessao || !Array.isArray(sessao.permissoes) || !sessao.permissoes.length) {
      return !rota.requerLogin ||
        !ehVisitanteTecnico(sessao) ||
        permiteFallbackVisitanteTecnico(rota);
    }

    if (!sessao.permissoes.some(ehPermissaoCanonica)) {
      return true;
    }

    return necessarias.some(function verificarPermissao(permissao) {
      return hasPermission(sessao, permissao);
    });
  }

  function ehVisitanteTecnico(sessao) {
    var perfis = sessao && Array.isArray(sessao.perfisPortal)
      ? sessao.perfisPortal
      : [];

    return sessao &&
      sessao.autenticado === true &&
      perfis.indexOf(PERFIS.VISITANTE) >= 0 &&
      perfis.length === 1;
  }

  function permiteFallbackVisitanteTecnico(rota) {
    return [
      'app',
      'meu-perfil',
      'inscricoes',
      'preferencias'
    ].indexOf(rota.id) >= 0;
  }

  function ehPermissaoCanonica(permissao) {
    return String(permissao || '').indexOf(':') > 0;
  }

  function getAllowedRoutes(sessao) {
    return ROTAS_PORTAL.filter(function filtrarRota(rota) {
      var sessaoAtual = sessao || getSessaoAtual();
      return rota.mostrarNoMenu &&
        (!rota.id.startsWith('institutional-')||!!global.PortalDevContext?.act?.board||!!global.PortalDevContext?.members?.canReadDirectory) &&
        publicV2MenuVisible(rota) &&
        routeFeatureEnabled(rota) &&
        resolveRouteAccess(sessaoAtual, rota).ok;
    }).sort(ordenarRotas);
  }

  function routeFeatureEnabled(rota) {
    var config = global.PortalGeapaConfig || {};
    var readOnly = config.READ_ONLY_MODE === true;
    var gestaoPermitidaNoHomolog = ['admin-membros', 'admin-correcoes-cadastrais', 'admin-solicitacoes-vinculo', 'admin-justificativas'];
    if (readOnly && rota.grupoMenu === 'gestao-geapa' && gestaoPermitidaNoHomolog.indexOf(rota.id) < 0) return false;
    if (rota.id === 'admin-atividades' && config.ENABLE_ACTIVITY_MANAGEMENT === false) return false;
    if (rota.id === 'admin-correcoes-cadastrais' && config.ENABLE_PROFILE_UPDATES !== true) return false;
    if (rota.id === 'admin-solicitacoes-vinculo' && config.ENABLE_VINCULO_REQUESTS !== true) return false;
    if (rota.id === 'admin-justificativas' && config.ENABLE_JUSTIFICATIVAS === false) return false;
    return true;
  }

  function getMenuRoutes(sessao) {
    var routes = getAllowedRoutes(sessao), editorial = global.PortalPublicAdmin;
    var route = resolverRota('admin-conteudo-publico');
    // O perfil apenas mantem o atalho para consultar acesso. O guard e o backend
    // continuam exigindo a permissao editorial confirmada para liberar o editor.
    if (editorial && editorial.isEnabled() && editorial.getAccessStatus && sessao.autenticado &&
        sessao.portalAtivo !== false && hasAnyProfile(sessao, route.perfisPermitidos) && routeFeatureEnabled(route) &&
        ['UNCHECKED', 'CHECKING', 'UNAVAILABLE', 'SESSION_EXPIRED'].indexOf(editorial.getAccessStatus()) >= 0 &&
        !routes.some(function(item) { return item.id === route.id; })) routes.push(route);
    if(global.PortalAdminNavigation)routes=global.PortalAdminNavigation.sideRoutes(routes,ROTAS_PORTAL,r=>routeFeatureEnabled(r)&&resolveRouteAccess(sessao,r).ok&&(!r.id.startsWith('institutional-')||!!global.PortalDevContext?.act?.board||!!global.PortalDevContext?.act?.institutionalOnly||(global.PortalDevContext?.act?.navigation?.validUntil>Date.now()&&global.PortalDevContext?.act?.navigation?.routes?.[r.id]===true)),global.PortalAdminNavigation.isDirector());
    return routes.sort(ordenarRotas);
  }

  function calcularAssinaturaMenu(sessao, rotasPermitidas) {
    var gruposOrdenados = GRUPOS_MENU.slice().sort(ordenarGrupos);
    var director = Boolean(global.PortalAdminNavigation?.isDirector());
    var escopo = String(global.PortalDevContext?.identityScope || '');
    var grupos = gruposOrdenados.map(function (grupo) {
      var itens = rotasPermitidas.filter(function (rota) {
        return rota.grupoMenu === grupo.id;
      }).map(function (rota) {
        var restrito = director && (!routeFeatureEnabled(rota) || !resolveRouteAccess(sessao, rota).ok);
        return [rota.id, rota.label, restrito ? 1 : 0];
      });
      return [grupo.id, itens];
    }).filter(function (g) { return g[1].length > 0; });
    var sidebar = JSON.stringify({
      autenticado: Boolean(sessao && sessao.autenticado),
      escopo: escopo,
      director: director,
      grupos: grupos
    });
    var pessoais = rotasPermitidas.filter(function (rota) {
      return rota.grupoMenu === 'meu-vinculo' && rota.status === 'implementado';
    }).map(function (rota) { return rota.id; });
    var shell = JSON.stringify({
      sidebar: sidebar,
      pendente: Boolean(sessao && sessao.autenticado && accessIsPending(global.PortalDevContext)),
      pessoais: pessoais
    });
    return { sidebar: sidebar, shell: shell, escopo: escopo, autenticado: Boolean(sessao && sessao.autenticado) };
  }

  function capturarEstadoGruposMenu(nav) {
    var estado = {};
    if (!nav || typeof nav.querySelectorAll !== 'function') {
      return estado;
    }
    Array.prototype.forEach.call(nav.querySelectorAll('details[data-nav-group]'), function (det) {
      var id = det.getAttribute('data-nav-group');
      if (id) estado[id] = Boolean(det.open);
    });
    return estado;
  }

  function capturarFocoMenu(nav) {
    var ativo = typeof document !== 'undefined' ? document.activeElement : null;
    if (!nav || !ativo || (typeof nav.contains === 'function' && !nav.contains(ativo))) {
      return '';
    }
    var rota = ativo.getAttribute && ativo.getAttribute('data-route-target');
    if (rota) return '[data-route-target="' + rota.replace(/"/g, '\\"') + '"]';
    var grupo = ativo.getAttribute && ativo.getAttribute('data-nav-group-toggle');
    if (grupo) return '[data-nav-group-toggle="' + grupo.replace(/"/g, '\\"') + '"]';
    return '';
  }

  function renderizarMenu() {
    var nav = document.querySelector('[data-portal-nav]');
    var botaoSair = document.getElementById('sair');
    var sessao = getSessaoAtual();
    var rotasPermitidas = getMenuRoutes(sessao);
    var assinatura = calcularAssinaturaMenu(sessao, rotasPermitidas);

    if (!nav) {
      return;
    }

    if (nav === ultimoNavElemento && ultimaAssinaturaSidebar === assinatura.sidebar && nav.children && nav.children.length > 0) {
      if (botaoSair) {
        botaoSair.hidden = !sessao.autenticado;
      }
      atualizarAcoesCabecalho(sessao);
      if (ultimaAssinaturaShell !== assinatura.shell) {
        ultimaAssinaturaShell = assinatura.shell;
        emitirEvento('portal:menuupdated', {});
      }
      destacarRotaAtual();
      return;
    }

    var mesmaIdentidade = (assinatura.autenticado && ultimoAutenticadoMenu &&
      ((assinatura.escopo && assinatura.escopo === ultimoEscopoMenu) || (!assinatura.escopo && !ultimoEscopoMenu))) ||
      (!assinatura.autenticado && !ultimoAutenticadoMenu && nav === ultimoNavElemento);
    var gruposAbertos = mesmaIdentidade ? capturarEstadoGruposMenu(nav) : {};
    var seletorFoco = mesmaIdentidade ? capturarFocoMenu(nav) : '';

    var gruposHtml = GRUPOS_MENU.slice().sort(ordenarGrupos).map(function montarGrupo(grupo) {
      var rotasDoGrupo = rotasPermitidas.filter(function filtrarPorGrupo(rota) {
        return rota.grupoMenu === grupo.id;
      });

      if (!rotasDoGrupo.length) {
        return '';
      }

      var aberto = Object.prototype.hasOwnProperty.call(gruposAbertos, grupo.id)
        ? gruposAbertos[grupo.id]
        : grupo.abertoPadrao !== false;

      return [
        '<details class="nav-group" data-nav-group="',
        escaparHtml(grupo.id),
        '"',
        aberto ? ' open' : '',
        '>',
        '<summary class="nav-group-title" data-nav-group-toggle="',
        escaparHtml(grupo.id),
        '" title="',
        escaparHtml(grupo.label),
        '" aria-label="',
        escaparHtml(grupo.label),
        '">',
        '<span class="nav-group-icon" aria-hidden="true">',
        navIconSvg(GRUPO_ICONES[grupo.id] || 'layers', 18),
        '</span>',
        '<span class="nav-group-label">' + escaparHtml(grupo.label) + '</span>',
        '<span class="nav-group-arrow" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" class="geapa-svg-icon" aria-hidden="true" focusable="false"><path d="m6 9 6 6 6-6"/></svg></span>',
        '</summary>',
        '<div class="nav-group-items">',
        rotasDoGrupo.map(montarBotaoMenu).join(''),
        '</div>',
        '</details>'
      ].join('');
    }).join('');

    nav.innerHTML = gruposHtml || '<p class="nav-empty">Nenhuma área disponível.</p>';
    ultimoNavElemento = nav;
    ultimaAssinaturaSidebar = assinatura.sidebar;
    ultimaAssinaturaShell = assinatura.shell;
    ultimoEscopoMenu = assinatura.escopo;
    ultimoAutenticadoMenu = assinatura.autenticado;
    if (seletorFoco && typeof nav.querySelector === 'function') {
      var alvoFoco = nav.querySelector(seletorFoco);
      if (alvoFoco && typeof alvoFoco.focus === 'function') {
        alvoFoco.focus({ preventScroll: true });
      }
    }
    if (botaoSair) {
      botaoSair.hidden = !sessao.autenticado;
    }
    atualizarAcoesCabecalho(sessao);
    emitirEvento('portal:menuupdated',{});
    destacarRotaAtual();
  }

  function atualizarAcoesCabecalho(sessao) {
    var autenticado = Boolean(sessao && sessao.autenticado);
    var pendente = autenticado && accessIsPending(sessao);
    var acoes = document.querySelector('.header-session');
    var homeGuest = document.querySelector('#tela-inicio [data-home-guest-actions]');
    var homeMember = document.querySelector('#tela-inicio [data-home-member-actions]');
    var homeLoginBtn = document.querySelector('#tela-inicio [data-route-target="login"]');

    if (acoes) {
      acoes.hidden = autenticado;
    }
    if (homeGuest) {
      homeGuest.hidden = autenticado;
    }
    if (homeLoginBtn && !homeGuest) {
      homeLoginBtn.hidden = autenticado;
    }
    if (homeMember) {
      homeMember.hidden = !autenticado || pendente;
    }
  }

  function montarBotaoMenu(rota) {
    if(global.PortalAdminNavigation?.isDirector()&&(!routeFeatureEnabled(rota)||!resolveRouteAccess(getSessaoAtual(),rota).ok))return global.PortalAdminNavigation.restricted(rota.label);
    return [
      '<button class="nav-button" type="button" data-route-target="',
      escaparHtml(rota.id),
      '" title="',
      escaparHtml(rota.label),
      '" aria-label="',
      escaparHtml(rota.label),
      '">',
      '<span class="nav-item-icon" aria-hidden="true">',
      navIconSvg(ROTA_ICONES[rota.id] || 'fileText', 16),
      '</span>',
      '<span class="nav-item-label">',
      escaparHtml(rota.label),
      '</span>',
      '</button>'
    ].join('');
  }

  function atualizarMenu() {
    renderizarMenu();
  }

  function destacarRotaAtual() {
    if (typeof document.querySelectorAll !== 'function') {
      return;
    }
    Array.prototype.forEach.call(document.querySelectorAll('[data-route-target]'), function destacar(botao) {
      var target=normalizarIdRota(botao.getAttribute('data-route-target'));
      var ativo=global.PortalAdminNavigation?.isModuleActive(target,rotaAtual)??(target===rotaAtual);

      botao.classList.toggle('active', ativo);
      botao.setAttribute('aria-current', ativo ? 'page' : 'false');
    });
    Array.prototype.forEach.call(document.querySelectorAll('.portal-nav .nav-group'), function marcarGrupo(grupo) {
      var ativoGrupo = Boolean(grupo.querySelector('.nav-button.active, [aria-current="page"]'));
      grupo.classList.toggle('has-active', ativoGrupo);
    });
  }

  function renderPlaceholderRoute(rota, sessao) {
    var container = document.getElementById('placeholder-content');
    var conteudo;

    if (!container) {
      return;
    }

    conteudo = [
      '<p class="eyebrow">',
      escaparHtml(obterLabelGrupo(rota.grupoMenu)),
      '</p>',
      '<h2>',
      escaparHtml(rota.label),
      '</h2>',
      '<p class="intro">',
      escaparHtml(rota.descricao),
      '</p>'
    ];

    if (deveMostrarPoliticaVisual()) {
      conteudo = conteudo.concat([
        '<div class="route-policy-card">',
        '<h3>Política visual desta rota</h3>',
        '<dl class="route-policy-list">',
        montarLinhaPolitica('Status', rota.status === 'placeholder' ? 'Tela futura / placeholder' : rota.status),
        montarLinhaPolitica('Perfil atual', sessao.perfilPortalEfetivo || 'VISITANTE'),
        montarLinhaPolitica('Perfis permitidos', (rota.perfisPermitidos || []).join(', ')),
        montarLinhaPolitica('Permissões da rota', (rota.permissoesNecessarias || []).join(', ') || 'Nenhuma'),
        '</dl>',
        '</div>'
      ]);
    }

    container.innerHTML = conteudo.join('');
  }

  function deveMostrarPoliticaVisual() {
    var config = global.PortalGeapaConfig || {};

    return config.SHOW_ROUTE_POLICY === true || config.ROUTE_DEBUG === true;
  }

  function renderAccessDenied(rota, reason) {
    var container = document.getElementById('access-denied-content');
    var mensagem = obterMensagemAcessoNegado(reason, getSessaoAtual());
    var destino = reason === MOTIVOS_ACESSO.NOT_AUTHENTICATED ? 'login' : 'inicio';
    var rotuloBotao = reason === MOTIVOS_ACESSO.NOT_AUTHENTICATED ? 'Voltar para o login' : 'Ir para o início';

    if (!container) {
      return;
    }

    var editorial = global.PortalPublicAdmin;
    if (rota.id === 'admin-conteudo-publico' && editorial && editorial.isEnabled() && editorial.renderAccessGate) {
      editorial.renderAccessGate(container);
      return;
    }

    var dsCallout = global.PortalDesign && typeof global.PortalDesign.callout === 'function'
      ? global.PortalDesign.callout({ tone: 'unauthorized', title: rota.label || 'Rota indisponível', message: mensagem, role: 'note' })
      : '';

    container.innerHTML = [
      '<p class="eyebrow">Acesso restrito</p>',
      dsCallout ? dsCallout : (
        '<h2>' + escaparHtml(rota.label || 'Rota indisponível') + '</h2>' +
        '<p class="intro">' + escaparHtml(mensagem) + '</p>'
      ),
      rota.id === 'admin-frequencia-rh' && resolveRouteAccess(getSessaoAtual(), resolverRota('consulta-providencia')).ok
        ? '<p><a href="#/frequencia/providencia">Consultar providência individual</a></p>' : '',
      '<button class="secondary-button" type="button" data-route-target="',
      destino,
      '">',
      rotuloBotao,
      '</button>'
    ].join('');
  }

  function obterMensagemAcessoNegado(reason, sessao) {
    if (reason === MOTIVOS_ACESSO.NOT_AUTHENTICATED) {
      return 'Faça login para acessar esta área.';
    }

    if (reason === MOTIVOS_ACESSO.PORTAL_INATIVO) {
      return sessao && sessao.mensagemBloqueio
        ? sessao.mensagemBloqueio
        : 'Seu e-mail nao esta liberado para acessar o Portal GEAPA ou nao possui vinculo ativo no grupo. Entre com o mesmo e-mail cadastrado junto ao GEAPA.';
    }

    if (reason === MOTIVOS_ACESSO.PERMISSAO_INSUFICIENTE) {
      return 'Seu perfil atual não possui permissão para acessar esta área.';
    }

    if (reason === MOTIVOS_ACESSO.ROTA_INEXISTENTE) {
      return 'Área indisponível no Portal GEAPA.';
    }

    if (reason === MOTIVOS_ACESSO.FEATURE_DISABLED) {
      return 'Esta area esta desativada neste ambiente.';
    }

    return 'Seu perfil atual não possui acesso a esta área.';
  }

  function getSessaoAtual() {return {autenticado:!!global.PortalDevContext?.authenticated,portalAtivo:true,usuarioResolvido:true,perfisPortal:[],permissoesMapa:{}};}

  function resolverRota(idRota) {
    var idNormalizado = normalizarIdRota(idRota);

    return ROTAS_PORTAL.find(function encontrarRota(rota) {
      return rota.id === idNormalizado || rota.path === idNormalizado;
    }) || null;
  }

  function normalizarIdRota(idRota) {
    var id = String(idRota || '').trim();
    if (id === 'preferencias' || id === 'app/preferencias') return 'configuracoes';
    if (/^configuracoes(?:\/[a-z0-9-]+)?$/i.test(id)) return 'configuracoes';
    if (/^(?:documentos|normas)\/(?:[a-z0-9][a-z0-9_-]{1,62}[a-z0-9])?$/i.test(id)) return 'normas';
    if(id==='admin/ciclos-semestres'||id==='admin/vigencias/ciclos')return 'admin-ciclos-semestres';
    if(id==='admin/diretoria-competencias')return 'diretoria-competencias';
    if(['app/meu-vinculo','meu-vinculo','app/minha-situacao','minha-atuacao','app/minha-atuacao','app/minhas-funcoes','minhas-funcoes','app/minha-diretoria','minha-diretoria'].includes(id))return 'minha-situacao';
    if(['admin/membros','admin/pessoas'].includes(id))return 'admin-membros';
    if (['app/minhas-funcoes','minhas-funcoes','app/minha-diretoria','minha-diretoria','app/minha-atuacao'].includes(id)) return 'minha-atuacao';

    if (publicV2Enabled('about') && ['historia', 'normas', 'documentos'].indexOf(id) >= 0) return 'sobre';
    if(publicV2Enabled()&&['diretoria','diretoria-publica'].includes(id))return 'diretoria-publica';
    if(publicV2Enabled()&&['membros','membros-publicos'].includes(id))return 'membros-publicos';

    return ALIASES_ROTAS[id] || id;
  }

  function obterRotaPorHash() {
    var hash = obterHashBruto_();

    if (!hash) {
      return '';
    }

    return normalizarIdRota(hash);
  }

  function obterHashBruto_() {
    return String(global.location.hash || '').replace(/^#\/?/, '').trim().split('?')[0];
  }

  function obterCategoriaConfiguracoesDaHash_() {
    var raw = String(global.location.hash || '').replace(/^#\/?/, '').trim();
    var parts = raw.split('?');
    var pathPart = parts[0] || '';
    var match = /^configuracoes\/([a-z0-9-]+)$/i.exec(pathPart);
    if (match) return match[1].toLowerCase();
    if (/^configuracoes$/i.test(pathPart) && parts[1]) {
      var params = new URLSearchParams(parts[1]);
      var cat = String(params.get('categoria') || params.get('tab') || '').trim().toLowerCase();
      if (/^[a-z0-9-]+$/.test(cat)) return cat;
    }
    return '';
  }

  function atualizarHashDaRota(rota, opcoes) {
    if (opcoes && opcoes.atualizarHash === false) {
      return;
    }

    if (!rota.path || rota.id === 'login') {
      return;
    }

    var subpath = opcoes && opcoes.subpath ? String(opcoes.subpath).replace(/^\/+/, '').toLowerCase() : '';
    var novoHash = '#/' + rota.path + (rota.id === 'configuracoes' && subpath ? '/' + subpath : '');

    if (global.location.hash !== novoHash) {
      if (opcoes && opcoes.substituirHash === true && global.history && typeof global.history.replaceState === 'function') {
        global.history.replaceState(null, '', global.location.pathname + global.location.search + novoHash);
        return;
      }

      ignorarProximoHash = true;
      global.location.hash = novoHash;
    }
  }

  function getRotasInternas() {
    return ROTAS_PORTAL.concat([{
      id: 'acesso-negado',
      viewClass: 'view-access-denied',
      sectionId: 'tela-acesso-negado'
    }]);
  }

  function fecharMenu() {
    var frame = document.querySelector('.portal-frame');
    var botaoMenu = document.getElementById('menu-toggle');
    var backdrop = document.querySelector('[data-close-sidebar]');

    if (frame) {
      frame.classList.remove('sidebar-open');
    }

    if (botaoMenu) {
      botaoMenu.setAttribute('aria-expanded', 'false');
      botaoMenu.setAttribute('aria-label', 'Abrir menu');
    }

    if (backdrop) {
      backdrop.hidden = true;
    }
  }

  function montarLinhaPolitica(titulo, valor) {
    return [
      '<div>',
      '<dt>',
      escaparHtml(titulo),
      '</dt>',
      '<dd>',
      escaparHtml(valor || 'Não informado'),
      '</dd>',
      '</div>'
    ].join('');
  }

  function obterLabelGrupo(idGrupo) {
    var grupo = GRUPOS_MENU.find(function encontrarGrupo(item) {
      return item.id === idGrupo;
    });

    return grupo ? grupo.label : 'Portal GEAPA';
  }

  function ordenarRotas(a, b) {
    return a.ordem - b.ordem;
  }

  function ordenarGrupos(a, b) {
    return a.ordem - b.ordem;
  }

  function emitirEvento(nome, detalhe) {
    document.dispatchEvent(new CustomEvent(nome, {
      detail: detalhe
    }));
  }

  function escaparHtml(valor) {
    return String(valor)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  global.PortalGeapaNavigation = {
    PERFIS: PERFIS,
    GRUPOS_MENU: GRUPOS_MENU.slice(),
    MOTIVOS_ACESSO: MOTIVOS_ACESSO,
    ROTAS_PORTAL: ROTAS_PORTAL.slice(),
    iniciar: iniciar,
    irPara: irPara,
    restoreCurrentRoute: restoreCurrentRoute,
    // A rendered access gate can outlive the initial bootstrap attempt. Recovery
    // must resolve the requested URL again through irPara's existing checks.
    isAccessGateVisible: function isAccessGateVisible() {
      return document.getElementById('portal-app')?.classList.contains('view-access-denied') === true;
    },
    finishAccessValidation: function finishAccessValidation(message) {
      if (!this.isAccessGateVisible()) return;
      var target = document.getElementById('access-denied-content');
      if (target) {
        target.innerHTML = '<p class="intro" role="alert">' + escaparHtml(message || 'Não foi possível validar o acesso. Use Atualizar acesso para tentar novamente.') + '</p><button type="button" class="btn" data-recover-access>Atualizar acesso</button>';
        target.querySelector('[data-recover-access]').addEventListener('click', function () {
          this.disabled = true;
          document.getElementById('atualizar-acesso')?.click();
        });
      }
    },
    // Requested route may differ from the last rendered route while access loads.
    // Resolving this identifier is navigation only; irPara still checks access.
    getRequestedRoute: function getRequestedRoute() {
      var requested = resolverRota(obterRotaPorHash());
      return requested ? requested.id : '';
    },
    atualizarMenu: atualizarMenu,
    canAccessRoute: function canAccessRoute(sessao, rota) {
      return routeFeatureEnabled(rota)&&resolveRouteAccess(sessao || getSessaoAtual(), rota).ok;
    },
    resolveRouteAccess: resolveRouteAccess,
    hasPermission: hasPermission,
    hasAnyProfile: hasAnyProfile,
    getAllowedRoutes: getAllowedRoutes,
    fecharMenu: fecharMenu,
    getRotaAtual: function getRotaAtual() {
      return rotaAtual;
    },
    getRotas: function getRotas() {
      return ROTAS_PORTAL.slice();
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar);
  } else {
    iniciar();
  }
})(window);
