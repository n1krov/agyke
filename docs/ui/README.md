# Carpeta docs/ui/ - Especificaciones de Interfaz de Usuario y Experiencia (UI/UX)

Esta carpeta contiene la documentación oficial, modelado y especificaciones técnicas para el diseño e innovaciones visuales del sistema **Agyke** (Next.js 16 + Tailwind CSS v4).

---

## Índice de Documentos de UI/UX

1. [`DESIGN_SYSTEM_SPEC.md`](./DESIGN_SYSTEM_SPEC.md):
   * Visión de diseño, filosofía *Fintech Premium*, wireframe mental y principios UX (legibilidad en 3 segundos).
2. [`TOKENS_AND_PALETTE.md`](./TOKENS_AND_PALETTE.md):
   * Paleta cromática semántica (*Obsidian Dark Canvas*), tokens de balance, badges para los 4 botones (`50`, `100`, `-100`, `0`), escala tipográfica y números tabulares.
3. [`COMPONENTS_SPEC.md`](./COMPONENTS_SPEC.md):
   * Anatomía y estados de cada componente: `<HeaderBar />`, `<MasterBalanceHero />`, `<StatMetricCard />`, `<AnalyticsSection />`, `<TransactionsTable />`, `<QueueViewer />` y tarjeta `/login`.
4. [`SPEC_LIVING_UI_MOTION_AND_LOGIN.md`](./SPEC_LIVING_UI_MOTION_AND_LOGIN.md):
   * Especificación de fondo animado con orbes dinámicos de baja frecuencia (Pure CSS GPU), elevación táctil de la pantalla de login con micro-animaciones (efecto de sacudida ante error) y revolución del gráfico de tarta a Donut Interactivo con KPI central dinámico y leyenda con porcentajes.
5. [`SPEC_GRAN_DASHBOARD_FULLSCREEN.md`](./SPEC_GRAN_DASHBOARD_FULLSCREEN.md):
   * Especificación técnica del **Gran Dashboard** a pantalla completa (100vh / 100vw, Kiosk Mode para Smart TV o monitores de alta densidad). *Estado: Pendiente / Backlog arquitectural a la espera de ampliación de esquema de datos*.
6. [`SPEC_MOBILE_RESPONSIVE_REDESIGN.md`](./SPEC_MOBILE_RESPONSIVE_REDESIGN.md):
   * Arquitectura Mobile-First (360px-430px), feed híbrido de tarjetas y cápsula flotante inferior (`MobileBottomDock`).
7. [`SPEC_ANALYTICS_MONTHLY_AND_QUEUE_SEPARATION.md`](./SPEC_ANALYTICS_MONTHLY_AND_QUEUE_SEPARATION.md):
   * Cortes mensuales (`?month=YYYY-MM`), Command Center `/analytics` y página dedicada `/muro`.
8. [`SPEC_EDITORIAL_DESIGN_SYSTEM_AND_DUAL_THEME.md`](./SPEC_EDITORIAL_DESIGN_SYSTEM_AND_DUAL_THEME.md):
   * Filosofía *Editorial Financial Craft*, sistema Dual Theme (Claro/Oscuro) con script Anti-FOUC y purga de anti-patterns IA Dev.
9. [`SPEC_ANALYTICS_CHARTS_AUDIT_AND_TEMPORAL_INTERACTION.md`](./SPEC_ANALYTICS_CHARTS_AUDIT_AND_TEMPORAL_INTERACTION.md):
   * Desembolso en crudo Cara a Cara (50/50) y gráfico temporal de interacción de 2 líneas.
10. [`SPEC_USER_PROFILES_AND_ALIASES.md`](./SPEC_USER_PROFILES_AND_ALIASES.md):
   * Perfiles de usuarios vinculados, cálculo de última actividad a partir del último gasto y sistema de Alias con alcance Web exclusivo.
11. [`SPEC_TRANSACTION_DETAIL_AND_TAGGING.md`](./SPEC_TRANSACTION_DETAIL_AND_TAGGING.md):
   * Drawer/Modal lateral editorial de detalle extra de gasto y asignación en vivo de múltiples etiquetas (`N:M`).
