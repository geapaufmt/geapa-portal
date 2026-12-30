## Resumo

<!-- Descreva objetivamente o que mudou e como foi validado. -->

## Governança Editorial (`O que há de novo` / Histórico de atualizações)

Se este PR alterar arquivos perceptíveis ao usuário (`src/`, `public/`, `config/variants/`), o CI exige **uma** das três opções abaixo:

- [ ] **Atualizou `public/changelog.json`** (com `currentEditorialId` apontando para o registro mais recente e linguagem institucional sem dados internos).
- [ ] **Registrou/vinculou pendência editorial consolidada** (funcionalidade ainda em homologação, piloto ou publicação consolidada pendente):
  <!-- Descomente e preencha com o ID em docs/editorial/pending-release-notes.json -->
  <!-- Editorial-Pending: pending-id -->
- [ ] **Sem impacto editorial perceptível ao usuário** (ex.: refatoração interna, teste, ajuste de build):
  <!-- Descomente e informe justificativa com ao menos 15 caracteres -->
  <!-- Editorial-Impact: none — Descreva objetivamente o motivo -->

## Verificações

- [ ] `npm run verify`
- [ ] `node scripts/check-reproducible.cjs`
- [ ] `node scripts/check-editorial-governance.cjs --validate-only`
