# SPEC_COMMAND_FIRST_AND_GEMINI_ASSISTANT.md - Bot Command-First, `/fijos` Interactivo, `/resumen` y Asistente Gemini

> **Fase:** 21 (`BOT-01`, `BOT-02`, `BOT-03`, `BOT-04`, `BOT-05`)  
> **Estado:** Aprobado para implementación  
> **Principio rector:** Separación estricta entre **comandos `/` deterministas** (acciones operativas rápidas y sin costo de tokens) y **texto libre analítico** (consultas en lenguaje natural resueltas por Gemini mediante *Function Calling* de solo lectura sobre Supabase). Cero adivinación financiera.

---

## 1. Problema que resuelve

Hasta la Fase 20, `src/bot/handlers/assisted.ts` intentaba interpretar texto libre con atajos implícitos (`"gasto 1000 pollo"`, `"3344 carne"`, `"ver saldo"`, `"ayuda"`, `"cancelar"` sin `/`) y derivaba todo el resto a un menú estático de botones. Esto provocaba dos limitaciones:

1. **Colisión y ruido:** escribir mensajes conversacionales o consultas con números corría riesgo de disparar el flujo de carga de gastos o no responder la duda real.
2. **Ausencia de capa de consulta:** no existía forma de consultar gastos fijos, vencimientos, resúmenes mensuales o búsquedas por concepto/etiqueta desde Telegram.

---

## 2. Arquitectura del Chat (Command-First + Asistente IA)

```mermaid
flowchart TD
    In["Update de Telegram"] --> Cmd{"¿Empieza con '/'?"}
    Cmd -->|"/gasto"| G["gastoCommandHandler (directo o wizard)"]
    Cmd -->|"/ver_balance, /saldo, /balance"| B["saldoCommandHandler"]
    Cmd -->|"/fijos [YYYY-MM]"| F["fijosCommandHandler + Inline Pay"]
    Cmd -->|"/resumen [YYYY-MM]"| R["resumenCommandHandler"]
    Cmd -->|"/cancelar, /cancel"| C["clearSession()"]
    Cmd -->|"/help, /ayuda, /start"| H["Guía / Bienvenida"]
    Cmd -->|"/desconocido"| U["Aviso corto -> usar /help (sin Gemini)"]

    Cmd -->|"No"| Media{"¿Audio / Foto / PDF?"}
    Media -->|"Sí"| MM["Pipeline Multimodal intacto -> agyke_queue -> botones inline"]
    Media -->|"No (Texto libre)"| Wiz{"¿Sesión wizard /gasto activa?"}
    Wiz -->|"/gasto step"| W["Continuar wizard paso a paso"]
    Wiz -->|"No"| IA["askFinancialAssistant() (Gemini Function Calling solo lectura)"]
    IA --> Tools["bot-data-tools.ts -> Supabase + motores puros TS"]
```

### Reglas Innegociables
1. **Eliminación de atajos implícitos sin `/`:** Se eliminan los casos `gasto ...`, `tryParseNumberPrefix` (`3344 carne`), `ver saldo`, `ayuda` y `cancelar` sin barra en texto libre.
2. **Comandos desconocidos con `/`:** Responden `❓ Comando no reconocido. Usá /help para ver los comandos disponibles.` sin invocar a Gemini ni tocar la base de datos.
3. **Flujo multimodal intacto:** Notas de voz, audios, fotos y documentos PDF siguen pasando por `parseAudioMessage`, `parseReceiptImage` y `parsePdfDocument` hacia `agyke_queue` con botones de clasificación y descarte.
4. **Cero escrituras desde Gemini:** El asistente IA es estrictamente **solo lectura**. Si el usuario pide anotar, editar o borrar un gasto en texto libre, el asistente no inventa ni confirma la carga; le responde indicando el comando exacto (`/gasto <monto> <concepto> <clasif>` o `/fijos`).

---

## 3. Catálogo Oficial de Comandos (`TELEGRAM_BOT_COMMANDS`)

Registrado en el menú nativo `/` de Telegram mediante `setMyCommands` (en `startBot()`, `scripts/set-webhook.ts` y `POST /api/telegram/setup-webhook`):

