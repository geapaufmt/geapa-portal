# GEAPA-PORTAL-SETTINGS-V1 — Relatório de Encerramento da Etapa SET-01

**Campanha:** `GEAPA-PORTAL-SETTINGS-V1`  
**Etapa:** `SET-01` — Auditoria técnica e prototipagem de Configurações e Personalização do Portal GEAPA  
**Data:** `2026-12-17`  
**Worktree isolada:** `c:\GEAPA-NOVO\repos\geapa-portal-settings-v1` (branch `feature/portal-settings-v1`)  
**Status da integração:** Isolada para avaliação humana (nenhuma alteração em `main`, sem PR, merge ou deploy)

---

## A. Diagnóstico Técnico

### A.1 Baselines e Ambiente Verificados
- **`geapaufmt/geapa-portal` (`main` e `origin/main`):** `f6ca3176170d828b69eb77d9da72c57e6e619b48` (`fix(3c-r): refresh member context on unblock and wrap mobile manifestation cards (#105)`), worktree principal limpa.
- **`geapaufmt/geapa-core`:** `origin/main` em `37d280464d2b36dd9ef8b7f168a9979da2378bfd` (clone local em `455597ad35df3257b351954cd0580ca84ea1043c`). Inalterado.
- **Branch de campanha:** `feature/portal-settings-v1` criada a partir de `main` (`f6ca317`) em worktree dedicada; inexistia previamente no repositório local e em `origin`.
- **Governança aplicável (`geapa-core/docs/governance/`):**
  - `DEC-SIS-01` (`APPROVED`): `geapa-core` detém autoridade exclusiva de regras institucionais, contratos e autorização; `geapa-portal` detém autoridade de UI/UX, navegação e Design System V2.
  - `DEC-SIS-21` / `FUNC-B06` (`APPROVED` conceitual, rodapés público e autenticado já integrados via PRs `#101` e `#102` em `src/components/portal-footer.mts` e `src/styles/design-system.css`, com exceção de alvos documentada em `docs/design-v2/10-excecao-alvos-rodape-etapa-3ab.md`).

### A.2 Situação da Arquitetura Visual (Design System V2)
- `src/styles/tokens.css` centraliza todas as variáveis `--geapa-*`, fontes `Inter` locais e aliases legados dentro de `@layer tokens`.
- Ordem de camadas declarada em `tokens.css`: `@layer tokens, base, components, layout, modules;`.
- `tests/design-system-v2.test.cjs` já garante `0` hexadecimais literais em CSS fora de `tokens.css`, `0` variáveis `--geapa-*` indefinidas e carregamento prioritário de `tokens.css`.
- **Achado arquitetural relevante de precedência de camadas:** `src/styles/design-system.css` declara regras em `@layer components`, enquanto `src/styles/portal-design.css` declara regras genéricas de escopo (`.geapa-page button`, `.geapa-page a`) em `@layer modules`. Por precedência de `@layer`, `@layer modules` sobrescreve `@layer components` independentemente da especificidade do seletor, exigindo atenção direta em `portal-design.css` / `design-system.css` durante a `SET-02` (por exemplo, para `.geapa-page a`, `.geapa-record-title` e `.geapa-icon-btn`).

### A.3 Inventário Objetivo de Incompatibilidades (10 Itens da Auditoria)

Abaixo distingue-se o que foi **comprovado diretamente** no código/protótipo dos **riscos hipotéticos**:

1. **Tokens primitivos (`--geapa-p-*`) usados diretamente em componentes (9 linhas — problema comprovado):**
   - Todas as 9 ocorrências aplicam `var(--geapa-p-green-50)` (`#EFF6F1`) como `background`:
     - `src/styles/design-system.css` (6): L729 (`.geapa-table tbody tr:hover`), L1827 (`.notification-item.unread`), L2102 (`.geapa-flyout-items .nav-button[aria-current=page]`), L2409 (`.geapa-module-tabs > :is(a, button)[aria-current=page]`), L2853 (`.geapa-editorial-hero`), L3550 (`.portal-footer` / destaque claro).
     - `src/styles/institutional-directory.css` (2): L5 (`.institutional-tabs`), L80 (`.norm-conference-panel`).
     - `src/styles/member-flows.css` (1): L297.
   - Em modo escuro, `#EFF6F1` com texto `#EEF2EF` produz contraste ~`1.05:1` (ilegível). Comprovado visualmente na prototipagem inicial antes do override de `.geapa-module-tabs`.

