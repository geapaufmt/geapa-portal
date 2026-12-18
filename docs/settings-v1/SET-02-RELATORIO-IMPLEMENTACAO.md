# GEAPA-PORTAL-SETTINGS-V1 — Relatório de Implementação (SET-02)

> **Campanha:** `GEAPA-PORTAL-SETTINGS-V1` — Etapa **SET-02 (Implementação funcional das Configurações e do Sistema Global de Temas)**  
> **Worktree isolada:** `c:\GEAPA-NOVO\repos\geapa-portal-settings-v1`  
> **Branch:** `feature/portal-settings-v1`  
> **Baseline utilizada:** `f6ca3176170d828b69eb77d9da72c57e6e619b48` (`origin/main` / merge-base verificado via `git merge-base HEAD origin/main`)  
> **Avaliação local do Portal integrado:** `http://127.0.0.1:4178/index.html#/configuracoes` (servidor `node tests/visual/serve.cjs` sobre `dist/dev`)

---

## 1. Resumo Executivo e Limites Observados

A etapa **SET-02** integrou funcionalmente ao Portal GEAPA a página global **Configurações** (`#/configuracoes`), o acesso permanente no rodapé da barra lateral (`#sidebar-settings-btn`), a seção **Aparência** com as opções **Claro**, **Escuro** e **Sistema** em **Design System V2 (`patternSettings`)**, a inicialização antecipada CSP-safe (`src/session/theme-init.js`), a evolução dos guardrails de contraste para validação independente dos dois temas, além de testes unitários e E2E em Chromium real.

Em estrita observância à autorização da etapa:

- Nenhuma regra de negócio, contrato, permissão ou operação do `geapa-core` ou Firestore foi alterada ou acionada.
- Nenhuma alteração foi feita na branch `main` (`c:\GEAPA-NOVO\repos\geapa-portal`), em outras worktrees ou em `public/changelog.json`.
- Nenhum push remoto, PR, merge ou deploy em DEV/PROD foi executado.

---

## 2. Baseline e Isolamento

- **Repositório operacional de frontend:** `geapaufmt/geapa-portal`, em worktree isolada `c:\GEAPA-NOVO\repos\geapa-portal-settings-v1` (`feature/portal-settings-v1`).
- **Baseline verificada:** `origin/main` = `f6ca3176170d828b69eb77d9da72c57e6e619b48` (`git merge-base HEAD origin/main` idêntico).
- **Situação das demais worktrees:** `c:\GEAPA-NOVO\repos\geapa-portal` permaneceu em `feat/privacy-my-data-3d3` sem modificações por esta campanha; nenhuma worktree de campanha paralela foi alterada.

---

## 3. Arquivos Criados, Modificados e Removidos

### 3.1 Arquivos criados na SET-02 (implementação funcional e testes)

| Arquivo | Finalidade |
|---|---|
| `src/session/theme-init.js` | Motor síncrono único e autoritativo de aparência (`window.GeapaTheme`), carregado antes do CSS sem `'unsafe-inline'`. |
| `src/components/portal-settings.mts` | Componente da página `#/configuracoes` utilizando `patternSettings`, `header`, `icon` e exclusivamente `window.GeapaTheme`. |
| `tests/portal-settings.test.cjs` | Suíte unitária de persistência, fallback, `matchMedia`, sincronização entre abas, rota `configuracoes` e renderização sem backend. |
| `e2e/local/portal-settings-theme.e2e.cjs` | Suíte Playwright em Chromium local sobre `dist/dev` cobrindo bootstrap precoce, cross-tab, OS media, rail `68px`, drawer mobile e zero requisições. |
| `docs/settings-v1/evidencias-set02/*.png` | 22 evidências comparativas (Claro vs Escuro), separadas entre Portal integrado e fixtures compilados. |
| `docs/settings-v1/SET-02-RELATORIO-IMPLEMENTACAO.md` | Este relatório de encerramento da SET-02. |

*(Arquivos experimentais remanescentes da SET-01 nesta worktree: `tests/visual/settings-preview.{html,css,mjs}`, `tests/visual/settings-theme-init.js`, `tests/visual/serve.cjs` — mantidos isolados na pasta de protótipos sem entrar no artefato `dist/prod`.)*

### 3.2 Arquivos modificados na SET-02

