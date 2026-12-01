# La revisión del bloque 15: los viajes de varias bases, y compartir un viaje

1-dic-2026. El bloque 15 lo construyeron diez sesiones de obra el 1-dic (15.1 a 15.8), y compartir un viaje (11.5), una
más. Los revisaron cuatro adversarios que no los hicieron, cada uno en su copia y sin tocar nada: la mecánica, la
seguridad y las biblias sobre las varias bases (`git diff cbc3b42..b443708`, sin los motores sueltos), y uno de
seguridad sobre compartir un viaje (`11924a8`), que es la primera ruta de un viaje que se abre sin sesión. Un
bloqueante, arreglado. Los arreglos, en seis sesiones de obra repartidas por archivos, cada uno con su prueba, vista
fallar antes de arreglar. La batería pasó de 1.378 a 1.427. Nada se ha visto todavía con IA de verdad.

## El bloqueante

| Hallazgo | Quién | Lo que se hizo |
|---|---|---|
| Quien abre un viaje compartido de varias bases podía no ver los mismos días que el dueño: a la foto le faltaba lo que tarda cada traslado y de qué base es cada parada, y repartía por su cuenta. Con el viaje de prueba no se notaba; con más sitios en una base, el día 4 del dueño llevaba cuatro paradas y el compartido, dos | Las biblias | La foto lleva lo que tarda cada traslado y de qué base es cada parada y cada alojamiento, dato a dato. Una prueba con más sitios en una base comprueba que el compartido reparte como el dueño con los tres ritmos, aunque sin eso el reparto sea otro |

## Lo importante

| Hallazgo | Quién | Lo que se hizo |
|---|---|---|
| Al cambiar la ruta, los sitios de cada base seguían siendo los de la ruta vieja: los días de una base nueva visitaban lo de una base que ya no existía, y la puerta pasaba | La mecánica | Los sitios por base guardan con qué bases se trajeron, y se vuelven a pedir si la ruta cambió. La base que no se movió conserva los suyos sin pedirlos otra vez |
| Un alojamiento tuyo pasaba a otra ciudad cuando la ruta se daba la vuelta, porque las bases se numeran por su orden: entraba a más de 60 km con su puerta en verde | La seguridad | De cada tuyo se mira dónde está el hotel: va a la base que le toca, o se queda fuera, y se dice. Lo que no cumple se vuelve a mirar con la base en la que entra |
| Tu vuelo de solo ida se perdía en el siguiente cambio que vuelve a buscar | La mecánica | Se hereda si cae el día de llegar o el de volver y casa con esa punta de la ruta de ahora; si no, no entra y se dice |
| Tu vuelo de ida, puesto sobre una ida y vuelta, dejaba el viaje sin billete de volver, y el total bajaba sin decirlo | La mecánica | La otra punta va con su ida vista. Si no hay ninguna, su media entra como cuenta, con un aviso, y la tabla lo dice al que cruza y al que explica |
| Los traslados sumaban distinto en el presupuesto (lo que se sabe) que en la manera, la tabla, el cierre y la web (todo o nada) | La mecánica y las biblias | Una sola regla, en una sola función que usan todos: los traslados que se saben suman, y junto a cada total se dice cuáles faltan. Decisión del PM, tomada con lo más prudente |
| No había tope de bases: hasta 45, y cada base multiplica lo que se pide a las fuentes, una de pago; el techo del viajero solo cuenta la IA | La seguridad | Seis bases como mucho, en datos: con más, la puerta 3 devuelve la ruta para que quite bases, y lo dice su contrato. La pantalla de empezar avisa de que varios sitios piden más búsquedas. El número es del PM |
| La media de los vuelos entraba en el total cuando un traslado va en avión, y en llegar y volver no | Las biblias | La media va en su campo y nunca como precio: no suma en ningún total, igual que en llegar y volver, y ese traslado sale entre los que no están sumados. La web la dice como cuenta. Decisión del PM, tomada con lo más prudente |
| El ferri que llega después de la tabla entraba en el traslado pero no en la manera: el día decía ferri y las cuentas, «sin modo sabido» | Las biblias | Donde una manera no tenía ningún modo sabido, el ferri con su página pasa a ser su modo, igual en todas las maneras, así que no cambia cuál gana; su precio suma, y un aviso lo dice. El total de cada manera es siempre la suma de sus partes |
| El conductor no sabe de bases: pedirle otro alojamiento hablando buscaba en todas, y gastaba | Las biblias | El conductor ve las bases del viaje, y su contrato dice que tiene que saber de cuál habla el viajero o preguntarlo. Buscar otro alojamiento y añadir uno tuyo llevan su base, y solo se busca en ella; sin base no se lanza nada, y el conductor recibe las bases para preguntar. Buscar en todas, solo con las palabras del viajero y su botón, que lo dice |
| El viaje compartido de varias bases no aplicaba el alojamiento ni el billete que eligió el dueño, y enseñaba menos cuentas de las que dice | Las biblias | El compartido usa la misma cuenta que el viaje del dueño, con lo que eligió. Enseña cada traslado con sus modos, el billete de volver como el de llegar, el parte a parte de cada manera y, junto a cada total, lo que no suma. El presupuesto entero y «Allí» no salen: se escriben con los gustos del dueño |
| Un traslado no se veía con su enlace en su día, y la hoja dice que se enseña con su enlace; el coche y el transporte no llevaban ninguno | Las biblias | La casa arma el enlace del trayecto en Google Maps para el coche y el transporte público. El traslado se ve con sus modos y sus enlaces en su día, en dónde dormir y en las cuentas, con la nota de que no se reserva |
| Con el tope de toda la casa se podían dejar sin servicio todos los enlaces compartidos un cuarto de hora, abriendo muchas veces un enlace propio | La seguridad de compartir | El tope de la casa cuenta solo los fallos, y un secreto que abre se sirve siempre |