2. **Aliases de compatibilidade que pressupõem superfícies claras (275 usos — problema crítico comprovado em `src/styles/portal.css`):**
   - `--white` (**43 usos**: `29` em `background` e `14` em `color`) está mapeado em `tokens.css` para `var(--geapa-surface-card)`. Se `--geapa-surface-card` muda para `#202A25`, todos os `14` `color: var(--white)` em botões primários/danger/ações ficam escuros sobre fundo verde/vermelho/escuro.
   - `--green-950` (**45 usos**: `42` `color`, `3` `background`) e `--green-800` (**7 usos `color`**) estão mapeados para `var(--geapa-p-green-900)` (`#183F32`). Em cards `#202A25`, esses `49` usos de texto têm contraste `1.12:1`.
   - `--green-050` (**20 usos `background`**) e `--portal-row-hover` (**1 uso `background`**) apontam para `var(--geapa-p-green-50)` (`#EFF6F1`).
   - `--green-700` (**17 usos**: `8` `background`, `4` `color`, `5` `border-color`) e `--green-600` (`4` bordas) misturam usos de texto e fundo.
   - Demais aliases (`--muted` 58, `--border` 48, `--ink` 10, `--shadow-soft` 9, `--warning-border` 5, `--warning-bg` 4, `--shadow` 3, `--geapa-brown` 1, `--green-100` 1) herdam tokens semânticos e se adaptam quando estes são redefinidos.

3. **Tokens semânticos com finalidades distintas (dual-use — problema comprovado):**
   - `--geapa-brand-deep` (**14 usos, todos `color`**: `design-system.css` 9, `portal-design.css` 1, `public-admin-v2.640e3b814ce59781.css` 2, `public-v2.41010cbf44a8da05.css` 2): no claro é `#183F32` (mesma cor do fundo da sidebar). No escuro sobre `#202A25`, dá `1.12:1`.
   - `--geapa-brand-primary`: usado em **16 `color`**, **3 `background`**, `11` `accent-color` e bordas. No escuro, `#277D52` oferece `5.07:1` como fundo de botão com `#FFFFFF`, mas apenas `3.00:1` como texto sobre `#202A25` (`< 4.5:1`). Comprovado visualmente em `.notifications-action-btn` e `.geapa-editorial-facts dd a` durante a prototipagem.
   - `--geapa-surface-elevated`: definido em `tokens.css`, porém com **0 usos** nos arquivos CSS atuais (modais/dropdowns/flyouts usam `--geapa-surface-card`). No escuro, precisa distinguir camadas elevadas (`#29362E`) dos cards base (`#202A25`).
   - `--geapa-surface-nav-muted`: em `tokens.css` L81 declara `#C4D7CC` literal fora dos primitivos.

4. **Cores literais em CSS, HTML, JS e SVG (problema comprovado):**
   - **CSS:** `0` hexadecimais literais fora de `tokens.css`; `21` `rgba(...)` em `src/styles/portal.css` e `1` `rgba(...)` benigno em `src/styles/design-system.css` (L2448, na sidebar escura). Os `4` casos críticos de `portal.css` são L689 (`.global-loading` `rgba(247, 250, 248, 0.84)`), L787 (`.global-loading p` `text-shadow: 0 1px 8px rgba(255, 255, 255, 0.9)`), L1401 (`rgba(255, 255, 255, 0.68)`) e L1410 (`rgba(233, 246, 238, 0.84)`).
   - **HTML / PWA:** `public/index.html`, `config/variants/dev/public/index.html` e `public/membros.html` fixam `<meta name="theme-color" content="#183F32">`; `public/manifest.json` fixa `background_color: "#F5F7F6"` e `theme_color: "#183F32"`.
   - **SVG:** `public/assets/img/geapa-loader-brain.svg` possui fills literais (`#bfc5c1`, `#187d0b`, `#5d381a`, `#080707`) e traços sem atributo `fill` (preto padrão `#000000`), invisíveis sobre overlay escuro sem recipiente claro ou ajuste cromático. Os 43 ícones SVG em `src/components/ds-icons.mts` usam `stroke="currentColor"` (100% compatíveis).

