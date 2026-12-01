# SPEC_MOBILE_NAV_DOCK_AND_HEADER_CLEANUP.md

> **Estado:** Aprobada (Fase 15 - Opción 1)  
> **Metodología:** Spec-Driven Development (SDD)  
> **Rama de trabajo:** `feat/mobile-nav-and-multimodal`  
> **Estética:** Editorial Financial Craft + Dual Theme (Claro / Oscuro)

---

## 1. Diagnóstico del Problema Actual

Tras la incorporación de `/settings` (Fase 13) y `/plan` (Fase 14), la barra de navegación móvil presentó cuatro fricciones concretas de ergonomía y consistencia:

1. **Saturación del Dock Inferior (`MobileBottomDock.tsx`):** Apila **8 botones en una sola fila** (5 rutas + separador vertical + `ThemeToggle` + `Sync` + `Bot`). En pantallas de `360px` a `390px` los targets táctiles quedan comprimidos y el dock pierde claridad visual.
2. **Duplicación de `ThemeToggle`:** El selector de tema se renderiza simultáneamente en `HeaderBar.tsx` (arriba) y en `MobileBottomDock.tsx` (abajo) en viewports móviles.
3. **Ausencia de Bloqueo de Sesión en Mobile:** El botón `Lock` (`POST /api/auth/logout`) tiene `hidden sm:inline-flex`, dejando a los usuarios móviles sin forma de cerrar sesión desde la interfaz.
4. **Brecha de Breakpoint (`640px` – `767px`):** `MobileBottomDock` se oculta en `sm:hidden` (`>=640px`), mientras la navegación de escritorio en `HeaderBar` recién aparece en `hidden md:flex` (`>=768px`), generando una franja intermedia sin barra de navegación visible.

---

## 2. Principio Arquitectural (Opción 1: Navegación vs. Utilidades)

Se adopta la separación estricta de responsabilidades entre barras en mobile:

| Zona | Responsabilidad | Elementos exactos en Mobile (`<md`) |
| :--- | :--- | :--- |
| **Bottom Dock** (`MobileBottomDock`) | **100% Navegación de primer nivel** (alcance del pulgar) | Exactamente **5 slots** en grilla equitativa (`grid-cols-5`): `Inicio`, `Analítica`, `Plan`, `Muro`, `Ajustes`. |
| **Header Superior** (`HeaderBar`) | **Identidad + Utilidades de sesión/sistema** | Izquierda: Monograma `A` + `Agyke`. Derecha: Badge de pendientes (si aplica), `Sync` (icono), `Tema` (icono), menú compacto `⋯` (`Bot de Telegram`, estado `Webhook OK`, `Bloquear acceso`). |

---

## 3. Especificación de Componentes

### 3.1 `web/src/components/MobileBottomDock.tsx`

- **Visibilidad:** `fixed bottom-3 inset-x-3 md:hidden z-40 pb-safe` (cubre todo `<768px` eliminando la brecha `sm`–`md`).
- **Layout:** Contenedor flotante editorial (`max-w-md mx-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)]/95 backdrop-blur-xl shadow-xl`) con grilla estricta `grid grid-cols-5 gap-1 p-1.5`.
- **Ítems exactos (5):**
  1. `Inicio` (`/`, icono `LayoutDashboard`)
  2. `Analítica` (`/analytics`, icono `TrendingUp`)
  3. `Plan` (`/plan`, icono `Calculator`)
  4. `Muro` (`/muro`, icono `Inbox`, con badge numérico si `pendingQueueCount > 0`)
  5. `Ajustes` (`/settings`, icono `SlidersHorizontal`)
- **Ergonomía Táctil:**
  - Altura mínima de cada tab: `min-h-[48px]`.
  - Estado activo sobrio de alto contraste: fondo `bg-[var(--surface-subtle)]`, borde `border-[var(--border-hairline)]`, texto `text-[var(--text-primary)] font-semibold`, icono `strokeWidth={2}`.
  - Estado inactivo: `text-[var(--text-secondary)]`, `hover:text-[var(--text-primary)]`, `active:scale-95`.
  - Accesibilidad: `aria-current="page"` en la ruta activa.
