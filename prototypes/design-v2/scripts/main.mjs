import { icon } from './icons.mjs';
import { esc, SYNTHETIC_MEMBER, ACTIVITIES, PEOPLE, INITIAL_NOTIFICATIONS } from './data.mjs';
import { renderScreen, badgeHtml } from './screens.mjs';
import { renderCompare } from './compare.mjs';
import { renderGallery } from './gallery.mjs';

const NAV_GROUPS = [
  {
    label: 'Área Pública',
    items: [
      { id: 'inicio-publico', label: 'Início', icon: 'home', public: true },
      { id: 'gestao-normas', label: 'Documentos e normas', icon: 'book', public: true }
    ]
  },
  {
    label: 'Meu Vínculo',
    items: [
      { id: 'area-autenticada', label: 'Meu vínculo e resumo', icon: 'user', public: false },
      { id: 'central-notificacoes', label: 'Notificações', icon: 'bell', public: false }
    ]
  },
  {
    label: 'Gestão do GEAPA',
    items: [
      { id: 'gestao-atividades', label: 'Atividades', icon: 'calendar', public: false },
      { id: 'gestao-normas', label: 'Instrumentos normativos', icon: 'fileText', public: false },
      { id: 'gestao-pessoas', label: 'Pessoas', icon: 'users', public: false }
    ]
  },
  {
    label: 'Qualidade & Protótipo',
    items: [
      { id: 'dialogos-modais', label: 'Padrões de diálogos', icon: 'shield', public: true },
      { id: 'navegacao-mobile', label: 'Navegação mobile', icon: 'smartphone', public: true }
    ]
  }
];

const SCREEN_TITLES = {
  'inicio-publico': 'Início Público',
  'area-autenticada': 'Área Inicial Autenticada',
  'gestao-atividades': 'Gestão de Atividades',
  'gestao-normas': 'Gestão de Instrumentos Normativos',
  'gestao-pessoas': 'Gestão de Pessoas',
  'central-notificacoes': 'Central de Notificações',
  'dialogos-modais': 'Diálogos Modais',
  'navegacao-mobile': 'Navegação Mobile'
};

const state = {
  direction: 'A',
  mode: 'prototype',
  session: 'member',
  screen: 'inicio-publico',
  compareTopic: 'home',
  sidebarCollapsed: false,
  mobileSidebarOpen: false,
  notifPopoverOpen: false,
  profilePopoverOpen: false,
  actView: 'cards',
  actQuery: '',
  actStatus: '',
  peopleQuery: '',
  notifFilter: 'all',
  phoneDrawer: false,
  notifications: INITIAL_NOTIFICATIONS.map((n) => ({ ...n })),
  modalDirty: false,
  modalSuspended: false
};

const rootEl = document.getElementById('proto-root');
const modalHost = document.getElementById('v2-modal-host');
const drawerHost = document.getElementById('v2-drawer-host');
const confirmHost = document.getElementById('v2-confirm-host');
const toastRegion = document.getElementById('v2-toast-region');
let lastTrigger = null;

function showToast(msg) {
  const el = document.createElement('div');
  el.className = 'v2-toast';
  el.innerHTML = `${icon('info', 16)} <span>${esc(msg)}</span>`;
  toastRegion.append(el);
  setTimeout(() => el.remove(), 3800);
}