5. **Componentes com risco de contraste inadequado no escuro (comprovados na prototipagem):**
   - `.geapa-module-tabs` ativa (fundo claro residual), `.geapa-page a` / `.notifications-action-btn` / `.geapa-editorial-facts dd a` (verde escuro `#277D52` sobre card/painel escuro), `.geapa-page .geapa-record-title` e `.geapa-icon-btn` (afetados por `.geapa-page button` em `@layer modules`), `.geapa-badge--earth` / `.geapa-badge-secondary`, campos `:disabled` e `::placeholder`. Todos foram corrigidos e validados na prévia.

6. **Formulários, tabelas, notificações, diálogos, loading, gráficos e calendários:**
   - **0 declarações de `color-scheme`** no CSS atual, embora **18 arquivos** (`src/components/*` e `src/modules/*`) utilizem `input[type="date"]`, `datetime-local` e `time`, além de `<select>` nativos. Sem `color-scheme: dark`, popups de calendário/relógio e scrollbars permanecem claros sobre fundo escuro.
   - **Gráficos e calendários JS:** inexistentes no código ativo (sem `<canvas>`, Chart.js ou FullCalendar; `#/agenda/calendario` permanece `placeholder`). Risco imediato: nulo; risco futuro: novas bibliotecas deverão consumir `var(--geapa-*)`.

7. **Pontos de entrada que necessitam inicialização antecipada do tema (problema comprovado + restrição CSP):**
   - Pontos de entrada ativos: `public/index.html`, `config/variants/dev/public/index.html`, `public/membros.html`.
   - `public/index.html` e `config/variants/dev/public/index.html` aplicam CSP sem `'unsafe-inline'` em `script-src` (`script-src 'self' https://apis.google.com https://www.gstatic.com https://www.google.com/recaptcha/`). Um `<script>` inline no `<head>` para anti-FOUC seria **bloqueado pela CSP**.

8. **Service Worker, PWA, CSP e Build:**
   - `scripts/build.cjs` carimba `tokens.css` (fontes), `index.html`, `membros.html` e `service-worker.js` com hashes SHA-256 (`?v=<sha12>`) usando `config/assets.json`.
   - `public/service-worker.js` faz precache apenas dos caminhos listados em `STATIC` (com `STATIC_VERSIONS`). Um novo arquivo `/assets/act-ui/theme-init.js` exigirá registro em `config/assets.json` e inclusão em `STATIC` de `public/service-worker.js` para funcionar offline e manter a paridade de `tests/pwa-update-cache.test.cjs`.
   - `src/session/cache-policy.mjs` (`clearPrivateStorage()`) remove apenas `geapaPortal.sessionToken`, `geapaPortal.safeUserSummary` e `geapaPortal.atividadesLeitura.v17.*` — portanto não apaga `geapa.ui.theme` nem `geapa.ui.sidebarCollapsed` no logout.

9. **Regressões potenciais na navegação global ao incluir `Configurações`:**
   - **Colisão de rota/permissão (baixo risco se separado):** `src/session/navigation.mjs` já possui `admin-configuracoes` (`admin/configuracoes`, restrita a `ADMIN` e `sistema:admin`) e `preferencias` (`app/preferencias`, comunicações autenticadas). A rota global `configuracoes` (`#/configuracoes`) deve ser pública (`requerLogin: false`, `mostrarNoMenu: false`) para não entrar em `<details class="nav-group">` e não exigir autenticação.
   - **Desaparecimento do botão em menus longos (problema comprovado em layout):** `.portal-sidebar` atualmente usa `overflow-y: auto` no container inteiro e `.portal-nav` usa `flex: none`. Em menus extensos, um botão no rodapé rolaria para fora da área visível. A solução validada na prévia é `.portal-sidebar { overflow: hidden; }`, `.portal-nav { flex: 1 1 auto; min-height: 0; overflow-y: auto; }` e `.sidebar-footer { flex: 0 0 auto; }`, fora de `[data-portal-nav]` para não ser sobrescrito por `renderizarMenu()`.
   - **Trilho recolhido (`68px`):** `src/components/global-shell.mts` L195–206 escuta tooltips apenas para `[data-nav-group-toggle], #sidebar-collapse-toggle`. Na `SET-02`, deverá incluir `#sidebar-settings-btn`.
   - **Testes de regressão (`tests/global-shell.test.cjs`):** exigem `id="sair"` único e unicidade de todos os atributos `id="..."` em `index.html`.

