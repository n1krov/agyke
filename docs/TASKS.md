# TASKS.md - Roadmap Detallado de Implementación

> [!NOTE]
> Este archivo conserva únicamente una referencia histórica de las fases iniciales (Tareas 1 a 9) y la Fase 21.
> La **fuente única vigente de tareas** es [`docs/board.json`](./board.json) (ver `npm run board`) junto con el archivo histórico [`docs/archive/board-archive.json`](./archive/board-archive.json).

### [x] Tarea 1: Estructura del Proyecto y Supabase Setup
- [x] Inicializar proyecto Node.js con TypeScript (`npm init`, `tsconfig.json`).
- [x] Instalar dependencias: `grammY`, `@supabase/supabase-js`, `@google/generative-ai`, `dotenv`.
- [x] Crear `src/types/database.ts` con las interfaces explícitas.
- [x] Crear `src/lib/supabase.ts` para exportar el cliente inicializado con `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY`.
- [x] Ejecutar el script SQL de `ARCHITECTURE.md` en el dashboard de Supabase.

### [x] Tarea 2: Inicialización del Bot y Middleware de Autenticación
- [x] Configurar el archivo de entrada `src/bot/index.ts` instanciando `new Bot(process.env.TELEGRAM_BOT_TOKEN)`.
- [x] Crear middleware `src/bot/middlewares/auth.ts`: verifica si el `ctx.from.id` existe en la tabla `users`.
- [x] Implementar comando `/start`: si el usuario no existe, lo inserta pidiéndole el nombre.

### [x] Tarea 3: Handler de Carga Directa
- [x] Crear listener para el comando `/gasto <monto> <concepto> <clasificacion>`.
- [x] Validar que la clasificación sea una de las permitidas (`50`, `100`, `-100`, `0`).
- [x] Crear función `src/services/balance.ts` -> `updateBalance()` que recalcula el `net_balance` en la tabla `balances`.
- [x] Guardar directo en `transactions` y responder en el chat con la confirmación.

### [x] Tarea 4: Pipeline Asistido con Gemini (Audios e Imágenes)
- [x] Integrar `src/services/gemini.ts`.
- [x] Crear listener en grammY para `ctx.message.voice`, `ctx.message.photo` y `ctx.message.document`.
- [x] Descargar el archivo desde los servidores de Telegram mediante `ctx.api.getFile()`.
- [x] Enviar el buffer a Gemini 1.5 Flash para extraer `{ amount, concept }`.
- [x] Guardar el resultado en `agyke_queue` con `status: 'PENDING'`.
- [x] Enviar el mensaje a Telegram con Inline Keyboard de 4 botones (`50`, `100`, `-100`, `0`), pasando el `id` de la cola en el `callback_data`.

### [x] Tarea 5: Handler de Botones Agyke (Inline Keyboards)
- [x] Crear listener `bot.on('callback_query:data')`.
- [x] Parsear el `callback_data` para obtener el `agyke_id` y el `tipo_clasificacion`.
- [x] Consultar el item en `agyke_queue`.
- [x] Insertar el registro correspondiente en `transactions`.
- [x] Actualizar el estado del item en `agyke_queue` a `'PROCESSED'`.
- [x] Ejecutar `updateBalance()`.
- [x] Editar el mensaje original de Telegram con `ctx.editMessageText()` confirmando el procesamiento.

### [x] Tarea 6: Dashboard Web en Next.js
- [x] Crear app de Next.js en la carpeta `/web` o raíz.
- [x] Crear página `/` (Dashboard): muestra tarjetas con el `net_balance` actual (quién le debe a quién).
- [x] Crear tabla con el historial de la tabla `transactions`.
- [x] Crear gráficos de barras/torta (usando Recharts o Chart.js) para mostrar los gastos personales vs. compartidos.

### [x] Tarea 7: Arnés de Simulación de Telegram Headless (Spec: LOCAL_TESTING_SPEC.md)
- [x] Implementar helper de `Update` sintéticos (`src/tests/telegram-mock.ts`).
- [x] Crear suite de tests de integración (`src/tests/integration.test.ts`) simulando `/gasto`, mensajes ambiguos y callbacks de botones.
- [x] Añadir script `npm run test:integration` en `package.json`.

