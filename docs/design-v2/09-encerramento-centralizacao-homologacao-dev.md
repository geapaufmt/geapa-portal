# GEAPA — Design System V2 — Relatório de Centralização Global e Encerramento da Homologação DEV

Este documento registra a conclusão do **ajuste transversal de centralização horizontal**, a **comparação repetida de desempenho**, os **testes complementares com emuladores nativos do Core**, o **diagnóstico conclusivo de DEV** e o **parecer de prontidão para consolidação/PR/PROD**, encerrando tecnicamente a **Etapa 3.1** em `C:\GEAPA-NOVO\repos\geapa-portal-design-v2` (`feature/design-system-v2`).

> **Escopo e isolamento preservados:** nenhuma alteração em `geapaufmt/geapa-core`, `main` de `geapaufmt/geapa-portal` ou demais worktrees (`Mandatos`, `Comunicações V2`, `RH Frequência`, `Área Pública`). Nenhum `push`, PR, merge ou deploy em `PROD` foi executado.

---

## 1. Referências Finais da Candidata Publicada em DEV

| Item | Valor observado |
| :--- | :--- |
| Repositório / Branch | `geapaufmt/geapa-portal` · `feature/design-system-v2` |
| Worktree operacional | `C:\GEAPA-NOVO\repos\geapa-portal-design-v2` |
| SHA de código publicado em DEV | `6aef3492c1ffa718186244082d69edca2a6ffc69` |
| Commits do ajuste final | `a8da26f` (centralização global + margens `32/24/16px`) + `6aef349` (quebra responsiva de ações em `.geapa-page-header` no mobile) |
| Base oficial preservada | `geapa-portal` `main` (`dfec3adae77ef2e2369bf862bc6947e20b25632f`) · `geapa-core` `main` (`993d447307d0f870b78d92f97699959c8fb9e682`) |
| Ambiente DEV publicado | `geapa-convergencia-dev` (`https://geapa-convergencia-dev.web.app`) |
| Versão Firebase Hosting DEV | `sites/geapa-convergencia-dev/versions/33777d9515ff17c8` |
| Manifesto Hosting DEV | `161` respostas HTTP verificadas (`manifestSha256=6B120E003C4A618E2D4C2044ED71DC1FF1AD30C93C6B286B0C23D21238A59D2D`) |

---

## 2. Arquitetura e Evidências da Centralização Horizontal Global

### 2.1 Solução Transversal Implementada (Sem Regras por Rota)
1. **Tokens de layout (`src/styles/tokens.css`):** mantido `--geapa-container-max: 1200px` e adicionados `--geapa-container-form: 820px`, `--geapa-container-reading: 760px` e `--geapa-page-gutter: 32px`.
2. **Margens responsivas e área útil descontando a sidebar (`src/styles/design-system.css`):**
   - Desktop (`>= 900px`): `--geapa-page-gutter: 32px`, `.portal-body` com `margin-left: var(--portal-sidebar-width)` (expandida `268px`) ou `var(--geapa-sidebar-collapsed)` (recolhida `68px`) e `padding: 24px var(--geapa-page-gutter) 40px`.
   - Tablet (`600px..899px`): `--geapa-page-gutter: 24px`, `margin-left: 0`, `padding: 20px var(--geapa-page-gutter) 32px`.
   - Mobile (`< 600px`): `--geapa-page-gutter: 16px`, `margin-left: 0`, `padding: 16px var(--geapa-page-gutter) 32px`.
   - Rodapé `.portal-footer` alinhado ao mesmo recuo da sidebar e à mesma largura útil máxima (`1200px`).
   - `.geapa-page-header` ajustado com `flex-wrap: wrap` e alinhamento à esquerda de `.geapa-page-actions` abaixo de `700px` para impedir recorte de múltiplos botões no mobile.
3. **Contêiner único compartilhado e neutralização de legados (`src/styles/portal.css`, `portal-design.css`, `public-v2.*.css`, `public-admin-v2.*.css`):**
   - `.portal-shell` consolidado com `width: 100%; max-width: var(--geapa-container-max); margin-inline: auto; text-align: left;`.
   - Removidos os estrangulamentos antigos de `.view-inicio`/`.view-login` (`760px`), `.view-placeholder` (`margin: 0`), `.public-v2` (`1120px`) e paddings próprios de `#tela-public-admin` / `#tela-inicio`.
   - Todos os 7 *Page Patterns* (`.geapa-pattern-*`, incluindo `.geapa-pattern-detail`, `.geapa-pattern-form` e `.geapa-pattern-settings`) passaram a ocupar `100%` da largura útil do `.portal-shell` (`margin-inline: 0`), preservando `--geapa-container-form` (`820px`) e medidas `66ch`–`75ch` apenas internamente à esquerda, mantendo exclusivamente `#tela-acesso` como cartão focado centralizado de login (`520px`).

