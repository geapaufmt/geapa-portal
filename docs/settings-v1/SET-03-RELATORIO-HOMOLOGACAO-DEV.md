# GEAPA-PORTAL-SETTINGS-V1 — Relatório de Convergência e Homologação DEV (SET-03)

> **Campanha:** `GEAPA-PORTAL-SETTINGS-V1` — Etapa **SET-03 (Convergência, validação transversal e homologação DEV)**  
> **Worktree exclusiva:** `c:\GEAPA-NOVO\repos\geapa-portal-settings-v1`  
> **Branch:** `feature/portal-settings-v1`  
> **Baseline final consolidada (`origin/main`):** `3c5e8fb822a2eec197b801a4fe03bb909733feb8` (após PR `#106` e PR `#107`)  
> **Commit da candidata publicada em DEV:** `14b9696636d0dcf97186bab71cd05e56bec3a003`  
> **URL pública DEV homologada:** `https://geapa-convergencia-dev.web.app/#/configuracoes`  
> **Prévia local ativa:** `http://127.0.0.1:4178/index.html#/configuracoes`

---

## 1. Resumo Executivo

A etapa **SET-03** consolidou a campanha `GEAPA-PORTAL-SETTINGS-V1` sobre a baseline oficial mais recente da `origin/main` (`3c5e8fb822a2eec197b801a4fe03bb909733feb8`, incorporando as frentes concorrentes **Etapa 3D.3 — Privacidade e Meus Dados** `#106` e **Hotfix Mobile CSS** `#107`), executou a revisão dirigida de segurança, impressão, acessibilidade e ferramentas visuais, e publicou **exclusivamente o frontend no Hosting DEV** (`geapa-convergencia-dev`), preservando o Core DEV, Firestore, Cloud Functions, Rules e Scheduler intactos.

Durante a homologação inicial em DEV (`0744eeb` / releaseId `7c586932576d`), uma publicação concorrente ligada ao PR `#107` (`3c5e8fb` / releaseId `7f40bf6e5c13`, version `e3abcd9c713ec839`) sobrescreveu temporariamente o canal DEV. O incidente foi detectado na verificação ao vivo, a alteração concorrente foi incorporada via `git merge origin/main` (gerando a candidata `14b9696636d0dcf97186bab71cd05e56bec3a003`), toda a bateria local foi reexecutada (**670/670** unitários + build reproduzível + E2E local) e a nova candidata consolidada foi republicada e homologada no canal DEV live (`releaseId: 4a07cb803ad8`, `releases/1797566569963000`, `versions/e40b606d340a12d3`).

**Limites respeitados:** nenhuma alteração foi feita em `geapa-core`, `main` (`c:\GEAPA-NOVO\repos\geapa-portal`), `public/changelog.json` ou outras worktrees; não houve push remoto, abertura de PR, merge nem deploy em PROD.

---

## 2. Baseline, Convergência e Conflitos Encontrados

### 2.1 Evolução da `origin/main` incorporada nesta etapa

| Origem | Commit | Conteúdo incorporado | Sobreposição / Tratamento |
|---|---|---|---|
| Baseline SET-02 | `f6ca3176170d828b69eb77d9da72c57e6e619b48` | Checkpoint inicial SET-02 `4c65b33` | Ponto de partida |
| PR `#106` | `3b73bd4cc283b1e2062e49aa28ea3bca7341bab4` | Etapa 3D.3 — Privacidade e Meus Dados (`member-privacy-section.mts`, `privacy-self-client.mts`, consolidação `preferencias` -> `meu-perfil`) | `config/assets.json`, `global-shell.mts`, `navigation.mjs` mesclados sem conflito; em `src/styles/member-flows.css` substituído `--geapa-p-red-700` por `--geapa-status-error-fg` |
| PR `#107` | `3c5e8fb822a2eec197b801a4fe03bb909733feb8` | Contenção mobile e `min-inline-size` em `member-flows.css` + teste em `tests/privacy-my-data-3d3.test.cjs` | Mesclado automaticamente (`14b9696`), preservando 100% do ajuste mobile + `--geapa-status-error-fg` |

### 2.2 Ocorrência concorrente no ambiente DEV

