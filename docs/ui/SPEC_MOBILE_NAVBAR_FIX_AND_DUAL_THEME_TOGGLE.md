# SPEC_MOBILE_NAVBAR_FIX_AND_DUAL_THEME_TOGGLE.md - Corrección Integral de Navbar Mobile, ThemeToggle Único y Reorganización de Navegación

> **Estado:** Aprobada para Revisión SDD (Fase 17)
> **Fecha:** 2026-12-03
> **Depende de:** `SPEC_MOBILE_NAV_DOCK_AND_HEADER_CLEANUP.md` (Fase 15 / ADR-033) y `SPEC_FIXED_EXPENSES_MODULE.md` (Fase 18)

---

## 1. Diagnóstico del Problema (Root Cause Analysis)

Al renderizar la interfaz en viewports móviles (`360px` a `639px`), la barra superior (`HeaderBar.tsx` y el header personalizado de `/analytics`) presenta dos fallos críticos:

### 1.1. Duplicación del Botón de Cambio de Tema (Colisión de Cascada Tailwind CSS v4)
En `web/src/components/HeaderBar.tsx` (líneas 193–194) y `web/src/app/analytics/page.tsx` (líneas 311–312) se montaban **dos instancias simultáneas** de `<ThemeToggle />`:
```tsx
<ThemeToggle variant="icon" className="sm:hidden" />
<ThemeToggle variant="pill" className="hidden sm:inline-flex" />
```
Sin embargo, dentro de `web/src/components/ThemeToggle.tsx`, ambas variantes incluyen incondicionalmente la clase `inline-flex` en su `className` base:
```tsx
className={`group inline-flex items-center ... ${className}`}
```
En Tailwind CSS v4, la especificidad de utilidades `display` (`hidden` vs `inline-flex`) se resuelve por **orden en la hoja de estilos generada**, no por orden en el atributo `className`. Como `.inline-flex` se declara después de `.hidden`, la variante `pill` **nunca se oculta en mobile**, generando **dos botones de cambio de tema visibles a la vez** (`[☀️]` + `[☀️ Oscuro]`).

### 1.2. Desborde y Saturación del Header en Mobile (`360px` – `430px`)
1. **En `HeaderBar.tsx`:** La presencia simultánea de Marca (`A` + `Agyke`), pill de Muro pendiente, botón `Sync`, **dos** `ThemeToggle` y el menú `⋯` satura el eje horizontal y rompe la alineación.
2. **En `/analytics` (`web/src/app/analytics/page.tsx`):** El header personalizado concentra en una única fila de `h-15`: botón `←`, título `Analítica`, selector mensual `[ ‹ Mes Año › ]` (con nombres largos como `Noviembre 2026` o `Septiembre 2026`) y los dos `ThemeToggle`, provocando colisiones y recortes severos en pantallas de `360px`–`390px`.

### 1.3. Brecha para la Nueva Sección `/fijos` en el Dock Móvil
Con la incorporación de la página dedicada **Gastos Fijos (`/fijos`)**, el sistema pasa a tener **6 rutas principales** (`Inicio`, `Analítica`, `Fijos`, `Plan`, `Muro`, `Ajustes`). Mantener el principio ergonómico de Fase 15 (`MAX_MOBILE_DOCK_ITEMS = 5`) requiere separar explícitamente:
- **Navegación Desktop (`HeaderBar` y `/analytics`):** Los 6 destinos completos.
- **Dock Inferior Mobile (`MobileBottomDock`):** Exactamente **5 tabs puros** de uso frecuente (`Inicio`, `Analítica`, `Fijos`, `Plan`, `Muro`), moviendo **Ajustes (`/settings`)** al menú desplegable `⋯` del Header móvil (con indicador visual activo cuando el usuario está en `/settings`).

---

## 2. Arquitectura de Solución

### 2.1. Componente `<ThemeToggle />` Único y Verdaderamente Responsivo
Se refactoriza `web/src/components/ThemeToggle.tsx` para eliminar la necesidad de montar dos instancias por viewport:

