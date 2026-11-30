// Loopback-only visual preview fixture with synthetic data. No network calls or tokens.
import { renderAxes, renderAxisEditModal } from '/assets/act-ui/axis-directory.mjs';
import { setupNotificationsBell } from '/assets/act-ui/notifications-bell.mjs';
import { defaultPageDraft } from '/assets/act-ui/public-admin-editor.mjs';

const main = document.getElementById('placeholder-content');
let activeRoute = window.location.pathname.replace(/^\//, '').replace(/\.html$/, '') || 'eixos';
if (!['notificacoes', 'area-publica', 'editorial', 'eixos', 'registro-administrativo'].includes(activeRoute)) {
  activeRoute = 'eixos';
}

const sampleAxes = [
  { code: 'EIXO_01', order: 1, roman: 'I', name: 'Eixo Sintético Ativo', shortName: 'Solo', formLabel: '1 - Solo', summary: 'Resumo orientativo sintético.', active: true, documentedUpdatedAt: '2026-11-26', examples: ['Exemplo A'], keywords: ['solo'], disciplines: ['Agronomia'], guide: { scope: 'Escopo sintético', examples: ['Exemplo A'], keywords: ['solo'], disciplines: ['Agronomia'] }, administrativeNotes: 'Nota interna' },
  { code: 'EIXO_02', order: 2, roman: 'II', name: 'Eixo Sintético Inativo', shortName: 'Água', formLabel: '2 - Água', summary: 'Resumo secundário sintético.', active: false, documentedUpdatedAt: '2026-11-26', examples: ['Exemplo B'], keywords: ['agua'], disciplines: ['Irrigação'], guide: { scope: 'Escopo sintético 2', examples: ['Exemplo B'], keywords: ['agua'], disciplines: ['Irrigação'] }, administrativeNotes: '' }
];

const bellRoot = document.getElementById('notifications-menu');
if (bellRoot) {
  window.PortalGeapaNavigation = { irPara() {}, getRotaAtual: () => activeRoute };
  const ctx = { authenticated: true, accessPending: false, act: { available: true }, identityScope: 'preview:SYN_UID:1' };
  window.PortalDevContext = ctx;
  const bell = setupNotificationsBell({
    context: () => ctx,
    api: {
      async apiGet() {
        return { ok: true, data: { schemaVersion: 'member-notification-view-v1', revision: 1, unreadCount: 1, items: [{ id: 'a'.repeat(32), event: 'SYNTHETIC_TEST', title: 'Notificação sintética', body: 'Pré-visualização visual local sem dados reais.', targetRoute: 'minha-situacao', createdAt: 1700000000000, read: false, readAt: null }] } };
      },
      async apiPost() { return { ok: true, data: { schemaVersion: 'member-notification-view-v1', revision: 2, unreadCount: 0, items: [] } }; }
    }
  });
  void bell.refresh();
}

function renderRoute(route) {
  activeRoute = route;
  if (!main) return;
  if (route === 'notificacoes') {
    main.innerHTML = '<section class="geapa-record"><h1>Central de Notificações V1</h1><p>Clique no sino no cabeçalho para inspecionar o painel e o foco.</p></section>';
    document.getElementById('notifications-toggle')?.click();
    return;
  }
  if (route === 'area-publica') {
    const about = defaultPageDraft('about');
    main.innerHTML = '<section class="geapa-record"><h1>Área Pública V2 · ' + about.title + '</h1><p>' + about.subtitle + '</p></section>';
    return;
  }
  if (route === 'editorial') {
    main.innerHTML = '<section class="geapa-record"><h1>Editor Editorial V2</h1><form class="geapa-axis-admin-toolbar"><label>Título da página<input type="text" value="Sobre o GEAPA"></label><label>Subtítulo<input type="text" value="Grupo de Estudos e Apoio à Produção Agrícola da UFMT."></label><div class="geapa-form-actions"><button type="button" class="primary-button">Salvar rascunho</button></div></form></section>';
    return;
  }
  if (route === 'registro-administrativo') {
    main.innerHTML = '<section class="geapa-record"><h1>Registro Administrativo Extraordinário</h1><p>Fluxo administrativo reservado para conferência documental com trilha auditável.</p></section>';
    return;
  }
  main.innerHTML = '<div class="geapa-axis-admin-toolbar"><div class="geapa-axis-status-badges"><span class="status-pill">Versão publicada: 1</span></div><div class="geapa-axis-actions-row"><button type="button" class="primary-button">+ Novo eixo</button><button type="button" class="secondary-button">Histórico</button></div></div>' + renderAxes(sampleAxes, true, 2) + '<div class="geapa-axis-edit-dialog" style="margin-top:1rem">' + renderAxisEditModal(sampleAxes[0], false) + '</div>';
}

document.querySelectorAll('[data-preview-route]').forEach(btn => {
  btn.addEventListener('click', () => renderRoute(btn.dataset.previewRoute || 'eixos'));
});
renderRoute(activeRoute);
