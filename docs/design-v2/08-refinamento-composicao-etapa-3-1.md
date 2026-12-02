# GEAPA — Design System V2 — Etapa 3.1: Relatório Consolidado do Refinamento Integral de Composição e UX

## 1. Contexto e Referências Oficiais

Após a avaliação visual inicial da candidata publicada na Etapa 3.1 em ambiente DEV, identificou-se que a modernização anterior havia atuado sobretudo na camada estilística e cromática, mantendo parte relevante da organização estrutural preexistente das telas. Conforme autorização do responsável, executou-se nesta fase o refinamento integral de composição, hierarquia de informação, navegação, modelos de página (*Page Patterns*), semântica visual de estados e divulgação progressiva de metadados técnicos, mantendo integralmente o escopo de frontend e a autoridade exclusiva do Core sobre regras institucionais, contratos e segurança.

| Referência | Valor observado | Observação |
| :--- | :--- | :--- |
| Worktree operacional | `C:\GEAPA-NOVO\repos\geapa-portal-design-v2` | Isolada; única worktree editada |
| Branch de trabalho | `feature/design-system-v2` | Sem push, PR ou merge em `main` |
| `geapa-portal` `main` | `dfec3adae77ef2e2369bf862bc6947e20b25632f` | Base oficial preservada |
| `geapa-core` `main` | `993d447307d0f870b78d92f97699959c8fb9e682` | Somente leitura; inalterado |
| HEAD documental anterior (Etapa 3.1) | `3feb6456a8b1b01b062ddd5eb84f9d6c7d806ca1` | Marco de entrada do refinamento |
| Release Hosting DEV anterior | `ae7f8f0a6fc24b14` | Substituída pela candidata final |
| Commit da Frente 1 | `a54d76b8bc7ec7d378bf39d1a4934db43c6eb2fd` | Shell global, rail `68px`, `#sidebar-flyout`, perfil e abas |
| Commit da Frente 2 | `e92093caccec8f85a43095cd6697dbe818f5aa2e` | 7 *Page Patterns*, canvas `#F5F7F6` e helpers semânticos `pt-BR` |
| Commit da Frente 3 | `200e70742f479647d6348134fad51e8e24cd2826` | Área Pública editorial, Home autenticada e Área Pessoal |
| Commit da Frente 4 | `4498a736e72704df2cae790ffb714241794ca0ab` | Composição e UX dos módulos administrativos |
| Commit da Frente 5 | `27d0cd02eb872c2fda067db528bb0597805a7688` | Galeria viva, `docs/DESIGN-SYSTEM.md` e testes de regressão |
| Correção de foco programático inicial | `49cc9975bf3a706dbc37b8b8516282451b9bd63f` | Supressão de contorno inicial em títulos `#portal-app :is(h1, h2)[tabindex="-1"]` |
| Polimento visual final | `3a124045c59cfa05e6a65a4d8ab1d9f183a8c2ff` | Exclusão mútua Home pública/autenticada, `.institutional-tabs :is(a, button)` e galeria local |

---

## 2. Diagnóstico Comparativo (Antes × Depois)

| Dimensão | Antes do refinamento | Depois do refinamento |
| :--- | :--- | :--- |
| Superfície e contêineres | Cartões aninhados em caixas brancas sobre fundo pouco diferenciado; dupla borda em painéis e formulários | Canvas global aberto `#F5F7F6` com cartões discretos em `#FFFFFF`, bordas suaves e eliminação de caixas duplas |
| Navegação lateral | Recolhimento sem submenu flutuante estruturado e toolbar visível no drawer mobile | Rail de `68px` com `#sidebar-flyout` acessível (`role="menu"` + teclado), `#sidebar-rail-tooltip` e `.sidebar-toolbar` oculta abaixo de `900px` |
| Home e Área Pública | Composição pública e autenticada sobrepostas/similares; banner `#estado-acesso` visível para visitantes | Hero editorial (`patternEditorial`) exclusivo do visitante/público e `#member-home-dashboard` exclusivo de membros autenticados, sem vazamento entre modos |
| Área Pessoal | `Meu vínculo` com bloco duplicado; `Meu perfil` em wrapper único rígido; `Minha frequência` em lista extensa de cartões | Seções `.geapa-profile-sections`/`.geapa-profile-card`, tabela compacta `.geapa-frequency-table`, checklist `.geapa-checklist` com CTA promovido em Apresentações |
| Semântica de estados e datas | Timestamps ISO crus visíveis em resumos e atualizações; tonalidades genéricas para estados distintos | `formatDatePtBr` / `formatDateTimePtBr` (Cuiabá `-04:00`), eliminação de ISO cru visível e política `statusToneFor` diferenciada |
| Metadados técnicos | SHA-256, códigos internos e referências de custódia expostos no corpo principal | Divulgação progressiva via `techDetails` (`<details class="geapa-tech-details">`) |

