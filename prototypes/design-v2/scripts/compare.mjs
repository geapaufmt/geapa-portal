import { icon } from './icons.mjs';
import { esc } from './data.mjs';

const TOPICS = [
  { id: 'home', label: 'Cabeçalho e Início Público' },
  { id: 'member', label: 'Área Autenticada' },
  { id: 'activities', label: 'Gestão de Atividades' },
  { id: 'norms', label: 'Instrumentos Normativos' },
  { id: 'notifications', label: 'Notificações e Restrições' }
];

export function renderCompare(state) {
  const topic = state.compareTopic || 'home';
  const blocks = getComparison(topic);
  return `
    <div class="v2-page-head">
      <div>
        <p class="v2-eyebrow">Auditoria Visual · Comparativo Direto</p>
        <h1 class="v2-page-title">Comparação Antes e Depois</h1>
        <p class="v2-page-subtitle">Esquerda: reprodução fiel dos padrões atuais (<code>portal.css</code> + <code>design-system.css</code>). Direita: Design System V2 na Direção ${esc(state.direction)}.</p>
      </div>
    </div>

    <nav class="v2-tabs" aria-label="Superfícies comparadas">
      ${TOPICS.map((t) => `<button type="button" class="v2-tab" data-compare-topic="${t.id}" aria-current="${topic === t.id ? 'page' : 'false'}">${esc(t.label)}</button>`).join('')}
    </nav>

    <div class="compare-grid">
      <section class="compare-pane" aria-label="Visual atual">
        <div class="compare-pane-head">
          <span>Antes (Estado Atual)</span>
          <span class="v2-badge v2-badge-warning">Legado / Misto</span>
        </div>
        <div class="compare-pane-body">${blocks.before}</div>
      </section>

      <section class="compare-pane" aria-label="Visual proposto">
        <div class="compare-pane-head">
          <span>Depois (Design System V2 — Direção ${esc(state.direction)})</span>
          <span class="v2-badge v2-badge-success">Tokens Semânticos</span>
        </div>
        <div class="compare-pane-body">${blocks.after}</div>
      </section>
    </div>

    <div class="v2-card" style="margin-top:20px;">
      <h2 class="v2-card-title">Melhorias estruturais aplicadas nesta comparação</h2>
      <ul style="margin:0;padding-left:20px;display:grid;gap:6px;color:var(--geapa-text-secondary);font-size:14px;">
        ${blocks.notes.map((n) => `<li>${esc(n)}</li>`).join('')}
      </ul>
    </div>
  `;
}