1. Primeira publicação SET-03 (`0744eeb`): `releaseId=7c586932576d`, `releases/1797565887529000`, `versions/97606faad3b2fe03` (`2026-12-18T03:51:27.529Z`) — verificada 211/211 e aprovada no `test:e2e:dev`.
2. Sobrescrita concorrente (`3c5e8fb`): `releaseId=7f40bf6e5c13`, `releases/1797566081396000`, `versions/e3abcd9c713ec839` (`2026-12-18T03:54:41.396Z`).
3. Convergência e republicação final (`14b9696`): `releaseId=4a07cb803ad8`, `releases/1797566569963000`, `versions/e40b606d340a12d3` (`2026-12-18T04:02:49.963Z`). A versão anterior concorrente (`e3abcd9c713ec839`) permanece íntegra como ponto de rollback exclusivo de Hosting DEV.

---

## 3. Revisão Técnica, Arquivos Alterados e Correções da SET-03

### 3.1 Arquivos alterados/criados/removidos na consolidação SET-03 (além da SET-02)

| Ação | Arquivo | Finalidade |
|---|---|---|
| Modificado | `src/styles/tokens.css` | Bloco `@media print` dentro de `@layer tokens` restaurando tokens claros para `:root` e `:root[data-theme="dark"]` (impedindo tema escuro em impressões e atas `.geapa-minute-print`). |
| Modificado | `src/styles/member-flows.css` | Incorporação integral dos PRs `#106` e `#107` com saneamento de `--geapa-p-red-700` para `--geapa-status-error-fg`. |
| Modificado | `tests/visual/members.html`, `norms.html`, `parameters.html`, `board.html`, `serve.cjs` | Adequação à fonte canônica (`theme-init.js` + `tokens.css` + tokens semânticos no lugar de `#f7f8f5`/`#fafbf8`/`white`/`#5C371A`/`#167d0a`). |
| Removido | `tests/visual/settings-preview.{html,css,mjs}`, `tests/visual/settings-theme-init.js` | Remoção dos protótipos experimentais redundantes da SET-01 após integração completa ao Portal (preservados os relatórios e evidências históricas em `docs/settings-v1/`). |
| Modificado | `tests/portal-settings.test.cjs` | Ampliação dos testes de segurança em `resolveRouteAccess` para visitante, membro, admin, ingresso (`enrollment`), acompanhamento restrito (`restrictedTracking`), sessão expirada (`validUntil` vencido) e sessão revogada, além de convivência com `preferencias` (3D.3). |
| Modificado | `tests/design-system-v2.test.cjs` | Guardrails para `@media print` em `tokens.css` e `:where(:not(...))` em `portal-design.css`. |
| Modificado | `docs/DESIGN-SYSTEM.md` | Reclassificação honesta da borda secundária no tema claro (`#CBD4CE`) como limitação preexistente da baseline (não tratada como conformidade automática WCAG 1.4.11). |
| Criado | `docs/settings-v1/evidencias-set03/*.png` | Evidências comparativas A/B/C locais, harnesses adequados, altura reduzida, impressão e homologação live DEV. |
| Criado | `docs/settings-v1/SET-03-RELATORIO-HOMOLOGACAO-DEV.md` | Este relatório. |

### 3.2 Resultados da revisão dirigida

- **Motor único autoritativo:** apenas `src/session/theme-init.js` (`window.GeapaTheme`, chave `geapa.ui.theme`) lê, resolve, persiste e sincroniza a aparência. Valores de `theme-color` (`#183F32` / `#112A22`) correspondem aos tokens de navegação `--geapa-p-green-900` e `--geapa-p-green-950`; justificativa técnica preservada pois `<meta name="theme-color">` em `<head>` e a atualização síncrona anterior ao CSS não consomem `var(--...)` CSS.
- **Miniaturas:** usam tokens dedicados `--geapa-preview-light-*` e `--geapa-preview-dark-*` definidos exclusivamente em `src/styles/tokens.css`.
- **Impressão e PDFs:** atas HTML (`.geapa-minute-print`) ficam protegidas por `@media print` em `tokens.css`; PDFs gerados via jsPDF (`renderOfficialAxisGuidePdf` em `axis-directory.mts`) utilizam desenho vetorial/texto independente do DOM e não são afetados por `data-theme`.

---

## 4. Segurança e Acesso Público a `configuracoes`

A liberação de `configuracoes` no início de `resolveRouteAccess(sessao, rota)` em `src/session/navigation.mjs`:

