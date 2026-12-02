# Catálogo de Componentes Compartilhados, Navegação e Padrão de Diálogos V2

**Worktree:** `C:\GEAPA-NOVO\repos\geapa-portal-design-v2`  
**Diretriz:** evoluir `src/components/design-system.mts` e sua folha canônica sem criar um segundo Design System paralelo permanente.

---

## 1. Catálogo Completo dos 26 Componentes Compartilhados

| # | Componente | Variantes | Estados | Regras de uso | Acessibilidade (WCAG 2.2 AA) |
|---|---|---|---|---|---|
| 1 | **Botões** (`.geapa-btn`) | `primary`, `secondary`, `ghost`, `danger`, `sm` | `default`, `hover`, `active`, `focus-visible`, `disabled`, `loading` (`aria-busy`) | Máx. 1 `primary` por grupo de ações; texto no infinitivo claro. | `min-height: 44px`; foco 2px + offset 2px; `disabled` com contraste suficiente ou `aria-disabled="true"` quando explicar restrição. |
| 2 | **Botões iconográficos** (`.geapa-icon-btn`) | `ghost`, `outline`, `topbar` | `default`, `hover`, `focus-visible`, `expanded`, `disabled` | Usado em fechar modal, sino, menu, ajuda (`info`), colapsar sidebar. | Área mínima `44×44px`; `aria-label` obrigatório; ícone com `aria-hidden="true"`. |
| 3 | **Campos de texto** (`.geapa-field` / `input`, `textarea`) | `text`, `email`, `search`, `textarea` | `default`, `focus`, `readonly`, `disabled`, `error`, `valid` | Rótulo explícito acima do campo; texto de apoio abaixo; nunca usar apenas `placeholder`. | `<label for>` vinculado; `aria-invalid="true"` + `aria-describedby` apontando para erro. |
| 4 | **Seletores** (`select`) | `single`, `compact` (ordenação) | `default`, `focus`, `disabled`, `error` | Opção neutra explícita (`"Selecione"` ou `"Todos"`) em filtros. | Rótulo visível; `min-height: 44px`; ícone chevron decorativo com `pointer-events: none`. |
| 5 | **Checkboxes** (`.geapa-check`) | `standalone` (ciência/confirmação), `group-item` | `unchecked`, `checked`, `indeterminate`, `disabled`, `focus-visible` | Usado em declarações de ciência, filtros binários e seleção em lote. | Hit area mínima `44px` de altura no `<label>`; `accent-color` com contraste ≥3:1. |
| 6 | **Grupos de seleção** (`.geapa-radio-group` / `.geapa-segmented`) | `radio-cards`, `segmented-toggle` | `selected`, `unselected`, `focus-visible`, `disabled` | Alternância de modalidade (ex.: desligamento/cadastro ou visão Cartões/Tabela). | `<fieldset>` + `<legend>` para grupos de formulário; `aria-pressed` para toggles. |
| 7 | **Campos de data** (`input[type=date]`, `datetime-local`) | `date`, `datetime-local`, `range-pair` | `default`, `focus`, `disabled`, `error` | Indicar explicitamente fuso horário (*"Horário de Cuiabá"*) quando aplicável. | Rótulo e formato claro; largura mínima responsiva em 1 coluna no mobile. |
| 8 | **Upload de documentos** (`.geapa-upload`) | `pdf-single`, `attachment-list` | `empty`, `selected` (com tamanho/SHA-256), `uploading`, `error`, `readonly` | Mostrar restrições de formato/tamanho antes do envio; exibir SHA-256 quando verificado pelo Core. | Botão acessível por teclado, `aria-live="polite"` para arquivo selecionado/erro. |
| 9 | **Cartões** (`.geapa-card`) | `informative` (estático), `interactive` (`data-geapa-card`), `highlight` | `default`, `hover` (só interativo), `focus-within`, `busy` | Sem bordas superiores coloridas repetidas; reservar destaque esquerdo para avisos/prioridade. | `tabindex="0"` apenas quando houver ação primária; sem botões aninhados dentro de `<button>`. |
| 10 | **Tabelas** (`.geapa-table`) | `data-table` (gestão), `compact` (histórico) | `default`, `hover-row`, `sorted`, `empty`, `responsive-cards` (<640px) | Priorizar tabela para listas densas administrativas (Pessoas, Normas, Frequência); números com `tabular-nums`. | `<table>`, `<thead>`, `<th scope="col">`, `<caption>` (pode ser `sr-only`); scroll horizontal com foco teclado. |
| 11 | **Listas** (`.geapa-list`) | `definition-list` (`detailFacts`), `timeline`, `action-list` | `default`, `unread` (notificações), `empty` | Substitui caixas aninhadas excessivas em históricos e resumos pessoais. | Semântica `<dl>/<dt>/<dd>` ou `<ul>/<li>` limpa. |
| 12 | **Abas** (`.geapa-tabs`) | `module-tabs` (subabas administrativas), `panel-tabs` (editor) | `active` (`aria-current="page"` / `aria-selected`), `hover`, `restricted` | Máx. 1 barra de subabas por módulo; scroll horizontal suave no mobile sem quebrar layout. | `<nav aria-label>` para navegação por rota ou `role="tablist"` para alternância local; alvo ≥44px. |
| 13 | **Menus** (`.geapa-menu` / `.geapa-popover`) | `dropdown` (perfil/opções), `context-sheet` (mobile bottom sheet para `record-actions`) | `closed`, `open`, `item-disabled-restricted` | Quando houver apenas 1 ação, renderizar botão direto em vez de menu `Opções`. | `Escape` fecha e devolve foco; setas `ArrowUp`/`ArrowDown`/`Home`/`End` navegam itens. |
| 14 | **Paginação** (`.geapa-pagination`) | `prev-next`, `compact` | `first-page`, `middle`, `last-page`, `loading` | Sempre acompanhada de resumo total (`N registros · Página X de Y`). | `<nav aria-label="Paginação">`; botões `disabled` preservam foco lógico. |
| 15 | **Busca e filtros** (`.geapa-toolbar`) | `search-sort-filters`, `local-collection-search` | `collapsed`, `expanded`, `active-count` | Filtros secundários recolhidos por padrão quando inativos; botão *"Limpar"* visível quando filtrado. | `<input type="search">` com `<label>`; contador `role="status"`. |
| 16 | **Indicadores de situação** (`.geapa-badge`) | `success`, `warning`, `danger`, `info`, `neutral`, `restricted` | Estático / informativo | **Nunca usar apenas cor**: combinar cor + ícone SVG 14–16px (ou prefixo semântico) + rótulo em PT-BR. | Contraste ≥4,5:1 no par fundo/texto do badge. |
| 17 | **Notificações** (`.geapa-notifications`) | `popover` (topbar), `full-view` (página dedicada), `item-unread`/`read` | `unread`, `read`, `loading`, `empty`, `error` | Sino SVG com contador numérico; filtro *Todas / Não lidas*; botão de marcação em lote. | `aria-expanded`, `aria-controls`, `role="list"`, `role="status"` para atualizações. |
| 18 | **Avisos contextuais** (`.geapa-callout`) | `info`, `warning`, `restriction`, `session-preserved` | Persistente / dispensável | Substitui `.simulation-warning`; diferencia claramente indisponibilidade técnica vs regra/autorização. | `role="note"` (informativo) ou `role="status"` (dinâmico). |
| 19 | **Diálogos modais** (`.geapa-modal`) | `standard` (640px), `wide` (900px), `fullscreen-workspace` (parâmetros), `priority-notice` | `open`, `dirty`, `busy`, `suspended` (sessão em renovação) | Unificar `<dialog>` de `record-actions` sob mesmos tokens visuais de `.geapa-detail-modal`; barra de proteção em renovação preserva rascunho. | `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, trap de Tab, `Escape`, retorno de foco ao gatilho. |
| 20 | **Painéis laterais (Drawer)** (`.geapa-drawer`) | `detail-drawer` (desktop lateral direito), `nav-drawer` (sidebar mobile) | `closed`, `open` | Ideal para inspeção rápida em tabelas densas (ex.: Pessoas) sem perder o contexto da lista. | Mesmo comportamento de foco e `Escape` de modais; scroll interno independente. |
| 21 | **Mensagens de erro** (`.geapa-error`) | `inline-field`, `banner-alert`, `retry-panel` | `recoverable` (com ação *"Tentar novamente"*), `fatal` | Mensagens em linguagem clara sem stack trace ou códigos internos crus como texto principal. | `role="alert"` ou `aria-live="assertive"` (apenas em erros críticos). |
| 22 | **Estados vazios** (`.geapa-empty`) | `no-data`, `no-filter-results`, `placeholder-roadmap` | Estático / com ação de limpar filtro ou voltar | Ícone discreto + título objetivo + orientação de próximo passo (sem inventar dados). | Hierarquia de heading preservada; botão de ação focado quando relevante. |
| 23 | **Estados de carregamento** (`.geapa-loading`) | `skeleton` (cards/tabela), `inline-spinner`, `global-auth-overlay` | `active` | Usar skeleton local em trocas de rota; manter `geapa-loader-brain.svg` exclusivo para restauração de sessão/auth. | `aria-busy="true"`, `role="status"`, respeitar `prefers-reduced-motion`. |
| 24 | **Recibos de operações** (`.geapa-receipt`) | `inline-confirmation`, `modal-receipt` | `confirmed` | Exibir resumo da operação confirmada pelo Core, data/hora (Cuiabá), e hash/código de protocolo em bloco copiável discreto. | `role="status"`, foco automático ao aparecer em conclusão de fluxo. |
| 25 | **Históricos** (`.geapa-timeline`) | `audit-history`, `institutional-milestones` | `expanded`, `collapsed` | Linha vertical contínua sutil, data com `tabular-nums`, autor/função e resumo da alteração. | Lista semântica `<ol>`/`<ul>` com `<time>`. |
| 26 | **Confirmações administrativas** (`.geapa-confirm`) | `discard-draft`, `destructive-action`, `administrative-homologation` | `pending`, `busy` | `confirmAdministrative` em camada acima do modal pai (`inert` no pai), preservando scroll e rascunho. | `role="alertdialog"`, `aria-modal="true"`, foco inicial no botão seguro (`Cancelar`/`Continuar editando`). |

---

## 2. Estrutura Global e Navegação

1. **Sidebar Desktop Recolhível:**
   - Largura expandida `268px` (`--geapa-sidebar-width`), recolhível para `72px` (ícones + tooltips acessíveis) ou ocultável com persistência apenas de preferência visual em UI (sem afetar rotas).
   - Agrupamento semântico preservando integralmente os grupos atuais de `navigation.mjs` e `admin-navigation.mts`: **Área Pública**, **Atividades**, **Meu Vínculo** (também acessível no menu de perfil) e **Gestão do GEAPA** (subgrupos Vigências, Pessoas, Atividades, Gestão Institucional), exibindo **exclusivamente** o que o Core autorizou (e transparência restrita apenas para `isDirector()`).
2. **Navegação Mobile e Tablet:**
   - `<900px`: sidebar converte-se em drawer deslizante com backdrop e foco preso (`Tab` + `Escape`).
   - Barra superior compacta (`64px`) contendo: botão menu + logotipo/marca + sino de notificações + avatar de perfil (ou botão `Entrar` quando anônimo).
   - Subabas administrativas (`#geapa-module-navigation`) com rolagem horizontal suave em vez de empilhar botões gigantes.