### 2.2 Geometria Medida no Chrome Real (`final-closure-homolog.json`)

*(Medições descontando barra de rolagem de layout via `document.documentElement.clientWidth`)*

| Viewport e estado da sidebar | Rotas verificadas | `leftGap` / `rightGap` | `delta` | `headingOffsetPx` | Overflow |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Desktop `1440×900` · Expandida (`268px`) | `Home pública`, `Sobre`, `Eixos`, `Documentos`, `Home autenticada`, `Meu vínculo`, `Meu perfil`, `Minha frequência`, `Pessoas`, `Normas`, `Parâmetros`, `Conteúdo público` (`12/12`) | `32px` / `32px` | `0px` | `0px` (onde visível) | `false` (`0/12`) |
| Desktop `1440×900` · Recolhida (`68px`) | `Home`, `Meu vínculo`, `Meu perfil`, `Frequência`, `Conteúdo público` / `Pessoas`, `Normas`, `Parâmetros` (`8/8`) | `78px`/`79px` (`1200px` c/ scroll) ou `86px`/`86px` (`1200px` sem scroll) | `0–1px` | `0px` | `false` (`0/8`) |
| Desktop `1920×1080` · Expandida (`268px`) | `Home`, `Pessoas`, `Eixos públicos` (`3/3`, `shellWidth: 1200px`) | `218px`/`219px` ou `226px`/`226px` | `0–1px` | — | `false` (`0/3`) |
| Desktop `1920×1080` · Recolhida (`68px`) | `Home`, `Pessoas`, `Eixos públicos` (`3/3`, `shellWidth: 1200px`) | `318px`/`319px` ou `326px`/`326px` | `0–1px` | — | `false` (`0/3`) |
| Tablet `768×1024` · Drawer fechado | `Home autenticada`, `Pessoas` (`2/2`) | `24px` / `24px` | `0px` | `0px` | `false` (`0/2`) |
| Mobile `390×844` · Drawer fechado/aberto | `Home autenticada`, `Pessoas` (`2/2`) | `16px` / `16px` | `0px` | `0px` | `false` (`0/2`) |
| Galeria local `1440×900` | `design-system-gallery.html` | `sidebarWidth: 268`, `mainLeft: 300` (`32px`), `overlapFree: true` | `0px` | — | `false` |

---

## 3. Comparação Final de Desempenho (Antes × Depois — Medições Repetidas)

Foram executadas **`N = 3` recargas reais completas** (`about:blank` → `load`) para `https://geapa-convergencia-dev.web.app/#/` em perfil Chrome PWA equivalente ao usado na captura de linha de base pré-V2 (`0de6f0ac`, `metrics-before.json`), tanto em Desktop (`1440×900`) quanto em Mobile com rede **Fast 3G limitada** (`150ms` RTT, `1,6 Mbps` download, `750 kbps` upload):

| Métrica (`Home pública`) | Antes (`0de6f0ac`) | Depois (`6aef349` — Mediana `N=3`) | Variação observada |
| :--- | :--- | :--- | :--- |
| Desktop · `DOMContentLoaded` | `5.895 ms` | **`4.601 ms`** *(passes: `4.574`, `6.468`, `4.601`)* | **`-1.294 ms` (`-22,0%`)** |
| Desktop · `Load` | `5.896 ms` | **`4.603 ms`** *(passes: `4.577`, `6.470`, `4.603`)* | **`-1.293 ms` (`-21,9%`)** |
| Desktop · Quantidade de requisições | `143` | **`138`** | **`-5` reqs** |
| Desktop · Volume transferido total | `427.583 B` | **`426.752 B`** | **`-831 B`** |
| Desktop · Volume decodificado total | `2.689.649 B` | **`2.860.950 B`** *(inclui fontes locais e módulos DS)* | `+171.301 B` (+6,4%) |
| Mobile Fast 3G · `DOMContentLoaded` | `5.403 ms` | **`5.273 ms`** *(passes: `5.273`, `5.184`, `7.164`)* | **`-130 ms`** |
| Mobile Fast 3G · `Load` | `5.405 ms` | **`5.276 ms`** *(passes: `5.276`, `5.187`, `7.167`)* | **`-129 ms`** |
| Mobile Fast 3G · Transferência / Reqs | `427.583 B` / `142` | **`426.752 B`** / **`138`** | `-831 B` / `-4` reqs |