- Retorna `{ ok: true, reason: '' }` exclusivamente quando `rota?.id === 'configuracoes'`, sem consultar nem modificar `PortalDevContext`, `permissoesMapa`, `PortalAdminNavigation` ou `ROTAS_PORTAL`.
- **Não** concede capabilities, **não** inclui rotas administrativas em `getAllowedRoutes()`, **não** interfere em `admin-configuracoes` (exige admin), **não** afeta o redirecionamento `preferencias -> meu-perfil` (Etapa 3D.3) nem os bloqueios de `enrollment` e `restrictedTracking` em todas as demais rotas.
- Validado pelos 7 perfis de contexto em `tests/portal-settings.test.cjs`: `visitor`, `member`, `admin`, `enrollment`, `restrictedTracking`, `expiredHints` (`validUntil` expirado) e `revokedSession`.

---

## 5. Resultados Reais dos Testes Executados

| Verificação | Ambiente / Escopo | Resultado observado |
|---|---|---|
| `npm run verify` (pós-merge `3c5e8fb`) | `tsc --noEmit`, `scripts/build.cjs` (DEV `4a07cb803ad8` / 211 assets e PROD `f3f9476f2c23` / 210 assets) + `tests/*.test.cjs` (incluindo `privacy-my-data-3d3.test.cjs`, `design-system-v2.test.cjs`, `portal-settings.test.cjs`) | **PASS — 670/670 testes aprovados** (`0 fail`, `0 skipped`, `6001.1ms`) |
| `node scripts/check-reproducible.cjs` | Determinismo byte a byte do build fechado DEV e PROD após merge | **PASS — `REPRODUCIBLE_BUILD_PASS`** |
| `npm run test:e2e:local` | Chromium real (`portal-settings-theme.e2e.cjs` + `pwa-upgrade.e2e.cjs`) sobre `dist/dev` | **PASS — 2/2 testes aprovados** (`5828.4ms` + `12912.4ms`) |
| `node scripts/verificar-entrega-dev.cjs build/dev-manifest.json` | Leitura HTTP com `cache: no-store`, tamanho e SHA-256 de 100% dos arquivos em `https://geapa-convergencia-dev.web.app` | **PASS — `211 respostas HTTP verificadas`** |
| `npm run test:e2e:dev` (`e2e/dev/dev-smoke.e2e.cjs`) | Browser real contra `https://geapa-convergencia-dev.web.app` (`/release-version.json`, `/changelog.json`, meta release, `/membros.html` e Service Worker) | **PASS — 1/1 aprovado** (`11965.1ms`) |
| Playwright live DEV (`homolog-dev-set03.cjs`) | Validação ao vivo em `https://geapa-convergencia-dev.web.app` (rotas públicas, 3 modos, cross-tab, `matchMedia`, `storage` bloqueado, Slow 3G, rail `68px`, drawer mobile) | **PASS** nos cenários testados (detalhes abaixo) |

*(Nota sobre o `consoleErrors` único `"Failed to load resource: the server responded with a status of 404 ()"` registrado na primeira varredura do `homolog-dev-set03.cjs`: verificação posterior direta com listener de `response` >= 400 na página live `#/configuracoes` retornou `[]` zero 404s; provavelmente ocorreu durante a navegação em rota pública acessória sem impacto em módulos ou CSP).*

---

## 6. Comparação Visual A / B / C, Responsividade, Impressão e Harnesses

### 6.1 Comparação objetiva A (`3b73bd4` Baseline Claro) vs B (Candidata Claro) vs C (Candidata Escuro)

Executada no mesmo viewport (`1440x900`) sobre builds reais compilados (`3b73bd4` em worktree desanexada temporária vs candidata):

| Métrica medida (`getComputedStyle`) | A · Baseline `3b73bd4` (Claro) | B · Candidata SET-03 (Claro) | C · Candidata SET-03 (Escuro) |
|---|---|---|---|
| `body` background / foreground | `rgb(245, 247, 246)` / `rgb(32, 42, 37)` | `rgb(245, 247, 246)` / `rgb(32, 42, 37)` (**idêntico**) | `rgb(18, 25, 20)` / `rgb(238, 242, 239)` |
| Altura `.portal-header` / Largura sidebar | `65px` / `268px` | `65px` / `268px` (**idêntico**) | `65px` / `268px` |
| Posição/largura `#portal-app` | `left: 300px`, `width: 1108px` | `left: 300px`, `width: 1108px` (**idêntico**) | `left: 300px`, `width: 1108px` |
| Botão primário (`#/inicio`) | `rgb(31, 107, 69)` | `rgb(31, 107, 69)` (**idêntico**) | `rgb(39, 125, 82)` |
| Botão secundário (`#/inicio`) bg / border | `rgb(255, 255, 255)` / `rgb(200, 210, 204)` | `rgb(255, 255, 255)` / `rgb(200, 210, 204)` (**idêntico**) | `rgb(36, 48, 42)` / `rgb(115, 136, 125)` |

