# GEAPA Portal — Design System V2

Guia oficial de identidade visual, tokens, componentes, acessibilidade e reaproveitamento obrigatório do **Portal GEAPA** (`geapaufmt/geapa-portal`).

> **Regra arquitetural:** o Design System V2 governa exclusivamente apresentação, tokens visuais, navegação, layout e padrões de interação. Regras de negócio, contratos de operação, políticas normativas, capabilities, CAS e autorização permanecem exclusivamente em `geapaufmt/geapa-core`.

---

## 1. Direção Visual Aprovada

- **Direção Principal:** **Direção A — Institucional Contemporânea**
- **Composição da Área Pública:** incorpora características editoriais da **Direção B** (largura de leitura equilibrada, ritmo tipográfico, seção hero com destaque institucional), compartilhando os **mesmos design tokens e componentes fundamentais**.
- **Identidade:** moderna, acadêmica, institucional, discreta e vinculada às Ciências Agrárias. O logotipo oficial (`icon-192.png` / `icon-512.png`) é preservado integralmente.

---

## 2. Sistema de Tokens (`src/styles/tokens.css`)

`src/styles/tokens.css` é a **única fonte autoritativa** de tokens CSS no Portal e deve ser sempre o **primeiro** stylesheet carregado em todo HTML (`index.html`, variante `dev`, `membros.html`, galerias e previews).

### 2.1 Ordem Determinística de Camadas e Folhas de Estilo

`@layer tokens, base, components, layout, modules;`

1. `/assets/act-ui/tokens.css` (`@layer tokens`)
2. `style.<hash>.css` (`src/styles/portal.css` — legado higienizado sem conflitos de shell)
3. `assets/act-ui/member-flows.css`
4. `assets/css/public-v2.<hash>.css`
5. `assets/css/public-admin-v2.<hash>.css`
6. `/assets/act-ui/design-system.css`
7. `/assets/act-ui/portal-design.css`
8. `/assets/act-ui/institutional-directory.css`

**Regra de ouro:** é proibido declarar cores hexadecimais literais em qualquer CSS fora de `src/styles/tokens.css`, validado automaticamente em CI por `tests/design-system-v2.test.cjs`.

### 2.2 Paleta Institucional Canônica

| Token semântico | Valor resolvido | Uso principal |
|---|---|---|
| `--geapa-brand-deep` | `#183F32` | Barra lateral escura, cabeçalhos editoriais públicos, acento institucional |
| `--geapa-brand-primary` | `#1F6B45` | Ações primárias, links, foco em superfícies claras, estados ativos |
| `--geapa-brand-soft` | `#DCEBE0` | Superfície suave de destaque, foco em superfícies escuras (`9.47:1` sobre `#183F32`) |
| `--geapa-brand-earth` | `#8A6545` | Acento discreto agrícola (bordas sutis e separadores) |
| `--geapa-brand-earth-text` | `#6E4E33` | Eyebrows e metadados discretos (`>= 4.5:1` sobre branco e canvas) |
| `--geapa-surface-canvas` | `#F5F7F6` | Fundo geral da aplicação |
| `--geapa-surface-card` | `#FFFFFF` | Topbar, cards, painéis e modais |
| `--geapa-text-primary` | `#202A25` | Texto principal |
| `--geapa-text-secondary` | `#525E58` | Texto secundário, subtítulos e rótulos auxiliares |
| `--geapa-border-control` | `#83918A` | Bordas de campos e controles (`3.18:1` sobre `#FFFFFF`) |
| `--geapa-focus-ring-color` | `#1F6B45` | Contorno de foco em superfícies claras |
| `--geapa-focus-ring-on-dark` | `#DCEBE0` | Contorno de foco na sidebar escura (`#183F32`) |

---

## 3. Tipografia Local e Iconografia SVG

