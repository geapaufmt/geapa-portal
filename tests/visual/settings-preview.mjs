import * as DS from '/assets/act-ui/design-system.mjs';

const themeApi = window.GeapaThemeProto;
const frame = document.getElementById('preview-frame');
const root = document.getElementById('preview-root');
const sidebar = document.getElementById('portal-sidebar');
const sidebarNav = document.getElementById('preview-sidebar-nav');
const footer = document.getElementById('preview-footer');
const menuToggle = document.getElementById('menu-toggle');
const backdrop = document.querySelector('.sidebar-backdrop');
const collapseBtn = document.getElementById('sidebar-collapse-toggle');
const collapseIconSlot = document.getElementById('preview-collapse-icon');
const collapseLabel = document.getElementById('preview-collapse-label');
const settingsBtn = document.getElementById('sidebar-settings-btn');
const settingsIconSlot = document.getElementById('preview-settings-icon');
const bellSlot = document.getElementById('preview-bell-slot');
const personalChevronSlot = document.getElementById('preview-personal-chevron');
const headerSession = document.getElementById('header-session');
const notificationsMenu = document.getElementById('notifications-menu');
const notificationsToggle = document.getElementById('notifications-toggle');
const notificationsPanel = document.getElementById('notifications-panel');
const notificationsBadge = document.getElementById('notifications-badge');
const notificationsList = document.getElementById('notifications-list');
const notificationsMarkAll = document.getElementById('notifications-mark-all');
const personalMenu = document.getElementById('personal-menu');
const personalToggle = document.getElementById('personal-toggle');
const personalPanel = document.getElementById('personal-panel');
const logoutBtn = document.getElementById('sair');

const SIDEBAR_STORAGE_KEY = 'geapa.ui.sidebarCollapsed';
const state = {
  authenticated: true,
  route: 'configuracoes',
  notifications: [
    { id: 'n1', title: 'Frequência do Ciclo 2026/2 consolidada', meta: 'Hoje · 14:20', unread: true },
    { id: 'n2', title: 'Regimento Interno atualizado para consulta', meta: 'Ontem · 09:15', unread: true },
    { id: 'n3', title: 'Seminário de Manejo de Solos confirmado', meta: '12/12/2026', unread: false }
  ]
};

if (bellSlot) bellSlot.innerHTML = DS.icon('bell', 18);
if (personalChevronSlot) personalChevronSlot.innerHTML = DS.icon('chevronDown', 16);
if (collapseIconSlot) collapseIconSlot.innerHTML = DS.icon('panelLeft', 18);
if (settingsIconSlot) settingsIconSlot.innerHTML = DS.icon('settings', 18);

const NAV_GROUPS = [
  {
    id: 'publico',
    label: 'Área Pública',
    icon: 'globe',
    items: [
      { route: 'inicio', label: 'Início', icon: 'home' },
      { route: 'componentes', label: 'Componentes DS V2', icon: 'layers' },
      { route: 'login', label: 'Entrar no Portal', icon: 'logIn' }
    ]
  },
  {
    id: 'agenda',
    label: 'Atividades',
    icon: 'calendar',
    items: [
      { route: 'app/meu-vinculo', label: 'Meu vínculo (Painel)', icon: 'shield' },
      { route: 'admin/frequencia', label: 'Frequência e Estados', icon: 'clock' },
      { route: 'admin/formulario', label: 'Cadastro e Formulário', icon: 'edit' }
    ]
  },
  {
    id: 'gestao',
    label: 'Gestão do GEAPA',
    icon: 'clipboard',
    items: [
      { route: 'admin/pessoas', label: 'Listagem Administrativa', icon: 'users' },
      { route: 'admin/detalhe', label: 'Detalhe de Registro', icon: 'fileText' },
      { route: 'admin/pessoas', label: 'Seminários e Eixos', icon: 'sprout', extra: true },
      { route: 'admin/frequencia', label: 'Justificativas Pendentes', icon: 'checkCircle', extra: true },
      { route: 'admin/detalhe', label: 'Instrumentos Normativos', icon: 'book', extra: true },
      { route: 'componentes', label: 'Catálogo de Padrões', icon: 'sliders', extra: true }
    ]
  }
];

const SYNTHETIC_PEOPLE = [
  { id: 'GEAPA-000901', nome: 'Maria Clara Oliveira (Demo)', vinculo: 'Membro efetivo', eixo: 'Produção Vegetal', situacao: 'MEMBRO_EFETIVO', domain: 'tenure', atualizado: '15/12/2026' },
  { id: 'GEAPA-000902', nome: 'Lucas Henrique Souza (Demo)', vinculo: 'Ingressante', eixo: 'Solos e Nutrição', situacao: 'CADASTRO_INCOMPLETO', domain: 'profile', atualizado: '14/12/2026' },
  { id: 'GEAPA-000903', nome: 'Ana Beatriz Costa (Demo)', vinculo: 'Egresso', eixo: 'Fitotecnia Aplicada', situacao: 'EGRESS', domain: 'tenure', atualizado: '10/12/2026' },
  { id: 'GEAPA-000904', nome: 'Coordenação Técnica (Vago)', vinculo: 'Diretoria', eixo: 'Gestão Institucional', situacao: 'Vago', domain: 'board', atualizado: '08/12/2026' },
  { id: 'GEAPA-000905', nome: 'Registro Revogado (Exemplo)', vinculo: 'Histórico', eixo: 'Normas Internas', situacao: 'REVOKED', domain: 'norm', atualizado: '01/12/2026' }
];

/* -------------------------------------------------------------------------
   Flyout e Tooltip do Trilho Recolhido (com suporte ao botão Configurações)
   ------------------------------------------------------------------------- */
let flyoutOrigin = null;
const flyout = document.createElement('div');
flyout.id = 'sidebar-flyout';
flyout.className = 'geapa-sidebar-flyout';
flyout.setAttribute('role', 'menu');
flyout.hidden = true;
frame.append(flyout);