3. **Regra do Botão `Entrar` (correção do bug detectado):**
   - **Anônimo (`authenticated === false`)**: exibir `Entrar` e `Tenho interesse` na barra superior e na seção inicial `#tela-inicio`.
   - **Autenticado (`authenticated === true`)**: ocultar `Entrar` tanto em `.header-session` **quanto** em `#tela-inicio .home-actions`, substituindo-o por atalhos úteis coerentes com o vínculo (*"Ir para Meu vínculo"* / *"Próximas atividades"*).

---

## 3. Padrão dos 7 Fluxos de Diálogo

1. **Confirmação de operações administrativas:** `modal` padrão com resumo factual (`detailFacts`) antes do botão primário e aviso claro de efeito institucional.
2. **Descarte de alterações:** `confirmAdministrative` com `role="alertdialog"`, pai `inert`, foco inicial no botão seguro (*"Continuar editando"*).
3. **Encerramento de sessão:** confirmação rápida apenas se houver formulário com `data-geapa-dirty="true"` aberto; caso contrário, logout explícito direto sem fricção extra.
4. **Avisos prioritários (não bloqueantes):** `openPriorityNoticeDialog` com faixa superior semântica, fatos-chave, link seguro ao documento e ações *"Tomei ciência"* / *"Ver depois"* (dispensável).
5. **Ciência normativa:** cabeçalho específico indicando denominação oficial, vigência, resumo e caixa de confirmação explícita sem ambiguidade.
6. **Formulários administrativos com proteção de sessão:** preservam integralmente `data-geapa-protect-draft`, `suspendProtectedDialogs` e barra informativa *"Acesso em revalidação. Seu texto está preservado nesta aba."*
7. **Operações destrutivas (revogação/cancelamento/desligamento):** botão `danger`, texto explícito da consequência irreversível, sem adicionar confirmações redundantes desnecessárias.
