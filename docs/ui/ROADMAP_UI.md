# ROADMAP_UI.md - Plan de Implementación del Rediseño Visual

Este documento desglosa el plan de ejecución atómico para implementar el sistema de diseño y las evoluciones visuales de **Agyke** bajo la metodología **Spec-Driven Development (SDD)**.

---

## Fases de Implementación

### Fase 1: Base de Tokens y Estilos Globales
- [x] **Tarea UI-1:** Actualizar `web/src/app/globals.css` con los tokens semánticos de `@theme` (paleta *Obsidian Slate*, radios, fuentes y utilidades glassmorphism).
- [x] **Tarea UI-2:** Validar fuentes y tipografía con variantes `tabular-nums` para montos financieros.

### Fase 2: Componentes Atómicos Reutilizables
- [x] **Tarea UI-3:** Crear `<BadgeClassification />` para renderizar con consistencia las 4 clasificaciones (`50`, `100`, `-100`, `0`).
- [x] **Tarea UI-4:** Crear componente `<UserAvatar />` con iniciales coloreadas dinámicamente según el ID del usuario.
- [x] **Tarea UI-5:** Crear `<StatCard />` para las 4 métricas del grid superior (`<StatMetricCard />`).

### Fase 3: Master Balance Hero (KPI Principal)
- [x] **Tarea UI-6:** Implementar `<MasterBalanceHero />` con visualización clara de quién le debe a quién, flujo de flechas y estados de balance (positivo, negativo o saldado).
- [x] **Tarea UI-7:** Añadir micro-indicador de estado en tiempo real del Webhook en la barra superior (`<HeaderBar />`).

### Fase 4: Tabla Interactiva y Filtros
- [x] **Tarea UI-8:** Implementar barra de búsqueda reactiva y chips de filtrado rápido por clasificación.
- [x] **Tarea UI-9:** Refactorizar la tabla de transacciones para mostrar montos tabulares, impacto financiero coloreado y fechas formateadas (`<TransactionsTable />`).
- [x] **Tarea UI-10:** Crear estado vacío ilustrado (`EmptyState`) cuando los filtros no arrojen resultados.

### Fase 5: Gráficos Recharts y Muro Agyke
- [x] **Tarea UI-11:** Rediseñar el gráfico de evolución temporal con gradientes suaves y tooltips oscuros personalizados (`<AnalyticsSection />`).
- [x] **Tarea UI-12:** Implementar donut chart para distribución de gastos por clasificación (`<AnalyticsSection />`).
- [x] **Tarea UI-13:** Integrar el visor de la cola de Agyke (`<QueueViewer />`) para audios y comprobantes de Gemini.

### Fase 6: Verificación Integral y Responsive
- [x] **Tarea UI-14:** Comprobar adaptabilidad mobile (iPhone / Android) y desktop.
- [x] **Tarea UI-15:** Modularizar completamente `web/src/app/page.tsx` sin deuda técnica.

---

### Fase 7: Interfaz Viva, Dinamismo de Fondo, Login Elevado y Gráfico de Tarta Interactivo (`SPEC_LIVING_UI_MOTION_AND_LOGIN.md`)
- [x] **Tarea UI-16:** Implementar orbes luminosos dinámicos multicapa y keyframes de deriva suave (`ambient-float-slow`, `ambient-float-reverse`) en `globals.css` y canvas principal.
- [x] **Tarea UI-17:** Rediseñar la pantalla `/login` con entrada animada, efecto de sacudida (`shake-x`) ante PIN incorrecto, haz de luz (*shimmer*) en botón de desbloqueo e isotipo con halo de respiración.
- [x] **Tarea UI-18:** Revolucionar el gráfico de tarta en `<AnalyticsSection />` a un **Donut Interactivo con KPI Central**:
  - Centro dinámico que exhibe el gasto total acumulado en reposo y muta a la clasificación activa con porcentaje en hover.
  - Expansión radial del segmento activo (`ActiveShape`).
  - Leyenda enriquecida con chips de porcentaje (`%`) calculados en tiempo real.
- [x] **Tarea UI-19:** Incorporar micro-animaciones en `<MasterBalanceHero />` (halo de respiración perimetral según saldo deudor/acreedor) y radar pulsante en `<HeaderBar />`.
- [x] **Tarea UI-20:** Pruebas de rendimiento y verificación visual (60 FPS, aceleración por hardware, cero saltos de layout).

---

