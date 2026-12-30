# Desenvolvimento do Portal GEAPA

- Este repositório é a fonte oficial do frontend moderno. `legacy/` é histórico, não autoridade de publicação.
- Novos componentes e funcionalidades: TypeScript incremental, sem novo framework ou reescrita geral.
- Reutilizar Design System, menus, serviços Auth/App Check e clientes de API existentes.
- Regras institucionais, capabilities, policies, CAS e autorização pertencem a `geapaufmt/geapa-core`. Não duplicá-las aqui.
- Preservar logout explícito, restauração Firebase, revogação, isolamento de contas/ambientes, journals e recuperação pelo executor original.
- Executar `npm ci`, `npm run verify` e `node scripts/check-reproducible.cjs` antes do PR.
- Não versionar overlays nominais, tokens, credenciais, dados institucionais ou evidências privadas. Os placeholders de `config/private-parameters.json` têm valores somente fora do Git.
- Sem deploy automático. Publicação requer artefato identificado, testes, revisão e autorização explícita do ambiente. PR/merge não autoriza deploy.
- Nunca criar fatos institucionais em PROD para testar interface. Não mudar policies ou dados nesta campanha de frontend.
- Não apagar checkpoints, não fazer force-push e não restaurar um main antigo sobre uma publicação mais recente.

## Eficiência de contexto e tratamento de legado

- `geapa-core` e `geapa-portal` são os únicos repositórios operacionais do GEAPA.
- Consultar prioritariamente os arquivos diretamente relacionados à tarefa.
- Evitar leituras integrais dos repositórios, auditorias abrangentes e investigações repetitivas sem necessidade concreta.
- Consultar repositórios arquivados, documentação histórica e checkpoints somente quando houver necessidade específica.
- Não utilizar implementações legadas como autoridade operacional ou normativa.
- Priorizar simplicidade, reutilização, eliminação de redundâncias e manutenção de uma única fonte de autoridade.
- Carregar contexto complementar progressivamente, conforme a necessidade da tarefa.
- Preservar os controles de segurança, integridade, autorização, testes e rastreabilidade existentes.

## Design System V2 (uso obrigatório)

Novas funcionalidades, rotas e ajustes de interface no Portal GEAPA **DEVEM** reutilizar a linguagem visual consolidada em [docs/DESIGN-SYSTEM.md](docs/DESIGN-SYSTEM.md):

- **Design Tokens (`src/styles/tokens.css`):** único local permitido para cores, tipografia (`Inter` local), espaçamentos, raios e elevações. Proibido declarar cores hexadecimais literais ou tokens paralelos fora de `tokens.css`.
- **Suporte Obrigatório aos Temas Claro e Escuro:** toda interface nova ou alterada deve funcionar integralmente nos temas Claro (`:root`) e Escuro (`:root[data-theme="dark"]`) utilizando exclusivamente tokens semânticos (`--geapa-surface-*`, `--geapa-text-*`, `--geapa-border-*`, `--geapa-action-*`, `--geapa-status-*`). É proibido referenciar tokens primitivos `--geapa-p-*` fora de `tokens.css`, assumir superfícies claras em CSS/SVG ou duplicar preferências locais de aparência fora de `src/session/theme-init.js` (`geapa.ui.theme`).
- **Biblioteca de Componentes (`src/components/design-system.mts` / `ds-*.mts`):** reutilizar cabeçalhos, botões, cartões, badges, diálogos, tabelas, callouts, skeletons e recibos via `PortalDesign` / módulos `ds-*`.
- **7 *Page Patterns*:** adotar `patternList`, `patternDetail`, `patternForm`, `patternDashboard`, `patternLibrary`, `patternSettings` ou `patternEditorial` sobre o canvas aberto `#F5F7F6`.
- **Contêiner Global Centralizado:** utilizar o contêiner compartilhado `.portal-body` + `.portal-shell` (`--geapa-container-max: 1200px`) centralizado na área útil com `--geapa-page-gutter` responsivo (`32px` desktop, `24px` tablet, `16px` mobile) e conteúdo interno alinhado à esquerda, sem wrappers ou regras de margem divergentes por rota.
- **Iconografia SVG Canônica:** utilizar exclusivamente `icon(...)` (`ds-icons.mts` — SVG Lucide local). Proibido usar emojis funcionais na interface.
- **Formatação de Datas:** utilizar `formatDatePtBr` e `formatDateTimePtBr` (ou equivalentes em `pt-BR` / Cuiabá `-04:00`), vedada a exibição de timestamps ISO crus ao usuário.
- **Indicadores Semânticos:** mapear estados exclusivamente por `statusToneFor` e `statusBadge` com divulgação progressiva de detalhes técnicos via `techDetails`.
- **Acessibilidade, Responsividade e CI:** atender contraste WCAG 2.2 AA, alvos táteis mínimos de `44px`, navegação por teclado (`Escape` e retorno de foco em modais/menus) e preservar verdes os guardrails automatizados em `tests/design-system-v2.test.cjs`. Qualquer exceção técnica deve ser justificada e documentada explicitamente em `docs/design-v2/`.

