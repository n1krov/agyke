# SPEC: Analítica por Etiquetas en `/analytics` (Tabs General / Por Etiquetas)

> **Fase:** Fase 20 (`UI-92` a `UI-96`)  
> **Estado:** Implementado  
> **Fecha:** 4 de Diciembre de 2026  
> **Alineación:** `Editorial Financial Craft`, Dual Theme (Claro/Oscuro), Mobile-First, Arquitectura Genérica `1..N`

---

## 1. Propósito y Alcance

Complementar el centro de analítica mensual [`/analytics`](../../web/src/app/analytics/page.tsx) —que actualmente responde *"cómo y quién gastó"*— con una pestaña dedicada **`Por Etiquetas`** que responda **"en qué se fue la plata"**, apoyada en las etiquetas `N:M` (`tags` / `transaction_tags`) y en el clasificador de gastos de la Fase 19.

### Decisiones de Diseño Aprobadas
1. **Navegación por Pestañas dentro de `/analytics` (Opción A):**
   - Dos pestañas sincronizadas con el selector mensual `[ ‹ Mes › ]`: **`General`** (vista actual intacta) y **`Por Etiquetas`**.
   - Soporte de deep-link por query string: `/analytics?tab=tags` y `/analytics?month=YYYY-MM&tab=tags`.
2. **Filtro Rápido de Alcance en `Por Etiquetas`:**
   - **`Todos`**: todos los gastos del mes.
   - **`Solo 50/50`**: gastos compartidos (`classification === '50'`).
   - **`Por Usuario`** (`1..N` usuarios registrados con avatares y alias Web).
   - El mismo filtro de alcance se aplica tanto al mes actual como al mes anterior para que las variaciones MoM sean matemáticamente coherentes.
3. **Transparencia Multi-Etiqueta (`N:M`):**
   - Cuando un gasto posee 2 o más etiquetas, su monto se refleja en cada una de las etiquetas asociadas.
   - El motor informa `multiTagTxCount` para exhibir una nota aclaratoria discreta y evitar interpretaciones erróneas de suma >100%.

---

## 2. Motor Puro Compartido (`src/services/tag-analytics.ts`)

### Contratos Principales
- `TagAnalyticsScope`: `{ type: 'ALL' } | { type: 'SHARED_50' } | { type: 'USER'; userId: string }`
- `TagAnalyticsTxRecord`: `{ id: string; user_id: string; amount: number; classification: ClassificationType; tagIds: string[] }`
- `AntExpenseQuadrant`: `'ant_expense' | 'critical' | 'big_ticket' | 'low_impact'`

### Reglas de Cálculo
1. **Cobertura de Clasificación (`coverage`):**
   - Un gasto está clasificado si `tagIds.length > 0`; en caso contrario aporta a `unclassifiedAmount` y `unclassifiedCount`.
   - `amountCoveragePct`: porcentaje del monto total del mes (en el alcance activo) que tiene al menos 1 etiqueta (`100` si no hay gastos).
   - `countCoveragePct`: porcentaje de transacciones clasificadas.
   - `multiTagTxCount`: cantidad de transacciones del alcance con `tagIds.length >= 2`.
2. **Ranking por Etiqueta + Variación MoM (`ranking`):**
   - Se agrupan todas las transacciones del mes actual (en el alcance activo) por `tagId` y se compara el total contra el mes anterior bajo el mismo alcance (`prevTotal`).
   - `avgTicket = total / count`.
   - `shareOfMonthPct`: porcentaje del total de la etiqueta respecto al monto total real del mes (`totalAmount`).
   - `momDeltaAmount = total - prevTotal`.
   - `momVariationPct`: si `prevTotal > 0`, `Math.round(((total - prevTotal) / prevTotal) * 1000) / 10`; si `prevTotal === 0` y `total > 0`, `null` con `isNewComparedToPrev = true`.
   - Orden: `total` descendente, luego `count` descendente, luego `name` ascendente.