- **Fonte Canônica:** **Inter** (variável `100..900`), hospedada localmente em `/assets/fonts/inter-latin-wght-normal.woff2` e `/assets/fonts/inter-latin-ext-wght-normal.woff2` (licença OFL em `public/assets/fonts/INTER-OFL-LICENSE.txt`). Nenhuma CDN externa é usada (CSP `default-src 'self'`).
- **Iconografia:** SVG inline em estilo Lucide exportada por `icon(name, size)` em `src/components/ds-icons.mts` (reexportada via `design-system.mjs` / `window.PortalDesign.icon`).
  - Ícones puramente decorativos recebem `aria-hidden="true" focusable="false"`.
  - Botões exclusivamente iconográficos (`#menu-toggle`, `#notifications-toggle`, `.geapa-icon-btn`) exigem `aria-label`.
  - É proibido usar emojis Unicode (`🔔`, `🔒`, `ⓘ`, `✓`) como elementos funcionais de UI.

---

## 4. Arquitetura Modular e Catálogo dos 26 Componentes

`src/components/design-system.mts` atua como fachada de compatibilidade (preservando `window.PortalDesign`), organizada internamente em submódulos por responsabilidade e empacotada de forma autossuficiente pelo `scripts/build.cjs`:

- **`ds-icons.mts`**: `icon`, biblioteca SVG canônica (28 ícones).
- **`ds-status.mts`**: `badge`, `callout`, `statusDot`, `emptyState`, `skeleton`.
- **`ds-primitives.mts`**: `header`, `pageHeader`, `sectionTabs`, `searchToolbar`, `detailFacts`, `detailSection`, `receipt`, `timeline`, `table`, `card`, `statTile`.
- **`ds-dialogs.mts`**: `openDetailDialog`, `closeDetailDialog`, `confirmAction`, `confirmCorrectionAction`, `PROTECTED_CONTEXT_DIALOGS`, além de utilitários de escape, formatação e busca local (`esc`, `textMatches`, `mountCollectionSearch`).
- **Componentes de Shell e Domínio integrados ao CSS V2**: Topbar (`.portal-header`), Sidebar recolhível (`.portal-sidebar` + `#sidebar-collapse-toggle`), Drawer mobile, Menu de perfil (`.personal-menu`), Notificações (`.notifications-menu`), Banner/Modal prioritário (`.geapa-priority-notice-modal`), Ações de registro (`record-actions`), Navegação modular (`.geapa-module-tabs`), Área Pública Editorial (`.public-v2-*`), Paginação e Formulários.

---

## 5. Acessibilidade, Responsividade e PWA

- **WCAG 2.2 AA:** todos os pares texto/fundo respeitam mínimo `4.5:1`; foco visível claro/escuro e bordas de controle respeitam mínimo `3.0:1`, verificados automaticamente por `tests/design-system-v2.test.cjs`.
- **Padrão Ergonômico do Produto:** alvos interativos principais e controles de formulário adotam `min-height: 44px` / `min-width: 44px` (`--geapa-control-min-height`).
- **Movimento Reduzido:** `@media (prefers-reduced-motion: reduce)` desativa transições e animações não essenciais.
- **PWA / Service Worker (`public/service-worker.js`):** prefixo `CACHE_PREFIX = 'geapa-'`, cache estático somente para tokens, CSS, fontes Inter locais e ícones; `index.html` e chamadas de API nunca são cacheados via Cache-First.

---

## 6. Modelos de Composição, Navegação Lateral e Políticas de UX (Etapa 3.1)