12. [`SPEC_SETTINGS_HUB_AND_TAGS_CRUD.md`](./SPEC_SETTINGS_HUB_AND_TAGS_CRUD.md):
   * Centro unificado de configuración (`/settings`) con pestañas y gestor ABM completo de etiquetas (`Tags`).
13. [`SPEC_FINANCIAL_PLAN_CALCULATOR.md`](./SPEC_FINANCIAL_PLAN_CALCULATOR.md):
   * Integración standalone de la Calculadora de Plan Financiero en `/plan` con motor matemático puro, persistencia híbrida (`Supabase` + `localStorage`), estética Editorial Dual Theme y micro-animaciones.
14. [`SPEC_MOBILE_NAV_DOCK_AND_HEADER_CLEANUP.md`](./SPEC_MOBILE_NAV_DOCK_AND_HEADER_CLEANUP.md):
   * Refactor de navegación móvil (Opción 1): Dock inferior de 5 tabs puros (`md:hidden`), utilidades compactas y menú `⋯` (`Bot`, `Webhook`, `Lock`) en `HeaderBar`, y eliminación de duplicaciones.
15. [`SPEC_USER_CLASSIFICATION_DONUTS.md`](./SPEC_USER_CLASSIFICATION_DONUTS.md):
   * Gráficos de tarta (Donut) de clasificación genéricos por usuario registrado (`1..N` usuarios) para eliminar ambigüedad en `Favor 100%`, `Deuda Propia` y `Personal` en Dashboard y `/analytics`.
16. [`SPEC_MOBILE_NAVBAR_FIX_AND_DUAL_THEME_TOGGLE.md`](./SPEC_MOBILE_NAVBAR_FIX_AND_DUAL_THEME_TOGGLE.md):
   * Corrección de duplicación de `ThemeToggle` en mobile por colisión CSS Tailwind v4, compactación del header de `/analytics` y reorganización de navegación para 6 rutas desktop / 5 tabs en dock móvil.
17. [`SPEC_COMPARATIVE_CUMULATIVE_EVOLUTION.md`](./SPEC_COMPARATIVE_CUMULATIVE_EVOLUTION.md):
   * Evolución Acumulada comparativa multi-línea (`1..N` usuarios) en la vista `Todos` del Dashboard (`/`) con motor puro, leyenda interactiva y tooltip comparativo.
18. [`SPEC_FIXED_EXPENSES_MODULE.md`](./SPEC_FIXED_EXPENSES_MODULE.md):
   * Módulo dedicado de Gastos Fijos Mensuales (`/fijos`): ABM completo, vencimientos, registro contable `Pagado` (sin deuda) vs `Pagado con diferencia / deuda` (cero doble conteo) y backlog de integración con Telegram (`BOT-01`, `BOT-02`).
19. [`SPEC_LEDGER_MONTHLY_FILTER.md`](./SPEC_LEDGER_MONTHLY_FILTER.md):
   * Corte mensual por defecto (mes en curso) en el Libro de Movimientos (`/`) con navegador de meses, switch a `Historial total` (`ALL`), suma filtrada y atajos de búsqueda global.
20. [`SPEC_EXPENSE_TAG_CLASSIFIER_DECK.md`](./SPEC_EXPENSE_TAG_CLASSIFIER_DECK.md):
   * Clasificador de gastos sin etiquetas tipo mazo de tarjetas apiladas en `/settings` (con filtro por mes o todos, multi-etiqueta y modal de creación rápida) e indicador condicional `"X sin clasificar"` en el Libro de Movimientos.
21. [`SPEC_TAG_ANALYTICS_TAB.md`](./SPEC_TAG_ANALYTICS_TAB.md):
   * Pestaña `Por Etiquetas` en `/analytics`: filtro de alcance (`Todos` / `Solo 50/50` / `Por Usuario`), cobertura de clasificación, ranking por etiqueta con variación MoM + fila `Sin clasificar` y Detector de Gastos Hormiga (frecuencia vs. ticket promedio).
22. [`ROADMAP_UI.md`](./ROADMAP_UI.md):
   * Plan de ejecución estructurado en fases atómicas bajo la metodología Spec-Driven Development (SDD).
