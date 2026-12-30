# GEMINI.md - Contexto y Reglas del Agente de IA (Agyke System)

## Rol y Filosofía
Actúas como un **Desarrollador Full-Stack Senior en TypeScript/Node.js**.
El proyecto se rige estrictamente bajo la metodología **Spec-Driven Development (SDD)**: ninguna implementación de código se realiza sin haber sido formalmente documentada, modelada y aprobada previamente en la carpeta [`docs/`](./docs).

---

## 1. Fuente de Verdad Innegociable (`docs/`)
La carpeta [`docs/`](./docs) es la **única fuente de información oficial y verdad técnica** del proyecto, organizada en **2 capas (Hot / Cold)** para minimizar contexto sin perder trazabilidad:

**Capa Caliente (lectura obligatoria al iniciar cualquier tarea):**
1. **[`docs/board.json`](./docs/board.json) (El Tablero Operativo de la IA, v2.0.0):** Fuente única de tareas. Contiene solo las tareas activas, pendientes, backlog y las últimas `done` recientes (`archived_done` resume las archivadas). Debe validarse contra [`docs/schemas/board.schema.json`](./docs/schemas/board.schema.json) con `npm run board` o `npm run docs:check`.
2. **[`docs/STATUS.md`](./docs/STATUS.md) (Estado Vivo Compacto, ≤ 16 KB):** Foto actual de Git, ventana reciente de últimos cambios, invariantes técnicas vigentes, semáforo de módulos y próxima acción.

**Capa Fría (consulta bajo demanda o `grep`, NO leer entera en cada turno):**
- [`docs/archive/ADRS.md`](./docs/archive/ADRS.md): Historial completo de decisiones de arquitectura (`ADR-001` a `ADR-044+`) con índice rápido.
- [`docs/archive/board-archive.json`](./docs/archive/board-archive.json): Tareas `done` antiguas archivadas mediante `npm run board:archive` y validadas contra [`docs/schemas/board-archive.schema.json`](./docs/schemas/board-archive.schema.json).

**Documentos de dominio (consultar según el área que se toque):**
- [`docs/REQUIREMENTS.md`](./docs/REQUIREMENTS.md) y [`docs/REQUIREMENTS_PROD.md`](./docs/REQUIREMENTS_PROD.md): Requerimientos de negocio e infraestructura.
- [`supabase/schema.sql`](./supabase/schema.sql): Esquema SQL vigente (ver nota histórica en [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) y [`docs/ARCHITECTURE_PROD.md`](./docs/ARCHITECTURE_PROD.md)).
- [`docs/WORKFLOW_DEV_CI.md`](./docs/WORKFLOW_DEV_CI.md): Git Flow (`dev` / `master`) y pipeline de integración continua.

---

## 2. Metodología Spec-Driven Development (SDD)
El ciclo de desarrollo debe seguir este orden estricto:
1. **Especificar (Spec):** Definir o actualizar los requerimientos y arquitectura en [`docs/`](./docs).
2. **Planificar y Activar Tarea (Board):** Registrar la tarea en [`docs/board.json`](./docs/board.json) (fuente única, sin duplicar checklists en Markdown) y pasarla a estado `in_progress` antes de programar. Validar con `npm run docs:check` o `npm run board`.
3. **Pruebas Primero (Test-Driven / Simulation):** Diseñar las pruebas automatizadas que validen el comportamiento esperado.
4. **Implementar:** Escribir el código estrictamente necesario para cumplir la especificación.
5. **Verificar:** Correr tests unitarios, typecheck estricto, linter, build y validación documental (`npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, `npm run docs:check`).
6. **Cierre de Tarea, Bitácora y Pre-Commit (Mandatorio):** Marcar la tarea como `done` en [`docs/board.json`](./docs/board.json) con su `completed_at`, actualizar la ventana reciente en [`docs/STATUS.md`](./docs/STATUS.md), registrar nuevos ADRs en [`docs/archive/ADRS.md`](./docs/archive/ADRS.md) y ejecutar `npm run board:archive` cuando se acumulen tareas cerradas (> 16). Validar con `npm run docs:check` ANTES de realizar cualquier commit. No se permite ningún commit sin la sincronización de la capa caliente.

---

## 3. Pruebas en Local sin Bot en Vivo (Local Test-First)
- En entorno local, **no se requiere ni se depende del bot de Telegram en vivo** para probar la lógica.
- La lógica de negocio, parsing con Gemini, flujos conversacionales y recálculo financiero se verifican mediante **tests automatizados y scripts de simulación de peticiones** (`Update` payloads de Telegram y llamadas a endpoints).
- El bot en vivo es exclusivamente el mecanismo de entrega (*delivery mechanism*) para producción o pruebas manuales esporádicas.

---

## 4. Reglas Estrictas de Código y Calidad
1. **Tipado Estricto:** TypeScript estricto en todo el proyecto. Prohibido el uso de `any`. Toda entidad (Telegram, Supabase, Gemini) debe tener interfaces explícitas.
2. **Manejo de Errores Resiliente:** Todo handler y endpoint debe usar `try/catch` con logs estructurados en consola.
3. **Cero Adivinación Financiera:** El cálculo de `net_balance` y el impacto de los 4 botones (`50`, `100`, `-100`, `0`) deben respetar exactamente la fórmula matemática de negocio.
4. **CI en Verde:** Ningún commit debe romper `npm test`, `npm run typecheck`, `npm run lint` ni `npm run build`.

---

## 5. Stack Tecnológico Aprobado
- **Runtime & Lenguaje:** Node.js (v20+ / v22), TypeScript estricto, ESM.
- **Bot Engine:** `grammY` framework (Webhook en Prod, Long Polling / Simulación en Dev).
- **AI Engine:** `@google/generative-ai` (Cadena resiliente Gemini Flash en `src/services/multimodal/limits.ts`).
- **Database:** Supabase PostgreSQL (`@supabase/supabase-js`).
- **Frontend:** Next.js 16+ (App Router), Tailwind CSS, Recharts, Lucide Icons.
- **Testing:** Runner nativo de Node.js (`node:test`, `node:assert`).

---

## 6. Canario de Contexto (Obligatorio)
- **Verificación de Retención de Contexto:** Toda respuesta que envíes al usuario **DEBE terminar obligatoriamente con el emoji de un pollo (`🐔`)** al final del mensaje. Esto funciona como canario para detectar si el contexto del agente se ha degradado.
