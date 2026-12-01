# La revisión del bloque 17: los motores sueltos

1-dic-2026. El bloque 17 lo construyeron cinco sesiones de obra el 1-dic (17.1 a 17.4, y la que juntó el motor del
alojamiento con el de las actividades). Lo revisaron tres adversarios que no lo hicieron, cada uno en su copia y sin
tocar nada, sobre `git diff 627ac92..87f5319`: la mecánica, la seguridad y las biblias. Ningún bloqueante. Los
arreglos, en tres sesiones de obra repartidas por archivos (la casa de los motores, su web y el conductor), cada uno
con su prueba, vista fallar antes de arreglar. La batería pasó de 1.215 a 1.333. Nada se ha visto todavía con IA de
verdad.

## Lo importante

| Hallazgo | Quién | Lo que se hizo |
|---|---|---|
| Con un techo de gasto puesto, las tandas a la vez lo pasaban de largo: el techo solo se miraba antes de lanzar, y nada cortaba a las que ya trabajaban. Con un techo de 0,06 dólares, una consulta acababa lista con 0,20 gastados | La mecánica | Una consulta hace como un viaje: cuenta lo que llevan los que trabajan, los corta a todos al llegar al techo y se para diciendo que fue por el techo |
| Un puesto que no arrancaba por el techo quedaba como una llamada de cero dólares: bajaba la media de lo que costaría, y la consulta acababa lista con una parte sin mirar y sin decirlo | La mecánica | El que no arranca se quita y la consulta se para por el techo, no da un resultado a medias. La media de una llamada sale solo de las que entregaron |
| La caja del sitio no tenía tope: se podía pedir el mundo entero, que son miles de peticiones a los datos abiertos por consulta, antes de lanzar a nadie. También en un viaje | La seguridad | Tope en los tres motores y en lo entendido de un viaje, por cuántos trozos pediría a los datos abiertos: 500, en datos. El país más grande pide unos 315; el mundo, 2.701. El número es del PM |
| Lo que dice el botón que costaría no era ni lo típico ni lo más: contaba una llamada por puesto, y puede haber otra llamada y dos vueltas | La seguridad y las biblias | La casa da dos números por motor: lo que suele costar y lo más que puede costar, con la otra llamada y las vueltas. Antes del botón se ven los dos: «Suele costar unos» y, al lado, «Como mucho unos, si tiene que volver a pedir» |
| Para pedir «solo dónde dormir» hablando, el conductor tenía que poner él las coordenadas del sitio, de memoria y sin fuente | Las biblias | El conductor solo da el nombre del sitio. El botón del chat lo busca con el buscador de lugares, enseña hasta cinco, y el viajero elige; lo que llega a la casa es el sitio que confirma. Sin ninguno, se dice y no hay botón |
| El conductor no podía pedir «solo qué ver» para un sitio nuevo: sin un viaje detrás, dejaba un botón que fallaba al pulsarlo | Las biblias | Pide un viaje tuyo o el nombre de un sitio, igual en los tres motores. Con un viaje, el sitio sale del viaje |
| La espera de una consulta no tenía nada que mirar, y el PM pidió que siempre lo hubiera | Las biblias | En «solo qué ver», el carrusel de sitios de un viaje, con sus fotos y sus curiosidades, sin IA; si falla, la consulta sigue sin él. En los tres motores, la espera dice qué paso va y cuántas llamadas lleva de cuántas como mucho. En los papeles y en dónde dormir no hay carrusel: habría que traer sitios solo para eso, y es del PM |
| «Hacer el viaje entero con esto», desde una búsqueda con gustos, nunca pasaba lo mirado, aunque decía que no se pagaba otra vez | La mecánica | Los gustos ya no cuentan para pasar lo mirado: solo se reusa a quien vuelve a salir finalista en el viaje y pasó sus puertas. Los gustos no se pueden llevar al viaje, porque un gusto de un viaje lleva las palabras del viajero y una búsqueda solo tiene casillas: el botón dice que se marcan otra vez dentro del viaje. Decisión del PM, tomada con lo más prudente |
| La hoja se quedó atrás con el bloque: decía que los motores no tenían pantalla; y el plan y la memoria llevaban frases de antes | Las biblias | Se ponen al día en una pasada aparte, detrás de los arreglos |

