# Exceção Técnica Documentada — Alvos de Links do Rodapé em Desktop (`pointer: fine`)

**Referência:** `AGENTS.md` (Design System V2 — exceção documentada em `docs/design-v2/`) e Etapa 3A–3B (`GEAPA-DATA-PRIVACY-2026`).

1. **Escopo da exceção:** Aplica-se exclusivamente aos links textuais em linha e à ação terciária `O que há de novo` dentro de `.portal-footer` em dispositivos desktop com apontamento preciso (`pointer: fine` / mouse), visando manter a altura vertical do rodapé público proporcional (~`220–270 px` no desktop sem altura fixa).
2. **Garantia integral em dispositivos táteis (`pointer: coarse`):** Em `src/styles/design-system.css`, `@media (pointer: coarse)` restaura explicitamente `min-height: var(--geapa-control-min-height)` (`44px`) para `.geapa-footer-links a`, `.geapa-footer-auth-nav a` e `.geapa-footer-changelog-btn`.
3. **Conformidade de acessibilidade:** Contraste WCAG 2.2 AA, anel `:focus-visible`, navegação por teclado, separação vertical adequada e ausência de overflow horizontal permanecem preservados em todos os viewports.