### Fase 8: El Gran Dashboard Fullscreen (Command Center) (`SPEC_GRAN_DASHBOARD_FULLSCREEN.md`)
> **Estado:** ⏳ **PENDIENTE / BACKLOG ARQUITECTURAL** (A la espera de ampliación de esquema de datos en Supabase).
- [ ] **Tarea UI-21 (Pendiente):** Migración SQL para nuevos campos contables (`category`, `payment_method`, `tags` y tabla `budgets`).
- [ ] **Tarea UI-22 (Pendiente):** Creación de la vista dedicada a pantalla completa `/analytics` con layout 100vh / 100vw responsivo.
- [ ] **Tarea UI-23 (Pendiente):** Integración de Screen Wake Lock API y Fullscreen API para modo Kiosk / Smart TV continuo.
- [ ] **Tarea UI-24 (Pendiente):** Visualizaciones avanzadas: Treemap de categorías, Comparativa de volumen A vs B y Velocidad semanal de gasto.

---

### Fase 9: Adaptabilidad y Experiencia Mobile-First (`SPEC_MOBILE_RESPONSIVE_REDESIGN.md`)
- [x] **Tarea UI-25 (MOB-01):** Configuración de utilidades mobile, safe areas y `touch-action: manipulation` en `globals.css`.
- [x] **Tarea UI-26 (MOB-02):** Grilla 2x2 simétrica para métricas secundarias en smartphones (`StatMetricCard.tsx`, `page.tsx`).
- [x] **Tarea UI-27 (MOB-03):** Rediseño dual de `TransactionsTable.tsx` (Table en desktop vs Transaction Card Feed en smartphones).
- [x] **Tarea UI-28 (MOB-04):** Cápsula flotante inferior de navegación táctil en mobile (`MobileBottomDock.tsx`, `page.tsx`).
- [x] **Tarea UI-29 (MOB-05):** Adaptabilidad táctil en `AnalyticsSection.tsx` (Donut móvil, targets táctiles de 44px en desglose y eje X elástico).
- [x] **Tarea UI-30 (MOB-06):** Optimización de autenticación mobile con altura dinámica `100dvh` e `inputMode="numeric"` en `/login`.
- [x] **Tarea UI-31 (MOB-07):** Verificación integral de responsividad y touch ergonomics en viewports de 360px a 430px.

---

### Fase 10: Analítica Mensual, Command Center y Desacople del Muro (`SPEC_ANALYTICS_MONTHLY_AND_QUEUE_SEPARATION.md`)
- [x] **Tarea UI-32:** Endpoint `GET /api/analytics` con Cortes Mensuales y Agregaciones (`web/src/app/api/analytics/route.ts`).
- [x] **Tarea UI-33:** Página Dedicada `/analytics` con Selector Mensual y Command Center (`web/src/app/analytics/page.tsx`).
- [x] **Tarea UI-34:** Suite de Gráficos Mensuales Recharts para Analytics (AreaChart diario, BarChart A vs B, Donut del mes, Intensidad semanal).
- [x] **Tarea UI-35:** Adaptabilidad Mobile-First para `/analytics` (KPIs 2x2, navegación táctil).
- [x] **Tarea UI-36:** Página Dedicada `/muro` y Desacople del Dashboard Principal (`web/src/app/muro/page.tsx`, `web/src/app/page.tsx`).
- [x] **Tarea UI-37:** Sincronización de Navegación Global (HeaderBar y MobileBottomDock con badges interactivos).

---

### Fase 11: Rediseño Editorial "Financial Craft", Dual Theme y Purga de Anti-Patterns IA Dev (`SPEC_EDITORIAL_DESIGN_SYSTEM_AND_DUAL_THEME.md`)
- [x] **Tarea UI-39:** Sistema de Tokens Dual Theme y Limpieza de Anti-Patterns en `globals.css` (cero orbes, cero mallas, variables semánticas Claro/Oscuro).
- [x] **Tarea UI-40:** Motor de Temas, Script Anti-FOUC y Componente `ThemeToggle` (persistencia en `localStorage` y toggle Sol/Luna).
- [x] **Tarea UI-41:** Rediseño Editorial de `HeaderBar` y `MobileBottomDock` (integración de `ThemeToggle`, navegación de alto contraste y micro-indicador sobrio).
- [x] **Tarea UI-42:** Rediseño Editorial de `MasterBalanceHero` y `StatMetricCard` (erradicación de cajas de iconos pastel, tipografía tabular monumental).
- [x] **Tarea UI-43:** Adaptación de Recharts y Analítica a Paleta Dual Theme (`AnalyticsSection.tsx` y `/analytics`).
- [x] **Tarea UI-44:** Rediseño Editorial de `TransactionsTable` y `/muro` (tablas nítidas y badges monocromáticos).
- [x] **Tarea UI-45:** Rediseño Editorial de `/login` (tarjeta de PIN limpia y monolítica).
- [x] **Tarea UI-46:** Verificación Visual Integral, Contrast Ratio (WCAG AA/AAA) y Cero Regresiones de CI.