## Lo menor

| Hallazgo | Quién | Lo que se hizo |
|---|---|---|
| Una captura de un vuelo sin código de aeropuerto dejaba una punta vacía, y cerrar pedía a la fuente con ella | La seguridad | Lleva el aeropuerto que la casa conoce para esa punta, o no entra. Cerrar nunca pide con un aeropuerto vacío |
| El nombre de una base dejaba pasar un dominio, un teléfono, un correo y marcas de dirección del texto, y ahora lo ve el viajero | La seguridad | Pasa además el control de los nombres de fuera, en la puerta 3 |
| Si la fuente de alojamiento fallaba a mitad, al volver se buscaban otra vez todas las bases | La mecánica | Cada base se guarda al acabarla |
| Una prueba vieja se relajó al juntar. Al endurecerla salió un fallo de verdad: una base sin cama se enseñaba como «la casa se rompió» | La mecánica | La prueba mira el rojo y lo que ve la web. La base sin cama se dice con su nombre y ofrece cambiar lo pedido |
| Si la fuente de vuelos no contesta, el viaje solo decía «no se sabe» | La mecánica | El viaje lleva un aviso que lo dice, y la tabla se lo dice al que cruza |
| Una petición sin cliente se saltaba el freno de los enlaces compartidos | La seguridad de compartir | Sin cliente cuenta como uno más, con el mismo freno |
| La foto del viaje compartido copiaba datos sin mirar su tipo | La seguridad de compartir | Cada dato pasa por su control, texto o número, sin excepción. Una prueba cambia más de trescientos por un objeto con una marca y comprueba que no sale |
| El secreto del enlace se quedaba en la dirección de la página | La seguridad de compartir | La página lo guarda en la memoria de la pestaña y lo quita de la dirección; recargar sigue abriendo |
| El día del traslado decía siempre «medio día menos», aunque con lo medido pierde lo que tarda | Las biblias | Dice lo que tarda el traslado, con la regla con que reparte la casa, y medio día si no se sabe |
| Al reservar, las líneas no sumaban el total, porque los traslados iban sin línea | Las biblias | Una línea para cambiar de sitio, con la nota de que no se reserva |
| En «Allí», la punta de volver salía con el sentido de la ida; el ferri se llamaba de dos maneras; y en el mapa, el rótulo de una base quedaba bajo las chinchetas | Las biblias | Cada punta, en su sentido; una sola palabra; y el rótulo, con fondo y su punto pegado |
| Las dos palancas nuevas no se habían visto en la web, y el caso grabado no las llevaba | Las biblias | Vistas con el caso grabado, que ya las lleva: salen como las demás, con lo que no cuentan dicho aparte |
| Números que el PM no ha firmado decían «del PM» en su comentario | Las biblias | Dicen que son de partida, a su vista |

## Lo sabido, sin arreglar

- El navegador de quien abre un enlace compartido guarda en su historial la primera visita con el enlace entero, antes
  de que la página pueda quitarlo. Solo lo ve quien usa ese mismo navegador.
- Un fallo de la fuente de vuelos no se vuelve a intentar, igual que en un viaje de una base.
- Con la web en inglés, lo que gana y pierde cada manera y el porqué de cada parada salen en el idioma del viajero. Es
  de antes del bloque.
- La línea de un traslado en el mapa es recta, de base a base.
- Las dos palancas nuevas solo se ven cuando ahorran: una palanca de la que no se sabe lo que ahorra no llega al viaje.
- El día del traslado reparte con lo que se midió antes de que llegara el ferri, y puede decir un tiempo mayor que el
  del ferri.
- Un alojamiento tuyo pedido por el chat sin decir la base no se lanza: el conductor pregunta. En la web eliges la
  base, y de partida va la más cercana a donde está.
- La web no nombra todavía la base que se queda sin cama; lo dice la frase del conductor.

## Lo que es del PM

- Si la media de los vuelos suma en algún total (hoy, en ninguno).
- Que los traslados sumen lo que se sabe, y no todo o nada.
- El coche, que casi siempre es el modo más rápido: no lleva precio, y su tiempo fija cuánto día queda en un traslado,
  aunque el viajero no haya dicho que alquila.
- Medio día son 240 minutos; y si el día del traslado pierde medio día o lo que tarda.
- Seis bases como mucho.
- Si se puede buscar en todas las bases a la vez por el chat, y si uno tuyo pedido por el chat sin base va a la más
  cercana.
- La regla de la tercera manera, y que con varias bases no se muevan las fechas ni las noches.
- Si una ida y vuelta al mismo aeropuerto gana solo por precio.
- El reparto de los diez mirados, y si un viaje de una base, que mira a cinco, pasa a dos.
- Los 30 km alrededor de una base (60 como mucho), los 30 km de uno tuyo y los 90 minutos de una parada movida.
- Compartir: los 30 días, si salen las frases de la IA, si sale de dónde sale el vuelo, qué cuentas se ven, y las 600
  aperturas por cliente.
- «Unos 11 dólares» para un viaje de cinco bases vale sin las capas; con ellas, algo más. Se mide en el ensayo.
