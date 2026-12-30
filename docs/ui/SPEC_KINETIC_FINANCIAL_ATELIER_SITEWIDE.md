# SPEC_KINETIC_FINANCIAL_ATELIER_SITEWIDE.md - Extensión Global del Sistema *Kinetic Financial Atelier*

> **Fase:** 25 (`UI-101` a `UI-105`)  
> **ADR:** [`ADR-045`](../archive/ADRS.md#adr-045)  
> **Estado:** Implementado (Fase 25 completa en `dev`)  
> **Dominio:** Frontend / Design System (`web/src/app/globals.css`, `web/src/components/atelier/*`, shell, modales y las 6 rutas autenticadas)  
> **Base:** [`SPEC_LOGIN_KINETIC_REDESIGN.md`](./SPEC_LOGIN_KINETIC_REDESIGN.md) (Fase 22, `/login`)

---

## 1. Objetivo
Unificar el lenguaje visual de **todo el sitio web** con el estándar *Kinetic Financial Atelier* prototipado y aprobado en `/login`, manteniendo:
- **Dual Theme nativo** (Claro y Oscuro mediante `@custom-variant dark` y toggle manual).
- **Sobriedad tipográfica** (`Geist Sans` + `Geist Mono`, `tabular-nums`, cero icon-spam en KPIs).
- **Profundidad arquitectónica a 60 FPS en GPU** (cero dependencias externas nuevas).
- **Accesibilidad de movimiento** (`prefers-reduced-motion: reduce` desactiva todas las animaciones y transiciones `.atelier-*` / `.login-*`).

---

## 2. Arquitectura y Tokens Compartidos

### 2.1 Tokens CSS Globales (`web/src/app/globals.css`)
- Variables semánticas `--atelier-*` en `:root` y `.dark`:
  - `--atelier-grid-dot`
  - `--atelier-aura-primary`, `--atelier-aura-secondary`
  - `--atelier-aura-positive`, `--atelier-aura-negative`
  - `--atelier-spotlight`
  - `--atelier-card-shadow`, `--atelier-hero-shadow`
  - `--atelier-beam-color`, `--atelier-beam-positive`, `--atelier-beam-negative`
- Las variables `--login-*` se conservan apuntando a `var(--atelier-*)` para compatibilidad total.

### 2.2 Superficies y Clases Reutilizables
- `.hairline-card`: frosted glass sutil (`color-mix(in srgb, var(--surface) 90%, transparent)`, `backdrop-filter: blur(12px)`) con `--atelier-card-shadow`.
- `.hairline-card-interactive`: hover con `--border-hover` y micro-elevación (`translateY(-1px)`).
- `.atelier-dot-grid-app` / `.atelier-dot-grid-centered`: grilla fina de 24px con máscara radial adaptada a páginas con scroll vs `/login`.
- `.atelier-aura-a`, `.atelier-aura-b`, `.atelier-aura-positive`, `.atelier-aura-negative`: halos GPU `translate3d` suaves.
- `.atelier-hero-surface`: superficie destacada con spotlight radial que sigue al puntero (`--mx`, `--my`).
- `.atelier-beam` (+ `.atelier-beam-positive`, `.atelier-beam-negative`): haz superior de luz de 1px.
- `.atelier-header-surface` y `.atelier-dock-surface`: superficies frosted elevadas para navegación sticky y dock móvil.
- `.atelier-modal-surface` + `.atelier-modal-in`: superficies frosted y entrada suave para modales, dropdowns y drawers.
- `.atelier-btn-shimmer`: efecto diagonal sutil en hover para CTAs primarios.
- `.atelier-enter` .. `.atelier-enter-4`: entrada escalonada GPU (`cubic-bezier(0.22, 1, 0.36, 1)`).
- `.atelier-status-pulse`: pulso suave para estados vivos (`Webhook OK`, dirección de balance activo).

### 2.3 Helper Puro y Tests (`src/lib/atelier-theme.ts`)
- `resolveBalanceAtelierTone(netBalance: number): AtelierTone`
- `computePointerSpotlight(clientX, clientY, rect): PointerSpotlightCoords`
- `getAtelierStaggerClass(index: number): string`
- Cobertura unitaria en `src/tests/atelier-theme.test.ts`.

### 2.4 Primitivos Compartidos (`web/src/components/atelier/`)
1. **`AtelierBackdrop.tsx`**: fondo arquitectónico reutilizable (`variant="app" | "login"`, `tone`, `isSuccess`). En `app` mantiene auras contenidas (`opacity-60 dark:opacity-70`) para no competir con gráficos Recharts.
2. **`AgykeBrandEmblem.tsx`**: emblema SVG de balanza animada (`size="sm" | "lg"`, `state`, `isTyping`). Reemplaza el cuadrado `"A"` en `HeaderBar`, acompaña `Analítica` y alimenta `/login` sin duplicar código.
3. **`AtelierSpotlightCard.tsx`**: contenedor reactivo al puntero con `.atelier-hero-surface` y `.atelier-beam` configurable (`as="div" | "section"`).

---

## 3. Alcance de Homogeneización

| Área | Cambios clave |
| :--- | :--- |
| **`/login`** | Refactor para consumir `AtelierBackdrop` (`variant="login"`) y `AgykeBrandEmblem` (`size="lg"`). |
| **Shell (`HeaderBar`, `MobileBottomDock`)** | `.atelier-header-surface`, `AgykeBrandEmblem` (`sm`), `atelier-status-pulse` en `Webhook OK`, menú móvil `.atelier-modal-surface atelier-modal-in`, `.atelier-dock-surface` y micro-indicador superior activo. |
| **Core (`MasterBalanceHero`, `StatMetricCard`)** | Hero envuelto en `AtelierSpotlightCard` tintado según balance + sub-panel frosted; `StatMetricCard` con acento hairline superior en hover. |
| **Modales y Drawer** | `TransactionDetailDrawer`, `FixedExpensePaymentModal`, `FixedExpenseFormModal`, `CreateTagModal` con backdrop blur, `.atelier-modal-surface atelier-modal-in`, `.atelier-beam` y `.atelier-btn-shimmer` en CTAs. |
| **6 Rutas (`/`, `/analytics`, `/fijos`, `/plan`, `/muro`, `/settings`)** | `AtelierBackdrop` (`variant="app"`), `relative z-10` en `<main>`, `.atelier-enter-*` escalonado, `AtelierSpotlightCard` en `PlanHero` y banner Gemini de `/muro`, `.atelier-hero-surface` + `.atelier-beam` en tarjeta activa de `ExpenseClassifierDeck`, `.atelier-btn-shimmer` en CTAs primarios y `hairline-card-interactive` en `FixedExpenseCard`. |

---

## 4. Criterios de Aceptación
1. Consistencia visual total entre `/login` y las 6 rutas autenticadas en **Claro** y **Oscuro**.
2. Cero interferencia de `z-index` con tooltips, Recharts, dropdowns, drawer o modales.
3. Respeto estricto de `prefers-reduced-motion: reduce`.
4. Cero errores TypeScript, cero `any`, cero imports huérfanos y `ThemeToggle` único sin regresiones mobile.
5. `src/tests/atelier-theme.test.ts`, `src/tests/login-ui.test.ts`, `src/tests/board-docs.test.ts` y `npm run docs:check` en verde.
