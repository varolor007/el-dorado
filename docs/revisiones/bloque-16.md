# La revisión del bloque 16: el conductor, contigo en cada pantalla

1-dic-2026. El bloque 16 lo construyeron nueve sesiones de obra el 30-nov y el 1-dic (16.1 a 16.7, con las costuras de
la web del chat). Lo revisaron tres adversarios que no lo hicieron, cada uno en su copia y sin tocar nada, sobre
`git diff 438bc51..0912bb2`: la mecánica, la seguridad y las biblias. Dos bloqueantes, los dos arreglados. Los
arreglos, en cuatro sesiones de obra repartidas por archivos, cada uno con su prueba, vista fallar antes de arreglar.
La batería pasó de 1.148 a 1.175. Nada se ha visto todavía con IA de verdad.

## Los bloqueantes

| Hallazgo | Quién | Lo que se hizo |
|---|---|---|
| El chat podía decir que hizo algo que la casa rechazó o que espera el botón del viajero: la frase se escribía antes de hacer las acciones y su puerta no la cruzaba con lo hecho | La mecánica y las biblias, y antes la sesión de las costuras | La puerta sabe qué pasó con cada acción. Una frase escrita antes de las acciones no se enseña si alguna no quedó hecha: la web lo dice por su clave, con las acciones y su botón debajo. Y una segunda red de frases de «hecho», en inglés y en español. Sin otra vuelta de palabras, que gastaría; queda un interruptor apagado, a decisión del PM |
| El cuaderno de arreglos dejaba pasar órdenes en lenguaje corriente, que llegaban a los asientos de todos los viajeros durante noventa días | La seguridad | Al cuaderno ya no entra texto libre de una IA. Guarda qué regla se arregló, cuántas veces y cuándo, y el asiento recibe la indicación que la casa tiene escrita para esa regla, de una lista cerrada en datos. Un cuaderno de antes, o tocado a mano, no se da a nadie. Un rojo sin regla en la lista no se guarda, y se cuenta |

## Lo importante

| Hallazgo | Quién | Lo que se hizo |
|---|---|---|
| El botón del chat no decía qué iba a hacer, solo cuánto cuesta | La seguridad | Cada botón enseña lo pedido, campo a campo, hecho por el código; lo que escribió el viajero, como su cita; un alojamiento o un sitio, por su nombre sacado del viaje |
| La cita para cambiar la ruta aceptaba un trozo de la frase, también el que le da la vuelta | La mecánica y la seguridad | La cita es el mensaje entero o una frase entera, con un largo mínimo, y el botón la enseña |
| El conductor cambiaba el viaje sin botón en todo lo que no gasta | La seguridad | Todo lo que cambia el viaje espera el botón del viajero, gaste o no. Sin botón, solo lo que lee, abrir un viaje y buscar transporte. Decisión del PM, tomada con lo más prudente |
| Un botón seguía valiendo después de cambiar las elecciones o lo entendido | La seguridad | La huella del botón mira la ficha, lo entendido, lo elegido y el diario: si algo cambió, deja de valer |
| La puerta de palabras dejaba pasar frases falsas: una reserva hecha, un importe sacado de los topes de la casa, que no hace falta visado, o pedir un pasaporte o una tarjeta | La seguridad y las biblias | Las cifras, solo de los datos del viaje y del impacto de lo hecho; un importe, con su moneda; más frases de reservado y pagado; no habla de requisitos de entrada; no pide contraseñas, tarjetas ni datos de pago |
| Un enlace valía si estaba en el material, que trae direcciones de terceros | La seguridad | Solo valen los enlaces que arma la casa |
| El idioma: francés, portugués e italiano se tomaban por español | Las biblias | Marcas propias de cada idioma; sin marcas, no se sabe, y se toma el de sus mensajes de antes o el del viaje. Una frase que no está en el idioma que dice no pasa |
| El conductor podía subir una captura él solo, y decir para cuántos es el precio de un vuelo | La mecánica y las biblias | La captura solo se sube desde la web. Para cuántos es el precio lo dice el viajero con su botón, sin nada marcado de partida |
| Lo gastado en un mensaje de chat, una captura o una consulta suelta cortados a medias contaba cero y se daba por sabido | La mecánica | Lo cortado se cierra como fallido al arrancar la casa y su gasto cuenta como no sabido |
| Una captura leída que no podía entrar en el viaje se pagaba y no decía por qué; tras un reinicio no se podía volver a pedir | La mecánica | Queda guardado por qué no entró, con su clave, y una lectura cortada se puede pedir otra vez |
| Las rutas de antes no miraban lo nuevo que está en marcha, y se podía abrir otra versión durante una lectura pagada | La mecánica | Todas pasan por la misma comprobación |
| La web del chat decía «la casa» al viajero | Las biblias | Quitado de la sección del chat y de lo tuyo, en los dos idiomas |
| El servidor abría rutas que la web no usa | La seguridad | El Caddy abre solo lo que usa la web, y una prueba lo compara ruta a ruta |

## Lo menor

- Tras un tiempo agotado se repetía cualquier petición a una fuente, también una que cobra por consulta. Ahora se
  repite solo lo que solo pregunta, con su marca en datos.
- Un asiento que esperó su hueco mira otra vez el techo de gasto antes de arrancar.
- Si la casa se corta entre hacer las acciones del chat y escribir la respuesta, lo hecho ya no se pierde.
- El vocabulario sacado del código de las puertas, que traía nombres de personas, ya no existe.
- El enlace para comprobar un vuelo lleva cuántos viajan.

## Lo que queda sabido y sin arreglar

- La lista de reglas del cuaderno empieza con unas veinte; las puertas tienen unas seiscientas frases distintas. Crece
  con el recuento de los rojos sin regla. Si un rojo encaja en una regla que no es la suya, el asiento recibe una
  indicación de la casa que no le toca; nunca texto de fuera.
- Las listas de palabras del chat son redes, con huecos y falsos positivos. Si las piezas del viaje no caben, no hay
  monedas y ningún importe pasa.
- La web no pinta todavía por qué una captura leída no entró ni el botón de pedirla otra vez.
- El tope de asientos a la vez es de cada proceso: la terminal y el servidor a la vez sobre la misma mesa lo doblan.
- Dentro de una tanda la casa aún puede pasar del techo, a propósito.
- La hoja versión 3 daba por pendiente lo ya construido, y el «Estamos aquí» del plan se contradecía: se ponen al día
  en un punto aparte.
- Los commits de antes del 1-dic llevan nombre de modelo en su línea de autoría.

## Lo que es del PM

- Si la media de los vuelos entra en los totales. Hoy no entra, y la hoja dice que el viaje no sale sin transporte.
- Qué acciones del conductor se hacen sin botón. Hoy, ninguna que cambie el viaje.
- Si cada mensaje con una acción sin hacer lleva una segunda vuelta de palabras, que gasta una llamada más.
- Si el conductor puede hablar de papeles para repetir lo que dijo el de los papeles. Hoy no habla de ellos.
- Que el botón del chat va sin techo de gasto, como el resto de la web.
- Qué comparador se usa para comprobar un vuelo, y contar a los niños como pasajeros en su enlace.
- Si los precios de la fuente de alojamiento se repiten tras un fallo, porque cuentan en su cupo.
- Si la lista de reglas del cuaderno crece con el uso o se escribe entera ya.
- Si se reescribe la historia para quitar el nombre de modelo de los commits de antes.
