# SPEC_COMPARATIVE_CUMULATIVE_EVOLUTION.md - Evolución Acumulada Comparativa por Usuario en el Dashboard (`/`)

> **Estado:** Aprobada para Revisión SDD (Fase 17)
> **Fecha:** 2026-12-03
> **Depende de:** `SPEC_USER_CLASSIFICATION_DONUTS.md` (Fase 16 / ADR-035) y `SPEC_ANALYTICS_CHARTS_AUDIT_AND_TEMPORAL_INTERACTION.md` (Fase 12 / ADR-030)

---

## 1. Motivación y Objetivo Funcional

Actualmente, el cuadro **Evolución Acumulada** al inicio del Dashboard (`web/src/components/AnalyticsSection.tsx`) ofrece un selector `[ Todos | Usuario A | Usuario B ... ]`, pero cuando está seleccionada la vista **`Todos`** grafica una única curva combinada (`AreaChart` con el total sumado).

Esa curva única oculta la **dinámica comparativa de interacción con Agyke**: no permite ver a simple vista cuánto fue cargando cada integrante a lo largo del tiempo ni en qué momentos uno tomó la delantera sobre el otro.

### Objetivo
Transformar la vista **`Todos`** de **Evolución Acumulada** en un **gráfico comparativo multi-línea (`1..N` usuarios; 2 líneas para los 2 usuarios actuales)** que muestre la evolución acumulada del volumen cargado en Agyke por cada usuario, manteniendo:
1. **Solo las líneas acumuladas por usuario** en el gráfico (sin superponer una tercera línea del total combinado, evitando ruido visual).
2. **El total combinado, promedio y mayor** en la tira de 3 KPIs inferiores (sin pérdida de métricas agregadas).
3. **Vista individual por usuario** intacta al seleccionar un usuario específico en el selector superior.

---

## 2. Reglas de Negocio y Modelo de Datos Puro

Para cumplir con SDD y testabilidad local (`node:test`), el cálculo de la serie temporal comparativa se extrae como función pura en `src/services/classification-breakdown.ts`:

### 2.1. Contratos TypeScript (`src/types/database.ts`)

```ts
export interface CumulativeUserMeta {
  id: string;
  name: string;
  totalAccum: number;
  totalCount: number;
  percentage: number;
}

export interface CumulativeUserPoint {
  accum: number;
  daily: number;
  count: number;
  cumCount: number;
}

export interface ComparativeCumulativePoint {
  dateKey: string;       // Clave ordenable YYYY-MM-DD (UTC / local normalizado)
  dateLabel: string;     // Etiqueta corta para eje X (ej. "12 nov")
  totalDaily: number;    // Suma cargada en esa fecha entre todos los usuarios
  totalAccum: number;    // Acumulado combinado hasta esa fecha (solo para tooltip/referencia)
  byUser: Record<string, CumulativeUserPoint>;
}

export interface ComparativeCumulativeTimelineResult {
  users: CumulativeUserMeta[];
  points: ComparativeCumulativePoint[];
  grandTotal: number;
  totalCount: number;
}
```

### 2.2. Función Pura `buildComparativeCumulativeTimeline`
Ubicación: `src/services/classification-breakdown.ts`.

**Entrada:**
- `users: readonly PerUserInputUser[]` (respeta el orden de registro y `alias` Web vía `resolveUserDisplayName`).
- `transactions: readonly PerUserInputTransaction[]` (todas las clasificaciones: `50`, `100`, `-100`, `0`, porque mide **interacción y volumen total cargado en Agyke**).

**Algoritmo determinista:**
1. Obtener la lista ordenada y deduplicada de usuarios (`collectOrderedUsers(users, transactions)`), garantizando escalabilidad genérica `1..N`.
2. Ordenar cronológicamente las transacciones por `created_at` ascendente (descartando fechas inválidas de forma defensiva).
3. Agrupar transacciones por **día calendario** (`YYYY-MM-DD` en zona `America/Argentina/Buenos_Aires` o fallback consistente `UTC` si no hay timezone explícito — estandarizado mediante helper determinista `toCalendarDateKey(isoDate)` para evitar saltos por huso horario).
4. Para cada fecha ordenada con al menos 1 transacción:
   - Sumar en `daily` y `count` lo cargado ese día por cada usuario.
   - Actualizar `runningAccum[userId] += daily` y `runningCount[userId] += count` (los usuarios sin cargas ese día **mantienen su acumulado previo** — *carry-forward* — para que las líneas nunca caigan a cero).
   - Emitir el punto `ComparativeCumulativePoint` con `byUser[userId] = { accum, daily, count, cumCount }`.
5. Construir `users: CumulativeUserMeta[]` con `totalAccum`, `totalCount` y `percentage` (`Math.round((totalAccum / grandTotal) * 100)`).
6. **Invariante verificable:** En el último punto de `points`, para todo usuario `u`:
   - `points[last].byUser[u.id].accum === u.totalAccum`
   - `points[last].byUser[u.id].cumCount === u.totalCount`
   - `Σ u.totalAccum === grandTotal` (redondeado a 2 decimales).

---

## 3. Especificación Visual y UX (`AnalyticsSection.tsx`)

