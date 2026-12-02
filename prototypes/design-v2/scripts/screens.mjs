import { icon } from './icons.mjs';
import {
  esc, SYNTHETIC_MEMBER, PUBLIC_AXES, ACTIVITIES, NORMS, LEGACY_NORM_ARCHIVE, PEOPLE
} from './data.mjs';

export function badgeHtml(label, tone = 'neutral', iconName = '') {
  return `<span class="v2-badge v2-badge-${tone}">${iconName ? icon(iconName, 13) : ''}${esc(label)}</span>`;
}

export function renderScreen(state) {
  switch (state.screen) {
    case 'inicio-publico': return screenPublicHome(state);
    case 'area-autenticada': return screenMemberHome(state);
    case 'gestao-atividades': return screenActivities(state);
    case 'gestao-normas': return screenNorms(state);
    case 'gestao-pessoas': return screenPeople(state);
    case 'central-notificacoes': return screenNotifications(state);
    case 'dialogos-modais': return screenDialogs(state);
    case 'navegacao-mobile': return screenMobile(state);
    default: return screenPublicHome(state);
  }
}

function screenPublicHome(state) {
  const isMember = state.session === 'member';
  const heroActions = isMember
    ? `<button type="button" class="v2-btn v2-btn-primary" data-nav-screen="area-autenticada">${icon('user', 16)} Ir para Meu vínculo</button>
       <button type="button" class="v2-btn v2-btn-secondary" data-nav-screen="gestao-atividades">${icon('calendar', 16)} Próximas atividades</button>`
    : `<button type="button" class="v2-btn v2-btn-primary" data-toast="Ação Entrar disponível apenas para visitante não autenticado.">${icon('logIn', 16)} Entrar no Portal</button>
       <button type="button" class="v2-btn v2-btn-secondary" data-toast="Formulário de interesse ilustrativo (protótipo).">Tenho interesse</button>
       <button type="button" class="v2-btn v2-btn-ghost" data-nav-screen="gestao-normas">Documentos públicos</button>`;

  return `
    <section class="v2-hero" aria-labelledby="hero-title">
      <div>
        <p class="v2-eyebrow">${icon('sprout', 14)} Grupo de Estudos em Agricultura e Pesquisa Aplicada · UFMT</p>
        <h1 id="hero-title">Ciência agronômica, formação acadêmica e extensão rural</h1>
        <p class="v2-page-subtitle">
          Conheça a história, os eixos temáticos, as normas vigentes e a agenda aberta do GEAPA.
          Membros vinculados acessam frequência, apresentações e rotinas institucionais com segurança.
        </p>
        <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:22px;">
          ${heroActions}
        </div>
        ${isMember ? `<p class="v2-field-help" style="margin-top:10px;">Sessão ativa detectada: o botão <strong>Entrar</strong> foi substituído por atalhos úteis do membro (correção aplicada).</p>` : ''}
      </div>
      <aside class="v2-hero-aside" aria-label="Identidade institucional do GEAPA">
        <div class="v2-hero-logo-box">
          <img src="/assets/icons/icon-192.png" alt="Logotipo oficial do GEAPA">
          <div>
            <strong>GEAPA · UFMT</strong>
            <div style="font-size:13px;color:var(--geapa-text-secondary);">Portal Institucional</div>
          </div>
        </div>
        <dl class="v2-facts" style="grid-template-columns:1fr;">
          <div><dt>Próximo encontro aberto</dt><dd>${esc(ACTIVITIES[0].date)} — ${esc(ACTIVITIES[0].location)}</dd></div>
          <div><dt>Norma matriz vigente</dt><dd>Regimento Interno (publicado em 14/05/2026)</dd></div>
        </dl>
      </aside>
    </section>

    <section aria-labelledby="axes-title" style="margin-bottom:28px;">
      <div class="v2-page-head" style="margin-bottom:14px;">
        <div>
          <p class="v2-eyebrow">Produção e pesquisa</p>
          <h2 id="axes-title" style="margin:0;font-size:20px;font-family:var(--geapa-font-display);">Eixos temáticos orientativos</h2>
        </div>
        <button type="button" class="v2-btn v2-btn-secondary v2-btn-sm" data-nav-screen="gestao-atividades">Ver agenda completa</button>
      </div>
      <div class="v2-grid-3">
        ${PUBLIC_AXES.map((ax, idx) => `
          <article class="v2-card">
            <div class="v2-card-head">
              ${badgeHtml(`Eixo ${idx + 1}`, 'earth')}
            </div>
            <h3 class="v2-card-title">${esc(ax.title)}</h3>
            <p style="margin:0;color:var(--geapa-text-secondary);font-size:14px;">${esc(ax.summary)}</p>
          </article>
        `).join('')}
      </div>
    </section>

    <section aria-labelledby="public-norms-title">
      <div class="v2-page-head" style="margin-bottom:14px;">
        <div>
          <p class="v2-eyebrow">Transparência institucional</p>
          <h2 id="public-norms-title" style="margin:0;font-size:20px;font-family:var(--geapa-font-display);">Documentos e normas públicas</h2>
        </div>
      </div>
      <div class="v2-grid-2">
        ${NORMS.map((n) => `
          <article class="v2-card">
            <div class="v2-card-head">
              <h3 class="v2-card-title">${esc(n.shortName)}</h3>
              ${badgeHtml(n.status, n.tone, 'checkCircle')}
            </div>
            <p style="margin:0;color:var(--geapa-text-secondary);font-size:14px;">${esc(n.description)}</p>
            <div class="v2-card-foot">
              <span style="font-size:12.5px;color:var(--geapa-text-muted);">Vigência desde ${esc(n.effectiveFrom)}</span>
              <button type="button" class="v2-btn v2-btn-secondary v2-btn-sm" data-nav-screen="gestao-normas">${icon('fileText', 15)} Consultar norma</button>
            </div>
          </article>
        `).join('')}
      </div>
    </section>
  `;
}

