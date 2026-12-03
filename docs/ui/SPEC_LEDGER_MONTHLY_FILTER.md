# SPEC_LEDGER_MONTHLY_FILTER.md - Corte Mensual y Filtro de Historial Total en el Libro de Movimientos (`/`)

> **Estado:** Aprobada para Revisión SDD (Fase 17C)
> **Fecha:** 2026-12-03
> **Depende de:** `SPEC_USER_CLASSIFICATION_DONUTS.md` (Fase 16 / filtro por usuario en `TransactionsTable.tsx`)

---

## 1. Motivación y Objetivo Funcional

Actualmente, el **Libro de Movimientos** del Dashboard principal (`web/src/components/TransactionsTable.tsx`) renderiza **todas las transacciones históricas en simultáneo**. A medida que se acumulan meses de uso, la lista se vuelve extensa y pesada visualmente, dificultando revisar los gastos del mes en curso tanto en desktop como en mobile.

### Objetivo
Incorporar un **corte mensual nativo** en el Libro de Movimientos (`TransactionsTable.tsx`):
1. **Por defecto, mostrar únicamente el mes calendario en curso (`YYYY-MM`)** para mantener la pantalla principal liviana y enfocada.
2. Permitir **navegar entre meses con historial** (`[ ‹ ]` / selector desplegable / `[ › ]`).
3. Permitir alternar con un clic a **`Todo el historial`** (`ALL`) cuando el usuario necesite consultar o filtrar los movimientos totales sin restricción de mes.
4. Mantener **combinación total** con los filtros existentes (buscador por texto, clasificación, usuario y etiqueta), con un atajo inteligente cuando una búsqueda no arroja resultados en el mes actual pero sí existen coincidencias en el historial completo.

---

## 2. Reglas de Negocio y Motor Puro (`src/lib/ledger-period.ts`)

Para garantizar determinismo y cobertura por tests unitarios (`node:test`), la lógica de períodos mensuales se encapsula en `src/lib/ledger-period.ts`:

### 2.1. Contratos y Tipos
```ts
export type LedgerPeriodSelection = 'ALL' | string; // 'ALL' o 'YYYY-MM'

export interface LedgerMonthOption {
  key: string;        // 'YYYY-MM' (ej. '2026-12')
  shortLabel: string; // 'Dic 2026'
  longLabel: string;  // 'Diciembre 2026'
  count: number;      // Cantidad de movimientos en ese mes
}
```

### 2.2. Funciones Puras Requeridas
1. `toMonthKey(input: Date | string): string | null`
   - Normaliza una fecha `Date` o ISO string a clave `YYYY-MM` (zona horaria consistente `America/Argentina/Buenos_Aires` cuando esté disponible, con fallback seguro a UTC/local para fechas válidas; devuelve `null` ante strings inválidos).
2. `getCurrentMonthKey(referenceDate?: Date): string`
   - Devuelve el mes actual en formato `YYYY-MM`.
3. `formatMonthLabels(monthKey: string): { shortLabel: string; longLabel: string }`
   - Convierte `'2026-12'` en `{ shortLabel: 'Dic 2026', longLabel: 'Diciembre 2026' }` en español (`es-AR`) capitalizado.
4. `extractAvailableMonths(transactions, currentMonthKey): LedgerMonthOption[]`
   - Extrae todos los meses únicos presentes en `transactions`, cuenta los movimientos de cada mes, **garantiza que `currentMonthKey` siempre esté presente** (con `count: 0` si el mes recién empieza) y ordena de forma descendente (más reciente primero).
5. `filterTransactionsByPeriod(transactions, period: LedgerPeriodSelection)`
   - Si `period === 'ALL'`, devuelve todas las transacciones sin filtrar.
   - Si `period` es `'YYYY-MM'`, devuelve únicamente las transacciones cuyo `toMonthKey(tx.created_at) === period`.
6. `getAdjacentMonthKey(availableMonths, currentMonthKey, direction: 'prev' | 'next'): string | null`
   - Navega sobre la lista ordenada descendentemente de `availableMonths`:
     - `'prev'` (mes más antiguo): índice `+ 1` (o `null` si ya está en el mes más antiguo).
     - `'next'` (mes más reciente): índice `- 1` (o `null` si ya está en el más reciente).
   - Evita clics vacíos en meses sin registros fuera del mes actual.

---

## 3. Especificación Visual y UX (`TransactionsTable.tsx`)

### 3.1. Barra de Control de Período Mensual
Ubicada en el encabezado del Libro de Movimientos (integrada limpiamente junto al título/subtítulo y antes del buscador):

- **Modo Mes Activo (`selectedPeriod !== 'ALL'`):**
  - Control compacto con borde hairline:
    - Botón `[ ‹ ]` (mes anterior disponible; deshabilitado si no hay mes más antiguo).
    - `<select>` estilizado (o trigger compacto) con ícono `Calendar` mostrando `Dic 2026 (14)` y listando todos los meses disponibles (`availableMonths`) con su conteo.
    - Botón `[ › ]` (mes siguiente disponible; deshabilitado si ya está en el más reciente).
  - Botón pill contiguo: **`Todos`** / **`Historial total`** (inactivo en modo mes; al hacer clic cambia `selectedPeriod` a `'ALL'`).
  - Si está viendo un mes pasado distinto al mes actual, mostrar pill discreta **`Mes actual`** para volver con 1 clic.