10. **Limitações dos testes atuais (`tests/design-system-v2.test.cjs` — problema comprovado):**
    - As linhas 84–87 leem todas as declarações `--geapa-*` de `src/styles/tokens.css` em um único objeto `vars = {}`. Ao declarar `:root[data-theme="dark"]` no mesmo arquivo, as chaves do tema escuro sobrescreveriam as do tema claro, impedindo validação independente dos dois temas e podendo mascarar regressões no tema claro.

### A.4 Riscos, Dependências e Conflitos Potenciais
- **Dependência do Core:** nenhuma (`DEC-SIS-01`; preferência puramente local em `localStorage`, zero leitura/escrita em Firestore ou Core).
- **Conflitos potenciais com campanhas simultâneas (`convergence-registry.json`):**
  - `CAMP-10` (Comunicações V2 — `CONFL-07`): toca `src/session/navigation.mjs`, `config/assets.json` e a rota `#/app/preferencias`. Mitigação: manter `#/configuracoes` isolada de `#/app/preferencias`, usando `mostrarNoMenu: false` e `.sidebar-footer` independente.
  - `CAMP-11` (Mandatos — `CONFL-05`) e `CAMP-12` (`RH Frequency NC01` — `CONFL-06`): ainda pré-DS V2 em branches separadas; ao integrarem no futuro, deverão aderir aos tokens semânticos de `tokens.css` sem hexes literais ou aliases claros.

---

## B. Proposta Técnica Consolidada (para `SET-02`)

### B.1 Arquitetura de Tokens e Tema Escuro (`src/styles/tokens.css`)
- Manter `src/styles/tokens.css` como única fonte autoritativa, preservando intacto o bloco `:root` (tema claro) e adicionando `color-scheme: light`, além do bloco `:root[data-theme="dark"]` com `color-scheme: dark` na camada `@layer tokens`.
- **Paleta verificada do tema escuro (35/35 pares aprovados em cálculo WCAG 2.2 AA — 0 falhas):**

| Token semântico | Valor Escuro | Contraste verificado |
|---|---|---|
| `--geapa-surface-canvas` | `#121914` | Base canvas (`text-primary` `15.82:1`, `text-secondary` `10.19:1`) |
| `--geapa-surface-card` | `var(--geapa-p-neutral-900)` (`#202A25`) | `text-primary` `13.09:1`, `text-secondary` `8.44:1` |
| `--geapa-surface-subtle` | `#1A231E` | `text-primary` `14.26:1` |
| `--geapa-surface-elevated` | `#29362E` | `text-primary` `11.18:1`, `text-secondary` `7.21:1` |
| `--geapa-surface-header` | `var(--geapa-p-neutral-950)` (`#161E1A`) | `text-primary` `15.05:1` |
| `--geapa-surface-nav` | `var(--geapa-p-green-950)` (`#112A22`) | `nav-text` `13.48:1`, `nav-muted` `8.69:1` |
| `--geapa-text-primary` | `var(--geapa-p-neutral-100)` (`#EEF2EF`) | `>= 11.18:1` em todas as superfícies |
| `--geapa-text-secondary` / `muted` | `#B9C7BE` | `>= 7.21:1` em todas as superfícies |
| `--geapa-text-link` | `#93CDA7` | `9.81:1` canvas / `8.12:1` card / `6.94:1` elevated |
| `--geapa-brand-earth` / `earth-text` | `#C9A27C` / `#D4AF89` | `8.76:1` canvas / `7.25:1` card / `7.36:1` earth-soft |
| `--geapa-brand-soft` / `earth-soft` | `#1B3A2C` / `#2E251D` | `11.01:1` com `text-primary` |
| `--geapa-text-heading` (novo token) | `var(--geapa-p-green-200)` (`#B9D4C3`) | `9.35:1` card / `7.86:1` brand-soft |
| `--geapa-action-primary-bg` / `hover` / `fg` | `#277D52` / `#1F6B45` / `#FFFFFF` | `5.07:1` / `6.47:1` |
| `--geapa-action-secondary-bg` / `hover` / `border` | `#24302A` / `#2E3D35` / `#43554C` | `text-primary` > `10:1` |
| `--geapa-action-danger-bg` / `hover` / `fg` | `#B53838` / `#9C2B2B` / `#FFFFFF` | `5.85:1` / `7.52:1` |
| `--geapa-border-control` / `hover` | `#7E9187` / `#9FB0A7` | `4.43:1` card / `4.82:1` subtle / `3.78:1` elevated (`>= 3.0:1`) |
| `--geapa-focus-ring-color` / `on-dark` | `#B9D4C3` / `#DCEBE0` | `9.35:1` card / `11.29:1` canvas / `12.34:1` nav |
| `--geapa-status-success-*` | bg `#173626` / fg `#9CE0B4` / border `#2C6345` | `8.63:1` |
| `--geapa-status-warning-*` | bg `#3A2C0F` / fg `#F5D07A` / border `#7D5C18` | `9.17:1` |
| `--geapa-status-error-*` (`danger-*`) | bg `#3D1A1D` / fg `#F6B0B0` / border `#80353B` | `8.62:1` |
| `--geapa-status-info-*` | bg `#152D44` / fg `#A6D1F7` / border `#2B5A87` | `8.78:1` |
| `--geapa-status-neutral-*` | bg `#27322C` / fg `#C5D1CA` | `8.45:1` |
| `--geapa-shadow-xs..lg` | `rgba(0,0,0,0.28..0.58)` | Combinadas com bordas `#2F3D36` / `#43554C` |

