# Plano de Convergência Técnica, Testes, Conflitos e Recomendação Final

**Worktree:** `C:\GEAPA-NOVO\repos\geapa-portal-design-v2`

---

## 1. Estratégia Técnica de Convergência (Sem Migração de Framework)

**Decisão arquitetural:** manter a pilha atual (**TypeScript `.mts` compilado para `.mjs` + HTML/CSS nativo + Web/ES Modules**, sem React/Vue/Tailwind).  
**Justificativa:**
1. O build atual (`scripts/build.cjs`) já é determinístico, gera manifestos com SHA-256 e passa em `check-reproducible.cjs` com zero dependências externas de runtime.
2. A segurança institucional do Portal depende de contratos DOM/CSP rigorosos (`default-src 'self'`, `auth-loading.mts`, `suspendProtectedDialogs`, `act-session.mjs`) acoplados aos 80 testes existentes; trocar de framework introduziria risco alto sem ganho visual proporcional.
3. A evolução de `src/components/design-system.mts` + centralização em 1 folha base (`src/styles/tokens.css` + `src/styles/design-system.css`) resolve 100% dos problemas visuais preservando todos os contratos do Core.

### 1.1 Ondas de Migração na Etapa 2

| Onda | Escopo | Entregas técnicas | Critério de saída |
|---|---|---|---|
| **Onda 0 — Fundação** | Tokens, fonte local `Inter`, ícones SVG e infraestrutura CSS | Criar `src/styles/tokens.css` e `src/components/icons.mts`; baixar/versionar `Inter` (`.woff2` local) em `public/assets/fonts/`; atualizar `config/assets.json`, `public/manifest.json` (`theme_color: #183F32`) e `public/service-worker.js` (cachear novas fontes/CSS e limpar caches antigos em `activate`). | `npm run verify` verde + build reproduzível. |
| **Onda 1 — Shell Global, Notificações e Diálogos** | `public/index.html`, `config/variants/dev/public/index.html`, `global-shell.mts`, `admin-navigation.mts`, `notifications-bell.mts`, `design-system.mts`, `auth-loading.mts` | Aplicar novo header leve, sidebar recolhível desktop / drawer mobile, menu de perfil, sino SVG sem `🔔`, subabas unificadas, cadeado/info SVG sem `🔒`/`ⓘ`, integração visual de `record-actions.css` aos tokens, padronização de `openDetailDialog` / `confirmAdministrative` / `openPriorityNoticeDialog`. | Zero emojis funcionais na estrutura global; navegação testada desktop + mobile. |
| **Onda 2 — Área Pública e Área Pessoal** | `public-pages.mts`, `team-directory.mts`, `axis-directory.mts`, `login.mjs`, `enrollment.mjs`, `profile.mjs`, `profile-corrections.mjs`, `institutional-tenure.mts`, `vinculo-solicitacoes.js`, `public/membros.html` | Remover `Entrar` de `#tela-inicio` quando autenticado; migrar `public-v2.*.css` para os tokens; unificar cartões públicos e de vínculo; remover duplicação `portal.css` vs `member-flows.css`; substituir `.simulation-warning` por callout semântico. | Área pública e área pessoal 100% aderentes ao DS V2. |
| **Onda 3 — Módulos Administrativos Modernos (`.mts`)** | `admin-panels.mts`, `attendance-rh.mts`, `board-*.mts`, `cycle-parameters*.mts`, `institutional-*.mts`, `people-directory.mts`, `public-admin-editor.mts`, `record-actions.mts` | Remover hexes hardcoded; migrar `public-admin-v2.*.css` e `institutional-directory.css` para tokens; unificar `actionDisclosure` (botão direto quando 1 ação); remover `🔒` restantes; integrar painel lateral de Pessoas. | Todos os módulos `.mts` consumindo apenas tokens semânticos e `icons.mts`. |
| **Onda 4 — Módulos Legados Ativos (`.js`)** | `atividades.js` (4.772 linhas), `portal-v2-readonly.js` (4.321 linhas), `admin-atividades.js`, `admin-membros.js`, `admin-cadastro-membros.js`, `admin-correcoes-cadastrais.js`, `admin-solicitacoes-vinculo.js`, `ui.js` | Substituir gradualmente renderização de filtros, cartões, tabelas, estados vazios e modais de `atividades.js` e `portal-v2-readonly.js` por helpers de `window.PortalDesign`; remover `✓` textual e textos técnicos (`views V2`, `simulation-warning`). | Nenhum módulo ativo renderizando markup fora do DS. |
| **Onda 5 — Limpeza e Convergência Final** | `src/styles/portal.css` e folhas auxiliares | Remover as ~152 classes mortas de `portal.css`, eliminar overrides `!important` temporários, consolidar CSS em `tokens.css` + `design-system.css` (+ folha pública opcional leve) e ativar testes de guarda permanentes. | `portal.css` aposentado ou reduzido ao mínimo residual zero-conflito; todos os testes passando. |