### 6.1 Navegação Lateral Expandida, Trilho de 68px, Submenu Flutuante e Drawer Mobile
- **Desktop expandido (`>= 900px`):** barra lateral permanentemente encaixada (`256px`), com grupos `<details class="nav-group">` claramente demarcados e grupo ativo indicado por `.nav-group.has-active`.
- **Trilho recolhido (`68px`, `.sidebar-collapsed`):** controlado por `--geapa-sidebar-collapsed: 68px`, exibindo exclusivamente os ícones SVG canônicos (`44px × 44px`). Ao acionar um grupo no trilho, o componente `#sidebar-flyout` abre um submenu flutuante acessível (`role="menu"`, navegação por `ArrowUp`, `ArrowDown`, `Home`, `End`, `Escape` com retorno de foco e fechamento automático em clique externo ou troca de rota); botões de grupo e links exibem tooltip acessível (`#sidebar-rail-tooltip`) no foco/hover.
- **Mobile (`< 900px`):** `.portal-sidebar` opera em drawer deslizante acionado por `#menu-toggle`, ocultando `.sidebar-toolbar` e mantendo o drawer completo legível independente do estado recolhido salvo no desktop.
- **Canvas aberto e centralização horizontal global (`#F5F7F6`):** toda a área útil (`.portal-body` descontando a largura ativa da sidebar no desktop, ou `100%` com drawer fechado em tablet/mobile) envolve um único contêiner compartilhado (`.portal-shell`, `max-width: var(--geapa-container-max)` = `1200px`, `margin-inline: auto`), garantindo a mesma origem horizontal esquerda e limites externos em páginas públicas, pessoais e administrativas (exceto o cartão focado de login `#tela-acesso`).
- **Margens laterais responsivas (`--geapa-page-gutter`):** `32px` em desktop (`>= 900px`), `24px` em tablet (`600px..899px`) e `16px` em mobile (`< 600px`), mantendo centralização simétrica automática quando a barra lateral expande (`268px`), recolhe (`68px`) ou fecha em drawer.
- **Alinhamento interno à esquerda:** todos os *Page Patterns* (`.geapa-pattern-*`) ocupam `100%` do contêiner compartilhado (`margin-inline: 0`) com textos, títulos, abas e listas alinhados à esquerda; larguras menores de legibilidade (`--geapa-container-form`: `820px`, `66ch`–`75ch` em prosa) são aplicadas internamente sem deslocar o cabeçalho nem centralizar a página em outra largura. Em rotas públicas sem sessão autenticada (`data-route-public="true"`), avisos de login (`#estado-acesso` em estado `BLOCKED`) permanecem silenciosos no estado, sem banners intrusivos na Home pública.

### 6.2 Os 7 Page Patterns Compartilhados (`src/components/ds-primitives.mts`)
1. `patternList`: listagens administrativas e públicas (cabeçalho com ação primária direta, `.geapa-list-toolbar-box`, contagem, grade `.geapa-record-grid` e `pagination`).
2. `patternDetail`: inspeção de registro em página ou modal com lead, fatos, ações delimitadas e `techDetails`.
3. `patternForm`: fluxos de edição com superfície limpa de leitura (`max-width: 820px`).
4. `patternDashboard`: painéis pessoais (`Member Home`, `Minha frequência`) com `.geapa-kpi-strip`, checklists `.geapa-checklist` e tabelas compactas `.geapa-table`.
5. `patternLibrary`: bibliotecas documentais (`Normas e documentos`, `Eixos temáticos`, `Perfis e permissões`) com foco nos instrumentos vigentes e arquivos/históricos recolhidos.
6. `patternSettings`: listas compactas `.geapa-settings-list` / `.geapa-setting-row` para parâmetros operacionais.
7. `patternEditorial`: Home pública com hero institucional, cartão de identidade lateral com logotipo oficial e pilares editoriais usando os mesmos tokens da Direção A.

