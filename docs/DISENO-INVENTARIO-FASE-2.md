# Inventario · Fase 2 — Todo desde el artículo

Diseño para revisar antes de programar. Público: negocios pequeños de un solo local o
plantel (ferretería, abarrotes, renta de mobiliario, escuela de un plantel). Fácil de usar
sin explicación, pero completo.

## Qué resuelve

La fase 1 dejó bien el modelo (tipos de artículo, unidades, costo, existencias por lugar,
cámara, carga desde Excel). Lo que falla es cómo se usa:

| Hoy | Problema | Fase 2 |
|---|---|---|
| Pestaña **Movimientos** con su propio formulario | Lista que parece clickeable y no lo es; el selector de artículo no sirve con miles; obliga a escoger entre 6 tipos | Se quita. Cada acción se hace desde el artículo, con botones claros |
| Lista de artículos | Muestra poco; no hay forma de ver "qué se está acabando" | Accesos rápidos con número, filtros, orden y más datos por renglón |
| "Sale y regresa" | Se sabe cuántos están fuera, no **quién** los tiene ni **cuándo** regresan | Cada préstamo o renta guarda a quién y para cuándo; vista "Fuera" |
| Ubicaciones | El nombre no dice para qué sirven | Se llaman **Lugares**, con ejemplos; si hay uno solo, no se pregunta |

## Pantallas

### 1. Inventario (lista)

```
Inventario                                   [⚙]
Lo que tienes, cuánto queda y dónde está.

[🔍 Buscar por nombre o código      ] [▣] [+ Nuevo]

[Todos 342] [Por acabarse 4] [Agotados 1] [Fuera 12] [Vencidos 2]
Categoría ▾   Ordenar: Nombre ▾
Tu inventario vale $48,320 (a lo que te costó)     ← solo admin

┌──────────────────────────────────────────────┐
│ [foto] Cemento gris 50 kg          $185.00   │
│        CEM-50 · Construcción   Quedan 3 bulto│ ← ámbar: por acabarse
├──────────────────────────────────────────────┤
│ [foto] Silla plegable blanca        $15.00   │
│        Sillas            140 de 153 aquí     │ ← sale y regresa
├──────────────────────────────────────────────┤
│ [foto] Hojas tamaño carta                    │
│        Papelería              Se acabó       │ ← rojo
└──────────────────────────────────────────────┘
```

- **Sin pestañas.** La pantalla es solo la lista.
- **Accesos rápidos:** cada uno con su número. Solo aparecen los que tienen algo, excepto
  "Todos". "Fuera" y "Vencidos" solo existen si el negocio tiene artículos que salen y
  regresan.
  - *Por acabarse*: tiene "avísame cuando queden" y ya llegó a ese número.
  - *Agotados*: disponible en 0.
  - *Fuera* y *Vencidos* abren la vista **Fuera** (pantalla 4), no la lista.
- **Categoría ▾** y **Ordenar ▾** (Nombre · Lo que menos queda · Lo más reciente) abren
  una hoja con opciones; no son menús pequeños.
- **Renglón:** precio principal arriba; abajo la cantidad con su color. Para lo que sale y
  regresa: "140 de 153 aquí".
- **Escáner:** si el código existe abre el artículo; si no, ofrece darlo de alta con ese
  código (ya funciona así).
- **Muchos artículos:** sigue cargando por partes al bajar (ya pagina en el servidor). Los
  filtros nuevos también van al servidor, no se filtran en el celular.
- **Computadora (≥1024 px):** tabla con columnas Artículo · Categoría · Disponible ·
  Fuera · Precio · Costo (admin). Clic en el renglón abre el detalle. En celular, la lista.

Menú **⚙**: Categorías · Lugares · Historial · Cargar desde Excel (admin).

### 2. Detalle del artículo

```
[foto]  Silla plegable blanca                [✎] [×]
        Sale y regresa · Sillas

  140 aquí    ·   13 fuera   ·   153 en total

[ Prestar o rentar ]  [ Regresó ]  [ Más ▾ ]

Quién lo tiene
  Salón de eventos Rivera · 10 pz · regresa lun 14   >
  Maestra Ana · 3 pz · venció vie 11                 >   ← rojo

Dónde está                    (solo si hay más de un lugar)
  Bodega 120 pz · Mantenimiento 20 pz

Historial
  Hoy 10:15  Prestó 10 → Salón de eventos Rivera  (Juan)
  Ayer       Regresó 5 de Maestra Ana             (Alexis)
  Ver todo

Costo y ganancia                                 ← solo admin
Información
```