---

## 2. Estratégia de Testes e Prevenção de Regressões

1. **Preservação dos 80 testes existentes (`tests/*.test.cjs`)**:
   - Manter IDs, atributos `data-*` e contratos ARIA (`#portal-app`, `#norm-awareness-dialog`, `data-geapa-card`, `data-geapa-protect-draft`, `data-geapa-dirty`, `data-route-target`, `[role="alertdialog"]`).
   - Atualizar pontualmente as asserções literais de CSS em `tests/convergencia-sanitation.test.cjs:165` apenas na Onda 1 quando o foco do sino for migrado para token.
2. **Novos guardrails automatizados (a adicionar em `tests/design-system-guardrails.test.cjs` na Etapa 2)**:
   - Proibir novos hexadecimais literais fora de `src/styles/tokens.css`.
   - Proibir novos `!important` em CSS (permitir apenas `[hidden]`).
   - Proibir emojis funcionais (`🔔`, `🔒`, `ⓘ`, `✓`) em `src/components/`, `src/modules/`, `src/session/` e `public/index.html`.
   - Proibir atributos `style=` inline em templates HTML gerados por componentes.
   - Validar presença de `aria-label` em botões exclusivamente iconográficos e razão de contraste ≥4,5:1 entre os tokens semânticos declarados.
3. **Regressão visual local**: expandir `tests/visual/` com capturas determinísticas (desktop `1440×900` e mobile `390×844`) usando exclusivamente dados sintéticos.
4. **Gate de qualidade antes de PR:** `npm ci`, `npm run verify` (`typecheck` + `build` + `test`) e `node scripts/check-reproducible.cjs`.

---

## 3. Análise de Conflitos com Outras Frentes Ativas

| Worktree / Branch | Arquivos alterados vs `main` | Impacto / Conflito esperado com Design V2 | Recomendação de ordenação |
|---|---|---|---|
| `geapa-portal-hotfix-aceite-prod` (`fix/aceite-prod-extraordinario-normas`, `26c35ca`) | `institutional-norm-updates.mts`, `institutional-norms.mts`, `record-actions.mts`, `admin-atividades.js`, `portal-v2-readonly.js` | **Alto** se não entrar antes da Onda 3/4. Altera fluxos críticos de PROD (`APR-*` e normas). | **Integrar/rebasear na `main` ANTES de iniciar a Etapa 2** (ou rebasear `feature/design-system-v2` sobre ela). |
| `geapa-portal-comunicacoes` (`feature/central-comunicacoes-v2`, `b3996bc`) | `public/index.html`, `config/variants/dev/public/index.html`, `config/assets.json`, `navigation.mjs`, `act-session.mjs`, `member-flows.css`, novo `communications.mts` | **Alto** na Onda 0/1/2 (`index.html`, `assets.json`, `member-flows.css`). | Definir se entra antes da Etapa 2; se entrar depois, comunicar que o novo componente `communications.mts` já deve adotar tokens V2. |
| `geapa-portal-mandatos` (`feat/adequacao-regimental-mandatos`, `cd283f2`) | `board-competencies.mts`, `board-history.mts`, `board-procedures.mts`, `institutional-tenure.mts`, `design-system.css` (+6 linhas) | **Médio** na Onda 3 (`board-*.mts` e `design-system.css`). | Rebase simples se integrado antes da Onda 3. |
| `geapa-portal-area-publica`, `geapa-portal-eixos`, `geapa-portal-notificacoes` | Sem alterações pendentes divergentes relevantes além do já convergido na `main` (`fe6110c`) | **Baixo** | Preservadas sem interferência. |