const railTooltip = document.createElement('div');
railTooltip.id = 'sidebar-rail-tooltip';
railTooltip.className = 'geapa-rail-tooltip';
railTooltip.setAttribute('role', 'tooltip');
railTooltip.hidden = true;
frame.append(railTooltip);

const isDesktopCollapsed = () =>
  Boolean(frame?.classList.contains('sidebar-collapsed') && window.matchMedia('(min-width: 900px)').matches);

function hideTooltip() {
  railTooltip.hidden = true;
  railTooltip.textContent = '';
}

function showTooltip(target) {
  if (!isDesktopCollapsed() || !flyout.hidden) {
    hideTooltip();
    return;
  }
  const label = target.getAttribute('aria-label') || target.getAttribute('title') || target.textContent?.trim() || '';
  if (!label) return;
  const rect = target.getBoundingClientRect();
  railTooltip.textContent = label;
  railTooltip.style.setProperty('--tooltip-top', Math.round(rect.top + rect.height / 2) + 'px');
  railTooltip.style.setProperty('--tooltip-left', Math.round(sidebar.getBoundingClientRect().right + 10) + 'px');
  railTooltip.hidden = false;
}

function closeFlyout(returnFocus = false) {
  flyout.hidden = true;
  flyout.replaceChildren();
  sidebar.querySelectorAll('.nav-group.flyout-open').forEach((g) => g.classList.remove('flyout-open'));
  sidebar.querySelectorAll('[data-nav-group-toggle]').forEach((s) => s.removeAttribute('aria-expanded'));
  const origin = flyoutOrigin;
  flyoutOrigin = null;
  if (returnFocus && origin?.isConnected) origin.focus({ preventScroll: true });
}

function openFlyout(summaryEl) {
  if (!isDesktopCollapsed()) return;
  const group = summaryEl.closest('.nav-group');
  const itemsBox = group?.querySelector('.nav-group-items');
  if (!group || !itemsBox) return;
  if (flyoutOrigin === summaryEl && !flyout.hidden) {
    closeFlyout(false);
    return;
  }
  closeFlyout(false);
  hideTooltip();

  const title = summaryEl.getAttribute('aria-label') || 'Navegação';
  const headerDiv = document.createElement('div');
  headerDiv.className = 'geapa-flyout-header';
  headerDiv.textContent = title;

  const listDiv = document.createElement('div');
  listDiv.className = 'geapa-flyout-items';
  for (const child of itemsBox.children) {
    const clone = child.cloneNode(true);
    clone.setAttribute('role', 'menuitem');
    listDiv.append(clone);
  }

  flyout.replaceChildren(headerDiv, listDiv);
  flyout.setAttribute('aria-label', title);
  flyout.hidden = false;

  const sRect = summaryEl.getBoundingClientRect();
  const sideRect = sidebar.getBoundingClientRect();
  const clampedTop = Math.min(Math.max(12, Math.round(sRect.top)), Math.max(12, window.innerHeight - (flyout.offsetHeight || 220) - 16));
  flyout.style.setProperty('--flyout-top', clampedTop + 'px');
  flyout.style.setProperty('--flyout-left', Math.round(sideRect.right + 8) + 'px');

  group.classList.add('flyout-open');
  summaryEl.setAttribute('aria-expanded', 'true');
  flyoutOrigin = summaryEl;
  (flyout.querySelector('.nav-button.active, [aria-current="page"]') || flyout.querySelector('button'))?.focus({ preventScroll: true });
}