Los botones dependen de qué pasa con el artículo:

| Tipo | Botones principales | En "Más ▾" |
|---|---|---|
| Se vende | **Llegó** · **Se vendió** | Corregir cantidad · Cambiar de lugar |
| Se usa y se acaba | **Llegó** · **Se usó** | Corregir cantidad · Cambiar de lugar |
| Sale y regresa | **Prestar o rentar** · **Regresó** | Llegaron más · Corregir cantidad · Cambiar de lugar |

- "Regresó" solo aparece si hay algo fuera. "Cambiar de lugar" solo si hay más de un lugar.
- **Quién lo tiene:** préstamos abiertos, vencidos primero y en rojo. Al tocar uno se abre
  "Regresó" con ese préstamo ya elegido.
- **Historial:** los últimos 5 movimientos con quién los registró; "Ver todo" abre una
  hoja con todo el historial del artículo, cargando por partes.

### 3. Hojas de cada acción

Una pregunta principal por hoja, con la cantidad en grande. Los lugares solo se preguntan
si hay más de uno; por omisión se elige el que más tiene (para sacar) o el último usado
(para meter).

- **Llegó / Llegaron más:** ¿Cuántos llegaron? · ¿A qué lugar? · Lo que te costó cada uno
  (admin, opcional; actualiza el costo) · Nota.
- **Se vendió / Se usó:** ¿Cuántos? · ¿De qué lugar? · Nota. Si no alcanza, el mensaje
  dice cuánto hay ("Solo hay 12.5 kg en Bodega").
- **Corregir cantidad:** "El sistema dice 20. ¿Cuántos hay en realidad?" Muestra la
  diferencia (+2 / −3) y pide el motivo: Lo conté · Se dañó · Se perdió · Me equivoqué al
  anotar. Sustituye a "Conteo" y a "se dañó o se perdió".
- **Prestar o rentar:** ¿Cuántos? · **¿A quién?** (texto, con sugerencias de nombres ya
  usados) · **¿Para cuándo regresa?** (opcional; atajos Hoy · Mañana · Lunes · Elegir
  fecha) · Nota.
- **Regresó:** si hay varios préstamos abiertos, primero se elige cuál. ¿Cuántos
  regresaron? (por omisión, todos). Debajo, opcional: "¿Faltó o regresó dañado algo?"
  con su cantidad; eso se descuenta del total y queda en el historial. Si regresan menos
  de los que salieron y no se marca faltante, el préstamo sigue abierto por el resto.
- **Cambiar de lugar:** de → a, cantidad.

### 4. Fuera (quién tiene lo mío)

Se abre desde los accesos "Fuera" y "Vencidos".

```
Fuera                                         [×]
[🔍 Buscar persona o artículo]
[Todos 12] [Vencidos 2]

Maestra Ana                         venció vie 11   ← rojo
  3 Silla plegable blanca
  1 Proyector Epson                 [Regresó todo]

Salón de eventos Rivera             regresa lun 14
  10 Silla plegable blanca
   2 Mesa redonda                   [Regresó todo]
```

- Agrupado por persona; vencidos arriba.
- "Regresó todo" registra el regreso de todo lo de esa persona de una vez (pide
  confirmar). Tocar un artículo abre "Regresó" solo para ese préstamo.
- Responde la pregunta "¿quién tiene lo mío?" sin entrar artículo por artículo. Para la
  escuela es el resguardo simple; para la renta de mobiliario, lo que falta por recoger.

### 5. Historial (desde ⚙)

Lista de todos los movimientos, de lo más reciente a lo más antiguo, cargando por partes.

- Filtros: Hoy · 7 días · Este mes · Elegir fechas; tipo de movimiento; quién lo registró.
- Cada renglón dice qué, cuánto, dónde, a quién (si aplica) y quién lo registró. Al
  tocarlo abre el detalle del artículo.
- Es para revisar, no para registrar: no tiene botón de nuevo movimiento.

### 6. Lugares (antes Ubicaciones)