| Arquivo | Modificações principais |
|---|---|
| `src/styles/tokens.css` | Novos primitivos complementares, `color-scheme: light` em `:root`, novos tokens semânticos (`--geapa-surface-footer`, `--geapa-surface-brand-soft`, `--geapa-surface-loading`, `--geapa-text-loading-shadow`, `--geapa-surface-chip*`, `--geapa-surface-logo-badge`, `--geapa-border-logo-badge`, `--geapa-surface-loader-well`, `--geapa-text-heading`, `--geapa-border-accent`, `--geapa-action-earth-*`, `--geapa-preview-*`), bloco completo `:root[data-theme="dark"]` (`color-scheme: dark`) e remoção de 8 aliases legados obsoletos. |
| `src/styles/design-system.css` | Saneamento de primitivos e usos ambíguos; `.portal-nav` rolável e `.sidebar-footer` / `.sidebar-settings-btn` em desktop expandido, rail `68px` e drawer mobile; estilos de `.geapa-settings-section`, `.geapa-theme-grid`, `.geapa-theme-option`, miniaturas por tokens e `.global-loading-brain` / `.geapa-inline-loading-brain`. |
| `src/styles/portal-design.css` | Saneamento semântico e correção de especificidade em `.geapa-page button:where(:not(...))` e `.geapa-directory button:where(:not(...))` para não sobrescrever `.secondary-button`, `.danger-button` e `:disabled`. |
| `src/styles/portal.css` | Saneamento completo das declarações remanescentes de `--white`, `--green-*`, `--portal-row-hover` e `rgba(...)` para tokens semânticos. |
| `src/styles/institutional-directory.css`, `member-flows.css`, `public-v2.41010cbf44a8da05.css`, `public-admin-v2.640e3b814ce59781.css` | Saneamento direcionado de referências residuais e aliases claros. |
| `src/session/navigation.mjs` | Inclusão do ícone `settings`, da rota `configuracoes` (`path: 'configuracoes'`, `sectionId: 'tela-configuracoes'`, `requerLogin: false`, `mostrarNoMenu: false`) e liberação pública incondicional no topo de `resolveRouteAccess`. |
| `src/components/global-shell.mts` | Tooltip de `#sidebar-settings-btn` no rail recolhido (`pointerover`/`pointerout`/`focusin`) e chamada a `mountPortalSettings()`. |
| `public/index.html`, `config/variants/dev/public/index.html` | `<script src="/assets/act-ui/theme-init.js"></script>` antes de `tokens.css`, `.sidebar-footer` + `#sidebar-settings-btn` fora de `[data-portal-nav]` e seção `#tela-configuracoes` / `#portal-settings-content` em `#portal-app`. |
| `public/membros.html` | Inclusão de `<script src="/assets/act-ui/theme-init.js"></script>` antes de `tokens.css`. |
| `config/assets.json` | Registro de `/assets/act-ui/theme-init.js` e `/assets/act-ui/portal-settings.mjs`. |
| `public/service-worker.js` | Inclusão de `/assets/act-ui/theme-init.js` na lista `STATIC`. |
| `tests/design-system-v2.test.cjs` | Parser separado para `:root` e `:root[data-theme="dark"]`, verificação independente WCAG 2.2 AA para ambos os temas, vedação de `--geapa-p-*` fora de `tokens.css`, ordem de `theme-init.js`, SW e acessibilidade de `#sidebar-settings-btn` sem duplicação no cabeçalho. |
| `docs/DESIGN-SYSTEM.md`, `docs/PWA-CACHE-UPDATE.md`, `AGENTS.md` | Documentação da arquitetura multi-tema, política local `geapa.ui.theme`, SW e obrigatoriedade de suporte Claro/Escuro em novas entregas. |

### 3.3 Arquivos / definições removidas

- Nenhum arquivo de código-fonte foi deletado.
- Em `src/styles/tokens.css`, após confirmação via `Select-String` de **0 referências ativas** em `src/`, `public/`, `config/variants/` e `tests/`, foram removidos os 8 aliases legados incompatíveis: `--white`, `--green-950`, `--green-800`, `--green-700`, `--green-600`, `--green-100`, `--green-050` e `--portal-row-hover`.

---

## 4. Arquitetura Implementada

### 4.1 Motor Único de Aparência e Inicialização Antecipada (`src/session/theme-init.js`)