| Comando | Alias | Descripción en menú Telegram |
| :--- | :--- | :--- |
| `/gasto` | — | Registrar un gasto (ej: `/gasto 15000 Coto 50`) |
| `/ver_balance` | `/saldo`, `/balance` | Ver saldo neto y quién le debe a quién |
| `/fijos` | — | Ver gastos fijos del mes y marcar pagos |
| `/resumen` | — | Resumen de gastos del mes actual |
| `/menu` | `/accesos` | Mostrar teclado de accesos rápidos |
| `/cancelar` | `/cancel` | Cancelar el registro de gasto en curso |
| `/help` | `/ayuda` | Ver comandos y ejemplos de consultas IA |

---

## 4. `/fijos` Interactivo (`src/bot/commands/fijos.ts` + `src/services/fixed-expenses-db.ts`)

Reutiliza el motor puro de Fase 18 (`src/services/fixed-expenses.ts`) para garantizar exactamente la misma matemática contable que la web `/fijos` (sin doble conteo y con recálculo de `updateBalance()`).

### Flujo y Contrato `callback_data` (<= 64 bytes garantizados)
- `fijo:ask:<uuid>:<YYYY-MM>` -> `5 + 3 + 1 + 36 + 1 + 7 = 53 bytes`. Muestra el gasto pendiente con botones de pago:
  - `✅ Pagado (sin deuda)` -> `fijo:pay:<uuid>:<YYYY-MM>:s` (55 bytes) -> `settled` (`classification='0'`, `debt_impact=0`).
  - `⚖️ Pagado 50/50 (mitad)` -> `fijo:pay:<uuid>:<YYYY-MM>:h` (55 bytes) -> `with_debt` con `debtAmount = amount / 2`.
  - `💚 Favor 100%` -> `fijo:pay:<uuid>:<YYYY-MM>:f` (55 bytes) -> `with_debt` con `debtAmount = amount`.
  - `⬅️ Volver a /fijos` -> `fijo:back:<YYYY-MM>` (17 bytes).
- **Límite de botones en listado:** Hasta 8 gastos pendientes en el inline keyboard (1 botón por fila).
- **Prevención de doble pago y rollback defensivo:** `recordFixedExpensePaymentFromBot()` verifica la existencia de `(fixed_expense_id, period_month)` en `fixed_expense_payments`, ejecuta inserciones en `transactions` y `fixed_expense_payments` con rollback defensivo ante error y actualiza `balances` mediante `updateBalance()`.
- **Resiliencia ante migración pendiente:** `fetchMonthlyFixedExpensesSnapshot()` detecta errores `42P01` / `PGRST205` / mensaje `fixed_expenses` y retorna `migrationRequired: true`.

---

## 5. `/resumen` (`src/bot/commands/resumen.ts`)

Acepta `/resumen` o `/resumen YYYY-MM` (por defecto el mes actual en `America/Argentina/Buenos_Aires`). Reutiliza directamente `toolGetMonthlySummary()` para evitar duplicar lógica de agregación.

Incluye:
- Total del mes, cantidad de movimientos y variación porcentual MoM respecto al mes anterior.
- Desglose de gasto por usuario.
- Desglose por clasificación (`50/50`, `Favor 100%`, `Deuda Mía`, `Personal`).
- Top etiquetas del mes (si existen).
- Estado de saldo neto consolidado y enlace a `agyke.vercel.app/analytics`.

---

## 6. Asistente Gemini con Function Calling (`src/services/bot-assistant.ts` + `src/services/bot-data-tools.ts`)

### Herramientas de Solo Lectura (5 tools)
1. `get_balance` *(sin propiedad `parameters`)*: lee `users` y `balances` (o `updateBalance()` si falta) y devuelve estado exacto (`settled`, `user_b_owes_a`, `user_a_owes_b`, `single_user`), deudor, acreedor y monto adeudado.
2. `get_fixed_expenses({ month? })`: devuelve snapshot mensual de gastos fijos (`summary`, vencidos, próximos a vencer, pagados, montos y pagador).
3. `get_monthly_summary({ month? })`: devuelve total del mes, MoM, desglose por usuario, clasificaciones, top 5 gastos, top 8 etiquetas, `untagged_count` y `current_balance`.
4. `search_transactions({ query?, month?, user_name?, tag_name?, classification?, limit? })`: búsqueda filtrada en `transactions` (límite 1..25, default 15) con suma exacta de coincidencias.
5. `get_recent_transactions({ limit? })`: últimas N transacciones (límite 1..20, default 10) ordenadas por fecha descendente.