---

## 3. Arquitetura de Navegação e Shell Global

As alterações estruturais de navegação concentraram-se em `src/styles/design-system.css`, `src/components/global-shell.mts`, `src/styles/institutional-directory.css` e `public/index.html` (`config/variants/dev/public/index.html` sincronizado):

- **Sidebar expandida (`268px`) e rail recolhido (`68px`):** transição consistente no desktop com preservação de ícones Lucide SVG e rótulos claros em alto contraste sobre verde profundo (`#183F32`).
- **Submenu flutuante (`#sidebar-flyout`) e tooltip de rail (`#sidebar-rail-tooltip`):** abertura por clique no grupo quando recolhido, navegação por teclado (`ArrowUp`, `ArrowDown`, `Home`, `End`, `Escape`), papel ARIA `role="menu"` e restauração de foco.
- **Drawer mobile (`< 900px`):** ocultação automática de `.sidebar-toolbar` dentro da gaveta móvel, preservando área útil e fechamento por backdrop `[data-close-sidebar]`.
- **Menu pessoal (`#personal-panel`):** reorganização de cabeçalho identitário (`#usuario-contexto` + `#personal-status`), links da área pessoal (`#personal-links`) e ações de sessão (`#atualizar-acesso`, `#sair`) com ícones alinhados e altura mínima tátil (`44px`).
- **Abas institucionais (`.institutional-tabs`):** padrão neutro para abas inativas e verde institucional (`--geapa-brand-primary` / `--geapa-p-green-50`) para a aba ativa (`[aria-current="page"]` e `[aria-selected="true"]`), incluindo suporte uniforme a `.institutional-tabs :is(a, button)` para subabas interativas como `GEAPA` / `Portal`, sem emprego da cor terra/marrom em abas.
- **Ocultação de `#estado-acesso` em rotas públicas:** visitantes na rota pública permanecem com `dataset.state === 'BLOCKED'` no DOM, porém sem exibir faixa de erro intrusiva antes de autenticação.

---

## 4. Catálogo dos 7 Page Patterns e Canvas Global Aberto

O sistema de composição em `src/components/ds-primitives.mts` (compilado para `ds-primitives.mjs`) e `src/styles/design-system.css` consolidou sete modelos padronizados sobre o canvas `#F5F7F6`:

| Padrão (`class` / helper) | Finalidade e estrutura | Principais consumidores |
| :--- | :--- | :--- |
| `patternList` (`.geapa-pattern-list`) | Cabeçalho de módulo, barra de filtros (`.geapa-list-toolbar-box`), contador de consulta e lista tabular ou em cartões enxutos | Pessoas, Solicitações, Correções, Normas, Diretoria, Histórico, Atividades, Eixos |
| `patternDetail` (`.geapa-pattern-detail`) | Resumo factual (`detailFacts`), seções ordenadas (`detailSection`) e bloco técnico retrátil (`techDetails`) | Detalhes de registro, atas, parâmetros, histórico e documentos públicos |
| `patternForm` (`.geapa-pattern-form`) | Agrupamento lógico de campos com rótulos explícitos, feedback inline acessível e ações hierarquizadas | Edição cadastral, fluxos modais administrativos, formulários de solicitação |
| `patternDashboard` (`.geapa-pattern-dashboard`) | Painel de KPIs em grade (`3–4` colunas responsivas), resumo de situação e atalhos contextuais | `#member-home-dashboard` (Home autenticada) e `Minha frequência` |
| `patternLibrary` (`.geapa-pattern-library`) | Organização de acervo documental, metadados editoriais, chips de eixos/palavras-chave e PDF | `Documentos e normas` (público), `Eixos temáticos` e `Acervo` |
| `patternSettings` (`.geapa-pattern-settings`) | Subabas neutras/verdes + barra de filtros + `.geapa-settings-list` com linhas compactas `.geapa-setting-row` | `Parâmetros operacionais` (`GEAPA` e `Portal`) |
| `patternEditorial` (`.geapa-pattern-editorial`) | Hero editorial assimétrico (`Direção A + B`) com fatos institucionais e grade de entrada pública | Home pública (`[data-public-home-showcase]`) e páginas públicas institucionais |