function applyCollapsed(collapsed, persist = false) {
  frame.classList.toggle('sidebar-collapsed', collapsed);
  collapseBtn?.setAttribute('aria-expanded', String(!collapsed));
  collapseBtn?.setAttribute('aria-label', collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral');
  collapseBtn?.setAttribute('title', collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral');
  if (collapseLabel) collapseLabel.textContent = collapsed ? 'Expandir' : 'Recolher menu';
  if (!collapsed) {
    closeFlyout(false);
    hideTooltip();
  }
  if (persist) {
    try { localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? '1' : '0'); } catch (_e) {}
  }
}

try {
  applyCollapsed(localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1', false);
} catch (_e) {
  applyCollapsed(false, false);
}

collapseBtn?.addEventListener('click', () => applyCollapsed(!frame.classList.contains('sidebar-collapsed'), true));

function setMobileDrawer(open) {
  frame.classList.toggle('sidebar-open', open);
  menuToggle?.setAttribute('aria-expanded', String(open));
  if (backdrop) backdrop.hidden = !open;
}

menuToggle?.addEventListener('click', () => setMobileDrawer(!frame.classList.contains('sidebar-open')));
backdrop?.addEventListener('click', () => setMobileDrawer(false));

sidebar.addEventListener('click', (e) => {
  const summaryEl = e.target instanceof Element ? e.target.closest('[data-nav-group-toggle]') : null;
  if (!summaryEl || !isDesktopCollapsed()) return;
  e.preventDefault();
  openFlyout(summaryEl);
});

const tooltipSelector = '[data-nav-group-toggle], #sidebar-collapse-toggle, #sidebar-settings-btn';
sidebar.addEventListener('pointerover', (e) => {
  const target = e.target instanceof Element ? e.target.closest(tooltipSelector) : null;
  if (target) showTooltip(target);
});
sidebar.addEventListener('pointerout', (e) => {
  const related = e.relatedTarget instanceof Element ? e.relatedTarget.closest(tooltipSelector) : null;
  if (!related) hideTooltip();
});
sidebar.addEventListener('focusin', (e) => {
  const target = e.target instanceof HTMLElement ? e.target.closest(tooltipSelector) : null;
  if (target) showTooltip(target);
});
sidebar.addEventListener('focusout', () => hideTooltip());

flyout.addEventListener('keydown', (e) => {
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End', 'Escape'].includes(e.key)) return;
  e.preventDefault();
  if (e.key === 'Escape') {
    closeFlyout(true);
    return;
  }
  const items = [...flyout.querySelectorAll('button:not(:disabled)')];
  if (!items.length) return;
  const idx = items.indexOf(document.activeElement);
  const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (idx + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
  items[next]?.focus();
});

/* -------------------------------------------------------------------------
   Notificações e Menu Pessoal (sem duplicar Configurações ou Tema)
   ------------------------------------------------------------------------- */
function renderNotifications() {
  const unread = state.notifications.filter((n) => n.unread).length;
  if (notificationsBadge) {
    notificationsBadge.textContent = String(unread);
    notificationsBadge.hidden = unread === 0;
  }
  if (notificationsMarkAll) notificationsMarkAll.disabled = unread === 0;
  if (notificationsList) {
    notificationsList.innerHTML = state.notifications.map((n) => `
      <div class="notification-item${n.unread ? ' unread' : ''}" role="listitem">
        <div class="notification-item-body">
          <strong>${DS.esc(n.title)}</strong>
          <small>${DS.esc(n.meta)}</small>
        </div>
        ${n.unread ? `<button type="button" class="notifications-action-btn notification-item-mark" data-mark-read="${DS.esc(n.id)}">Marcar lida</button>` : ''}
      </div>
    `).join('');
  }
}

notificationsToggle?.addEventListener('click', () => {
  const nextHidden = !notificationsPanel.hidden;
  notificationsPanel.hidden = nextHidden;
  notificationsToggle.setAttribute('aria-expanded', String(!nextHidden));
  if (!nextHidden && personalPanel) {
    personalPanel.hidden = true;
    personalToggle?.setAttribute('aria-expanded', 'false');
  }
});

notificationsMarkAll?.addEventListener('click', () => {
  state.notifications.forEach((n) => { n.unread = false; });
  renderNotifications();
});

notificationsList?.addEventListener('click', (e) => {
  const btn = e.target instanceof Element ? e.target.closest('[data-mark-read]') : null;
  if (!btn) return;
  const item = state.notifications.find((n) => n.id === btn.getAttribute('data-mark-read'));
  if (item) item.unread = false;
  renderNotifications();
});

personalToggle?.addEventListener('click', () => {
  const nextHidden = !personalPanel.hidden;
  personalPanel.hidden = nextHidden;
  personalToggle.setAttribute('aria-expanded', String(!nextHidden));
  if (!nextHidden && notificationsPanel) {
    notificationsPanel.hidden = true;
    notificationsToggle?.setAttribute('aria-expanded', 'false');
  }
});

function syncSessionChrome() {
  if (headerSession) headerSession.hidden = state.authenticated;
  if (notificationsMenu) notificationsMenu.hidden = !state.authenticated;
  if (personalMenu) personalMenu.hidden = !state.authenticated;
  if (!state.authenticated) {
    if (notificationsPanel) notificationsPanel.hidden = true;
    if (personalPanel) personalPanel.hidden = true;
  }
}

logoutBtn?.addEventListener('click', () => {
  state.authenticated = false;
  syncSessionChrome();
  renderCurrentView();
});

/* -------------------------------------------------------------------------
   Sidebar Navigation + Botão Inferior Configurações
   ------------------------------------------------------------------------- */
function renderSidebar() {
  if (!sidebarNav) return;
  sidebarNav.innerHTML = NAV_GROUPS.map((g) => `
    <details class="nav-group" data-nav-group="${DS.esc(g.id)}" open>
      <summary class="nav-group-title" data-nav-group-toggle="${DS.esc(g.id)}" aria-label="${DS.esc(g.label)}" title="${DS.esc(g.label)}">
        <span class="nav-group-icon" aria-hidden="true">${DS.icon(g.icon, 18)}</span>
        <span class="nav-group-label">${DS.esc(g.label)}</span>
        <span class="nav-group-arrow" aria-hidden="true">${DS.icon('chevronDown', 15)}</span>
      </summary>
      <div class="nav-group-items">
        ${g.items.map((item) => `
          <button
            type="button"
            class="nav-button"
            data-route-target="${DS.esc(item.route)}"
            ${item.extra ? 'data-extra-item="true"' : ''}
          >
            <span class="nav-item-icon" aria-hidden="true">${DS.icon(item.icon, 16)}</span>
            <span class="nav-item-label">${DS.esc(item.label)}</span>
          </button>
        `).join('')}
      </div>
    </details>
  `).join('');
}

function highlightActiveRoute() {
  document.querySelectorAll('[data-route-target]').forEach((btn) => {
    const active = btn.getAttribute('data-route-target') === state.route && !btn.hasAttribute('data-extra-item');
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-current', active ? 'page' : 'false');
  });
  sidebarNav?.querySelectorAll('.nav-group').forEach((g) => {
    g.classList.toggle('has-active', Boolean(g.querySelector('.nav-button.active')));
  });
}

function renderFooter() {
  if (!footer) return;
  footer.innerHTML = `
    <div class="geapa-footer-dynamic">
      <div class="geapa-footer-public-grid">
        <div class="geapa-footer-col">
          <div class="geapa-footer-brand-row">
            <img class="geapa-footer-logo" src="/assets/icons/icon-192.png" alt="GEAPA" width="36" height="36">
            <div class="geapa-footer-brand-copy">
              <strong class="geapa-footer-title">Portal GEAPA · Prévia SET-01</strong>
              <span class="geapa-footer-sub">Ambiente isolado de prototipagem visual (dados sintéticos)</span>
            </div>
          </div>
          <p class="geapa-footer-location">${DS.icon('globe', 14)} Cuiabá · MT · Campus UFMT</p>
        </div>
        <div class="geapa-footer-col">
          <span class="geapa-footer-heading">Acesso rápido</span>
          <div class="geapa-footer-links">
            <a href="#/inicio">Início público</a>
            <a href="#/configuracoes">Configurações de aparência</a>
            <a href="#/componentes">Catálogo Design System V2</a>
          </div>
        </div>
      </div>
      <div class="geapa-footer-meta">
        <span class="geapa-footer-version">Campanha GEAPA-PORTAL-SETTINGS-V1 · Etapa SET-01 (sem integração operacional)</span>
      </div>
    </div>
  `;
}

/* -------------------------------------------------------------------------
   Conteúdo da Página Configurações (#/configuracoes)
   ------------------------------------------------------------------------- */
function themeDisplayName(effective) {
  return effective === 'dark' ? 'Escuro' : 'Claro';
}

function describeThemeStatus(pref, effective) {
  if (pref === 'system') return `Seguindo o sistema (${themeDisplayName(effective)})`;
  return `Tema ativo: ${themeDisplayName(effective)}`;
}

function miniPreviewHtml(mode) {
  if (mode === 'system') {
    return `
      <div class="geapa-theme-mini geapa-theme-mini--system" aria-hidden="true">
        <div class="geapa-theme-mini-half geapa-theme-mini-half--light">
          <div class="geapa-theme-mini-topbar"><span class="geapa-theme-mini-dot"></span></div>
          <div class="geapa-theme-mini-sidebar">
            <div class="geapa-theme-mini-navline"></div>
            <div class="geapa-theme-mini-navline geapa-theme-mini-navline--short"></div>
          </div>
          <div class="geapa-theme-mini-canvas">
            <div class="geapa-theme-mini-card">
              <div class="geapa-theme-mini-line geapa-theme-mini-line--title"></div>
              <div class="geapa-theme-mini-pill"></div>
            </div>
          </div>
        </div>
        <div class="geapa-theme-mini-half geapa-theme-mini-half--dark">
          <div class="geapa-theme-mini-topbar"><span class="geapa-theme-mini-dot"></span></div>
          <div class="geapa-theme-mini-sidebar">
            <div class="geapa-theme-mini-navline"></div>
            <div class="geapa-theme-mini-navline geapa-theme-mini-navline--short"></div>
          </div>
          <div class="geapa-theme-mini-canvas">
            <div class="geapa-theme-mini-card">
              <div class="geapa-theme-mini-line geapa-theme-mini-line--title"></div>
              <div class="geapa-theme-mini-pill"></div>
            </div>
          </div>
        </div>
      </div>
    `;
  }
  return `
    <div class="geapa-theme-mini geapa-theme-mini--${mode}" aria-hidden="true">
      <div class="geapa-theme-mini-topbar">
        <span class="geapa-theme-mini-brand">
          <span class="geapa-theme-mini-dot"></span>
          <span class="geapa-theme-mini-bar"></span>
        </span>
      </div>
      <div class="geapa-theme-mini-sidebar">
        <div class="geapa-theme-mini-navline"></div>
        <div class="geapa-theme-mini-navline geapa-theme-mini-navline--short"></div>
        <div class="geapa-theme-mini-navline"></div>
      </div>
      <div class="geapa-theme-mini-canvas">
        <div class="geapa-theme-mini-card">
          <div class="geapa-theme-mini-line geapa-theme-mini-line--title"></div>
          <div class="geapa-theme-mini-line geapa-theme-mini-line--body"></div>
          <div class="geapa-theme-mini-pill"></div>
        </div>
      </div>
    </div>
  `;
}

function renderSettingsView() {
  const pref = themeApi.readPreference();
  const effective = themeApi.resolveTheme(pref);
  const options = [
    {
      value: 'light',
      label: 'Claro',
      description: 'Superfícies claras institucionais com barra lateral verde profunda.'
    },
    {
      value: 'dark',
      label: 'Escuro',
      description: 'Tons escuros de baixa fadiga visual preservando o verde institucional.'
    },
    {
      value: 'system',
      label: 'Sistema',
      description: 'Acompanha automaticamente a preferência de aparência do sistema operacional.'
    }
  ];

  const appearanceRow = `
    <section class="geapa-settings-section" aria-labelledby="settings-appearance-heading">
      <div class="geapa-settings-section-head">
        <div>
          <h3 id="settings-appearance-heading">Aparência</h3>
          <p>Escolha o tema visual exibido neste navegador. As alterações são aplicadas imediatamente.</p>
        </div>
        <span class="geapa-settings-live-status" id="theme-live-status" role="status" aria-live="polite">
          ${DS.esc(describeThemeStatus(pref, effective))}
        </span>
      </div>
      <div class="geapa-theme-options" role="radiogroup" aria-labelledby="settings-appearance-heading">
        ${options.map((opt) => {
          const checked = pref === opt.value;
          return `
            <label class="geapa-theme-card${checked ? ' is-selected' : ''}" data-theme-option="${opt.value}">
              <input
                class="geapa-theme-input"
                type="radio"
                name="geapa-theme-preference"
                value="${opt.value}"
                ${checked ? 'checked' : ''}
              >
              ${miniPreviewHtml(opt.value)}
              <div class="geapa-theme-card-head">
                <span class="geapa-theme-card-title">${DS.esc(opt.label)}</span>
                <span class="geapa-theme-radio-indicator" aria-hidden="true"></span>
              </div>
              <p class="geapa-theme-card-desc">${DS.esc(opt.description)}</p>
            </label>
          `;
        }).join('')}
      </div>
    </section>
  `;

  return DS.patternSettings({
    headerHtml: DS.header(
      'Configurações',
      'Personalize a experiência local deste navegador sem afetar dados institucionais ou permissões.',
      '',
      'configuracoes-title',
      'Preferências do Portal'
    ),
    rowsHtml: appearanceRow
  });
}

function syncSettingsCardsUi() {
  const pref = themeApi.readPreference();
  const effective = themeApi.resolveTheme(pref);
  document.querySelectorAll('[data-theme-option]').forEach((card) => {
    const val = card.getAttribute('data-theme-option');
    const selected = val === pref;
    card.classList.toggle('is-selected', selected);
    const radio = card.querySelector('input[type="radio"]');
    if (radio) radio.checked = selected;
  });
  const live = document.getElementById('theme-live-status');
  if (live) live.textContent = describeThemeStatus(pref, effective);
  const bannerStatus = document.getElementById('proto-banner-theme');
  if (bannerStatus) bannerStatus.textContent = `${pref} -> ${effective}`;
}

/* -------------------------------------------------------------------------
   Demais telas representativas exigidas para avaliação na SET-01
   ------------------------------------------------------------------------- */
function renderHomePublicView() {
  return `
    <section class="public-home-panel geapa-page" id="tela-inicio" aria-labelledby="portal-title">
      <div class="geapa-pattern geapa-pattern-editorial" data-public-home-showcase>
        <div class="geapa-editorial-hero">
          <div class="geapa-editorial-lead">
            <p class="eyebrow">Grupo de Estudos e Apoio à Produção Agrícola · UFMT</p>
            <h1 id="portal-title">Ciência agronômica, formação acadêmica e extensão institucional</h1>
            <p class="intro">
              Prévia navegável do Portal GEAPA em modo visitante e autenticado, preservando a identidade da Direção A
              nos temas claro e escuro.
            </p>
            <div class="home-actions">
              <button type="button" data-route-target="login">Entrar no Portal</button>
              <button class="secondary-button" type="button" data-route-target="configuracoes">Personalizar aparência</button>
              <button class="secondary-button" type="button" data-route-target="componentes">Ver componentes</button>
            </div>
          </div>
          <aside class="geapa-editorial-aside" aria-label="Identidade institucional do GEAPA">
            <div class="geapa-editorial-brand">
              <img src="/assets/icons/icon-192.png" alt="Logotipo oficial do GEAPA" width="56" height="56">
              <div>
                <strong>GEAPA · UFMT</strong>
                <span>Portal Institucional</span>
              </div>
            </div>
            <dl class="geapa-editorial-facts">
              <div><dt>Institucional</dt><dd><a href="#/admin/detalhe">Sobre e registro de referência</a></dd></div>
              <div><dt>Pesquisa</dt><dd><a href="#/admin/frequencia">Eixos e tabela de estados</a></dd></div>
              <div><dt>Aparência</dt><dd><a href="#/configuracoes">Configurações locais do tema</a></dd></div>
            </dl>
          </aside>
        </div>
        <div class="public-home-grid">
          <article>
            <span>Atividades e iniciativas</span>
            <strong>Acompanhe seminários, reuniões e apresentações fictícias na prévia.</strong>
            <button type="button" class="secondary-button" data-route-target="app/meu-vinculo">Abrir painel</button>
          </article>
          <article>
            <span>Listagem e gestão</span>
            <strong>Consulte exemplos de cartões, filtros e estados semânticos no tema escuro.</strong>
            <button type="button" class="secondary-button" data-route-target="admin/pessoas">Abrir listagem</button>
          </article>
          <article>
            <span>Formulários e validação</span>
            <strong>Avalie contraste de campos, seletores nativos e botões desabilitados.</strong>
            <button type="button" class="secondary-button" data-route-target="admin/formulario">Abrir formulário</button>
          </article>
          <article>
            <span>Personalização</span>
            <strong>Alterne entre Claro, Escuro e Sistema imediatamente na barra lateral.</strong>
            <button type="button" class="secondary-button" data-route-target="configuracoes">Abrir Configurações</button>
          </article>
        </div>
      </div>
    </section>
  `;
}

function renderDashboardView() {
  return DS.patternDashboard({
    headerHtml: DS.header(
      'Olá, Maria',
      'Painel pessoal sintético para avaliação de KPIs, checklists e cartões no tema ativo.',
      '<button type="button" class="secondary-button" data-proto-dialog="detail">Abrir modal de detalhe</button>',
      'dash-title',
      'Área Pessoal · Portal GEAPA',
      '<button type="button" class="primary-button" data-route-target="admin/frequencia">Minha frequência</button>'
    ),
    noticeHtml: DS.callout({
      tone: 'completed',
      title: 'Vínculo regular (dados fictícios)',
      message: 'Sua participação no ciclo sintético 2026/2 está regularizada e sincronizada.'
    }),
    kpiHtml: `
      <div class="geapa-kpi-card"><span class="geapa-kpi-label">Situação do acesso</span><div>${DS.statusBadge('Ativo', 'completed')}</div></div>
      <div class="geapa-kpi-card"><span class="geapa-kpi-label">Notificações não lidas</span><div class="geapa-kpi-value">${state.notifications.filter((n) => n.unread).length}</div><span class="geapa-kpi-meta">Consulte o sino no topo</span></div>
      <div class="geapa-kpi-card"><span class="geapa-kpi-label">Frequência no ciclo</span><div class="geapa-kpi-value">92%</div><span class="geapa-kpi-meta">11 de 12 atividades</span></div>
      <div class="geapa-kpi-card"><span class="geapa-kpi-label">Pendências</span><div>${DS.statusBadge('Cadastro em dia', 'info')}</div></div>
    `,
    bodyHtml: `
      <section class="situation-card">
        <h3>Checklist do ciclo atual</h3>
        <ul class="geapa-checklist">
          <li>${DS.icon('checkCircle', 16)} <span>Dados cadastrais essenciais conferidos</span></li>
          <li>${DS.icon('checkCircle', 16)} <span>Apresentação semestral agendada</span></li>
          <li>${DS.icon('clock', 16)} <span>Relatório final previsto para 20/12/2026</span></li>
        </ul>
      </section>
      ${DS.dataTable({
        caption: 'Resumo recente de atividades (dados fictícios)',
        columns: ['Atividade', 'Data', 'Eixo', 'Situação'],
        rowsHtml: `
          <tr><td>Seminário de Manejo Conservacionista</td><td>12/12/2026</td><td>Solos</td><td>${DS.statusBadge('Presente', 'completed')}</td></tr>
          <tr><td>Reunião Geral de Encerramento</td><td>18/12/2026</td><td>Institucional</td><td>${DS.statusBadge('Agendada', 'pending')}</td></tr>
        `
      })}
    `
  });
}

function renderListAdminView() {
  const cards = SYNTHETIC_PEOPLE.map((p) => DS.card({
    id: p.id,
    displayId: p.id,
    title: p.nome,
    titleAttribute: 'data-preview-person',
    factsHtml: [
      DS.fact('Vínculo', p.vinculo),
      DS.fact('Eixo', p.eixo),
      DS.fact('Atualizado em', p.atualizado)
    ].join(''),
    statusHtml: DS.statusBadge(p.situacao, DS.statusToneFor(p.situacao, p.domain)),
    footerHtml: `<button type="button" class="secondary-button compact-button" data-route-target="admin/detalhe">Inspecionar</button>`
  })).join('');

  return DS.patternList({
    headerHtml: DS.header(
      'Pessoas e Vínculos (Demo)',
      'Listagem administrativa sintética demonstrando grade de cartões, filtros e badges semânticos.',
      '<button type="button" data-proto-dialog="confirm">Confirmar ação (PIA)</button>',
      'admin-list-title',
      'Gestão do GEAPA',
      '<button type="button" data-route-target="admin/formulario">Novo registro</button>'
    ),
    toolbarHtml: `
      <div class="geapa-search-row">
        <label>Buscar pessoa<input type="search" placeholder="Nome fictício ou código GEAPA-0009XX"></label>
        ${DS.sortField('title-asc', false)}
      </div>
    `,
    statusHtml: DS.summary(SYNTHETIC_PEOPLE.length, 'registros sintéticos exibidos', 1, 1),
    bodyHtml: `<div class="geapa-record-grid">${cards}</div>`
  });
}

function renderTableStatesView() {
  const rows = [
    ['MEMBRO_EFETIVO', 'completed', 'Vínculo ativo e regular', '15/12/2026'],
    ['CADASTRO_INCOMPLETO', 'pending', 'Aguardando complementação de campo', '14/12/2026'],
    ['REVOKED / BLOQUEADO', 'unavailable', 'Instrumento revogado ou acesso negado', '11/12/2026'],
    ['HISTORICAL_PARTIAL', 'info', 'Informação em conferência administrativa', '09/12/2026'],
    ['EGRESS / SEM OCUPANTE', 'neutral', 'Registro encerrado ou cargo vago', '05/12/2026']
  ];
  return DS.patternList({
    headerHtml: DS.header(
      'Tabela com Estados Semânticos',
      'Comparativo de contraste de linhas, hover e todos os estados semânticos no tema ativo.',
      '',
      'table-title',
      'Frequência e Estados'
    ),
    noticeHtml: DS.callout({
      tone: 'pending',
      title: 'Regra de acessibilidade',
      message: 'Estados nunca dependem exclusivamente de cor: cada etiqueta combina ícone SVG canônico e texto explícito.'
    }),
    bodyHtml: DS.dataTable({
      caption: 'Matriz de estados semânticos do Design System V2',
      columns: ['Estado', 'Etiqueta', 'Descrição', 'Data (pt-BR)'],
      rowsHtml: rows.map(([code, tone, desc, dt]) => `
        <tr>
          <td><code>${DS.esc(code)}</code></td>
          <td>${DS.statusBadge(code, tone)}</td>
          <td>${DS.esc(desc)}</td>
          <td>${DS.esc(dt)}</td>
        </tr>
      `).join('')
    })
  });
}

function renderFormView() {
  return DS.patternForm({
    headerHtml: DS.header(
      'Cadastro e Parâmetros de Atividade (Demo)',
      'Formulário para avaliação de inputs, selects, datas nativas, checkboxes, validação e botões desabilitados.',
      '',
      'form-title',
      'Formulário Canônico'
    ),
    noticeHtml: DS.callout({
      tone: 'info',
      title: 'Controles nativos com color-scheme',
      message: 'Seletores de data, hora e listas nativas acompanham automaticamente o tema claro ou escuro.'
    }),
    bodyHtml: `
      <form class="profile-form-grid" id="preview-sample-form">
        <label>Título da atividade
          <input type="text" value="Seminário de Fisiologia Vegetal Aplicada" required>
        </label>
        <label>Eixo temático
          <select>
            <option>Eixo I — Produção Vegetal</option>
            <option>Eixo II — Solos e Nutrição</option>
            <option>Eixo III — Fitossanidade</option>
          </select>
        </label>
        <label>Data da atividade
          <input type="date" value="2026-12-20">
        </label>
        <label>Horário previsto
          <input type="time" value="14:30">
        </label>
        <label>Campo somente leitura / desabilitado
          <input type="text" value="GEAPA-2026-SINTETICO" disabled>
        </label>
        <label>Campo com erro de validação
          <input type="text" value="Valor inválido" aria-invalid="true">
        </label>
        <label>Observações editoriais
          <textarea rows="3" placeholder="Digite uma descrição objetiva..."></textarea>
        </label>
        <label class="checkbox-inline">
          <input type="checkbox" checked> Confirmar disponibilização na agenda pública
        </label>
      </form>
    `,
    actionsHtml: `
      <div class="home-actions">
        <button type="button" data-proto-dialog="confirm">Salvar rascunho sintético</button>
        <button type="button" class="secondary-button" data-route-target="inicio">Cancelar</button>
        <button type="button" class="danger-button" data-proto-dialog="detail">Ação destrutiva</button>
        <button type="button" disabled>Indisponível</button>
      </div>
    `
  });
}

function renderDetailView() {
  return DS.patternDetail({
    headerHtml: DS.header(
      'Regimento Interno — Referência Sintética',
      'Página de detalhamento com fatos estruturados, linha do tempo, recibo e divulgação progressiva.',
      '',
      'detail-title',
      'Detalhamento Institucional'
    ),
    leadHtml: DS.detailHeader('DOC-DEMO-2026', ['Vigente', 'Custódia verificada'], 'Documento ilustrativo sem vínculo com dados reais de produção.'),
    sectionsHtml: [
      DS.detailSection('Metadados principais', DS.detailFacts([
        ['Categoria', 'Instrumento normativo (demo)'],
        ['Vigência', DS.formatDatePtBr('2026-11-26')],
        ['Última verificação', DS.formatDateTimePtBr('2026-12-15T18:00:00Z')],
        ['Responsável', 'Diretoria Administrativa (Demo)']
      ])),
      DS.detailSection('Histórico de alterações', DS.timelineList([
        { title: 'Publicação consolidada', meta: '26/11/2026 · Versão 3.0', detail: 'Registro fictício para validação visual de timeline.' },
        { title: 'Revisão editorial', meta: '10/11/2026 · Versão 2.9', detail: 'Ajustes de nomenclatura sem alteração normativa.' }
      ])),
      DS.receiptBox({
        title: 'Recibo ilustrativo de operação',
        items: [['Operação', 'op_set01_demo'], ['Integridade', 'CAS simulado']],
        note: 'Exibe apenas dados sintéticos.'
      })
    ].join(''),
    actionsHtml: `
      <button type="button" data-proto-dialog="detail">Abrir em janela de diálogo</button>
      <button type="button" class="secondary-button" data-route-target="admin/pessoas">Voltar à listagem</button>
    `,
    technicalHtml: DS.techDetails('Detalhes técnicos (techDetails)', [['Identificador interno', 'DEMO-REG-001'], ['SHA-256 ilustrativo', '3feb6456a8b1b01b...']])
  });
}

function renderLoginView() {
  return `
    <section class="access-panel geapa-page" id="tela-acesso" aria-labelledby="login-title">
      <p class="eyebrow">Acesso</p>
      <h1 id="login-title">Entrar no Portal GEAPA</h1>
      <form id="acesso-form" class="access-form">
        <label for="preview-email">E-mail</label>
        <input id="preview-email" type="email" value="membro.demo@geapa.invalid" autocomplete="username">
        <label for="preview-password">Senha</label>
        <input id="preview-password" type="password" value="••••••••" autocomplete="current-password">
        <button id="entrar-email" type="button" data-proto-login>Simular entrada</button>
      </form>
      <p id="mensagem-status" class="status-message" role="status">
        Tela demonstrativa de login nos temas claro e escuro (sem autenticação real).
      </p>
    </section>
  `;
}

function renderComponentsView() {
  return `
    ${DS.header(
      'Componentes Representativos do Design System V2',
      'Callouts, skeleton, estados vazios, abas, botões, ícones e loader institucional.',
      '<button type="button" data-proto-dialog="detail">Modal de detalhe</button><button type="button" class="secondary-button" data-proto-dialog="confirm">Diálogo PIA</button>'
    )}
    <section class="situation-card">
      <p class="eyebrow">1 · Ações, Abas e Callouts</p>
      <nav aria-label="Abas de demonstração">
        <div class="geapa-module-tabs" role="tablist">
          <a href="#/componentes" aria-current="page">Visão Geral (4)</a>
          <a href="#/configuracoes">Aparência</a>
          <span class="geapa-restricted"><button type="button" disabled>${DS.icon('lock', 14)} Restrito</button></span>
        </div>
      </nav>
      <div class="home-actions">
        <button type="button">Ação Primária</button>
        <button type="button" class="secondary-button">Ação Secundária</button>
        <button type="button" class="danger-button">Ação Crítica</button>
        <button type="button" disabled>Desabilitado</button>
        <button type="button" class="geapa-icon-btn" aria-label="Notificações">${DS.icon('bell', 18)}</button>
      </div>
      ${DS.callout({ tone: 'info', title: 'Informação', message: 'Callout informativo com contraste verificado em tema claro e escuro.' })}
      ${DS.callout({ tone: 'pending', title: 'Advertência', message: 'Pendência operacional aguardando conferência.' })}
      ${DS.callout({ tone: 'unavailable', title: 'Erro / Bloqueio', message: 'Operação recusada ou recurso indisponível.' })}
      ${DS.callout({ tone: 'completed', title: 'Sucesso', message: 'Alteração aplicada com sucesso.' })}
    </section>
    <section class="situation-card">
      <p class="eyebrow">2 · Carregamento, Skeleton e Empty State</p>
      <div class="geapa-inline-loading">
        <div class="geapa-inline-loading-brain">
          <img src="/assets/img/geapa-loader-brain.svg" alt="Indicador visual GEAPA" width="58" height="74">
        </div>
        <p>Carregando painel institucional...</p>
      </div>
      ${DS.skeleton(3)}
      ${DS.emptyState({ iconName: 'book', title: 'Nenhum registro encontrado', description: 'Exemplo de estado vazio no tema ativo.', actionHtml: '<button type="button" class="secondary-button" data-route-target="inicio">Voltar</button>' })}
    </section>
  `;
}

function renderCurrentView() {
  const pref = themeApi.readPreference();
  const effective = themeApi.resolveTheme(pref);
  const banner = `
    <div class="geapa-proto-banner" role="region" aria-label="Controles rápidos da prévia">
      <div>
        <strong>Prévia SET-01 (Isolada):</strong>
        Preferência/Efetivo: <code id="proto-banner-theme">${DS.esc(pref)} -> ${DS.esc(effective)}</code> ·
        Sessão: <code>${state.authenticated ? 'Autenticado (Demo)' : 'Visitante'}</code>
      </div>
      <div class="geapa-proto-banner-actions">
        <button type="button" class="secondary-button compact-button" data-proto-auth-toggle>
          ${state.authenticated ? 'Simular Visitante' : 'Simular Autenticado'}
        </button>
        <button type="button" class="secondary-button compact-button" data-proto-dialog="detail">Abrir Modal</button>
      </div>
    </div>
  `;

  const views = {
    configuracoes: renderSettingsView,
    inicio: renderHomePublicView,
    'app/meu-vinculo': renderDashboardView,
    'admin/pessoas': renderListAdminView,
    'admin/frequencia': renderTableStatesView,
    'admin/formulario': renderFormView,
    'admin/detalhe': renderDetailView,
    login: renderLoginView,
    componentes: renderComponentsView
  };

  const fn = views[state.route] || renderSettingsView;
  root.innerHTML = banner + fn();
  highlightActiveRoute();
}

function navigate(routeId, updateHash = true) {
  const normalized = String(routeId || 'configuracoes').replace(/^#?\/?/, '') || 'configuracoes';
  state.route = normalized;
  if (updateHash && window.location.hash !== `#/${normalized}`) {
    window.location.hash = `#/${normalized}`;
  }
  if (notificationsPanel) {
    notificationsPanel.hidden = true;
    notificationsToggle?.setAttribute('aria-expanded', 'false');
  }
  if (personalPanel) {
    personalPanel.hidden = true;
    personalToggle?.setAttribute('aria-expanded', 'false');
  }
  closeFlyout(false);
  setMobileDrawer(false);
  renderCurrentView();
}

/* -------------------------------------------------------------------------
   Eventos globais: rotas, rádio imediato, matchMedia, storage cross-tab, modais
   ------------------------------------------------------------------------- */
document.addEventListener('click', (e) => {
  const routeEl = e.target instanceof Element ? e.target.closest('[data-route-target]') : null;
  if (routeEl) {
    e.preventDefault();
    navigate(routeEl.getAttribute('data-route-target'));
    return;
  }

  const authToggle = e.target instanceof Element ? e.target.closest('[data-proto-auth-toggle]') : null;
  if (authToggle) {
    state.authenticated = !state.authenticated;
    syncSessionChrome();
    renderCurrentView();
    return;
  }

  const simLogin = e.target instanceof Element ? e.target.closest('[data-proto-login]') : null;
  if (simLogin) {
    state.authenticated = true;
    syncSessionChrome();
    navigate('app/meu-vinculo');
    return;
  }

  const dlgBtn = e.target instanceof Element ? e.target.closest('[data-proto-dialog]') : null;
  if (dlgBtn) {
    const kind = dlgBtn.getAttribute('data-proto-dialog');
    if (kind === 'confirm') {
      void DS.confirmAdministrative({
        title: 'Confirmar ação demonstrativa (PIA)',
        message: 'Esta janela demonstra contraste de superfície elevada, foco e botões em Claro e Escuro.',
        confirmLabel: 'Confirmar',
        cancelLabel: 'Cancelar'
      });
    } else {
      const existing = document.getElementById('preview-detail-modal');
      existing?.remove();
      const modal = document.createElement('div');
      modal.id = 'preview-detail-modal';
      modal.className = 'modal-backdrop geapa-detail-modal';
      modal.hidden = true;
      modal.innerHTML = `
        <section class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="preview-dlg-title">
          <header class="modal-topbar">
            <h2 id="preview-dlg-title">Detalhe de Registro (Diálogo Modal)</h2>
            <button type="button" data-admin-modal-close aria-label="Fechar">${DS.icon('x', 18)}</button>
          </header>
          ${DS.detailSection('Resumo do Tema Ativo', DS.detailFacts([
            ['Preferência', themeApi.readPreference()],
            ['Tema aplicado', themeApi.resolveTheme(themeApi.readPreference())],
            ['Persistência', 'localStorage["geapa.ui.theme"]']
          ]))}
        </section>
      `;
      document.body.appendChild(modal);
      DS.openDetailDialog(modal, () => modal.remove());
    }
  }
});

document.addEventListener('change', (e) => {
  const input = e.target;
  if (!(input instanceof HTMLInputElement) || input.name !== 'geapa-theme-preference') return;
  themeApi.savePreference(input.value);
  syncSettingsCardsUi();
});

const colorSchemeQuery = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null;
colorSchemeQuery?.addEventListener('change', () => {
  if (themeApi.readPreference() === 'system') {
    themeApi.applyTheme('system');
    syncSettingsCardsUi();
  }
});

window.addEventListener('storage', (e) => {
  if (e.key === themeApi.STORAGE_KEY || e.key === null) {
    themeApi.applyTheme(themeApi.readPreference());
    syncSettingsCardsUi();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (notificationsPanel && !notificationsPanel.hidden) {
    notificationsPanel.hidden = true;
    notificationsToggle?.setAttribute('aria-expanded', 'false');
  }
  if (personalPanel && !personalPanel.hidden) {
    personalPanel.hidden = true;
    personalToggle?.setAttribute('aria-expanded', 'false');
  }
  if (frame.classList.contains('sidebar-open')) {
    setMobileDrawer(false);
  }
});

window.addEventListener('hashchange', () => {
  const hashRoute = window.location.hash.replace(/^#?\/?/, '');
  if (hashRoute && hashRoute !== state.route) {
    navigate(hashRoute, false);
  }
});

renderSidebar();
renderNotifications();
renderFooter();
syncSessionChrome();
const initialHash = window.location.hash.replace(/^#?\/?/, '');
navigate(initialHash || 'configuracoes', false);