1. **Nueva variante `variant="responsive"` (por defecto en navbars):**
   - Renderiza **un único `<button>` en el DOM**.
   - En `<sm` (`<640px`): se comporta como botón compacto cuadrado (`w-9 h-9 justify-center`), ocultando la etiqueta textual mediante `<span className="hidden sm:inline font-medium tracking-tight">`.
   - En `sm+` (`>=640px`): se expande suavemente a formato pill (`sm:w-auto sm:px-2.5 sm:py-1.5 sm:gap-2`) mostrando ícono + texto (`Oscuro` / `Claro`).
2. **Blindaje contra colisiones de clases `display`:**
   - Se utiliza `twMerge` (paquete `tailwind-merge`, ya presente en `web/package.json`) para fusionar clases base y `className` externo en todas las variantes (`responsive`, `pill`, `icon`, `compact`) y en el skeleton previo a hidratación.
   - De este modo, incluso si un consumidor pasa `hidden sm:inline-flex` o `sm:hidden`, `twMerge` elimina automáticamente el `inline-flex` conflictivo.

### 2.2. Refactor del Módulo Canónico `src/lib/navigation.ts`
Se amplía `src/lib/navigation.ts` preservando el contrato estricto y sus tests unitarios:

```ts
export type NavItemId =
  | 'home'
  | 'analytics'
  | 'fixed'
  | 'plan'
  | 'muro'
  | 'settings';

export const MAX_MOBILE_DOCK_ITEMS = 5;

export const PRIMARY_NAV_ITEMS: readonly NavItemConfig[] = [
  { id: 'home', href: '/', label: 'Inicio', exact: true },
  { id: 'analytics', href: '/analytics', label: 'Analítica', exact: false },
  { id: 'fixed', href: '/fijos', label: 'Fijos', exact: false },
  { id: 'plan', href: '/plan', label: 'Plan', exact: false },
  { id: 'muro', href: '/muro', label: 'Muro', exact: false, showPendingBadge: true },
  { id: 'settings', href: '/settings', label: 'Ajustes', exact: false },
] as const;

export const MOBILE_DOCK_NAV_ITEMS: readonly NavItemConfig[] =
  PRIMARY_NAV_ITEMS.filter((item) => item.id !== 'settings');
```

**Reglas verificables por test unitario (`src/tests/navigation.test.ts`):**
- `PRIMARY_NAV_ITEMS` contiene 6 rutas únicas incluyendo `/fijos` y `/settings`.
- `MOBILE_DOCK_NAV_ITEMS.length === MAX_MOBILE_DOCK_ITEMS` (exactamente 5).
- `MOBILE_DOCK_NAV_ITEMS` no incluye `/settings` y sí incluye `/fijos`.

### 2.3. Limpieza de `HeaderBar.tsx` en Mobile (`<640px`) y Tablet (`640px`–`767px`)
1. **Un único `<ThemeToggle variant="responsive" />`:** Reemplaza las dos instancias previas.
2. **Presupuesto horizontal en Mobile (`360px`):**
   - Izquierda: Monograma `A` (`32x32`) + `Agyke` (`shrink-0`).
   - Derecha (`gap-1.5`):
     - Micro-pill de pendientes (solo si `pendingQueueCount > 0` y no está en `/muro`, máx ~44px).
     - Botón `Sync` compacto (`36x36`, solo si `onRefresh` fue provisto).
     - Botón `<ThemeToggle variant="responsive" />` (`36x36` en mobile).
     - Botón menú `⋯` (`36x36`) con indicador sutil de estado activo cuando `pathname.startsWith('/settings')`.
   - Total derecha en el peor caso (con pendientes): `44 + 36 + 36 + 36 + 18 (gaps) = 170px`, dejando >150px cómodos para la marca en `360px` sin desbordes ni wrapping.
