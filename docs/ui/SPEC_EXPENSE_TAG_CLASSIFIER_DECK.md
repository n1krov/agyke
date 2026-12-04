# SPEC: Clasificador de Gastos por Etiquetas (Card Deck) e Indicador en Libro de Movimientos

> **Fase:** Fase 19 (`UI-87` a `UI-91`)  
> **Estado:** Implementado  
> **Fecha:** 4 de Diciembre de 2026  
> **Alineación:** `Editorial Financial Craft`, Dual Theme (Claro/Oscuro), Mobile-First, `src/lib/ledger-period.ts`

---

## 1. Problema y Objetivo

Actualmente en **Agyke**, las etiquetas (`tags` / `transaction_tags`) existen como catálogo ABM en `/settings` y pueden asignarse gasto por gasto abriendo el `<TransactionDetailDrawer />` desde el Libro de Movimientos. Sin embargo:

1. Clasificar muchos gastos históricos o acumulados del mes uno por uno abriendo y cerrando drawers resulta lento y tedioso.
2. En el Dashboard (`/`), dentro del **Libro de Movimientos**, no existe visibilidad inmediata de cuántos gastos bajo el filtro activo todavía no tienen ninguna etiqueta asignada.
3. Contar con gastos consistentemente etiquetados es la base necesaria para futuros gráficos y métricas analíticas por categoría/etiqueta.

**Objetivo:** Incorporar un **Clasificador de Gastos tipo Mazo de Tarjetas Apiladas** dentro de la pestaña `Etiquetas` en `/settings` (con filtro por mes o historial completo, selección múltiple de etiquetas y modal de creación rápida de etiqueta), conectado directamente con un indicador dinámico **`X sin clasificar`** en el **Libro de Movimientos** que desaparece por completo cuando todos los movimientos filtrados ya están clasificados.

---

## 2. Reglas de Negocio y Motor Puro (`src/services/expense-classifier.ts`)

Un gasto (`Transaction`) se considera **sin clasificar por etiquetas** si y solo si:
- `tx.tags` es `undefined`, `null` o un arreglo vacío (`tx.tags.length === 0`).

### Funciones Puras Compartidas
Exportadas desde `src/services/expense-classifier.ts` (consumibles vía `@/shared/services/expense-classifier` en `web/`):

1. `isTransactionUnclassified(tx)`: determina si una transacción no posee etiquetas.
2. `filterUnclassifiedTransactions(transactions)`: retorna únicamente las transacciones sin etiquetas.
3. `countUnclassifiedTransactions(transactions)`: cuenta las transacciones sin etiquetas dentro de un conjunto dado (usado sobre `filtered` en `TransactionsTable` y en `/settings`).
4. `resolveClassifierInitialPeriod(rawPeriod, currentMonthKey)`: resuelve de forma segura un parámetro de período (`'ALL'` o `'YYYY-MM'` válido vía `isValidMonthKey`), cayendo al mes actual ante entradas ausentes o inválidas.
5. `buildClassifierHref(period)`: genera la URL de deep-link `/settings?tab=tags&view=classify&period=<period>`.
6. `buildClassifierQueue(transactions, period, skippedIds)`:
   - Filtra transacciones sin etiquetas.
   - Aplica el corte temporal (`period`: mes `'YYYY-MM'` o `'ALL'`) reutilizando `filterTransactionsByPeriod` de `src/lib/ledger-period.ts`.
   - Mueve las tarjetas saltadas (`skippedIds`) al final del mazo manteniendo su orden relativo.
7. `summarizeUnclassifiedPeriods(transactions, activePeriod, currentMonthKey)`:
   - Calcula `months` (meses disponibles con el conteo de gastos sin clasificar en cada mes, siempre incluyendo el mes actual), `activeCount`, `totalUnclassified` y `otherMonthsCount`.
8. `toggleTagSelection(selectedIds, tagId)`: agrega o quita un `tagId` de la selección activa sin duplicados.
9. `applyTagUsageIncrement(tags, assignedTagIds)`: incrementa inmutablemente `usage_count` en las etiquetas recién asignadas.

---

## 3. Contrato de API Backend (`GET /api/transactions/untagged`)

- **Archivo:** `web/src/app/api/transactions/untagged/route.ts`
- **Seguridad:** Protegido automáticamente por `web/src/middleware.ts` (sesión HMAC `agyke_session`).
- **Comportamiento:**
  - Consulta en paralelo `transactions` (`select('*, users(*)').order('created_at', { ascending: false })`) y `transaction_tags` (`select('transaction_id')`).
  - Construye un `Set` de `transaction_id` ya etiquetados y devuelve exclusivamente las transacciones sin filas en `transaction_tags`, con `tags: []`.
  - Resiliencia ante migración pendiente (`42P01` / `PGRST205` en `transaction_tags`): devuelve todas las transacciones con `tags: []` sin fallar.
  - Parámetro opcional `?month=YYYY-MM`: si se provee un mes válido, filtra el resultado antes de responder; si se omite o es `ALL`, devuelve todas las transacciones sin clasificar para filtrado instantáneo por mes en cliente.
- **Escritura:** Reutiliza los endpoints existentes:
  - `PUT /api/transactions/[id]/tags` (`{ tagIds: string[] }`) para confirmar las etiquetas de la tarjeta activa.
  - `POST /api/tags` (`{ name, color }`) para crear nuevas etiquetas desde el modal in-situ.

---

## 4. Diseño UI / UX