---

### Fase 12: Fidelidad de Gráficos de Analítica, Desembolso Crudo Cara a Cara y Línea Temporal de Interacción (`SPEC_ANALYTICS_CHARTS_AUDIT_AND_TEMPORAL_INTERACTION.md`)
- [x] **Tarea UI-47:** Especificación Técnica de Fidelidad Analítica y Gráfico Temporal de Interacción (`docs/ui/SPEC_ANALYTICS_CHARTS_AUDIT_AND_TEMPORAL_INTERACTION.md`).
- [x] **Tarea UI-48:** Enriquecimiento del Endpoint Backend `/api/analytics` (Cálculo de Desembolso Crudo 50/50 y Serie Temporal Diaria por Usuario).
- [x] **Tarea UI-49:** Rediseño del Cuadro Cara a Cara (Head-to-Head: Quién puso más plata en crudo, veredicto visual y diferencia directa en pesos).
- [x] **Tarea UI-50:** Implementación del Gráfico de Líneas Temporal Comparativo de Interacción con Agyke (2 Líneas Recharts en el mes).
- [x] **Tarea UI-51:** Auditoría de Etiquetas, Tooltips y Consistencia Numérica en todos los Gráficos de `/analytics`.

---

### Fase 13: Configuración de Perfiles y Alias, Detalle Extra de Gasto y Gestor ABM de Etiquetas (`SPEC_USER_PROFILES_AND_ALIASES.md`, `SPEC_TRANSACTION_DETAIL_AND_TAGGING.md`, `SPEC_SETTINGS_HUB_AND_TAGS_CRUD.md`)
- [x] **Tarea UI-52:** Especificación Técnica de Perfiles y Alias, Detalle de Gasto y Centro de Configuración / ABM de Etiquetas (`docs/ui/SPEC_USER_PROFILES_AND_ALIASES.md`, `docs/ui/SPEC_TRANSACTION_DETAIL_AND_TAGGING.md`, `docs/ui/SPEC_SETTINGS_HUB_AND_TAGS_CRUD.md`).
- [x] **Tarea UI-53:** Evolución del Esquema SQL (`users.alias`, tablas `tags` y `transaction_tags`), Contratos TypeScript y Helper `getUserDisplayName`.
- [x] **Tarea UI-54:** Endpoints Backend de Usuarios (`/api/users`, `/api/users/[id]`) con cálculo de Última Actividad y propagación de Alias en `/api/dashboard` y `/api/analytics`.
- [x] **Tarea UI-55:** Endpoints Backend ABM de Etiquetas (`/api/tags`, `/api/tags/[id]`) y Asignación N:M por Gasto (`/api/transactions/[id]/tags`).
- [x] **Tarea UI-56:** Componente `<TransactionDetailDrawer />` (Modal/Drawer lateral editorial de detalle extra de gasto y selector de etiquetas en vivo) e integración en `<TransactionsTable />` con filtro por etiqueta.
- [x] **Tarea UI-57:** Página Unificada `/settings` con Pestañas (`Usuarios y Perfiles` + `Etiquetas`) e integración en `<HeaderBar />`, `<MobileBottomDock />` y `middleware.ts`.
- [x] **Tarea UI-58:** Suite de Tests Unitarios de Perfiles, Alias y Etiquetas (`src/tests/settings-and-tags.test.ts`) y Verificación Integral CI.

---