function screenMemberHome(state) {
  const unread = state.notifications.filter((n) => !n.read).length;
  return `
    <div class="v2-page-head">
      <div>
        <p class="v2-eyebrow">${icon('user', 14)} Área pessoal · ${esc(SYNTHETIC_MEMBER.semester)}</p>
        <h1 class="v2-page-title">Olá, ${esc(SYNTHETIC_MEMBER.firstName)}</h1>
        <p class="v2-page-subtitle">Acompanhe seu vínculo institucional, próxima atividade e pendências em aberto.</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" class="v2-btn v2-btn-secondary" data-open-modal="vinculo">${icon('fileText', 16)} Solicitar suspensão / desligamento</button>
        <button type="button" class="v2-btn v2-btn-primary" data-nav-screen="gestao-atividades">${icon('calendar', 16)} Próximas atividades</button>
      </div>
    </div>

    ${unread > 0 ? `
      <div class="v2-callout v2-callout-warning" style="margin-bottom:20px;">
        ${icon('alertTriangle', 18)}
        <div style="flex:1;">
          <strong>Comunicação normativa aguardando ciência</strong>
          <div style="font-size:13.5px;margin-top:2px;">Há uma atualização no Regimento Interno disponível para leitura e confirmação.</div>
        </div>
        <button type="button" class="v2-btn v2-btn-secondary v2-btn-sm" data-open-modal="norm-awareness">Abrir aviso</button>
      </div>
    ` : ''}

    <div class="v2-grid-4" style="margin-bottom:22px;">
      <div class="v2-kpi-card">
        <div class="v2-kpi-label">Situação do vínculo</div>
        <div style="margin-top:6px;">${badgeHtml(SYNTHETIC_MEMBER.statusLabel, 'success', 'checkCircle')}</div>
      </div>
      <div class="v2-kpi-card">
        <div class="v2-kpi-label">Frequência no semestre</div>
        <div class="v2-kpi-value">91%</div>
      </div>
      <div class="v2-kpi-card">
        <div class="v2-kpi-label">Notificações não lidas</div>
        <div class="v2-kpi-value">${unread}</div>
      </div>
      <div class="v2-kpi-card">
        <div class="v2-kpi-label">Pendências pessoais</div>
        <div class="v2-kpi-value">${SYNTHETIC_MEMBER.pendingCount}</div>
      </div>
    </div>

    <div class="v2-grid-2">
      <article class="v2-card">
        <div class="v2-card-head">
          <div>
            <p class="v2-eyebrow">Próxima atividade</p>
            <h2 class="v2-card-title">${esc(ACTIVITIES[0].title)}</h2>
          </div>
          ${badgeHtml(ACTIVITIES[0].status, 'info', 'clock')}
        </div>
        <dl class="v2-facts">
          <div><dt>Data e hora</dt><dd class="tabular-nums">${esc(ACTIVITIES[0].date)}</dd></div>
          <div><dt>Local</dt><dd>${esc(ACTIVITIES[0].location)}</dd></div>
          <div><dt>Eixo temático</dt><dd>${esc(ACTIVITIES[0].axis)}</dd></div>
          <div><dt>Tipo</dt><dd>${esc(ACTIVITIES[0].type)}</dd></div>
        </dl>
        <div class="v2-card-foot">
          <span style="font-size:12.5px;color:var(--geapa-text-muted);">Lista de presença gerenciada pela Secretaria</span>
          <button type="button" class="v2-btn v2-btn-secondary v2-btn-sm" data-open-activity="${ACTIVITIES[0].id}">Ver detalhes</button>
        </div>
      </article>

      <article class="v2-card">
        <div class="v2-card-head">
          <div>
            <p class="v2-eyebrow">Meu cadastro e atuação</p>
            <h2 class="v2-card-title">${esc(SYNTHETIC_MEMBER.name)}</h2>
          </div>
          ${badgeHtml('Dados ilustrativos', 'earth')}
        </div>
        <dl class="v2-facts">
          <div><dt>Função vigente</dt><dd>${esc(SYNTHETIC_MEMBER.roleLabel)}</dd></div>
          <div><dt>Curso / Unidade</dt><dd>${esc(SYNTHETIC_MEMBER.course)}</dd></div>
          <div><dt>Semestre de referência</dt><dd class="tabular-nums">${esc(SYNTHETIC_MEMBER.semester)}</dd></div>
          <div><dt>Apresentação recente</dt><dd>Seminário em Fitossanidade (material aprovado)</dd></div>
        </dl>
        <div class="v2-card-foot">
          <button type="button" class="v2-btn v2-btn-ghost v2-btn-sm" data-open-modal="profile-correction">Solicitar correção cadastral</button>
          <button type="button" class="v2-btn v2-btn-secondary v2-btn-sm" data-nav-screen="central-notificacoes">Ver notificações</button>
        </div>
      </article>
    </div>
  `;
}