3. **Menú Desplegable `⋯` (Mobile y `<md` para acceso a Ajustes):**
   - Como el Dock móvil es visible hasta `md:hidden` (`<768px`), el acceso a **Ajustes (`/settings`)** debe estar garantizado en **todo viewport `<768px`** (tanto `<640px` como `640px`–`767px`!):
     - En `<sm`: dentro del menú `⋯` como primera acción de navegación (`Ajustes — Perfiles y Etiquetas`), seguido de `Webhook OK`, `Abrir Bot en Telegram` y `Bloquear acceso`.
     - En `sm`..`md-1` (`640px`–`767px`, donde la barra de tabs `hidden md:flex` aún está oculta y el Dock `md:hidden` tiene los 5 tabs sin Ajustes): mostrar un botón ícono directo `<Link href="/settings">` (`hidden sm:inline-flex md:hidden`) en `HeaderBar` junto a los controles desktop para que nunca quede un rango sin acceso a `/settings`.
   - En `md+`: la barra central `PRIMARY_NAV_ITEMS` muestra los 6 tabs completos (`Inicio`, `Analítica`, `Fijos`, `Plan`, `Muro`, `Ajustes`).

### 2.4. Corrección del Header Personalizado de `/analytics` (`web/src/app/analytics/page.tsx`)
1. Reemplazar los `<Link>` hardcodeados de desktop por iteración sobre `PRIMARY_NAV_ITEMS` (usando `isNavItemActive`), asegurando consistencia con `/fijos` y el resto de la app.
2. Reemplazar las dos instancias de `<ThemeToggle />` por **un único `<ThemeToggle variant="responsive" />`**.
3. **Layout Responsive del Selector Mensual en `<sm`:**
   - En desktop (`sm+`): el selector `[ ‹ Mes Año › ]` y el dropdown permanecen en la barra superior como hasta ahora.
   - En mobile (`<sm`):
     - La fila superior (`h-14`) queda limpia y respirable: `[ ← ]` + `Analítica` a la izquierda; `[ ThemeToggle ]` + link ícono a `[ Ajustes ]` a la derecha.
     - Justo debajo del header (o como segunda fila limpia dentro del header sticky con `border-t border-[var(--border-hairline)] sm:hidden`), se renderiza la **barra táctil de período mensual** a ancho completo: `[ ‹ ]` — `📅 Diciembre 2026` (con selector desplegable nativo opcional) — `[ › ]`, garantizando 0 desbordes en `360px` incluso con meses largos (`Septiembre 2026`).

---

## 3. Criterios de Aceptación (Verificables)

1. En cualquier viewport (`360px`, `390px`, `414px`, `640px`, `768px`, `1280px`), solo existe **exactamente 1 botón** de cambio de tema renderizado en el DOM del header en todas las páginas (`/`, `/analytics`, `/fijos`, `/plan`, `/muro`, `/settings`).
2. Cero desborde horizontal (`document.documentElement.scrollWidth <= window.innerWidth`) en `360px` en todas las vistas, incluyendo `/analytics` con meses de nombre largo (`Septiembre 2026`).
3. `MobileBottomDock` mantiene exactamente 5 tabs equitativos (`grid-cols-5`) con `Inicio`, `Analítica`, `Fijos`, `Plan` y `Muro`.
4. Acceso ininterrumpido a `/settings` en el 100% de los anchos de pantalla:
   - `<640px`: primera opción del menú `⋯` en `HeaderBar` (y acceso directo en `/analytics`).
   - `640px–767px`: botón compacto de Ajustes en `HeaderBar`.
   - `>=768px`: tab `Ajustes` en la barra de navegación principal.
5. Suite de tests unitarios `src/tests/navigation.test.ts` actualizada y en verde, junto con `npm run typecheck`, `npm run lint` y `npm run build`.

---

## 4. Tareas SDD Asociadas (Fase 17A)

- **`UI-77`**: Refactor de `ThemeToggle.tsx` a instancia única responsiva con `tailwind-merge` y corrección de `HeaderBar.tsx` + `/analytics` mobile header.
- **`UI-78`**: Actualización de `src/lib/navigation.ts` (`PRIMARY_NAV_ITEMS` 6 rutas + `MOBILE_DOCK_NAV_ITEMS` 5 rutas con `/fijos`), `MobileBottomDock.tsx` y suite `src/tests/navigation.test.ts`.