---

## 4. Estimativa Fundamentada de Complexidade

| Onda | Arquivos afetados (estimativa) | LOC envolvida | Risco funcional | Complexidade |
|---|---:|---:|---|---|
| Onda 0 — Fundação (tokens, Inter, Lucide SVG, SW/manifest) | 6 arquivos | ~600 linhas novas | Baixo (aditivo) | **Baixa** |
| Onda 1 — Shell, Navegação, Notificações e Diálogos | 9 arquivos | ~1.400 linhas | Médio (testes de auth/shell/sino) | **Média** |
| Onda 2 — Área Pública e Área Pessoal | 12 arquivos | ~1.900 linhas | Médio (login, perfil, vínculo) | **Média** |
| Onda 3 — Módulos Administrativos `.mts` | 18 arquivos | ~3.200 linhas | Médio (modais protegidos PIA/normas) | **Média–Alta** |
| Onda 4 — Módulos Legados `.js` (`atividades.js` + `portal-v2-readonly.js`) | 8 arquivos | ~10.800 linhas | Alto (DOM fortemente acoplado) | **Alta** |
| Onda 5 — Limpeza de CSS morto e guardrails | 8 arquivos | Remoção ~2.000 linhas CSS | Baixo–Médio | **Baixa–Média** |

---

## 5. Comparação e Recomendação Técnica de Direção Visual

Os protótipos navegáveis apresentam três direções fiéis à identidade institucional (`#183F32`, `#1F6B45`, `#DCEBE0`, `#8A6545`, neutros claros):

1. **Direção A — Institucional Contemporânea:** equilíbrio limpo entre área pública acolhedora e gestão administrativa clara; sidebar em verde profundo `#183F32` recolhível, fundo `#F5F7F6`, superfícies brancas com bordas discretas `#E2E8E4`, tipografia `Inter` com `tabular-nums`, terra `#8A6545` pontual em tags institucionais e divisores sutis.
2. **Direção B — Acadêmica e Editorial:** estética universitária/científica com marfim `#F7F6F2`, títulos em serifa editorial refinada, sidebar clara estruturada e maior presença de linhas tipográficas e bronze/terra `#8A6545`. Brilha muito na Área Pública e Normas, mas tende a parecer menos objetiva em tabelas densas de RH/Atividades.
3. **Direção C — Tecnológica e Agrícola:** rail escura mais compacta (`#122E24`), maior densidade informacional, foco operacional rápido e destaque funcional intenso. Excelente para operadores frequentes, porém mais rígida e fria para visitantes externos e ingresso estudantil.

### Recomendação Técnica: **Direção A — Institucional Contemporânea**
- **Justificativa objetiva:**
  1. **Melhor equilíbrio entre público e gestão:** atende simultaneamente o visitante externo (apresentação acadêmica confiável da UFMT) e o membro/diretor em rotinas operacionais densas (Pessoas, Normas, Atividades, Frequência).
  2. **Maior legibilidade e conformidade WCAG 2.2 AA:** `Inter` integral em títulos, tabelas e formulários maximiza a leitura em telas pequenas e números tabulares, mantendo contraste >13:1 no texto principal e >6,4:1 nos botões primários.
  3. **Menor custo de manutenção e convergência na Etapa 2:** a estrutura de sidebar recolhível + cards limpos + tabelas responsivas acomoda todos os 26 componentes sem exceções tipográficas por módulo (como seria necessário na Direção B entre títulos públicos e tabelas administrativas).
  4. **Ponto de composição sugerido:** incorporar da Direção B apenas o respiro tipográfico ampliado no hero da Página Inicial pública, mantendo a Direção A como padrão único do sistema.
