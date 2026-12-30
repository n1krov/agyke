# STATUS.md - Estado Vivo del Proyecto Agyke (Capa Caliente)

> **Arquitectura en 2 capas:** Este archivo y [`docs/board.json`](./board.json) son la **Capa Caliente** de lectura obligatoria (liviana y validada por `npm run docs:check`).
> El historial completo vive en la **Capa Fría** (consulta bajo demanda o `grep`): [`docs/archive/ADRS.md`](./archive/ADRS.md) (`ADR-001` a `ADR-044+`) y [`docs/archive/board-archive.json`](./archive/board-archive.json).

---

## 1. Identificación y Estado de Git
* **Fecha de corte:** 30 de Diciembre de 2026.
* **Rama Activa:** `dev` (`6859f39` + Fase 25 `UI-101` a `UI-105`).
* **Rama Base / Dev:** `origin/dev` (`6859f39`) | **Producción:** `origin/master` (`d79a5b6`).
* **Tablero (`docs/board.json` v2.0.0):** 142/146 tareas completadas (**134 archivadas**, **8 recientes en board**, **0 activas**, **0 pendientes**, **4 en backlog**).
* **Salud CI:** `npm run docs:check` OK, `npm run board` OK y suites nativas `atelier-theme.test.ts`, `login-ui.test.ts` y `board-docs.test.ts` en verde. Suite completa (`npm test`, `typecheck`, `lint`, `build`) pendiente de correr en entorno con `node_modules` instalado o al pushear a CI.

---

## 2. Lo Último Realizado (Ventana Reciente)