- **Campos desabilitados:** `opacity: 0.68`, fundo `--geapa-surface-subtle`, borda `--geapa-border-subtle`, texto `--geapa-text-secondary`.
- **Logotipo oficial (`icon-192.png`):** preservado integralmente sem inversão; recebe apenas fundo sutil `rgba(238, 242, 239, 0.08)` e borda `--geapa-border-subtle` no escuro para manter nitidez de borda.
- **Indicador de carregamento (`geapa-loader-brain.svg`):** encapsulado em recipiente `--geapa-p-neutral-100` (`#EEF2EF`) com cantos arredondados no modo escuro, preservando os fills originais sem alterar a arte.

### B.2 Estratégia de Inicialização Anti-FOUC e Persistência
- **Bootstrap síncrono CSP-safe:** criar `src/session/theme-init.js` (publicado como `/assets/act-ui/theme-init.js` via `config/assets.json` e carregado como `<script src="/assets/act-ui/theme-init.js"></script>` no `<head>` antes dos CSS em `public/index.html`, `config/variants/dev/public/index.html` e `public/membros.html`). Compatível com `script-src 'self'` sem `'unsafe-inline'`.
- **Persistência local:** `localStorage` sob chave única `geapa.ui.theme` com valores `'light' | 'dark' | 'system'` (padrão `'system'` quando ausente ou inválido; `try/catch` para ambientes restritos).
- **Aplicação imediata e reatividade:** `document.documentElement.dataset.themePref` e `document.documentElement.dataset.theme`, atualização dinâmica de `<meta name="theme-color">` (`#183F32` claro / `#112A22` escuro), listener em `matchMedia('(prefers-color-scheme: dark)')` quando `pref === 'system'` e listener `window.addEventListener('storage', ...)` para sincronização instantânea entre abas da mesma origem.
- **Zero impacto em sessão/Core:** `clearPrivateStorage()` permanece intocado; `geapa.ui.theme` sobrevive ao logout e não gera chamadas ao Core ou Firestore.

### B.3 Integração com Navegação e Página `Configurações`
- Registrar rota pública `configuracoes` (`path: 'configuracoes'`, `sectionId: 'tela-configuracoes'`, `requerLogin: false`, `mostrarNoMenu: false`) em `src/session/navigation.mjs`, totalmente separada de `admin-configuracoes` e `preferencias`.
- Adicionar `.sidebar-footer` fixo na base de `#portal-sidebar` (fora de `[data-portal-nav]`) com `#sidebar-settings-btn` usando `icon('settings', 18)` + rótulo `Configurações`.
- Atualizar `src/components/global-shell.mts` para exibir `#sidebar-rail-tooltip` em `#sidebar-settings-btn` quando recolhido (`68px`) e suportar a página `#/configuracoes` utilizando `DS.patternSettings` com a seção única `Aparência` (`Claro`, `Escuro`, `Sistema`) e miniaturas representativas da interface do GEAPA.