### Fase 14: Calculadora de Plan Financiero Standalone (`/plan`) (`SPEC_FINANCIAL_PLAN_CALCULATOR.md`)
- [x] **Tarea UI-59:** Especificación Técnica de la Calculadora de Plan Financiero (`/plan`) con persistencia híbrida y animaciones (`docs/ui/SPEC_FINANCIAL_PLAN_CALCULATOR.md`).
- [x] **Tarea UI-60:** Motor Matemático Puro, Contratos TypeScript y Suite de Tests Unitarios (`src/types/financial-plan.ts`, `src/services/financial-plan.ts`, `src/services/financial-plan.test.ts`).
- [x] **Tarea UI-61:** Esquema SQL (`financial_plans` en `supabase/schema.sql`) y Endpoints Backend de Persistencia (`GET`/`PUT /api/plan`).
- [x] **Tarea UI-62:** Tokens de Paleta, Sliders Custom y Micro-Animaciones CSS en `globals.css` + Hook `useAnimatedNumber` y Persistencia Híbrida (`localStorage` + Supabase).
- [x] **Tarea UI-63:** Componentes Modulares de la Calculadora (`MoneyInput`, `PlanHero`, `PlanControls`, `PlanMilestones`, `PlanProjectionChart`) en `web/src/components/plan/`.
- [x] **Tarea UI-64:** Página Dedicada `/plan` e Integración en Navegación Global (`HeaderBar` y `MobileBottomDock`).
- [x] **Tarea UI-65:** Limpieza del HTML temporal, Verificación Local (`bun test` + bundle transpile) y Validación Integral de CI.

---

### Fase 15: Navegación Móvil Limpia — Dock de 5 Tabs Puros y Utilidades en Header (`SPEC_MOBILE_NAV_DOCK_AND_HEADER_CLEANUP.md`)
- [x] **Tarea UI-66:** Especificación Técnica de Navegación Móvil Limpia Opción 1 (`docs/ui/SPEC_MOBILE_NAV_DOCK_AND_HEADER_CLEANUP.md`).
- [x] **Tarea UI-67:** Refactor de `MobileBottomDock` a grilla equitativa de 5 tabs puros (`md:hidden`), módulo compartido `src/lib/navigation.ts` y limpieza de props.
- [x] **Tarea UI-68:** Utilidades compactas en `HeaderBar` (`Sync`, `ThemeToggle` único, menú `⋯` con `Bot`, `Webhook OK` y `Lock`) y consistencia en las 5 vistas.
- [x] **Tarea UI-69:** Tests unitarios de navegación (`src/tests/navigation.test.ts`) y verificación integral responsive + CI.

---

### Fase 16: Arquitectura Genérica Por Usuario (`1..N`) — Tartas de Clasificación, Filtros y Analítica Multi-Usuario (`SPEC_USER_CLASSIFICATION_DONUTS.md`)
- [x] **Tarea UI-70:** Especificación Técnica de Arquitectura Genérica Por Usuario (`docs/ui/SPEC_USER_CLASSIFICATION_DONUTS.md`).
- [x] **Tarea UI-71:** Motor Puro Genérico `src/services/classification-breakdown.ts` (`1..N` usuarios: donuts, aportes, 50/50 e interacción temporal) y Suite de Tests Unitarios (`src/tests/classification-breakdown.test.ts`).
- [x] **Tarea UI-72:** Ampliación de Contratos TypeScript y payload genérico `1..N` en `GET /api/analytics`.
- [x] **Tarea UI-73:** Componentes Reutilizables `<UserClassificationDonutCard />` y `<UserClassificationGrid />` en Dual Theme.
- [x] **Tarea UI-74:** Integración en Dashboard (`/`) con Donuts por Usuario y Selector por Usuario en `Evolución Acumulada`.
- [x] **Tarea UI-75:** Filtro Rápido por Usuario (con avatares dinámicos) en el Libro de Movimientos (`TransactionsTable.tsx`).
- [x] **Tarea UI-76:** Generalización `1..N` en Analítica Mensual (`/analytics`: Donuts, Paridad, Cara a Cara e Interacción Temporal) y Verificación Integral CI.

---

### Fase 17: Fix Integral de Navbar Mobile, Evolución Acumulada Comparativa y Corte Mensual del Libro (`SPEC_MOBILE_NAVBAR_FIX_AND_DUAL_THEME_TOGGLE.md`, `SPEC_COMPARATIVE_CUMULATIVE_EVOLUTION.md`, `SPEC_LEDGER_MONTHLY_FILTER.md`)
- [x] **Tarea UI-77:** Refactor de `ThemeToggle.tsx` a instancia única responsiva con `tailwind-merge` y corrección de navbar mobile en `HeaderBar.tsx` y `/analytics`.
- [x] **Tarea UI-78:** Actualización de navegación global (`src/lib/navigation.ts`: 6 rutas desktop con `/fijos` y 5 tabs puros en `MobileBottomDock`), acceso a `/settings` en todos los viewports y tests (`src/tests/navigation.test.ts`).
- [x] **Tarea UI-79:** Motor puro `buildComparativeCumulativeTimeline` (`1..N` usuarios, agrupación diaria con carry-forward) y tests unitarios en `src/tests/classification-breakdown.test.ts`.
- [x] **Tarea UI-80:** Evolución Acumulada comparativa multi-línea en `AnalyticsSection.tsx` (vista `Todos` con 1 línea por usuario, leyenda interactiva y tooltip comparativo).
- [x] **Tarea UI-85:** Módulo puro de períodos mensuales `src/lib/ledger-period.ts` y suite de tests `src/tests/ledger-period.test.ts`.
- [x] **Tarea UI-86:** Corte mensual por defecto (mes en curso) con navegador `[ ‹ Mes › ]`, switch `Historial total`, suma filtrada y estados vacíos inteligentes en `TransactionsTable.tsx`.