- Exposto como IIFE síncrona em `window.GeapaTheme` (`STORAGE_KEY = 'geapa.ui.theme'`, `VALID_PREFERENCES = ['light', 'dark', 'system']`, `META_COLORS = { light: '#183F32', dark: '#112A22' }`).
- Carregado por tag externa `<script src="/assets/act-ui/theme-init.js"></script>` antes de `tokens.css` nos pontos de entrada HTML (`public/index.html`, `config/variants/dev/public/index.html`, `public/membros.html`), preservando integralmente a CSP sem `'unsafe-inline'`.
- Resolve `'system'` via `matchMedia('(prefers-color-scheme: dark)')`, aplica `data-theme` (`'light' | 'dark'`) e `data-theme-pref` em `<html>`, sincroniza `<meta name="theme-color">` e notifica assinantes (`subscribe`) no carregamento, em mudanças do SO e em eventos `storage` de outras abas na mesma origem (incluindo remoção da chave ou `localStorage.clear()`).
- Resiliente a valores inválidos e exceções de `localStorage` (`SecurityError` / armazenamento indisponível), revertendo com segurança para `'system'` sem interromper a renderização.

### 4.2 Tokens Semânticos e Paleta Escura (`src/styles/tokens.css`)

- `:root` mantém integralmente os tokens efetivos do tema claro vigente com `color-scheme: light`.
- `:root[data-theme="dark"]` ativa `color-scheme: dark` e redefine apenas tokens semânticos alinhados à Direção A — Institucional Contemporânea (`#121914` canvas, `#202A25` card, `#161E1A` cabeçalho/rodapé, `#112A22` sidebar, `#29362E` elevado, `#EEF2EF` texto principal, `#B9C7BE` secundário, `#93CDA7` links, `#D4AF89` destaques terrosos, `#B9D4C3` anel de foco).
- Tokens exclusivos de miniatura (`--geapa-preview-light-*`, `--geapa-preview-dark-*`) foram centralizados em `tokens.css` para que as prévias de **Claro**, **Escuro** e **Sistema** representem visualmente cada modo independentemente do tema ativo, sem nenhum hex ou `--geapa-p-*` fora de `tokens.css`.
- **Correção da borda secundária no modo escuro:** o valor preliminar `#43554C` (contraste `1.86:1` sobre `#202A25`) foi substituído por `--geapa-p-neutral-450` (`#73887D`), atingindo `3.91:1` em cartão e `3.34:1` em superfície elevada. A borda da opção de tema selecionada utiliza `--geapa-border-accent` (`--geapa-p-green-400`, `#56A87C`), combinada com ícone `checkCircle` + badge `Ativo` + círculo preenchido (múltiplos sinais não dependentes apenas de cor).

### 4.3 Navegação e Componente de Configurações (`navigation.mjs`, `portal-settings.mts`, `global-shell.mts`)

- Rota pública `configuracoes` (`#/configuracoes`) liberada no início de `resolveRouteAccess` para visitantes, autenticados, estados de ingresso (`enrollment`) e acompanhamento restrito (`restrictedTracking`), isolada de `admin-configuracoes` e `preferencias` (`app/preferencias`).
- Botão `#sidebar-settings-btn` posicionado em `.sidebar-footer` fora de `[data-portal-nav]`, permanecendo fixo na base enquanto `.portal-nav` rola internamente (`flex: 1 1 auto; min-height: 0; overflow-y: auto`).
- No trilho desktop recolhido (`68px`), exibe apenas o ícone canônico `settings` com `aria-label="Configurações"` e aciona `#sidebar-rail-tooltip` por ponteiro e teclado. No mobile (`< 900px`), mantém o drawer existente e fecha o menu automaticamente ao navegar (`portal:navigationchange`).
- `mountPortalSettings()` renderiza via `patternSettings` exclusivamente a seção **Aparência**, aplicando escolhas no evento `change` sem recarregamento, botão de salvar ou requisições de rede/Core/Firestore, e preservando foco durante navegação por setas no `<fieldset>`.

### 4.4 PWA e Build Reproduzível

- `/assets/act-ui/theme-init.js` e `/assets/act-ui/portal-settings.mjs` registrados em `config/assets.json`; `/assets/act-ui/theme-init.js` adicionado a `STATIC` em `public/service-worker.js` e versionado via `?v=<sha12>` por `scripts/build.cjs`.
- HTML, APIs, `/firebase-config.json` e `/release-version.json` continuam fora do cache estático do Service Worker.

---

## 5. Saneamento de Estilos e Regressão Encontrada/Corrigida