1. **Fase 25 (`UI-101` a `UI-105` | [`ADR-045`](./archive/ADRS.md#adr-045) | 2026-12-30):** Extensión global del sistema *Kinetic Financial Atelier* (de `/login`) a todo el sitio web: tokens `--atelier-*` y frosted `.hairline-card` en `web/src/app/globals.css`, helper puro `src/lib/atelier-theme.ts` + tests, primitivos `AtelierBackdrop`/`AgykeBrandEmblem`/`AtelierSpotlightCard`, refactor de `/login`, upgrade de `HeaderBar`, `MobileBottomDock`, `MasterBalanceHero`, `StatMetricCard`, 4 modales/drawer y las 6 rutas (`/`, `/analytics`, `/fijos`, `/plan`, `/muro`, `/settings`).
2. **Fase 24 (`DEVOPS-01`, `DEVOPS-02` | [`ADR-044`](./archive/ADRS.md#adr-044) | 2026-12-30):** Arquitectura de Fuente de Verdad en 2 capas (Hot/Cold), archivo de `ADR-001..044` en `docs/archive/ADRS.md`, archivado automático de `board.json` (`112.3 KB → 11.6 KB`) a `docs/archive/board-archive.json`, validadores estrictos en `src/lib/board-docs.ts`, scripts `npm run docs:check` / `npm run board:archive` y tests en `src/tests/board-docs.test.ts`.
3. **Fase 23 (`UI-99`, `UI-100` | [`ADR-043`](./archive/ADRS.md#adr-043) | 2026-12-26):** Modalidad `shared` (**Ambos 50/50 sin deuda**) en Gastos Fijos web (`/fijos`) y bot Telegram (`/fijos`, botón `fijo:pay:...:b`), generando 2 transacciones `'50'` (`M/2` c/u, delta neto `$0`) y fallback SQL ante error `23514`.
4. **Fase 22 (`UI-97`, `UI-98` | [`ADR-042`](./archive/ADRS.md#adr-042) | 2026-12-25):** Rediseño *Kinetic Financial Atelier* en `/login` con validaciones puras (`src/lib/login-ui.ts`), mejoras de accesibilidad, animaciones GPU Dual Theme y fix crítico `@custom-variant dark` en `web/src/app/globals.css`.
5. **Fase 21+ (`BOT-06` a `BOT-09` | [`ADR-040`](./archive/ADRS.md#adr-040), [`ADR-041`](./archive/ADRS.md#adr-041) | 2026-12-25):** Timeout de `webhookCallback` `grammY` subido a `55s` (`maxDuration = 60`), priorización de `getCandidateModels()`, migración integral a `replySafeMarkdown`/`editSafeMarkdown` y accesos rápidos `/menu` (`/accesos`) sincronizados vía `setMyCommands`.

---

## 3. Invariantes y Reglas Técnicas Vigentes

* **Contabilidad y Balance:** `net_balance` y los 4 botones (`50`, `100`, `-100`, `0`) siguen exactamente la fórmula en `src/services/balance.ts`. En gastos fijos, `shared` divide en dos transacciones `'50'` sumando `M` exacto con delta neto `$0`; `with_debt` garantiza `Σ amount = M` sin doble conteo (`ADR-036`, `ADR-043`).
* **Tailwind v4 y Dual Theme:** `web/src/app/globals.css` debe mantener `@custom-variant dark (&:where(.dark, .dark *));` para que `dark:*` siga al toggle manual `.dark`. En `ThemeToggle` usar `useSyncExternalStore` (sin `setState` síncrono en `useEffect`) y `twMerge` para evitar colisión `inline-flex`/`hidden` (`ADR-028`, `ADR-029`, `ADR-036`, `ADR-042`).
* **Next.js 16 y ESLint React 19:** Build con Webpack explícito (`--webpack`). Prohibidos cascading renders (`react-hooks/set-state-in-effect`) y cualquier warning de ESLint o uso de `any` (`ADR-027`, `ADR-029`).
* **Webhook Serverless `grammY`:** Instanciar `webhookCallback(bot, 'std/http', createTelegramWebhookOptions())` una sola vez a nivel de módulo en `web/src/app/api/telegram/webhook/route.ts` con `export const maxDuration = 60` literal, `WEBHOOK_TIMEOUT_MS = 55_000` y `AbortSignal.timeout(15_000)` en descargas (`ADR-040`).
* **Bot Command-First y Gemini:** Sin atajos implícitos en texto plano (`"gasto ..."`, etc.); texto libre va al asistente Gemini de solo lectura (`src/services/bot-assistant.ts`). Todo envío/edición usa `replySafeMarkdown` / `editSafeMarkdown`. La cadena oficial de modelos vive en `src/services/multimodal/limits.ts` (`getCandidateModels()`), nunca hardcodear `gemini-1.5-flash` (`ADR-020`, `ADR-039`, `ADR-041`).
* **Ingestión Multimodal:** Voz, imágenes y PDFs pasan por el contrato canónico `ExtractedExpenseDraft` con límite estricto de `<= 10 MB` y `AbortSignal.timeout(15000)` (`ADR-016`, `ADR-021`, `ADR-034`).
* **Identidad y Alias Web (`1..N`):** `users.alias` reemplaza al nombre **solo en la Web** (`getUserDisplayName`); Telegram conserva `users.name`. Las vistas de clasificación, filtros y analítica soportan `1..N` usuarios de forma genérica (`ADR-031`, `ADR-035`).
* **Diseño *Kinetic Financial Atelier* Global:** Todas las rutas (`/login`, `/`, `/analytics`, `/fijos`, `/plan`, `/muro`, `/settings`) comparten tokens `--atelier-*`, `AtelierBackdrop`, `AgykeBrandEmblem`, `AtelierSpotlightCard`, superficies frosted y `prefers-reduced-motion: reduce`. Navegación mobile con `MobileBottomDock` de 5 tabs puros en `md:hidden` y cero icon-spam en KPIs (`ADR-028`, `ADR-033`, `ADR-036`, `ADR-042`, `ADR-045`).
* **Fuente de Verdad SDD:** `docs/board.json` es la fuente única de tareas (no duplicar checklists en Markdown). `docs/STATUS.md` debe mantenerse bajo `16 KB` y sin secciones de roadmap completo ni ADRs volcados; nuevos ADRs van a `docs/archive/ADRS.md` (`ADR-044`).

---

## 4. Semáforo de Módulos

| Módulo | Estado | Ubicación / Validación |
| :--- | :---: | :--- |
| **Cálculo Financiero & Fijos** | Listo | `src/services/balance.ts`, `fixed-expenses.ts`, `fixed-expenses-db.ts` (`shared`, `settled`, `with_debt`). |
| **Bot Handlers & Asistente Gemini** | Listo | `src/bot/`, `bot-assistant.ts`, `bot-data-tools.ts`, `webhook-config.ts` (Command-First, 55s timeout, `/menu`). |
| **Ingestión Multimodal** | Listo | `src/services/multimodal/` (Audio, Ticket, PDF; límite 10 MB, fixtures y `npm run test:multimodal`). |
| **Dashboard, Analítica & Etiquetas** | Listo | `/`, `/analytics` (`General` / `Por Etiquetas`), `/muro`, `/fijos`, `/settings` (mazo clasificador + alias), `/plan`. |
| **Autenticación PIN & Sistema Atelier** | Listo | `/login`, tokens HMAC-SHA256, `@custom-variant dark`, primitivos `web/src/components/atelier/` en las 6 rutas. |
| **Fuente de Verdad & CI** | Listo | `docs/board.json` (v2.0.0) + `docs/archive/` + `npm run docs:check` + `.github/workflows/ci.yml`. |

---

## 5. Próxima Acción Inmediata
Sin tareas activas ni pendientes en [`docs/board.json`](./board.json) (`npm run board`). El backlog arquitectural (`UI-21` a `UI-24`: Gran Dashboard Fullscreen / Kiosk Mode) permanece pospuesto. Sin tareas activas ni pendientes en [`docs/board.json`](./board.json) (`npm run board`). Revisar visualmente Fase 25 (*Kinetic Financial Atelier* global) en Claro y Oscuro, correr la suite completa (`npm test`, `npm run typecheck`, `npm run lint`, `npm run build`) en un entorno con `node_modules` o en CI, y abrir PR desde `dev` hacia `master`. El backlog (`UI-21` a `UI-24`) permanece pospuesto.