### Separação Assets Estáticos × Fonte Inter × Core / Firestore × PWA
- **Assets estáticos (Hosting):** `127` recursos, **`421.266 B`** transferidos (`1.943.676 B` decodificados).
- **Fonte local `Inter`:** `1` recurso (`inter-latin-wght-normal.woff2`, `48.256 B` decodificados), **`0 B` de rede** em carregamentos recorrentes via Service Worker, `document.fonts` confirmando estado `loaded`.
- **Consultas ao Backend Core (`Cloud Run`) e Firestore na Home pública:** **`0` chamadas ao Core** e **`0` leituras extras do Firestore** na rota inicial anônima durante o benchmark repetido. Inspeção estática no diff `git diff dfec3ad..HEAD -- src/session src/modules src/components` confirmou **zero novas consultas de rede ou Firestore** adicionadas para composição visual.
- **PWA / Service Worker:** `swState: "activated"`, cache **`geapa-ds-v2-20261201`** único ativo (substituindo o cache legado `geapa-m14-public-560120e5c1fbb33e`), `hasTokensCached: true`, `hasInterCached: true` e **`hasHtmlOrApiCached: false`**.

---

## 4. Encerramento Técnico: Testes, Acessibilidade, Formulários e Diagnóstico DEV

| Frente de verificação | Escopo e comando | Resultado observado |
| :--- | :--- | :--- |
| Portal GEAPA (`geapa-portal-design-v2`) | `npm run verify` + `node scripts/check-reproducible.cjs` | **516/516 testes aprovados** (`0` falhas, `0` ignorados); `dev: 161`, `prod: 160`; **`REPRODUCIBLE_BUILD_PASS`** |
| `geapa-core` · Suite integral (sem emulador) | `npm run build && node --test ../../tests/*.test.cjs` | **41/41 aprovados** (`0` falhas) |
| `geapa-core` · 16 arquivos com **Firestore + Auth Emulators nativos** | `firebase emulators:exec --config firebase.emulator.json --only firestore,auth` (`--test-concurrency=1`, `GEAPA_PILOT_MODE=SHARED_DEV`, todos os 5 flags `GEAPA_*_EMULATOR_TEST=1`) | **189/189 casos aprovados** (`0` falhas, **`0` ignorados**), incluindo os testes concorrentes nativos de Normas, Notificações, Agenda, Frequência/RH e Procedimentos |
| Proteção de formulários e sessão | `loginInputPreserved` no Chrome + suíte `tests/*.test.cjs` | Digitação em `#/login` preservada intacta (`true`); proteção contra dupla submissão, CAS, journals e isolamento de sessão preservados |
| Acessibilidade no Chrome real | Landmarks, `44px`, zoom `200%`, drawer mobile | `landmarks`: `header`, `nav`, `main`, `footer` presentes; alvos mobile `#menu-toggle`, `#notifications-toggle`, `#personal-toggle` = `44px`; `.sidebar-toolbar` oculta no drawer; `zoom200Overflow: false` |
| Diagnóstico DEV (`Atividades` e `Apresentações`) | Rotas `#/atividades`, `#/admin/atividades`, `#/app/minhas-apresentacoes`, `#/admin/apresentacoes` | `Minhas apresentações` carregou normalmente (`Atualizado em: 02/12/2026, 09:42 (Cuiabá)`); `#/atividades` e `#/admin/atividades` refletem `PROJECTION_REBUILDING` no backend DEV (`projection-recovery.mjs`); `#/admin/apresentacoes` reflete HTTP `503 RECONCILIATION_REQUIRED` / restrição de escopo no backend DEV — **confirmado que não há regressão do Design System V2** |

---

## 5. Parecer Técnico de Prontidão para Publicação

Com a centralização horizontal transversal validada (`delta <= 1px` e `0` overflow across `1440×900`, `1920×1080`, `768×1024` e `390×844`, inclusive em estados expandido, recolhido e drawer), desempenho superior à linha de base pré-V2 (`-1.294 ms` no `DOMContentLoaded` desktop e zero chamadas adicionais ao Core), **516/516** testes do Portal e **189/189** testes do Core executados e aprovados inclusive sobre **Emuladores nativos de Firestore e Auth**, e publicação íntegra em **`geapa-convergencia-dev`** (`sites/geapa-convergencia-dev/versions/33777d9515ff17c8`, `sourceCommit: 6aef3492c1ffa718186244082d69edca2a6ffc69`), a candidata do **Design System V2** encontra-se **tecnicamente pronta** para abertura de PR contra `geapaufmt/geapa-portal:main`, revisão formal e subsequente preparação autorizada de publicação em PROD.
