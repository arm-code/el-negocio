# Inventario, fase 3: surtir, contar y avisar

Rama `feat-os-inventario-fase3-261208-ARM`, sobre `dev` con las fases 1, 2, 4 y 5. Solo `os`.

## Qué ya existe

- Cada artículo puede tener "Avisar cuando queden" (`minStock`). La lista ya tiene los
  filtros "Por acabarse", "Agotados", "Por contar", "Fuera" y "Vencidos".
- "Llegó" y "Corregir cantidad" funcionan, pero de un artículo a la vez.
- El API ya manda al celular un mensaje cada mañana con la agenda del día (de 8 a 12).

Falta lo que hace un negocio pequeño cada semana: ver qué comprar, meter la compra completa,
contar el almacén, y enterarse sin abrir la app de lo que regresa o ya se pasó.

## 1. Por surtir

Una página nueva, Inventario → **Por surtir**. Es la lista de compras que se arma sola.

- Muestra lo que ya llegó a su aviso o está agotado, y no tiene que capturar nada nuevo.
- Sugiere cuánto comprar para tener el doble del aviso. Por ejemplo, con aviso en 10 y
  quedando 3, sugiere 17. Se puede cambiar el número o quitar el renglón.
- Se agrupa por categoría.
- El administrador ve lo que costaría, según el último costo. El empleado no ve dinero.
- **Compartir por WhatsApp** arma un texto sencillo: "Comprar: 17 pz Coca 600 ml, 2 caja
  Clavos 2"…". Usa la hoja de compartir del celular; en computadora abre WhatsApp Web.
- Al final, el botón **Ya llegó** abre "Llegó mercancía" con esta lista ya puesta.
- La lista no se guarda en la base: se calcula cada vez. Lo que se cambia a mano (números,
  renglones quitados) se recuerda en ese celular hasta que llega la mercancía.

## 2. Llegó mercancía (varios a la vez)

Una pantalla para meter toda una compra de una sola vez.

- Se agregan artículos buscando o con la cámara. Si ya está en la lista, escanearlo otra
  vez suma 1.
- Cada renglón tiene cantidad, el lugar donde se guarda (el de siempre ya viene puesto) y
  costo, que solo el administrador ve y es opcional.
- **Guardar** crea todas las entradas juntas: o entran todas o ninguna. Quedan en el
  historial con el mismo motivo ("Compra" o lo que escriban) y el nombre de quien la metió.
- No se puede salir por error: si hay renglones, pregunta antes de cerrar.
- Lo que sale y regresa también puede llegar aquí, como mobiliario nuevo.

API: `POST inventory/movements/batch` con hasta 200 renglones en una transacción.

## 3. Modo conteo

Para contar el almacén con el celular y corregir todo al final.

1. Se escoge qué contar: todo, una categoría, un lugar o solo "Por contar".
2. Se cuenta escaneando, buscando o recorriendo la lista. A cada artículo se le pone cuánto
   hay. Escanear el mismo código varias veces va sumando de 1 en 1.
3. Se muestra el avance, por ejemplo "38 de 120 contados".
4. Al terminar aparece el **resumen**: solo lo que no cuadra, con el sistema, lo contado y
   la diferencia. Lo que cuadra solo se cuenta.
5. **Guardar** corrige todo junto, con el motivo "Conteo". Lo contado deja de estar
   "Por contar", aunque haya cuadrado.

- De lo que sale y regresa se cuenta solo lo que está en el almacén; lo que está fuera no
  se toca.
- El conteo a medias se guarda en ese celular, así que si se cierra la app se sigue después.
- Si mientras se cuenta alguien vende o mete algo, el resumen avisa y corrige con la
  diferencia que hubo, no encima de la venta.

API: `POST inventory/counts` con los renglones contados (hasta 2000), en una transacción.

## 4. Avisos en el celular

Un mensaje en la mañana, en la misma ventana que el de la agenda, y solo si hay algo:

> Inventario hoy: regresan 2 rentas (Boda Pérez, XV Ana) · 1 vencida (Juan, 3 días) ·
> salen 1 por entregar · 6 artículos por acabarse.

- Al tocarlo abre Inventario en "Fuera" o en "Por surtir", según lo más urgente.
- Se manda una vez al día, con el mismo control que ya evita repetir los de la agenda.
- Sin dinero en el mensaje.

## Sin migración

Todo se calcula con lo que ya existe: `minStock`, movimientos, préstamos y `needsCount`. Si
la pregunta 1 se responde que sí, solo se agrega una columna.

## Fuera de alcance

- Órdenes de compra, proveedores, precios de proveedor y recibir parcial.
- Contar por número de serie.
- Avisos por correo.
- Aviso en el momento en que algo se acaba. Basta el de la mañana; si no, serían muchos
  mensajes en un día de ventas.

## Preguntas para Alexis

1. **¿Cuánto sugiere comprar?** Recomiendo el doble del aviso, sin capturar nada nuevo. La
   otra opción es agregar al artículo "Cuántos quiero tener" y sugerir hasta ahí: es más
   preciso, pero es un campo más que llenar.
2. **Lo que no se contó, ¿se toca?** Recomiendo que no: solo se corrige lo que se contó.
   La otra opción es que, al contar "todo", lo no contado quede en 0. Es lo que hacen
   sistemas grandes, pero un olvido borra existencias.
3. **¿Quién recibe el aviso de inventario?** Recomiendo que todo el equipo, porque los
   empleados entregan y reciben rentas, y el mensaje no lleva dinero. La otra opción es
   que solo lo reciban los administradores.