- **Aliases e referências diretas:** todas as ocorrências ativas de `--white`, `--green-950`, `--green-800`, `--green-700`, `--green-600`, `--green-100`, `--green-050` e `--portal-row-hover` e as declarações `rgba(...)` com base fixa em `portal.css`, `design-system.css`, `portal-design.css`, `institutional-directory.css`, `member-flows.css` e folhas `public*-v2.*.css` foram substituídas conforme finalidade semântica (`--geapa-text-heading` vs `--geapa-text-primary`, `--geapa-surface-elevated` vs `--geapa-surface-card` vs `--geapa-surface-subtle` vs `--geapa-surface-brand-soft`, `--geapa-action-*-fg/bg`, `--geapa-surface-overlay`, `--geapa-surface-loading`).
- **Regressão identificada e corrigida durante validação visual:** ao adicionar `:not(.geapa-record-title):not(.geapa-icon-btn):not(.notifications-action-btn)` diretamente em `.geapa-page button` em `src/styles/portal-design.css`, a especificidade do seletor subiu de `(0, 1, 1)` para `(0, 4, 1)`, sobrepondo `.geapa-page :is(.secondary-button, .ghost-button)` `(0, 2, 0)`, `.geapa-page button.danger-button` `(0, 2, 1)` e `button:disabled` `(0, 2, 1)` (fazendo botões secundários da Home `#tela-inicio` e da galeria aparecerem com fundo verde primário no modo claro e escuro). A correção encapsulou as exclusões em `:where(:not(...))` para restaurar especificidade `(0, 1, 1)`, validada por novo build, E2E e nova inspeção visual das capturas.

---

## 6. Resultados Reais dos Testes (Executados Após as Últimas Edições)

| Comando / Suíte | Escopo | Resultado observado |
|---|---|---|
| `npm ci` | Instalação limpa de dependências na worktree | **PASS** (exit 0, 64 pacotes adicionados) |
| `npm run verify` | `tsc --noEmit`, `node scripts/build.cjs` (DEV `d8be1569da35` / 209 assets e PROD `984070625b44` / 208 assets) e `node --test tests/*.test.cjs` | **PASS** (`666` testes executados, `666` pass, `0` fail, `0` skipped) |
| `node scripts/check-reproducible.cjs` | Determinismo byte a byte do build DEV e PROD | **PASS** (`REPRODUCIBLE_BUILD_PASS`) |
| `npm run test:e2e:local` | Chromium real em `portal-settings-theme.e2e.cjs` + `pwa-upgrade.e2e.cjs` | **PASS** (`2` pass, `0` fail: `5776.9ms` e `12715.6ms`) |

Cobertura validada pelos novos testes (`tests/design-system-v2.test.cjs`, `tests/portal-settings.test.cjs` e `e2e/local/portal-settings-theme.e2e.cjs`):

- Validação independente de contraste WCAG 2.2 AA para `:root` (claro) e `:root[data-theme="dark"]` (escuro), incluindo `--geapa-action-secondary-border` no escuro, `color-scheme` e zero `--geapa-p-*` fora de `tokens.css`.
- Padrão inicial `'system'`, persistência em `geapa.ui.theme`, fallback para valor inválido e para `localStorage` indisponível, sincronização entre abas (`storage`), acompanhamento dinâmico de `matchMedia` apenas quando em `'system'`, inicialização antes do `<body>` (`readyState === 'loading'`), acesso público e autenticado/restrito a `#/configuracoes`, separação de `admin-configuracoes` e `preferencias`, preservação da preferência após simulação de logout/limpeza de sessão, zero chamadas de rede/Core/Firestore, zero violações de CSP e operação em sidebar expandida, rail `68px` com tooltip e drawer mobile (`390x844`).

---

## 7. Validação Visual, Comparativa e Checagem de Acessibilidade Renderizada

As 22 capturas comparativas em `docs/settings-v1/evidencias-set02/` distinguem explicitamente **Portal integrado** e **Fixtures/galerias compiladas**:

1. **Portal integrado (`dist/dev/index.html`, com stub local apenas para módulos ESM externos do Firebase CDN sem acesso de rede):**
   - `portal-integrado-inicio-light-desktop.png` / `portal-integrado-inicio-dark-desktop.png` (`1440x900`)
   - `portal-integrado-login-light-desktop.png` / `portal-integrado-login-dark-desktop.png` (`1440x900`)
   - `portal-integrado-configuracoes-light-desktop.png` / `portal-integrado-configuracoes-dark-desktop.png` (`1440x900`)
   - `portal-integrado-configuracoes-dark-tablet.png` (`834x1112`)
   - `portal-integrado-configuracoes-dark-mobile.png` (`390x844`)
   - `portal-integrado-sidebar-recolhida-tooltip-dark.png` (`1440x900`)
   - `portal-integrado-mobile-drawer-dark.png` (`390x844`)
