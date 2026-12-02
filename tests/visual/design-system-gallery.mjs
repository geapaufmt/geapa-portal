import * as DS from '/assets/act-ui/design-system.mjs';

const root = document.getElementById('gallery-root');
const frame = document.getElementById('gallery-frame');
const bellSlot = document.getElementById('gallery-bell-slot');
const sidebarNav = document.getElementById('gallery-sidebar-nav');
const collapseBtn = document.getElementById('sidebar-collapse-toggle');
const collapseLabel = document.getElementById('gallery-collapse-label');
const menuToggle = document.getElementById('menu-toggle');

if (bellSlot) bellSlot.innerHTML = DS.icon('bell', 18);

if (frame && window.innerWidth >= 900) {
  frame.classList.add('sidebar-open');
}

if (collapseBtn && frame) {
  collapseBtn.innerHTML = `${DS.icon('panelLeft', 16)}<span id="gallery-collapse-label">Recolher menu</span>`;
  collapseBtn.addEventListener('click', () => {
    const collapsed = !frame.classList.contains('sidebar-collapsed');
    frame.classList.toggle('sidebar-collapsed', collapsed);
    collapseBtn.setAttribute('aria-expanded', String(!collapsed));
    const lbl = document.getElementById('gallery-collapse-label') || collapseLabel;
    if (lbl) lbl.textContent = collapsed ? 'Expandir' : 'Recolher menu';
  });
}

if (menuToggle && frame) {
  menuToggle.addEventListener('click', () => {
    const open = !frame.classList.contains('sidebar-open');
    frame.classList.toggle('sidebar-open', open);
    menuToggle.setAttribute('aria-expanded', String(open));
  });
}

if (sidebarNav) {
  sidebarNav.innerHTML = `
    <details class="nav-group" open>
      <summary class="nav-group-title"><span>Fundação</span><span class="nav-group-arrow">${DS.icon('chevronDown', 14)}</span></summary>
      <div class="nav-group-items">
        <a class="nav-button active" aria-current="page" href="#sec-tokens">${DS.icon('sprout', 16)}<span>Paleta &amp; Tipografia</span></a>
        <a class="nav-button" href="#sec-icons">${DS.icon('layers', 16)}<span>Iconografia SVG</span></a>
        <a class="nav-button" href="#sec-controls">${DS.icon('sliders', 16)}<span>Controles &amp; Estados</span></a>
      </div>
    </details>
    <details class="nav-group" open>
      <summary class="nav-group-title"><span>Componentes V2</span><span class="nav-group-arrow">${DS.icon('chevronDown', 14)}</span></summary>
      <div class="nav-group-items">
        <a class="nav-button" href="#sec-feedback">${DS.icon('bell', 16)}<span>Callouts &amp; Skeleton</span></a>
        <a class="nav-button" href="#sec-records">${DS.icon('fileText', 16)}<span>Cards &amp; Tabela</span></a>
        <a class="nav-button" href="#sec-editorial">${DS.icon('book', 16)}<span>Área Pública Editorial</span></a>
      </div>
    </details>
  `;
}

const iconNames = [
  'home', 'user', 'users', 'calendar', 'book', 'fileText', 'bell', 'lock',
  'info', 'check', 'checkCircle', 'alertTriangle', 'xCircle', 'x', 'menu',
  'panelLeft', 'chevronDown', 'chevronLeft', 'chevronRight', 'search',
  'sliders', 'sprout', 'shield', 'upload', 'externalLink', 'logOut',
  'logIn', 'clock', 'settings', 'clipboard', 'camera', 'refresh', 'award', 'layers'
];

