// Presentation only: routes remain resolved by the existing navigation contract.
import { esc, greetingName, icon, statusBadge, statusToneFor } from './design-system.mjs';
import { openChangelogDialog } from './changelog-viewer.mjs';
import { mountPortalFooter } from './portal-footer.mjs';
import { mountPortalSettings } from './portal-settings.mjs';
import { setupNotificationsBell } from './notifications-bell.mjs';

type Route = { id: string; label: string; grupoMenu: string; status: string };
type Navigation = {
  getAllowedRoutes(): Route[];
  getRotas?(): Route[];
  resolveRouteAccess?(sessao: unknown, rota: Route): { ok: boolean };
  getRotaAtual(): string;
  fecharMenu(): void;
};
type Context = { authenticated?: boolean; accessPending?: boolean; enrollment?: boolean };

const PERSONAL_ICON_MAP: Record<string, string> = {
  'meu-perfil': 'user',
  'minha-situacao': 'shield',
  frequencia: 'clock',
  'minhas-apresentacoes': 'clipboard',
  ingresso: 'checkCircle'
};

export function personalRoutes(routes: Route[], context: Context): Route[] {
  if (!context.authenticated || context.accessPending) return [];
  return routes.filter((r) => r.grupoMenu === 'meu-vinculo' && r.status === 'implementado');
}

export function greeting(name: string, preferredName?: string) {
  const chosen = greetingName(name, preferredName);
  const first = chosen.split(/\s+/).filter(Boolean)[0] || '';
  return {
    label: chosen ? 'Olá, ' + chosen : 'Minha conta',
    initial: first.charAt(0).toLocaleUpperCase('pt-BR') || 'G'
  };
}

