# Inventario · Fase 5 — ¿Cuántos tengo libres ese día?

Diseño para revisar antes de programar. Solo El Negocio OS y solo para lo que **sale y
regresa** (mobiliario, trajes, equipo). Lo que se vende no cambia.

## Qué resuelve

Hoy el inventario sabe cuántas sillas hay **ahora**. Pero quien renta pregunta por una
fecha: "me piden 80 sillas para el sábado 14, ¿me alcanzan?". Con la fase 4 cada renta ya
guarda cuándo sale y cuándo regresa, así que se puede contestar sin capturar nada más.

## Cómo se calcula

Para un artículo y un día:

```
libres ese día = lo que es mío en total − lo que ese día está ocupado
```

Un día está ocupado por cada renta que no ha cerrado y que cubre ese día:

| Renta | Ocupa desde | Hasta |
|---|---|---|
| Por entregar | el día que sale | el día que regresa |
| Ya salió | el día que salió | el día que regresa (lo que falta por regresar) |
| Sin fecha de regreso | el día que sale | sin fin, hasta que regrese |

Para una renta de varios días (sale el 14, regresa el 16), lo libre es **el día con menos
libres** de ese rango.

Las cotizaciones no ocupan nada: no son confirmadas.

## Dónde se ve

### 1. En la nota, al capturar la renta

Junto a cada concepto que sale y regresa, con las fechas ya puestas:

```
PRUEBA Silla plegable               80 × $15
🟢 Libres del 14 al 15: 120 de 153
```

o, si no alcanza:

```
🟠 Del 14 al 15 solo quedan 62 libres de 153.
   Ya tienen sillas: Boda Pérez (NV-0071) 60, XV Ana (NV-0073) 31
```

### 2. En el artículo (lo que sale y regresa)

Una sección nueva **"Libres los próximos días"**, debajo de "Quién lo tiene":

```
Libres los próximos días
 hoy  mié  jue  vie  sáb  dom  lun
 140  140  140   93   62   93  153     [Otra fecha]
```

Tocar un día muestra quién las tiene ese día. "Otra fecha" pregunta un día y contesta.

### 3. En la agenda

En un evento con nota ligada, si a la nota no le alcanza para ese día:

```
⚠ Ese día faltan 18 sillas. Ver quién más las tiene →
```

No cambia nada más de la agenda: sigue sin llevar artículos.

## Preguntas antes de programar

1. **Apartar de más a futuro.** Una nota para el sábado pide 80 sillas y ese día solo
   quedan 62 libres. ¿Se deja guardar?
   - **Recomiendo:** sí, con el aviso en naranja. Un negocio chico a veces consigue
     sillas prestadas o sabe que otra renta se va a cancelar. El día que salen, la regla de
     siempre sigue: no sale lo que no hay. (Lo que sale **hoy** ya se frena desde la
     fase 4.)
2. **El día que regresan.** Una renta regresa el domingo: ¿esas sillas cuentan libres el
   domingo?
   - **Recomiendo:** no, el día que regresan cuentan como ocupadas. Muchas veces regresan
     tarde o sucias; es más seguro.
3. **Lo vencido.** Unas sillas debían regresar el martes y no han regresado.
   - **Recomiendo:** siguen ocupadas hasta que se registre el regreso, y el aviso lo dice
     ("3 no han regresado de Juan, venció el mar 9"). Así el número nunca promete sillas
     que no están.

## Lo que cambia por dentro

- Sin tablas nuevas: se calcula de las rentas (`loans_inv`) que ya guardan salida y regreso.
- Consulta nueva: libres por artículo para un rango de fechas, con quién las ocupa. Puede
  ignorar una nota (la que se está editando) para no contarse a sí misma.
- Reglas en funciones sin base de datos, con pruebas (rangos, sin fecha, vencidos, día de
  regreso).

## Fuera de esta fase

- Reservar o cobrar anticipos desde la agenda.
- Choques en lo que se vende (no aplica: se descuenta al vender).
- Por surtir, modo conteo y avisos en el celular → fase 3.
