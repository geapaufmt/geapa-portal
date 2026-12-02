# Proposta de Identidade Visual, Tipografia, Iconografia e Design Tokens V2

**Worktree:** `C:\GEAPA-NOVO\repos\geapa-portal-design-v2`

---

## 1. Direção de Identidade Visual

O Design System V2 posiciona o Portal GEAPA como uma **plataforma acadêmica, científica e institucional contemporânea das Ciências Agrárias** (UFMT).

- **Logotipo institucional:** preservado integralmente (`public/assets/icons/icon-192.png` / `icon-512.png`), com área de respiro mínima e sem distorção ou recoloração.
- **Princípio cromático:** abandono do verde saturado `#167D0A` em grandes blocos e cabeçalhos agressivos. O **verde profundo `#183F32`** e o **verde institucional `#1F6B45`** assumem a identidade primária; superfícies permanecem neutras (`#FFFFFF` e `#F5F7F6`); o **terra `#8A6545`** entra de modo discreto em selos institucionais, filetes sutis, indicadores de ciclo/eixo e subtítulos de contexto (`eyebrow`), usando `#6E4E33` quando aplicado em texto pequeno sobre fundo claro.
- **Princípio de contenção visual:** eliminação de bordas decorativas repetitivas (`border-top: 3px solid brown` em todos os cards), redução de negrito excessivo (uso de pesos `400`, `500` e `600`, reservando `700` apenas a títulos hero/KPIs) e sombras suaves quase imperceptíveis.

### 1.1 Verificação de Contraste WCAG 2.2 AA da Paleta Proposta

| Papel | Primeiro plano | Fundo | Razão medida | Status WCAG 2.2 |
|---|---|---|---:|---|
| Texto principal em superfície | `#202A25` | `#FFFFFF` | **14,80:1** | AA / AAA |
| Texto principal em canvas | `#202A25` | `#F5F7F6` | **13,75:1** | AA / AAA |
| Texto secundário refinado (superfície) | `#525E58` | `#FFFFFF` | **6,77:1** | AA (recomendado sobre `#64716A` em texto 12px) |
| Texto secundário refinado (canvas) | `#525E58` | `#F5F7F6` | **6,29:1** | AA |
| Texto secundário referência (14px+) | `#64716A` | `#FFFFFF` | **5,11:1** | AA (4,75:1 em `#F5F7F6`) |
| Ação primária / link institucional | `#1F6B45` | `#FFFFFF` | **6,47:1** | AA |
| Texto em botão primário | `#FFFFFF` | `#1F6B45` | **6,47:1** | AA |
| Texto em sidebar verde profundo | `#FFFFFF` / `#DCEBE0` | `#183F32` | **11,69:1 / 9,47:1** | AA / AAA |
| Badge verde institucional | `#183F32` | `#DCEBE0` | **9,47:1** | AA / AAA |
| Terra institucional (destaque/ícone) | `#8A6545` | `#FFFFFF` | **5,21:1** | AA |
| Terra escuro (texto pequeno / eyebrow) | `#6E4E33` | `#FFFFFF` | **7,50:1** | AA / AAA |
| Foco em superfície clara (`--geapa-focus-ring-color`) | `#1F6B45` | `#FFFFFF` / `#F5F7F6` | **6,47:1 / 5,99:1** | AA (≥3:1 SC 1.4.11) |
| Foco em superfície escura (`--geapa-focus-ring-on-dark`) | `#DCEBE0` | `#183F32` | **9,47:1** | AAA (≥3:1 SC 1.4.11) |
| Borda de campo/controle (`--geapa-border-control`) | `#83918A` | `#FFFFFF` | **3,18:1** | AA (≥3:1 SC 1.4.11) |

> [!NOTE]
> **Padrão de conforto de alvos interativos (`44×44 px`):** adotado como padrão ergonômico do produto para botões principais, cabeçalho, modais e controles móveis (superando o mínimo WCAG 2.2 AA SC 2.5.8 de `24×24 px` e alinhado ao conforto AAA SC 2.5.5). Controles compactos auxiliares em desktop (ex.: chips ou ações secundárias espaçadas) mantêm no mínimo `36 px` com espaçamento seguro ≥ `8 px`.

---

## 2. Avaliação da Tipografia Principal (`Inter`)

| Critério | Avaliação técnica para o Portal GEAPA |
|---|---|
| **Legibilidade** | Excelente abertura de caracteres (`x-height` generosa), diferenciação nítida entre `I`, `l` e `1`, e suporte a `font-variant-numeric: tabular-nums` para datas, frequências, revisões, horas e hashes SHA-256. |
| **Licenciamento** | **SIL Open Font License (OFL) 1.1** — livre para distribuição comercial, acadêmica e institucional sem restrições de servidor. |
| **Desempenho e CSP** | A CSP atual (`default-src 'self'`) **proíbe CDNs externos** (como Google Fonts). A solução recomendada é hospedar **localmente** em `public/assets/fonts/` apenas 2–3 arquivos `.woff2` (ou `InterVariable.woff2` subset `latin` + `latin-ext`, ~95–110 KB com `font-display: swap`), pré-carregados e cacheados pelo Service Worker. |
| **Fallback seguro** | `'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif` — garante renderização limpa caso a fonte ainda esteja carregando. |
| **Variante editorial (Direção B)** | Na Direção B, títulos de destaque combinam serifa editorial (`'Source Serif 4'`, fallback `'Georgia', serif`) mantendo `Inter` para interface, tabelas e formulários. |

