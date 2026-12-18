# GEAPA-PORTAL-SETTINGS-V1 — Relatório de Encerramento SET-04 e Ponto de Controle

> **Campanha:** `GEAPA-PORTAL-SETTINGS-V1` — Etapa **SET-04 (Homologação complementar, consolidação, integração e preparação para publicação)**  
> **Worktree exclusiva:** `c:\GEAPA-NOVO\repos\geapa-portal-settings-v1`  
> **Branch:** `feature/portal-settings-v1`  
> **Baseline final consolidada (`origin/main`):** `d9c33369b40f9f70592892b8d02011ebf5670215` (após PR `#108`, Etapa 3D.3-R)  
> **Commit da candidata reconciliada (build DEV + PR `#109`):** `31c8f2f16585decbf3bb5b8d0947267f6da29836`  
> **Pull Request:** [`geapaufmt/geapa-portal#109`](https://github.com/geapaufmt/geapa-portal/pull/109)  
> **URL pública / autenticada homologada em DEV:** `https://geapa-convergencia-dev.web.app/#/configuracoes`  
> **Situação do PR / Merge / PROD:** **PR #109 aberto (CI em validação) · Merge PENDENTE DE AUTORIZAÇÃO · PROD NÃO PUBLICADO**

---

## 1. Resumo Executivo

A etapa **SET-04** concluiu a homologação autenticada em DEV, o registro editorial em `public/changelog.json` (`2026.12.18.1`), a remoção dos 52 binários PNG de evidências temporárias da branch, a reconciliação final com a evolução concorrente da `origin/main` (PR `#108`), a republicação exclusiva do Hosting DEV (`releaseId: 94aa2e9cf427`), a abertura do Pull Request `#109` em `geapaufmt/geapa-portal` e a preparação deste relatório de encerramento.

Nenhum defeito visual, funcional, de contraste ou de segurança introduzido pela campanha foi encontrado durante a homologação autenticada em DEV. Em estrita observância aos limites da campanha, **não houve merge na `main`, não houve alteração no `geapa-core` e não houve publicação em PROD**, ficando a campanha parada no ponto de controle aguardando as autorizações explícitas cabíveis.

---

## 2. Homologação Autenticada Complementar em DEV

A homologação autenticada foi conduzida em sessão humana previamente autenticada no navegador integrado em `https://geapa-convergencia-dev.web.app` (estritamente somente leitura, sem criar, editar, aprovar, rejeitar ou excluir registros e sem acionar `#sair`), abrangendo os releases `4a07cb803ad8` (varredura completa) e `94aa2e9cf427` (reconciliação pós-PR `#108`):

### 2.1 Cobertura verificada em Modo Escuro e Modo Claro
- **Preservação da preferência e PWA:**
  - Acionamento de `"Atualizar agora"` no banner PWA manteve `data-theme="dark"` após recarregamento da sessão em `#/app/meu-vinculo`.
  - Acionamento de `#personal-toggle` -> `#atualizar-acesso` em `#/configuracoes` manteve `data-theme="dark"` e a seleção `"Escuro"` ativa sem requisições adicionais ao Core/Firestore para aparência.
  - Durante a sobrescrita temporária do ambiente DEV pela versão anterior sem o recurso (`d16598f5e9a8`, `2026.12.15.1`), ao retornar para `94aa2e9cf427` (`2026.12.18.1`), a preferência salva em `geapa.ui.theme` restaurou automaticamente `data-theme="dark"`.
- **Área pessoal e overlays (`1440×900` e `390×844`):**
  - `#/inicio` (painel + 8 atalhos de gestão autorizados);
  - `#/app/meu-perfil` (incluindo seção `8. Privacidade e Meus Dados` e o botão `"Gerenciar em Privacidade e Meus Dados"` do PR `#108`);
  - `#/app/meu-vinculo`, `#/app/frequencia`, `#/app/minhas-apresentacoes`, `#/configuracoes`;
  - Painel `#notifications-toggle`, menu pessoal `#personal-toggle` e modal `#historico-atualizacoes` (exibindo no topo a entrada `18/12/2026` · `2026.12.18.1` com badge `Versão instalada` em `94aa2e9cf427`).
- **Área administrativa (todos os grupos e subabas habilitados para o perfil da sessão DEV):**
  - **Pessoas:** `#/admin/pessoas`, `#/admin/pessoas/perfis-permissoes`, `#/admin/pessoas/correcoes` (`Solicitações de vínculo` exibida como bloqueada `🔒` pela autorização da conta).
  - **Vigências:** `#/admin/vigencias`, `#/admin/vigencias/semestres`, `#/admin/vigencias/cargos`, `#/admin/vigencias/diretorias`.
  - **Gestão Institucional:** `identity`, `parameters`, `norms`, `governance`.
  - **Atividades:** `#/admin/atividades`, `#/admin/apresentacoes`, `#/admin/frequencia-rh`, `#/admin/eixos-tematicos`.
- **Navegação e responsividade:**
  - Com os 3 grupos da sidebar (`Área Pública`, `Atividades`, `Gestão do GEAPA`) expandidos em `1440×900`, `#sidebar-settings-btn` permaneceu fixado na base (`width: 247.2px`, `height: 44px`, `y: 844`).
  - Em `390×844`, `#/app/meu-perfil` e `#/configuracoes` apresentaram zero overflow horizontal (`htmlWidth = 375.2px`), e o drawer mobile abriu e fechou via `Escape` com `#sidebar-settings-btn` acessível na base.
- **Integridade de console e CSP:** `0` erros de console e `0` violações de CSP em toda a travessia (apenas cancelamentos esperados de long-polling do Firestore durante mudanças de rota).

> **Observação de escopo de perfil:** as rotas `Modelos de atividades` e `Conteúdo público` não estavam habilitadas como entradas separadas no menu do perfil autenticado nesta sessão DEV.

---

## 3. Coordenação de Concorrência DEV e Convergência com `origin/main`

Conforme o protocolo da Seção 8, toda publicação concorrente observada em DEV interrompeu republicações automáticas até reconciliação no Git:

| Sequência | Release ID (`release-version.json`) | Versão Firebase (`sites/geapa-convergencia-dev/versions/...`) | Horário UTC | Origem / Ação |
|---|---|---|---|---|
| 1 | `4a07cb803ad8` (`2026.12.15.1`) | `e40b606d340a12d3` (`releases/1797566569963000`) | `2026-12-18T04:02:49.963Z` | Encerramento SET-03 / ponto inicial da homologação autenticada SET-04 |
| 2 | `3e8b0cdba2e9` (`2026.12.18.1`) | `9944c539774ef441` (`releases/1797611253617000`) | `2026-12-18T16:27:33.617Z` | Candidata `479f07c` (`changelog.json` + remoção dos 52 PNGs); aprovada em `verificar-entrega-dev` (`211/211`) e `test:e2e:dev` (`1/1`) |
| 3 | `d16598f5e9a8` (`2026.12.15.1`) | `1d7d01dbdd38feeb` (`releases/1797611504019000`) | `2026-12-18T16:31:44.019Z` | **Sobrescrita concorrente** oriunda do PR `#108` (`d9c3336`, Etapa 3D.3-R) recém-integrado à `origin/main` |
| 4 | **`94aa2e9cf427` (`2026.12.18.1`)** | **`09c67b560d0b4e0d` (`releases/1797611829552000`)** | **`2026-12-18T16:37:09.552Z`** | **Publicação DEV final reconciliada** após `git merge origin/main` (`31c8f2f`), revalidação local completa e conferência HTTP/E2E/autenticada |

O PR `#108` (`d9c3336`) alterou apenas 5 arquivos (`config/variants/dev/src/session/profile.mjs`, `src/session/profile.mjs`, `src/components/member-privacy-section.mts`, `src/components/privacy-self-client.mts`, `tests/privacy-my-data-3d3.test.cjs`), reutilizando primitivos canônicos do Design System V2 sem tokens primitivos ou cores literais e sem conflito com `feature/portal-settings-v1`.

---

## 4. Correções Finais, Registro Editorial e Limpeza do Branch

- **Defeitos da campanha:** nenhum ajuste de código CSS/TS foi necessário após a homologação autenticada. O desalinhamento pontual detectado em `#/admin/frequencia-rh` sem ciclo selecionado provém de `<label>Ciclo institucional<select data-rh-cycle>` sem wrapper de toolbar em `src/components/attendance-rh.mts:34`, preexistente na `main` (arquivo não modificado por esta campanha).
- **Registro editorial (`public/changelog.json`):**
  - `currentEditorialId` atualizado para `"2026.12.18.1"`, preservando integralmente todas as 15 entradas anteriores e incluindo a nota aprovada (`Configurações e novo modo escuro no Portal GEAPA`).
  - `tests/changelog-history.test.cjs` atualizado para validar `updates.length === 16`, a nova entrada `2026.12.18.1` e os metadados de build DEV/PROD (`<meta name="geapa-editorial-release" content="2026.12.18.1">`).
- **Higiene do repositório (decisão A2):** removidos via `git rm` os 52 arquivos PNG das pastas temporárias `docs/settings-v1/evidencias`, `evidencias-set02` e `evidencias-set03` (`~7,95 MB`), preservando os relatórios Markdown `SET-01`, `SET-02`, `SET-03` e `SET-04`.

---

## 5. Resultados das Verificações Executadas (Pós-Reconciliação `31c8f2f`)

| Verificação | Escopo | Resultado observado |
|---|---|---|
| `npm ci` | Instalação limpa das dependências (`package-lock.json`) | **PASS** (`exit 0`, 65 pacotes auditados) |
| `npm run verify` | `tsc --noEmit` + `scripts/build.cjs` (`dev` `94aa2e9cf427` / 211 assets e `prod` `a52c708e0e5c` / 210 assets) + `node --test tests/*.test.cjs` | **PASS — 671/671 testes aprovados** (`0 fail`, `0 skipped`, `6398.6ms`) |
| `node scripts/check-reproducible.cjs` | Determinismo byte a byte do build fechado DEV e PROD | **PASS — `REPRODUCIBLE_BUILD_PASS`** |
| `npm run test:e2e:local` | Chromium real (`portal-settings-theme.e2e.cjs` + `pwa-upgrade.e2e.cjs`) | **PASS — 2/2 testes aprovados** (`6038.5ms` + `12944.0ms`) |
| `node scripts/verificar-entrega-dev.cjs build/dev-manifest.json` | Verificação HTTP (`cache: no-store`), tamanho e SHA-256 contra `https://geapa-convergencia-dev.web.app` | **PASS — `Hosting DEV: 211 respostas HTTP verificadas`** |
| `npm run test:e2e:dev` | Smoke real em `https://geapa-convergencia-dev.web.app` (`release-version.json`, `/changelog.json`, meta release, `/membros.html`, SW) | **PASS — 1/1 aprovado** (`10493.3ms`) |
| Conferência autenticada pós-deploy | Reload/banner no release `94aa2e9cf427`, preservação de `dark`, `#/app/meu-perfil` (`#108`), `#historico-atualizacoes` (`2026.12.18.1`) e `#/configuracoes` | **PASS** (`0` console errors, `0` CSP violations) |

*(Nota sobre o CI remoto no GitHub: ao abrir o PR `#109`, o workflow `verify` entrou em execução no commit `31c8f2f`; ao adicionar este relatório `SET-04-RELATORIO-ENCERRAMENTO.md`, o CI reexecutará sobre o commit final da branch.)*

---

## 6. Documentação e Governança Transversal

- **Documentação do Portal atualizada nesta campanha:** `docs/DESIGN-SYSTEM.md`, `docs/PWA-CACHE-UPDATE.md`, `AGENTS.md` e `docs/settings-v1/SET-01`..`SET-04`.
- **Governança transversal (`geapa-core/docs/governance/`):**
  - Nenhum arquivo funcional, contrato, regra de segurança ou registro do `geapa-core` foi alterado nesta campanha.
  - Recomenda-se registrar a entrega da `GEAPA-PORTAL-SETTINGS-V1` (área global `#/configuracoes`, sistema multi-tema claro/escuro/sistema, evolução do Design System V2 com validação independente de contraste nos dois temas e resolução de conflitos com `3D.3`/`3D.3-R`) por meio de **PR documental dedicado em `geapa-core`** executando `node scripts/governance/generate-convergence-artifacts.cjs` e `node scripts/governance/verify-convergence.cjs` **após a aprovação/merge do PR `#109` no Portal**.

---

## 7. Entrega DEV, Procedimento de Rollback e Situação de PROD

### 7.1 Hosting DEV (Publicado e Verificado)
- **Projeto / URL:** `geapa-convergencia-dev` (`https://geapa-convergencia-dev.web.app`)
- **Commit / Release / Versão:** `31c8f2f` · `releaseId: 94aa2e9cf427` · `editorialReleaseId: 2026.12.18.1` · `sites/geapa-convergencia-dev/releases/1797611829552000` · `sites/geapa-convergencia-dev/versions/09c67b560d0b4e0d`
- **Manifesto DEV:** `build/dev-manifest.json` (`211` arquivos, SHA-256 `2a9e1b8ee22fbf1f363e2a0584b79522a580fb16b0115921c49426c5c0820935`, arquivo não versionado)
- **Rollback exclusivo de Hosting DEV:** restaurar a versão anterior preservada do PR `#108` (`1d7d01dbdd38feeb`) ou da SET-03 (`e40b606d340a12d3`) via console/API do Firebase Hosting (ex.: `firebase hosting:clone geapa-convergencia-dev:1d7d01dbdd38feeb geapa-convergencia-dev:live --account geapadev@gmail.com`), **sem rollback do Core DEV ou de dados do Firestore**.

### 7.2 Hosting PROD (Não Publicado — Ponto de Controle)
- **Situação atual de PROD (`https://portal-geapa.web.app/release-version.json`):** `releaseId: 254d54bab9a0`, `editorialReleaseId: 2026.12.15.1` (não modificado).
- **Pré-requisitos antes de publicar Hosting PROD:**
  1. Conclusão verde do CI e revisão/aprovação do PR `#109`;
  2. Autorização explícita de **merge** do PR `#109` em `main`;
  3. Autorização explícita de **deploy exclusivo do Hosting PROD** (`portal-geapa`) a partir do commit integrado em `main` com overlay privado de PROD e manifesto/rollback previamente conferidos;
  4. **Atenção operacional obrigatória (compatibilidade Core PROD × Portal `main`):** conforme `geapa-core/docs/governance/derived/RESUMO-CONVERGENCIA-DERIVADO.md`, o Core PROD (`d589f3b`) encontra-se na Etapa `3A–3B`, enquanto a `main` atual do Portal (`d9c3336`, incorporada por este PR) já inclui entregas de `3C-R`, `3D.3` e `3D.3-R`. Antes de publicar `main` em PROD Hosting, confirmar o alinhamento do Core PROD ou o comportamento de degradação esperado para essas etapas.

---

## 8. Limitações Conhecidas e Estado Final da Campanha

1. **Borda secundária no tema claro (preexistente):** `--geapa-action-secondary-border` (`#CBD4CE` sobre `#FFFFFF`, razão `1.55:1`) permanece preservada conforme `docs/DESIGN-SYSTEM.md`; no tema escuro, `--geapa-action-secondary-border` (`#73887D`) supera `3:1`.
2. **Toolbar de ciclo vazio em `#/admin/frequencia-rh` (preexistente):** `<label>` fora de contêiner estilizado em `src/components/attendance-rh.mts:34` quando não há ciclo padrão selecionado.
3. **`theme-color` / splash PWA:** em dispositivos instalados, a tela inicial (splash) do SO segue o tema estático do manifesto, enquanto `<meta name="theme-color">` acompanha dinamicamente o tema ativo na sessão.

**Conclusão do ponto de controle:** a campanha `GEAPA-PORTAL-SETTINGS-V1` está **homologada em DEV**, **validada em todas as suítes locais e E2E após a reconciliação com `d9c3336`** e submetida no PR [`#109`](https://github.com/geapaufmt/geapa-portal/pull/109). Permanece parada aguardando validação do CI, revisão, autorização explícita de merge e posterior decisão/autorização explícita sobre a publicação em PROD.