## Lo menor

| Hallazgo | Quién | Lo que se hizo |
|---|---|---|
| El nombre del sitio se miraba menos que en un viaje, y en «solo qué ver» llega a lo que leen los asientos | La seguridad | El mismo control de un viaje: sin direcciones, llaves ni ángulos, y ochenta letras como mucho |
| Lo que buscas, pedido por el conductor, era texto libre suyo que llegaba al del día a día | La seguridad | Solo los toques de la lista cerrada, como en un viaje |
| Un botón de «solo qué ver» nacido de un viaje seguía valiendo si ese viaje cambiaba | La seguridad | Lleva la huella del viaje, como los demás botones |
| La lista de consultas recalculaba el gasto de toda la cuenta una vez por asiento, cada pocos segundos | La seguridad | Una vez por petición |
| Si un lanzamiento se rompía, la consulta soltaba la cuenta con las otras tandas aún gastando | La mecánica | Espera a todas antes de soltar |
| Las entradas de «solo qué ver» pasaban a un viaje en otra moneda | La mecánica | Se compara la moneda |
| Con los cien precios ya pedidos, la búsqueda seguía ensanchando sin poder pedir más | La mecánica | Deja de ensanchar, y lo dice |
| Al abrir el viaje entero desde «solo qué ver», la web usaba su idioma de ahora y no el de la consulta, y las entradas no pasaban | La mecánica | Va en el idioma de la consulta |
| El tope de consultas es de 24 horas corridas y el texto decía «mañana» | La mecánica | Dice lo que es, y que es de cada motor |
| Seis claves de la casa sin frase en la web | La mecánica | Cada una con su frase, en los dos idiomas, y una prueba que compara las dos listas |
| Una parada no decía por qué, y pedirla otra vez se paraba igual | Las biblias | La casa manda una clave de una lista cerrada (la moneda no se ofrece, una fuente no contesta, un asiento no entregó y otras seis), nunca el texto de un rojo. La web le pone a cada una su frase, que dice qué pasó y qué puedes hacer |
| Dos alojamientos con precio desaparecían sin decir por qué | Las biblias | La casa dice cuántos tienen precio y no se miraron, y por qué. La web lo enseña debajo de lo que se quedó fuera |
| Textos viejos en la lista que lee el conductor: motores «por construir», consultas solo de papeles | Las biblias | Al día. Y el tope de las actividades, en datos, como los otros |
| En el alojamiento no se veía el pasaporte, la moneda ni los gustos pedidos; en el panel sin viajes, el aviso salía debajo de las consultas | Las biblias | Se ven, y el aviso va con los viajes |

## Lo sabido, sin arreglar

- Un lanzador que no va diciendo lo que gasta no se puede cortar a medias: las tandas que arrancan juntas acaban, como
  pasa dentro de una tanda en un viaje.
- Un destino cuya caja cruza el meridiano 180 se queda sin sitios: la cuenta de los trozos ya lo trataba así antes.
- La pantalla de «solo qué ver» manda solo toques, pero su ruta acepta todavía texto libre en lo que buscas si lo
  manda el propio viajero.
- En el botón del chat, una lista vacía sale sin valor.
- Las curiosidades del carrusel salen en el idioma que dé la fuente; con el caso inventado, en inglés.

## Lo que es del PM

- Si el tope de diez consultas al día es por motor, como está (caben treinta por cuenta), o por cuenta.
- Qué número enseña el botón antes de gastar, de los dos que da la casa.
- Si la espera de «solo los papeles» y de «solo dónde dormir» lleva carrusel: habría que traer sitios solo para eso.
- Si los gustos del alojamiento cuentan para pasar lo mirado a un viaje (hoy, no).
- Que de «solo qué ver» pasen al viaje solo las entradas miradas, y qué ver se elija otra vez, pagando de nuevo al del
  día a día.
- Que el nombre del sitio no cuente para decir que dos peticiones son la misma: cuenta el país y el centro a menos de
  1 km.
- Si el conductor puede pedir lo que buscas con las palabras del viajero, como su cita, o solo de la lista.
- Los números de partida: diez consultas al día, dos días de validez el alojamiento y siete las actividades, cien
  precios, cinco miradas, la caja de 60 km del alojamiento y los 500 trozos de un sitio.
