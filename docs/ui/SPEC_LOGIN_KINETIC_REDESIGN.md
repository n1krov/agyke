# SPEC_LOGIN_KINETIC_REDESIGN.md - Rediseño "Kinetic Financial Atelier" para `/login` y Fix de Tailwind v4 `dark:`

> **Fase:** 22 (`UI-97`, `UI-98`)  
> **Estado:** En progreso (prototipo visual antes de extender al resto del sitio)  
> **Dominio:** Frontend / UI-UX (`web/src/app/login/page.tsx`, `web/src/app/globals.css`, `src/lib/login-ui.ts`)  

---

## 1. Bugs Corregidos en `/login` y Base CSS

| Bug detectado | Causa raíz | Corrección |
| :--- | :--- | :--- |
| Variantes `dark:*` desincronizadas con `ThemeToggle` | Falta `@custom-variant dark (&:where(.dark, .dark *));` en `web/src/app/globals.css` (Tailwind v4 usa `prefers-color-scheme` por defecto). | Se agrega `@custom-variant dark (&:where(.dark, .dark *));` inmediatamente después de `@import "tailwindcss";`. |
| Bloqueo de contraseñas alfanuméricas | El `<input>` tenía `pattern="[0-9]*"`, pero `verifyPin` en `src/lib/auth.ts` acepta cualquier cadena. | Se elimina `pattern="[0-9]*"`, se agrega `noValidate` en `<form>` y se valida con `validateLoginPinInput()`. |
| Accesibilidad incompleta y targets chicos | `<label>` sin `htmlFor`, sin `autoComplete="current-password"`, sin `aria-invalid`/`aria-describedby`/`role="alert"`, botón ojo sin `aria-label`/`aria-pressed`, barra superior sin `pt-safe`, controles `< 44px`. | Se corrigen todos los atributos ARIA, se agrega `pt-safe` y se llevan input y CTA a `h-11` (`44px`). |
| Race condition en `triggerShake` | `setTimeout` sin `useRef` ni cleanup podía cortar un shake consecutivo o ejecutarse tras unmount. | Se gestiona con `useRef` + cleanup en `useEffect` y reinicio con `shakeCount` para re-disparar la animación limpiamente. |
| Medidor rígido de 6 guiones sin estado de éxito | No indicaba longitud > 6 ni feedback visual de desbloqueo. | `getPinIndicatorState()` maneja `LOGIN_PIN_SLOTS = 6` + overflow `+N` y un estado `success` animado (`Acceso concedido`) antes de redirigir a `/`. |

---

## 2. Dirección Estética: *Kinetic Financial Atelier*

Mantiene la sobriedad tipográfica (`Geist Sans` / `Geist Mono`, `tabular-nums`) y soporte **Dual Theme (Claro / Oscuro)**, sumando profundidad arquitectónica y movimiento sutil a 60 FPS en GPU (cero dependencias nuevas):

1. **Fondo arquitectónico vivo (`.login-dot-grid` + `.login-aura-a` / `.login-aura-b`):** Grilla de puntos fina con máscara radial y dos halos direccionales muy suaves que se desplazan lentamente con `transform: translate3d(...)`, reaccionando con tinte sutil ante `error` o `success`.
2. **Emblema de Balanza Agyke animado (SVG propio):** Reproduce el isotipo de `icon.svg`. En reposo oscila levemente (`±2.2deg`, `.login-scale-sway`), se nivela al escribir, muestra un anillo orbital giratorio en `loading`, destello sutil en `error` y se transforma en un `Check` esmeralda con onda expansiva (`.login-unlock-ripple`) en `success`.
3. **Tarjeta con spotlight de puntero y haz superior (`.login-card-surface` + `.login-beam`):** Borde hairline nítido con reflejo radial que sigue el cursor (`--mx` / `--my`) y un haz fino de luz en el borde superior.
4. **Entrada escalonada y micro-interacciones:** `.login-enter` (fade-up escalonado con `cubic-bezier(0.22, 1, 0.36, 1)`), slots de PIN con pop-in (`.login-dot-pop`), alerta de error con entrada suave (`.login-error-in`) y botón principal con shimmer diagonal en hover (`.login-btn-shimmer`).
5. **Accesibilidad de movimiento:** Todas las animaciones `.login-*` se desactivan bajo `@media (prefers-reduced-motion: reduce)`.

---

## 3. Máquina de Estados Visuales (`src/lib/login-ui.ts`)

* `LOGIN_PIN_SLOTS = 6`
* `LoginVisualState = 'idle' | 'loading' | 'error' | 'success'`
* `validateLoginPinInput(raw: string)` — recorta espacios y valida que no esté vacío, permitiendo PINs numéricos o claves alfanuméricas.
* `getPinIndicatorState(pin: string, state: LoginVisualState)` — retorna `filledCount`, `overflowCount`, `activeSlotIndex`, `tone` y `slots` (booleans de longitud `6`).

---

## 4. Criterios de Aceptación
1. Funciona y se ve equilibrado tanto en **Modo Claro** como en **Modo Oscuro** usando `ThemeToggle`.
2. `dark:*` responde instantáneamente al toggle manual.
3. Acepta PINs numéricos y contraseñas alfanuméricas sin errores nativos del navegador.
4. Feedback animado claro en `idle`, `loading`, `error` (shake repetible) y `success` (ripple + checkmark + redirección suave a `/`).
5. Pasa `npm test`, `npm run typecheck`, `npm run lint`, `npm run build` y `npm run board`.