export function setupGlobalShell(nav: Navigation, context: () => Context) {
  const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const host = el('personal-menu'),
    button = el<HTMLButtonElement>('personal-toggle'),
    panel = el('personal-panel'),
    links = el('personal-links'),
    identity = el('usuario-contexto'),
    status = el('estado-acesso'),
    sidebar = el('portal-sidebar'),
    toggle = el<HTMLButtonElement>('menu-toggle'),
    header = document.querySelector<HTMLElement>('.portal-header')!,
    frame = document.querySelector<HTMLElement>('.portal-frame'),
    collapseBtn = document.getElementById('sidebar-collapse-toggle') as HTMLButtonElement | null;

  let flyoutOrigin: HTMLElement | null = null;
  let flyout = document.getElementById('sidebar-flyout');
  if (!flyout && frame) {
    flyout = document.createElement('div');
    flyout.id = 'sidebar-flyout';
    flyout.className = 'geapa-sidebar-flyout';
    flyout.setAttribute('role', 'menu');
    flyout.hidden = true;
    frame.append(flyout);
  }

  let railTooltip = document.getElementById('sidebar-rail-tooltip');
  if (!railTooltip && frame) {
    railTooltip = document.createElement('div');
    railTooltip.id = 'sidebar-rail-tooltip';
    railTooltip.className = 'geapa-rail-tooltip';
    railTooltip.setAttribute('role', 'tooltip');
    railTooltip.hidden = true;
    frame.append(railTooltip);
  }

  const isDesktopCollapsed = () =>
    Boolean(
      frame?.classList.contains('sidebar-collapsed') &&
        (typeof matchMedia !== 'function' || matchMedia('(min-width: 900px)').matches)
    );

  const hideTooltip = () => {
    if (railTooltip) {
      railTooltip.hidden = true;
      railTooltip.textContent = '';
    }
  };

  const showTooltip = (target: HTMLElement) => {
    if (!railTooltip || !isDesktopCollapsed() || (flyout && !flyout.hidden)) {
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
  };

  const closeFlyout = (returnFocus = false) => {
    if (!flyout) return;
    flyout.hidden = true;
    flyout.replaceChildren();
    sidebar.querySelectorAll<HTMLElement>('.nav-group.flyout-open').forEach((g) => g.classList.remove('flyout-open'));
    sidebar.querySelectorAll<HTMLElement>('[data-nav-group-toggle]').forEach((s) => s.removeAttribute('aria-expanded'));
    const origin = flyoutOrigin;
    flyoutOrigin = null;
    if (returnFocus && origin?.isConnected) origin.focus({ preventScroll: true });
  };

  const openFlyout = (summaryEl: HTMLElement) => {
    if (!flyout || !isDesktopCollapsed()) return;
    const group = summaryEl.closest<HTMLElement>('.nav-group');
    const itemsBox = group?.querySelector<HTMLElement>('.nav-group-items');
    if (!group || !itemsBox) return;
    if (flyoutOrigin === summaryEl && !flyout.hidden) {
      closeFlyout(false);
      return;
    }
    closeFlyout(false);
    hideTooltip();

    const title = summaryEl.getAttribute('aria-label') || summaryEl.textContent?.trim() || 'Navegação';
    const headerDiv = document.createElement('div');
    headerDiv.className = 'geapa-flyout-header';
    headerDiv.textContent = title;

    const listDiv = document.createElement('div');
    listDiv.className = 'geapa-flyout-items';
    for (const child of itemsBox.children) {
      const clone = child.cloneNode(true) as HTMLElement;
      clone.setAttribute('role', 'menuitem');
      listDiv.append(clone);
    }

    flyout.replaceChildren(headerDiv, listDiv);
    flyout.setAttribute('aria-label', title);
    flyout.hidden = false;

    const sRect = summaryEl.getBoundingClientRect();
    const sideRect = sidebar.getBoundingClientRect();
    const fHeight = flyout.offsetHeight || 220;
    const maxTop = Math.max(12, window.innerHeight - fHeight - 16);
    const clampedTop = Math.min(Math.max(12, Math.round(sRect.top)), maxTop);
    flyout.style.setProperty('--flyout-top', clampedTop + 'px');
    flyout.style.setProperty('--flyout-left', Math.round(sideRect.right + 8) + 'px');

    group.classList.add('flyout-open');
    summaryEl.setAttribute('aria-expanded', 'true');
    flyoutOrigin = summaryEl;

    const preferred =
      flyout.querySelector<HTMLElement>('.nav-button.active, [aria-current="page"]') ||
      flyout.querySelector<HTMLElement>('button:not(:disabled)');
    preferred?.focus({ preventScroll: true });
  };

  const SIDEBAR_STORAGE_KEY = 'geapa.ui.sidebarCollapsed';
  const applyCollapsed = (collapsed: boolean, persist = false) => {
    if (!frame || !collapseBtn) return;
    frame.classList.toggle('sidebar-collapsed', collapsed);
    collapseBtn.setAttribute('aria-expanded', String(!collapsed));
    collapseBtn.setAttribute('aria-label', collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral');
    collapseBtn.setAttribute('title', collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral');
    const textNode = collapseBtn.querySelector('span');
    if (textNode) textNode.textContent = collapsed ? 'Expandir' : 'Recolher menu';
    if (!collapsed) {
      closeFlyout(false);
      hideTooltip();
    }
    if (persist) {
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? '1' : '0');
      } catch {
        // Preferência visual opcional; falha silenciosa em ambiente restrito.
      }
    }
  };
  if (collapseBtn && frame) {
    let saved = false;
    try {
      saved = localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
    } catch {
      saved = false;
    }
    applyCollapsed(saved, false);
    collapseBtn.addEventListener('click', () => {
      applyCollapsed(!frame.classList.contains('sidebar-collapsed'), true);
    });
  }

  sidebar.addEventListener('click', (e) => {
    const summaryEl = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-nav-group-toggle]') : null;
    if (!summaryEl || !isDesktopCollapsed()) return;
    e.preventDefault();
    openFlyout(summaryEl);
  });

  sidebar.addEventListener('pointerover', (e) => {
    const target = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-nav-group-toggle], #sidebar-collapse-toggle, #sidebar-settings-btn') : null;
    if (target) showTooltip(target);
  });
  sidebar.addEventListener('pointerout', (e) => {
    const related = e.relatedTarget instanceof Element ? e.relatedTarget.closest('[data-nav-group-toggle], #sidebar-collapse-toggle, #sidebar-settings-btn') : null;
    if (!related) hideTooltip();
  });
  sidebar.addEventListener('focusin', (e) => {
    const target = e.target instanceof HTMLElement ? e.target.closest<HTMLElement>('[data-nav-group-toggle], #sidebar-collapse-toggle, #sidebar-settings-btn') : null;
    if (target) showTooltip(target);
  });
  sidebar.addEventListener('focusout', () => hideTooltip());

  flyout?.addEventListener('click', (e) => {
    const target = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-route-target], [data-geapa-explain]') : null;
    if (!target || (target as HTMLButtonElement).disabled) return;
    closeFlyout(false);
  });

  flyout?.addEventListener('keydown', (e) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End', 'Escape'].includes(e.key)) return;
    e.preventDefault();
    if (e.key === 'Escape') {
      closeFlyout(true);
      return;
    }
    const items = [...flyout.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
    if (!items.length) return;
    const idx = items.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? items.length - 1
          : (idx + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    items[next]?.focus();
  });

  const close = (focus = false) => {
    panel.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (focus) button.focus();
  };

  function update() {
    const c = context();
    host.hidden = !c.authenticated;
    if (host.hidden) {
      close();
      identity.textContent = '';
      delete identity.dataset.preferredName;
    }
    const name = greeting(
      identity.hidden ? '' : identity.textContent || '',
      identity.hidden ? '' : identity.dataset.preferredName || ''
    );
    button.querySelector('.personal-greeting')!.textContent = name.label;
    button.querySelector('.personal-avatar')!.textContent = name.initial;
    const routes = personalRoutes(nav.getAllowedRoutes(), c);
    if (c.enrollment && c.authenticated && !c.accessPending) {
      routes.push({ id: 'ingresso', label: 'Meu ingresso', grupoMenu: 'meu-vinculo', status: 'implementado' });
    }
    // Preserve keyboard focus when the context notification carries no UI change.
    const signature = JSON.stringify(routes.map((r) => [r.id, r.label])) + nav.getRotaAtual();
    if (links.dataset.signature !== signature) {
      links.replaceChildren();
      for (const r of routes) {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.routeTarget = r.id;
        b.innerHTML = `${icon(PERSONAL_ICON_MAP[r.id] || 'fileText', 16)}<span>${esc(r.label)}</span>`;
        if (r.id === nav.getRotaAtual()) b.setAttribute('aria-current', 'page');
        links.append(b);
      }
      links.dataset.signature = signature;
    }
    el('personal-status').textContent = status.textContent;
    const portalApp = document.getElementById('portal-app');
    const isPublicView = portalApp?.dataset?.routePublic === 'true';
    const hideGuestBanner = !c.authenticated && isPublicView && status.dataset.state !== 'ERROR';
    status.hidden = hideGuestBanner;
    el('session-retry').hidden = hideGuestBanner || c.authenticated === true || !['ERROR', 'BLOCKED'].includes(status.dataset.state || '');

    const publicShowcase = document.querySelector<HTMLElement>('[data-public-home-showcase]');
    const editorialBox = document.getElementById('home-editorial-content');
    const memberDash = document.getElementById('member-home-dashboard');
    const showMemberDash = Boolean(c.authenticated && !c.accessPending);
    if (publicShowcase) publicShowcase.hidden = showMemberDash;
    if (editorialBox) editorialBox.hidden = showMemberDash || editorialBox.dataset.homeEditorialPublished !== 'true';
    if (memberDash) {
      memberDash.hidden = !showMemberDash;
      if (showMemberDash) {
        const allAllowed = typeof nav.getAllowedRoutes === 'function' ? nav.getAllowedRoutes() : [];
        const ativRoute = typeof nav.getRotas === 'function' ? nav.getRotas().find((r) => r.id === 'atividades') : null;
        const showAtividadesAction = ativRoute && typeof nav.resolveRouteAccess === 'function'
          ? nav.resolveRouteAccess({}, ativRoute).ok
          : allAllowed.some((r) => r.id === 'atividades');
        const situacaoAtivBtn = document.querySelector<HTMLButtonElement>('[data-open-atividades]');
        if (situacaoAtivBtn) situacaoAtivBtn.hidden = !showAtividadesAction;
        const adminShortcuts = allAllowed.filter((r) => r.grupoMenu === 'gestao-geapa' && r.status === 'implementado');
        const unreadText = document.getElementById('notifications-badge')?.hidden ? '0' : document.getElementById('notifications-badge')?.textContent || '0';
        const accessLabel = status.textContent?.trim() || 'Ativo';
        const dashSig = JSON.stringify([name.label, accessLabel, unreadText, showAtividadesAction, routes.map((r) => r.id), adminShortcuts.map((r) => r.id)]);
        if (memberDash.dataset.signature !== dashSig) {
          memberDash.dataset.signature = dashSig;
          memberDash.innerHTML =
            `<header class="geapa-page-header"><div><p class="geapa-eyebrow">Área Pessoal · Portal GEAPA</p><h2>${esc(name.label)}</h2><p>Central pessoal de acompanhamento do seu vínculo, atividades e módulos autorizados.</p></div>` +
            `<div class="geapa-page-actions">${showAtividadesAction ? `<button type="button" class="secondary-button" data-route-target="atividades">${icon('calendar', 16)} Próximas atividades</button>` : ''}<button type="button" class="primary-button" data-route-target="minha-situacao">${icon('shield', 16)} Meu vínculo</button></div></header>` +
            `<div class="geapa-kpi-strip">` +
            `<div class="geapa-kpi-card"><span class="geapa-kpi-label">Situação do acesso</span><div>${statusBadge(accessLabel, statusToneFor(accessLabel, 'membership'))}</div></div>` +
            `<div class="geapa-kpi-card"><span class="geapa-kpi-label">Notificações não lidas</span><div class="geapa-kpi-value">${esc(unreadText)}</div><span class="geapa-kpi-meta">Consulte o sino no topo</span></div>` +
            `<div class="geapa-kpi-card"><span class="geapa-kpi-label">Módulos pessoais</span><div class="geapa-kpi-value">${routes.length}</div><span class="geapa-kpi-meta">Disponíveis para sua conta</span></div>` +
            (adminShortcuts.length ? `<div class="geapa-kpi-card"><span class="geapa-kpi-label">Gestão autorizada</span><div class="geapa-kpi-value">${adminShortcuts.length}</div><span class="geapa-kpi-meta">Áreas administrativas</span></div>` : '') +
            `</div>` +
            `<section class="geapa-member-shortcuts"><h3>Minha área pessoal</h3><div class="geapa-record-grid">${routes
              .map(
                (r) =>
                  `<article class="geapa-record geapa-shortcut-card"><div class="geapa-record-head"><strong>${icon(PERSONAL_ICON_MAP[r.id] || 'fileText', 18)} ${esc(r.label)}</strong></div><div class="geapa-record-foot"><button type="button" class="secondary-button" data-route-target="${esc(r.id)}">Abrir ${esc(r.label)}</button></div></article>`
              )
              .join('')}</div></section>` +
            (adminShortcuts.length
              ? `<section class="geapa-member-shortcuts"><h3>Atalhos de Gestão autorizados</h3><div class="geapa-record-grid">${adminShortcuts
                  .slice(0, 8)
                  .map(
                    (r) =>
                      `<article class="geapa-record geapa-shortcut-card"><div class="geapa-record-head"><strong>${icon('shield', 17)} ${esc(r.label)}</strong></div><div class="geapa-record-foot"><button type="button" class="secondary-button" data-route-target="${esc(r.id)}">Acessar</button></div></article>`
                  )
                  .join('')}</div></section>`
              : '');
        }
      }
    }
  }

  button.addEventListener('click', () => {
    update();
    if (panel.hidden) {
      nav.fecharMenu();
      closeFlyout(false);
      const notifPanel = el('notifications-panel');
      if (notifPanel) {
        notifPanel.hidden = true;
        el<HTMLButtonElement>('notifications-toggle')?.setAttribute('aria-expanded', 'false');
      }
      panel.hidden = false;
      button.setAttribute('aria-expanded', 'true');
      (panel.querySelector('button') as HTMLElement | null)?.focus();
    } else close();
  });

  el('session-retry').addEventListener('click', () => el('atualizar-acesso').click());
  document.getElementById('historico-atualizacoes')?.addEventListener('click', () => {
    close();
    void openChangelogDialog({ triggerEl: button });
  });
  panel.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('button')) close();
  });
  document.addEventListener('pointerdown', (e) => {
    if (!host.contains(e.target as Node)) close();
    if (flyout && !flyout.hidden && !sidebar.contains(e.target as Node) && !flyout.contains(e.target as Node)) {
      closeFlyout(false);
    }
  });
  document.addEventListener('focusin', (e) => {
    if (!host.contains(e.target as Node)) close();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (flyout && !flyout.hidden) {
        e.preventDefault();
        closeFlyout(true);
      } else if (!panel.hidden) {
        e.preventDefault();
        close(true);
      } else if (toggle.getAttribute('aria-expanded') === 'true') {
        nav.fecharMenu();
        toggle.focus();
      }
    }
    if (e.key === 'Tab' && toggle.getAttribute('aria-expanded') === 'true' && matchMedia('(max-width: 899px)').matches) {
      const items = [...sidebar.querySelectorAll<HTMLElement>('button:not([hidden]),summary,a[href]')].filter((n) => n.getClientRects().length);
      const first = items[0],
        last = items.at(-1);
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    }
  });
  panel.addEventListener('keydown', (e) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const items = [...panel.querySelectorAll<HTMLButtonElement>('button:not([hidden])')],
      index = items.indexOf(document.activeElement as HTMLButtonElement);
    items[e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (index + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
  });
  toggle.addEventListener('click', () => {
    close();
    closeFlyout(false);
    if (toggle.getAttribute('aria-expanded') === 'true') {
      (sidebar.querySelector('summary,button,a') as HTMLElement | null)?.focus();
    }
  });
  window.addEventListener('resize', () => {
    closeFlyout(false);
    hideTooltip();
  });
  document.addEventListener('portal:menuupdated', () => {
    closeFlyout(false);
    update();
  });
  document.addEventListener('portal:navigationchange', () => {
    close();
    closeFlyout(false);
    update();
    const title = document.querySelector<HTMLElement>('#portal-app section:not([hidden]) h2, #portal-app section:not([hidden]) h1');
    if (title) {
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
    }
  });
  new MutationObserver(update).observe(identity, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  new MutationObserver(update).observe(status, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-state'] });
  // Real header height is shared by drawer and backdrop, including zoom/rotation.
  new ResizeObserver(() => document.documentElement.style.setProperty('--portal-header-height', header.getBoundingClientRect().height + 'px')).observe(header);
  setupNotificationsBell({ nav, context });
  mountPortalFooter();
  mountPortalSettings();
  update();
}