### 6.3 Mapeamento Semântico (`statusToneFor`), Datas em `pt-BR` e Divulgação Progressiva
- **`statusToneFor(value, domain)`:** centraliza a correspondência de estados por domínio (`completed` verde para ativo/vigente/deferido; `pending` âmbar para cadastro incompleto/em análise/pendente/vago; `neutral` cinza para egressos/desligados/`Sem ocupante informado`/opcional; `unavailable` vermelho apenas para erros/revogados/bloqueios).
- **`formatDatePtBr` e `formatDateTimePtBr`:** todo campo exibido em tela (incluindo `Atualizado em:`, vigências, históricos e detalhamentos) formata datas civis como `dd/mm/aaaa` e carimbos no fuso `America/Cuiaba`, vedando ISO 8601 cru em interfaces de usuário.
- **`techDetails`:** IDs internos (`PES-*`, `ID do modelo`, UUIDs) e hashes SHA-256 são exibidos de forma secundária (`.geapa-record-subid`) ou dentro de `<details class="geapa-tech-details">`.

---

## 7. Regras Obrigatórias para Frentes Futuras

As frentes paralelas (**Mandatos**, **Comunicações V2**, **RH Frequência** e futuras extensões) **DEVEM**:

1. Utilizar exclusivamente classes, Page Patterns (`patternList`, `patternDetail`, `patternForm`, `patternDashboard`, `patternLibrary`, `patternSettings`, `patternEditorial`) e helpers do Design System V2 (`tokens.css`, `design-system.mjs`, `design-system.css`, `portal-design.css`) — **sem** criar tokens paralelos, **sem** hexes literais fora de `tokens.css` e **sem** arquivos CSS paralelos para botões/cards/modais.
2. Utilizar `PortalDesign.icon(...)` para qualquer nova iconografia e `statusToneFor` + `formatDatePtBr` / `formatDateTimePtBr` para estados e datas.
3. Respeitar os guardrails verificáveis executando `npm run verify` e `node scripts/check-reproducible.cjs` antes de qualquer PR.
4. Consultar a galeria viva executando `node tests/visual/serve.cjs` e abrindo `http://127.0.0.1:4178/design-system-gallery.html`.
5. Consultar a arquitetura de cache, versionamento por hash, atualização automática da PWA e comportamento acessível da sidebar em [PWA-CACHE-UPDATE.md](PWA-CACHE-UPDATE.md).

---

## 8. Sistema Multi-Tema (Claro, Escuro e Sistema) e Política de Tokens Semânticos

### 8.1 Arquitetura Multi-Tema (`src/styles/tokens.css`)
- **Fonte única e determinística:** todos os temas compartilham as mesmas folhas de estilo em camadas (`@layer tokens, base, components, layout, modules`) sem duplicação de CSS por tema e sem filtros artificiais de inversão.
- **Seletores e `color-scheme`:** `:root` define o tema Claro vigente (`color-scheme: light`) e `:root[data-theme="dark"]` sobrescreve exclusivamente os tokens semânticos da variante escura da Direção A (`color-scheme: dark`), permitindo adaptação correta de controles nativos, barras de rolagem e seletores do navegador.
- **Vedação de primitivos fora de `tokens.css`:** tokens primitivos `--geapa-p-*` existem apenas em `src/styles/tokens.css` (guardrail automatizado em `tests/design-system-v2.test.cjs`). Componentes e módulos CSS devem consumir **apenas tokens semânticos** adequados à sua finalidade (`--geapa-surface-card`, `--geapa-surface-elevated`, `--geapa-surface-subtle`, `--geapa-surface-brand-soft`, `--geapa-text-heading`, `--geapa-text-link`, `--geapa-border-accent`, `--geapa-action-*-bg/fg/border`, `--geapa-surface-logo-badge`, `--geapa-surface-loader-well`).
- **Saneamento de premissas claras:** novos estilos nunca devem assumir fundo claro implícito, usar `rgba(...)` com base fixa clara/escura para superfícies ou referenciar os aliases removidos (`--white`, `--green-950`, `--green-800`, `--green-700`, `--green-600`, `--green-100`, `--green-050`, `--portal-row-hover`).