---

## 3. Especificação de Iconografia SVG

**Recomendação:** adotar o conjunto **Lucide Icons** (licença ISC) compilado em **módulo TypeScript local (`src/components/icons.mts`)** com SVG inline estritamente sanitizado (zero dependência de CDN e zero runtime externo).

- **Grade e traço padrão:** `viewBox="0 0 24 24"`, `fill="none"`, `stroke="currentColor"`, `stroke-width="1.75"`, `stroke-linecap="round"`, `stroke-linejoin="round"`.
- **Tamanhos canônicos:**
  - `16px` (`--geapa-icon-sm`): badges de status, metadados de card, indicador de ação restrita/info.
  - `18px` (`--geapa-icon-md`): botões padrão, itens do menu lateral, controles de formulário.
  - `20px` (`--geapa-icon-lg`): sino de notificações, botão de menu mobile, cabeçalhos de seção.
  - `24px` (`--geapa-icon-xl`): estados vazios e cabeçalhos de diálogo prioritário.
- **Mapeamento obrigatório de substituição de emojis:**
  - `🔔` → `<svg>` `bell` (com badge contador separado e `aria-label` dinâmico: *"Notificações (N não lidas)"*).
  - `🔒` → `<svg>` `lock` em cor `--geapa-text-muted` / `--geapa-status-warning-fg` acompanhado de rótulo textual (*"Indisponível para seu perfil"*).
  - `ⓘ` → `<svg>` `info` em botão de `44×44px` mínimo com `aria-label`.
  - `✓` → `<svg>` `check-circle-2` ou `check` em cor semântica de sucesso + rótulo textual (nunca cor isolada).
  - `⌄` / `▾` / `×` → `<svg>` `chevron-down` (rotacionável conforme `aria-expanded`), `x`.
- **Acessibilidade:** ícones decorativos recebem `aria-hidden="true" focusable="false"`; botões exclusivamente iconográficos exigem `aria-label` descritivo e área mínima clicável de `44×44px`.
- **Conteúdo editorial:** emojis inseridos intencionalmente por editores humanos em textos públicos continuam permitidos na camada de conteúdo.

---

## 4. Especificação Preliminar de Design Tokens

Separação estrita em **Camada 1 (Primitivos)** e **Camada 2 (Semânticos)**. Módulos devem consumir **exclusivamente tokens semânticos** (preparando a árvore para eventual `[data-theme="dark"]` futuro sem reescrever componentes).

### 4.1 Camada 1 — Tokens Primitivos (`--geapa-p-*`)
```css
:root {
  /* Paleta primitiva — Verde & Agrária */
  --geapa-p-green-950: #112A22;
  --geapa-p-green-900: #183F32;
  --geapa-p-green-700: #1F6B45;
  --geapa-p-green-600: #277D52;
  --geapa-p-green-200: #B9D4C3;
  --geapa-p-green-100: #DCEBE0;
  --geapa-p-green-50:  #EFF6F1;

  /* Paleta primitiva — Terra */
  --geapa-p-earth-800: #5B3E26;
  --geapa-p-earth-700: #6E4E33;
  --geapa-p-earth-600: #8A6545;
  --geapa-p-earth-100: #F4EDE6;

  /* Neutros */
  --geapa-p-neutral-950: #161E1A;
  --geapa-p-neutral-900: #202A25;
  --geapa-p-neutral-700: #525E58;
  --geapa-p-neutral-600: #64716A;
  --geapa-p-neutral-400: #9AA69F;
  --geapa-p-neutral-300: #CFD8D3;
  --geapa-p-neutral-200: #E2E8E4;
  --geapa-p-neutral-100: #F0F3F1;
  --geapa-p-neutral-50:  #F5F7F6;
  --geapa-p-white:       #FFFFFF;

  /* Semânticas auxiliares */
  --geapa-p-amber-800: #78530A;
  --geapa-p-amber-100: #FBF3DE;
  --geapa-p-amber-300: #E5C97B;
  --geapa-p-red-800:   #8C2424;
  --geapa-p-red-700:   #A62D2D;
  --geapa-p-red-100:   #FBECEC;
  --geapa-p-blue-800:  #1B4D7A;
  --geapa-p-blue-100:  #EAF2FA;
}
```