3. **Detector de Gastos Hormiga (Cuadrantes Frecuencia vs. Ticket Promedio):**
   - Se calcula `frequencyThreshold = Math.max(2, median(counts))` (garantizando que una etiqueta con 1 sola compra nunca sea etiquetada como alta frecuencia / gasto hormiga) y `avgTicketThreshold = median(avgTickets)`.
   - Clasificación por etiqueta:
     - `count >= frequencyThreshold && avgTicket < avgTicketThreshold` → **`ant_expense`** (*Gasto Hormiga*)
     - `count >= frequencyThreshold && avgTicket >= avgTicketThreshold` → **`critical`** (*Rubro Crítico*)
     - `count < frequencyThreshold && avgTicket >= avgTicketThreshold` → **`big_ticket`** (*Compra Grande*)
     - `count < frequencyThreshold && avgTicket < avgTicketThreshold` → **`low_impact`** (*Menor Impacto*)

---

## 3. Contrato de API (`GET /api/analytics?month=YYYY-MM`)

Se extiende `AnalyticsMonthPayload` con un campo opcional y retrocompatible `tagAnalyticsSource`:
- `users`: lista ordenada de usuarios `{ id, displayName }` (`1..N` respetando `alias` Web).
- `tags`: catálogo de etiquetas `{ id, name, color }`.
- `currentTransactions`: registros ligeros `TagAnalyticsTxRecord[]` del mes seleccionado con sus `tagIds`.
- `previousTransactions`: registros ligeros `TagAnalyticsTxRecord[]` del mes anterior con sus `tagIds`.
- **Resiliencia:** Si `tags` o `transaction_tags` todavía no existen (`42P01` / `PGRST205`), el endpoint responde igualmente con `tags: []` y `tagIds: []` sin romper `/analytics`.

---

## 4. Diseño Visual y Componentes (`web/src/components/analytics/TagAnalyticsTab.tsx`)

1. **Barra de Filtro de Alcance:** Pills editoriales `Todos`, `Solo 50/50` y botones con `<UserAvatar />` para cada usuario (`1..N`).
2. **Tira Superior de Cobertura y KPIs:**
   - **Tarjeta de Cobertura:** porcentaje de monto etiquetado, barra de progreso semántica, detalle de gastos clasificados vs pendientes y acceso directo `Clasificar X pendientes ↗` hacia `/settings?tab=tags&view=classify&period=<selectedMonth>` cuando `unclassifiedCount > 0`.
   - **Rubro #1 del Mes:** etiqueta líder, monto, `%` del mes y cantidad de compras.
   - **Alerta de Variación / Hormiga:** destaca la etiqueta con mayor incremento MoM (o la cantidad de rubros hormiga detectados).
3. **Ranking de Gasto por Etiqueta + MoM + Fila Sin Clasificar:**
   - Barras horizontales editoriales con color semántico por etiqueta (`TagColorToken` en Light/Dark), badge MoM (`+X%`, `-X%`, `Nuevo`), ticket promedio, cantidad de compras y **cross-highlight** interactivo con el gráfico de dispersión.
   - Fila diferenciada **`Sin clasificar`** (solo si `unclassifiedCount > 0`) con enlace directo al clasificador.
4. **Detector de Gastos Hormiga (`ScatterChart` Recharts):**
   - Eje X: Frecuencia (cantidad de compras). Eje Y: Ticket promedio (`$Xk`). Tamaño de burbuja (`ZAxis`): monto total mensual.
   - Líneas de referencia punteadas en `frequencyThreshold` y `avgTicketThreshold` demarcando los 4 cuadrantes.
   - Tooltip Dual Theme y panel resumen inferior listando explícitamente los rubros en cuadrante **`Gasto Hormiga`** para lectura inmediata en mobile.

---

## 5. Plan SDD (Fase 20)

- **UI-92:** Especificación `docs/ui/SPEC_TAG_ANALYTICS_TAB.md` y registro en tablero/roadmap.
- **UI-93:** Motor puro `src/services/tag-analytics.ts` y tests unitarios `src/tests/tag-analytics.test.ts`.
- **UI-94:** Contratos TypeScript (`src/types/database.ts`, `web/src/types/database.ts`) y payload `tagAnalyticsSource` en `GET /api/analytics`.
- **UI-95:** Componente modular `web/src/components/analytics/TagAnalyticsTab.tsx` (alcance, cobertura, ranking MoM, sin clasificar y detector de gastos hormiga).
- **UI-96:** Integración de pestañas `General` / `Por Etiquetas` en `web/src/app/analytics/page.tsx`, verificación completa y cierre de bitácora.