2. **Fixtures e galerias compiladas sobre os estilos integrados (`tests/visual/*.html`):**
   - `fixture-ds-gallery-light.png` / `fixture-ds-gallery-dark.png` (`design-system-gallery.html` — botões primário/secundário/crítico/desabilitado, inputs, tabs, badges, callouts, empty state, skeleton, receipt, tabela e `patternSettings`)
   - `fixture-convergencia-light.png` / `fixture-convergencia-dark.png` (`convergencia-preview.html` — cabeçalho autenticado, sino de notificações, menu pessoal e formulário/modal de edição)
   - `fixture-members-light.png` / `fixture-members-dark.png`, `fixture-norms-light.png` / `fixture-norms-dark.png`, `fixture-parameters-light.png` / `fixture-parameters-dark.png`, `fixture-board-light.png` / `fixture-board-dark.png`

**Leituras computadas (`getComputedStyle`) no modo escuro após a correção de especificidade (0 erros de console da origem e 0 violações CSP):**

- `#/configuracoes` (Portal integrado, escuro): título/legenda sobre painel `13.27:1`; texto auxiliar `11.98:1`; borda do cartão selecionado `4.32:1` e não selecionado `4.43:1`; badge `Ativo` `8.63:1`; `#sidebar-settings-btn` sobre sidebar `13.48:1`.
- `#/login` (Portal integrado, escuro): texto do campo sobre fundo `13.09:1`; borda do campo sobre painel `4.43:1`; botão primário `9.19:1`.
- `design-system-gallery.html` (fixture compilado, escuro): badge `8.63:1`; texto de botão secundário `18.58:1`; borda de botão secundário sobre cartão `13.09:1` (em elementos herdados de botão de ação secundária).

> **Observação honesta sobre conformidade WCAG 2.2 AA:** a matriz automatizada de tokens e as leituras de `getComputedStyle` acima cobrem o Portal integrado acessível em modo visitante (`#/inicio`, `#/login`, `#/configuracoes`) e os fixtures compilados. Telas autenticadas dependentes de dados reais em DEV (Pessoas, Frequência e RH, Atividades, Apresentações, Parâmetros com sessão real) não foram autenticadas nesta etapa offline e deverão integrar o roteiro assistido de homologação da SET-03.

---

## 8. Limitações Remanescentes e Conflitos Potenciais

- **Harnesses visuais legados em `tests/visual/` (`members.html`, `norms.html`, `parameters.html`, `board.html`):** esses arquivos auxiliares de desenvolvimento não carregam `tokens.css` nem o shell principal e mantêm `<style>body{background:#f7f8f5}</style>` inline. Se avaliados fora do Portal integrado em modo escuro, o fundo `<body>` desses harnesses permanece claro enquanto os cartões do DS escurecem. Não afeta `dist/dev` nem `dist/prod`, onde `tokens.css` governa toda a cascata.
- **Borda de botão secundário no tema claro:** preservada em `#CBD4CE` (`1.55:1` sobre `#FFFFFF`) conforme diretriz de não alterar a identidade visual do tema claro vigente; registrada como exceção documentada em `docs/DESIGN-SYSTEM.md`.
- **Conflitos potenciais no merge futuro (SET-03):** `src/session/navigation.mjs`, `public/index.html`, `config/variants/dev/public/index.html`, `src/components/global-shell.mts` e `src/styles/*.css` são arquivos compartilhados com frentes concorrentes (ex.: `feat/privacy-my-data-3d3` observada no repositório principal); antes de abrir PR, realizar `git fetch origin` + rebase/merge controlado com `origin/main` atualizada e reexecutar toda a bateria.

---

## 9. Estado de Prontidão para SET-03

A implementação local está funcionalmente completa, reproduzível e validada nesta worktree isolada para avaliação humana em `http://127.0.0.1:4178/index.html#/configuracoes`. Próximos passos recomendados para autorização explícita na **SET-03**:

1. Revisão humana local dos modos **Claro**, **Escuro** e **Sistema** em desktop, tablet e mobile.
2. Atualização da worktree contra eventual avanço de `origin/main` e resolução de conflitos em arquivos compartilhados.
3. Definição do registro editorial em `public/changelog.json` somente no momento autorizado para publicação, seguida de PR e homologação em DEV com sessão autenticada completa.