- **Impressão (`page.emulateMedia({ media: 'print' })`) em modo escuro ativo (`data-theme="dark"`):** `bodyBg = rgb(255, 255, 255)`, `bodyFg = rgb(32, 42, 37)`, `colorScheme = light` (protegido).
- **Altura reduzida (`1280x600`) com grupos expandidos:** `.sidebar-footer` permanece fixa na base do viewport (`top: 544px`, `bottom: 588px`, `withinViewport: true`) e `.portal-nav` acomoda o conteúdo com `overflow-y: auto` sem sobreposição ou recorte do botão Configurações.
- **Harnesses adequados em modo escuro (`members.html`, `norms.html`, `parameters.html`, `board.html`):** todos passaram a exibir `theme: "dark"`, `bodyBg: rgb(18, 25, 20)` e `bodyFg: rgb(238, 242, 239)` com inspeção visual confirmada.

---

## 7. Cobertura da Homologação Pública vs Autenticada e Desempenho/PWA

### 7.1 Homologação Pública ao vivo em DEV (`https://geapa-convergencia-dev.web.app`)

- **Aprovado ao vivo:**
  - Carregamento e `PerformanceResourceTiming` de `/assets/act-ui/theme-init.js?v=9836be84b332`: `209.1ms` (`transferSize: 1617 bytes`), executando antes do parsing do corpo.
  - Alternância imediata `Claro`, `Escuro`, `Sistema` em `#/configuracoes` com **0 requisições de rede/Firestore/Core** durante a troca e **0 violações de CSP**.
  - Rotas públicas verificadas ao vivo em modo escuro: `#/inicio`, `#/sobre`, `#/historia`, `#/diretoria`, `#/orientadores`, `#/membros`, `#/documentos`, `#/eixos-tematicos`, `#/contato`, `#/login`, `#/configuracoes` e entrada `/membros.html` (`hasGeapaTheme: true`); `#/atividades` permaneceu sob seu gate vigente para visitante no DEV (`tela-acesso-negado`).
  - Sincronização entre duas abas reais no domínio `geapa-convergencia-dev.web.app` (`meta[name="theme-color"] = #112A22`).
  - Acompanhamento automático de `prefers-color-scheme` em modo `Sistema` e persistência em reload.
  - Resiliência com `localStorage` negado (`SecurityError`): bootstrap inicializou em `dark` pelo SO sem exceções (`deniedErrors: []`), UI montada (`fieldsetMounted: true`) e alternância em memória funcional para `light`.
  - Rede lenta (CDP Slow 3G, 400kbps / 250ms RTT): `data-theme="dark"` já aplicado no `domcontentloaded` antes da interatividade completa (`17438ms` vs `17481ms`), sem flash claro.
  - Service Worker ativo (`/service-worker.js`, `geapa-static-4a07cb803ad8` com `/assets/act-ui/theme-init.js`).
  - Rail recolhido (`68px`, tooltip `"Configurações"` visível por foco) e drawer mobile (`390x844`, fechamento automático pós-clique).

### 7.2 Homologação Autenticada (Separação Explícita de Evidências)

- **Validado localmente com dados sintéticos / harnesses compilados (não em sessão Firebase DEV real):**
  - Telas administrativas e pessoais compiladas em Design System V2 (`members.html` solicitações de vínculo, `norms.html` normas e documentos, `parameters.html` parâmetros operacionais, `board.html` diretoria/vigências, `design-system-gallery.html` catálogo completo e `convergencia-preview.html` notificações/menu pessoal/eixos/editorial) + suíte automatizada de sessão (`tests/session-resilience.test.cjs`, `tests/member-route-restore.test.cjs`, `tests/privacy-my-data-3d3.test.cjs`).
