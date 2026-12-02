import { icon } from './icons.mjs';
import { esc } from './data.mjs';

export function renderGallery(state) {
  return `
    <div class="v2-page-head">
      <div>
        <p class="v2-eyebrow">${icon('layers', 14)} Design System V2 · Catálogo Vivo</p>
        <h1 class="v2-page-title">Galeria de Componentes e Tokens (${esc(state.direction)})</h1>
        <p class="v2-page-subtitle">Os 26 componentes compartilhados do Portal GEAPA avaliados de forma isolada sobre os tokens da Direção ${esc(state.direction)}.</p>
      </div>
    </div>

    <div style="display:grid;gap:20px;">
      <section class="v2-card">
        <h2 class="v2-card-title">1–2. Botões e Botões Iconográficos</h2>
        <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
          <button type="button" class="v2-btn v2-btn-primary">Ação principal</button>
          <button type="button" class="v2-btn v2-btn-secondary">Ação secundária</button>
          <button type="button" class="v2-btn v2-btn-ghost">Ação discreta</button>
          <button type="button" class="v2-btn v2-btn-danger">Operação destrutiva</button>
          <button type="button" class="v2-btn v2-btn-primary" disabled>Desabilitado</button>
          <button type="button" class="v2-icon-btn" aria-label="Notificações">${icon('bell', 18)}</button>
          <button type="button" class="v2-icon-btn" aria-label="Informação">${icon('info', 18)}</button>
          <button type="button" class="v2-icon-btn" aria-label="Fechar">${icon('x', 18)}</button>
        </div>
      </section>

      <section class="v2-card">
        <h2 class="v2-card-title">3–8. Formulários, Seletores, Checkboxes, Datas e Upload</h2>
        <div class="v2-grid-2">
          <label class="v2-field">
            <span class="v2-field-label">3. Campo de texto</span>
            <input class="v2-input" type="text" value="Seminário de Fitossanidade">
            <span class="v2-field-help">Texto de apoio claro abaixo do campo.</span>
          </label>
          <label class="v2-field">
            <span class="v2-field-label">4. Seletor</span>
            <select class="v2-select">
              <option>Semestre letivo 2026/2</option>
              <option>Semestre letivo 2026/1</option>
            </select>
          </label>
          <label class="v2-field">
            <span class="v2-field-label">3b. Campo com erro de validação</span>
            <input class="v2-input" type="text" aria-invalid="true" value="">
            <span class="v2-field-error">Informe ao menos 20 caracteres na justificativa.</span>
          </label>
          <label class="v2-field">
            <span class="v2-field-label">7. Campo de data (horário de Cuiabá)</span>
            <input class="v2-input" type="date" value="2026-12-04">
          </label>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:20px;align-items:center;">
          <label class="v2-check"><input type="checkbox" checked> 5. Declaro ciência das normas vigentes.</label>
          <div class="v2-segmented" role="group" aria-label="6. Grupo de seleção">
            <button type="button" aria-pressed="true">6. Cartões</button>
            <button type="button" aria-pressed="false">Tabela</button>
          </div>
        </div>
        <div class="v2-upload">
          <div class="v2-upload-row">
            <div>
              <strong>8. Upload de documento oficial (PDF)</strong>
              <div class="v2-upload-meta">regimento-2026.pdf · 412 KB</div>
            </div>
            <button type="button" class="v2-btn v2-btn-secondary v2-btn-sm">${icon('upload', 15)} Substituir PDF</button>
          </div>
          <span class="v2-hash-pill">SHA-256: e9b98a956bef20cba7d644d0f10d4257…</span>
        </div>
      </section>

      <section class="v2-card">
        <h2 class="v2-card-title">9–15. Cartões, Tabelas, Listas, Abas, Menus, Paginação e Busca</h2>
        <nav class="v2-tabs" aria-label="12. Exemplo de abas">
          <button type="button" class="v2-tab" aria-current="page">Aba ativa</button>
          <button type="button" class="v2-tab">Segunda aba</button>
          <span class="v2-tab-restricted">
            <button type="button" class="v2-tab" aria-disabled="true">${icon('lock', 14)} Aba restrita</button>
          </span>
        </nav>
        <div class="v2-toolbar-row">
          <div class="v2-search-box">${icon('search', 16)}<input class="v2-input" type="search" placeholder="15. Buscar registros exibidos..."></div>
          <button type="button" class="v2-btn v2-btn-secondary">${icon('sliders', 16)} Filtros (2)</button>
          <button type="button" class="v2-btn v2-btn-secondary" data-toast="13. Menu contextual padronizado">${icon('chevronDown', 16)} Opções</button>
        </div>
        <div class="v2-table-wrap">
          <table class="v2-table">
            <thead><tr><th scope="col">10. Coluna A</th><th scope="col">Data</th><th scope="col">Situação</th></tr></thead>
            <tbody>
              <tr><td>Registro sintético 1</td><td class="tabular-nums">01/12/2026</td><td><span class="v2-badge v2-badge-success">${icon('checkCircle', 13)} Aprovado</span></td></tr>
              <tr><td>Registro sintético 2</td><td class="tabular-nums">28/11/2026</td><td><span class="v2-badge v2-badge-warning">${icon('alertTriangle', 13)} Pendente</span></td></tr>
            </tbody>
          </table>
        </div>
        <div class="v2-pagination">
          <span style="font-size:13px;color:var(--geapa-text-muted);">14. Exibindo 1–20 de 48</span>
          <div class="v2-pagination-controls">
            <button type="button" class="v2-btn v2-btn-secondary v2-btn-sm" disabled>${icon('chevronLeft', 15)} Anterior</button>
            <span class="tabular-nums" style="font-size:13px;">1 / 3</span>
            <button type="button" class="v2-btn v2-btn-secondary v2-btn-sm">Próxima ${icon('chevronRight', 15)}</button>
          </div>
        </div>
      </section>

      <section class="v2-card">
        <h2 class="v2-card-title">16–23. Indicadores, Avisos, Vazio, Erro e Carregamento</h2>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <span class="v2-badge v2-badge-success">${icon('checkCircle', 13)} 16. Vigente</span>
          <span class="v2-badge v2-badge-warning">${icon('alertTriangle', 13)} Pendente</span>
          <span class="v2-badge v2-badge-danger">${icon('x', 13)} Negado</span>
          <span class="v2-badge v2-badge-info">${icon('info', 13)} Informativo</span>
          <span class="v2-badge v2-badge-earth">${icon('sprout', 13)} Institucional</span>
          <span class="v2-badge v2-badge-neutral">${icon('lock', 13)} Restrito</span>
        </div>
        <div class="v2-callout v2-callout-info">${icon('info', 18)} <div><strong>18. Aviso informativo:</strong> As ações disponíveis refletem sua competência vigente no Core.</div></div>
        <div class="v2-callout v2-callout-danger">${icon('alertTriangle', 18)} <div><strong>21. Erro recuperável:</strong> Não foi possível validar a conexão. Tente novamente sem perder o rascunho.</div></div>
        <div class="v2-grid-2">
          <div class="v2-empty">${icon('book', 24)}<strong>22. Estado vazio</strong><span style="font-size:13px;">Nenhum item cadastrado nesta seção.</span></div>
          <div class="v2-card">
            <strong style="font-size:14px;">23. Esqueleto de carregamento</strong>
            <div class="v2-skeleton" style="width:70%;"></div>
            <div class="v2-skeleton" style="width:95%;"></div>
            <div class="v2-skeleton" style="width:45%;"></div>
          </div>
        </div>
      </section>

      <section class="v2-card">
        <h2 class="v2-card-title">19, 20, 24, 25, 26. Modais, Drawer, Recibo, Histórico e Confirmação</h2>
        <div class="v2-grid-2">
          <div class="v2-receipt">
            <div style="display:flex;align-items:center;gap:8px;color:var(--geapa-brand-deep);">${icon('checkCircle', 18)} <strong>24. Recibo de operação</strong></div>
            <dl class="v2-facts">
              <div><dt>Protocolo</dt><dd class="tabular-nums">OP-2026-00942</dd></div>
              <div><dt>Confirmado em</dt><dd class="tabular-nums">01/12/2026 · 17h15</dd></div>
            </dl>
          </div>
          <div>
            <strong style="font-size:14px;display:block;margin-bottom:10px;">25. Histórico de auditoria</strong>
            <ol class="v2-timeline">
              <li><strong style="font-size:13.5px;">Ciência registrada</strong><div style="font-size:12.5px;color:var(--geapa-text-muted);">01/12/2026 · Marina Souza</div></li>
              <li><strong style="font-size:13.5px;">Instrumento publicado</strong><div style="font-size:12.5px;color:var(--geapa-text-muted);">14/05/2026 · Diretoria</div></li>
            </ol>
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:10px;">
          <button type="button" class="v2-btn v2-btn-secondary" data-open-modal="norm-awareness">19. Abrir Modal Padrão</button>
          <button type="button" class="v2-btn v2-btn-secondary" data-open-person="PES-000101">20. Abrir Painel Lateral</button>
          <button type="button" class="v2-btn v2-btn-secondary" data-open-confirm="discard">26. Abrir Confirmação Administrativa</button>
        </div>
      </section>
    </div>
  `;
}