Eliminou-se o duplo encapsulamento visual em que módulos renderizavam um cartão externo envolvente antes de exibir seus próprios cartões ou tabelas.

---

## 5. Política Semântica, Datas `pt-BR` e Divulgação Progressiva

Para assegurar legibilidade uniforme e rigor institucional em toda a interface:

- **`statusToneFor(label, context)`:** centraliza a semântica de badges (`completed` verde, `pending` âmbar, `blocked` vermelho suave, `neutral` neutro). Entre os refinamentos críticos aplicados:
  - `Cadastro incompleto` em `Meu perfil` -> tom âmbar (`pending`).
  - `Sem ocupante informado` em `board-competencies.mts` (contexto `'board'`) -> tom neutro (`neutral`), distinguindo-se explicitamente de `Vago` -> âmbar (`pending`).
- **Formatação temporal em `pt-BR`:** `formatDatePtBr` (`DD/MM/AAAA`) e `formatDateTimePtBr` (`DD/MM/AAAA, HH:mm (Cuiabá)`) em `ds-primitives.mts` e `formatarDataPtBr` / `formatarDataHoraPtBr` em `src/modules/portal-v2-readonly.js`. Corrigiu-se a exibição de ISO bruto em `Atualizado em:` (`montarResumo`, `montarResumoFrequencia` e `formatarValor`), passando a exibir formato humanizado como `Atualizado em: 02/12/2026, 08:46 (Cuiabá)`.
- **Divulgação progressiva (`techDetails(summaryLabel, items, extraHtml)`):** hashes SHA-256, identificadores técnicos de parâmetro, IDs de operação e informações de custódia passaram a residir em `<details class="geapa-tech-details">`, mantendo o texto principal objetivo sem remover rastreabilidade para auditoria.

---

## 6. Matriz de Convergência — Área Pública e Área Pessoal

| Superfície / Módulo | Arquivo(s) principais | Refinamento estrutural implementado |
| :--- | :--- | :--- |
| Home Pública | `public/index.html`, `config/variants/dev/public/index.html`, `src/styles/design-system.css` | Hero editorial institucional em 2 colunas (`patternEditorial`), atalhos públicos, ocultação de `#estado-acesso` para visitantes e exclusão mútua via CSS com `#member-home-dashboard` |
| Home Autenticada | `src/components/global-shell.mts`, `src/styles/design-system.css` | Painel `#member-home-dashboard` (`patternDashboard`) com cards KPI, atalhos pessoais e atalhos administrativos autorizados, ocultando `#home-editorial-content` |
| Documentos Públicos | `src/components/public-pages.mts` | Lista normativa com `statusBadge`, datas `formatDatePtBr` e metadados `data-document-sha256` recolhidos em `<details class="geapa-tech-details">` |
| Meu Vínculo | `src/session/app.mjs`, `src/components/institutional-tenure.mts` | Badges semânticos de vínculo, datas em `pt-BR` e remoção do cartão redundante de vínculo atual |
| Meu Perfil | `src/session/profile.mjs`, `config/variants/dev/src/session/profile.mjs` | Remoção do wrapper externo duplo, seções em `.geapa-profile-sections` / `.geapa-profile-card` e badge âmbar `pending` quando incompleto |
| Minha Frequência | `src/modules/portal-v2-readonly.js` | Adoção de `.geapa-pattern-dashboard` e tabela compacta `.geapa-frequency-table`, preservando contadores (`<dd>0</dd>`, `<dd>2</dd>`, `<dd>75%</dd>`, `Abonadas`, `Faltas liquidas`) e timestamp formatado |
| Minhas Apresentações | `src/modules/portal-v2-readonly.js` | Checklist estruturado (`.geapa-checklist`), promoção do CTA primário de regularização e agrupamento de ações secundárias em `Opções` |

---

## 7. Matriz de Convergência — Módulos Administrativos

