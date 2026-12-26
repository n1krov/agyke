# SPEC_FIXED_EXPENSES_MODULE.md - Módulo de Gastos Fijos Mensuales (`/fijos`), Registro Contable y Backlog Telegram

> **Estado:** Aprobada para Revisión SDD (Fase 18 + Backlog Bot)
> **Fecha:** 2026-12-03
> **Depende de:** `SPEC_MOBILE_NAVBAR_FIX_AND_DUAL_THEME_TOGGLE.md` (Fase 17A / navegación `/fijos`) y `docs/REQUIREMENTS.md` (motor financiero `balance.ts`)

---

## 1. Visión y Alcance de la Iteración

Los usuarios comparten gastos fijos recurrentes del hogar (alquiler, expensas, luz, gas, internet, suscripciones, seguros, etc.) que requieren visibilidad mensual de vencimientos, montos proyectados y confirmación de pago.

### Alcance de Fase 18 (100% desde Agyke Web)
1. **Página dedicada `/fijos`** integrada en la navegación global (`HeaderBar` y `MobileBottomDock`).
2. **ABM completo (Crear, Editar, Pausar/Activar y Eliminar)** de gastos fijos desde la web.
3. **Vista mensual con vencimientos** (selector de mes `YYYY-MM`, KPIs de total proyectado / pagado / pendiente y estado visual por vencimiento).
4. **Registro de pago directo hacia el libro de Agyke (`transactions`) con tres modalidades explícitas:**
   - **`Ambos (50/50)` (`payment_mode = 'shared'`)**: Ambos pusieron su mitad equilibrada; registra **2 transacciones `'50'`** (`M/2` para cada usuario) con impacto neto `$0` en `net_balance`, reflejando correctamente el aporte de cada uno en todos los gráficos y analíticas.
   - **`Solo uno` (`payment_mode = 'settled'`)**: Un solo usuario pagó el total sin generar deuda (`classification = '0'`, `debt_impact = 0`).
   - **`Pagado con diferencia / deuda` (`payment_mode = 'with_debt'`)**: Uno ayudó a completar la parte del otro; registra el gasto total en Agyke **sin doble conteo** e impacta en `net_balance` exactamente por la diferencia cubierta.
5. **Reversión segura ("Deshacer pago")** en caso de error humano del mes en curso.

### Fuera de Alcance en Fase 18 (Registrado en Backlog)
- Consultas, alertas y comandos de gastos fijos desde Telegram (`BOT-01` y `BOT-02` — ver Sección 8).

---

## 2. Reglas de Negocio y Modelo Contable Exacto