### B.4 Saneamento de Aliases e Tokens (`SET-02`)
1. Migrar as `9` ocorrências de `--geapa-p-green-50` em `design-system.css`, `institutional-directory.css` e `member-flows.css` para `--geapa-surface-brand-soft`.
2. Separar `--geapa-text-heading` / `--geapa-text-link` de `--geapa-brand-deep` / `--geapa-brand-primary` nos `30` pontos de uso de texto (`color:`).
3. Em `src/styles/portal.css`: substituir os `14` `color: var(--white)` em botões/badges por `var(--geapa-text-inverse)` e os `29` `background: var(--white)` por `var(--geapa-surface-card)`; migrar os `52` usos de `--green-950` / `--green-800` e `21` usos de `--green-050` / `--portal-row-hover`; tokenizar os `4` `rgba(...)` claros críticos; remover em `tokens.css` os aliases diretos que assumem tema claro.
4. Aplicar `--geapa-surface-elevated` em modais, painéis de notificação, menu pessoal, flyout e popovers de opções.
5. Corrigir precedência entre `design-system.css` (`@layer components`) e `portal-design.css` (`@layer modules`) para `.geapa-page a`, `.geapa-record-title` e `.geapa-icon-btn`.

### B.5 Evolução dos Testes (`tests/design-system-v2.test.cjs`) e Compatibilidade PWA
- **Parser escopado independente:** evoluir `tests/design-system-v2.test.cjs` para extrair blocos de tokens separadamente (`:root` -> `lightVars`, `:root[data-theme="dark"]` -> `darkVars = { ...lightVars, ...darkOverrides }`) e validar ambos os temas de forma independente contra toda a matriz WCAG 2.2 AA (textos >= `4.5:1`, foco e bordas de controle >= `3.0:1`, `5` status badges >= `4.5:1`, botões primário e destrutivo >= `4.5:1`, links e `earth-text` >= `4.5:1`).
- **Regra anti-regressão adicional:** adicionar asserção que proíba novos usos de `var(--geapa-p-*)` fora de `tokens.css` e valide presença de `color-scheme` em ambos os temas.
- **PWA / Service Worker:** incluir `/assets/act-ui/theme-init.js` em `config/assets.json` e no `Set` `STATIC` de `public/service-worker.js`, mantendo `index.html` fora do cache Cache-First e preservando `release-version.json` determinístico.

### B.6 Plano Sequencial Recomendado para `SET-02`
1. **Onda 1 (Tokens & Anti-FOUC):** atualizar `src/styles/tokens.css`, criar `src/session/theme-init.js`, registrar em `config/assets.json`, `public/service-worker.js` e `<head>` dos HTMLs (`index.html`, variante `dev`, `membros.html`); atualizar `tests/design-system-v2.test.cjs` com validação escopada independente para `light` e `dark`.
2. **Onda 2 (Saneamento Transversal de CSS):** corrigir os `9` primitivos, `dual-use` tokens, camada `@layer modules` em `portal-design.css`, superfícies elevadas e aliases/`rgba` de `portal.css` sem alterar a aparência do tema claro.
3. **Onda 3 (Navegação & Página `#/configuracoes`):** adicionar rota `configuracoes` em `navigation.mjs`, `.sidebar-footer` em `index.html` (PROD e DEV), tooltip/integração em `global-shell.mts` e módulo/componente da tela `Configurações` (`patternSettings` + `Aparência`), com testes unitários/DOM para persistência, `matchMedia`, `storage` cross-tab, modo visitante e sidebar recolhida/mobile.
4. **Onda 4 (Validação & Evidência):** rodar `npm ci`, `npm run verify`, `node scripts/check-reproducible.cjs`, E2E local nos temas claro/escuro e atualização editorial de `public/changelog.json` apenas quando autorizada a integração/publicação.

---

## C. Prévia Navegável (Isolada na Worktree)

