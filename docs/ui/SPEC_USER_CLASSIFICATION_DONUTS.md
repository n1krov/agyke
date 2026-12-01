# SPEC_USER_CLASSIFICATION_DONUTS.md

> **Estado:** Aprobada — En ejecución (Fase 16: Arquitectura Genérica Por Usuario `1..N`)  
> **Metodología:** Spec-Driven Development (SDD)  
> **Rama activa:** `feat/per-user-analytics-and-filters` (desde `dev`)  
> **Estética:** Editorial Financial Craft + Dual Theme (Claro / Oscuro)

---

## 1. Problema Detectado (Ambigüedad Contable y Hardcoding de 2 Usuarios)

Al auditar toda la interfaz Web de **Agyke** pensando en claridad contable y escalabilidad futura a **N usuarios registrados**, se detectaron cuatro puntos que hoy mezclan usuarios o asumen exactamente 2 participantes (`userA` / `userB`):

1. **Gráfico de Tarta ("Por Clasificación") Global Ambiguo (`AnalyticsSection.tsx` y `/analytics`):**
   - Las 4 clasificaciones (`50`, `100`, `-100`, `0`) dependen de **quién cargó el gasto (`tx.user_id`)**.
   - Al mezclar todos los usuarios en una sola tarta, `"Favor 100%"`, `"Deuda Mía"` y `"Personal"` pierden dueño: no queda claro quién puso plata por quién ni de quién es cada gasto personal.
2. **Libro de Movimientos sin Filtro por Usuario (`TransactionsTable.tsx`):**
   - Permite filtrar por clasificación y por etiqueta (`#tag`), pero no tiene filtro rápido por usuario registrado para cruzar `Usuario × Clasificación × Etiqueta`.
3. **Evolución Acumulada Global sin Filtro por Usuario (`AnalyticsSection.tsx`):**
   - Muestra únicamente la curva total acumulada combinando a todos los usuarios, sin posibilidad de aislar la evolución, promedio y mayor gasto de un usuario específico.
4. **Gráficos y KPIs de `/analytics` Hardcodeados a 2 Usuarios (`userA` / `userB`):**
   - **Paridad de Aporte:** renderiza solo 2 segmentos fijos (`aporteUserA`, `aporteUserB`).
   - **Cara a Cara (50/50):** el `BarChart` solo admite 2 barras fijas.
   - **Interacción Temporal:** el `LineChart` solo dibuja 2 líneas fijas (`userAAccum`, `userBAccum`).

---

## 2. Solución Arquitectural Genérica (`1..N` Usuarios Registrados)

Toda la capa de analítica y filtrado pasa a iterar dinámicamente sobre la tabla `users` de Agyke (`1`, `2` o `N` usuarios), resolviendo siempre el nombre visible Web mediante el `alias` (o `name` original de Telegram si no hay alias), sin tocar el motor financiero de `net_balance` ni el bot.

### 2.1 Gráficos de Tarta (Donut) Independientes por Usuario

- Se renderiza **una tarjeta con su propio Donut interactivo por cada usuario registrado**.
- Cada tarjeta incluye `<UserAvatar />`, `displayName`, total propio, conteo de movimientos y porcentajes calculados sobre el **total registrado por ese usuario**.
- Cada fila de la leyenda muestra una **aclaración contextual inequívoca** vinculada al dueño de la tarjeta:
  - `50` → **50/50 Mitad** · `Pagó {displayName}`
  - `100` → **Favor 100%** · `A favor de {displayName}`
  - `-100` → **Deuda Propia** · `Debe {displayName}`
  - `0` → **Personal** · `Solo {displayName}`

### 2.2 Filtros Rápidos por Usuario en Dashboard (`/`)

1. **Libro de Movimientos (`TransactionsTable.tsx`):**
   - Nueva barra de chips `Usuario:` (`Todos` | `[Avatar] Usuario 1` | `[Avatar] Usuario 2` | ... N usuarios), combinable con texto libre, clasificación y etiqueta.
   - El contador de registros y el estado vacío (`Limpiar filtros`) contemplan también el filtro de usuario.
2. **Evolución Acumulada (`AnalyticsSection.tsx`):**
   - Selector compacto en la cabecera (`Todos` | `{Usuario 1}` | `{Usuario 2}` | ... N) que recalcula en vivo la curva acumulada y la tira inferior (`Total`, `Promedio`, `Mayor`) para el universo seleccionado.

### 2.3 Generalización `1..N` en Analítica Mensual (`/analytics` y `GET /api/analytics`)

Se incorpora una paleta semántica cíclica Dual Theme por usuario (Azul, Esmeralda, Ámbar, Violeta, Rosa, Cian) y nuevas colecciones genéricas en el payload de `GET /api/analytics?month=YYYY-MM` (preservando los campos legados para 100% retrocompatibilidad):

1. **`classificationByUser: UserClassificationBreakdown[]`:** alimenta `<UserClassificationGrid />` en `/analytics`.
2. **`kpis.usersContribution: AnalyticsUserContribution[]`:** alimenta la barra segmentada multicolor y leyenda de **Paridad de Aporte** para `1..N` usuarios.
3. **`headToHead.users: AnalyticsHeadToHeadUser[]`:** alimenta el `BarChart` de **Cara a Cara (50/50)** con `1..N` barras ordenadas por usuario registrado, calculando líder y diferencia respecto al segundo lugar.
4. **`interactionUsers: AnalyticsInteractionUserMeta[]` + `interactionTimeline[i].byUser`:** alimenta el `LineChart` de **Interacción Temporal** con `1..N` líneas independientes, leyenda con totales al cierre del mes y tooltip dinámico.

---

## 3. Motor Puro Compartido (`src/services/classification-breakdown.ts`)