### 4.1 Sub-vista "Clasificar Gastos" en `/settings` (Pestaña Etiquetas)
Dentro de `/settings`, cuando la pestaña `Etiquetas` está activa, se ofrece una navegación limpia por sub-vista:
- **Catálogo (`catalog`)**: ABM completo de etiquetas existente (crear, editar, eliminar).
- **Clasificar Gastos (`classify`)**: con badge contador en vivo cuando existen gastos sin clasificar.

Soporte de Deep-Linking por URL:
- `/settings?tab=tags&view=classify&period=YYYY-MM` (o `period=ALL`) abre directamente la pestaña `Etiquetas` en modo `Clasificar Gastos` con el período solicitado pre-seleccionado.

#### Filtro de Período (Mes o Todos)
- Navegador `[ ‹ ] [ Mes (N) ▾ ] [ › ]` donde `(N)` indica cuántos gastos **sin clasificar** tiene ese mes.
- Botón toggle **`Todos`** (`ALL`) para traer todos los gastos sin clasificar sin restricción mensual.
- Atajo **`Mes actual`** si el usuario está viendo otro período.
- Barra de progreso compacta mostrando `Pendientes` y `Clasificados en esta sesión`.

#### Mazo de Tarjetas Apiladas (`ExpenseClassifierDeck.tsx`)
- Presentación visual de **mazo apilado**: la tarjeta activa al frente y hasta 2 tarjetas posteriores asomando detrás con escala y desplazamiento vertical sutiles (`scale`, `translateY`, bordes hairline Dual Theme), con transición fluida al confirmar o saltar.
- **Datos visibles en la tarjeta activa:**
  - Posición en la cola (`1 de N`), Pagador (`UserAvatar` + alias Web `getUserDisplayName`), Fecha y hora exacta (`es-AR`).
  - Monto monumental en `tabular-nums` (`$ XX.XXX,XX ARS`), Concepto completo, `BadgeClassification` (`50`, `100`, `-100`, `0`) e Impacto en Balance (`+$`, `-$`, `$0`).
- **Selector Múltiple de Etiquetas:**
  - Lista de todas las etiquetas disponibles en el catálogo como chips seleccionables (permite elegir **1 o más etiquetas** antes de confirmar).
  - Chip/botón destacado **`+ Nueva etiqueta`** integrado junto a las disponibles.
- **Modal de Creación de Etiqueta (`CreateTagModal.tsx`):**
  - Modal editorial Dual Theme (`role="dialog"`, `aria-modal="true"`, cierre con `Esc` o clic externo).
  - Permite ingresar nombre (máx. 28 caracteres), elegir color semántico (`VALID_TAG_COLORS`) con vista previa `<TagBadge />` en vivo y guardar vía `POST /api/tags`.
  - Al crearse exitosamente: se agrega al catálogo global de `/settings`, **queda automáticamente seleccionada** en la tarjeta actual y se cierra el modal para seguir seleccionando o confirmar.
- **Acciones de Tarjeta:**
  - **`Confirmar`** (primario, habilitado con >= 1 etiqueta seleccionada): persiste vía `PUT /api/transactions/[id]/tags`, retira la tarjeta del mazo, actualiza `usage_count` de las etiquetas y avanza a la siguiente tarjeta.
  - **`Saltar`** (secundario, visible cuando hay > 1 pendiente): mueve la tarjeta actual al fondo de la pila para revisarla más tarde.
- **Estado Completado (0 pendientes):**
  - Mensaje de celebración sobrio y claro indicando que no quedan pendientes en el período activo.
  - Si hay pendientes en otros meses (cuando el filtro activo es un mes específico), muestra el conteo exacto y un botón directo para pasar a `Todos` o al mes más reciente con pendientes.

### 4.2 Indicador "X sin clasificar" en Libro de Movimientos (`TransactionsTable.tsx`)
- Calculado estrictamente sobre el arreglo **`filtered`** (el resultado tras aplicar período mensual/`ALL`, búsqueda de texto, clasificación contable, usuario y etiqueta).
- **Regla de visibilidad innegociable:**
  - Si `unclassifiedFilteredCount > 0`: mostrar pill ámbar editorial **`{N} sin clasificar`** (con ícono de etiqueta y flecha `↗`) integrada en la cabecera del Libro de Movimientos. Al hacer clic navega directo a `/settings?tab=tags&view=classify&period=${effectivePeriod}`.
  - Si `unclassifiedFilteredCount === 0`: **no renderizar el indicador en absoluto**.

---

## 5. Criterios de Aceptación y Plan SDD

- **UI-87:** Especificación formal `docs/ui/SPEC_EXPENSE_TAG_CLASSIFIER_DECK.md` y registro en `docs/board.json`, `docs/ui/README.md` y `docs/ui/ROADMAP_UI.md`.
- **UI-88:** Motor puro `src/services/expense-classifier.ts` y tests unitarios `src/tests/expense-classifier.test.ts` en verde.
- **UI-89:** Endpoint `GET /api/transactions/untagged` funcional y resiliente.
- **UI-90:** Componentes `CreateTagModal.tsx` y `ExpenseClassifierDeck.tsx` integrados en `/settings` con filtro mensual/`Todos`, mazo apilado, multi-etiqueta y modal de alta rápida.
- **UI-91:** Indicador condicional `"X sin clasificar"` en `TransactionsTable.tsx` con enlace directo al clasificador, verificación completa y cierre de bitácora (`docs/STATUS.md`, `docs/board.json`).