### [x] Tarea 8: Entorno de Pruebas Local Completo y Verificación Integral
- [x] Crear script CLI interactivo de simulación (`scripts/simulate-flow.ts`) para ejecutar escenarios desde la terminal con salida formateada.
- [x] Añadir script `npm run simulate` a `package.json`.
- [x] Ejecutar el flujo completo de prueba local de punta a punta (alta de usuarios, comandos, callbacks, recálculo de balance) y verificar que ande todo.
- [x] Asegurar que toda la suite de calidad (`npm test`, `npm run typecheck`, `npm run lint`, `npm run build`) esté en verde.

### [x] Tarea 9: Preparación y Validación del Entorno de Deploy a Producción
- [x] Validar endpoint serverless y configuración de webhook (`/api/telegram/webhook`, `/api/telegram/setup-webhook`, `scripts/set-webhook.ts`).
- [x] Verificar la matriz de variables de entorno para Vercel y Supabase según `REQUIREMENTS_PROD.md`.
- [x] Documentar y verificar el checklist de paso a producción (`dev` -> `master`) con CI validado.

### [x] Fase 21: Bot Command-First, `/fijos` Interactivo, `/resumen` y Asistente Gemini (`BOT-01` a `BOT-05`)
- [x] Formalizar especificación en `docs/bot/SPEC_COMMAND_FIRST_AND_GEMINI_ASSISTANT.md`.
- [x] Implementar `src/services/fixed-expenses-db.ts` (`fetchMonthlyFixedExpensesSnapshot`, `recordFixedExpensePaymentFromBot` con prevención de doble pago y rollback defensivo).
- [x] Implementar 5 tools de solo lectura en `src/services/bot-data-tools.ts` (`get_balance`, `get_fixed_expenses`, `get_monthly_summary`, `search_transactions`, `get_recent_transactions`).
- [x] Implementar orquestador stateless `src/services/bot-assistant.ts` con Function Calling de Gemini, `MAX_TOOL_ROUNDS = 3`, timeout y fallback limpio.
- [x] Crear `src/bot/commands/catalog.ts` (`TELEGRAM_BOT_COMMANDS`, `replySafeMarkdown`, `editSafeMarkdown`), `src/bot/commands/fijos.ts` y `src/bot/commands/resumen.ts`.
- [x] Registrar `/ver_balance`, `/fijos`, `/resumen` y `setMyCommands` en `src/bot/index.ts`, `scripts/set-webhook.ts` y `web/src/app/api/telegram/setup-webhook/route.ts`.
- [x] Limpiar atajos implícitos de texto plano en `src/bot/handlers/assisted.ts` derivando texto libre a Gemini y manteniendo intacto el flujo multimodal.
- [x] Extender `src/tests/supabase-mock.ts`, `scripts/ts-loader.js`, crear `src/tests/bot-assistant.test.ts` y ampliar `src/tests/integration.test.ts`.
- [x] `BOT-06`: Subir timeout de `webhookCallback` en `grammY` a `55s` (`src/bot/webhook-config.ts`, `web/src/app/api/telegram/webhook/route.ts`), reutilizar instancia a nivel de módulo, agregar `AbortSignal.timeout(15_000)` en `downloadTelegramFile` (`src/bot/handlers/assisted.ts`) y cubrir con `src/tests/webhook-config.test.ts`.
- [x] `BOT-07`: Reordenar `getCandidateModels()` priorizando `gemini-flash-lite-latest` y `gemini-3-flash-preview` con deduplicación y cubrir en `src/tests/multimodal/limits.test.ts`.
- [x] `BOT-08`: Migrar todos los handlers de Telegram a `replySafeMarkdown` / `editSafeMarkdown` (soportando `InlineKeyboard | Keyboard` y retorno `{ message_id }`).
- [x] `BOT-09`: Agregar `/menu` (`/accesos`), `QUICK_REPLY_BUTTONS` (`ReplyKeyboard` persistente), `buildQuickInlineKeyboard()` con URL al dashboard, cubrir con `src/tests/quick-actions.test.ts` e `integration.test.ts`, y sincronizar `setMyCommands` en vivo en Telegram.
- [x] `UI-99` / `UI-100`: Agregar modalidad `shared` (**Ambos 50/50 sin deuda**) en Gastos Fijos (`supabase/schema.sql`, `fixed-expenses.ts`, `fixed-expenses-db.ts`, `api/fixed-expenses/[id]/pay/route.ts`, `FixedExpensePaymentModal.tsx`, `FixedExpenseCard.tsx`, `web/src/app/fijos/page.tsx`, `src/bot/commands/fijos.ts`) con tests unitarios e integración.