### 4.2 Camada 2 — Tokens Semânticos (`--geapa-*`)
```css
:root {
  /* Identidade institucional */
  --geapa-brand-primary: var(--geapa-p-green-700);
  --geapa-brand-deep:    var(--geapa-p-green-900);
  --geapa-brand-soft:    var(--geapa-p-green-100);
  --geapa-brand-earth:   var(--geapa-p-earth-600);
  --geapa-brand-earth-text: var(--geapa-p-earth-700);
  --geapa-brand-earth-soft: var(--geapa-p-earth-100);

  /* Superfícies */
  --geapa-surface-canvas:  var(--geapa-p-neutral-50);
  --geapa-surface-card:    var(--geapa-p-white);
  --geapa-surface-subtle:  var(--geapa-p-neutral-100);
  --geapa-surface-overlay: rgba(24, 63, 50, 0.48);
  --geapa-surface-nav:     var(--geapa-p-green-900);

  /* Textos */
  --geapa-text-primary:   var(--geapa-p-neutral-900);
  --geapa-text-secondary: var(--geapa-p-neutral-700);
  --geapa-text-muted:     var(--geapa-p-neutral-600);
  --geapa-text-inverse:   var(--geapa-p-white);
  --geapa-text-link:      var(--geapa-p-green-700);

  /* Bordas */
  --geapa-border-subtle:        var(--geapa-p-neutral-200);
  --geapa-border-strong:        var(--geapa-p-neutral-300);
  --geapa-border-control:       #83918A; /* >= 3.18:1 sobre #FFFFFF (WCAG 2.2 SC 1.4.11) */
  --geapa-border-control-hover: var(--geapa-p-neutral-700);
  --geapa-border-brand:         var(--geapa-p-green-200);

  /* Ações */
  --geapa-action-primary-bg:       var(--geapa-p-green-700);
  --geapa-action-primary-bg-hover: var(--geapa-p-green-900);
  --geapa-action-primary-fg:       var(--geapa-p-white);
  --geapa-action-secondary-bg:     var(--geapa-p-white);
  --geapa-action-secondary-fg:     var(--geapa-p-neutral-900);
  --geapa-action-secondary-border: var(--geapa-p-neutral-300);
  --geapa-action-danger-bg:        var(--geapa-p-red-700);
  --geapa-action-danger-fg:        var(--geapa-p-white);

  /* Estados semânticos (sempre acompanhados de ícone + texto) */
  --geapa-status-success-bg: var(--geapa-p-green-100);
  --geapa-status-success-fg: var(--geapa-p-green-900);
  --geapa-status-warning-bg: var(--geapa-p-amber-100);
  --geapa-status-warning-fg: var(--geapa-p-amber-800);
  --geapa-status-error-bg:   var(--geapa-p-red-100);
  --geapa-status-error-fg:   var(--geapa-p-red-800);
  --geapa-status-info-bg:    var(--geapa-p-blue-100);
  --geapa-status-info-fg:    var(--geapa-p-blue-800);

  /* Foco (diferenciado por luminância de superfície — WCAG 2.2 SC 2.4.7 / 1.4.11) */
  --geapa-focus-ring-color:         var(--geapa-p-green-700); /* 6.47:1 sobre #FFFFFF */
  --geapa-focus-ring-on-dark:       var(--geapa-p-green-100); /* #DCEBE0 -> 9.47:1 sobre #183F32 */
  --geapa-focus-ring-width:         2px;
  --geapa-focus-ring-offset:        2px;

  /* Tipografia */
  --geapa-font-sans:    'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  --geapa-font-display: var(--geapa-font-sans);
  --geapa-font-mono:    ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  --geapa-text-xs:   0.75rem;   /* 12px */
  --geapa-text-sm:   0.875rem;  /* 14px */
  --geapa-text-base: 0.9375rem; /* 15px */
  --geapa-text-lg:   1.125rem;  /* 18px */
  --geapa-text-xl:   1.375rem;  /* 22px */
  --geapa-text-2xl:  1.75rem;   /* 28px */
  --geapa-text-hero: clamp(1.85rem, 3.5vw, 2.65rem);

  /* Espaçamentos (base 4px) */
  --geapa-space-1: 4px;   --geapa-space-2: 8px;   --geapa-space-3: 12px;
  --geapa-space-4: 16px;  --geapa-space-5: 20px;  --geapa-space-6: 24px;
  --geapa-space-8: 32px;  --geapa-space-10: 40px; --geapa-space-12: 48px;

  /* Raios, Elevação, Dimensões, Breakpoints e Transições */
  --geapa-radius-sm: 6px;  --geapa-radius-md: 10px; --geapa-radius-lg: 14px; --geapa-radius-full: 9999px;
  --geapa-shadow-sm: 0 1px 2px rgba(22, 30, 26, 0.05);
  --geapa-shadow-md: 0 6px 18px rgba(22, 30, 26, 0.07);
  --geapa-shadow-lg: 0 18px 44px rgba(17, 42, 34, 0.16);
  --geapa-header-height: 64px;
  --geapa-sidebar-width: 268px;
  --geapa-sidebar-collapsed: 72px;
  --geapa-control-min-height: 44px;
  --geapa-container-max: 1200px;
  /* Breakpoints de referência (CSS media queries): sm=640px, md=900px, lg=1200px */
  --geapa-motion-fast: 150ms cubic-bezier(0.2, 0, 0, 1);
  --geapa-motion-base: 220ms cubic-bezier(0.2, 0, 0, 1);
}
```