- Nombre y texto de ayuda: "Dónde guardas tus cosas. Ej.: Mostrador y Bodega; o Almacén,
  Dirección y Laboratorio."
- Con un solo lugar (o ninguno), ningún formulario pregunta "¿dónde?" y el detalle no
  muestra "Dónde está".

## Qué se quita

- La pestaña **Movimientos** y la barra de pestañas de la pantalla de inventario.
- El formulario genérico de movimiento con selector de artículo y 6 tipos
  (`MovementFormSheet`), y el botón "Registrar movimiento".
- El tipo "Conteo" como opción separada: queda dentro de "Corregir cantidad".

## Cambios en la API

**Préstamos (nuevo).** Tabla `loans_inv`:

| Campo | Para qué |
|---|---|
| `item_id`, `business_id` | De qué artículo y negocio |
| `quantity` | Cuántos salieron |
| `returned_quantity`, `lost_quantity` | Cuántos regresaron y cuántos faltaron o se dañaron |
| `party` | A quién (texto, como el cliente en las notas de venta) |
| `due_date` | Para cuándo regresa (opcional) |
| `location_id` | De qué lugar salió, para regresarlo ahí |
| `status` | abierto · cerrado |
| `note`, `created_by`, `created_at`, `closed_at` | Contexto |

- `movements_inv` gana `loan_id` (opcional). Salir y regresar siempre pasan por un préstamo.
- `POST /inventory/loans` presta o renta (crea el préstamo y su movimiento de salida).
- `POST /inventory/loans/:id/return` con `{ returned, lost }` registra el regreso y, si
  hay faltantes, el ajuste. Cierra el préstamo cuando ya no queda nada pendiente.
- `POST /inventory/loans/return-all` con `{ party }` para "Regresó todo".
- `GET /inventory/loans?status=open&overdue=true&search=` y
  `GET /inventory/loans/parties?search=` para las sugerencias de nombres.
- **Migración:** por cada artículo que hoy tiene algo fuera se crea un préstamo abierto con
  `party = "Sin anotar"`, para que la cuenta cuadre desde el primer día.

**Artículos.**

- `GET /inventory/items` acepta `stock=low|empty` y ordenar por "lo que menos queda".
- `GET /inventory/summary` devuelve los números de los accesos rápidos (total, por
  acabarse, agotados, fuera, vencidos) y el valor del inventario solo si es admin.

**Historial.**

- La respuesta de cada movimiento incluye **quién lo registró** (nombre) y, si viene de un
  préstamo, **a quién**.
- `GET /inventory/movements` acepta filtrar por quién lo registró.

Lo demás (reglas de existencias, permisos, costo oculto al empleado) se queda igual.

## Fuera de esta fase

Siguen en el orden acordado:

- **Fase 3:** Por surtir (lista para comprar, se comparte por WhatsApp), Llegó mercancía con
  varios artículos en una pantalla, modo conteo con escáner.
- **Fase 4:** descontar del inventario al vender desde las notas de venta.
- **Fase 5:** disponibilidad por fecha para lo que se renta, con la Agenda; las rentas de
  la Agenda crearán sus préstamos solas.

## Preguntas para Alexis

1. **¿El empleado puede usar "Corregir cantidad"?** Recomiendo que sí: queda en el
   historial con su nombre y el motivo. La alternativa es que solo el admin pueda.
2. **"¿A quién?" en texto libre** (con sugerencias), igual que el cliente en las notas de
   venta. ¿Está bien así, o quieres una lista de personas guardadas?
3. **La tabla en computadora**, ¿en esta fase o después? Recomiendo en esta fase: la carga
   inicial y las revisiones suelen hacerse en computadora.
4. **Aviso al celular cuando un préstamo se vence** (ya existen los avisos), ¿en esta fase
   o en la 3? Recomiendo la 3, junto con "Por surtir".

## Cómo se va a probar

- Pruebas de la API: préstamo parcial, regreso con faltantes, "Regresó todo", vencidos,
  migración con artículos que ya estaban fuera, resumen con y sin permiso de admin.
- En el navegador, con un artículo de cada tipo: las acciones de cada uno, la vista Fuera,
  el historial con filtros, y la lista con 2,000 artículos de prueba para revisar que
  carga y filtra bien. Los datos de prueba se borran al terminar.