| Módulo Administrativo | Arquivo(s) atualizados | Padrão / Composição aplicada |
| :--- | :--- | :--- |
| Diretório de Pessoas | `src/components/people-directory.mts`, `admin-membros.js` | `patternList` + filtros em `.geapa-list-toolbar-box` + hierarquia tabular/lista enxuta |
| Correções Cadastrais e Solicitações | `admin-correcoes-cadastrais.js`, `admin-solicitacoes-vinculo.js` | `patternList` + badges semânticos + `formatarDataHoraPtBr` + ações claras |
| Perfis e Permissões | `src/components/access-catalog.mts` | `patternList` + separação visual entre papéis, capacidades e políticas |
| Atividades e Pendências de Apresentações/Justificativas | `admin-atividades.js`, `src/modules/portal-v2-readonly.js` | `patternList` + preservação integral das regras de recuperação de projeção e ações do Core |
| Normas e Atualizações Normativas | `src/components/institutional-norms.mts`, `institutional-norm-updates.mts` | Cartões prioritários com badges semânticos, datas `pt-BR` e arquivamento em detalhes técnicos |
| Parâmetros Operacionais (`GEAPA` / `Portal`) | `src/components/institutional-parameters.mts`, `src/styles/institutional-directory.css` | `patternSettings`, subabas `.institutional-tabs :is(a, button)`, `.geapa-settings-list`, `.geapa-setting-row` e `techDetails` no detalhe |
| Governança, Procedimentos e Atas | `institutional-governance.mts`, `board-procedures.mts`, `institutional-minutes.mts` | `patternList` / `patternDetail` unificados sobre canvas aberto |
| Diretoria e Histórico | `src/components/board-competencies.mts`, `board-history.mts` | Semântica contextual `'board'` (`Sem ocupante informado` neutro vs `Vago` pendente) e linha histórica em `pt-BR` |
| RH Frequência | `src/components/attendance-rh.mts` | Preservação funcional com padronização de listas, filtros e selos semânticos |
| Eixos Temáticos, Conteúdo Público e Painéis | `axis-directory.mts`, `public-admin-editor.mts`, `institutional-directory.mts`, `admin-panels.mts` | Alinhamento aos padrões compartilhados, remoção de CSS/estilos residuais redundantes e abas neutras/verdes |

---

## 8. Diagnóstico da Seção 11 em DEV (Causas-Raiz)

As ocorrências observadas durante a inspeção prévia em DEV foram rastreadas e documentadas individualmente:

1. **Mensagem em `Atividades` (`"As informações estão sendo atualizadas. Aguarde e atualize a consulta."`):** origina-se de `projection-recovery.mjs:39` quando a projeção consultada no ambiente DEV responde com estado `PROJECTION_REBUILDING`. Trata-se de comportamento resiliente de projeção no backend DEV, não sendo regressão de UI ou Design System.
2. **Falha em `Apresentações` (`/v2/apresentacoes/pendencias`):** a chamada ao endpoint correspondente no Cloud Run DEV retornou HTTP `503 RECONCILIATION_REQUIRED` durante o estado transitório da base DEV, sendo corretamente tratado como indisponibilidade operacional sem quebra visual da casca do Portal.
3. **Banner `#estado-acesso` visível para visitantes na Home Pública:** corrigido no frontend (`hidden` em rotas públicas anônimas preservando `dataset.state === 'BLOCKED'`).
4. **Trecho editorial sintético na Home DEV (`"Publicação efetiva por Assessor de Comunicação (Portão B.1)"`):** provém exclusivamente do documento `publicPages/home` persistido no Firestore de testes em `geapa-convergencia-dev`. Confirmou-se que o artefato `dist/prod` é 100% isento desse conteúdo sintético.

---

## 9. Galeria Viva e Documentação Canônica

