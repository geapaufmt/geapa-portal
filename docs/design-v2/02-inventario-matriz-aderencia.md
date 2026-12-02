# Inventário de Telas e Matriz de Aderência ao Design System Atual

**Worktree:** `C:\GEAPA-NOVO\repos\geapa-portal-design-v2` (`feature/design-system-v2`, reconciliada com `dfec3ad` — PR #66 / `CP-PROD-20261201-HOTFIX2`)  
**Fontes do inventário:** `src/session/navigation.mjs`, `src/components/admin-navigation.mts`, `docs/design/route-inventory.json`, `public/index.html`, `public/membros.html`.

---

## 1. Inventário Completo de Telas e Rotas Oficiais

O Portal registra **57 rotas oficiais** em `src/session/navigation.mjs` (43 na matriz inicial `ROTAS_PORTAL` + 13 registradas nas linhas 133–147 + 1 condicional `producao-cientifica` na linha 150 quando `publicV2Enabled()` está ativo; sem a condicional são 56), além de 1 página HTML estática auxiliar (`public/membros.html`) e 4 componentes/superfícies transversais de shell.

- **Rotas com `status: 'implementado'`:** **42 rotas**
  - `publico` (12): `inicio`, `sobre`, `historia`, `diretoria-publica`, `orientadores`, `membros-publicos`, `normas`, `parceiros`, `avaliacao-egresso`, `login`, `eixos-tematicos`, `equipe`.
  - `meu-vinculo` (6): `ingresso`, `meu-perfil`, `minha-situacao`, `minha-atuacao`, `frequencia`, `minhas-apresentacoes`.
  - `agenda` (2): `atividades`, `historico-atividades`.
  - `gestao-geapa` (22): `admin-conteudo-publico`, `admin-membros`, `admin-correcoes-cadastrais`, `admin-solicitacoes-vinculo`, `admin-atividades`, `admin-frequencia-rh`, `consulta-providencia`, `admin-justificativas`, `admin-apresentacoes`, `painel-diretoria-v2`, `pendencias-diretoria`, `status-v2`, `admin-eixos-tematicos`, `institutional-identity`, `institutional-parameters`, `institutional-norms`, `institutional-governance`, `perfis-permissoes`, `diretoria-competencias`, `historico-diretorias`, `admin-ciclos-semestres`, `admin-semestres-letivos`.
- **Rotas com `status: 'placeholder'`:** **15 rotas** (14 base + `producao-cientifica`)
  - `publico` (4): `processo-seletivo`, `contato`, `interesse`, `producao-cientifica`.
  - `meu-vinculo` (4): `certificados`, `inscricoes`, `participacoes`, `preferencias`.
  - `agenda` (1): `calendario`.
  - `gestao-geapa` (6): `admin`, `admin-chamadas`, `admin-comunicacao`, `admin-processo-seletivo`, `admin-normas-parametros`, `admin-configuracoes`.
- **Delta incorporado na base `dfec3ad` (PR #66):** saneamento editorial de `axis-directory.mts` (`0aad5f9`), proteção de custódia v1 / atualização regimental pendente em `institutional-norm-updates.mts` e `public-pages.mts` (`3671ae5`), e `presentation-regularize` / organização normativa em `record-actions.mts`, `institutional-norms.mts`, `admin-atividades.js` e `portal-v2-readonly.js` (`26c35ca`), cobertos por `tests/aceite-prod-correcoes.test.cjs`.

### Classificação Oficial Utilizada na Matriz
1. **Compartilhado e consistente** — Usa `design-system.mts`/`.geapa-*` como base principal, sem sobrescritas conflitantes relevantes.
2. **Compartilhado com sobrescritas indevidas** — Usa o DS, mas depende de overrides locais, `!important` ou mistura de CSS legado.
3. **Parcialmente compartilhado** — Usa algumas funções/classes do DS (`header`, `openDetailDialog`, `badge`), mas implementa a maior parte do layout/controles localmente.
4. **Implementação independente** — Possui HTML/CSS/JS próprios isolados sem usar `design-system.mts` (ou usando apenas `esc`).
5. **Legado ainda ativo** — Módulos anteriores da aplicação (`portal.css`, `atividades.js`, `portal-v2-readonly.js`, `ui.js`) em uso em produção com adaptação mínima ou nula.
6. **Legado comprovadamente obsoleto** — Código/estilo sem consumidor ativo ou marcado como placeholder/arquivo morto.

---

## 2. Matriz Completa de Aderência ao Design System

### 2.1 Estrutura Global e Transversal

| Rota / Elemento | Arquivos responsáveis | Comp. compartilhados | Comp. próprios | Estilos locais | Duplicidades | Inconsistências | Classificação | Migração | Risco | Evidência no código |
|---|---|---|---|---|---|---|---|---|---|---|
| Shell Global (Header, Sidebar, Menu Pessoal, Footer, Banner) | `public/index.html`, `src/components/global-shell.mts`, `src/session/navigation.mjs`, `src/session/app.mjs` | Nenhum de `design-system.mts` | Topbar, drawer, dropdown pessoal | `portal.css` + overrides em `design-system.css:146-195` | Regras duplicadas entre `portal.css` e `design-system.css`; `.header-session` vs `.home-actions` | `#167D0A` vs `#1F6B45`; `Arial` no `body`; `⌄`/`•` textuais; `!important` em `[hidden]` | **Compartilhado com sobrescritas indevidas** | Alta (Onda 1) | Médio (testes de shell/auth) | `design-system.css:147` anula `.header-collapsed`; `navigation.mjs:528` usa `&#9662;` |
| Central de Notificações (Sino + Dropdown + Avisos) | `public/index.html:61-75`, `src/components/notifications-bell.mts` | `openPriorityNoticeDialog`, `closeDetailDialog`, `esc`, `hasOpenDialog` | Lista e dropdown do sino | `design-system.css:158-184` | Badge e popover com paleta hardcoded própria (`#5C371A`, `#167D0A`) | Emoji `🔔` no botão; botões de ação com `padding: 4px 10px` (<44px) | **Parcialmente compartilhado** | Alta (Onda 1) | Médio (`notification-center.test.cjs`) | `public/index.html:63` (`🔔`); `convergencia-sanitation.test.cjs:165` |
| Navegação Modular e Restrições (Subabas + Cadeado) | `src/components/admin-navigation.mts` | `esc`, `openDetailDialog`, `closeDetailDialog` | `.geapa-module-tabs`, `restricted()` | `design-system.css:225-235,272-274` + `institutional-directory.css:1` | Mistura `.geapa-module-tabs` com `.institutional-tabs`; 2 definições de tabs | Emojis `🔒` e `ⓘ`; `38×42px` no botão info; `!important` em `button[disabled]` | **Compartilhado com sobrescritas indevidas** | Média (Onda 1) | Médio | `admin-navigation.mts:16-18`; `design-system.css:225,272` |
| Loading Global & Toasts | `public/index.html:349-370`, `src/components/auth-loading.mts`, `src/modules/ui.js` | Nenhum | Overlay + `geapa-loader-brain.svg` + toasts | `portal.css` + inline `style.zIndex` em `auth-loading.mts:30` | Escala de z-index conflitante (`2147483000` vs `10020` vs `960`) | Legacy `ui.js` sem tokens do DS | **Legado ainda ativo** | Média (Onda 1) | Alto (`auth-loading-dom.test.cjs`) | `auth-loading.mts:21,30`; `ui.js:52-180` |
| Tela de Acesso Negado e Placeholders Genéricos | `src/session/navigation.mjs:588-650` | Nenhum | `renderPlaceholderRoute` | `portal.css` (`.route-policy-card`) | Card de política próprio | Texto técnico ("placeholder", política interna exposta quando habilitada) | **Legado ainda ativo** | Baixa (Onda 2) | Baixo | `navigation.mjs:588-650` |

### 2.2 Área Pública, Ingresso e Login

| Rota | Arquivos responsáveis | Comp. compartilhados | Comp. próprios | Estilos locais | Duplicidades | Inconsistências | Classificação | Migração | Risco | Evidência |
|---|---|---|---|---|---|---|---|---|---|---|
| `inicio` (`/inicio`) | `public/index.html:96-132`, `src/components/public-pages.mts` | `header`, `badge`, `esc` (quando editorial) | `.public-home-panel`, `.public-home-grid`, `.home-actions` | `portal.css` + `portal-design.css:22` + `public-v2.*.css` | 3 folhas estilizam a home; botão `Entrar` duplicado no header e na home | Botão `Entrar` visível quando já autenticado; `public-home-grid` estático de cartões genéricos | **Compartilhado com sobrescritas indevidas** | Alta (Onda 2) | Médio (`public-pages.test.cjs`) | `public/index.html:105` (`Entrar`); `navigation.mjs:557` só oculta `.header-session` |
| `sobre`, `historia`, `diretoria-publica`, `orientadores`, `membros-publicos`, `normas`, `parceiros`, `equipe` | `src/components/public-pages.mts`, `src/components/team-directory.mts`, `src/components/public-admin-editor.mts` | `header`, `badge`, `esc`, `openDetailDialog`, `closeDetailDialog` | `.public-v2-*`, `.geapa-team-*`, timeline | `public-v2.41010cbf44a8da05.css` + `portal-design.css:37` | Tokens próprios `--public-green`/`--public-brown` duplicam `--geapa-green`/`--geapa-brown` | `#167D0A` hardcoded em `portal-design.css:37`; contraste e espaçamento distintos do restante | **Implementação independente** | Alta (Onda 2) | Médio | `public-v2.*.css:1-35`; `team-directory.mts` |
| `eixos-tematicos` (`/eixos-tematicos`) | `src/components/axis-directory.mts` | `header`, `badge`, `detailFacts`, `detailSection`, `openDetailDialog`, `closeDetailDialog`, `textMatches` | `.geapa-axis-grid`, `.geapa-axis-card`, busca própria | `design-system.css:198-203` | Busca própria paralela à `collectionSearch` | Cores `#167D0A`/`#5C371A` hardcoded no CSS dos eixos | **Compartilhado e consistente** (com tokens locais) | Média (Onda 2) | Baixo | `axis-directory.mts`; `design-system.css:198-203` |
| `login` (`/login`) | `public/index.html:134`, `src/session/login.mjs`, `src/session/app.mjs` | Nenhum | `#tela-acesso`, `#acesso-form` | `portal.css` + `portal-design.css:23` | Regras de formulário em 2 CSS | Diferença mínima DEV/PROD via texto estático no HTML | **Compartilhado com sobrescritas indevidas** | Média (Onda 2) | Alto (`prod-login.test.cjs`) | `portal-design.css:23`; `public/index.html:134` |
| `ingresso` (`/ingresso`) | `public/index.html:136`, `src/session/enrollment.mjs` | Nenhum direto (`design-system` atua via CSS global) | Formulário de aceite/cadastro | `member-flows.css:48-71` + `portal-design.css:16` | `.member-registration-grid` em 2 folhas | `#7a2525` hardcoded; `.member-registration-mode` com `--green-050` de `portal.css` | **Parcialmente compartilhado** | Média (Onda 2) | Alto | `member-flows.css:48-71`; `enrollment.mjs` |
| `avaliacao-egresso` (`/avaliacao-egresso`) | `public/index.html:235-237`, `src/session/app.mjs` | Nenhum | Formulário protegido por token | `portal.css` | Formulário independente | Sem tokens semânticos | **Legado ainda ativo** | Média (Onda 2) | Médio | `public/index.html:235` |
| `membros.html` (página estática) | `public/membros.html`, `src/services/directory-page.mjs` | Apenas CSS `design-system.css` + `portal-design.css` | `.geapa-directory` | `portal-design.css:24` | Redundante com `#/membros` em `public-pages.mts` | Font `system-ui`; `theme-color: #167D0A` | **Implementação independente** | Baixa (Onda 2) | Baixo | `public/membros.html:1`; `portal-design.css:24` |
| `processo-seletivo`, `contato`, `interesse`, `producao-cientifica` | `src/session/navigation.mjs:67-72,150` | Nenhum | `renderPlaceholderRoute` | `portal.css` | — | Estado placeholder exposto sem visual editorial refinado | **Legado comprovadamente obsoleto** (como placeholder) / Pendente de conteúdo | Baixa (Onda 2) | Baixo | `navigation.mjs:67-72` |

### 2.3 Área Pessoal (Autenticada)

| Rota | Arquivos responsáveis | Comp. compartilhados | Comp. próprios | Estilos locais | Duplicidades | Inconsistências | Classificação | Migração | Risco | Evidência |
|---|---|---|---|---|---|---|---|---|---|---|
| `meu-perfil` (`/app/meu-perfil`) | `public/index.html:166-189`, `src/session/profile.mjs`, `src/session/profile-corrections.mjs` | `openDetailDialog`, `closeDetailDialog` | `#meu-perfil`, `.profile-edit-form`, `#profile-correction-modal` | `portal.css` + `portal-design.css:16-20,35` | `.profile-correction-modal-panel` usa `.geapa-self-dialog` separado de `.geapa-detail-modal` | `<p class="simulation-warning">` no cabeçalho; eyebrow sem acento (`Meu vinculo`) | **Compartilhado com sobrescritas indevidas** | Média (Onda 2) | Alto (`self-dialogs.test.cjs`) | `public/index.html:169,179,286`; `portal-design.css:35` |
| `minha-situacao` (`/app/meu-vinculo`) | `public/index.html:137-164`, `src/session/app.mjs`, `src/components/institutional-tenure.mts`, `src/modules/vinculo-solicitacoes.js` | `badge`, `detailFacts`, `detailSection`, `openDetailDialog`, `closeDetailDialog` | `.situation-card`, `.vinculo-card`, `#vinculo-solicitacao-modal` | `portal.css` + `member-flows.css:1-46` + `portal-design.css:17-20,30,35` + `design-system.css:135-145,187-194` | 4 folhas estilizam a mesma página; `.vinculo-card` definido 3× | `#personal-person-id` (`geapa-link-id`); `.simulation-warning`; texto longo de aviso | **Compartilhado com sobrescritas indevidas** | Alta (Onda 2) | Alto | `public/index.html:150,156`; `portal-design.css:30` |
| `minha-atuacao` (`/app/minha-atuacao`) | `src/components/institutional-tenure.mts`, `src/session/app.mjs` | `esc`, `badge`, `detailFacts`, `detailSection` | `.geapa-tenure`, `.geapa-tenure-segments` | `design-system.css:135-144` | — | Hex hardcoded `#deded8`, `#5C371A`, `#167D0A` | **Compartilhado e consistente** (tokens locais) | Baixa (Onda 2) | Baixo | `design-system.css:135-144` |
| `frequencia` (`/app/frequencia`) e `minhas-apresentacoes` (`/app/minhas-apresentacoes`) | `src/modules/portal-v2-readonly.js`, `src/session/act-session.mjs` | `header`, `collectionSearch`, `mountCollectionSearch`, `metrics`, `actionDisclosure`, `fact`, `academicSemesterLabel`, `openDetailDialog`, `closeDetailDialog` | `.geapa-act-workspace`, `.presentation-action-card`, `.readonly-table`, `.frequency-history-filters` | `design-system.css:60-83` + `portal-design.css:27` + `portal.css` | Tabela própria + cards próprios; `.portal-page-header` antigo ainda presente no arquivo | Exposição de termos técnicos em pontos de fallback; filtros customizados fora de `filters()` | **Parcialmente compartilhado** | Alta (Onda 4) | Alto (`portal-v2-readonly` 4.321 linhas) | `portal-v2-readonly.js`; `design-system.css:60-83` |
| `certificados`, `inscricoes`, `participacoes`, `preferencias` | `src/session/navigation.mjs:78-81` | Nenhum | `renderPlaceholderRoute` | `portal.css` | — | Placeholders sem componente de estado vazio V2 | **Legado comprovadamente obsoleto** (como placeholder) | Baixa (Onda 2) | Baixo | `navigation.mjs:78-81` |

### 2.4 Agenda e Atividades (Público / Autenticado)

| Rota | Arquivos responsáveis | Comp. compartilhados | Comp. próprios | Estilos locais | Duplicidades | Inconsistências | Classificação | Migração | Risco | Evidência |
|---|---|---|---|---|---|---|---|---|---|---|
| `atividades` (`/atividades`) e `historico-atividades` (`/agenda/historico-atividades`) | `public/index.html:192-223`, `src/modules/atividades.js` (4.772 linhas), `src/components/record-actions.mts` | `confirmAdministrative`, `academicSemesterLabel` | `.activity-card`, `.activity-filters`, `.history-filters`, `#atividade-modal`, `record-actions` | `portal.css` + `portal-design.css:26-33` + `record-actions.css` | `atividades.js` duplica modal, cards, filtros e botões sem `design-system.mts` | Emoji `✓` (`atividades.js:2038`), `🔒` (`record-actions.mts:64`), `.simulation-warning` (`public/index.html:203`) | **Legado ainda ativo** | Crítica (Onda 4) | Muito Alto (4.772 linhas; vários testes) | `atividades.js:2038,2643,3240`; `record-actions.mts:36` |
| `calendario` (`/agenda/calendario`) | `src/session/navigation.mjs:85` | Nenhum | `renderPlaceholderRoute` | `portal.css` | — | Placeholder | **Legado comprovadamente obsoleto** (placeholder) | Baixa (Onda 2) | Baixo | `navigation.mjs:85` |

### 2.5 Gestão Administrativa e Institucional

| Rota | Arquivos responsáveis | Comp. compartilhados | Comp. próprios | Estilos locais | Duplicidades | Inconsistências | Classificação | Migração | Risco | Evidência |
|---|---|---|---|---|---|---|---|---|---|---|
| `admin-membros` (`/admin/pessoas`) | `public/index.html:225-229`, `src/modules/admin-membros.js`, `src/components/people-directory.mts`, `src/components/account-binding.mts` | `header`, `summary`, `pagination`, `badge`, `card`, `fact`, `detailHeader`, `detailSection`, `detailFacts`, `openDetailDialog` | `#membro-admin-modal`, `.admin-members-*` | `design-system.css:4-18` + `portal.css` | Wrapper legado `#tela-admin-membros` neutralizado via `:has(.geapa-admin)` | Botões de ação com `.secondary-button.compact-button` misturados | **Compartilhado e consistente** | Média (Onda 3/4) | Médio (`people-directory.test.cjs`) | `admin-membros.js`; `people-directory.mts` |
| `perfis-permissoes` (`/admin/pessoas/perfis-permissoes`) | `src/components/access-catalog.mts` | `esc`, `header`, `badge`, `detailSection` | Lista de perfis | `design-system.css` | — | Regras simples sem tokens unificados | **Compartilhado e consistente** | Baixa (Onda 3) | Baixo | `access-catalog.mts` |
| `admin-correcoes-cadastrais` (`/admin/correcoes-cadastrais`) | `public/index.html:239-243`, `src/modules/admin-correcoes-cadastrais.js`, `src/components/admin-panels.mts` | `header`, `filters`, `pagination`, `badge`, `fact`, `openDetailDialog`, `closeDetailDialog` | `.admin-correction-comparison`, `.admin-correction-history` | `design-system.css:104-106` | `border-left: 2px solid brown` próprio para histórico/comparação | Mistura classes `.summary-grid`/`.status-pill` legadas dentro de `.geapa-detail-modal` | **Compartilhado e consistente** | Média (Onda 3/4) | Médio (`admin-panels.test.cjs`) | `design-system.css:104-106`; `admin-correcoes-cadastrais.js` |
| `admin-solicitacoes-vinculo` (`/admin/membros/solicitacoes-vinculo`) | `public/index.html:245-249`, `src/modules/admin-solicitacoes-vinculo.js`, `src/components/admin-panels.mts` | `header`, `filters`, `openDetailDialog`, `closeDetailDialog`, `linkRequestCard` | `.admin-vinculo-table`, `.admin-vinculo-cards`, `#admin-vinculo-modal` | `portal.css:28-73` + `member-flows.css:1-46` + `design-system.css:110-115` | CSS triplicado (`portal.css` + `member-flows.css` + `design-system.css`) | Tabela própria separada de `portal-v2-readonly` | **Compartilhado com sobrescritas indevidas** | Alta (Onda 3/4) | Médio | `design-system.css:110-115`; `member-flows.css:1-46` |
| `admin-atividades` (`/admin/atividades`) | `src/modules/admin-atividades.js`, `src/modules/atividades.js`, `src/components/record-actions.mts`, `src/components/theme-extraordinary.mts` | `header`, `filters`, `pagination`, `openDetailDialog`, `closeDetailDialog` (parcial) | Formulários de criação/edição e `<dialog>` de ações | `design-system.css` + `record-actions.css` + `portal.css` | Dois sistemas de modal (`.geapa-detail-modal` + `<dialog class="record-actions">`) | Emoji `🔒` em `record-actions.mts`; formulários extensos sem padrão unificado | **Parcialmente compartilhado** | Alta (Onda 3/4) | Alto (`admin-atividades.js` + `atividades.js`) | `admin-atividades.js`; `record-actions.mts` |
| `admin-apresentacoes`, `admin-frequencia-rh` (`admin-justificativas`), `consulta-providencia` | `src/modules/portal-v2-readonly.js`, `src/components/attendance-rh.mts`, `src/components/model-frequency-editor.mts`, `src/components/admin-panels.mts` | `header`, `badge`, `fact`, `card`, `metrics`, `collectionSearch`, `openDetailDialog`, `closeDetailDialog` | `.geapa-rh`, editor de frequência modelo | `design-system.css:278-283` + `portal-design.css` | Mistura renderizadores `.mts` e legado `.js` | Rótulo `admin-justificativas` ainda como alias interno | **Parcialmente compartilhado** | Alta (Onda 3/4) | Alto | `attendance-rh.mts`; `portal-v2-readonly.js`; `design-system.css:278-283` |
| `admin-eixos-tematicos` (`/admin/eixos-tematicos`) | `src/components/axis-directory.mts` | `header`, `badge`, `detailFacts`, `detailSection`, `openDetailDialog`, `closeDetailDialog` | `.geapa-axis-admin-toolbar`, `.geapa-axis-edit-dialog` | `design-system.css:203-223` | `.primary-button` redefinido em `design-system.css:217` | Hexes `#167D0A`, `#126408`, `#5C371A` hardcoded | **Compartilhado e consistente** | Média (Onda 3) | Médio (`convergencia-sanitation.test.cjs:167`) | `design-system.css:203-223` |
| `admin-ciclos-semestres`, `admin-semestres-letivos`, `diretoria-competencias`, `historico-diretorias` | `src/components/cycle-parameters.mts`, `src/components/cycle-parameter-workspace.mts`, `src/components/board-competencies.mts`, `src/components/board-history.mts`, `src/components/board-procedures.mts`, `src/components/admin-panels.mts`, `src/modules/functional-governance.mjs` | `header`, `actionDisclosure`, `detailFacts`, `detailSection`, `badge`, `openDetailDialog`, `closeDetailDialog` | `.geapa-cycle-grid`, `.geapa-parameter-workspace`, `.geapa-board-card` | `design-system.css:89-132,239-264` | `.geapa-parameter-actions` e `.geapa-confirm-actions` redefinem cores de botão (`#21663b`) diferente de `--geapa-green` (`#167D0A`) | Foco azul `#4785b6` em `design-system.css:260`; `var(--border)` e `var(--text)` misturados | **Compartilhado e consistente** (com desvio local de paleta) | Média (Onda 3) | Médio (`pia-interactions.test.cjs`, `cycle-parameters.test.cjs`) | `design-system.css:239-264`; `board-competencies.mts` |
| `institutional-identity`, `institutional-parameters`, `institutional-norms`, `institutional-governance` | `src/components/institutional-directory.mts`, `institutional-parameters.mts`, `institutional-norms.mts`, `institutional-norm-updates.mts`, `institutional-governance.mts`, `institutional-governance-search.mts`, `institutional-minutes.mts`, `institutional-document-*.mts` | `header`, `badge`, `detailFacts`, `detailSection`, `pagination`, `openDetailDialog`, `closeDetailDialog`, `confirmAdministrative`, `suspendProtectedDialogs` | `.norm-management-workspace`, `.norm-conference-panel`, `.minute-toolbar`, `<details class="norm-section">` | `institutional-directory.css` (13 linhas compactadas) + `design-system.css` | Paginação `.institutional-pagination` separada de `.geapa-pagination`; busca `.institutional-search` separada de `filters()` | Emojis `🔒` (`institutional-governance.mts:14`, `institutional-parameters.mts:29`); CSS minificado em `institutional-directory.css` | **Compartilhado com sobrescritas indevidas** | Média (Onda 3) | Médio (`institutional-*.test.cjs`) | `institutional-directory.css:1-12`; `institutional-norm-updates.mts` |
| `admin-conteudo-publico` (`/admin/conteudo-publico`) | `public/index.html:231-233`, `src/components/public-admin-editor.mts` | `esc`, `header` | `.editor-tabs`, `.editor-section`, `.editor-preview` | `public-admin-v2.640e3b814ce59781.css` | Tabs próprias `.editor-tabs` distintas de `.geapa-module-tabs`; botões próprios `#255c3b` | Foco laranja `#bd841c` diferente do restante do sistema | **Implementação independente** | Alta (Onda 3) | Médio (`public-admin-editor.test.cjs`) | `public-admin-v2.*.css:1-29` |
| `painel-diretoria-v2`, `pendencias-diretoria`, `status-v2` | `src/modules/portal-v2-readonly.js` | `header`, `metrics`, `collectionSearch` (parcial) | Tabelas/cartões readonly V2 | `design-system.css` + `portal-design.css` + `portal.css` | Mistura cabeçalho do DS com estados vazios e tabelas legadas | Nomenclatura técnica exposta ("Status do Sistema V2", "views V2") | **Legado ainda ativo** | Média (Onda 4) | Médio | `portal-v2-readonly.js:81-86` |
| `admin`, `admin-chamadas`, `admin-comunicacao`, `admin-processo-seletivo`, `admin-normas-parametros`, `admin-configuracoes` | `src/session/navigation.mjs:87-103` | Nenhum | `renderPlaceholderRoute` | `portal.css` | — | Placeholders administrativos sem padrão visual V2 | **Legado comprovadamente obsoleto** (placeholder) | Baixa (Onda 2) | Baixo | `navigation.mjs:87-103` |

---

## 3. Indicadores Quantitativos (Linha de Base Verificável Reconciliada)

**Método de cálculo:** contagem exata linha a linha da Matriz de Aderência da Seção 2:
- **Seção 2.1 (Estrutura Global e Transversal):** 5 entradas (todas ativas/implementadas).
- **Seção 2.2 (Área Pública, Ingresso e Login):** 8 entradas (7 ativas + 1 linha agregadora de 4 rotas `placeholder`).
- **Seção 2.3 (Área Pessoal):** 5 entradas (4 ativas + 1 linha agregadora de 4 rotas `placeholder`).
- **Seção 2.4 (Agenda e Atividades):** 2 entradas (1 ativa + 1 linha agregadora de 1 rota `placeholder`).
- **Seção 2.5 (Gestão Administrativa e Institucional):** 12 entradas (11 ativas + 1 linha agregadora de 6 rotas `placeholder`).
- **Total da matriz:** `5 + 8 + 5 + 2 + 12 = 32` entradas (`28` unidades/superfícies implementadas + `4` blocos de rotas `placeholder`).

| Classificação oficial | Contagem sobre 28 unidades implementadas | Proporção (`n / 28`) | Blocos `placeholder` (4 linhas) |
|---|---:|---:|---:|
| Compartilhado e consistente | 7 | 25,0% (7/28) | — |
| Compartilhado com sobrescritas indevidas | 8 | 28,6% (8/28) | — |
| Parcialmente compartilhado | 5 | 17,9% (5/28) | — |
| Implementação independente | 3 | 10,7% (3/28) | — |
| Legado ainda ativo | 5 | 17,9% (5/28) | — |
| Legado comprovadamente obsoleto *(rotas em estado placeholder)* | 0 | 0,0% (0/28) | 4 blocos (15 rotas) |
| **Total** | **28** | **100,0%** | **4** |

**Linha de base oficial de cobertura (contagem literal automatizada das 28 unidades implementadas da Seção 2):**
- **Compartilhado e consistente:** `7 / 28` (**25,0%**): `eixos-tematicos`, `minha-atuacao`, `admin-membros`, `perfis-permissoes`, `admin-correcoes-cadastrais`, `admin-eixos-tematicos`, `admin-ciclos-semestres / semestres / diretoria-competencias / historico-diretorias`.
- **Compartilhado com sobrescritas indevidas:** `8 / 28` (**28,6%**): `Shell Global`, `Navegação Modular`, `inicio`, `login`, `meu-perfil`, `minha-situacao`, `admin-solicitacoes-vinculo`, `institutional-*`.
- **Parcialmente compartilhado:** `5 / 28` (**17,9%**): `Central de Notificações`, `ingresso`, `frequencia / minhas-apresentacoes`, `admin-atividades`, `admin-apresentacoes / frequencia-rh`.
- **Implementação independente:** `3 / 28` (**10,7%**): `sobre / historia / diretoria-publica / orientadores / membros-publicos / normas / parceiros / equipe`, `membros.html`, `admin-conteudo-publico`.
- **Legado ainda ativo:** `5 / 28` (**17,9%**): `Loading Global & Toasts`, `Acesso Negado e Placeholders Genéricos`, `avaliacao-egresso`, `atividades / historico-atividades`, `painel-diretoria-v2 / pendencias-diretoria / status-v2`.
- **Soma verificada:** `7 + 8 + 5 + 3 + 5 = 28` unidades implementadas (`100,0%`) + `4` blocos placeholder = **32 linhas totais**.

### Linha de Base Técnica Pré-Etapa 2 (`dfec3ad`)
- **Arquivos de teste:** **81** (`tests/*.test.cjs`).
- **Suítes aninhadas explícitas:** **0** (os testes usam `test(...)` no nível raiz do arquivo).
- **Casos individuais de teste:** **508** (`508 passed, 0 failed, 0 skipped`).
- **Assets compilados:** `dist/dev` = 154 arquivos (`2.396.546` bytes; CSS = `170.377` bytes); `dist/prod` = 153 arquivos (`2.393.787` bytes; CSS = `170.377` bytes).

---

## 5. Estado Pós-Implementação (Convergência Final — Ondas 0 a 5)

Após a execução integral das Ondas 0 a 5 na branch `feature/design-system-v2`:

| Indicador de Aderência | Linha de Base (`dfec3ad`) | Estado Pós-Onda 5 | Método de Verificação |
|---|---:|---:|---|
| Arquivos CSS com cores hexadecimais literais fora de `tokens.css` | 8 arquivos CSS | **0 arquivos CSS (`0` hexes fora de `tokens.css`)** | `tests/design-system-v2.test.cjs` |
| Variáveis `--geapa-*` indefinidas referenciadas em CSS | Múltiplas redefinições | **0 indefinidas (100% resolvidas em `tokens.css`)** | `tests/design-system-v2.test.cjs` |
| Emojis funcionais (`🔔`, `🔒`, `ⓘ`, `✓`) em HTML/TS/JS ativos | Presentes em shell/módulos | **0 emojis funcionais** (substituídos por Lucide SVG local) | `tests/design-system-v2.test.cjs` |
| Fonte tipográfica institucional | Mista (`system-ui` / `Arial`) | **Inter variável hospedada localmente (`100%` dos ambientes)** | `tests/design-system-v2.test.cjs` |
| Tamanhos de `src/styles/portal.css` (remoção de legado morto e duplicado) | `76.362` bytes (`3.889` linhas, `99` hexes, `17` `!important`) | **`58.086` bytes (`3.106` linhas, `0` hexes, `1` `!important` em `[hidden]`)** | Inspeção direta pós-Onda 5 |
| Unidades implementadas na matriz (`28/28`) convergidas para `tokens.css` e classes V2 | `7/28` consistentes (`25,0%`) | **`28/28` unidades ativas convergidas (`100,0%`) sobre `tokens.css` e API DS V2** *(mantidas as 15 rotas placeholder catalogadas no Core)* | Auditoria + `tests/design-system-v2.test.cjs` |
