# SPEC_UI_UX_AUDIT_AND_REMEDIATION.md - Agyke: Críticas y Backlog de UI/UX

> **Fase:** 26 (`UI-106` a `UI-111`, `CORE-10`, `AUTH-10`)  
> **Origen:** Revisión de capturas del 30/12/2026 (Login, Inicio, Libro, Analítica General y Por Etiquetas, Fijos).  
> **No se revisó:** código, Plan, Muro, Ajustes, versión celular, modo claro ni animaciones.  
> **ADR relacionado:** [`ADR-045`](../archive/ADRS.md#adr-045)

---

## Instrucciones para el agente
- Reproducir cada punto antes de tocarlo. Los marcados **[verificar]** pueden no ser bugs.
- No modificar ni borrar datos reales sin confirmación.
- Mantener el estilo actual (oscuro, sobrio). No es un rediseño.

---

## P0: confianza en los números

- [ ] **AG-01 Signo de "Impacto deuda".** Gastos pagados por Lau y por Cholo aparecen ambos en verde con "+". No se sabe a favor de quién.  
  Listo cuando: cada fila dice quién queda debiendo (ej. "Cholo debe +$1.000") o usa signo y color respecto de una persona fija.
- [ ] **AG-02 Internet posiblemente duplicado [verificar].** Fijos muestra Internet $20.000; Analítica muestra #internet $40.000 en 2 compras (+100%).  
  Listo cuando: se confirmó si son dos pagos reales. Si es un duplicado, avisar antes de borrar y evitar que se repita.
- [ ] **AG-03 Alquiler "sin deuda" [verificar].** Fijos dice "Ambos 50/50, sin deuda", pero el Libro muestra dos filas de $297.000, cada una con +$148.500.  
  Listo cuando: el Libro muestra impacto neto $0 o agrupa las dos partes en una fila.
- [ ] **AG-04 Diferencia de 2 centavos [verificar].** Con los totales por clasificación el saldo da $380.894,59 y se muestra $380.894,61.  
  Listo cuando: los montos se calculan en centavos enteros y el saldo coincide con la suma.
- [ ] **AG-05 Seguridad del acceso [verificar].** La URL es pública y el PIN es corto y predecible.  
  Listo cuando: hay límite de intentos en el servidor y el PIN se cambió por una clave más larga.

---

## P1: errores visibles y claridad

- [ ] **AG-06 Totales dentro de las donas.** El número se pisa con el anillo.  
  Listo cuando: entra con montos de 7 cifras y centavos.
- [ ] **AG-07 Eje de fechas en "Evolución acumulada".** Los espacios no son proporcionales al tiempo (26 ago a 25 sep ocupa lo mismo que unos pocos días) y las etiquetas se enciman.  
  Listo cuando: el eje es temporal y las etiquetas no se superponen.
- [ ] **AG-08 Formato de montos.** Conviven "$1.871.931,2", "$ 3.169.184" y "$ 380.894,61".  
  Listo cuando: una sola función formatea todo (propuesta: sin centavos en resúmenes, 2 decimales en detalle).
- [ ] **AG-09 Header de Analítica.** Cambia respecto del resto, repite "Inicio" y tiene dos selectores de mes.  
  Listo cuando: hay un header común y un solo selector.
- [ ] **AG-10 Colores con doble significado.** Verde es Cholo, "a favor" y "pagado". Los avatares LA y CH se ven iguales.  
  Listo cuando: cada persona tiene un color propio (también en el avatar), distinto de los de estado.
- [ ] **AG-11 Contraste y tamaño.** Textos grises muy chicos en login, tarjetas, gráficos y tabla.  
  Listo cuando: texto de al menos 12 px y contraste 4,5:1.
- [ ] **AG-12 Jerga.** "HMAC-SHA256", "Cookie HttpOnly", "Webhook OK", "Balance neto consolidado", "Paridad de aporte", "Desembolso en crudo".  
  Listo cuando: se reemplazó por lenguaje común y lo técnico pasó a Ajustes.
- [ ] **AG-13 "Quién puso más" se contradice a simple vista.** En total cargado gana Cholo ($449.900 vs $441.978); en "Cara a cara" lidera Lau (solo 50/50).  
  Listo cuando: cada gráfico dice en el título qué incluye, o comparten criterio.
- [ ] **AG-14 Criterio de "gasto hormiga".** #mascotas entra con 2 compras, que no es alta frecuencia.  
  Listo cuando: el umbral combina frecuencia mínima razonable y ticket bajo, y coincide con la leyenda.

---

## P2: pulido

- [ ] **AG-15** Los porcentajes de Cholo suman 101%. Redondear para que sumen 100%.
- [ ] **AG-16** El gráfico diario llega al día 31 con línea plana. Cortar en el día actual.
- [ ] **AG-17** Etiquetas con colores repetidos (alquiler, internet, luz; gas, supermercado, carnicería). Diferenciarlas y unificar mayúsculas ("Viandas").
- [ ] **AG-18** En Inicio, los movimientos quedan debajo de los gráficos. Subir los últimos 5 y el aviso "sin clasificar"; dejar gráficos en Analítica.
- [ ] **AG-19** Login: 6 puntos decorativos sugieren un PIN de 6 dígitos; "Acceso requerido" sobra. Quitar ambos.
- [x] **AG-20** Logo distinto en login (balanza) y en el panel ("A"). Unificar. *(Resuelto en `UI-106` mediante `web/src/components/AgykeBrandEmblem.tsx` reutilizado en `HeaderBar.tsx` y `login/page.tsx`.)*
- [ ] **AG-21** Texto de Fijos "registro sin deuda en Agyke y diferencias compartidas" no se entiende. Reescribir.
- [ ] **AG-22** Animaciones: entrada suave de tarjetas, estado de carga al desbloquear y en "Sync", sacudida con PIN incorrecto. Respetar "reducir movimiento". **[verificar]** qué existe ya.

---

## Para revisar después
- [ ] Versión celular (tabla, header y gráficos).
- [ ] Alta de un gasto desde la web: no se ve un botón en las capturas.
- [ ] Plan, Muro, Ajustes y modo claro.

---

## Lo que está bien y no conviene tocar
- El saldo grande con la frase "quién le transfiere a quién".
- El login limpio y centrado.
- Cobertura de clasificación y ranking por etiqueta.
- El resumen de Fijos (pagado, pendiente, próximo vencimiento).

---

## Mapeo al Tablero (`docs/board.json`)

| Tarea | Prioridad | Estado | Ítems cubiertos |
| :--- | :---: | :---: | :--- |
| `UI-106` | p0 | `done` | Revert rediseño global `8eaa15f`, logo unificado `AG-20` y creación de esta spec |
| `CORE-10` | p0 | `pending` | `AG-01`, `AG-02`, `AG-03`, `AG-04` |
| `AUTH-10` | p0 | `pending` | `AG-05` |
| `UI-107` | p1 | `pending` | `AG-06`, `AG-07`, `AG-08`, `AG-15`, `AG-16` |
| `UI-108` | p1 | `pending` | `AG-09`, `AG-10`, `AG-11` |
| `UI-109` | p1 | `pending` | `AG-12`, `AG-13`, `AG-14`, `AG-21` |
| `UI-110` | p2 | `pending` | `AG-17`, `AG-18`, `AG-19`, `AG-22` |
| `UI-111` | p3 | `backlog` | Revisión diferida (celular, alta de gasto web, Plan/Muro/Ajustes/modo claro) |