function screenActivities(state) {
  const q = state.actQuery.toLowerCase();
  const filtered = ACTIVITIES.filter((a) =>
    (!q || a.title.toLowerCase().includes(q) || a.axis.toLowerCase().includes(q)) &&
    (!state.actStatus || a.status === state.actStatus)
  );
  return `
    <nav class="v2-tabs" aria-label="Seções de Atividades">
      <button type="button" class="v2-tab" aria-current="page">Atividades</button>
      <button type="button" class="v2-tab" data-toast="Subaba Apresentações (navegação modular preservada).">Apresentações</button>
      <button type="button" class="v2-tab" data-toast="Subaba Frequência e RH.">Frequência e RH</button>
      <span class="v2-tab-restricted">
        <button type="button" class="v2-tab" aria-disabled="true">${icon('lock', 14)} Eixos (restrito)</button>
        <button type="button" class="v2-icon-btn v2-icon-btn-ghost" aria-label="Por que Eixos está indisponível?" data-open-modal="permission-explain">${icon('info', 16)}</button>
      </span>
    </nav>

    <div class="v2-page-head">
      <div>
        <p class="v2-eyebrow">Gestão do GEAPA · Atividades</p>
        <h1 class="v2-page-title">Gestão de Atividades</h1>
        <p class="v2-page-subtitle">Acompanhe programação, realizações e ações autorizadas pelo Core para o ciclo ${esc(SYNTHETIC_MEMBER.semester)}.</p>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
        <div class="v2-segmented" role="group" aria-label="Modo de exibição">
          <button type="button" data-act-view="cards" aria-pressed="${state.actView === 'cards'}">Cartões</button>
          <button type="button" data-act-view="table" aria-pressed="${state.actView === 'table'}">Tabela</button>
        </div>
        <button type="button" class="v2-btn v2-btn-primary" data-open-modal="create-activity">${icon('calendar', 16)} Nova atividade</button>
      </div>
    </div>

    <div class="v2-toolbar">
      <div class="v2-toolbar-row">
        <div class="v2-search-box">
          ${icon('search', 16)}
          <label class="sr-only" for="act-search-input">Buscar atividades</label>
          <input id="act-search-input" class="v2-input" type="search" placeholder="Buscar por título ou eixo temático..." value="${esc(state.actQuery)}">
        </div>
        <label class="v2-field" style="min-width:190px;">
          <span class="sr-only">Filtrar por situação</span>
          <select class="v2-select" id="act-status-select">
            <option value="">Todas as situações</option>
            <option value="Agendada" ${state.actStatus === 'Agendada' ? 'selected' : ''}>Agendada</option>
            <option value="Realizada" ${state.actStatus === 'Realizada' ? 'selected' : ''}>Realizada</option>
            <option value="Concluída com pendência de ata" ${state.actStatus === 'Concluída com pendência de ata' ? 'selected' : ''}>Pendência de ata</option>
          </select>
        </label>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:13px;color:var(--geapa-text-muted);">
        <span role="status"><strong>${filtered.length}</strong> atividades exibidas</span>
        ${(state.actQuery || state.actStatus) ? `<button type="button" class="v2-btn v2-btn-ghost v2-btn-sm" id="act-clear-btn">Limpar filtros</button>` : ''}
      </div>
    </div>

    ${filtered.length === 0 ? `
      <div class="v2-empty">
        ${icon('calendar', 28)}
        <strong>Nenhuma atividade corresponde aos filtros aplicados.</strong>
        <button type="button" class="v2-btn v2-btn-secondary v2-btn-sm" id="act-clear-btn">Limpar filtros</button>
      </div>
    ` : state.actView === 'table' ? `
      <div class="v2-table-wrap">
        <table class="v2-table">
          <caption class="sr-only">Lista de atividades do ciclo</caption>
          <thead>
            <tr><th scope="col">Atividade</th><th scope="col">Data</th><th scope="col">Eixo</th><th scope="col">Situação</th><th scope="col">Ações</th></tr>
          </thead>
          <tbody>
            ${filtered.map((a) => `
              <tr>
                <td><strong>${esc(a.title)}</strong><div style="font-size:12px;color:var(--geapa-text-muted);">${esc(a.type)} · ${esc(a.location)}</div></td>
                <td class="tabular-nums">${esc(a.date)}</td>
                <td>${esc(a.axis)}</td>
                <td>${badgeHtml(a.status, a.statusTone)}</td>
                <td><button type="button" class="v2-btn v2-btn-secondary v2-btn-sm" data-open-activity="${a.id}">Opções</button></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    ` : `
      <div class="v2-grid-2">
        ${filtered.map((a) => `
          <article class="v2-card v2-card-interactive" data-open-activity="${a.id}" tabindex="0">
            <div class="v2-card-head">
              <h2 class="v2-card-title">${esc(a.title)}</h2>
              ${badgeHtml(a.status, a.statusTone)}
            </div>
            <dl class="v2-facts">
              <div><dt>Data</dt><dd class="tabular-nums">${esc(a.date)}</dd></div>
              <div><dt>Local</dt><dd>${esc(a.location)}</dd></div>
              <div><dt>Eixo temático</dt><dd>${esc(a.axis)}</dd></div>
              <div><dt>Visibilidade</dt><dd>${esc(a.visibility)}</dd></div>
            </dl>
            <div class="v2-card-foot">
              <span style="font-size:12px;color:var(--geapa-text-muted);font-family:var(--geapa-font-mono);">${esc(a.id)}</span>
              <div style="display:flex;gap:8px;align-items:center;">
                ${a.restrictedAction ? `<span title="${esc(a.restrictedAction.reason)}" style="display:inline-flex;align-items:center;gap:4px;font-size:12px;color:var(--geapa-text-muted);">${icon('lock', 14)} Ação restrita</span>` : ''}
                <button type="button" class="v2-btn v2-btn-secondary v2-btn-sm" data-open-activity="${a.id}">Abrir opções</button>
              </div>
            </div>
          </article>
        `).join('')}
      </div>
    `}
  `;
}

function screenNorms() {
  return `
    <nav class="v2-tabs" aria-label="Seções de Gestão Institucional">
      <button type="button" class="v2-tab" data-toast="Subaba Identidade e contatos.">Identidade e contatos</button>
      <button type="button" class="v2-tab" data-toast="Subaba Parâmetros operacionais.">Parâmetros operacionais</button>
      <button type="button" class="v2-tab" aria-current="page">Normas e documentos</button>
      <button type="button" class="v2-tab" data-toast="Subaba Governança e deliberações.">Governança e deliberações</button>
    </nav>

    <div class="v2-page-head">
      <div>
        <p class="v2-eyebrow">Gestão Institucional · Normas</p>
        <h1 class="v2-page-title">Gestão de Instrumentos Normativos</h1>
        <p class="v2-page-subtitle">Instrumentos oficiais com integridade SHA-256 custodiada pelo Core e controle de ciência dos membros.</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" class="v2-btn v2-btn-secondary" data-open-modal="norm-awareness">${icon('bell', 16)} Simular ciência normativa</button>
        <button type="button" class="v2-btn v2-btn-primary" data-open-modal="norm-update">${icon('upload', 16)} Atualizar documento</button>
      </div>
    </div>

    <div style="display:grid;gap:16px;margin-bottom:24px;">
      ${NORMS.map((n) => `
        <article class="v2-card">
          <div class="v2-card-head">
            <div>
              <p class="v2-eyebrow">${esc(n.officialDenomination)}</p>
              <h2 class="v2-card-title" style="font-size:19px;">${esc(n.shortName)}</h2>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${badgeHtml(n.status, n.tone, 'checkCircle')}
              ${n.custodyVerified ? badgeHtml('Custódia verificada (Core)', 'info', 'shield') : badgeHtml('Referência externa pública', 'earth', 'externalLink')}
            </div>
          </div>
          <p style="margin:0;color:var(--geapa-text-secondary);">${esc(n.description)}</p>
          <dl class="v2-facts">
            <div><dt>Versão</dt><dd>${esc(n.version)}</dd></div>
            <div><dt>Vigência</dt><dd class="tabular-nums">Desde ${esc(n.effectiveFrom)}</dd></div>
          </dl>
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding-top:12px;border-top:1px solid var(--geapa-border-subtle);">
            <span class="v2-hash-pill" title="Hash SHA-256 oficial">SHA-256: ${esc(n.sha256.slice(0, 18))}…</span>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="v2-btn v2-btn-secondary v2-btn-sm" data-toast="Edição de nome abreviado e descrição (NORM_METADATA_UPDATE) sem alterar vigência.">Editar nome/descrição</button>
              <button type="button" class="v2-btn v2-btn-secondary v2-btn-sm" data-open-modal="norm-update">Atualizar documento</button>
            </div>
          </div>
        </article>
      `).join('')}
    </div>

    <details class="v2-card" style="padding:14px 20px;">
      <summary style="cursor:pointer;font-weight:600;color:var(--geapa-brand-earth-text);min-height:36px;display:flex;align-items:center;gap:8px;">
        ${icon('book', 16)} Arquivo histórico e documentos auxiliares (${LEGACY_NORM_ARCHIVE.length})
      </summary>
      <div style="margin-top:12px;display:grid;gap:10px;">
        ${LEGACY_NORM_ARCHIVE.map((item) => `
          <div style="padding:10px 12px;border-radius:var(--geapa-radius-sm);background:var(--geapa-surface-subtle);">
            <strong style="font-size:14px;">${esc(item.title)}</strong>
            <div style="font-size:13px;color:var(--geapa-text-muted);">${esc(item.note)}</div>
          </div>
        `).join('')}
      </div>
    </details>
  `;
}

function screenPeople(state) {
  const q = state.peopleQuery.toLowerCase();
  const list = PEOPLE.filter((p) => !q || p.name.toLowerCase().includes(q) || p.role.toLowerCase().includes(q));
  return `
    <nav class="v2-tabs" aria-label="Seções de Pessoas">
      <button type="button" class="v2-tab" aria-current="page">Pessoas</button>
      <button type="button" class="v2-tab" data-toast="Subaba Perfis e permissões.">Perfis e permissões</button>
      <button type="button" class="v2-tab" data-toast="Subaba Correções cadastrais.">Correções cadastrais</button>
      <button type="button" class="v2-tab" data-toast="Subaba Solicitações de vínculo.">Solicitações de vínculo</button>
    </nav>

    <div class="v2-page-head">
      <div>
        <p class="v2-eyebrow">Gestão do GEAPA · Pessoas</p>
        <h1 class="v2-page-title">Diretório e Vínculos de Pessoas</h1>
        <p class="v2-page-subtitle">Consulta padronizada com abertura de detalhes em painel lateral sem perder o contexto da lista.</p>
      </div>
    </div>

    <div class="v2-toolbar">
      <div class="v2-toolbar-row">
        <div class="v2-search-box">
          ${icon('search', 16)}
          <label class="sr-only" for="people-search-input">Buscar pessoas</label>
          <input id="people-search-input" class="v2-input" type="search" placeholder="Filtrar por nome ou papel..." value="${esc(state.peopleQuery)}">
        </div>
      </div>
    </div>

    <div class="v2-table-wrap">
      <table class="v2-table">
        <caption class="sr-only">Membros e vínculos do GEAPA</caption>
        <thead>
          <tr><th scope="col">Nome</th><th scope="col">Papel / Vínculo</th><th scope="col">Eixo</th><th scope="col">Frequência</th><th scope="col">Situação</th><th scope="col">Detalhes</th></tr>
        </thead>
        <tbody>
          ${list.map((p) => `
            <tr>
              <td><strong>${esc(p.name)}</strong><div style="font-size:12px;color:var(--geapa-text-muted);">${esc(p.email)}</div></td>
              <td>${esc(p.role)}</td>
              <td>${esc(p.axis)}</td>
              <td class="tabular-nums">${esc(p.frequency)}</td>
              <td>${badgeHtml(p.status, p.tone)}</td>
              <td><button type="button" class="v2-btn v2-btn-secondary v2-btn-sm" data-open-person="${p.id}">Inspecionar</button></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function screenNotifications(state) {
  const list = state.notifFilter === 'unread' ? state.notifications.filter((n) => !n.read) : state.notifications;
  const unreadCount = state.notifications.filter((n) => !n.read).length;
  return `
    <div class="v2-page-head">
      <div>
        <p class="v2-eyebrow">${icon('bell', 14)} Central de Notificações</p>
        <h1 class="v2-page-title">Notificações e Avisos Institucionais</h1>
        <p class="v2-page-subtitle">Acompanhe avisos prioritários de normas, solicitações e eventos do seu vínculo.</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <div class="v2-segmented" role="group" aria-label="Filtro de notificações">
          <button type="button" data-notif-filter="all" aria-pressed="${state.notifFilter === 'all'}">Todas (${state.notifications.length})</button>
          <button type="button" data-notif-filter="unread" aria-pressed="${state.notifFilter === 'unread'}">Não lidas (${unreadCount})</button>
        </div>
        <button type="button" class="v2-btn v2-btn-secondary" id="notif-mark-all-page" ${unreadCount === 0 ? 'disabled' : ''}>Marcar todas como lidas</button>
      </div>
    </div>

    <div class="v2-card" style="padding:0;overflow:hidden;">
      ${list.length === 0 ? `
        <div class="v2-empty" style="border:0;">
          ${icon('checkCircle', 28)}
          <strong>Nenhuma notificação pendente neste filtro.</strong>
        </div>
      ` : list.map((n) => `
        <article class="v2-notif-item ${n.read ? '' : 'is-unread'}">
          <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <strong>${esc(n.title)}</strong>
              ${n.priority ? badgeHtml('Prioritário', 'warning', 'alertTriangle') : badgeHtml(n.category, 'neutral')}
            </div>
            <span class="tabular-nums" style="font-size:12px;color:var(--geapa-text-muted);">${esc(n.date)}</span>
          </div>
          <p style="margin:0;color:var(--geapa-text-secondary);font-size:14px;">${esc(n.body)}</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">
            <button type="button" class="v2-btn v2-btn-secondary v2-btn-sm" data-nav-screen="${n.route}">Abrir área relacionada</button>
            ${!n.read ? `<button type="button" class="v2-btn v2-btn-ghost v2-btn-sm" data-notif-mark="${n.id}">${icon('check', 15)} Marcar como lida</button>` : ''}
          </div>
        </article>
      `).join('')}
    </div>
  `;
}

function screenDialogs() {
  const items = [
    ['norm-awareness', 'Ciência normativa prioritária', 'Não bloqueante, exibe fatos-chave, link seguro do documento e botões "Tomei ciência" / "Ver depois".', 'Abrir ciência normativa'],
    ['create-activity', 'Formulário administrativo protegido', 'Preserva rascunho em renovação de sessão, possui confirmação de descarte ao fechar com alterações e trava envio duplicado.', 'Abrir formulário protegido'],
    ['vinculo', 'Confirmação de operação administrativa', 'Exibe resumo factual antes da confirmação final e gera recibo verificável.', 'Abrir solicitação de vínculo'],
    ['destructive', 'Operação destrutiva / revogação', 'Destaque claro de irreversibilidade sem camadas burocráticas redundantes.', 'Simular revogação'],
    ['permission-explain', 'Explicação de ação restrita', 'Substitui o emoji 🔒/ⓘ por diálogo claro explicando competência vigente sem conceder acesso.', 'Abrir explicação'],
    ['logout-confirm', 'Encerramento de sessão', 'Direto quando limpo; alerta específico apenas se houver rascunho não salvo.', 'Simular saída']
  ];
  return `
    <div class="v2-page-head">
      <div>
        <p class="v2-eyebrow">Arquitetura de Interação</p>
        <h1 class="v2-page-title">Padrão Unificado de Diálogos Modais</h1>
        <p class="v2-page-subtitle">Todos os fluxos compartilham foco preso (Tab), fechamento por Escape, retorno de foco e proteção contra descarte acidental.</p>
      </div>
    </div>
    <div class="v2-grid-2">
      ${items.map(([id, title, desc, cta]) => `
        <article class="v2-card">
          <h2 class="v2-card-title">${esc(title)}</h2>
          <p style="margin:0;color:var(--geapa-text-secondary);font-size:14px;">${esc(desc)}</p>
          <div class="v2-card-foot">
            <span style="font-size:12px;color:var(--geapa-text-muted);">WCAG 2.2 AA · Focus Trap</span>
            <button type="button" class="v2-btn v2-btn-primary v2-btn-sm" data-open-modal="${id}">${esc(cta)}</button>
          </div>
        </article>
      `).join('')}
    </div>
  `;
}

function screenMobile(state) {
  return `
    <div class="v2-page-head">
      <div>
        <p class="v2-eyebrow">${icon('smartphone', 14)} Responsividade (390×844)</p>
        <h1 class="v2-page-title">Navegação Mobile e Tablet</h1>
        <p class="v2-page-subtitle">Simulação interativa de viewport estreito: menu em gaveta (drawer), barra superior compacta e alvos de toque ≥ 44 px.</p>
      </div>
    </div>
    <div class="v2-phone-stage">
      <div class="v2-phone-frame">
        <header class="v2-phone-header">
          <button type="button" class="v2-icon-btn" id="phone-menu-btn" aria-label="Abrir menu mobile">${icon('menu', 20)}</button>
          <div style="display:flex;align-items:center;gap:8px;">
            <img src="/assets/icons/icon-192.png" alt="GEAPA" style="width:28px;height:28px;border-radius:6px;object-fit:contain;">
            <strong style="font-size:14px;">Portal GEAPA</strong>
          </div>
          <div style="display:flex;gap:6px;">
            <button type="button" class="v2-icon-btn" aria-label="Notificações mobile" data-nav-screen="central-notificacoes">${icon('bell', 18)}</button>
          </div>
        </header>
        <div class="v2-phone-body">
          <div style="display:flex;gap:6px;overflow-x:auto;padding-bottom:6px;border-bottom:1px solid var(--geapa-border-subtle);">
            <span class="v2-badge v2-badge-success">Atividades</span>
            <span class="v2-badge v2-badge-neutral">Apresentações</span>
            <span class="v2-badge v2-badge-neutral">Frequência</span>
          </div>
          <article class="v2-card" style="padding:14px;">
            <div class="v2-card-head">
              <strong style="font-size:15px;">${esc(ACTIVITIES[0].title)}</strong>
              ${badgeHtml('Agendada', 'info')}
            </div>
            <div style="font-size:13px;color:var(--geapa-text-secondary);">${esc(ACTIVITIES[0].date)} · ${esc(ACTIVITIES[0].location)}</div>
            <button type="button" class="v2-btn v2-btn-primary" style="width:100%;" data-open-activity="${ACTIVITIES[0].id}">Abrir detalhes</button>
          </article>
          <article class="v2-card" style="padding:14px;">
            <strong style="font-size:15px;">${esc(NORMS[0].shortName)}</strong>
            <div style="font-size:13px;color:var(--geapa-text-secondary);">Vigência desde ${esc(NORMS[0].effectiveFrom)}</div>
            <button type="button" class="v2-btn v2-btn-secondary" style="width:100%;" data-open-modal="norm-awareness">Testar modal mobile</button>
          </article>
        </div>
        ${state.phoneDrawer ? `
          <div class="v2-phone-drawer" id="phone-drawer-backdrop">
            <nav class="v2-phone-drawer-nav" aria-label="Menu mobile simulado">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                <strong>Menu GEAPA</strong>
                <button type="button" class="v2-icon-btn" id="phone-drawer-close" aria-label="Fechar menu">${icon('x', 18)}</button>
              </div>
              <button type="button" class="v2-nav-item" data-nav-screen="inicio-publico">${icon('home', 16)} <span>Início</span></button>
              <button type="button" class="v2-nav-item" data-nav-screen="area-autenticada">${icon('user', 16)} <span>Meu vínculo</span></button>
              <button type="button" class="v2-nav-item" data-nav-screen="gestao-atividades">${icon('calendar', 16)} <span>Atividades</span></button>
              <button type="button" class="v2-nav-item" data-nav-screen="gestao-normas">${icon('fileText', 16)} <span>Normas</span></button>
              <button type="button" class="v2-nav-item" data-nav-screen="gestao-pessoas">${icon('users', 16)} <span>Pessoas</span></button>
            </nav>
          </div>
        ` : ''}
      </div>
    </div>
  `;
}
