# Política de Versionamento, Cache e Atualização Automática da PWA GEAPA

Este documento descreve a infraestrutura transversal de consistência de cache, versionamento de ativos estáticos e atualização automática do Portal GEAPA.

## 1. Diagnóstico do problema anterior

- Em `config/prod.firebase.json`, apenas `/assets/**` possuía `Cache-Control: no-cache` e `/firebase-config.json` possuía `no-store`. Documentos raiz (`/`, `/index.html`, `/membros.html`, `/service-worker.js`, `/manifest.json` e `/style.*.css`) herdavam o padrão de `max-age=3600` do Firebase Hosting.
- Ao publicar uma nova versão do Design System, o navegador podia revalidar `/assets/act-ui/*.css` (`no-cache`) enquanto reutilizava `/style.9ae9da92320b5588.css` do cache HTTP em disco (`max-age=3600`), gerando interface híbrida até recarregamento forçado (`Ctrl+F5`).
- Adicionalmente, `public/service-worker.js` usava identificador manual e `src/session/cache-policy.mjs` apenas registrava o Service Worker sem ciclo de verificação, sem coordenação multi-aba e sem guarda para formulários em preenchimento.

## 2. Arquitetura atual

### 2.1 Políticas de cache HTTP (`config/prod.firebase.json`)
- `/**`: `Cache-Control: no-cache`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`. Garante revalidação ETag/`304 Not Modified` para HTML, raiz `/`, `/service-worker.js`, `/style.*.css` e módulos JS em `/assets/**`.
- `/assets/fonts/**`: `public, max-age=31536000, immutable` (referenciadas com `?v=<sha12>`).
- `/assets/icons/**` e `/assets/img/**`: `public, max-age=604800` (referenciadas com `?v=<sha12>`).
- `/release-version.json` e `/firebase-config.json`: `no-store`.

### 2.2 Versionamento determinístico no build (`scripts/build.cjs`)
1. Todos os arquivos estáticos e módulos compilados recebem hash SHA-256 truncado para 12 caracteres hexadecimais.
2. `dist/{env}/assets/act-ui/tokens.css` recebe `?v=<sha12>` nas fontes locais `Inter`.
3. `dist/{env}/index.html` e `dist/{env}/membros.html` recebem `<meta name="geapa-release" content="<releaseId>">` e `?v=<sha12>` em todas as referências locais de `<link>`, `<script>` e `<img>`. Ativos inalterados preservam exatamente o mesmo `?v=<sha12>`.
4. `dist/{env}/release-version.json` é gerado de forma determinística (sem timestamps) com `releaseId`, `cacheName` (`geapa-static-<releaseId>`) e mapa `assets` para validação de versão.
5. `dist/{env}/service-worker.js` recebe `BUILD_RELEASE_ID` e `STATIC_VERSIONS` diretamente do build (sem nome manual de cache).

### 2.3 Service Worker (`public/service-worker.js`)
- Armazena **exclusivamente** ativos públicos estáticos listados em `STATIC` (CSS, fontes, bootstrap visual `/assets/act-ui/theme-init.js`, loader SVG e ícones).
- **Compatibilidade entre versões:** na atualização entre releases do Service Worker, versões antigas e novas de HTML ou caches permanecem compatíveis porque `theme-init.js` lê apenas a chave local `geapa.ui.theme` com fallback seguro para `'system'` e nenhum dado pessoal ou institucional é armazenado em `STATIC`.
- **Nunca** armazena HTML (`/`, `/index.html`, `/membros.html`), `/firebase-config.json`, `/release-version.json`, respostas de API, tokens ou dados institucionais.
- Na instalação, realiza pré-cache via `Request(..., { cache: 'no-cache' })` para impedir cópia de cache HTTP obsoleto. Em instalações iniciais ou transição a partir de cache legado `geapa-ds-v2-*`, ativa imediatamente (`skipWaiting`); em atualizações posteriores entre versões `geapa-static-*`, aguarda comando `{ type: 'SKIP_WAITING' }` do controlador.
- Na ativação, remove todos os caches `geapa-*` diferentes do `CACHE` atual e assume os clientes (`clients.claim()`).
- No `fetch`: utiliza estratégia **cache-first** apenas quando `?v=<hash>` coincide exatamente com `STATIC_VERSIONS[pathname]`, e **network-first** com `{ cache: 'no-cache' }` nos demais casos da allowlist.

### 2.4 Atualizador transversal da PWA (`src/components/pwa-updater.mts` + `src/session/cache-policy.mjs`)
- Registrado por `startPublicPwa()` no boot do Portal principal e em `membros.html`.
- Verifica novas versões via `registration.update()` e consulta `no-store` a `/release-version.json` (comparado contra `<meta name="geapa-release">`) na abertura, ao retomar visibilidade/foco, em trocas de rota (`hashchange`), ao voltar online e em intervalo periódico (com debounce mínimo de 60s).
- Coordena múltiplas abas abertas via `BroadcastChannel('geapa-pwa-update')` e escuta `controllerchange`, protegida contra loops por `sessionStorage` (`geapa.pwa.reloadedRelease`).
- Antes de recarregar automaticamente, `canSafelyAutoReload()` verifica:
  - ausência de campos modificados/preenchidos em formulários visíveis ou estado `[data-editing="true"]`;
  - ausência de modais/diálogos abertos;
  - ausência de carregamentos ativos (`aria-busy="true"`) ou journals operacionais pendentes (`geapa.cf.pending.v1.*`).
- Quando há edição ou operação em curso, o reload automático é adiado e o Portal exibe um aviso discreto em Design System V2 (`#geapa-pwa-update-banner`) com opção `"Atualizar agora"` e `"Depois"`.

## 3. Sidebar e `prefers-reduced-motion: reduce`

Regras `@media(prefers-reduced-motion:reduce)` em `src/styles/design-system.css` devem remover exclusivamente animações e transições (`transition: none`), sem aplicar `transform: translateX(...)` nem ocultar `.portal-sidebar`, preservando a visibilidade da sidebar (expandida e recolhida) em desktop e o drawer funcional em mobile.

## 4. Histórico de atualizações e "O que há de novo"

- **Fonte editorial (`public/changelog.json`):** lista cronológica estática em JSON versionada no Portal (`schemaVersion: 1`, `currentEditorialId`, `updates[]` com `id`, `releaseRef`, `publishedDate`, `title`, `summary` e categorias `design`, `functional` e `technical`), servida fora do cache do Service Worker com `Cache-Control: no-cache` e sem qualquer leitura/escrita em Firestore ou Core.
- **Separação entre versão técnica e editorial:** `scripts/build.cjs` calcula `releaseId` determinístico sem circularidade com `/changelog.json`, propaga `editorialReleaseId` em `/release-version.json` e injeta `<meta name="geapa-editorial-release">` em `index.html` e `membros.html`. Correções técnicas menores mantêm o mesmo `currentEditorialId` vigente sem multiplicar registros artificiais.
- **Integração no aviso adiado (`src/components/pwa-updater.mts`):** quando há atualização com notas editoriais diferentes da versão instalada e o reload foi adiado por formulário ou operação em curso, o banner `#geapa-pwa-update-banner` exibe de forma não bloqueante o resumo **"O que há de novo"** e o atalho `"Ver histórico completo"`. A atualização automática quando ocioso e o comportamento sem notas permanecem preservados sem confirmação obrigatória.
- **Consulta permanente (`src/components/changelog-viewer.mts`):** acessível no menu da conta pelo item `"Histórico de atualizações"` (`#historico-atualizacoes`), exibindo a versão instalada de forma discreta e todas as entradas em ordem cronológica decrescente via diálogo acessível em Design System V2 (`#geapa-changelog-dialog`).