function getComparison(topic) {
  if (topic === 'home') {
    return {
      before: `
        <div class="legacy-sim">
          <div class="legacy-sim-header">
            <strong>Portal GEAPA · UFMT</strong>
            <div><span>🔔</span> <span>• Olá, Marina ⌄</span></div>
          </div>
          <p style="font-size:11px;color:#5C371A;font-weight:700;text-transform:uppercase;margin:0;">GEAPA</p>
          <h3 style="margin:4px 0 8px;">Portal GEAPA</h3>
          <p class="legacy-sim-warn">Espaço institucional para conhecer o GEAPA, acompanhar atividades abertas...</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
            <button type="button" class="legacy-sim-btn">Entrar</button>
            <button type="button" class="legacy-sim-btn-sec">Tenho interesse</button>
          </div>
          <div class="legacy-sim-card">
            <span style="font-size:11px;color:#5C371A;font-weight:700;text-transform:uppercase;">Área pública</span>
            <p style="margin:4px 0 0;">Conheça o grupo, normas, diretoria, parceiros e processo seletivo.</p>
          </div>
        </div>
      `,
      after: `
        <div class="v2-card" style="background:var(--geapa-surface-canvas);">
          <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;background:var(--geapa-surface-card);border:1px solid var(--geapa-border-subtle);border-radius:var(--geapa-radius-md);">
            <strong style="font-size:14px;">Portal GEAPA · UFMT</strong>
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="display:inline-flex;padding:6px;border:1px solid var(--geapa-border-subtle);border-radius:8px;">${icon('bell', 16)}</span>
              <span class="v2-badge v2-badge-success">Marina</span>
            </div>
          </div>
          <div class="v2-card">
            <p class="v2-eyebrow">${icon('sprout', 13)} Ciências Agrárias · UFMT</p>
            <h3 style="margin:0;font-family:var(--geapa-font-display);font-size:20px;">Ciência agronômica e extensão</h3>
            <p style="margin:0;color:var(--geapa-text-secondary);font-size:13.5px;">Acesso público transparente e atalhos imediatos para quem já está autenticado.</p>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <span class="v2-btn v2-btn-primary v2-btn-sm">Ir para Meu vínculo</span>
              <span class="v2-btn v2-btn-secondary v2-btn-sm">Próximas atividades</span>
            </div>
          </div>
        </div>
      `,
      notes: [
        'Substitui o cabeçalho verde saturado (#167D0A + borda #5C371A) por topbar neutra leve com alto contraste.',
        'Substitui emojis 🔔 e indicador textual •/⌄ por ícones SVG padronizados (18px, traço 1.75px).',
        'Corrige o botão "Entrar" em #tela-inicio quando o usuário já está autenticado, trocando-o por atalhos do vínculo.'
      ]
    };
  }
  if (topic === 'member') {
    return {
      before: `
        <div class="legacy-sim">
          <h3 style="margin:0 0 6px;">Meu vínculo</h3>
          <p class="legacy-sim-warn">Consulte sua situação e as informações oficiais do seu vínculo. Frequência, apresentações...</p>
          <p style="font-size:12px;color:#5C371A;margin:0 0 8px;">ID interno: PES-000037</p>
          <div class="legacy-sim-card">
            <strong>Marina Almeida Souza</strong>
            <div style="margin-top:8px;font-size:13px;">Vínculo: ATIVO · Frequência: 91%</div>
          </div>
        </div>
      `,
      after: `
        <div style="display:grid;gap:12px;">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <div class="v2-kpi-card"><div class="v2-kpi-label">Vínculo</div><span class="v2-badge v2-badge-success">${icon('checkCircle', 13)} Ativo</span></div>
            <div class="v2-kpi-card"><div class="v2-kpi-label">Frequência</div><div class="v2-kpi-value">91%</div></div>
          </div>
          <div class="v2-card">
            <div class="v2-card-head"><strong>Próxima atividade</strong><span class="v2-badge v2-badge-info">Agendada</span></div>
            <span style="font-size:13.5px;color:var(--geapa-text-secondary);">Seminário Técnico · 04/12 às 18h30</span>
          </div>
        </div>
      `,
      notes: [
        'Remove classe técnica .simulation-warning e textos longos repetidos no topo da área pessoal.',
        'Evita exposição primária do identificador interno PES-* no topo do card.',
        'Destaca indicadores cotidianos disponíveis nos contratos atuais (situação, frequência, próxima atividade).'
      ]
    };
  }
  if (topic === 'activities') {
    return {
      before: `
        <div class="legacy-sim">
          <div class="legacy-sim-card">
            <small style="color:#5C371A;font-size:11px;">ATV-2026-2-0018</small>
            <div style="font-weight:700;margin:4px 0 8px;">Seminário Técnico: Manejo de Plantas Daninhas</div>
            <div style="font-size:12px;color:#525b50;">Data: 04/12/2026 · Local: FAMEV</div>
            <div style="margin-top:10px;display:flex;justify-content:space-between;align-items:center;">
              <span style="background:#edf6eb;color:#125e09;padding:3px 8px;border-radius:6px;font-size:11px;font-weight:700;">Agendada</span>
              <button type="button" class="legacy-sim-btn-sec">Opções ⌄</button>
            </div>
          </div>
        </div>
      `,
      after: `
        <div class="v2-card">
          <div class="v2-card-head">
            <strong style="font-size:15.5px;">Seminário Técnico: Manejo de Plantas Daninhas</strong>
            <span class="v2-badge v2-badge-info">${icon('clock', 13)} Agendada</span>
          </div>
          <dl class="v2-facts">
            <div><dt>Data</dt><dd class="tabular-nums">04/12/2026 · 18h30</dd></div>
            <div><dt>Local</dt><dd>Auditório da FAMEV</dd></div>
          </dl>
          <div class="v2-card-foot">
            <span style="font-size:12px;color:var(--geapa-text-muted);font-family:var(--geapa-font-mono);">ATV-2026-2-0018</span>
            <span class="v2-btn v2-btn-secondary v2-btn-sm">Abrir opções</span>
          </div>
        </div>
      `,
      notes: [
        'Substitui a borda superior marrom grossa (3px) em cada card por superfície limpa com hierarquia tipográfica.',
        'Badge combina cor + ícone + texto (WCAG 2.2 AA).',
        'Suporta alternância nativa Cartões / Tabela e unifica modais de atividades.js ao Design System.'
      ]
    };
  }
  if (topic === 'norms') {
    return {
      before: `
        <div class="legacy-sim">
          <div class="legacy-sim-card">
            <small style="color:#5C371A;">REGIMENTO_GEAPA · VIGENTE</small>
            <div style="font-weight:700;margin:4px 0;">Regimento Interno</div>
            <div style="font-size:11px;word-break:break-all;color:#525b50;">SHA-256: e9b98a956bef20cba7d644d0f10d4257e5e7a7d3428a89e9145136536262514a</div>
            <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="legacy-sim-btn-sec">Editar nome/descrição</button>
              <button type="button" class="legacy-sim-btn">Atualizar documento</button>
            </div>
          </div>
        </div>
      `,
      after: `
        <div class="v2-card">
          <div class="v2-card-head">
            <div>
              <p class="v2-eyebrow">Regimento Interno do GEAPA</p>
              <strong style="font-size:16px;">Regimento Interno</strong>
            </div>
            <span class="v2-badge v2-badge-success">${icon('shield', 13)} Custódia Core</span>
          </div>
          <div class="v2-card-foot">
            <span class="v2-hash-pill">SHA-256: e9b98a956bef20cba7…</span>
            <span class="v2-btn v2-btn-primary v2-btn-sm">Atualizar documento</span>
          </div>
        </div>
      `,
      notes: [
        'Diferencia visualmente denominação oficial, título abreviado editável e selo de custódia SHA-256.',
        'Isola minutas antigas e FAQs em <details> discreto no rodapé da tela.',
        'Unifica os estilos de institutional-directory.css sob os tokens canônicos.'
      ]
    };
  }
  return {
    before: `
      <div class="legacy-sim">
        <div style="display:flex;gap:8px;align-items:center;margin-bottom:10px;">
          <span style="padding:8px;background:#f4f4f0;color:#5c6058;border-radius:8px;">🔒 Eixos temáticos</span>
          <span style="font-size:18px;">ⓘ</span>
        </div>
        <div class="legacy-sim-card">
          <strong>🔔 Notificações (2)</strong>
          <p style="font-size:13px;margin:6px 0;">Nova norma publicada.</p>
          <button type="button" class="legacy-sim-btn-sec" style="padding:3px 8px;font-size:12px;">Abrir</button>
        </div>
      </div>
    `,
    after: `
      <div style="display:grid;gap:12px;">
        <div style="display:flex;align-items:center;gap:6px;">
          <span class="v2-badge v2-badge-neutral">${icon('lock', 13)} Eixos (restrito)</span>
          <span class="v2-icon-btn" style="width:36px;height:36px;min-width:36px;min-height:36px;">${icon('info', 16)}</span>
        </div>
        <div class="v2-notif-item is-unread" style="border:1px solid var(--geapa-border-subtle);border-radius:var(--geapa-radius-md);">
          <strong>Ciência pendente: Regimento Interno</strong>
          <span style="font-size:13px;color:var(--geapa-text-secondary);">Botões com altura acessível (≥ 36–44 px) e ícone SVG padronizado.</span>
        </div>
      </div>
    `,
    notes: [
      'Substitui os emojis 🔒, ⓘ e 🔔 por SVG Lucide consistente com traço 1.75px.',
      'Garante área de toque adequada (≥ 44×44px) no botão de explicação de restrição e nas ações de notificação.'
    ]
  };
}
