# GEAPA — Design System V2 — Relatório Final da Etapa 2

Este documento consolida os 14 entregáveis da **Etapa 2 — Implementação e Convergência Integral do Design System V2**, executada isoladamente na worktree `C:\GEAPA-NOVO\repos\geapa-portal-design-v2` (branch `feature/design-system-v2`).

---

## 1. Status de Reconciliação com o Hotfix Produtivo e Base Utilizada

- **`geapaufmt/geapa-portal` `main` (PR #66):** `dfec3adae77ef2e2369bf862bc6947e20b25632f` (referência produtiva `CP-PROD-20261201-HOTFIX2`).
- **`geapaufmt/geapa-core` `main` (PR #62):** `993d447307d0f870b78d92f97699959c8fb9e682` (inalterado; mantido como autoridade exclusiva de regras institucionais, autorização, contratos, CAS e políticas).
- **Reconciliação da branch `feature/design-system-v2`:** fast-forward pré-Onda executado sobre `dfec3adae77ef2e2369bf862bc6947e20b25632f` antes de qualquer alteração da Etapa 2, preservando integralmente:
  - Regularização extraordinária de apresentações históricas (`HISTORICAL_PARTIAL`, `unitRef`/`presentationRef`, `presentation-regularize`).
  - Gestão de Normas (`NORM_METADATA_UPDATE`, denominação oficial, `"Atualizar documento"`, `pendingDocumentUpdate`, custódia SHA-256, `<details class="norm-archive-section">`).
  - Eixos temáticos públicos saneados (`0aad5f9`).
  - Política opcional de foto de reunião (`POL_PHOTO_GEAPA_2026_ADMIN_V1`).
  - Marcação determinística `publishedAt: 0`.
- **Demais frentes preservadas:** worktrees e branches de `Mandatos`, `Comunicações V2`, `RH Frequência` e `Área Pública` não foram modificadas.

---

## 2. Correções Aplicadas à Especificação Preliminar

Atualizações aplicadas em `docs/design-v2/02-inventario-matriz-aderencia.md` e `docs/design-v2/03-identidade-tokens-iconografia.md`:
- **Reconciliação quantitativa da matriz:** inventário exato de **57** rotas oficiais em `src/session/navigation.mjs` (**42** implementadas + **15** placeholder) e **32** linhas na matriz (**28** unidades implementadas: `7` consistentes, `8` com sobrescritas, `5` parcialmente compartilhadas, `3` independentes, `5` legadas ativas + **4** blocos placeholder).
- **Diferenciação explícita em testes:** contagem separada de arquivos (`81` -> `82`), suítes aninhadas (`0`) e casos individuais (`508` -> `513`).
- **Tokens de foco e contraste revisados:** `--geapa-focus-ring-on-dark: #DCEBE0` (`9,47:1` sobre `#183F32`, substituindo foco `#1F6B45` sobre escuro), `--geapa-focus-ring-color: #1F6B45` sobre superfícies claras e `--geapa-border-control: #83918A` (`3,18:1` sobre `#FFFFFF`).
- **Alvos de 44px:** documentados como padrão ergonômico e de acessibilidade adotado pelo produto (sem confundir com requisito universal de todos os critérios WCAG AA).

---

## 3. Resumo da Execução das Ondas (0 a 5)

- **Pré-Onda (`e0ea3fc`):** reconciliação com `dfec3ad`, linha de base verificável e ajustes de especificação.
- **Onda 0 (`6f442b0`):** extração local da família variável **Inter** (`inter-latin-wght-normal.woff2` + `inter-latin-ext-wght-normal.woff2` + licença OFL em `public/assets/fonts/`), criação de `src/styles/tokens.css` (`@layer tokens, base, components, layout, modules;`), modularização de `design-system.mts` (`ds-icons.mts`, `ds-status.mts`, `ds-primitives.mts`, `ds-dialogs.mts`, fachada + bundling compatível em `scripts/build.cjs`), registro em `config/assets.json`, carregamento determinístico nos HTMLs DEV/PROD/`membros.html`, `manifest.json` e `service-worker.js` (`CACHE_PREFIX = 'geapa-'`, cache estático controlado).
- **Onda 1 (`0d6af6e`):** modernização do shell global (topbar `#FFFFFF`, sidebar `#183F32` recolhível em desktop com `#sidebar-collapse-toggle` persistido via `localStorage`), substituição de emojis funcionais em shell/notificações/navegação/ações por ícones SVG Lucide, ocultação determinística de `Entrar`/ações de visitante na Home para usuário autenticado e bloqueio de datas `1969`/`1970` quando `publishedAt: 0` em `notifications-bell.mts`.
- **Onda 2 (`0fedd40`):** migração para `var(--geapa-*)` em `public-v2.41010cbf44a8da05.css` (Direção A + composição editorial B), `portal-design.css` e `member-flows.css`; correção tipográfica `"Meu vínculo"`, redução de destaque visual do ID técnico `#personal-person-id` e atualização do cabeçalho de `public/membros.html`.
- **Onda 3 (`95fe714`):** atualização de `institutional-norm-updates.mts` (`publishedAt: 0` -> `"Não comprovada eletronicamente"`, nunca `1969`/`1970`), substituição de `🔒` por `icon('lock', 14)` e remoção de `style=` inline em `institutional-governance.mts`, `institutional-parameters.mts` e `board-procedures.mts`, além da tokenização integral de `institutional-directory.css` e `public-admin-v2.640e3b814ce59781.css`.
- **Onda 4 (`f77a725`):** substituição de `✓` por SVG check em `src/modules/atividades.js` e simplificação de mensagens técnicas `"view V2"` voltadas ao usuário em `src/modules/portal-v2-readonly.js`, preservando integralmente funções compartilhadas DEV/PROD e políticas opcionais de foto.
- **Onda 5 (atual):** higienização de `src/styles/portal.css` (remoção de blocos mortos e duplicações de `.vinculo-*`/`.member-registration-*` e conflitos de shell, reduzindo `portal.css` de `76.362` B para `58.086` B com `0` hexes literais), sincronização completa dos tokens em `tokens.css`, criação da suíte CI `tests/design-system-v2.test.cjs`, galeria real `tests/visual/design-system-gallery.html` + `.mjs`, documentação oficial `docs/DESIGN-SYSTEM.md` e correções apontadas na verificação visual real.

---

## 4. Arquivos Criados, Modificados e Removidos

- **Novos arquivos principais:**
  - `public/assets/fonts/inter-latin-wght-normal.woff2`, `inter-latin-ext-wght-normal.woff2`, `INTER-OFL-LICENSE.txt`
  - `src/styles/tokens.css`
  - `src/components/ds-icons.mts`, `src/components/ds-status.mts`, `src/components/ds-primitives.mts`, `src/components/ds-dialogs.mts`
  - `tests/design-system-v2.test.cjs`
  - `tests/visual/design-system-gallery.html`, `tests/visual/design-system-gallery.mjs`
  - `docs/DESIGN-SYSTEM.md`, `docs/design-v2/06-relatorio-final-etapa-2.md`
- **Arquivos modificados principais:** `package.json` (nenhuma dependência alterada), `scripts/build.cjs`, `config/assets.json`, `public/index.html`, `config/variants/dev/public/index.html`, `public/membros.html`, `public/manifest.json`, `public/service-worker.js`, todos os CSS em `src/styles/*.css`, `src/components/{design-system,global-shell,admin-navigation,record-actions,notifications-bell,institutional-norm-updates,institutional-governance,institutional-parameters,board-procedures}.mts`, `src/session/navigation.mjs`, `src/modules/{atividades,portal-v2-readonly}.js`, `tests/convergencia-sanitation.test.cjs`, `tests/visual/convergencia-preview.html`, `tests/visual/serve.cjs` e `docs/design-v2/{02,03}-*.md`.
- **Remoções:** regras CSS comprovadamente mortas, blocos duplicados (`.vinculo-*` / `.member-registration-*`) e declarações de shell/cores hardcoded em `src/styles/portal.css`; `src/styles/record-actions.css` e os demais stylesheets permanecem sem cores hexadecimais literais.

---

## 5. Mudanças Visuais e Arquitetura de Componentes & Tokens

- **`tokens.css`** centraliza `@layer`, fontes Inter locais, paleta semântica (`--geapa-brand-*`, `--geapa-surface-*`, `--geapa-text-*`, `--geapa-border-*`, `--geapa-action-*`, `--geapa-status-*`), foco claro/escuro e escala de elevação/raios/espaçamentos.
- **`design-system.mts`** permanece como API estável e fachada compatível com `window.PortalDesign` e suítes `eval`/`JSDOM`, delegando implementação interna para `ds-icons.mts`, `ds-status.mts`, `ds-primitives.mts` e `ds-dialogs.mts`.

---

## 6. Comparação Verificável Antes × Depois

| Métrica | Antes (`dfec3ad`) | Depois (Onda 5) |
|---|---:|---:|
| Arquivos de teste (`tests/*.test.cjs`) | 81 | **82** |
| Suítes aninhadas | 0 | **0** |
| Casos individuais de teste (`pass / fail / skipped`) | 508 / 0 / 0 | **513 / 0 / 0** |
| Assets compilados `dist/dev` | 154 (`2.396.546` B) | **161 (`2.628.506` B)** |
| Assets compilados `dist/prod` | 153 (`2.393.787` B) | **160 (`2.625.747` B)** |
| Bytes CSS totais compilados | `170.377` B | **`203.662` B** *(inclui `tokens.css` e novos componentes DS)* |
| `src/styles/portal.css` | `76.362` B · `99` hexes · `17` `!important` | **`58.086` B · `3.106` linhas · `0` hexes · `1` `!important` (`[hidden]`)** |
| CSS fora de `tokens.css` com cores hex literais | 8 arquivos CSS | **0 arquivos (`0` hexes literais)** |
| Emojis funcionais em UI ativa (`🔔`, `🔒`, `ⓘ`, `✓`) | Presentes em múltiplas telas | **0 ocorrências** |
| Unidades ativas da matriz convergidas (`n / 28`) | `7 / 28` consistentes (`25,0%`) | **`28 / 28` convergidas (`100,0%`) sobre tokens e padrão V2** |

---

## 7. Eliminação de Cores, Fontes e Estilos Hardcoded

Verificada automaticamente por `tests/design-system-v2.test.cjs`:
- **`0` hexes literais** em todos os 8 arquivos CSS fora de `src/styles/tokens.css` (após remoção de comentários CSS).
- **`0` variáveis `--geapa-*` indefinidas** referenciadas nos stylesheets.
- **`0` fontes externas/CDN**; fonte variável local **Inter** servida com `default-src 'self'`.
- **`0` estilos inline não autorizados** em `src/components/*.mts` e `public/*.html` (exceções estritamente listadas para `auth-loading.mts` pré-CSS e custom properties posicionais `--menu-left`/`--menu-top`).

---

## 8. Eliminação de Código Morto, Duplicidades e Sobrescritas

- Removidos seletores de prefixos sem consumidor em `portal.css`, regras duplicadas de `.vinculo-*` / `.admin-vinculo-*` / `.member-registration-*` (mantidas canonizadas em `member-flows.css`) e regras antigas de cabeçalho escuro em `portal.css`.
- Conflitos de especificidade descobertos na inspeção em navegador (fundo branco de `.nav-group[open]` sobre sidebar escura, cor de resumo em `.geapa-page-options > summary` e `.geapa-page button.danger-button` verde) foram corrigidos nos arquivos-fonte e validados após recompilação.

---

## 9. Verificação de Acessibilidade e Responsividade

- **Contraste WCAG 2.2 AA verificado por cálculo automatizado em `tokens.css`:** texto principal e secundário >= `4.5:1`, inverso sobre `#183F32` e `#1F6B45` >= `4.5:1`, terra editorial (`#6E4E33`) >= `4.5:1`, foco claro (`#1F6B45`) >= `3.0:1`, foco escuro (`#DCEBE0` sobre `#183F32` = `9.47:1`) >= `3.0:1`, bordas de campos (`#83918A`) >= `3.0:1`, pares de badges semânticos >= `4.5:1`.
- **Atributos ARIA e semântica:** SVGs decorativos marcados com `aria-hidden="true"`, botões iconográficos com `aria-label`, dialogs modais e painéis `alertdialog` PIA com foco gerenciado e fechamento via `Escape`.
- **Responsividade e zoom validados no navegador:** `1440×900` (desktop), `768×1024` (tablet), `390×844` (mobile drawer) e zoom (`Ctrl++` / `720×450`) sem overflow horizontal (`scrollWidth <= innerWidth`) e com quebra de palavras preservada em abas móveis.

---

## 10. Regressões Verificadas

- `formatNotificationDate(0)` retorna `''` (sem `1969`/`1970`); `fmtDateTime(0, 'Não comprovada eletronicamente')` em Normas nunca exibe Epoch `1969`/`1970`.
- Home autenticada oculta botões de visitante (`Entrar`, `[data-home-guest-actions]`, `.header-session`) e exibe `[data-home-member-actions]` quando acesso está ativo.
- `service-worker.js` versionado com `CACHE_PREFIX = 'geapa-'`, cacheando assets estáticos e fontes Inter locais sem interceptar HTML/API em Cache-First.
- `dist/prod` não recebe arquivos de `tests/visual/` (`GALLERY_IN_PROD = false`).

---

## 11. Resultados de Testes Automatizados e Build Reprodutível

- `npm run typecheck` (`tsc --noEmit`): **PASS**
- `npm run build` (`scripts/build.cjs`): **PASS** (`dev`: 161 assets; `prod`: 160 assets; `mode: closed-preview`, `deploy: false`)
- `npm test` (`node --test tests/*.test.cjs`): **82 arquivos, 0 suítes aninhadas, 513 casos individuais — 513 passed, 0 failed, 0 skipped**
- `node scripts/check-reproducible.cjs`: **REPRODUCIBLE_BUILD_PASS**

---

## 12. Galeria Executável e Evidências de Inspeção Visual em Navegador

- **Galeria local real:** `node tests/visual/serve.cjs` -> `http://127.0.0.1:4178/design-system-gallery.html` (importando `tokens.css`, CSS compilados e `design-system.mjs` diretamente de `dist/dev/assets/act-ui/`).
- **Previsões inspecionadas no Chromium:** `/design-system-gallery.html`, `/unified.html`, `/convergencia-preview.html`, `/norms.html` e `/navigation.html`, com `0` erros de console e `0` falhas HTTP pós-correções finais.

---

## 13. Documentação Canônica e Reaproveitamento Futuro

- Guia oficial publicado em `docs/DESIGN-SYSTEM.md`, estabelecendo obrigatoriedade de uso de `tokens.css`, `PortalDesign.icon(...)` e classes/componentes compartilhados pelas frentes paralelas (**Mandatos**, **Comunicações V2**, **RH Frequência** e futuras evoluções), proibindo tokens paralelos e cores hex literais fora de `tokens.css`.

---

## 14. Limites Preservados e Pré-Condições para Homologação em DEV

- **Limites preservados:** `geapaufmt/geapa-core` (`993d447`), `geapa-portal/main` (`dfec3ad`) e todas as worktrees paralelas permanecem intactas; nenhum dado institucional foi criado; **nenhum `git push`, merge remoto ou deploy DEV/PROD foi executado**.
- **Pré-condições para avançar à homologação coordenada em DEV:**
  1. Revisão desta branch local `feature/design-system-v2` (ou merge/reconciliação em ambiente de integração conforme estratégia das frentes paralelas).
  2. Autorização explícita do ambiente de destino (DEV), definição de manifesto/janela e plano de rollback antes de qualquer publicação em Hosting.