## Notas de atualização e histórico de versões

Publicações que introduzam mudanças relevantes para os usuários do Portal GEAPA devem incluir ou atualizar o registro editorial correspondente em `public/changelog.json` (atualizando `currentEditorialId` para o identificador mais recente apenas quando houver mudança efetivamente publicada/pronta para o usuário).

Para evitar omissões, todo PR que altere arquivos perceptíveis ao usuário (`src/`, `public/`, `config/variants/`) é validado automaticamente por `scripts/check-editorial-governance.cjs --pr-check` e deve atender **uma** das três condições:

1. Atualizar `public/changelog.json` com a nota correspondente;
2. Justificar explicitamente ausência de impacto editorial no corpo do PR (`Editorial-Impact: none — <motivo com >= 15 caracteres>` ou `Impacto-Editorial: nenhum — <motivo>`);
3. Registrar ou referenciar uma nota consolidada pendente em `docs/editorial/pending-release-notes.json` (`Editorial-Pending: <id>` ou `Pendencia-Editorial: <id>`).

Funcionalidades em homologação, pilotos fechados ou ainda não disponíveis em PROD **não** devem ser anunciadas em `public/changelog.json`: prepare o rascunho em `docs/editorial/pending-release-notes.json` com status `GATED_BY_CONTROL` ou `READY_FOR_PROD_PROMOTION`. Antes de qualquer promoção para PROD, executar `node scripts/check-editorial-governance.cjs --pre-prod-check` para garantir que nenhuma nota `READY_FOR_PROD_PROMOTION` ficou pendente de publicação.

As notas registradas devem:

- Utilizar linguagem clara, institucional e acessível, explicando o que mudou, os benefícios e onde encontrar a funcionalidade, evitando jargões técnicos desnecessários.
- Descrever exclusivamente mudanças efetivamente implementadas e publicadas.
- Evitar commits, PRs, campanhas, identificadores internos, infraestrutura, vulnerabilidades, credenciais e dados pessoais.
- Organizar as melhorias por categoria (`design` para Design e experiência, `functional` para Melhorias funcionais e `technical` para Melhorias técnicas).

## Governança de convergência

- A documentação transversal oficial (roadmap, inventário, decisões, estado operacional e protocolo) reside em `geapaufmt/geapa-core` (`docs/governance/`), referenciada neste repositório por [docs/CONVERGENCE-GOVERNANCE.md](docs/CONVERGENCE-GOVERNANCE.md). Não duplicar o registro canônico aqui.
- Campanhas funcionais relevantes devem: (1) consultar as decisões aplicáveis; (2) identificar trabalhos anteriores aproveitáveis; (3) verificar dependências e conflitos; (4) iniciar sempre a partir da baseline oficial atual de `main`; e (5) coordenar a atualização dos registros transversais afetados no Core ao concluir entregas materiais.
- Ajustes cosméticos, editoriais ou internos sem impacto funcional, arquitetural ou de baseline não exigem atualização do roadmap nem do registro. Não há etapas intermediárias adicionais de aprovação para decisões técnicas ordinárias.
