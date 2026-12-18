# GEAPA-PORTAL-SETTINGS-V1 — Relatório de Saneamento SET-04-R e Diagnóstico de Integração

> **Campanha:** `GEAPA-PORTAL-SETTINGS-V1` — Etapa **SET-04-R (Saneamento da revisão e preparação para integração definitiva)**  
> **Worktree exclusiva:** `c:\GEAPA-NOVO\repos\geapa-portal-settings-v1`  
> **Branch / PR:** `feature/portal-settings-v1` · [`geapaufmt/geapa-portal#109`](https://github.com/geapaufmt/geapa-portal/pull/109)  
> **Baseline `origin/main` reconciliada:** `d9c33369b40f9f70592892b8d02011ebf5670215` (PR `#108`, Etapa 3D.3-R)  
> **Commit das correções SET-04-R:** `a42b4a9ce9908779e7bffabcc48dcf34d8fb847d`  
> **URL DEV revalidada:** `https://geapa-convergencia-dev.web.app/#/configuracoes` (`releaseId: 8d5cd8a33936`, `editorialReleaseId: 2026.12.18.1`)  
> **Decisões:** **GO** para merge do PR `#109` em `main` (aguardando autorização explícita) · **NO-GO** para publicação imediata em PROD a partir de `main` enquanto o Core PROD permanecer na Etapa `3A–3B` (`d589f3b`)

---

## 1. Reconciliação Inicial

- **`origin/main`:** mantido em `d9c33369b40f9f70592892b8d02011ebf5670215` (PR `#108`), sem commits novos após a SET-04 e sem novos PRs concorrentes abertos.
- **Branch `feature/portal-settings-v1`:** partiu de `14eb4993ca9d1aaa6dff5f2e4bc17b78a6cc9394` e preservou integralmente as funcionalidades de Configurações (`#/configuracoes`), motor multi-tema, registro editorial `2026.12.18.1`, limpeza de binários PNG e alterações incorporadas dos PRs `#106`, `#107` e `#108`.
- **Ambiente DEV pré-intervenção:** confirmado no release `94aa2e9cf427` (`versions/09c67b560d0b4e0d`), sem sobrescritas externas.

---

## 2. Correções Realizadas nos Apontamentos do PR `#109`

### 2.1 Apontamento 1 — Preferência em memória quando `localStorage` falha (`#discussion_r4980391685`)
- **Arquivo:** `src/session/theme-init.js`
- **Defeito original:** `setPreference()` tentava gravar no `localStorage` e chamava `applyTheme()`, mas `readPreference()`, `getSnapshot()`, `onMediaChange` e `handleStorageSync()` voltavam a ler `localStorage.getItem('geapa.ui.theme')`, revertendo para `'system'` e permitindo sobrescrita pelo evento `matchMedia` quando a leitura/escrita falhava ou `localStorage` lançava `SecurityError`.
- **Correção (`a42b4a9`):**
  - Introduzida `readStoredPreference()` encapsulando inclusive o getter `global.localStorage` em `try/catch` (`{ ok, value }`).
  - Estado autoritativo em memória `currentPreference` inicializado a partir de `readStoredPreference()` (padrão `'system'`).
  - `readPreference()`, `getSnapshot()`, `applyTheme()`, `setPreference()` e `onMediaChange` operam sempre sobre `currentPreference`.
  - `handleStorageSync(event)` sincroniza abas via `event.newValue` quando `event.key === 'geapa.ui.theme'`, reverte a `'system'` em remoção (`newValue === null`) ou limpeza global (`event.key === null`), ignora chaves não relacionadas e nunca perde `currentPreference` em falhas de leitura.
  - Preservadas inicialização síncrona pré-`<body>` sem FOUC, segurança CSP, persistência quando disponível e compatibilidade da API congelada `window.GeapaTheme`.

### 2.2 Apontamento 2 — Contraste de `.privacy-self-feedback` e auditoria transversal (`#discussion_r4980391704`)
- **Arquivo:** `src/styles/member-flows.css` (linha 850)
- **Defeito original:** `.privacy-self-feedback` utilizava `color: var(--geapa-brand-primary)` (`#277D52` sobre cartão `#202A25` no tema escuro -> razão `2.92:1` < `4.5:1`).
- **Correção (`a42b4a9`):** migrado para `color: var(--geapa-text-link)` (`#1F6B45` -> `6.49:1` no cartão claro; `#93CDA7` -> `8.48:1` no cartão escuro `#202A25`), mantendo `.privacy-self-feedback[data-state='error']` com `var(--geapa-status-error-fg)` (`#8C2424` `7.27:1` claro; `#F6B0B0` `8.16:1` escuro) e sem alterar regras de negócio ou comportamento da área de privacidade.
- **Auditoria adicional de consumidores de tokens de marca como foreground textual:**
  - Varredura integral de todas as declarações `color:` em `src/styles/*.css` e de eventuais cores inline nos arquivos dos PRs `#106`/`#108` (`member-privacy-section.mts`, `profile.mjs`, `document-manifestations-dialog.mjs/mts`, `member-manifestations-section.mts`).
  - **Resultado:** `.privacy-self-feedback` era a **única** ocorrência restante utilizando token de preenchimento de marca (`--geapa-brand-primary`) como cor de texto; todas as demais ocorrências já utilizam tokens semânticos textuais (`--geapa-text-*`, `--geapa-brand-earth-text`, `--geapa-status-*-fg`, `--geapa-action-*-fg`).
- **Higiene adicional no mesmo commit:** substituída referência de conta operacional por `<conta-autorizada>` no exemplo de comando em `docs/settings-v1/SET-04-RELATORIO-ENCERRAMENTO.md`.

---

## 3. Evidências dos Testes de Regressão e Verificações Locais

### 3.1 Reprodução comprovada ANTES da correção
Foram adicionados testes dedicados em `tests/portal-settings.test.cjs`, `tests/design-system-v2.test.cjs` e `e2e/local/portal-settings-theme.e2e.cjs` e executados antes das alterações em `src/session/theme-init.js` e `src/styles/member-flows.css` (`PRE_FIX_TEST_EXIT=1`):
- `SET-04-R guardrails: non-text brand fill tokens cannot be used as foreground text...` **FALHOU** detectando `['color: var(--geapa-brand-primary']` em `member-flows.css`.
- `theme-init retains in-memory preference across getSnapshot, OS changes, subscribers, and return to system under read/write/unavailable storage failures` **FALHOU** (`'system' !== 'dark'` na falha de leitura em `getSnapshot()`/`readPreference()`).
- `portal-settings UI preserves in-memory selection across route unmount/remount under denied storage` **FALHOU** (`'light' !== 'dark'` após transição de rota + mudança do SO com storage negado).

### 3.2 Resultados APÓS a correção

| Verificação | Escopo / Cobertura | Resultado observado |
|---|---|---|
| `node --test tests/portal-settings.test.cjs tests/design-system-v2.test.cjs` | Falha isolada de leitura (`getItem`), falha isolada de escrita (`setItem` com valor antigo no storage), storage indisponível (`SecurityError` e `undefined`), preferência explícita + mudança do SO, retorno voluntário ao modo `Sistema`, sync entre abas, unmount/remount da UI em JSDOM, guardrail CSS global e contraste `.privacy-self-feedback` claro/escuro | **PASS — 17/17** (`0 fail`) |
| `npm ci` | Reinstalação limpa via `package-lock.json` | **PASS** (`exit 0`, 65 pacotes) |
| `npm run verify` | `tsc --noEmit` + `scripts/build.cjs` + `tests/*.test.cjs` | **PASS — 674/674** (`0 fail`, `0 skipped`, `6038.0ms`) |
| `node scripts/check-reproducible.cjs` | Determinismo byte a byte DEV (`8d5cd8a33936`) e PROD (`7b4619a6e013`) | **PASS — `REPRODUCIBLE_BUILD_PASS`** |
| `npm run test:e2e:local` | Chromium real em `dist/dev`: inclui cenário dedicado de `localStorage` negado (`SecurityError`), seleção `Escuro`, troca SO para `light`, saída para `#/tela-acesso` e retorno a `#/configuracoes`, retorno a `Sistema` e `0` violações CSP + suíte PWA V1->V2 | **PASS — 2/2** (`portal-settings-theme.e2e.cjs` `6298.0ms` + `pwa-upgrade.e2e.cjs` `12754.9ms`) |
| `git diff --check` | Integridade de whitespace e fim de linha em todo o diff | **PASS** (`exit 0`) |
| Varredura de segredos e PII | Inspeção de `git diff origin/main` para chaves, tokens e contas | **PASS (`SECRET_PII_SCAN_PASS`)** |

---

## 4. Revalidação do Ambiente DEV

- **Publicação exclusiva do Hosting DEV (`geapa-convergencia-dev`):**
  - Build privado DEV gerado sobre `a42b4a9` com overlay privado externo.
  - `releaseId`: **`8d5cd8a33936`** · `editorialReleaseId`: **`2026.12.18.1`** · `cacheName`: `geapa-static-8d5cd8a33936`
  - **Firebase Release:** `sites/geapa-convergencia-dev/releases/1797614364563000` (`2026-12-18T17:19:24.563Z`)
  - **Firebase Version:** `sites/geapa-convergencia-dev/versions/2aa9df7f0899cc8b`
  - **Rollback exclusivo de Hosting DEV preservado:** `sites/geapa-convergencia-dev/versions/09c67b560d0b4e0d` (SET-04 anterior) e `versions/1d7d01dbdd38feeb` (PR `#108`).
  - **SHA-256 de `build/dev-manifest.json`:** `5499c206a61064876dfe869b13b530edfbd20ae53a18a2e51149a2b52851bbb8`
- **Verificações sobre DEV live (`https://geapa-convergencia-dev.web.app`):**
  - `node scripts/verificar-entrega-dev.cjs build/dev-manifest.json`: **PASS — `211 respostas HTTP verificadas`** (tamanho e SHA-256).
  - `npm run test:e2e:dev`: **PASS — 1/1** (`10662.2ms`).
  - **Teste real em Chromium com armazenamento bloqueado contra DEV live:** `SecurityError` em `localStorage`, seleção explícita `Escuro`, mudança de `colorScheme` para `light`, navegação para Login (`#/tela-acesso`) e retorno a `#/configuracoes`, seguido de retorno voluntário a `Sistema`: **PASS** (`cspCount: 0`, `pageErrorCount: 0`).
  - **Homologação autenticada direcionada em DEV (somente leitura, zero mutações):** confirmados `releaseId="8d5cd8a33936"`, `data-theme="dark"`, renderização em modo escuro de `#/app/meu-perfil` -> `8. Privacidade e Meus Dados` (exibindo o callout de ambiente sem desvios de contraste/overflow) e ida/volta `#/configuracoes` -> `#/inicio` -> `#/configuracoes` com `"Escuro"` ativo e selecionado (`0` erros de console, `0` violações de CSP).

---

## 5. Estado da Revisão, Discussões e CI do PR `#109`

- **Nova revisão solicitada (`@codex review`, comment `7848039664`):** concluída sobre `a42b4a9ce9` pelo `chatgpt-codex-connector[bot]` ([comment `7848077232`](https://github.com/geapaufmt/geapa-portal/pull/109#issuecomment-7848077232)): **`Didn't find any major issues. Breezy!`** (`has_any_findings: false`, `has_unresolved_findings: false`).
- **Discussões originais respondidas e resolvidas após comprovação:**
  - Thread `PRRT_kwDOSQyQL87GN4lh` (`4980391685` — `theme-init.js`): respondida (`4980942696`) e **resolvida (`isResolved: true`)**.
  - Thread `PRRT_kwDOSQyQL87GN4lr` (`4980391704` — contraste `.privacy-self-feedback`): respondida (`4980942983`) e **resolvida (`isResolved: true`)**.
- **CI (`Portal source verification` / `verify`):** aprovado em `42s` sobre `a42b4a9` ([run `50348714808`](https://github.com/geapaufmt/geapa-portal/actions/runs/50348714808/job/155320024151)) e revalidado sobre o commit final deste relatório.
- **Compatibilidade com `origin/main`:** `d9c33369b40f9f70592892b8d02011ebf5670215` segue como head oficial sem conflitos (`mergeable: MERGEABLE`).

---

## 6. Diagnóstico Somente Leitura: Portal Integrado (`main` + `#109`) × Core PROD (`d589f3b`)

Inspeção direta somente leitura entre `geapa-core` no commit PROD (`d589f3b674d02b270444687be9860617304808cc`, Etapa `3A–3B`, revisão Cloud Run `geapacommand-00074-zos`) e `origin/main` do Core (`d95b04b`, contendo `3C-R`, `3D.3` e `3D.3-R`) cruzada com os consumidores do Portal (`main` `d9c3336`):

1. **Regras do Firestore (`firestore.rules`):** zero diferenças entre `d589f3b` e `d95b04b`; tanto `3C-R` quanto `3D.3`/`3D.3-R` operam via backend Node (`specializedReaders`), e não por escrita direta no cliente.
2. **Contratos e ações inexistentes no Core PROD `d589f3b` (`0` ocorrências encontradas):**
   - **Etapa 3C-R (`institutional/219_document_manifestations.gs`, `backend/functions-node/src/document-manifestations.cjs`):** endpoints `/documentos/manifestacoes/status`, `/documentos/manifestacoes/historico`, `/documentos/manifestacoes/registrar`, `/documentos/manifestacoes/arquivo` e `/admin/gestao-institucional/manifestacoes/resumo`; documento de controle `institutionalManifestationControl/current` (`institutional-manifestation-control-v1`, `appCheck.mode === 'REQUIRED'`, `enabled === true`).
   - **Etapas 3D.3 e 3D.3-R (`members/117_member_privacy_self.gs`, `backend/functions-node/src/privacy-self.cjs`):** endpoints `/privacidade/resumo`, `/privacidade/preferencias`, `/privacidade/imagem`, `/privacidade/apresentacoes/revogar`, `/privacidade/exportar` e rate-limit `memberPrivacyRate/PRV_EXP_*`; documento de controle `memberPrivacyControl/current` (`member-privacy-control-v1`, `enabled === true`, `browserEnabled === true`, `appCheck.mode === 'REQUIRED'`).
3. **Impacto real em PROD caso o Portal `main` seja publicado antes do Core PROD:**
   - `/documentos/manifestacoes/status` degrada silenciosamente (`try/catch`), mas `member-manifestations-section.mts:215–218` passa a exibir *"Não foi possível consultar seu histórico documental neste momento."* em `Meu perfil`.
   - `member-privacy-section.mts:571–578` só exibe o callout amigável quando o backend responde `errorCode === 'PILOT_DISABLED'`; contra `d589f3b` (ação inexistente), cai na mensagem genérica *"Controles de privacidade temporariamente indisponíveis."*
   - **Regressão funcional crítica (PR `#108` em `src/session/profile.mjs:72–98`):** o PR `#108` removeu o campo `optionalCommunications` do formulário `"Editar meu perfil"` (e de `profilePatch`) para centralizá-lo em `8. Privacidade e Meus Dados` (`/privacidade/preferencias`). Como o Core PROD `d589f3b` não possui `/privacidade/preferencias`, membros em PROD perderiam a capacidade de alterar `Comunicações não essenciais`.

### 6.1 Especificação para atualização documental da governança no Core (somente pós-merge do `#109`)
Nenhuma edição foi realizada em `geapa-core` nesta etapa. Após o merge autorizado do PR `#109` no Portal, abrir PR documental dedicado em `geapa-core` editando exclusivamente o registro canônico `docs/governance/convergence-registry.json`:
- Atualizar `authorities.portalMainHead` e `BASE-02`/`BASE-05` para o commit de merge em `geapa-portal` `main`;
- Registrar `CAMP-15` (`GEAPA-PORTAL-SETTINGS-V1`) em `campanhas` (estado `INTEGRATED` / `DEV_VALIDATED`, `prod: NOT_DEPLOYED` até alinhamento PROD, escopo `#/configuracoes` + sistema multi-tema Claro/Escuro/Sistema + obrigatoriedade de validação independente nos dois temas pelo Design System V2 + ausência de alterações funcionais no Core);
- Regenerar os documentos derivados automaticamente via `node scripts/governance/generate-convergence-artifacts.cjs` e validar integralmente via `node scripts/governance/verify-convergence.cjs` (sem editar `derived/RESUMO-CONVERGENCIA-DERIVADO.md` manualmente).

---

## 7. Decisão GO / NO-GO Fundamentada

- **Merge do PR `#109` em `geapaufmt/geapa-portal` `main`:** **GO (Recomendado)**  
  - Ambos os apontamentos P2 foram corrigidos (`a42b4a9`), reproduzidos e cobertos por testes unitários, guardrails CSS e E2E Chromium real; a nova revisão do Codex concluiu sem achados (`7848077232`); todas as discussões foram resolvidas; DEV `8d5cd8a33936` passou 100% em entrega HTTP, E2E DEV, teste de storage bloqueado e homologação autenticada; CI verde e `origin/main` sem conflitos. **Aguarda apenas autorização explícita de merge.**
- **Publicação imediata do Hosting PROD a partir de `main`:** **NO-GO (Bloqueado por dependência de backend PROD)**  
  - Publicar `main` (`d9c3336` + `#109`) contra o Core PROD `d589f3b` introduziria degradação na seção 7 (`Meu perfil`) e remoção da edição autônoma de `optionalCommunications` introduzida pelo PR `#108`. A futura publicação em PROD requer atualização prévia e coordenada do Core PROD compatível com `3C-R`, `3D.3` e `3D.3-R` (com seus respectivos documentos de controle/ativação) além das autorizações explícitas de ambiente, manifesto e rollback de Hosting PROD.