### 3.1. Paleta Dual Theme Consistente
Se reutiliza la misma paleta cíclica por usuario definida en `/analytics` (extrayéndola a una constante compartida o manteniendo paridad exacta):
- **Dark:** `['#60A5FA', '#34D399', '#FBBF24', '#A78BFA', '#FB7185', '#22D3EE']` (Azul, Esmeralda, Ámbar, Violeta, Rosa, Cian)
- **Light:** `['#2563EB', '#059669', '#D97706', '#7C3AED', '#E11D48', '#0891B2']`

El índice de color de cada usuario se calcula sobre la lista ordenada de usuarios registrados, garantizando que **Usuario A** y **Usuario B** tengan **exactamente el mismo color** tanto en el Dashboard (`/`) como en `/analytics` y al filtrar individualmente.

### 3.2. Modo `"Todos"` (Comparativo Multi-Línea)
- **Subtítulo dinámico:** `"Comparativa de volumen cargado en Agyke por cada usuario a lo largo del tiempo"`.
- **Leyenda Comparativa Interactiva (arriba del gráfico):**
  - Una pastilla compacta por cada usuario con: punto de color de serie + nombre/alias + acumulado total (`$ 185.000`) + cantidad de cargas (`14 cargas`) + porcentaje (`54%`).
  - Clicar una pastilla cambia directamente el filtro a ese usuario para inspección individual.
- **Gráfico Recharts (`<LineChart />`):**
  - 1 `<Line type="monotone" />` por cada usuario (`dataKey="u_<userId>"`), `strokeWidth={2.25}`, `dot={false}` (o `dot={{ r: 3 }}` cuando hay ≤ 6 puntos para que se vea claro con pocos datos), `activeDot={{ r: 5 }}`.
  - Ejes X (`dateLabel`, `interval="preserveStartEnd"`) e Y (`$Xk`, formato compacto inteligente: si el máximo < `$1.000`, mostrar `$val` sin redondear a `$0k`).
  - Grilla horizontal muy sutil (`CartesianGrid strokeDasharray="3 3" vertical={false}`) adaptada a Dual Theme.
- **Tooltip Comparativo Editorial:**
  - Encabezado con la fecha (`12 nov`).
  - Una fila por usuario ordenada de mayor a menor acumulado en esa fecha:
    - Dot de color + Nombre + Acumulado (`$ 120.000`) en `tabular-nums`.
    - Si ese usuario cargó gastos en esa fecha (`daily > 0`), subtítulo inline: `+$ 15.000 (2 cargas ese día)`.
  - Pie del tooltip (cuando hay ≥ 2 usuarios): diferencia entre los 2 líderes en esa fecha (`Brecha: $ 30.000 · lidera [Nombre]`).

### 3.3. Modo Usuario Individual (`selectedUserId !== 'ALL'`)
- Mantiene el `<AreaChart />` individual con gradiente suave teñido del **color asignado a ese usuario** (en lugar del gris neutro), conservando el tooltip de detalle por transacción (`fecha · concepto`, `importe`, `acumulado`).

### 3.4. Tira Inferior de 3 KPIs
- En modo `"Todos"`: conserva `Total` (combinado), `Promedio` (por transacción) y `Mayor` (gasto más grande).
- En modo individual: refleja `Total`, `Promedio` y `Mayor` del usuario filtrado.

---

## 4. Casos Borde (Edge Cases)

| Escenario | Comportamiento Esperado |
| :--- | :--- |
| `0` transacciones | Estado vacío limpio: `"Sin datos suficientes para graficar"`. |
| `1` sola fecha / `1` transacción | Renderiza puntos visibles (`dot={{ r: 4 }}`) y leyenda con `$0` para el usuario sin cargas. |
| `1` usuario registrado | 1 línea con el color índice 0, sin pie de brecha en tooltip. |
| `2` usuarios registrados | 2 líneas comparativas (azul + esmeralda), leyenda con porcentajes y brecha en tooltip. |
| `3+` usuarios registrados | `N` líneas con paleta cíclica Dual Theme, sin truncar ni hardcodear A/B. |
| Múltiples gastos en un mismo día | Se consolidan en el punto diario sumando `daily` y `count` para evitar etiquetas duplicadas en el eje X. |

---

## 5. Criterios de Aceptación (Verificables)

1. Función pura `buildComparativeCumulativeTimeline` cubierta con tests unitarios en `src/tests/classification-breakdown.test.ts` (0 txs, múltiples txs mismo día, carry-forward de acumulados, 1 usuario, 2 usuarios, 3 usuarios y respeto de `alias`).
2. En el Dashboard (`/`), la vista `Todos` de `Evolución Acumulada` grafica 1 línea acumulada por usuario (2 líneas con 2 usuarios) sin tercera línea combinada.
3. El tooltip comparativo y la leyenda interactiva reflejan acumulados, cargas del día y participación `%` en `tabular-nums`.
4. La vista por usuario individual sigue funcionando con consistencia cromática y los 3 KPIs inferiores muestran el total combinado en vista `Todos`.
5. Responsivo sin desborde en mobile (`360px`) y Dual Theme (Claro/Oscuro) legible.

---

## 6. Tareas SDD Asociadas (Fase 17B)

- **`UI-79`**: Función pura `buildComparativeCumulativeTimeline` en `src/services/classification-breakdown.ts`, tipos en `src/types/database.ts` y tests unitarios en `src/tests/classification-breakdown.test.ts`.
- **`UI-80`**: Refactor de `AnalyticsSection.tsx` (gráfico comparativo `LineChart` en vista `Todos`, leyenda interactiva, tooltip comparativo y validación CI).
