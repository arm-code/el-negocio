# Inventario · Fase 4 — Las notas mueven el inventario

Diseño para revisar antes de programar. Solo El Negocio OS: las notas de la herramienta
gratuita (toolbox) no cambian.

## Lo que ya está decidido (Alexis, 2026-12-08)

1. **La agenda no lleva artículos.** Sirve para apartar fechas. El inventario solo se
   mueve con **notas**; un evento se liga a una nota, como hoy.
2. **La nota de renta tiene sus propias fechas** (sale / regresa). Si está ligada a un
   evento, se llenan solas con la fecha del evento.
3. **La cotización no toca el inventario.** Solo la nota.

## Qué resuelve

Hoy quien vende o renta anota dos veces: en la nota y en el inventario. Con esta fase,
al hacer la nota se escoge el artículo del inventario y el inventario se actualiza solo.

| Tipo de artículo | Qué hace la nota |
|---|---|
| Se vende (ferretería, abarrotes, panadería) | Lo descuenta: movimiento "Se vendió · NV-12" |
| Se usa y se acaba | Igual que vender (p. ej. un insumo que se cobra) |
| Sale y regresa (mobiliario, trajes) | Crea la renta a nombre del cliente, con fecha de regreso. Aparece en "Lo que está fuera" |
| Concepto libre ("Flete", "Instalación") | Nada: sigue igual que hoy |

## Cómo se ve

### Al capturar un concepto

El campo "Descripción" de cada concepto busca en el inventario mientras escribes:

```
Conceptos
┌──────────────────────────────────────────────┐
│ Descripción                                  │
│ [silla pleg                              ]   │
│ ┌──────────────────────────────────────────┐ │
│ │ Silla plegable blanca   $15 renta  140 ▸ │ │
│ │ Silla plegable negra    $15 renta   80 ▸ │ │
│ │ Usar "silla pleg" como concepto libre    │ │
│ └──────────────────────────────────────────┘ │
│ [▣ escanear]                                 │
└──────────────────────────────────────────────┘
```

Al escoger uno:
- Se llena el precio (de venta, o de renta si sale y regresa). Se puede cambiar.
- Queda una etiqueta pequeña: **"Del inventario · hay 140"**, con una ✕ para soltarlo
  y dejarlo como concepto libre.
- Si pides más de lo que hay: aviso en ámbar **"Solo hay 80"** antes de guardar.

### Fechas de la renta

Solo aparecen si la nota tiene al menos un artículo que sale y regresa:

```
La renta
Sale     [Hoy ▾]          Regresa   [Mañana ▾]
```

- Si la nota está ligada a un evento: sale = fecha del evento, regresa = el día siguiente.
- Si no: sale = hoy, regresa = sin fecha (se puede elegir).

### En la nota guardada

Un recuadro debajo de los conceptos:

```
Inventario
✓ Se descontaron 3 artículos
⏳ 24 sillas y 3 mesas · por entregar el sáb 14        [Ya salieron]
↩ Regresa el dom 15
```

o, si ya salieron:

```
Fuera con Juan Pérez · regresa el dom 15                [Regresó todo]
```

"Regresó todo" y el regreso parcial (con lo que faltó) usan lo mismo que ya hay en
"Lo que está fuera". Allí cada renta muestra **NV-12** y lleva a la nota.

## Reglas

| Caso | Qué pasa |
|---|---|
| Guardar una **nota** | Se aplica al inventario, todo junto: o se aplica completa o no se guarda |
| Guardar una **cotización** | Nada |
| Cotización → nota | Se aplica en ese momento |
| Editar una nota | Se aplica solo la diferencia (si quitas 2 sillas, regresan 2) |
| Nota → cotización | Se deshace lo aplicado (lo vendido regresa, la renta se cancela) |
| Borrar una nota | Se pregunta: "Las 5 piezas regresan al inventario" y se deshace |
| Renta ya regresada (en parte) | No se puede quitar ese concepto ni bajar de lo ya regresado |
| ¿De qué lugar sale? | Del lugar con más piezas, como "Prestar o rentar" |
| Empleado | Puede hacer notas y por lo tanto mover inventario (ya registra ventas desde la fase 1) |
| Historial | Cada movimiento dice "NV-12" y quién hizo la nota |

## Lo que cambia por dentro

- `sales_note_items.inventory_item_id` (opcional): el concepto ligado al artículo.
- `sales_notes.rent_out_date` y `rent_return_date` (opcionales), y si ya salió.
- `movements_inv.note_id` y `loans_inv.note_id`: para saber qué movió cada nota y poder
  deshacerlo o aplicar la diferencia.
- El paquete de notas (`@el-negocio/tool-sales-notes`) recibe un **catálogo opcional**:
  OS se lo da (busca en el inventario); el toolbox no, y su pantalla no cambia.
- Migración nueva, probada de ida y de regreso. Las notas viejas quedan como conceptos
  libres: no se toca el inventario por ellas.

## Preguntas antes de programar

1. **Rentas a futuro.** Una nota del lunes para la boda del sábado: ¿las sillas cuentan
   como fuera desde el lunes?
   - **Recomiendo:** si la renta sale hoy, sale al guardar (cero pasos extra, como la
     renta de trajes en mostrador). Si sale otro día, queda **"Por entregar"**: no se
     cuenta como fuera, pero sí se ve en el detalle del artículo y en "Lo que está
     fuera" (sección "Por entregar"), con un botón **Ya salieron**. La fase 5 usará
     esto para la disponibilidad por fecha.
2. **Vender más de lo que hay.** El inventario dice 2 pero en el mostrador hay 5.
   - **Recomiendo:** para lo que **se vende**, avisar y dejar guardar; el inventario
     queda en 0 y el artículo se marca para **corregir cantidad**. No se puede frenar una
     venta por un número mal capturado. Para lo que **sale y regresa**, no dejar rentar
     más de lo que hay (o soltar ese concepto como libre).
3. **Escanear código en la nota** (con la cámara, como en el inventario) para agregar el
   concepto.
   - **Recomiendo:** sí, es poco trabajo y sirve mucho a la ferretería y la tienda.

## Fuera de esta fase

- Disponibilidad por fecha ("¿tengo 24 sillas libres el 14?") → fase 5.
- Por surtir, modo conteo, avisos en el celular → fase 3.
- Cobros, abonos y anticipos de la nota: no cambian.