function renderShell() {
  document.documentElement.dataset.direction = state.direction;
  document.querySelectorAll('[data-set-direction]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setDirection === state.direction)));
  document.querySelectorAll('[data-set-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setMode === state.mode)));
  document.querySelectorAll('[data-set-session]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setSession === state.session)));

  const unread = state.notifications.filter((n) => !n.read).length;
  const isMember = state.session === 'member';
  const isProtoMode = state.mode === 'prototype';

  const shellClasses = [
    'v2-app-shell',
    state.sidebarCollapsed && isProtoMode ? 'is-sidebar-collapsed' : '',
    !isProtoMode ? 'is-no-sidebar' : ''
  ].filter(Boolean).join(' ');
  rootEl.className = shellClasses;

  const sidebarHtml = isProtoMode ? `
    <aside class="v2-sidebar ${state.mobileSidebarOpen ? 'is-mobile-open' : ''}" id="v2-sidebar" aria-label="Navegação principal">
      <div class="v2-sidebar-brand">
        <img src="/assets/icons/icon-192.png" alt="Logotipo GEAPA">
        <div>
          <strong>Portal GEAPA</strong>
          <small>UFMT · Gestão</small>
        </div>
      </div>
      <nav style="flex:1;">
        ${NAV_GROUPS.map((g) => {
          const items = g.items.filter((it) => isMember || it.public);
          if (!items.length) return '';
          return `
            <div class="v2-nav-group">
              <div class="v2-nav-group-label">${esc(g.label)}</div>
              ${items.map((it) => `
                <button type="button" class="v2-nav-item" data-nav-screen="${it.id}" aria-current="${state.screen === it.id ? 'page' : 'false'}">
                  ${icon(it.icon, 18)}
                  <span>${esc(it.label)}</span>
                </button>
              `).join('')}
            </div>
          `;
        }).join('')}
      </nav>
      <div style="border-top:1px solid var(--geapa-surface-nav-border);padding-top:12px;">
        <button type="button" class="v2-nav-item" id="toggle-collapse-btn" title="Recolher ou expandir menu lateral">
          ${icon('panelLeft', 18)}
          <span>${state.sidebarCollapsed ? 'Expandir' : 'Recolher menu'}</span>
        </button>
      </div>
    </aside>
  ` : '';

  const topbarRight = isMember ? `
    <div class="v2-popover-wrap">
      <button type="button" class="v2-icon-btn" id="v2-bell-btn" aria-label="Notificações (${unread} não lidas)" aria-expanded="${state.notifPopoverOpen}">
        ${icon('bell', 19)}
        ${unread > 0 ? `<span class="v2-notif-badge-dot">${unread}</span>` : ''}
      </button>
      ${state.notifPopoverOpen ? `
        <div class="v2-popover" style="width:340px;padding:0;overflow:hidden;" role="dialog" aria-label="Notificações recentes">
          <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 14px;border-bottom:1px solid var(--geapa-border-subtle);">
            <strong style="font-size:14px;">Notificações</strong>
            <button type="button" class="v2-btn v2-btn-ghost v2-btn-sm" id="popover-mark-all" ${unread === 0 ? 'disabled' : ''}>Marcar lidas</button>
          </div>
          <div style="max-height:280px;overflow-y:auto;">
            ${state.notifications.map((n) => `
              <div class="v2-notif-item ${n.read ? '' : 'is-unread'}">
                <strong style="font-size:13px;">${esc(n.title)}</strong>
                <span style="font-size:12px;color:var(--geapa-text-muted);">${esc(n.date)}</span>
              </div>
            `).join('')}
          </div>
          <div style="padding:8px;border-top:1px solid var(--geapa-border-subtle);text-align:center;">
            <button type="button" class="v2-btn v2-btn-secondary v2-btn-sm" style="width:100%;" data-nav-screen="central-notificacoes">Abrir Central de Notificações</button>
          </div>
        </div>
      ` : ''}
    </div>

    <div class="v2-popover-wrap">
      <button type="button" class="v2-btn v2-btn-secondary" id="v2-profile-btn" aria-expanded="${state.profilePopoverOpen}">
        <span style="display:inline-grid;place-items:center;width:24px;height:24px;border-radius:50%;background:var(--geapa-brand-soft);color:var(--geapa-brand-deep);font-size:12px;font-weight:700;">M</span>
        <span>Olá, ${esc(SYNTHETIC_MEMBER.firstName)}</span>
        ${icon('chevronDown', 15)}
      </button>
      ${state.profilePopoverOpen ? `
        <div class="v2-popover" role="menu" aria-label="Menu pessoal">
          <div style="padding:8px 10px;border-bottom:1px solid var(--geapa-border-subtle);margin-bottom:6px;">
            <strong style="display:block;font-size:13.5px;">${esc(SYNTHETIC_MEMBER.name)}</strong>
            <span style="font-size:12px;color:var(--geapa-text-muted);">${esc(SYNTHETIC_MEMBER.roleLabel)}</span>
          </div>
          <button type="button" class="v2-menu-item" role="menuitem" data-nav-screen="area-autenticada">${icon('user', 16)} Meu vínculo</button>
          <button type="button" class="v2-menu-item" role="menuitem" data-open-modal="profile-correction">${icon('fileText', 16)} Meu perfil</button>
          <button type="button" class="v2-menu-item" role="menuitem" data-open-modal="logout-confirm" style="color:var(--geapa-status-error-fg);">${icon('logOut', 16)} Sair</button>
        </div>
      ` : ''}
    </div>
  ` : `
    <button type="button" class="v2-btn v2-btn-secondary v2-btn-sm" data-toast="Visitante: formulário Tenho interesse.">Tenho interesse</button>
    <button type="button" class="v2-btn v2-btn-primary v2-btn-sm" data-set-session="member">${icon('logIn', 15)} Entrar</button>
  `;

  const mainBody = state.mode === 'compare'
    ? renderCompare(state)
    : state.mode === 'gallery'
      ? renderGallery(state)
      : renderScreen(state);

  rootEl.innerHTML = `
    ${sidebarHtml}
    <div class="v2-main-col">
      <header class="v2-topbar">
        <div class="v2-topbar-left">
          ${isProtoMode ? `<button type="button" class="v2-icon-btn" id="mobile-nav-open" aria-label="Alternar menu">${icon('menu', 19)}</button>` : ''}
          <span class="v2-topbar-crumb">
            ${state.mode === 'prototype' ? `Portal GEAPA / <strong>${esc(SCREEN_TITLES[state.screen] || '')}</strong>` : state.mode === 'compare' ? 'Comparativo Antes e Depois' : 'Galeria de Componentes (26)'}
          </span>
        </div>
        <div class="v2-topbar-right">${topbarRight}</div>
      </header>
      <main class="v2-content" id="v2-main-content">${mainBody}</main>
      <footer class="v2-footer">
        <span>GEAPA · Universidade Federal de Mato Grosso</span>
        <span>Protótipo visual local (Etapa 1) · Dados sintéticos ilustrativos · Sem conexão a PROD/DEV</span>
      </footer>
    </div>
  `;
}

function openModal(kind, extraId) {
  lastTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  state.modalDirty = false;
  state.modalSuspended = false;
  let title = 'Detalhes';
  let body = '';
  let foot = `<button type="button" class="v2-btn v2-btn-secondary" data-close-modal>Fechar</button>`;
  let wide = false;

  if (kind === 'activity') {
    const a = ACTIVITIES.find((x) => x.id === extraId) || ACTIVITIES[0];
    title = a.title;
    body = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        ${badgeHtml(a.status, a.statusTone)}
        ${badgeHtml(a.type, 'earth')}
      </div>
      <dl class="v2-facts">
        <div><dt>Data e horário</dt><dd class="tabular-nums">${esc(a.date)}</dd></div>
        <div><dt>Local</dt><dd>${esc(a.location)}</dd></div>
        <div><dt>Eixo temático</dt><dd>${esc(a.axis)}</dd></div>
        <div><dt>Visibilidade</dt><dd>${esc(a.visibility)}</dd></div>
      </dl>
      ${a.restrictedAction ? `
        <div class="v2-callout v2-callout-earth">
          ${icon('lock', 18)}
          <div>
            <strong>${esc(a.restrictedAction.label)}</strong>
            <div style="font-size:13px;margin-top:2px;">${esc(a.restrictedAction.reason)}</div>
          </div>
        </div>
      ` : ''}
    `;
    foot = `<button type="button" class="v2-btn v2-btn-secondary" data-close-modal>Fechar</button>
            <button type="button" class="v2-btn v2-btn-primary" data-toast="Ação simulada no protótipo." data-close-modal>Editar atividade</button>`;
  } else if (kind === 'norm-awareness') {
    title = 'Atualização normativa: Regimento Interno do GEAPA';
    body = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        ${badgeHtml('Ciência pendente', 'warning', 'alertTriangle')}
        ${badgeHtml('Custódia verificada (Core)', 'info', 'shield')}
      </div>
      <dl class="v2-facts">
        <div><dt>Denominação oficial</dt><dd>Regimento Interno do GEAPA</dd></div>
        <div><dt>Início da vigência</dt><dd class="tabular-nums">14/05/2026</dd></div>
      </dl>
      <p style="margin:0;color:var(--geapa-text-secondary);">Síntese ilustrativa: consolida procedimentos de mandatos, frequência e organização dos instrumentos normativos do grupo.</p>
      <span class="v2-hash-pill">SHA-256: e9b98a956bef20cba7d644d0f10d4257e5e7a7d3428a89e9145136536262514a</span>
    `;
    foot = `<button type="button" class="v2-btn v2-btn-secondary" data-close-modal>Ver depois</button>
            <button type="button" class="v2-btn v2-btn-primary" id="ack-norm-btn">${icon('check', 16)} Tomei ciência</button>`;
  } else if (kind === 'create-activity' || kind === 'norm-update' || kind === 'profile-correction' || kind === 'vinculo') {
    wide = true;
    const isNorm = kind === 'norm-update';
    const isProfile = kind === 'profile-correction';
    const isVinculo = kind === 'vinculo';
    title = isNorm ? 'Atualizar documento normativo' : isProfile ? 'Solicitar correção cadastral' : isVinculo ? 'Solicitação de vínculo' : 'Formulário administrativo de atividade';
    body = `
      <div id="modal-session-banner" class="v2-callout v2-callout-warning" hidden>
        ${icon('shield', 18)}
        <div><strong>Acesso em revalidação.</strong> Seu texto digitado está preservado nesta aba enquanto a sessão é renovada.</div>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
        <span style="font-size:13px;color:var(--geapa-text-muted);">Edite um campo abaixo e clique em Fechar para testar a proteção de rascunho.</span>
        <button type="button" class="v2-btn v2-btn-secondary v2-btn-sm" id="toggle-session-suspend">Simular renovação de sessão</button>
      </div>
      <form id="v2-protected-form" style="display:grid;gap:14px;">
        <div class="v2-grid-2">
          <label class="v2-field">
            <span class="v2-field-label">${isNorm ? 'Instrumento' : isProfile ? 'Campo cadastral' : isVinculo ? 'Modalidade' : 'Título da atividade'}</span>
            <input class="v2-input" data-dirty-watch type="text" value="${isNorm ? 'Regimento Interno' : isProfile ? 'Curso / Matrícula' : isVinculo ? 'Suspensão temporária (2026/2)' : ''}" placeholder="Digite para marcar alteração não salva...">
          </label>
          <label class="v2-field">
            <span class="v2-field-label">Data de referência (Cuiabá)</span>
            <input class="v2-input" data-dirty-watch type="date" value="2026-12-04">
          </label>
        </div>
        <label class="v2-field">
          <span class="v2-field-label">Justificativa / Resumo</span>
          <textarea class="v2-textarea" data-dirty-watch placeholder="Informe os detalhes institucionais..."></textarea>
        </label>
        ${isNorm ? `
          <div class="v2-upload">
            <div class="v2-upload-row">
              <span><strong>Anexo PDF oficial</strong> (máx. 10 MB)</span>
              <button type="button" class="v2-btn v2-btn-secondary v2-btn-sm" data-toast="Seleção de arquivo PDF ilustrativa.">${icon('upload', 15)} Selecionar PDF</button>
            </div>
          </div>
        ` : ''}
        <label class="v2-check"><input type="checkbox" data-dirty-watch> Declaro ciência das regras institucionais aplicáveis.</label>
      </form>
    `;
    foot = `<button type="button" class="v2-btn v2-btn-secondary" data-close-modal>Fechar</button>
            <button type="button" class="v2-btn v2-btn-primary" id="modal-save-btn">Confirmar registro</button>`;
  } else if (kind === 'destructive') {
    title = 'Revogar autorização extraordinária?';
    body = `
      <div class="v2-callout v2-callout-danger">
        ${icon('alertTriangle', 18)}
        <div><strong>Atenção:</strong> A revogação encerra imediatamente a possibilidade de abertura tardia de chamada para esta atividade.</div>
      </div>
      <p style="margin:0;color:var(--geapa-text-secondary);">Os prazos de justificativa já abertos permanecem inalterados.</p>
    `;
    foot = `<button type="button" class="v2-btn v2-btn-secondary" data-close-modal>Cancelar</button>
            <button type="button" class="v2-btn v2-btn-danger" id="modal-save-btn">Confirmar revogação</button>`;
  } else if (kind === 'permission-explain') {
    title = 'Funcionalidade não habilitada para este perfil';
    body = `
      <div class="v2-callout v2-callout-earth">
        ${icon('lock', 18)}
        <div>Seu acesso atual não habilita esta operação neste escopo. A autorização depende da função vigente e das competências definidas pelo Core.</div>
      </div>
      <p style="margin:0;color:var(--geapa-text-secondary);font-size:14px;">Conhecer a existência da área não concede acesso aos seus dados nem permite executar alterações.</p>
    `;
  } else if (kind === 'logout-confirm') {
    title = 'Encerrar sessão no Portal GEAPA';
    body = `<p style="margin:0;">Deseja encerrar sua sessão autenticada e retornar à visualização pública?</p>`;
    foot = `<button type="button" class="v2-btn v2-btn-secondary" data-close-modal>Permanecer conectado</button>
            <button type="button" class="v2-btn v2-btn-danger" id="confirm-logout-btn">${icon('logOut', 16)} Sair agora</button>`;
  }

  modalHost.innerHTML = `
    <section class="v2-modal-panel ${wide ? 'is-wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="v2-modal-title">
      <header class="v2-modal-head">
        <div>
          <p class="v2-eyebrow">Portal GEAPA · Protótipo</p>
          <h2 id="v2-modal-title" style="margin:0;font-size:20px;font-family:var(--geapa-font-display);">${esc(title)}</h2>
        </div>
        <button type="button" class="v2-icon-btn" data-close-modal aria-label="Fechar janela">${icon('x', 18)}</button>
      </header>
      <div class="v2-modal-body">${body}</div>
      <footer class="v2-modal-foot">${foot}</footer>
    </section>
  `;
  modalHost.hidden = false;
  modalHost.querySelector('[data-close-modal]')?.focus();
}

function openPersonDrawer(personId) {
  lastTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const p = PEOPLE.find((x) => x.id === personId) || PEOPLE[0];
  drawerHost.innerHTML = `
    <section class="v2-drawer-panel" role="dialog" aria-modal="true" aria-labelledby="v2-drawer-title">
      <header class="v2-modal-head">
        <div>
          <p class="v2-eyebrow">Pessoa · ${esc(p.id)}</p>
          <h2 id="v2-drawer-title" style="margin:0;font-size:19px;">${esc(p.name)}</h2>
        </div>
        <button type="button" class="v2-icon-btn" id="close-drawer-btn" aria-label="Fechar painel lateral">${icon('x', 18)}</button>
      </header>
      <div class="v2-modal-body">
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${badgeHtml(p.status, p.tone)}
          ${badgeHtml(p.role, 'earth')}
        </div>
        <dl class="v2-facts">
          <div><dt>Eixo temático</dt><dd>${esc(p.axis)}</dd></div>
          <div><dt>Ingresso</dt><dd class="tabular-nums">${esc(p.entry)}</dd></div>
          <div><dt>Frequência no ciclo</dt><dd class="tabular-nums">${esc(p.frequency)}</dd></div>
          <div><dt>Contato mascarado</dt><dd>${esc(p.email)}</dd></div>
        </dl>
        <div class="v2-receipt">
          <strong>Histórico resumido de vínculo</strong>
          <ol class="v2-timeline">
            <li><strong>Situação atual: ${esc(p.status)}</strong><div style="font-size:12.5px;color:var(--geapa-text-muted);">Semestre ${esc(p.semester)}</div></li>
            <li><strong>Ingresso registrado</strong><div style="font-size:12.5px;color:var(--geapa-text-muted);">Ciclo ${esc(p.entry)}</div></li>
          </ol>
        </div>
      </div>
      <footer class="v2-modal-foot">
        <button type="button" class="v2-btn v2-btn-secondary" id="close-drawer-btn-foot">Fechar</button>
      </footer>
    </section>
  `;
  drawerHost.hidden = false;
  drawerHost.querySelector('#close-drawer-btn')?.focus();
}

function openConfirmDiscard() {
  confirmHost.innerHTML = `
    <section class="v2-modal-panel" style="width:min(440px,100%);" role="alertdialog" aria-modal="true" aria-labelledby="v2-confirm-title">
      <div class="v2-modal-body" style="padding:24px;">
        <h2 id="v2-confirm-title" style="margin:0;font-size:18px;">Descartar alterações?</h2>
        <p style="margin:0;color:var(--geapa-text-secondary);">Existem alterações não salvas neste formulário. Se fechar agora, o rascunho será perdido.</p>
      </div>
      <footer class="v2-modal-foot">
        <button type="button" class="v2-btn v2-btn-primary" id="keep-draft-btn">Continuar editando</button>
        <button type="button" class="v2-btn v2-btn-secondary" id="discard-draft-btn">Descartar e sair</button>
      </footer>
    </section>
  `;
  confirmHost.hidden = false;
  confirmHost.querySelector('#keep-draft-btn')?.focus();
}

function closeModal(force = false) {
  if (modalHost.hidden) return;
  if (!force && state.modalDirty) {
    openConfirmDiscard();
    return;
  }
  modalHost.hidden = true;
  modalHost.innerHTML = '';
  state.modalDirty = false;
  if (lastTrigger?.isConnected) lastTrigger.focus();
}

function closeDrawer() {
  if (drawerHost.hidden) return;
  drawerHost.hidden = true;
  drawerHost.innerHTML = '';
  if (lastTrigger?.isConnected) lastTrigger.focus();
}

document.addEventListener('click', (e) => {
  const t = e.target instanceof Element ? e.target : null;
  if (!t) return;

  const dirBtn = t.closest('[data-set-direction]');
  if (dirBtn) { state.direction = dirBtn.dataset.setDirection; renderShell(); return; }

  const modeBtn = t.closest('[data-set-mode]');
  if (modeBtn) { state.mode = modeBtn.dataset.setMode; state.notifPopoverOpen = false; state.profilePopoverOpen = false; renderShell(); return; }

  const sessBtn = t.closest('[data-set-session]');
  if (sessBtn) { state.session = sessBtn.dataset.setSession; if (state.session === 'public' && state.screen === 'area-autenticada') state.screen = 'inicio-publico'; renderShell(); return; }

  const navBtn = t.closest('[data-nav-screen]');
  if (navBtn) {
    state.mode = 'prototype';
    state.screen = navBtn.dataset.navScreen;
    state.mobileSidebarOpen = false;
    state.phoneDrawer = false;
    state.notifPopoverOpen = false;
    state.profilePopoverOpen = false;
    renderShell();
    return;
  }

  const cmpBtn = t.closest('[data-compare-topic]');
  if (cmpBtn) { state.compareTopic = cmpBtn.dataset.compareTopic; renderShell(); return; }

  const actViewBtn = t.closest('[data-act-view]');
  if (actViewBtn) { state.actView = actViewBtn.dataset.actView; renderShell(); return; }

  if (t.closest('#act-clear-btn')) { state.actQuery = ''; state.actStatus = ''; renderShell(); return; }

  const notifFilterBtn = t.closest('[data-notif-filter]');
  if (notifFilterBtn) { state.notifFilter = notifFilterBtn.dataset.notifFilter; renderShell(); return; }

  const notifMarkBtn = t.closest('[data-notif-mark]');
  if (notifMarkBtn) {
    const n = state.notifications.find((x) => x.id === notifMarkBtn.dataset.notifMark);
    if (n) n.read = true;
    renderShell();
    return;
  }

  if (t.closest('#notif-mark-all-page') || t.closest('#popover-mark-all')) {
    state.notifications.forEach((n) => { n.read = true; });
    renderShell();
    showToast('Todas as notificações foram marcadas como lidas.');
    return;
  }

  if (t.closest('#toggle-collapse-btn')) { state.sidebarCollapsed = !state.sidebarCollapsed; renderShell(); return; }
  if (t.closest('#mobile-nav-open')) { state.mobileSidebarOpen = !state.mobileSidebarOpen; renderShell(); return; }
  if (t.closest('#v2-bell-btn')) { state.notifPopoverOpen = !state.notifPopoverOpen; state.profilePopoverOpen = false; renderShell(); return; }
  if (t.closest('#v2-profile-btn')) { state.profilePopoverOpen = !state.profilePopoverOpen; state.notifPopoverOpen = false; renderShell(); return; }
  if (t.closest('#phone-menu-btn')) { state.phoneDrawer = true; renderShell(); return; }
  if (t.closest('#phone-drawer-close') || t.id === 'phone-drawer-backdrop') { state.phoneDrawer = false; renderShell(); return; }

  const openAct = t.closest('[data-open-activity]');
  if (openAct) { openModal('activity', openAct.dataset.openActivity); return; }

  const openPer = t.closest('[data-open-person]');
  if (openPer) { openPersonDrawer(openPer.dataset.openPerson); return; }

  const openMod = t.closest('[data-open-modal]');
  if (openMod) { state.profilePopoverOpen = false; openModal(openMod.dataset.openModal); return; }

  if (t.closest('[data-open-confirm]')) { openConfirmDiscard(); return; }

  if (t.closest('[data-close-modal]') || t === modalHost) { closeModal(false); return; }
  if (t.closest('#close-drawer-btn') || t.closest('#close-drawer-btn-foot') || t === drawerHost) { closeDrawer(); return; }

  if (t.closest('#keep-draft-btn')) { confirmHost.hidden = true; confirmHost.innerHTML = ''; return; }
  if (t.closest('#discard-draft-btn')) { confirmHost.hidden = true; confirmHost.innerHTML = ''; closeModal(true); return; }

  if (t.closest('#toggle-session-suspend')) {
    state.modalSuspended = !state.modalSuspended;
    const banner = modalHost.querySelector('#modal-session-banner');
    const saveBtn = modalHost.querySelector('#modal-save-btn');
    if (banner) banner.hidden = !state.modalSuspended;
    if (saveBtn) saveBtn.disabled = state.modalSuspended;
    return;
  }

  if (t.closest('#ack-norm-btn')) {
    state.notifications.forEach((n) => { if (n.id === 'NOTIF-01') n.read = true; });
    closeModal(true);
    renderShell();
    showToast('Ciência normativa registrada (simulação ilustrativa).');
    return;
  }

  if (t.closest('#modal-save-btn')) {
    closeModal(true);
    showToast('Operação confirmada (recibo ilustrativo gerado).');
    return;
  }

  if (t.closest('#confirm-logout-btn')) {
    closeModal(true);
    state.session = 'public';
    state.screen = 'inicio-publico';
    renderShell();
    showToast('Sessão encerrada.');
    return;
  }

  const toastBtn = t.closest('[data-toast]');
  if (toastBtn) { showToast(toastBtn.dataset.toast); return; }

  if ((state.notifPopoverOpen || state.profilePopoverOpen) && !t.closest('.v2-popover-wrap')) {
    state.notifPopoverOpen = false;
    state.profilePopoverOpen = false;
    renderShell();
  }
});

document.addEventListener('input', (e) => {
  const t = e.target;
  if (!(t instanceof HTMLElement)) return;
  if (t.id === 'act-search-input') {
    state.actQuery = t.value;
    renderShell();
    const el = document.getElementById('act-search-input');
    if (el instanceof HTMLInputElement) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
  }
  if (t.id === 'people-search-input') {
    state.peopleQuery = t.value;
    renderShell();
    const el = document.getElementById('people-search-input');
    if (el instanceof HTMLInputElement) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
  }
  if (t.hasAttribute('data-dirty-watch')) { state.modalDirty = true; }
});

document.addEventListener('change', (e) => {
  const t = e.target;
  if (!(t instanceof HTMLElement)) return;
  if (t.id === 'act-status-select') { state.actStatus = t.value; renderShell(); }
  if (t.hasAttribute('data-dirty-watch')) { state.modalDirty = true; }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!confirmHost.hidden) { confirmHost.hidden = true; confirmHost.innerHTML = ''; return; }
    if (!modalHost.hidden) { closeModal(false); return; }
    if (!drawerHost.hidden) { closeDrawer(); return; }
    if (state.notifPopoverOpen || state.profilePopoverOpen || state.mobileSidebarOpen || state.phoneDrawer) {
      state.notifPopoverOpen = false; state.profilePopoverOpen = false; state.mobileSidebarOpen = false; state.phoneDrawer = false;
      renderShell();
    }
  }
  if (e.key === 'Tab' && !modalHost.hidden && confirmHost.hidden) {
    const focusables = [...modalHost.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled)')];
    if (!focusables.length) return;
    const first = focusables[0], last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
});

const evalBar = document.querySelector('.proto-eval-bar');
if (evalBar) {
  const syncEvalBarHeight = () => {
    document.documentElement.style.setProperty('--proto-eval-height', `${Math.ceil(evalBar.getBoundingClientRect().height)}px`);
  };
  syncEvalBarHeight();
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(syncEvalBarHeight).observe(evalBar);
}

renderShell();