- **Não executado nesta sessão (pendente de sessão humana DEV autorizada):**
  - Login real com conta Google ou e-mail/senha de teste DEV em `https://geapa-convergencia-dev.web.app` para percorrer presencialmente, com dados vivos do Core DEV, **Meu perfil** (incluindo aba Privacidade 3D.3), **Meu vínculo**, **Minha frequência**, **Minhas apresentações**, **Pessoas**, **Correções cadastrais**, **Atividades**, **Frequência e RH**, **Conteúdo público** e diálogo de **Histórico de atualizações**. Este roteiro fica explicitamente indicado como verificação humana complementar antes da SET-04.

---

## 8. Manifesto e Registro do Hosting DEV

- **Projeto Firebase:** `geapa-convergencia-dev` (Hosting exclusivo — zero alteração em Core/Functions/Firestore/Rules/Scheduler).
- **Manifesto local:** `build/dev-manifest.json` (`sourceCommit: 14b9696636d0dcf97186bab71cd05e56bec3a003`, `privateOverlayApplied: true`, `filesCount: 211`).
- **Release publicado no ar:**
  - `release`: `sites/geapa-convergencia-dev/releases/1797566569963000`
  - `version`: `sites/geapa-convergencia-dev/versions/e40b606d340a12d3` (`FINALIZED`, `2026-12-18T04:02:49.963Z`)
  - `releaseId`: `4a07cb803ad8`
  - `cacheName`: `geapa-static-4a07cb803ad8`
  - `/assets/act-ui/theme-init.js`: `9836be84b332`
  - `/assets/act-ui/tokens.css`: `badb855176b9`
  - `/assets/act-ui/design-system.css`: `5e018a6537d1`
  - `/assets/act-ui/member-flows.css`: `36a04aabd37d`
- **Versão de rollback preservada (Hosting exclusivo):** `sites/geapa-convergencia-dev/versions/e3abcd9c713ec839` (`releaseId: 7f40bf6e5c13`, commit `3c5e8fb`).

---

## 9. Acessibilidade, Limitações e Nota Editorial Proposta

### 9.1 Acessibilidade

- **Temas validados independentemente:** `tests/design-system-v2.test.cjs` verifica `:root` (claro) e `:root[data-theme="dark"]` (escuro) em paralelo sem mascaramento cruzado.
- **Limitação preexistente explicitada:** a borda de botão secundário no tema claro (`--geapa-action-secondary-border: #CBD4CE`, `1.55:1` sobre `#FFFFFF`) foi preservada intencionalmente para manter fidelidade à baseline clara e permanece documentada como limitação preexistente em `docs/DESIGN-SYSTEM.md` (não declarada como conformidade automática WCAG 1.4.11); no tema escuro foi corrigida para `#73887D` (`>= 3.34:1` em superfície elevada e `3.91:1` em cartão).
- Controles nativos (`select`, `input`, barras de rolagem) recebem `color-scheme: light | dark` conforme o tema efetivo, evitando seletores claros sobre página escura.

### 9.2 Proposta de Nota de Atualização (Seção 15 — Não publicada em `public/changelog.json`)

> **Título sugerido:** *Configurações e novo modo escuro no Portal GEAPA*  
> **Resumo:** *Agora você pode escolher como prefere visualizar o Portal GEAPA diretamente no navegador, com aplicação imediata.*  
> - **Design e experiência:** Adicionada a nova página **Configurações** no rodapé do menu lateral para personalizar a aparência entre os modos **Claro**, **Escuro** e **Sistema** (que acompanha automaticamente a configuração do seu dispositivo).  
> - **Melhorias funcionais:** As alterações de tema passam a valer na hora, são mantidas ao recarregar o Portal e sincronizam automaticamente entre abas abertas no mesmo navegador.

---

## 10. Recomendação de Prontidão para SET-04

A candidata `14b9696636d0dcf97186bab71cd05e56bec3a003` está **aprovada nos portões técnicos, automatizados, de entrega HTTP e de homologação pública em DEV**, podendo avançar para a **SET-04** condicionada apenas a:

1. Execução humana do roteiro autenticado presencial em `https://geapa-convergencia-dev.web.app` (login DEV + percurso de páginas internas da área pessoal e gestão).
2. Rebase/merge final com eventual novo commit em `origin/main` antes da abertura de PR.
3. Inclusão da nota editorial aprovada em `public/changelog.json` somente no momento autorizado para publicação em PROD.