- **Modo Historial Total (`selectedPeriod === 'ALL'`):**
  - El botón **`Historial total`** queda resaltado con estilo activo (`bg-[var(--brand-accent)] text-[var(--canvas)]`).
  - Al lado, botón rápido **`Este mes`** (`currentMonthKey`) y el selector de mes para saltar directo a cualquier mes específico.

### 3.2. Subtítulo y Total Filtrado en Vivo
Se actualiza el subtítulo del Libro de Movimientos para dar contexto inmediato del corte activo:
- **En modo mes:** `"Dic 2026 · 14 movimientos (de 320 totales) · Suma filtrada: $ 284.500"`
- **En modo `ALL`:** `"Historial completo · 320 movimientos · Suma filtrada: $ 4.120.000"`
- Los montos se muestran siempre en `font-mono tabular-nums`.

### 3.3. Estados Vacíos Inteligentes (Sin Frustración)
1. **Mes actual sin movimientos aún (ej. día 1 del mes, sin otros filtros activos):**
   - Mensaje claro: `"Sin movimientos registrados en Diciembre 2026"`.
   - Botones directos de 1 clic:
     - **`Ver [último mes con actividad]`** (si existe al menos un mes con `count > 0`).
     - **`Ver todo el historial`**.
2. **Búsqueda o filtros activos sin resultados en el mes seleccionado, pero SÍ hay coincidencias en el historial completo:**
   - Se calcula en memoria `totalMatchesInAllHistory` (mismos filtros de texto/clasificación/usuario/tag evaluados sobre todas las transacciones).
   - Si `totalMatchesInAllHistory > 0`, el estado vacío muestra un botón destacado:
     - **`Buscar en todo el historial (${totalMatchesInAllHistory} coincidencias)`** que cambia `selectedPeriod` a `'ALL'` sin borrar lo que el usuario escribió.
3. **Botón `Limpiar filtros`:**
   - Restaura búsqueda, clasificación, usuario y etiqueta a `'ALL'`, conservando el período mensual o permitiendo pasar a `'ALL'` explícitamente.

### 3.4. Ergonomía Mobile-First (`360px` – `430px`)
- Controles táctiles con altura cómoda (`min-h-[36px]`), sin desborde horizontal (`flex-wrap` o distribución limpia en 2 filas compactas en `<sm`).
- Se mantiene intacta la vista dual existente: Card Feed en `<sm` y Tabla analítica de 6 columnas en `sm+`.

---

## 4. Casos Borde (Edge Cases)

| Escenario | Comportamiento Esperado |
| :--- | :--- |
| `0` transacciones totales | Muestra mes actual vacío sin botones rotos ni errores de división. |
| Inicio de mes sin cargas aún | Muestra el mes actual vacío con atajos directos al último mes con actividad y a `Todo el historial`. |
| Transacciones de un solo mes | `‹` y `›` deshabilitados; sigue disponible el switch `Historial total`. |
| Búsqueda de un gasto de hace 3 meses estando en el mes actual | Muestra `"0 resultados en Dic 2026"` + botón directo `"Ver en todo el historial (N coincidencias)"`. |
| Cambio de etiquetas en vivo (`TransactionDetailDrawer`) | Funciona exactamente igual tanto en vista mensual como en vista `ALL`. |

---

## 5. Criterios de Aceptación (Verificables)

1. Suite unitaria `src/tests/ledger-period.test.ts` en verde validando `toMonthKey`, `extractAvailableMonths` (inclusión garantizada del mes actual + orden descendente + conteos), `filterTransactionsByPeriod` (`'ALL'` vs `'YYYY-MM'`) y `getAdjacentMonthKey`.
2. Al abrir el Dashboard (`/`), el Libro de Movimientos filtra por defecto al **mes actual**.
3. El usuario puede navegar entre meses (`‹` / dropdown / `›`) o cambiar con 1 clic a **Todo el historial** (`ALL`).
4. El corte mensual se combina sin errores con buscador, clasificación, usuario y etiquetas, y ofrece atajo `"Ver en todo el historial (N coincidencias)"` cuando hay matches fuera del mes actual.
5. Cero desborde horizontal en mobile (`360px`) y soporte completo Dual Theme (Claro/Oscuro).

---

## 6. Tareas SDD Asociadas (Fase 17C)

- **`UI-85`**: Módulo puro `src/lib/ledger-period.ts` (extracción de meses disponibles, filtrado mensual/`ALL`, navegación adyacente y etiquetas `es-AR`) + suite de tests `src/tests/ledger-period.test.ts`.
- **`UI-86`**: Integración del corte mensual por defecto, navegador de meses, toggle `Historial total`, total filtrado en vivo y estado vacío con búsqueda en historial completo en `web/src/components/TransactionsTable.tsx`.