- **Endereço local:** `http://127.0.0.1:4178/settings-preview.html` (servido por `node tests/visual/serve.cjs` na worktree `c:\GEAPA-NOVO\repos\geapa-portal-settings-v1`).
- **Roteiro de avaliação interativa disponível na prévia:**
  - `#/configuracoes` — Página **Configurações** (`patternSettings`), seção única **Aparência** com cartões **Claro**, **Escuro** e **Sistema** (miniatura bipartida claro/escuro), aplicação instantânea, persistência em `localStorage['geapa.ui.theme']`, acompanhamento dinâmico de `prefers-color-scheme` quando em `Sistema` e sincronização automática entre múltiplas abas abertas na mesma origem.
  - Barra lateral expandida (`268px`), recolhida (`68px` com `#sidebar-flyout` e tooltip em **Configurações**) e drawer mobile (`< 900px`), mantendo **Configurações** fixo na parte inferior mesmo com menus longos.
  - Botão **Simular Visitante** / **Sair da conta** demonstrando acesso irrestrito à rota `#/configuracoes` sem autenticação e sem duplicação no menu pessoal ou cabeçalho público.
  - Rotas representativas navegáveis (100% dados sintéticos): `#/inicio`, `#/app/meu-vinculo`, `#/admin/pessoas`, `#/admin/frequencia`, `#/admin/formulario`, `#/admin/detalhe`, `#/login`, `#/componentes`, painel de notificações e modais (`openDetailDialog` / `confirmAdministrative`).
- **Evidências visuais comparativas geradas em `docs/settings-v1/evidencias/` (15 capturas):**
  - `01-configuracoes-claro-desktop.png` e `02-configuracoes-escuro-desktop.png`
  - `03-home-publica-claro-desktop.png` e `04-home-publica-escuro-desktop.png`
  - `05-dashboard-escuro-sidebar-recolhida.png` (trilho 68px + tooltip `Configurações`)
  - `06-listagem-admin-escuro-desktop.png`, `07-tabela-estados-escuro-desktop.png`, `08-formulario-escuro-desktop.png`, `09-detalhe-escuro-desktop.png`, `10-login-escuro-desktop.png`, `11-componentes-escuro-desktop.png`, `12-notificacoes-e-dialogo-escuro-desktop.png`
  - `13-configuracoes-escuro-tablet.png` (`768×1024`), `14-configuracoes-escuro-mobile.png` e `15-menu-mobile-drawer-escuro.png` (`390×844`)

---

## D. Relatório de Encerramento da SET-01

### D.1 Arquivos Criados/Modificados (Exclusivamente na Worktree Isolada)
- Criados:
  - `tests/visual/settings-theme-init.js`
  - `tests/visual/settings-preview.css`
  - `tests/visual/settings-preview.html`
  - `tests/visual/settings-preview.mjs`
  - `docs/settings-v1/SET-01-RELATORIO-AUDITORIA-PROTOTIPO.md`
  - `docs/settings-v1/evidencias/01-configuracoes-claro-desktop.png` .. `15-menu-mobile-drawer-escuro.png`
- Modificados:
  - `tests/visual/serve.cjs` (adição das 4 rotas locais de fixture em `LOCAL_FIXTURES`)
- **Inalterados:** `src/`, `public/`, `config/`, `scripts/`, `public/changelog.json`, branch `main` de `geapa-portal` e todo o repositório `geapa-core`.

### D.2 Verificações Executadas vs Pendentes

| Verificação | Resultado observado | Escopo |
|---|---|---|
| `npm ci` (worktree `feature/portal-settings-v1`) | Executado com sucesso (`exit 0`) | Dependências isoladas na worktree |
| `npm run verify` (`tsc --noEmit`, `build`, `test`) | **661/661** testes aprovados (`0` falhas, `0` ignorados, `0` cancelados) | Suíte completa do Portal atual |
| `node scripts/check-reproducible.cjs` | `REPRODUCIBLE_BUILD_PASS` (`dev` e `prod`) | Build determinístico |
| Cálculo automatizado WCAG 2.2 AA (paleta escura) | **35/35** pares aprovados (`0` falhas) | Todos os pares semânticos propostos |
| Verificação Playwright da prévia (`settings-preview.html`) | `ok: true`, `0` erros console/página, `0` violações CSP | Padrão `system`, `matchMedia`, `localStorage`, reload anti-FOUC, cross-tab `storage`, visitante, teclado, `reduced-motion`, 15 screenshots e inspeção visual |
| `npm run test:e2e:dev` / publicação DEV / PROD | **Não executados** | Fora do escopo de `SET-01` (sem integração operacional) |

### D.3 Recomendações de Continuidade
- Avaliar visualmente a prévia interativa em `http://127.0.0.1:4178/settings-preview.html` e as capturas em `docs/settings-v1/evidencias/`.
- Após aprovação humana do diagnóstico, paleta escura e protótipo, autorizar explicitamente o início da `SET-02` seguindo o plano da Seção B.6 na mesma worktree `feature/portal-settings-v1`.