const sectionHtml = [
  DS.header(
    'Design System V2 — Catálogo Vivo',
    'Todos os tokens, tipografia Inter local, ícones SVG e componentes canônicos renderizados a partir de design-system.mjs compilado.',
    '<button type="button" id="gallery-open-dialog">Abrir modal de detalhe</button><button type="button" id="gallery-open-confirm" class="secondary-button">Confirmar ação (PIA)</button>'
  ),

  `<section id="sec-tokens" class="situation-card">
    <p class="eyebrow">1 · Identidade Visual &amp; Contraste AA</p>
    <h2>Paleta Institucional e Tipografia Local Inter</h2>
    <p class="intro">Verde profundo <code>#183F32</code>, verde institucional <code>#1F6B45</code>, verde suave <code>#DCEBE0</code> e terra discreto <code>#8A6545</code> sobre superfícies claras <code>#F5F7F6</code> / <code>#FFFFFF</code>.</p>
    <div class="summary-grid">
      <div class="summary-item">${DS.statusBadge('Contraste Texto 13.7:1 (#202A25 / #FFFFFF)', 'completed')}</div>
      <div class="summary-item">${DS.statusBadge('Foco Escuro 9.47:1 (#DCEBE0 / #183F32)', 'info')}</div>
      <div class="summary-item">${DS.statusBadge('Padrão Ergonômico 44px', 'pending')}</div>
      <div class="summary-item">${DS.statusBadge('Borda de Controle 3.18:1 (#83918A)', 'unavailable')}</div>
    </div>
  </section>`,

  `<section id="sec-icons" class="situation-card">
    <p class="eyebrow">2 · Biblioteca Lucide SVG Local</p>
    <h2>Iconografia Canônica (${iconNames.length} ícones SVG)</h2>
    <div class="geapa-record-grid">
      ${iconNames.map((n) => `<div class="geapa-record"><span>${DS.icon(n, 18)} <code>${DS.esc(n)}</code></span></div>`).join('')}
    </div>
  </section>`,

  `<section id="sec-controls" class="situation-card">
    <p class="eyebrow">3 · Formulários, Abas, Filtros &amp; Badges</p>
    <h2>Controles e Estados Interativos</h2>
    <nav id="geapa-module-navigation" aria-label="Abas de demonstração">
      <div class="geapa-module-tabs" role="tablist">
        <a href="#sec-controls" aria-current="page">Visão Geral (8)</a>
        <a href="#sec-feedback">Pendências (2)</a>
        <span class="geapa-restricted"><button type="button" disabled>${DS.icon('lock', 14)} Módulo Restrito</button></span>
      </div>
    </nav>
    <div class="home-actions">
      <button type="button" id="gallery-focus-light">Ação Primária</button>
      <button type="button" class="secondary-button">Ação Secundária</button>
      <button type="button" class="danger-button">Ação Crítica</button>
      <button type="button" disabled>Desabilitado</button>
      <button type="button" class="geapa-icon-btn" aria-label="Notificações">${DS.icon('bell', 18)}</button>
    </div>
    <div class="profile-form-grid">
      <label>Campo de texto<input type="text" value="GEAPA · Ciências Agrárias UFMT"></label>
      <label>Seleção canônica<select><option>Regimento Interno (Vigente)</option><option>Norma Complementar</option></select></label>
    </div>
  </section>`,

  `<section id="sec-feedback" class="situation-card">
    <p class="eyebrow">4 · Feedback, Vazio, Loading &amp; Comprovante</p>
    <h2>Callouts, Empty State, Skeleton &amp; Receipt</h2>
    <div class="geapa-public-page">
      ${DS.callout({ tone: 'info', title: 'Aviso institucional', message: 'Este componente exibe avisos contextuais usando contraste WCAG AA e ícone SVG canônico.' })}
      ${DS.callout({ tone: 'pending', title: 'Pendência operacional', message: 'Ação aguarda conferência dentro do prazo institucional.', actionHtml: '<button type="button" class="secondary-button">Conferir agora</button>' })}
      ${DS.callout({ tone: 'completed', title: 'Operação confirmada', message: 'Dados preservados e sincronizados com o Core.' })}
      ${DS.emptyState({ iconName: 'book', title: 'Nenhum registro localizado', description: 'Ajuste os filtros de consulta para visualizar outros documentos.', actionHtml: '<button type="button" class="secondary-button">Limpar filtros</button>' })}
      ${DS.skeleton(3)}
      ${DS.receiptBox({ title: 'Registro confirmado no Core', items: [['Recibo', 'op_design_v2_20261201'], ['Fluxo', 'Homologação Design V2'], ['Integridade', 'CAS preservado']], note: 'Comprovante emitido sem exposição de segredos.' })}
    </div>
  </section>`,

  `<section id="sec-records" class="situation-card">
    <p class="eyebrow">5 · Dados Estruturados</p>
    <h2>Cards, Fatos, Timeline e Tabela</h2>
    ${DS.detailFacts([['Instrumento', 'Regimento Interno do GEAPA'], ['Vigência', '26/11/2026 · Publicação consolidada'], ['Custódia', 'SHA-256 verificado']])}
    ${DS.timelineList([
      { title: 'Onda 0–5 implementadas', meta: '01/12/2026 · Base dfec3ad', detail: 'Tokens centralizados e zero hexes residuais.' },
      { title: 'Regularização documental histórica', meta: '26/11/2026 · HISTORICAL_PARTIAL', detail: 'Preservação integral das regras no Core.' }
    ])}
    ${DS.dataTable({
      caption: 'Eixos temáticos de exemplo',
      columns: ['Eixo', 'Denominação', 'Situação'],
      rowsHtml: '<tr><td>I</td><td>Produção Vegetal e Sistemas Integrados</td><td>Ativo</td></tr><tr><td>II</td><td>Solos, Nutrição de Plantas e Manejo</td><td>Ativo</td></tr>'
    })}
  </section>`,

  `<section id="sec-editorial" class="public-v2">
    <div class="public-v2-hero">
      <p class="public-v2-eyebrow">6 · Área Pública Editorial (Direção A + B)</p>
      <h1>Grupo de Estudos em Agronomia e Pesquisa Aplicada</h1>
      <p class="public-v2-lead">Composição editorial mais ampla compartilhando os mesmos tokens, tipografia Inter e acessibilidade do Portal GEAPA.</p>
      <div class="public-v2-actions">
        <a class="public-v2-button" href="#sec-tokens">Conhecer normas</a>
        <a class="public-v2-link" href="#sec-records">Ver eixos temáticos</a>
      </div>
    </div>
  </section>`,

  `<section id="sec-patterns" class="situation-card">
    <p class="eyebrow">7 · Modelos Compartilhados de Composição &amp; Alinhamento Global (Etapa 3.1)</p>
    <h2>Page Patterns, Contêiner Centralizado &amp; Semântica pt-BR</h2>
    <p class="intro">Todas as páginas públicas, pessoais e administrativas compartilham o contêiner <code>.portal-shell</code> (<code>max-width: 1200px</code>) centralizado na área útil ao lado da sidebar (expandida <code>268px</code>, trilho <code>68px</code> ou drawer), com margens laterais responsivas de <code>32px</code> (desktop), <code>24px</code> (tablet) e <code>16px</code> (mobile) e conteúdo interno alinhado à esquerda.</p>
    <div class="geapa-metrics">
      <div><dt>Data civil pt-BR</dt><dd>${DS.esc(DS.formatDatePtBr('2026-12-02'))}</dd></div>
      <div><dt>Instante Cuiabá</dt><dd>${DS.esc(DS.formatDateTimePtBr('2026-12-02T15:30:00Z'))}</dd></div>
      <div><dt>Perfil incompleto</dt><dd>${DS.statusBadge('Cadastro incompleto', DS.statusToneFor('CADASTRO_INCOMPLETO', 'profile'))}</dd></div>
      <div><dt>Cargo sem ocupante</dt><dd>${DS.statusBadge('Sem ocupante informado', DS.statusToneFor('Sem ocupante informado', 'board'))}</dd></div>
    </div>
    ${DS.patternSettings({
      headerHtml: '<h3>Modelo Configurações (patternSettings)</h3>',
      rowsHtml: '<article class="geapa-setting-row"><div class="geapa-setting-info"><h3>Destacar próxima atividade</h3><p>Exemplo de linha compacta de configuração semântica sobre canvas #F5F7F6.</p></div><div class="geapa-setting-value"><span class="geapa-setting-effective">SIM</span>' + DS.statusBadge('Integrado', 'completed') + '</div><div class="geapa-setting-actions"><button type="button" class="secondary-button compact-button">Gerenciar</button></div></article>'
    })}
    ${DS.techDetails('Divulgação progressiva de detalhes técnicos (techDetails)', [['Protocolo canônico', 'GAL-2026-31'], ['SHA-256 ilustrativo', '3feb6456a8b1b01b...']])}
  </section>`
].join('');

root.innerHTML = sectionHtml;

let demoDialog = null;
document.getElementById('gallery-open-dialog')?.addEventListener('click', () => {
  demoDialog?.remove();
  demoDialog = document.createElement('div');
  demoDialog.className = 'modal-backdrop geapa-detail-modal';
  demoDialog.hidden = true;
  demoDialog.innerHTML = `<section class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="dlg-title">
    <header class="modal-topbar"><h2 id="dlg-title">Detalhe do Registro Institucional</h2><button type="button" data-admin-modal-close aria-label="Fechar">${DS.icon('x', 18)}</button></header>
    ${DS.detailSection('Custódia Canônica', DS.detailFacts([['Identificador', 'DS-V2-DEMO'], ['Status', 'Vigente']]))}
  </section>`;
  document.body.appendChild(demoDialog);
  DS.openDetailDialog(demoDialog, () => demoDialog?.remove());
});

document.getElementById('gallery-open-confirm')?.addEventListener('click', async () => {
  await DS.confirmAdministrative({
    title: 'Confirmar submissão institucional',
    message: 'Este diálogo preserva o padrão PIA de confirmação em duas etapas com foco gerenciado.',
    confirmLabel: 'Confirmar agora',
    cancelLabel: 'Cancelar'
  });
});