Módulo puro sin dependencias externas (consumido en Web vía `@/shared/services/classification-breakdown` y en tests con `node:test`):

### 3.1 Contratos TypeScript (`src/types/database.ts` y `web/src/types/database.ts`)

```ts
export interface UserClassificationSlice {
  key: ClassificationType;
  name: string;
  contextHint: string;
  value: number;
  count: number;
  percentage: number;
}

export interface UserClassificationBreakdown {
  userId: string;
  displayName: string;
  totalAmount: number;
  transactionsCount: number;
  items: UserClassificationSlice[];
}

export interface AnalyticsUserContribution {
  id: string;
  name: string;
  total: number;
  percentage: number;
  count: number;
}

export interface AnalyticsInteractionUserDay {
  accum: number;
  daily: number;
  count: number;
}

export interface AnalyticsInteractionUserMeta {
  id: string;
  name: string;
  totalAccum: number;
  totalCount: number;
}
```

### 3.2 Funciones Puras Exportadas

1. `buildClassificationBreakdownByUser(users, transactions): UserClassificationBreakdown[]`
   - Itera genéricamente sobre `users` (soporta `0`, `1`, `2` o `N` usuarios).
   - Incluye usuarios sin movimientos en el período con `totalAmount: 0`, `items: []`.
   - Agrupa transacciones con `user_id` huérfano en una entrada fallback defensiva para no perder volumen.
   - Orden fijo `['50', '100', '-100', '0']`, solo clasificaciones con `value > 0`, redondeo exacto a 2 decimales.
2. `buildUserContributions(users, transactions): AnalyticsUserContribution[]`
   - Calcula desembolso total, conteo y porcentaje de aporte sobre el gasto total para cada usuario registrado.
3. `buildSharedHeadToHeadByUser(users, transactions)`
   - Calcula exclusivamente sobre gastos `'50'` el monto crudo, porcentaje y conteo por usuario registrado (`1..N`), más `leaderName` y `difference` contra el escolta (o `'Empate'` si igualan en el tope).
4. `buildInteractionTimelineByUser(users, transactions, daysInMonth, monthShort)`
   - Genera la serie diaria (`1..daysInMonth`) con `byUser[userId]` + campos retrocompatibles `userAAccum`/`userBAccum` y resumen `interactionUsers`.

---

## 4. Diseño Editorial y Layout Responsivo (`N` Usuarios)

### 4.1 `<UserClassificationDonutCard />` y `<UserClassificationGrid />`

- **Grilla adaptable:**
  - `N === 1`: `grid-cols-1 max-w-xl`
  - `N === 2`: `grid-cols-1 lg:grid-cols-2 gap-6`
  - `N >= 3`: `grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6`
- **Estado interactivo independiente** por tarjeta (hover/tap en un Donut no altera los demás).
- **Separación tipográfica clara:** monto en `tabular-nums` + pastilla `{percentage}%` con `gap-2.5` y targets táctiles `min-h-[44px]`.

### 4.2 Paleta Cíclica Dual Theme por Usuario

Para gráficos multi-usuario (`Paridad`, `Cara a Cara`, `Interacción Temporal`):
1. Azul (`#60A5FA` dark / `#2563EB` light)
2. Esmeralda (`#34D399` dark / `#059669` light)
3. Ámbar (`#FBBF24` dark / `#D97706` light)
4. Violeta (`#A78BFA` dark / `#7C3AED` light)
5. Rosa (`#FB7185` dark / `#E11D48` light)
6. Cian (`#22D3EE` dark / `#0891B2` light)

---

## 5. Plan de Implementación SDD — Fase 16 (`UI-70` a `UI-76`)

- **`UI-70` (P0):** Especificación técnica (`SPEC_USER_CLASSIFICATION_DONUTS.md`) y sincronización de documentación/tablero.
- **`UI-71` (P0):** Motor puro `src/services/classification-breakdown.ts` (donuts, aportes, cara a cara 50/50 e interacción temporal para `1..N` usuarios) + suite de tests `src/tests/classification-breakdown.test.ts`.
- **`UI-72` (P0):** Ampliación de contratos TypeScript (`src/types/database.ts`, `web/src/types/database.ts`) y endpoint `GET /api/analytics` emitiendo métricas `1..N` con retrocompatibilidad.
- **`UI-73` (P0):** Componentes reutilizables `<UserClassificationDonutCard />` y `<UserClassificationGrid />` en Dual Theme.
- **`UI-74` (P0):** Integración de Donuts por usuario y selector por usuario en `Evolución Acumulada` en Dashboard (`page.tsx`, `AnalyticsSection.tsx`).
- **`UI-75` (P0):** Filtro rápido por usuario (`Todos` + usuarios registrados con avatar) en `TransactionsTable.tsx`.
- **`UI-76` (P1):** Generalización `1..N` en `/analytics` (Donuts por usuario, Paridad multicolor, Cara a Cara N barras e Interacción Temporal N líneas) + verificación integral CI y cierre documental.

---

## 6. Criterios de Aceptación Innegociables

1. Ningún gráfico ni filtro de esta fase hardcodea nombres ni limita el render a 2 usuarios (`1`, `2` y `3+` usuarios cubiertos por tests).
2. Cada usuario registrado muestra su `displayName` (respetando el `alias` Web).
3. Las tartas por usuario eliminan cualquier ambigüedad sobre `Favor 100%`, `Deuda Propia` y `Personal`.
4. `TransactionsTable` permite combinar libremente `Usuario × Clasificación × Etiqueta × Texto`.
5. Retrocompatibilidad total en `/api/analytics` y 0 regresiones en CI (`typecheck`, `lint`, `test`, `build`).
