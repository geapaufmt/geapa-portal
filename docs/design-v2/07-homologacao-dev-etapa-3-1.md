# GEAPA — Design System V2 — Relatório da Etapa 3.1 (Homologação Integral em DEV e Aceite Visual)

Este relatório registra a execução integral da **Etapa 3.1** para o Portal GEAPA (`geapaufmt/geapa-portal`, worktree [`C:\GEAPA-NOVO\repos\geapa-portal-design-v2`](file:///C:/GEAPA-NOVO/repos/geapa-portal-design-v2), branch `feature/design-system-v2`), com publicação controlada exclusivamente em **DEV (`geapa-convergencia-dev`)**, validação em navegador real com Auth + App Check legítimos e preparação do aceite pessoal.

> **Restrição preservada:** nenhuma alteração foi realizada em `geapaufmt/geapa-core`, nenhum deploy PROD foi executado e nenhum push, PR ou merge remoto à `main` foi realizado nesta etapa.

---

## 1. SHA Final da Candidata e Referências Oficiais

| Repositório / Referência | Branch / Tag | SHA Observado | Situação |
|---|---|---|---|
| `geapaufmt/geapa-portal` (candidata) | `feature/design-system-v2` | **`72a22bd`** *(antes do commit deste documento)* | Base `dfec3adae77ef2e2369bf862bc6947e20b25632f` (`main`, PR #66) + ajustes da Etapa 3.1 |
| `geapaufmt/geapa-portal` (`main`) | `main` / `origin/main` | `dfec3adae77ef2e2369bf862bc6947e20b25632f` | Intacta |
| `geapaufmt/geapa-core` (`main`) | `main` / `origin/main` | `993d447307d0f870b78d92f97699959c8fb9e682` | Intacta (referência `CP-PROD-20261201-HOTFIX2`) |
| Demais worktrees (`Mandatos`, `Comunicações V2`, `RH Frequência`, `Área Pública`, etc.) | Diversas | Preservadas | Sem interferência ou incorporação |

---

## 2. Versão Efetivamente Publicada em DEV (`geapa-convergencia-dev`)

- **URL oficial DEV:** `https://geapa-convergencia-dev.web.app`
- **Versão Hosting DEV publicada:** `sites/geapa-convergencia-dev/versions/ae7f8f0a6fc24b14`
- **Release Hosting DEV ativo:** `sites/geapa-convergencia-dev/channels/live/releases/1796180850365000`
- **Overlay privado DEV aplicado:** `C:\GEAPA-NOVO\verificacoes-locais\admissao-dev-20261121\overlay-dev.private.json` (`27/27` chaves de `config/private-parameters.json` compatíveis; zero segredos versionados no Git).
- **Manifesto DEV publicado:** `161` assets da aplicação (`163` arquivos totais no Hosting com `/__/firebase/init.*`), `privateOverlayApplied: true`, verificados via HTTPS/SHA-256 (`scripts/verificar-entrega-dev.cjs` → **`Hosting DEV: 161 respostas HTTP verificadas`**).
- **Core / Worker / Scheduler em DEV (inalterados e compatíveis com HOTFIX2):**
  - `geapaCommandDevPilot`: revisão `geapacommanddevpilot-00189-qal` (`100%`)
  - `geapaCommandDevPilotBoardConsequences`: revisão `geapacommanddevpilotboardconsequences-00011-kis` (`100%`)
  - Cloud Scheduler `geapa-board-extraordinary-dev`: estado **`PAUSED`** (preservado sem habilitação desnecessária).

---

## 3. Auditoria Complementar e Matriz Final de Aderência ao Design System

A arquitetura de folhas CSS passou a utilizar cascata explícita via `@layer tokens, base, components, layout, modules;` em **todos os 9 arquivos CSS** de `src/styles/`, garantindo precedência determinística validada em CI (`tests/design-system-v2.test.cjs`):
1. `tokens.css` (`@layer tokens`) — única fonte de primitivos, tokens semânticos e `@font-face` Inter local.
2. `portal.css` (`@layer base`) — estilos residuais de base higienizados (`0` hexes literais, `58.086` B).
3. `design-system.css` (`@layer components`) — shell global, componentes compartilhados, modais e painéis administrativos (`0` hexes literais).
4. Folhas de módulo (`@layer modules`): `member-flows.css`, `portal-design.css`, `public-v2.41010cbf44a8da05.css`, `public-admin-v2.640e3b814ce59781.css`, `institutional-directory.css`, `record-actions.css` (todas com `0` hexes literais).

### Separação honesta dos níveis de aderência (sobre as 28 unidades implementadas)

| Nível de convergência | Unidades abrangidas | Observação técnica |
|---|---|---|
| **Adoção plena de Tokens + Componentes + Composição DS V2** | `Shell Global`, `Navegação Modular`, `Central de Notificações`, `eixos-tematicos`, `minha-atuacao`, `admin-membros`, `perfis-permissoes`, `admin-correcoes-cadastrais`, `admin-eixos-tematicos`, `admin-ciclos-semestres / semestres / diretoria-competencias / historico-diretorias`, `institutional-*` (`norms`, `governance`, `parameters`), `admin-apresentacoes / frequencia-rh`, `Loading Local Readonly` (`skeleton`) e `Acesso Negado` (`callout`) | Utilizam `tokens.css`, API `design-system.mjs` (`header`, `card`, `badge`, `detailFacts`, `detailSection`, `openDetailDialog`, `confirmAdministrative`, `icon`, `skeleton`, `callout`) e o mesmo layout visual |
| **Adoção de Tokens + Padrão de Composição Visual (sobre DOM legado preservado)** | `inicio`, `login`, `meu-perfil`, `minha-situacao`, `ingresso`, `frequencia / minhas-apresentacoes`, `avaliacao-egresso`, `admin-atividades`, `admin-solicitacoes-vinculo`, `atividades / historico-atividades`, `painel-diretoria-v2 / pendencias-diretoria / status-v2`, `Loading Global & Toasts` | Mantêm listeners e seletores DOM exigidos por testes legados e fluxos críticos, estilizados 100% por `tokens.css`, `design-system.css`, `portal-design.css`, `member-flows.css` e `PortalDesign.icon` |
| **Implementações independentes justificadas (sobre `tokens.css`)** | Área Pública Editorial (`public-pages.mts` + `public-v2.*.css`), Editor Público (`public-admin-editor.mts` + `public-admin-v2.*.css`), Diretório Público autônomo (`membros.html`), Loader Inicial (`auth-loading.mts`) | Composição editorial mais ampla aprovada na Direção A+B, edição em abas especializadas, página estática fora da SPA e proteção pré-CSS durante restauração de sessão — todos consumindo `tokens.css` e fonte `Inter` local |

---

## 4. Situação Efetiva dos 26 Componentes Especificados

| # | Componente / Primitiva | Estado real no código | Consumidores / Notas |
|---|---|---|---|
| 1 | Cabeçalho global (`.portal-header`) | **Implementado e ativo** | `index.html`, `dev/index.html`, `global-shell.mts`, `design-system.css` (logo oficial preservado) |
| 2 | Menu lateral recolhível (`.portal-sidebar`) | **Implementado e ativo** | Desktop (`268px` ↔ `72px` com `localStorage`), mobile drawer |
| 3 | Menu de perfil (`.personal-menu`) | **Implementado e ativo** | `global-shell.mts` (teclado + Escape + avatar `G`/inicial) |
| 4 | Navegação modular em abas (`.geapa-module-tabs`) | **Implementado e ativo** | `admin-navigation.mts`, `attendance-rh.mts`, `institutional-*` |
| 5 | Central de notificações (`.notifications-menu`) | **Implementado e ativo** | `notifications-bell.mts` (sino SVG + proteção `publishedAt: 0`) |
| 6 | Diálogo prioritário normativo (`.geapa-priority-notice-modal`) | **Implementado e ativo** | `ds-dialogs.mts`, `notifications-bell.mts`, Normas (`Tomei ciência` / `Ver depois`) |
| 7 | `header()` (`.geapa-page-header`) | **Implementado e ativo** | `16` módulos `.mts` (`ds-primitives.mts`) |
| 8 | `badge()` / `statusBadge()` | **Implementado e ativo** | `24` arquivos (`ds-status.mts`, `portal-design.css`) |
| 9 | `card()` / `.geapa-record` | **Implementado e ativo** | `25` arquivos (`ds-primitives.mts`) |
| 10 | `detailFacts()` / `.geapa-detail-facts` | **Implementado e ativo** | `20` arquivos (`ds-primitives.mts`) |
| 11 | `detailSection()` / `.geapa-detail-section` | **Implementado e ativo** | `19` arquivos (`ds-primitives.mts`) |
| 12 | `openDetailDialog()` / `closeDetailDialog()` | **Implementado e ativo** | `20` arquivos (foco retornado ao gatilho em `Escape`) |
| 13 | `confirmAdministrative()` / `confirmCorrectionAction()` | **Implementado e ativo** | `ds-dialogs.mts`, `institutional-minutes.mts`, `atividades.js` |
| 14 | `actionDisclosure()` (`.geapa-record-options`) | **Implementado e ativo** | `admin-panels.mts`, `board-procedures.mts`, `portal-v2-readonly.js` |
| 15 | `filters()` / `.geapa-search-row` | **Implementado e ativo** | `7` módulos administrativos modernos e legados |
| 16 | `collectionSearch()` / `mountCollectionSearch()` | **Implementado e ativo** | `design-system.mts`, `admin-cadastro-membros.js`, `portal-v2-readonly.js` |
| 17 | `pagination()` (`.geapa-pagination`) | **Implementado e ativo** | `5` módulos (`governance-search`, `norms`, `admin-*`) |
| 18 | `metrics()` (`.geapa-metrics`) | **Implementado e ativo** | `portal-v2-readonly.js` |
| 19 | `icon()` (`.geapa-svg-icon`, 34 ícones Lucide) | **Implementado e ativo** | `7+` módulos e HTMLs (`ds-icons.mts`) |
| 20 | `callout()` (`.geapa-callout--*`) | **Implementado e ativo** | `navigation.mjs` (`renderAccessDenied`), galeria V2 |
| 21 | `emptyState()` (`.geapa-empty-state` / `.empty-state`) | **Implementado e ativo** | `11` módulos e views |
| 22 | `skeleton()` (`.geapa-skeleton-*`) | **Implementado e ativo** | `portal-v2-readonly.js` (`montarLoadingLocalReadonly`), galeria V2 |
| 23 | `receiptBox()` (`.geapa-receipt`) | **Implementado na API + galeria** | Exposto em `design-system.mjs` / `ds-primitives.mts`; fluxos específicos usam `detailFacts` + recibo próprio (ex.: pré-cadastro), sem obrigar reescrita arriscada nesta etapa |
| 24 | `timelineList()` (`.geapa-timeline` / `.public-v2-timeline`) | **Implementado e ativo** | `ds-primitives.mts`, `public-pages.mts` |
| 25 | `dataTable()` (`.geapa-table` / `.readonly-table`) | **Implementado e ativo** | `ds-primitives.mts`, `portal-v2-readonly.js` |
| 26 | Toast / Loader global / Record Actions / Editor Público / Formulários | **Implementado e ativo** | `ui.js`, `auth-loading.mts`, `record-actions.mts`, `public-admin-editor.mts`, `member-flows.css` |

---

## 5. Cobertura das 57 Rotas Oficiais (`src/session/navigation.mjs`)

Resumo exato observado em navegador real sobre `https://geapa-convergencia-dev.web.app` (e estado catalogado em `src/session/navigation.mjs`):
- **14 rotas públicas SPA + `/membros.html`:** **100% verificadas em DEV** sem autenticação (`inicio`, `sobre`, `historia`, `diretoria-publica`, `orientadores`, `membros-publicos`, `normas`, `eixos-tematicos`, `parceiros`, `equipe`, `atividades`, `processo-seletivo`, `interesse`, `login`, além de `/membros.html`).
- **7 rotas pessoais de membro (`membro_comum` sintético):** **6 verificadas ativas** (`minha-situacao`, `meu-perfil`, `frequencia`, `minhas-apresentacoes`, `minha-atuacao`, além de `inicio` autenticada sem botão `Entrar`); `avaliacao-egresso` exibiu bloqueio esperado por elegibilidade (`accessDenied`) para a conta comum; `ingresso` é rota condicional exibida apenas para conta sem vínculo ativo.
- **Rotas administrativas / diretoria (`presidencia_diretoria` com 16 rotas liberadas; `diretoria_admin_full` com 18 rotas liberadas em DEV):**
  - **Verificadas com conteúdo carregado e sem erros nesta sessão DEV:** `admin-atividades`, `admin-apresentacoes`, `admin-eixos-tematicos`, `admin-conteudo-publico`, `admin-frequencia-rh`, `institutional-norms` (incluindo detalhe de instrumento, `publishedAt: 0`, modal de metadados + retorno de foco), `institutional-governance`, `institutional-parameters`, `diretoria-competencias`, e `admin-membros` (liberada no perfil `diretoria_admin_full`).
  - **Rotas com bloqueio/denial de permissão verificado (conforme matriz Core do usuário sintético atual):** `admin-solicitacoes-vinculo`, `admin-correcoes-cadastrais`, `admin-ciclos-semestres`, `semestres`, `historico-diretorias`, `perfis-permissoes`, `painel-diretoria-v2`, `pendencias-diretoria`, `status-v2`, `consulta-providencia` (restrição exibida com `.geapa-callout` e zero vazamento).
  - **15 rotas `placeholder` catalogadas em `navigation.mjs`:** permanecem no inventário oficial para módulos futuros (`admin-chamadas` verificado com tela de bloqueio/placeholder sem quebra de layout).

---

## 6. Resultados dos Testes Automatizados e Build

- **`npm run typecheck` (`tsc --noEmit`):** **PASS**.
- **`npm test` (`node --test tests/*.test.cjs`):** **82 arquivos, 0 suítes aninhadas, 513 casos individuais — 513 pass, 0 fail, 0 skipped**.
- **`node scripts/check-reproducible.cjs`:** **`REPRODUCIBLE_BUILD_PASS`** (`dist/dev`: `161` assets, `dist/prod`: `160` assets, `mode: closed-preview`, `deploy: false`).
- **Suítes pertinentes do `geapa-core` (execução somente leitura em `C:\GEAPA-NOVO\repos\geapa-core\backend\functions-node` com Node 22):** `13` arquivos de contrato (`aceite-prod-correcoes`, `editorial-notification-readers`, `institutional-norm-management`, `institutional-norms`, `institutional-parameters-v1`, `notification-center`, `saneamento-apresentacoes-ciclo`, `admin-navigation`, `governance-discovery`, `readers-security`, `theme-extraordinary`, `extraordinary-attendance`, `pia-drafts`): **`160` casos — `158 pass, 0 fail, 2 skipped`** *(os 2 casos `# SKIP` são testes condicionais que exigem Firestore Emulator local em execução)*.

---

## 7. Evidências de Acessibilidade e Responsividade

- **Verificações automatizadas (`tests/design-system-v2.test.cjs`):** contraste calculado de `tokens.css` (texto principal `13,7:1` >= `4,5:1`, inverso sobre `#183F32` e `#1F6B45` >= `4,5:1`, foco escuro `#DCEBE0` sobre `#183F32` `9,47:1` >= `3,0:1`, foco claro `#1F6B45` >= `3,0:1`, borda de controle `#83918A` `3,18:1` >= `3,0:1`, todos os 5 pares de badges >= `4,5:1`), `0` emojis funcionais, `aria-hidden="true"` em SVGs decorativos e `aria-label` em botões iconográficos.
- **Verificações em navegador real (`https://geapa-convergencia-dev.web.app`):**
  - Viewports `1440×900` (desktop), `768×1024` (tablet) e `390×844` (mobile) + ampliação de texto `150%` e `200%`: **`0` overflow horizontal** (`scrollWidth <= innerWidth`).
  - Alvos de toque do cabeçalho/Home mobile (`touchTargetsCheck`): `5/5` controles >= `44px` (`below44: []` após correção de `.compact-button`).
  - Sidebar desktop aberta/recolhida (`268px -> 72px`) e drawer mobile (`#menu-toggle`) validados; modal de metadados de Normas (`[data-norm-action="metadata"]`) abre via mouse/teclado, fecha com `Escape` e retorna o foco exatamente ao botão disparador (`focusReturned: true`).
  - *Nota honesta de escopo:* validação manual completa com leitor de tela (NVDA/VoiceOver) em todas as 57 rotas permanece pendente de inspeção humana/aceite pessoal.

---

## 8. Atualização Real da PWA / Service Worker

Testado em perfil persistente (`chrome-profile-pwa`) previamente instalado sobre a versão DEV anterior (`cacheNames: ["geapa-m14-public-560120e5c1fbb33e"]`):
- Após publicação da candidata V2, a transição ocorreu automaticamente: **`geapa-m14-public-560120e5c1fbb33e` removido**, cache **`geapa-ds-v2-20261201` ativo**, `tokens.css` e fonte local `inter-latin-wght-normal.woff2` em cache (`hasTokensCached: true`, `hasInterCached: true`), **`0` HTML/API/dados privados em CacheStorage** (`hasHtmlOrApiCached: false`), `document.fonts` confirmou **`Inter` `100 900` `loaded`**, e campo `#email` digitado em tela de login deslogada permaneceu preservado durante o ciclo de atualização (`formInputPreservedLoggedOut: true`).

---

## 9. Comparação de Desempenho (Antes × Depois em DEV Real)

| Cenário (`https://geapa-convergencia-dev.web.app/`) | Antes (`0de6f0ac`) | Depois (`f1535f60` / V2) | Observação |
|---|---:|---:|---|
| Desktop normal — `DOMContentLoaded` / `Load` | `5.895 ms` / `5.896 ms` | **`4.884 ms` / `4.886 ms`** | Melhora de ~`1.010 ms` |
| Desktop normal — Recursos / Transferência | `143 reqs` / `427.583 B` | **`147 reqs` / `415.807 B`** | `-11.776 B` transferidos mesmo servindo `Inter` local (`4` arquivos adicionais modulares) |
| Mobile `390×844` limitado (`Fast 3G`, `150ms` RTT, `1,6 Mbps`) | `5.403 ms` / `5.405 ms` | **`5.360 ms` / `5.363 ms`** | Tempo estável (`-43 ms`) sem bloqueio de rede |

---

## 10. Correções Realizadas Durante a Homologação DEV

1. **`ff9b5ca` — Precedência CSS em `@layer` + adoção real de `skeleton()`/`callout()`:** todos os 9 CSS em `src/styles/` organizados em `@layer tokens, base, components, layout, modules;`, eliminando regras sem camada; `montarLoadingLocalReadonly` passou a usar `PortalDesign.skeleton(3)` e `renderAccessDenied` passou a usar `PortalDesign.callout(...)`.
2. **`72a22bd` — Padronização de alvos `44px` e remoção de moldura dupla em `#tela-placeholder`:** `.compact-button` em `src/styles/portal.css` ajustado de `40px` para `var(--geapa-control-min-height)` (`44px`), eliminando o botão `Entrar` de `40px` no mobile; `#tela-placeholder:has(...)` expandido em `src/styles/design-system.css` para incluir `.geapa-page-header`, `.norm-management-workspace` e `.geapa-act-workspace`.

---

## 11. Limitações ou Impedimentos Remanescentes

- **Perfis sintéticos em DEV:** as três contas testadas cobriram `visitante`, `membro_comum` e `diretoria_admin_full`/`presidencia_diretoria` (`18` rotas liberadas), porém não havia nesta sessão uma conta sintética com concessão ativa simultânea sobre `admin-solicitacoes-vinculo`, `admin-correcoes-cadastrais`, `admin-ciclos-semestres` e `perfis-permissoes`, que tiveram o fluxo de negação e bloqueio verificado, mas não a mutação interativa viva em DEV.
- **Rotas placeholder (15 rotas):** continuam intencionalmente desabilitadas até suas campanhas funcionais.
- **Conformidade WCAG 2.2 AA integral:** checada por cálculo automatizado nos tokens e por testes de teclado/zoom/foco/alvos no Chromium; auditoria humana com leitor de tela fica recomendada para o aceite pessoal.

---

## 12. Procedimento Exato de Rollback do Hosting DEV

Caso seja necessário restaurar imediatamente o Hosting DEV para o snapshot capturado antes desta campanha (`0de6f0ac2cdd2ba6`), sem afetar Core, Worker ou Firestore:

```powershell
$nodeBin = 'C:\GEAPA-NOVO\repos\geapa-core\backend\functions-node\node_modules\node-win-x64\bin\node.exe'
$firebase = 'C:\GEAPA-NOVO\repos\geapa-core\backend\functions-node\node_modules\firebase-tools\lib\bin\firebase.js'
# Clonar/publicar versão anterior via Firebase Hosting API / CLI:
# Versão de origem preservada: sites/geapa-convergencia-dev/versions/0de6f0ac2cdd2ba6
# (ou recheckout do commit dfec3adae77ef2e2369bf862bc6947e20b25632f, build --env dev --overlay <overlay-dev> e deploy --only hosting)
```
Em seguida, executar `scripts/conferir-ambiente.ps1 -Ambiente dev -Conta geapadev@gmail.com` para confirmar restauração.

---

## 13. Roteiro Breve de Aceite Pessoal

- **Link oficial DEV:** `https://geapa-convergencia-dev.web.app`
- **Galeria local de componentes:** `node tests/visual/serve.cjs` → `http://127.0.0.1:4178/design-system-gallery.html`
- **Contas sintéticas e credenciais privadas (armazenadas com segurança fora do Git):**  
  `C:\GEAPA-NOVO\verificacoes-locais\homologacao-design-v2-dev-20261201\aceite-pessoal-contas.private.json`
- **Capturas comparativas Antes × Depois:**  
  - Antes: `C:\GEAPA-NOVO\verificacoes-locais\homologacao-design-v2-dev-20261201\screenshots\before\`  
  - Depois: `C:\GEAPA-NOVO\verificacoes-locais\homologacao-design-v2-dev-20261201\screenshots\after\`
- **Sugestão de validação rápida (sem efeitos institucionais irreversíveis):**
  1. Abrir `#inicio`, `#normas`, `#eixos-tematicos` e `/membros.html` como visitante (desktop e celular).
  2. Autenticar com `diretoria_admin_full` ou `membro_comum`, confirmar ocultação de `Entrar` na Home, abrir/recolher menu lateral, abrir o sino de notificações e `#meu-vinculo`.
  3. Em `#admin/gestao-institucional/norms`, clicar em **Consultar instrumento** no `Regimento Interno`, abrir **Editar nome/descrição** para inspecionar o modal (e fechar com `Escape` sem salvar).
  4. Abrir `#admin/atividades`, `#admin/apresentacoes` e `#admin/eixos-tematicos` para conferir consistência tipográfica, tabelas, filtros e botões.

---

## 14. Plano de Consolidação no GitHub e Publicação em PROD (Pós-Aceite)

Somente após sua aprovação explícita deste aceite pessoal:
1. Enviar `feature/design-system-v2` ao GitHub (`git push origin feature/design-system-v2`), abrir PR contra `main` e reconciliar eventual hotfix superveniente em `main`.
2. Após revisão e merge do PR em `main`, preparar build privado `--env prod` a partir do SHA consolidado com `overlay-prod` oficial, capturar baseline/rollback de `portal-geapa`, publicar `--only hosting` em PROD, executar `verify:published` e registrar o checkpoint produtivo correspondente.