---

### Fase 18: Módulo de Gastos Fijos Mensuales `/fijos` (`SPEC_FIXED_EXPENSES_MODULE.md`)
- [x] **Tarea UI-81:** Esquema SQL idempotente (`fixed_expenses`, `fixed_expense_payments`), contratos TypeScript y motor contable puro (`src/services/fixed-expenses.ts` + `src/tests/fixed-expenses.test.ts`).
- [x] **Tarea UI-82:** Endpoints REST de Gastos Fijos (`/api/fixed-expenses`, `/api/fixed-expenses/[id]`, `/api/fixed-expenses/[id]/pay`) con registro contable `Pagado` vs `Con diferencia` y recálculo de `updateBalance()`.
- [x] **Tarea UI-83:** Página dedicada `/fijos` y componentes modulares (`FixedExpenseCard`, `FixedExpenseFormModal`, `FixedExpensePaymentModal`) en Dual Theme y Mobile-First.
- [x] **Tarea UI-84:** Verificación integral de CI (`bun test`, transpilación, `npm run board`) y sincronización final de bitácora.

> **Backlog Futuro (Telegram):** `BOT-01` (comando `/fijos` para consulta mensual) y `BOT-02` (consultas en lenguaje natural con Gemini y alertas de vencimientos) registrados en `docs/board.json`.

---

### Fase 19: Clasificador de Gastos por Etiquetas (Card Deck) e Indicador en Libro de Movimientos (`SPEC_EXPENSE_TAG_CLASSIFIER_DECK.md`)
- [x] **Tarea UI-87:** Especificación técnica del clasificador tipo mazo de tarjetas e indicador condicional en Libro de Movimientos (`docs/ui/SPEC_EXPENSE_TAG_CLASSIFIER_DECK.md`).
- [x] **Tarea UI-88:** Motor puro compartido (`src/services/expense-classifier.ts`) y suite de tests unitarios (`src/tests/expense-classifier.test.ts`).
- [x] **Tarea UI-89:** Endpoint REST `GET /api/transactions/untagged` para recuperar gastos sin etiquetas.
- [x] **Tarea UI-90:** Componentes `CreateTagModal` y `ExpenseClassifierDeck` integrados en la pestaña Etiquetas de `/settings` con filtro mensual/`Todos`, tarjetas apiladas y multi-etiqueta.
- [x] **Tarea UI-91:** Indicador condicional `"X sin clasificar"` en `TransactionsTable.tsx` con enlace directo al clasificador, verificación integral y cierre de bitácora.

---

### Fase 20: Analítica por Etiquetas en `/analytics` (`SPEC_TAG_ANALYTICS_TAB.md`)
- [x] **Tarea UI-92:** Especificación técnica de la pestaña `Por Etiquetas` en `/analytics` (`docs/ui/SPEC_TAG_ANALYTICS_TAB.md`).
- [x] **Tarea UI-93:** Motor puro compartido (`src/services/tag-analytics.ts`) y suite de tests unitarios (`src/tests/tag-analytics.test.ts`).
- [x] **Tarea UI-94:** Extensión de tipos (`src/types/database.ts`, `web/src/types/database.ts`) y `tagAnalyticsSource` en `GET /api/analytics`.
- [x] **Tarea UI-95:** Componente `TagAnalyticsTab.tsx` (filtro de alcance, barra/KPI de cobertura, Ranking por Etiqueta + MoM + Sin Clasificar y Detector de Gastos Hormiga).
- [x] **Tarea UI-96:** Integración de pestañas `General` / `Por Etiquetas` en `/analytics`, verificación integral y cierre de bitácora.




