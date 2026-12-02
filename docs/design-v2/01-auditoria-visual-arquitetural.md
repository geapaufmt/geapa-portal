# Auditoria Visual e Arquitetural — Portal GEAPA (Etapa 1)

**Worktree:** `C:\GEAPA-NOVO\repos\geapa-portal-design-v2` (`feature/design-system-v2`)  
**Base verificada:** `main` (`fe6110c`, PR #65 `integration/convergencia-20261129`)  
**Core consultado (somente leitura):** `C:\GEAPA-NOVO\repos\geapa-core` (`e588e37`, `main`, sem modificações)  
**Data da auditoria:** 2026-12-01

---

## 1. Verificação de Baseline e Checkpoint `CP-PROD-20261201`

1. A branch `main` de `geapaufmt/geapa-portal` (`fe6110c`) consolida a integração de convergência (`PR #65`, commits até `CP-B3.5` / `1961166`).
2. As correções subsequentes levantadas no aceite produtivo (`CP-PROD-20261201`, registradas em `C:\GEAPA-NOVO\Relatórios\DIAGNOSTICO-E-CORRECOES-ACEITE-PROD-20261201.md`) residem na worktree isolada `C:\GEAPA-NOVO\repos\geapa-portal-hotfix-aceite-prod` (`fix/aceite-prod-extraordinario-normas`, commit `26c35ca`, derivado de `fe6110c`), ainda **não** incorporada à `main`.
3. Todas as demais worktrees operacionais (`geapa-portal-comunicacoes`, `geapa-portal-mandatos`, `geapa-portal-area-publica`, `geapa-portal-eixos`, `geapa-portal-notificacoes`, `geapa-portal-hotfix-aceite-prod`) foram preservadas intactas e sem alterações.

---

## 2. Diagnóstico Integral de CSS e Design Tokens

O Portal possui **8 folhas de estilo** em `src/styles/` somando **169.840 bytes** (~4.340 linhas; várias minificadas em poucas linhas) e **35 definições de variáveis CSS** dispersas em 3 arquivos distintos, sem camada única de tokens.

| Arquivo em `src/styles/` | Bytes | Linhas | Vars definidas | Vars usadas | Hex únicos (ocorrências) | `!important` | Media queries | Carregamento |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| `portal.css` | 77.172 | 3.914 | 24 | 27 | 76 (113) | 17 | 6 | `/style.9ae9da92320b5588.css` em `index.html` |
| `design-system.css` | 57.235 | 301 | 11 | 14 | 71 (151) | 28 | 10 | `/assets/act-ui/design-system.css` (`index.html`, `membros.html`, injeção em `design-system.mts:198`) |
| `portal-design.css` | 13.120 | 38 | 0 | 8 | 12 (29) | 3 | 4 | `/assets/act-ui/portal-design.css` (`index.html`, `membros.html`) |
| `member-flows.css` | 6.154 | 72 | 0 | 3 | 12 (16) | 2 | 2 | `assets/act-ui/member-flows.css` (`index.html`) |
| `institutional-directory.css` | 5.785 | 13 | 0 | 1 | 8 (15) | 3 | 3 | `/assets/act-ui/institutional-directory.css` (`index.html`) |
| `record-actions.css` | 3.933 | 6 | 0 | 4 | 15 (18) | 2 | 2 | Injetado dinamicamente por `src/components/record-actions.mts:36` |
| `public-v2.41010cbf44a8da05.css` | 3.501 | 36 | 2 | 2 | 15 (19) | 0 | 1 | `assets/css/public-v2.41010cbf44a8da05.css` (`index.html`) |
| `public-admin-v2.640e3b814ce59781.css` | 2.945 | 30 | 0 | 0 | 14 (17) | 0 | 1 | `assets/css/public-admin-v2.640e3b814ce59781.css` (`index.html`) |

### 2.1 Conflitos, Sobrescritas e Fragmentação Encontrados

1. **Colisão de tokens primitivos e semânticos**:
   - `portal.css` define `--geapa-brown: #8a6a3f`, `--green-800: #18583a`, `--green-700: #1f6b45`, `--ink: #183126`, `--muted: #5f746a`, `--portal-sidebar-width: 320px`.
   - `design-system.css` redefine `--geapa-brown: #5C371A`, `--geapa-green: #167D0A`, `--geapa-ink: #030302`, `--geapa-muted: #525b50`, `--portal-sidebar-width: 280px`.
   - `public-v2.*.css` cria tokens próprios (`--public-green: #167d0a`, `--public-brown: #5c371a`).
   - `design-system.css` (linha 243) referencia `var(--text, #233c30)` e `record-actions.css` referencia `var(--color-text, #213b30)` e `var(--color-surface, #fff)` — variáveis **não declaradas em nenhum `:root`** do repositório (dependência apenas de fallback).
2. **Duplicação literal e sobrescrita entre folhas**:
   - **114 seletores** aparecem em mais de uma folha de estilo.
   - Os primeiros **46 linhas de `src/styles/member-flows.css`** (`.vinculo-solicitacoes-host`, `.vinculo-card`, `.vinculo-heading`, `.admin-vinculo-table`, etc.) são cópia literal das **linhas 28–73 de `src/styles/portal.css`**, e são novamente sobrescritos em `portal-design.css` (linha 30: `.geapa-page .vinculo-card`).
   - `.portal-header`, `.portal-sidebar`, `.portal-nav`, `.nav-group`, `.nav-button`, `.portal-frame`, `.portal-body` são definidos em `portal.css` e sobrescritos posteriormente em `design-system.css` (linhas 147–195), incluindo anulação explícita de `.portal-header.header-collapsed` (`transform: none` em `design-system.css:147`).
   - `.record-actions` e `.record-window` estão em `record-actions.css` (injetado dinamicamente ao carregar o módulo) e também em `design-system.css:15` e `portal-design.css:31`. Como `record-actions.mts` injeta `<link>` no final de `<head>`, sua ordem de cascata relativa a `design-system.css` depende do momento de execução.
   - `#tela-placeholder:has(>.geapa-admin)` e `#tela-admin-membros:has(.geapa-admin)` (e `#tela-admin-solicitacoes-vinculo:has(.geapa-admin)`) existem exclusivamente para neutralizar `background`, `border` e `box-shadow` herdados de `.situation-panel` em `portal.css`.
3. **Ordem confusa no `<head>` de `public/index.html` (linhas 13–24)**:
   - `member-flows.css` é carregado **antes** de `style.*.css` (`portal.css`), fazendo com que `portal.css` e `portal-design.css` sobrescrevam regras de `member-flows.css`.
   - `institutional-directory.css` é carregado depois de `portal-design.css`.
4. **Uso excessivo de `!important` (55 ocorrências)** e escalas incoerentes:
   - `design-system.css` acumula 28 `!important` (especialmente em `@media(max-width:700px)` para anular regras mobile antigas de `portal.css` que forçavam `button { width: 100% }`).
   - **Tipografia inconsistente**: `portal.css` declara `font-family: Arial, Helvetica, sans-serif` no `body` (e `Georgia, 'Times New Roman', serif` pontualmente), enquanto `.geapa-directory` em `portal-design.css` usa `system-ui, sans-serif`. Pesos variam arbitrariamente (`500`, `550`, `600`, `650`, `700`, `750`).
   - **Breakpoints fragmentados** sem grade única: `360px`, `380px`, `420px`, `520px`, `560px`, `599px`, `600px`, `640px`, `650px`, `700px`, `760px`, `820px`, `900px`, `1020px` (14 pontos distintos).
   - **Raios de borda e elevações inconsistentes**: raios variam entre `0`, `4px`, `6px`, `7px`, `8px`, `9px`, `10px`, `12px`, `14px`, `16px`, `18px`, `22px`, `28px`, `999px`; z-index sem escala (`0, 1, 2, 3, 4, 20, 25, 30, 40, 45, 900, 950, 960, 1000, 1200, 10020` e `2147483000` inline em `auth-loading.mts`).
5. **Estilos potencialmente mortos/obsoletos**:
   - Em `portal.css` (363 classes detectadas), **152 classes** não têm referência em código-fonte `.mts/.mjs/.js/.html/.test.cjs` ativo (ex.: estilos residuais de formulários/tabelas antigas substituídas pelos componentes `.geapa-*`, regras antigas de `.vinculo-*` duplicadas em `member-flows.css`, etc.).
   - Em `design-system.css`: classes como `header-collapsed`, `sidebar-footer`, `geapa-discard-prompt`, `geapa-options-list` têm uso nulo ou substituído por implementações posteriores (como `confirmAdministrative` com `.geapa-confirm-modal`).

---

## 3. Abrangência de `src/components/design-system.mts` e Estilos Inline

- `design-system.mts` (262 linhas) provê utilitários de escape (`esc`), ordenação/paginação (`ordered`, `pageOf`, `activeFilters`), renderização parcial (`header`, `sortField`, `filters`, `summary`, `pagination`, `badge`, `fact`, `card`, `detailFacts`, `detailSection`, `actionDisclosure`, `metrics`, `collectionSearch`, `mountCollectionSearch`, `detailHeader`), gerenciamento de diálogos e rascunhos (`openDetailDialog`, `closeDetailDialog`, `confirmAdministrative`, `suspendProtectedDialogs`, `hasOpenDialog`, `renderPriorityNoticeDialog`, `openPriorityNoticeDialog`) e rótulo de semestre (`academicSemesterLabel`).
- **Lacuna arquitetural crítica**: `design-system.mts` **não fornece** componentes compartilhados de formulário (`input`, `select`, `checkbox`, `date`, `upload`), tabela, tabs, menu lateral, toast, spinner/skeleton, receipt de operação ou histórico — cada módulo constrói HTML próprio.
- **Consumo fragmentado**:
  - Os módulos TypeScript em `src/components/` importam `./design-system.mjs` em **25 de 38 arquivos**, mas mesmo entre os consumidores há estilos/modais próprios (ex.: `record-actions.mts` usa `<dialog>` nativo + CSS próprio sem `design-system.mts`; `public-admin-editor.mts` e `public-pages.mts` usam quase apenas `esc`/`header`/`badge`; `notifications-bell.mts` usa apenas `openPriorityNoticeDialog`/`closeDetailDialog`/`esc`).
  - Os módulos legados em `src/modules/` acessam `window.PortalDesign` parcialmente (`atividades.js` com 4.772 linhas usa apenas `confirmAdministrative` e `academicSemesterLabel`; `ui.js` com 507 linhas não consome nada do DS).
- **Estilos inline no código**:
  - `src/components/auth-loading.mts:21,30`: manipula `overlay.style.zIndex = '2147483000'` diretamente.
  - `src/components/institutional-document-files.mts:17`, `board-procedures.mts:42`, `institutional-governance.mts:27,31`: manipulações pontuais de estado visual/display inline ou atributos DOM.
  - `src/components/record-actions.mts:48-49`: define `--menu-left` e `--menu-top` via `.style.setProperty` (legítimo para posicionamento dinâmico de popover, desde que padronizado).

---

## 4. Iconografia e Emojis Funcionais

Não existe biblioteca SVG unificada nem padrão de ícones no Portal. O levantamento completo identificou:

| Ocorrência | Arquivo / Linha | Uso atual | Problema |
|---|---|---|---|
| `🔔` | `public/index.html:63` e `config/variants/dev/public/index.html:63` | Botão da Central de Notificações (`#notifications-toggle`) | Renderização dependente de fonte/OS; aspecto informal |
| `🔒` | `src/components/admin-navigation.mts:16` | Botões de navegação restrita (`restricted()`) | Emoji colorido destoa da paleta institucional |
| `ⓘ` | `src/components/admin-navigation.mts:16` | Botão explicativo `.geapa-restriction-info` | Glifo Unicode pequeno com alinhamento irregular |
| `🔒` | `src/components/institutional-governance.mts:14` | Indicação de campo/ação restrita | Emoji literal |
| `🔒` | `src/components/institutional-parameters.mts:29` | Nota de permissão restrita em parâmetro | Emoji literal |
| `🔒` | `src/components/record-actions.mts:5,64` | Menu de opções restritas da atividade | Mistura glifo `›` e emoji `🔒` |
| `✓` | `src/modules/atividades.js:2038` | Confirmação de presença positiva | Glifo Unicode avulso |
| `&#9662;` / `⌄` / `×` / `•` | `navigation.mjs:528`, `index.html:77`, `design-system.mts:31,74,247` | Setas de acordeão/dropdown, botão fechar modal, avatar fallback | Sem espessura ou alinhamento padronizado |
| `<svg>` loader | `public/assets/img/geapa-loader-brain.svg` (20,5 KB) + `src/modules/ui.js:162` | Loading global | Único SVG dedicado no sistema |

**Impacto de CSP (`public/index.html:5` e `config/variants/dev/public/index.html:5`)**: a política `default-src 'self'` **não autoriza CDNs de fontes nem SVGs externos**. Portanto, tanto a fonte tipográfica (**Inter**) quanto a iconografia (**Lucide SVG**) devem ser entregues localmente (`'self'`).

---

## 5. Estrutura Global, Variantes de Ambiente, PWA e Botão "Entrar"

### 5.1 Variantes DEV vs PROD
- `public/index.html` e `config/variants/dev/public/index.html` diferem em apenas **2 linhas**:
  1. Linha 5: `Content-Security-Policy` (origens Firebase `portal-geapa` vs `geapa-convergencia-dev` e `connect-src` do executor).
  2. Linha 134: `<p class="eyebrow">Acesso</p>` (PROD) vs `<p class="eyebrow">Entrada DEV</p>` e `<h1 id="login-title">Entrar no Portal GEAPA (DEV)</h1>` (DEV).
- `config/assets.json`: **todos os 8 arquivos CSS são idênticos entre DEV e PROD**; as diferenças de ambiente concentram-se em `src/services/*` e `src/session/*` e no banner de ambiente `[data-environment-badge]` no rodapé.

### 5.2 PWA e Cache (`public/manifest.json` e `public/service-worker.js`)
- **Divergência de `theme-color`**: `public/index.html:12` e `public/membros.html:1` usam `#167D0A`, enquanto `public/manifest.json:10` declara `#1f6b45` e `background_color: #f5fbf7`.
- **Service Worker desatualizado (`public/service-worker.js`)**:
  - `STATIC` inclui apenas `/style.9ae9da92320b5588.css`, `/assets/css/public-v2.41010cbf44a8da05.css`, `/assets/css/public-admin-v2.640e3b814ce59781.css`, ícones e `geapa-loader-brain.svg`.
  - **Não lista** `/assets/act-ui/design-system.css`, `/assets/act-ui/portal-design.css`, `/assets/act-ui/member-flows.css`, `/assets/act-ui/institutional-directory.css` nem `/assets/act-ui/record-actions.css`.
  - O listener `activate` executa apenas `self.clients.claim()`, **sem limpar chaves de cache antigas** quando `CACHE` mudar — risco real na Etapa 2 ao atualizar CSS/fontes locais.

### 5.3 Investigação do Botão "Entrar" Quando Usuário Já Está Autenticado
1. No cabeçalho (`.header-session` em `public/index.html:50-60`), `src/session/navigation.mjs:550-558` executa `acoes.hidden = Boolean(sessao && sessao.autenticado);`, ocultando o botão `Entrar` do topo quando autenticado.
2. **Problema confirmado**: na seção inicial `#tela-inicio` (`public/index.html:104-112`), o bloco `.home-actions` contém `<button type="button" data-route-target="login">Entrar</button>`, `<button ... data-route-target="interesse">Tenho interesse</button>` e `<button ... data-route-target="processo-seletivo">Processo seletivo</button>` **sem qualquer ocultação ou substituição quando `sessao.autenticado === true`**.
3. Como `navigation.mjs` não altera `.home-actions` nem há regra CSS para estado autenticado no container (`.portal-frame`), um usuário já autenticado que navegue para `#/inicio` continua vendo o botão **"Entrar"** (que redireciona para a tela de login) em vez de ações coerentes com sua sessão (como *"Ir para Meu vínculo"* e *"Próximas atividades"*).

---

## 6. Simplificação da Linguagem Visual e Textual

| Categoria | Evidência no código | Proposta de simplificação (preservando significado institucional) |
|---|---|---|
| **Jargão técnico exposto** | `navigation.mjs:99-101` (`Painel da Diretoria` em `admin/painel-diretoria-v2`, `Status do Sistema V2`); `portal-v2-readonly.js:81-86,234-235` (`"Saude das views V2 que alimentam o Portal"`, `"Carregando view V2..."`); `public/index.html:150,179,203` (classe `.simulation-warning`) | Exibir ao usuário rótulos institucionais (*"Saúde das integrações do Portal"*, *"Carregando informações..."*, *"Painel da Diretoria"*); renomear gradualmente a classe `.simulation-warning` para `.geapa-callout-info` / `.geapa-lead-note` sem alterar contratos de negócio. |
| **IDs internos em destaque** | `design-system.mts:58,99` (`<small class="geapa-record-id">${esc(record.id)}</small>` no topo de todos os cards); `record-actions.mts:77,102` (`activityId` no cabeçalho) | Mover identificadores canônicos (`ATV-*`, `PES-*`, `APR-*`) para linha de metadados secundária ou seção de proveniência/detalhes (exceto onde o identificador for chave de auditoria solicitada). |
| **Estados em inglês / técnicos** | Contratos do Core trazem `DRAFT`, `OPEN`, `CLOSED`, `PENDING`, `ACTIVE`, `HISTORICAL_PARTIAL`; na maior parte já traduzidos via mapas locais, porém espalhados por dezenas de módulos (`admin-panels.mts:9,41,47`, `record-actions.mts:76`, `institutional-norm-updates.mts:68`) | Centralizar dicionário de rótulos/estados de apresentação em helper único no Design System para eliminar traduções divergentes e evitar vazamento de enum bruto em telas novas/antigas. |
| **Excesso de caixas e bordas** | `.geapa-record` + `.geapa-record-facts` + `.geapa-record-foot` + `.situation-card` + `.situation-section article` com `border-top: 3px solid brown` + `border-left: 2px solid brown` repetidos em sequência | Reduzir bordas decorativas repetitivas: usar separação por espaçamento e fundos neutros sutis; reservar filete de destaque apenas para avisos contextuais e cards prioritários. |
| **Ações principais escondidas** | `design-system.mts:31,74` esconde ações até mesmo quando há **1 única ação** dentro de `<details>Opções ⌄</details>` (`actionDisclosure`) | Quando houver 1 ação primária direta, exibi-la como botão claro e deixar `Opções` para 2+ ações secundárias. |
| **Textos explicativos repetidos/longos** | `index.html:150-154,179-182,203-205` + avisos longos em `institutional-norm-updates.mts` | Exibir resumo objetivo em 1–2 linhas e recolher notas operacionais extensas em bloco expansível (`Detalhes` / tooltip acessível). |
| **Mensagens de impedimento** | `admin-navigation.mts:15`, `record-actions.mts:5,90` misturam indisponibilidade técnica com falta de autorização em alguns fallback catches | Padronizar três estados visuais e textuais distintos: **Sem autorização** (cadeado + motivo institucional), **Inelegível pela regra/estado** (aviso informativo), **Indisponibilidade técnica** (alerta com ação *"Tentar novamente"*). |

---

## 7. Padrão de Diálogos, Acessibilidade (WCAG 2.2 AA) e Testes

### 7.1 Diálogos Existentes
Coexistem **4 mecanismos** de diálogo no Portal:
1. `PortalDesign.openDetailDialog` + `closeDetailDialog` (`design-system.mts`): trap de Tab, Escape, retorno de foco, `MutationObserver`, proteção de rascunho (`data-geapa-dirty`) e proteção durante renovação de sessão (`suspendProtectedDialogs` / `data-geapa-protect-draft`).
2. `PortalDesign.confirmAdministrative` (`design-system.mts`): `role="alertdialog"`, `inert` no modal pai, preservação de scroll.
3. `PortalDesign.openPriorityNoticeDialog` (`design-system.mts` + `notifications-bell.mts`): comunicação normativa não bloqueante (com *"Tomei ciência"* e *"Ver depois"*).
4. `<dialog>` nativo em `record-actions.mts` (`openRecordActions`, `openExceptionalWindow`, `openAttendanceAuthorization`): CSS próprio em `record-actions.css`, sem integrar com `openDetailDialog`/`dialogs` Map (embora feche em `portal:act-session-cleared` e `portal:navigationchange`).

### 7.2 Auditoria de Contraste WCAG 2.2 AA (Cálculo Exato por Luminância Relativa)
| Par de cor (texto / fundo) | Origem | Razão atual / proposta | WCAG 2.2 AA (4,5:1 normal / 3,0:1 grande) |
|---|---|---:|---|
| `#FFFFFF` sobre `#2D8A5A` (`--green-600`) | Atual (`portal.css`) | **4,29:1** | **FALHA** texto normal |
| `#167D0A` sobre `#EDF6EB` | Atual (`design-system.css`) | **4,78:1** | Passa com margem mínima |
| `#5F746A` (`--muted`) sobre `#F5FBF7` | Atual (`portal.css`) | **4,78:1** | Passa com margem mínima |
| `#167D0A` sobre `#FFFFFF` | Atual (`design-system.css`) | **5,29:1** | Passa |
| `#202A25` sobre `#FFFFFF` | Proposta V2 (`text-primary`) | **14,80:1** | **PASSA (AAA)** |
| `#202A25` sobre `#F5F7F6` | Proposta V2 (`text-primary` em canvas) | **13,75:1** | **PASSA (AAA)** |
| `#64716A` sobre `#FFFFFF` | Proposta V2 (referência inicial) | **5,11:1** | Passa (porém `4,75:1` sobre `#F5F7F6`) |
| `#525E58` sobre `#F5F7F6` | Proposta V2 (`text-secondary` refinado) | **6,29:1** | **PASSA com folga AA** |
| `#1F6B45` sobre `#FFFFFF` (e `#FFFFFF` sobre `#1F6B45`) | Proposta V2 (`brand-primary`) | **6,47:1** | **PASSA** |
| `#FFFFFF` sobre `#183F32` | Proposta V2 (`brand-deep` / sidebar) | **11,69:1** | **PASSA (AAA)** |
| `#183F32` sobre `#DCEBE0` | Proposta V2 (`badge`/`soft`) | **9,47:1** | **PASSA (AAA)** |
| `#8A6545` sobre `#FFFFFF` | Proposta V2 (`earth` referência) | **5,21:1** | Passa |
| `#6E4E33` sobre `#FFFFFF` | Proposta V2 (`earth-text` para texto pequeno) | **7,50:1** | **PASSA (AAA)** |

### 7.3 Outros Achados WCAG 2.2 AA e Responsividade
- **Foco visível**: `design-system.css` usa `outline: 3px solid #167D0A`, mas `public-admin-v2.*.css` usa `#bd841c` e `design-system.css:260` usa `#4785b6` (4 estilos de anel de foco distintos).
- **Áreas de toque**: botões de ação em notificações (`.notification-item-route` com `padding: 4px 10px` e sem `min-height: 44px`), `.geapa-restriction-info` (`min-width: 38px; min-height: 42px`), e `.geapa-linked-semesters > summary` (`min-height: 36px`) ficam **abaixo de 44×44 px** (requisito alvo/usabilidade mobile).
- **Tabela em mobile**: `.readonly-table` depende de scroll horizontal, mas tabelas de `portal-v2-readonly.js` ainda não têm adaptação para cartões/resumo empilhado em `<640px`.
- **`prefers-reduced-motion`**: parcialmente coberto, mas disperso em 4 arquivos diferentes com regras redundantes.

### 7.4 Acoplamento com os 80 Testes Automatizados (`tests/*.test.cjs`)
- **5 testes leem arquivos `.css` diretamente** e falhariam se classes ou regras literais fossem removidas sem atualização coordenada:
  1. `tests/convergencia-sanitation.test.cjs:164-167` — **assert literal** em `design-system.css`: verifica a string exata `.notifications-toggle:hover,.notifications-toggle:focus-visible{background:rgba(255,255,255,0.15);outline:2px solid #FFFFFF` e presença de `.geapa-axis-admin-toolbar`, `.geapa-axis-admin-actions`, `.geapa-axis-card--inactive`.
  2. `tests/admin-panels.test.cjs`, `tests/institutional-norm-updates.test.cjs`, `tests/notification-center.test.cjs`, `tests/portal-interaction.test.cjs` — leem CSS/HTML para verificar presença de seletores e ausência de regras proibidas.
- **54 testes consultam seletores/atributos DOM**: IDs críticos (`#portal-app`, `#tela-inicio`, `#tela-acesso`, `#tela-situacao`, `#tela-meu-perfil`, `#estado-acesso`, `#notifications-list`, `#norm-awareness-dialog`), atributos `data-*` (`data-geapa-card`, `data-geapa-primary`, `data-route-target`, `data-admin-modal-close`, `data-keep-draft`, `data-discard-draft`, `data-norm-acknowledge`, `data-norm-dismiss`, `data-geapa-protect-draft`, `data-geapa-dirty`), e classes estruturais (`modal-backdrop`, `modal-panel`, `geapa-detail-modal`, `geapa-priority-notice-modal`, `modal-open`).
- **4 testes validam textos/emojis**: `auth-loading-dom.test.cjs`, `extraordinary-attendance.test.cjs`, `pia-interactions.test.cjs`, `prod-login.test.cjs` (ex.: `#anchor` com texto `Opções`, botão `Entrar`, `[role=alertdialog]`).