> **Principio Innegociable (`GEMINI.md` #4):** Cero adivinación financiera. Toda transacción generada desde `/fijos` debe respetar estrictamente las 4 clasificaciones oficiales (`'50'`, `'100'`, `'-100'`, `'0'`) y cumplir la invariante `debt_impact === calculateDebtImpact(amount, classification)` para que `updateBalance()` funcione de forma 100% nativa y auditable.

### 2.1. Modalidad 1: Botón `"Pagado"` (`payment_mode = 'settled'`)
**Semántica:** El gasto fijo se abonó entre ambos de forma equilibrada (cada uno puso su parte). Debe quedar asentado como gasto en Agyke para historial y analítica, pero **no genera deuda para nadie**.

**Entradas:**
- `fixedExpense`: gasto fijo seleccionado.
- `periodMonth`: mes `YYYY-MM` (ej. `2026-12`).
- `paidAmount` (`M > 0`): monto real abonado ese mes (pre-cargado con `fixedExpense.amount`, editable al momento de pagar por si una factura vino con monto variable).
- `payerUserId`: usuario que registra el movimiento (pre-seleccionado con `default_payer_id` o primer usuario).

**Transacción generada en `transactions`:**
- **1 registro:**
  - `user_id`: `payerUserId`
  - `amount`: `M`
  - `concept`: `[Fijo] <Nombre> (<Mes Año>)` (ej. `[Fijo] Alquiler (Dic 2026)`)
  - `classification`: `'0'`
  - `debt_impact`: `0`

**Verificación de invariantes:**
- Suma registrada en gastos (`Σ amount`): **`M`**
- Impacto en `net_balance` (`Σ debt_impact`): **`$0`** (sin deuda de nadie).

---

### 2.1.bis. Modalidad `"Ambos (50/50)"` (`payment_mode = 'shared'`) — Fase 23 (`UI-99`, `UI-100`)
**Semántica:** Ambos usuarios pagaron su mitad del gasto fijo (ej. alquiler). No genera deuda neta (`$0`), pero **sí debe imputar la mitad exacta a cada usuario** en gráficos por usuario, evolución acumulada, cara a cara 50/50 y analítica por etiquetas (`Solo 50/50`).

**Transacciones generadas en `transactions` (2 txs atómicas):**
- `halfA = roundMoney(M / 2)` y `halfB = roundMoney(M - halfA)` (garantiza suma exacta incluso con centavos impares).
1. **Primaria (`primary_transaction_id`):** `user_id = payerUserId`, `amount = halfA`, `classification = '50'`, `debt_impact = roundMoney(halfA / 2)`, `concept = [Fijo] <Nombre> (<Mes>) · Parte 50%`.
2. **Contraparte (`debt_transaction_id`):** `user_id = counterpartUserId`, `amount = halfB`, `classification = '50'`, `debt_impact = roundMoney(halfB / 2)`, `concept = [Fijo] <Nombre> (<Mes>) · Parte 50%`.

**Verificación de invariantes:**
- Suma registrada en gastos (`Σ amount`): **`halfA + halfB = M`** (cero doble conteo).
- Impacto neto en `net_balance`: **`+(halfA / 2) - (halfB / 2) = $0`** (para montos pares, deuda exactamente cero).
- Reversión (`DELETE /api/fixed-expenses/[id]/pay`): elimina ambas transacciones porque ambas IDs se guardan en `primary_transaction_id` y `debt_transaction_id`.
- Compatibilidad cero-downtime: `isSharedFixedPayment(payment)` detecta tanto `payment_mode === 'shared'` como el fallback `payment_mode === 'settled' && Boolean(debt_transaction_id) && debt_amount === 0` si la restricción CHECK en Postgres aún no fue migrada (`23514`).

---

### 2.2. Modalidad 2: Botón `"Pagado con diferencia / deuda"` (`payment_mode = 'with_debt'`)
**Semántica:** El gasto fijo de monto total `M` se pagó, pero **uno de los integrantes ayudó a completar la parte del otro** con una diferencia `D` (`0 < D <= M`). Por ejemplo:
- *Caso A (Ayuda parcial):* Alquiler `$400.000` (mitad `$200.000` c/u). Usuario A puso `$250.000` y Usuario B puso `$150.000` -> Usuario A ayudó con una diferencia `D = $50.000` -> **Usuario B le debe `$50.000` a Usuario A**.
- *Caso B (Cubrió toda la mitad del otro):* Internet `$40.000`. Usuario A lo pagó íntegro -> diferencia `D = $20.000` (`M / 2`) -> **Usuario B le debe `$20.000` a Usuario A**.
- *Caso C (Favor completo):* Gasto de `$30.000` cubierto 100% a favor del otro -> `D = $30.000` (`M`) -> **Usuario B le debe `$30.000` a Usuario A**.

**Entradas en el Modal:**
- `paidAmount` (`M > 0`): monto total real pagado ese mes.
- `helperUserId`: **¿Quién puso la diferencia / ayudó?** (selector de usuarios con avatar y alias).
- `differenceAmount` (`D`, con `0 < D <= M`): monto de diferencia que el otro le debe a `helperUserId`.
  - Incluye atajos táctiles rápidos: `[ Mitad completa (50%) ]` (setea `D = M / 2`) y campo numérico libre.
  - Muestra un **resumen contable en vivo** antes de confirmar:
    > *"Se registrará un gasto total de **$ 400.000** en Agyke. **[Usuario B]** le deberá **$ 50.000** a **[Usuario A]**."*

**Descomposición Matemática Exacta (Cero Doble Conteo):**

| Condición | Transacciones generadas en `transactions` | `Σ amount` | `Σ debt_impact` (para `helperUserId`) |
| :--- | :--- | :---: | :---: |
| `|D - M/2| < 0.01` (cubrió mitad exacta) | **1 tx:** `amount = M`, `classification = '50'`, `debt_impact = M / 2`, concept: `[Fijo] <Nombre> (<Mes>)` | `M` | `+M / 2` (`+D`) |
| `|D - M| < 0.01` (cubrió 100% como favor) | **1 tx:** `amount = M`, `classification = '100'`, `debt_impact = M`, concept: `[Fijo] <Nombre> (<Mes>)` | `M` | `+M` (`+D`) |
| `0 < D < M` y `D !== M/2` (diferencia parcial) | **2 txs atómicas:**<br>1. `amount = round2(M - D)`, `classification = '0'`, `debt_impact = 0`, concept: `[Fijo] <Nombre> (<Mes>) · Base saldada`<br>2. `amount = round2(D)`, `classification = '100'`, `debt_impact = round2(D)`, concept: `[Fijo] <Nombre> (<Mes>) · Diferencia a favor` | `(M - D) + D = M` | `0 + D = +D` |

**Propiedades garantizadas en el 100% de los casos:**
1. **Cero doble conteo:** El total de dinero gastado reflejado en Dashboard (`/`) y `/analytics` es exactamente `M`.
2. **Impacto exacto en balance:** `updateBalance()` suma `+D` a favor de `helperUserId` sin requerir lógica especial ni columnas extra en `transactions`.
3. **100% compatible con el esquema actual de `transactions`:** Cada fila generada satisface `debt_impact === calculateDebtImpact(amount, classification)`.
4. **Trazabilidad total:** La tabla `fixed_expense_payments` almacena `primary_transaction_id` y `debt_transaction_id` (opcional) para auditoría y reversión limpia.

### 2.3. Estados de Vencimiento Mensual (Función Pura)
Para cada gasto fijo activo en el período `YYYY-MM` respecto a una fecha de referencia (`today`):
- **`paid`**: Ya existe un registro en `fixed_expense_payments` para `(fixed_expense_id, period_month)`.
  - Sub-badge visual: `"Pagado · Sin deuda"` (`settled`) o `"Pagado · Dif. $X"` (`with_debt`).
- **`overdue`** (Vencido): No pagado y la fecha efectiva de vencimiento del período (`min(due_day, lastDayOfMonth)`) es anterior a `today` (o el período consultado es un mes pasado).
- **`due_soon`** (Vence pronto): No pagado y faltan entre `0` y `5` días calendario para el vencimiento (incluyendo `"Vence hoy"`).
- **`upcoming`** (Pendiente): No pagado y faltan más de `5` días (o el período consultado es un mes futuro).

---

## 3. Esquema de Base de Datos (`supabase/schema.sql`)

Migración 100% idempotente a añadir al final de `supabase/schema.sql`:

```sql
-- Catálogo de Gastos Fijos Mensuales (/fijos)
CREATE TABLE IF NOT EXISTS fixed_expenses (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
    due_day SMALLINT NOT NULL CHECK (due_day >= 1 AND due_day <= 31),
    category TEXT NOT NULL DEFAULT 'Servicios',
    default_payer_id UUID REFERENCES users(id) ON DELETE SET NULL,
    notes TEXT DEFAULT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Historial de Pagos Mensuales de Gastos Fijos (1 pago por gasto fijo y mes)
CREATE TABLE IF NOT EXISTS fixed_expense_payments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    fixed_expense_id UUID NOT NULL REFERENCES fixed_expenses(id) ON DELETE CASCADE,
    period_month TEXT NOT NULL CHECK (period_month ~ '^[0-9]{4}-[0-9]{2}$'),
    payment_mode TEXT NOT NULL CHECK (payment_mode IN ('settled', 'shared', 'with_debt')),
    paid_amount NUMERIC(12, 2) NOT NULL CHECK (paid_amount > 0),
    debt_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (debt_amount >= 0),
    payer_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    primary_transaction_id UUID REFERENCES transactions(id) ON DELETE SET NULL,
    debt_transaction_id UUID REFERENCES transactions(id) ON DELETE SET NULL,
    notes TEXT DEFAULT NULL,
    paid_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    CONSTRAINT unique_fixed_expense_period UNIQUE (fixed_expense_id, period_month)
);

CREATE INDEX IF NOT EXISTS idx_fixed_expense_payments_period
    ON fixed_expense_payments(period_month);
CREATE INDEX IF NOT EXISTS idx_fixed_expense_payments_expense
    ON fixed_expense_payments(fixed_expense_id);
```

### Política de Integridad Referencial
- **Eliminar gasto fijo (`DELETE fixed_expenses`):** Elimina en cascada sus filas de `fixed_expense_payments`, pero **NO borra las transacciones históricas en `transactions`** (protegiendo el `net_balance` histórico).
- **Deshacer pago mensual (`DELETE /api/fixed-expenses/[id]/pay?month=YYYY-MM`):** Elimina explícitamente las transacciones referenciadas (`primary_transaction_id` y `debt_transaction_id`), borra la fila de `fixed_expense_payments` y dispara `updateBalance()`.
- **Fallback resiliente ante tabla no migrada:** Si las tablas aún no fueron creadas en una instancia de Supabase, `GET /api/fixed-expenses` responde `200` con `migrationRequired: true` y listas vacías (igual que `/api/plan`), mostrando un aviso claro con instrucción SQL sin romper la UI.

---

## 4. Contratos TypeScript y Motor Puro Compartido

### 4.1. Tipos en `src/types/database.ts` (y re-export en `web/src/types/database.ts`)

```ts
export type FixedExpenseCategory =
  | 'Vivienda'
  | 'Servicios'
  | 'Suscripciones'
  | 'Impuestos'
  | 'Seguros'
  | 'Otros';

export type FixedPaymentMode = 'settled' | 'shared' | 'with_debt';

export type FixedExpenseDueStatus = 'paid' | 'overdue' | 'due_soon' | 'upcoming';

export interface FixedExpense {
  id: string;
  name: string;
  amount: number;
  due_day: number;
  category: FixedExpenseCategory;
  default_payer_id: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface FixedExpensePayment {
  id: string;
  fixed_expense_id: string;
  period_month: string; // YYYY-MM
  payment_mode: FixedPaymentMode;
  paid_amount: number;
  debt_amount: number;
  payer_user_id: string;
  primary_transaction_id: string | null;
  debt_transaction_id: string | null;
  notes: string | null;
  paid_at: string;
}

export interface FixedExpenseMonthlyItem extends FixedExpense {
  payment: FixedExpensePayment | null;
  due_status: FixedExpenseDueStatus;
  effective_due_date: string; // YYYY-MM-DD
  days_until_due: number;
}
```

### 4.2. Motor Puro en `src/services/fixed-expenses.ts`
Funciones puras sin efectos secundarios, 100% cubiertas por `src/tests/fixed-expenses.test.ts`:
1. `validateFixedExpenseInput(input)` -> valida `name` (no vacío, máx 80 chars), `amount >= 0`, `due_day` entero `1..31`, `category` válida y `notes` opcional (máx 240 chars).
2. `buildFixedExpensePaymentTransactions(params)` -> implementa la descomposición exacta de Sección 2.1 y 2.2 devolviendo el arreglo de 1 o 2 transacciones listas para insertar y verificando `0 < debtAmount <= paidAmount`.
3. `computeEffectiveDueDate(periodMonth, dueDay)` -> clampea `dueDay` al último día real del mes (ej. `due_day = 31` en febrero -> `28` o `29`).
4. `computeFixedExpenseDueStatus(periodMonth, dueDay, payment, referenceDate)` -> devuelve `'paid' | 'overdue' | 'due_soon' | 'upcoming'` y `days_until_due`.
5. `summarizeMonthlyFixedExpenses(items)` -> calcula KPIs del período: `totalExpected`, `totalPaid`, `totalPending`, `paidCount`, `pendingCount`, `overdueCount`, `totalDebtGenerated`.

---

## 5. Contratos de API Backend (`web/src/app/api/fixed-expenses/`)

Todos los endpoints quedan automáticamente protegidos por `web/src/middleware.ts` (requieren cookie de sesión `agyke_session` válida; devuelven `401` si falta sesión).

| Método y Ruta | Propósito | Request / Params | Respuesta |
| :--- | :--- | :--- | :--- |
| `GET /api/fixed-expenses?month=YYYY-MM` | Listar gastos fijos (activos e inactivos), pagos del mes elegido, usuarios y resumen de KPIs | Query `month` (default: mes actual UTC/AR) | `{ periodMonth, items, inactiveItems, users, summary, migrationRequired }` |
| `POST /api/fixed-expenses` | Crear nuevo gasto fijo | `{ name, amount, due_day, category, default_payer_id?, notes? }` | `201 { expense }` |
| `PATCH /api/fixed-expenses/[id]` | Editar campos o pausar/reactivar (`is_active`) | Campos parciales validados | `200 { expense }` |
| `DELETE /api/fixed-expenses/[id]` | Eliminar gasto fijo del catálogo (preserva `transactions`) | Path `id` | `200 { deleted: true }` |
| `POST /api/fixed-expenses/[id]/pay` | Registrar pago mensual (`settled` o `with_debt`), crear transacciones en `transactions` y recalcular `net_balance` | `{ period_month, payment_mode, paid_amount, payer_user_id, debt_amount?, notes? }` | `201 { payment, transactions, netBalance }` (o `409` si ya fue pagado ese mes) |
| `DELETE /api/fixed-expenses/[id]/pay?month=YYYY-MM` | Deshacer pago mensual, eliminar transacciones vinculadas y recalcular `net_balance` | Query `month` | `200 { undone: true, netBalance }` |

---

## 6. Diseño UI / UX Editorial (`/fijos`)

Siguiendo la estética **Editorial Financial Craft** y Dual Theme (`Claro / Oscuro`) de Agyke:

### 6.1. Anatomía de la Página (`web/src/app/fijos/page.tsx`)
1. **`<HeaderBar />`** con `Sync` conectado y **`<MobileBottomDock />`** con tab `Fijos` activo.
2. **Encabezado Editorial + Selector de Mes:**
   - Título `Gastos Fijos` + subtítulo `"Vencimientos mensuales, registro sin deuda y diferencias compartidas"`.
   - Controles: Navegador de mes `[ ‹ Dic 2026 › ]` + botón primario **`+ Nuevo gasto fijo`**.
3. **Tira de 4 KPIs (Grid `2x2` en mobile, `4 cols` en desktop):**
   - **Total Mensual:** suma proyectada de gastos fijos activos (`tabular-nums`).
   - **Pagado este mes:** monto ya abonado + progreso `X de Y` + barra de progreso sutil.
   - **Pendiente de pago:** saldo restante del mes + conteo de vencidos si `overdueCount > 0`.
   - **Próximo vencimiento:** nombre + fecha / días restantes del próximo gasto sin pagar.
4. **Filtros rápidos (pills táctiles):**
   - `[ Todos | Pendientes | Pagados | Pausados ]` + ordenamiento automático: vencidos primero, luego pendientes ordenados por `due_day` ascendente, y al final los pagados del mes.
5. **Lista de Gastos Fijos (`FixedExpenseCard.tsx`):**
   - Layout limpio en tarjetas/filas con borde `hairline-card`:
     - **Izquierda:** Badge de día de vencimiento (`Día 10`), nombre, pill de categoría, responsable habitual (`UserAvatar` pequeño si aplica), notas y badge de estado (`Vencido`, `Vence en 3 días`, `Pendiente`, `Pagado · Sin deuda`, `Pagado · Dif. $50.000`).
     - **Derecha:** Monto proyectado (o monto real pagado si difiere) en `font-mono tabular-nums`, menú/acciones de **Editar** (`Pencil`) y **Eliminar** (`Trash2`), más los **2 botones de acción de pago** cuando está pendiente:
       - **`Pagado`** (botón principal limpio -> abre confirmación rápida o modal preconfigurado en modo `settled`).
       - **`Con diferencia`** (botón secundario -> abre modal en modo `with_debt` con selector de quién ayudó + diferencia + preview contable en vivo).
     - Cuando ya está pagado ese mes: muestra resumen del pago (`Pagado el 05 dic · Sin deuda` o `Pagado · $50.000 a favor de [Alias]`) y acción discreta **`Deshacer`** (con confirmación inline).
6. **Modales / Drawers Editoriales:**
   - **`FixedExpenseFormModal.tsx`:** Alta y edición de gasto fijo (Nombre, Monto ARS, Día de vencimiento 1–31, Categoría, Responsable habitual opcional, Notas, Estado Activo/Pausado).
   - **`FixedExpensePaymentModal.tsx`:** Registro de pago mensual con tabs limpios **`Pagado (Sin deuda)`** y **`Con diferencia / deuda`**, monto editable del mes, selector de usuario, atajo `50%`, y tarjeta de **Impacto en Agyke** en tiempo real antes de confirmar.

### 6.2. Ergonomía Mobile-First (`360px` – `430px`)
- Sin tablas anchas con scroll horizontal: diseño de tarjetas apiladas con botones de pago a ancho cómodo (`min-h-[44px]`).
- `pb-28 md:pb-16` para despejar el `MobileBottomDock`.
- Inputs numéricos con `inputMode="decimal"`.

---

## 7. Criterios de Aceptación (Verificables)

1. Suite unitaria `src/tests/fixed-expenses.test.ts` en verde validando:
   - Validación de formulario (nombre vacío, `due_day` fuera de `1..31`, monto negativo).
   - Modo `settled`: genera 1 tx `classification='0'`, `debt_impact=0`.
   - Modo `with_debt`:
     - Diferencia `= M/2` -> 1 tx `'50'`, `debt_impact = M/2`, `Σ amount = M`.
     - Diferencia `= M` -> 1 tx `'100'`, `debt_impact = M`, `Σ amount = M`.
     - Diferencia parcial (ej. `$50.000` sobre `$400.000`) -> 2 txs (`$350.000` `'0'` + `$50.000` `'100'`), `Σ amount = $400.000`, `Σ debt_impact = +$50.000`.
   - Cálculo de vencimientos en meses cortos (ej. día `31` en febrero -> `28`/`29`).
2. CRUD completo funcionando contra Supabase (crear, editar, pausar/activar y borrar gasto fijo).
3. Marcar un gasto como **`Pagado`** inserta en `transactions` sin modificar `net_balance` y actualiza el estado mensual en `/fijos`.
4. Marcar un gasto como **`Con diferencia / deuda`** inserta en `transactions` sin doble conteo y actualiza `net_balance` exactamente por la diferencia.
5. Deshacer un pago mensual revierte las transacciones generadas y recalcula `net_balance`.
6. Build, typecheck, lint y tests en verde (`npm test`, `npm run typecheck`, `npm run lint`, `npm run build`).

---

## 8. Backlog Futuro: Integración con Telegram (Pospuesto)

Las siguientes capacidades quedan formalmente registradas en el **Backlog** de `docs/board.json` para una fase futura, una vez estabilizado el módulo web `/fijos`:

- **`BOT-01` (Backlog):** Comando `/fijos` en Telegram para consultar el resumen de gastos fijos del mes en curso (pagados vs pendientes, total restante y próximos vencimientos ordenados por día).
- **`BOT-02` (Backlog):** Consultas en lenguaje natural vía Gemini sobre gastos fijos (ej. *"¿qué gastos fijos nos faltan pagar?"*, *"¿cuándo vence el alquiler?"*) y recordatorios proactivos de vencimientos próximos en Telegram.

---

## 9. Tareas SDD Asociadas (Fase 18 + Backlog)

- **`UI-81`**: Esquema SQL (`fixed_expenses` y `fixed_expense_payments` en `supabase/schema.sql`), tipos TypeScript (`src/types/database.ts`, `web/src/types/database.ts`), motor puro (`src/services/fixed-expenses.ts`) y suite de tests (`src/tests/fixed-expenses.test.ts`).
- **`UI-82`**: Endpoints REST de Gastos Fijos (`/api/fixed-expenses`, `/api/fixed-expenses/[id]`, `/api/fixed-expenses/[id]/pay`) con recálculo atómico de `updateBalance()`.
- **`UI-83`**: Componentes modulares en `web/src/components/fixed/` (`FixedExpenseCard`, `FixedExpenseFormModal`, `FixedExpensePaymentModal`) y página dedicada `/fijos` (`web/src/app/fijos/page.tsx`) en Dual Theme y Mobile-First.
- **`UI-84`**: Verificación integral de Gastos Fijos, pruebas de regresión CI (`test`, `typecheck`, `lint`, `build`) y actualización de bitácora.
- **`BOT-01` (Backlog)**: Comando `/fijos` en Telegram para consulta mensual de gastos fijos y vencimientos.
- **`BOT-02` (Backlog)**: Consultas conversacionales con Gemini y recordatorios de vencimientos de gastos fijos en Telegram.