Todas las respuestas de `executeAssistantTool()` retornan siempre un objeto JSON plano (nunca arrays ni primitivos), compatible con el contrato `functionResponse.response` de Gemini.

### Resiliencia y Límites Serverless
- Cadena de modelos en cascada vía `getCandidateModels()`.
- Timeout por llamada vía `withAbortTimeout(..., GEMINI_REQUEST_TIMEOUT_MS)`.
- Tope de iteraciones de herramientas `MAX_TOOL_ROUNDS = 3`.
- Ejecución stateless por mensaje (sin historial persistido en memoria).
- Sin `GEMINI_API_KEY` o ante falla total de modelos, responde un mensaje claro sugiriendo `/ver_balance`, `/fijos` y `/resumen` sin alucinar cifras ni lanzar excepciones.

---

## 7. Formato Seguro en Telegram (`src/bot/commands/catalog.ts`)

Helpers `replySafeMarkdown()` y `editSafeMarkdown()` intentan `parse_mode: 'Markdown'` y, ante error de parseo de Telegram (caracteres especiales en nombres, conceptos o respuesta de Gemini), reintentan automáticamente en texto plano.

---

## 8. Priorización de Modelos Gemini (`BOT-07`), Formato Seguro Integral (`BOT-08`) y Accesos Rápidos (`BOT-09`)

### Priorización de Modelos Gemini (`src/services/multimodal/limits.ts`)
- `getCandidateModels()` ordena primero `process.env.GEMINI_MODEL` (si está definido), seguido de `'gemini-flash-lite-latest'`, `'gemini-3-flash-preview'`, `'gemini-3.5-flash-lite'`, `'gemini-3.6-flash'` y `'gemini-flash-latest'`, deduplicando entradas repetidas.

### Formato Seguro Integral (`src/bot/commands/catalog.ts`)
- `replySafeMarkdown()` acepta `InlineKeyboard | Keyboard` en `reply_markup` y retorna `Promise<{ message_id: number } | undefined>`, preservando el `message_id` necesario para `agyke_queue`.
- Todos los handlers del bot (`assisted.ts`, `gasto.ts`, `callback.ts`, `saldo.ts`, `resumen.ts`, `help.ts`, `index.ts`) reemplazan llamadas directas con `parse_mode: 'Markdown'` por `replySafeMarkdown()` / `editSafeMarkdown()`.

### Accesos Rápidos en Telegram (`BOT-09`)
- **Teclado fijo persistente (`buildQuickReplyKeyboard()`):** 6 botones exactos (`QUICK_REPLY_BUTTONS`): `💰 Nuevo gasto`, `📊 Balance`, `📅 Fijos`, `📈 Resumen`, `💡 Ayuda`, `❌ Cancelar`.
- **Resolución exacta sin colisión (`resolveQuickReplyAction()`):** solo los textos exactos con emoji activan los atajos deterministas. El texto plano (`"gasto 1000 pollo"`, `"3344 carne"`, `"ver saldo"`, `"Balance"`) sigue dirigiéndose a Gemini según el principio Command-First de `ADR-039`.
- **Comando `/menu` (`/accesos`):** despliega el teclado persistente en cualquier momento.
- **Atajos inline contextuales (`buildQuickInlineKeyboard()`):** botones compactos (`action:gasto`, `action:saldo`, `action:fijos` y enlace directo `🌐 Abrir Web` a `https://agyke.vercel.app`) al pie de confirmaciones de gasto, `/ver_balance` y `/resumen`.

---

## 9. Plan de Pruebas y Cierre SDD
- Ampliar `src/tests/supabase-mock.ts` con `fixed_expenses`, `fixed_expense_payments`, `tags`, `transaction_tags`, `.in()`, `.gte()`, `.lt()`, `.limit()` y `delete()`.
- Actualizar `scripts/ts-loader.js` con `SchemaType`, `FunctionCallingMode`, `startChat()` y `InlineKeyboard`.
- Crear `src/tests/bot-assistant.test.ts` validando tools, loop de Function Calling con DI, `MAX_TOOL_ROUNDS`, fallbacks y `recordFixedExpensePaymentFromBot`.
- Ampliar `src/tests/integration.test.ts` validando `/ver_balance`, ausencia de atajos de texto libre (`"gasto 1000 pollo"`, `"3344 carne"`), `/desconocido`, flujo interactivo `/fijos` + doble pago bloqueado y `/resumen`.