### 8.2 Inicialização Antecipada e Preferências Locais (`geapa.ui.theme`)
- **Bootstrap síncrono CSP-safe:** `src/session/theme-init.js` (`/assets/act-ui/theme-init.js`) é carregado de forma síncrona no `<head>` antes de `tokens.css` em `public/index.html`, `config/variants/dev/public/index.html` e `public/membros.html`, sem relaxar a CSP para `'unsafe-inline'`.
- **Contrato de preferência:** utiliza exclusivamente `localStorage['geapa.ui.theme']` com valores `'light' | 'dark' | 'system'` (padrão `'system'`), aplicando `data-theme`, `data-theme-pref` em `<html>` e sincronizando `<meta name="theme-color">` (`#183F32` no claro, `#112A22` no escuro).
- **Resiliência e sincronização:** trata com segurança valores inválidos e falhas de acesso ao `localStorage` (fallback para `'system'`), acompanha alterações do sistema operacional (`matchMedia('(prefers-color-scheme: dark)')`) quando em `'system'` e sincroniza abas na mesma origem via evento `storage`.
- **Política de isolamento (zero backend):** preferências locais de aparência pertencem exclusivamente ao navegador, não exigem autenticação, são preservadas entre login/logout/troca de conta e **nunca** geram leituras ou escritas no Core ou no Firestore.

### 8.3 Navegação, Página Configurações e Componentes Reutilizáveis
- **Acesso único na barra lateral:** `#sidebar-settings-btn` em `.sidebar-footer` (fora de `[data-portal-nav]`) aponta para a rota pública `#/configuracoes` (`src/components/portal-settings.mts`), acessível a visitantes e autenticados na barra expandida, no trilho de `68px` (com tooltip acessível `#sidebar-rail-tooltip`) e no drawer mobile. Não duplicar o controle no menu pessoal nem no cabeçalho.
- **Uso por futuros componentes:** todo componente ou Page Pattern (`patternSettings` e demais) deve declarar suas cores via tokens semânticos, manter indicadores não dependentes apenas de cor (ex.: ícone + rótulo textual) e validar os dois temas.

### 8.4 Testes Multi-Tema e Exceções Justificadas
- **Validação independente de temas:** `tests/design-system-v2.test.cjs` extrai `:root` e `:root[data-theme="dark"]` em mapas independentes e valida contraste WCAG 2.2 AA separadamente em Claro e Escuro, além de verificar ausência de hexes literais, ausência de `--geapa-p-*` fora de `tokens.css`, ordem de carregamento de `theme-init.js` e presença no Service Worker.
- **Suite funcional e E2E:** `tests/portal-settings.test.cjs` e `e2e/local/portal-settings-theme.e2e.cjs` verificam os 3 modos, fallback de armazenamento, sincronização entre abas, `matchMedia`, inicialização pré-render, sidebar expandida/recolhida/mobile, preservação pós-logout e ausência de requisições de rede.
- **Exceções, limitações preexistentes e escopo documentado:**
  - *Limitação preexistente no tema claro (borda de botão secundário):* `--geapa-action-secondary-border` permanece em `--geapa-p-neutral-300` (`#CBD4CE`, contraste `1.55:1` sobre `#FFFFFF`) no tema claro para preservar integralmente a identidade visual da baseline anterior sem regressão não autorizada. Embora o controle conte com contraste de rótulo, preenchimento e foco (`#183F32`), o registro desta limitação não atesta conformidade automática com WCAG 1.4.11 para essa borda isolada no claro; no tema escuro, o defeito identificado foi corrigido para `--geapa-p-neutral-450` (`#73887D`, `3.91:1` em cartão / `3.34:1` em superfície elevada).
  - *Logotipo e loader SVG:* o logotipo institucional (`icon-192.png`) e o loader vetorial (`geapa-loader-brain.svg`) não têm cores alteradas; no modo escuro recebem apenas moldura/base sutil (`--geapa-surface-logo-badge`, `--geapa-surface-loader-well`) para preservar legibilidade.
  - *Escopo de conformidade:* a validação matemática de tokens não substitui a verificação de componentes renderizados e fluxos operacionais completos com dados reais.