- **Limpieza de Props:**
  - `MobileBottomDockProps` se simplifica a `{ pendingQueueCount?: number }` (las acciones `onRefresh` e `isLoading` pertenecen al Header).

### 3.2 `web/src/components/HeaderBar.tsx`

- **Desktop (`>=sm` / `>=md`):** Conserva el comportamiento editorial existente (navegación por tabs en `md+`, indicador `Webhook OK`, `ThemeToggle` pill, `Sync`, `Bot`, `Lock`).
- **Mobile (`<sm`):**
  - Marca izquierda: oculta el badge secundario `Ledger` en `<sm` (`hidden sm:inline-block`) para garantizar respiro horizontal en `360px`.
  - Controles derechos en `<sm`:
    1. **Micro-pill de pendientes** (solo si `pendingQueueCount > 0 && pathname !== '/muro'`).
    2. **Botón `Sync` compacto** (`sm:hidden`, visible solo si se pasa `onRefresh`): botón cuadrado `w-9 h-9` con icono `RefreshCw` y animación `animate-spin` cuando `isLoading === true`.
    3. **Selector de Tema único**: `<ThemeToggle variant="icon" className="sm:hidden" />` y `<ThemeToggle variant="pill" className="hidden sm:inline-flex" />`. Cero duplicación en mobile.
    4. **Menú de Utilidades `⋯`** (`sm:hidden`): botón cuadrado `w-9 h-9` con icono `MoreHorizontal`, `aria-haspopup="menu"` y `aria-expanded`. Al abrir despliega un popover editorial anclado `right-0 top-full mt-2 w-56` con:
       - Indicador informativo de estado: punto verde + `Webhook OK`.
       - Enlace externo: **Abrir Bot en Telegram** (`https://t.me/AgykeBot`).
       - Botón de acción: **Bloquear acceso** (invoca `handleLogout()` -> `POST /api/auth/logout` -> `/login`), en tono `rose` sutil.
    - **Cierre seguro del menú:** se cierra al hacer clic/tap fuera (`pointerdown`), al presionar `Escape`, o al ejecutar cualquier acción interna.

### 3.3 Consistencia entre Vistas (`page.tsx`, `analytics`, `plan`, `muro`, `settings`)

- Todas las vistas actualizan su padding inferior a `pb-28 md:pb-20` (o `pb-28 md:pb-14` / `pb-24 md:pb-16`) en sincronía con `md:hidden` del dock.
- Se remueven props obsoletas (`onRefresh`, `isLoading`) en las invocaciones a `<MobileBottomDock />`.
- En `web/src/app/analytics/page.tsx` (que posee header personalizado con selector mensual):
  - Se sincroniza su navegación desktop para incluir las 5 rutas (`Inicio`, `Analítica`, `Plan`, `Muro`, `Ajustes`).
  - Se adapta `ThemeToggle` a `variant="icon"` en `<sm` y `variant="pill"` en `sm+` para liberar ancho al selector de mes en pantallas angostas (`360px`).

---

## 4. Configuración Compartida y Testabilidad

Para evitar divergencias entre `HeaderBar`, `MobileBottomDock` y la vista de `analytics`, las 5 rutas canónicas de navegación se definen en un módulo puro compartido `src/lib/navigation.ts` (consumido por Web vía `@/shared/lib/navigation`), permitiendo validar por test unitario:
- Cantidad exacta de 5 ítems de navegación primaria en el dock.
- Ausencia de duplicados de `href`.
- Resolución determinista de ruta activa (`isNavItemActive(href, pathname)`).

---

## 5. Criterios de Aceptación (SDD)

1. El dock inferior móvil muestra exactamente **5 botones** (`Inicio`, `Analítica`, `Plan`, `Muro`, `Ajustes`) sin separadores ni acciones utilitarias.
2. `ThemeToggle` aparece **una única vez** por viewport en mobile.
3. `Sync`, `Bot` y `Bloquear acceso (Lock)` están accesibles en mobile desde `HeaderBar` sin desbordes horizontales en `360px`–`430px`.
4. No existe ningún rango de viewport (`320px` a `1920px+`) donde falte la navegación principal (`md:hidden` en dock ↔ `hidden md:flex` en header).
5. `npm test`, `npm run typecheck`, `npm run lint`, `npm run build` y `npm run board` pasan 100% en verde.