- **Galeria Viva ([design-system-gallery.html](file:///c:/GEAPA-NOVO/repos/geapa-portal-design-v2/tests/visual/design-system-gallery.html) e [design-system-gallery.mjs](file:///c:/GEAPA-NOVO/repos/geapa-portal-design-v2/tests/visual/design-system-gallery.mjs)):** atualizada com a seção 7 dedicada aos *Page Patterns*, mapeamento semântico `statusToneFor`, formatação de datas `pt-BR` / Cuiabá, linha compacta `.geapa-setting-row` e `techDetails`. A estrutura HTML da galeria foi alinhada ao shell `.portal-body` + `<main class="portal-shell geapa-page" id="gallery-root">` para separar a sidebar (`sidebarRight=268`) do conteúdo (`mainLeft=292`, `overlapFree=true`).
- **Guia do Design System ([DESIGN-SYSTEM.md](file:///c:/GEAPA-NOVO/repos/geapa-portal-design-v2/docs/DESIGN-SYSTEM.md)):** documenta tokens, os 7 *Page Patterns*, `statusToneFor`, helpers de data `pt-BR`, `techDetails` e regras de `.institutional-tabs`.
- **Suíte de regressão ([design-system-v2.test.cjs](file:///c:/GEAPA-NOVO/repos/geapa-portal-design-v2/tests/design-system-v2.test.cjs)):** expandida com asserções dedicadas aos refinamentos da Etapa 3.1 (rail `68px`, `#sidebar-flyout`, `.geapa-pattern-settings`, formatação de datas e semântica de estados).

---

## 10. Verificações Automatizadas Executadas

| Repositório / Escopo | Comando executado | Resultado observado |
| :--- | :--- | :--- |
| `geapa-portal` (`geapa-portal-design-v2`, pós-polimento final `3a12404`) | `npm run verify` (`tsc --noEmit`, `build.cjs`, `node --test tests/*.test.cjs`) | **515/515 testes aprovados**, `0` falhas, `0` ignorados; `dev: 161 assets (PASS)`, `prod: 160 assets (PASS)` |
| `geapa-portal` (`geapa-portal-design-v2`, pós-polimento final `3a12404`) | `node scripts/check-reproducible.cjs` | **`REPRODUCIBLE_BUILD_PASS`** (`dev: 161`, `prod: 160`, `closed-preview`, `deploy: false`) |
| `geapa-core` (`backend/functions-node`, verificação somente leitura) | `npm run build && node --test ../../tests/*.test.cjs` | **41/41 testes aprovados**, `0` falhas |

---

## 11. Publicação Coordenada em DEV

A candidata final foi publicada exclusivamente no ambiente DEV autorizado (`geapa-convergencia-dev`, URL `https://geapa-convergencia-dev.web.app`), utilizando o script operacional privado sem exposição de credenciais no repositório:

- **Versão Firebase Hosting DEV:** `sites/geapa-convergencia-dev/versions/0f0008c9712d6d5d`
- **Commit de origem:** `3a124045c59cfa05e6a65a4d8ab1d9f183a8c2ff`
- **Manifesto SHA-256:** `940396F194C658923C64D5E938C18EFE40CF5C44C15F3C29B14EE159DFBC6EBE`
- **Verificação HTTP ponta a ponta:** `161` arquivos/respostas HTTP verificados contra o manifesto (`DEV_HOSTING_DEPLOYED`)
- **Restauração pós-deploy:** após a publicação em DEV, executou-se imediatamente `npm run verify` e `node scripts/check-reproducible.cjs`, restaurando os diretórios locais `dist/dev` e `dist/prod` para o estado limpo (`closed-preview`, `REPRODUCIBLE_BUILD_PASS`, `515/515`).

---

## 12. Homologação em Chrome Real e Inventário de Evidências

Executou-se homologação completa com navegador Chromium/Chrome real em três resoluções (`1440×900` desktop, `768×1024` tablet e `390×844` mobile) cobrindo visitante anônimo, perfil comum (`@example.invalid`) e perfil diretoria/presidência (`@example.invalid`), além de recaptura focalizada após os ajustes finais do commit `3a12404`:

- **Bateria integral (`refinement-after-homolog.json`):** `issues: []`, `pageErrors: []`, `overflow: false` e `rawIsoMatches: []` em todas as rotas testadas; validados `updatedAtLine: "Atualizado em: 02/12/2026, 08:46 (Cuiabá)"`, `incompleteBadgeClass: "geapa-badge geapa-badge--pending"` e `railWidth: 68`.
- **Recaptura de polimento (`polish-recapture.json` + captura de Parâmetros):**
  - `00a-guest-public-home.png`: sem caixa de foco inicial no título principal (`h1`), `#estado-acesso` oculto, sem transbordamento horizontal.
  - `01b-admin-home-expanded.png`: exibição exclusiva de `#member-home-dashboard` (`#home-editorial-content` e `[data-public-home-showcase]` ocultos).
  - `04-desktop-rail-flyout.png`: rail recolhido em `68px` com `#sidebar-flyout` aberto (`264×288`).
  - `17-admin-parametros.png` e `17b-admin-parametros-portal.png`: subabas `GEAPA` (`0` linhas) e `Portal` (`3` linhas `.geapa-setting-row`) carregadas com estilo ativo verde institucional e `overflow: false`.
  - `30-local-gallery.png`: `7` seções renderizadas sem sobreposição lateral (`sidebarRight: 268`, `mainLeft: 292`, `overlapFree: true`).

Todas as **38 evidências visuais** permaneceram exclusivamente fora do Git em `C:\GEAPA-NOVO\verificacoes-locais\homologacao-design-v2-dev-20261201\screenshots\refinement-after\`:

| Grupo | Arquivos PNG locais (`screenshots/refinement-after/`) |
| :--- | :--- |
| Área Pública / Visitante | `00a-guest-public-home.png`, `00b-guest-public-sobre.png`, `00c-guest-public-eixos.png`, `00d-guest-public-documentos.png`, `00e-guest-public-atividades.png`, `00f-guest-mobile-home.png` |
| Shell, Home e Área Pessoal (Desktop) | `01-desktop-home-expanded.png`, `01b-admin-home-expanded.png`, `02-desktop-personal-panel.png`, `03-desktop-rail-68px.png`, `04-desktop-rail-flyout.png`, `05-meu-vinculo.png`, `06-meu-perfil.png`, `07-minha-frequencia.png`, `08-minhas-apresentacoes.png` |
| Módulos Administrativos (Desktop) | `09-admin-pessoas.png`, `10-admin-correcoes.png`, `11-admin-solicitacoes.png`, `12-admin-permissoes.png`, `13-admin-atividades.png`, `14-admin-apresentacoes.png`, `15-admin-normas.png`, `16-admin-governanca.png`, `17-admin-parametros.png`, `17b-admin-parametros-portal.png`, `18-admin-eixos.png`, `19-admin-vigencias.png`, `20-admin-conteudo-publico.png`, `21-admin-identidade.png`, `22-admin-frequencia-rh.png` |
| Responsivo (Tablet e Mobile) | `23-tablet-home.png`, `24-tablet-pessoas.png`, `25-mobile-home.png`, `26-mobile-drawer-open.png`, `27-mobile-meu-perfil.png`, `28-mobile-normas.png`, `29-mobile-pessoas.png` |
| Galeria Viva local | `30-local-gallery.png` |

---

## 13. Prontidão para Aceite Pessoal e Garantias de Isolamento

### Roteiro objetivo de validação em DEV (`https://geapa-convergencia-dev.web.app`)
1. Acessar a Home pública sem login: confirmar composição editorial limpa, ausência de contorno de foco automático no título e ocultação de `#estado-acesso`; visitar `Sobre`, `Eixos temáticos`, `Documentos e normas` (expandindo detalhes técnicos SHA-256) e `Atividades`.
2. Autenticar-se e validar o painel `#member-home-dashboard` exclusivo da Home autenticada, sem repetição do conteúdo editorial público acima do painel.
3. Recolher a barra lateral (`68px`), abrir um grupo para conferir o `#sidebar-flyout`, abrir o `#personal-panel` e conferir em viewport mobile (`< 900px`) o drawer sem barra de recolhimento duplicada.
4. Percorrer `Meu vínculo`, `Meu perfil`, `Minha frequência` (tabela compacta + data `pt-BR`) e `Minhas apresentações` (`Opções` + CTA).
5. Na gestão administrativa, inspecionar `Pessoas`, `Normas`, `Diretoria e competências` (`Sem ocupante informado` neutro) e `Parâmetros operacionais` alternando entre as subabas `GEAPA` e `Portal`.

### Garantias de Isolamento e Governança
- **Nenhuma alteração em `geapa-core`:** repositório mantido estritamente intacto (apenas leitura e execução local de testes).
- **Nenhuma alteração em `main` do `geapa-portal` nem nas demais worktrees/frentes** (`Mandatos`, `Comunicações V2`, `RH Frequência`, `Parâmetros V2`).
- **Nenhum efeito remoto indevido:** não houve `git push`, criação de PR, merge em `main` nem publicação em `PROD`.
- **Sigilo preservado:** nenhum dado pessoal real, senha, token, chave privada ou overlay nominal foi versionado no Git.
