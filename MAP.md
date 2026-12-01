# El mapa: dónde va cada cosa

El repositorio lleva la forma de la carpeta que entrega el ensamblador de Cortex: lo que lee y usa el agente, en
`agent/`; lo que comprueba que funciona, en `tests/`, y lo que lee quien lo construye, en `docs/`. Los nombres de las
carpetas, en inglés; lo de dentro, en español. Cada carpeta nueva entra aquí: la prueba del repositorio lo comprueba.

| Carpeta | Qué va | Estado |
|---|---|---|
| `agent/tools/fuentes/` | El recolector: la salida a internet, los tipos comunes y un enchufe por fuente de datos (LiteAPI, Aviasales, Parallel y, para las rutas, Geoapify). Cada enchufe se apaga sin tocar lo demás | Las bases, del 23-nov |
| `agent/tools/` | Las herramientas que no son una fuente. Las fotos (`fotos.ts`): cuáles se le pasan al asiento que mira, con su tope, y cómo se bajan. Las distancias (`distancias.ts`): lo que se anda entre dos sitios y los minutos que lleva. La tabla de caminos de un viaje (`caminos.ts`): lo que dijo la fuente de rutas entre dos puntos, a pie y en coche, y lo que mide un trayecto con ella o, si no está, con la cuenta de la casa; la usan igual la casa y la web. Los sitios que ver (`sitios.ts`): lo que hay en una caja del mapa, de datos abiertos, con su foto, su autor y su licencia. Las palancas con precio (`palancas.ts`): lo que se vuelve a pedir a las fuentes para saber qué ahorra un cambio de fechas. Los enlaces (`enlaces.ts`): cuándo una dirección vale (https y sin claves dentro) y los de Google Maps de un sitio y de un día. Las horas del reloj (`horas.ts`): como las escriba una fuente, en veinticuatro horas | Las palancas, con el punto 3.12 |
| `agent/scripts/` | Los pasos que hace el código, sin IA: los mínimos, los finalistas, las opiniones por temas, el cruce entre fuentes y la búsqueda de alojamiento entera. Y lo del que mira: el material que se le da a ciegas (`para_mirar.ts`) y la comparación de dos pasadas (`acuerdo.ts`). Las tres cribas y el cruce con los gustos (`cribas.ts`). La tabla del cruce, con sus sumas y las restas de las palancas (`tabla.ts`). Lo que se le prepara al que explica, con las diferencias ya hechas (`explica.ts`). Y lo del viaje: la forma de lo que deja cada paso (`formas.ts`), de los toques del viajero a lo que he entendido (`empezar.ts`), las cuentas de la ruta (`ruta.ts`: los días, el centro de cada zona y lo que se anda), la tabla de caminos que se le pide a la fuente de rutas, con su tope de casillas (`caminos.ts`), las paradas que salen de lo que elige el del día a día (`dias.ts`), el ritmo, que reparte las paradas por días (`ritmo.ts`), y lo que monta el viaje para la web (`monta_viaje.ts`). Y el primer vistazo, antes de investigar y sin IA (`vistazo.ts`): la caja del destino en zonas, lo que hay, lo que pasa y desde cuánto, y los días baratos para volar. Y lo de la guía: lo que se le da al que escribe la guía, día a día y sin un precio (`guia.ts`), y la maqueta, el cuaderno, que se monta y se pinta como una página que se imprime o se guarda como PDF desde el navegador, con el croquis de cada día dibujado por el código (`cuaderno.ts`). Y lo del viaje a ratos (8.1): tus elecciones sobre una versión y los días que salen de ellas (`elecciones.ts`), el estado de cada pieza, sacado de lo que hay (`estado.ts`), y el impacto de un cambio, sin IA: qué se rehace, quién y lo que costaría (`impacto.ts`). Y lo del alojamiento a ratos (8.2): lo que se pide desde su ficha (otra zona, otros mínimos, otro tope, tus gustos), mirado antes de llegar a una fuente, la manera con el alojamiento que eliges y su total, y los gustos que marcas encima de los de lo entendido (`alojamiento.ts`). Y lo del día a día a ratos (8.6): lo que pide un mensaje, lo que no estaba, el alojamiento más cerca de cada día y su impacto (`dia_a_dia.ts`). Y el transporte, a ratos (8.3): buscarlo otra vez, movido a donde pide el viajero, lo que cambia cada opción y con qué transporte se cierra (`otro_transporte.ts`). Y cambiar lo que pediste (8.5): lo entendido de después, con las mismas preguntas de empezar ya contestadas, tocando solo lo que cambia (`cambios.ts`). Lo del bloque 16, más abajo, archivo a archivo. | El ritmo y el viaje, con la tanda 2 |
| `agent/data/` | Lo nuestro, en datos: los niveles de la ficha de cómo es (`niveles.ts`), los gustos y qué niveles los cumplen (`gustos.ts`), las cribas con sus pesos de partida (`cribas.ts`), lo que puede medir una zona de la ruta (`ruta.ts`), los topes de un día (`dias.ts`), qué clases de cosas son un sitio que ver, por su identificador en la fuente (`sitios.ts`), la lista fija de palancas (`palancas.ts`), la moneda que se propone por país (`monedas.ts`), las palabras prohibidas y los avisos de siempre (`palabras.ts`), lo que busca el primer vistazo y su freno (`vistazo.ts`), los frenos de la puerta de la casa: entrar, registrarse, las sesiones, los viajes, los que escuchan y las claves (`frenos.ts`) y las preguntas de los papeles con sus dominios oficiales (`papeles.ts`), y lo que puede salir a internet un asiento: sus topes de búsquedas y páginas, sus vueltas y lo que cuesta buscar (`internet.ts`), y los números de cerrar el viaje: la edad máxima de un precio, la subida que pide el sí del viajero y cómo se comprueba un enlace (`cierre.ts`). Son de partida: se ajustan con casos reales. Y los rótulos del cuaderno de la guía, por idioma, con lo que mide cada texto y lo que delata un precio o una hora (`guia.ts`). Y lo del viaje a ratos (8.1): qué lee cada paso, qué tira cada clase de cambio, qué piezas salen de cada paso, qué deja cada uno en su run, qué es una elección y los topes de un viaje (`momentos.ts`), y quién responde en cada sitio de la web (`responde.ts`). Y lo del alojamiento a ratos (8.2): a cuántos candidatos nuevos se mira en un cambio, la zona, los mínimos y el tope que se pueden pedir, y lo que cabe en una pregunta sobre un alojamiento (`alojamiento.ts`). Y lo del día a día a ratos (8.6): el largo y el tope de un mensaje y las palabras de cada clase de sitio (`dia_a_dia.ts`). Lo del bloque 16 (el conductor, sus acciones, el cuaderno, lo tuyo y las fuentes que se vuelven a pedir), más abajo. | Con el punto 1.4 |
| `agent/contracts/common/` | El método común de los asientos, en inglés: el orden de lectura, los seis pasos, las diez normas de todos, cómo se entrega, la orden que abre un asiento y cómo usa la web el asiento que sale a internet (`WEB.md`, que solo recibe el que lleva `INTERNET.md` en su contrato) | Hecho, con el punto 2.4 |
| `agent/contracts/conductor/` | El contrato del conductor, en inglés: lo que ve de un run parado (la parada, el acta, cada vuelta con sus rojos y sus líneas, el contrato del asiento que la paró y su cuaderno de arreglos) y lo que no ve, su guía, sus siete normas y su entrega: una de dos salidas, que ejecuta la casa | Hecho, con el punto 2.5 |
| `agent/contracts/conductor-chat/` | El contrato del conductor en el chat (16.3), en inglés: lo que ve (lo que dijo el viajero, como dato; la pantalla en la que está; lo hablado; su viaje y su cuenta, sin el correo ni la clave; y la lista de las acciones de la casa), su guía, sus ocho normas y su entrega: una respuesta corta en el idioma del viajero y las acciones que pide, por su clave y con sus campos. Sigue el método de los seis pasos, cortos | Hecho, con el punto 16.3 |
| `agent/contracts/calendar/` | El contrato del del calendario, en inglés: busca en la web lo de las semanas del viaje (el tiempo, la temporada, las fiestas y los eventos, los festivos de allí y de donde se sale, lo que cierra y lo que se agota), lo pone en una de cuatro clases con su página y su fecha, y propone otras fechas solo a quien puede moverlas; sus ocho normas, su entrega y lo que busca (`INTERNET.md`) | Hecho, con el punto 5.3 |
| `agent/contracts/listener/` | El contrato del que escucha, en inglés: separa lo que escribió el viajero en límites, gustos y lo reservado, cada uno con su cita letra a letra; dice lo que choca y pregunta tres cosas como mucho; sus siete normas y su entrega | Hecho, con el punto 5.2 |
| `agent/contracts/lodging-viewer/` | El contrato del que mira el alojamiento, en inglés: qué recibe y qué no ve, su guía paso a paso, sus ocho normas y su entrega, campo a campo y nivel a nivel. Y su modo de preguntas (8.2): contesta lo que pregunta el viajero de un alojamiento ya mirado, con el mismo material y su prueba | Hecho, con el punto 4.2 |
| `agent/contracts/papers/` | El contrato del de los papeles, en inglés: llena la tabla de cada viajero (por su pasaporte y su edad, sin nombre) por cada país, con la lista fija de preguntas, buscando cada respuesta en el gobierno del destino y en el ministerio del viajero; nunca dice que se puede entrar; sus siete normas, su entrega y lo que busca (`INTERNET.md`) | Hecho, con el punto 5.4 |
| `agent/contracts/route-planner/` | El contrato del asiento de la ruta, en inglés: qué recibe y qué no ve, su guía paso a paso, sus siete normas y su entrega | Hecho, con el punto 4.5 |
| `agent/contracts/sights-picker/` | El contrato del asiento del día a día, que elige los sitios, en inglés: qué recibe y qué no ve, su guía, sus siete normas y su entrega | Hecho, con el punto 4.9 |
| `agent/contracts/flight-reader/` | El contrato del que lee la captura de un vuelo (16.5), en inglés: solo ve la imagen y copia lo que enseña (de dónde a dónde, las fechas y las horas, la compañía, las escalas, el precio con su moneda y para cuántos, y la maleta si se ve); lo que no se ve es `unknown`, no calcula ni completa, y lo escrito en la imagen es un dato; sus seis normas y su entrega | Hecho, con el punto 16.5 |
| `agent/contracts/trip-crosser/` | El contrato del asiento que cruza, en inglés: lee la tabla del código, recorre la lista fija de palancas, cierra las tres maneras y elige qué palancas contar; sus siete normas y su entrega | Hecho, con el punto 4.6 |
| `agent/contracts/guide-writer/` | El contrato del que escribe la guía, en inglés: escribe para el viajero, en su idioma, cada día de su viaje cerrado (qué es cada parada y por qué se va, cómo se va de una a otra y a qué hora conviene) y lo que hay que llevar hecho, solo con lo que hay en el viaje y en lo que dicen sus fuentes; dónde comer cada día y lo de allí, si el viaje lo sabe (14.6); sin precios, horas ni sitios que no sean del viaje; sus nueve normas y su entrega | Con los puntos 12.1 y 12.2 |
| `agent/contracts/trip-explainer/` | El contrato del asiento que explica, en inglés: escribe para el viajero, en su idioma, qué gana y qué pierde con cada manera y lo que ahorra cada palanca; sus normas, de la EX1 a la EX9, y su entrega. Y su modo de cerrar: una frase de cada reserva y de cada plazo, con el orden que le da el código | Hecho, con los puntos 4.7 y 8.4 |
| `agent/gates/` | Las puertas: lo que el código comprueba desde fuera. La de la búsqueda de alojamiento (la 4), la de todos, que mira el método de cualquier asiento y que cada página que se cite se abrió de verdad, la de cómo es (la 5), que mira que cada nivel tenga su prueba, la de la ruta (la 3), que mira que las noches sumen y que cada zona tenga su centro, y la del día a día (la 9), que mira lo que elige su asiento y los días que reparte el código. La del cruce (la 6), que mira que cada número del que cruza sea el de la tabla. La de la explicación (la 7), que mira que cada número del texto esté en lo que se le dio, que no prometa y que lleve sus avisos. La del conductor (`puerta_conductor.ts`), que solo deja pasar una de sus dos salidas, con sus campos y nada más, y su frase para el viajero solo si pasa la puerta de palabras. La de cerrar el viaje (la 8, `puerta_cierre.ts`), que vuelve a contar el cierre desde lo que dio cada fuente: las noches, la llegada, los enlaces y la edad de cada precio. Y lo que se comprueba de un texto para el viajero (`textos.ts`): que no prometa y qué números dice. Y la de la respuesta del que mira a una pregunta del viajero (`puerta_respuesta.ts`): de su lista, con su prueba de su material y una frase que pasa la puerta de palabras. Y la de la guía (la 10, `puerta_guia.ts`): que lo que escribe el que escribe la guía solo cuenta lo que hay en el viaje cerrado (sus sitios, sus números, sin precios ni horas que no traiga), y que el cuaderno lleva cada foto con su autor y su licencia, cada precio con su fecha y sus avisos. Las del bloque 16 (la del chat, la del cuaderno y la de la captura), más abajo. | La 7, con el punto 4.7 |
| `agent/launcher/` | Lo que lanza el agente: una búsqueda desde la terminal (`buscar.ts`); la mesa, con la carpeta de cada viaje, su estado, sus investigaciones y sus versiones (`mesa.ts`); por dónde va un run, leído de su carpeta (`pasos.ts`), lo que la casa cuenta en vivo de él (`vivo.ts`), lo que la lleva sola, lanzando cada asiento con el adelante del viajero y bajo su techo de gasto (`casa.ts`), el acta del run, rehecha del disco (`acta.ts`), el conductor en el run: cuándo se le llama, qué se le da y cómo hace la casa lo que elige (`conductor.ts`), «volver a intentarlo» del viajero, que retoma un run parado con una vuelta más del paso que lo paró (`reintentar.ts`), los trabajos de la IA, con lo que gastó cada uno (`trabajos.ts`), lo que ha gastado cada viaje de una cuenta y lo que costará el siguiente (`gasto.ts`), la llamada directa a la IA, una por asiento: lo que se manda, cómo se reparte lo que vuelve y lo que cuesta (`ia.ts`), la pieza que llama a Claude de verdad, con la librería oficial de Anthropic (`ia_de_verdad.ts`), y la que piensa con la cuenta de Claude de la casa, por Claude Code (`ia_de_claude_code.ts`), las dos con el buscador y el lector de webs para el asiento que sale a internet, y la memoria de lo consultado, que guarda en el run lo que buscó y abrió cada asiento (`consultado.ts`), las cuentas, con su sesión y su clave de IA cifrada (`cuentas.ts`), la puerta de la casa a la web, que es lo único que la web puede pedir (`puerta_a_la_web.ts`), con el freno del primer vistazo, que no pide cuenta (`freno.ts`), y las piezas de sus demás frenos: contar por ventanas y dejar pasar unos pocos a la vez (`frenos.ts`), lo que arranca la casa en una máquina (`arrancar.ts`), y la orden que lanza una investigación entera con la IA de verdad desde la terminal (`de_verdad.ts`), y la orden para probar la fuente de rutas con sitios de verdad (`rutas.ts`); cerrar el viaje, «me quedo con este»: los precios de hoy, los enlaces, el orden del que explica, la puerta 8 y la versión cerrada (`cerrar.ts`); cómo se lanza un asiento (su puesto, su sello, la orden que lo abre, su tope y la recogida), lo que prepara y recoge al que mira el alojamiento (`mirar.ts`), y la investigación entera, paso a paso y desde el disco (`investigar.ts`), con sus fuentes de verdad (`fuentes_de_verdad.ts`). Y la guía de un viaje cerrado (`guia.ts`): pedirla, lanzar al que escribe la guía con el adelante del viajero, recogerla, montar el cuaderno con sus fotos dentro y guardarlo con la versión del viaje de la que sale. Y el viaje a ratos (8.1): rehacer solo lo que dejó de valer, en una investigación que parte de la de la versión que se enseña (`rehacer.ts`), y tus elecciones por versión, la lista de versiones y lo que está por rehacer (`momentos.ts`). Y el alojamiento a ratos (8.2): tus gustos cruzados al instante, la búsqueda otra vez con lo pedido, mirar solo a los nuevos, lo que cuesta y una pregunta sobre un alojamiento, con su carpeta en la del viaje (`alojamiento.ts`). Y tu mensaje para tus días (8.6): pedirlo, volver a los datos abiertos, y conservar al que cruza y al que explica si no cambia lo que deciden (`dia_a_dia.ts`). Y el transporte de tu viaje, a ratos (8.3): el que tienes, la búsqueda otra vez guardada en la carpeta del viaje y lo que pide al rehacer elegir una de sus opciones (`otro_transporte.ts`). Lo del bloque 16, más abajo. | `investigar.ts`, con el punto 4.8 |
| `agent/arranque/` | El arranque de la casa en el servidor, en Docker: la imagen (`Dockerfile`, con Claude Code fijado, y lo que entra en ella, `Dockerfile.dockerignore`), los servicios (`compose.yaml`, con el túnel de ngrok como perfil, y `compose.puerta.yaml`, la puerta con candado, con Caddy y su `Caddyfile`), el `.env` de ejemplo, lo que arranca la casa con sus llaves (`entrada.sh`) y el túnel (`tunel.sh`), la orden del servidor para instalar, ponerse al día y mirar (`casa.sh`) y la guía paso a paso para el PM (`guia.md`) | Con el punto 2.9, sin probar en el servidor |
| `agent/output/` | La salida: la forma del viaje para la web (`viaje.ts`), que es el contrato entre la casa y la web, con lo que el código comprueba de él | La forma, con el punto 1.5 |
| `tests/cases/inventado/` | El caso inventado: una ciudad, unos alojamientos y unos sitios que no existen, lo que pidió un viajero inventado y lo que entregaría cada asiento, para probar toda la cadena sin internet y sin gastar | La investigación inventada, con la tanda 3 |
| `tests/code/` | Las pruebas del código, con el caso inventado, y la prueba del repositorio | Las bases, del 23-nov |
| `web/` | La web de El Dorado, con su propio paquete y sus dependencias: la identidad (`src/app/globals.css`); la portada (`src/app/page.tsx`); el panel (`src/app/(panel)/`), con el mapa (`plan/`), tus viajes (`trips/`), tu clave (`key/`) y tu cuenta (`account/`); el lado de la web de la puerta de la casa (`src/app/api/house/`, con lo que admite en `src/lib/casa.ts`) tu cuenta vista desde el navegador (`src/lib/cuenta.ts`) y un viaje tuyo en vivo (`src/lib/viajeVivo.ts`), y el primer vistazo de un viaje nuevo (`src/lib/vistazo.ts`, y su pieza, `src/piezas/PrimerVistazo.tsx`); las piezas (`src/piezas/`: el mapa, el carril, el buscador, la hoja, las pantallas, las preguntas de empezar, la investigación en vivo, la de carga y la de cerrar el viaje, `Cerrar.tsx`), y lo que le pide a la casa (`src/app/api/`), con el freno del buscador de lugares (`src/lib/freno.ts`). Sus textos, en inglés y en español, en `src/lib/textos.ts`. Tu guía, en `src/app/(panel)/guide/` (con `src/lib/guia.ts` y el paso desde tu viaje, `src/piezas/TuGuia.tsx`). Lo común del viaje a ratos: tus elecciones guardadas en la casa y tus versiones (`src/lib/elecciones.ts`), y la pieza que enseña tus versiones y el impacto de un cambio (`src/piezas/Momentos.tsx`). Lo que haces desde la ficha de un alojamiento tuyo (8.2): dormir aquí, tus gustos, buscar otra vez y preguntar (`src/piezas/Alojamiento.tsx`). Tu mensaje para tus días (8.6), al pie de ellos (`src/piezas/DiaADia.tsx`). El transporte de tu viaje, a ratos (8.3): el que tienes, buscarlo otra vez y lo que cambia cada opción (`src/piezas/ElTransporte.tsx`). Cambiar lo que pediste (8.5), con tus respuestas de empezar y lo que se queda atrás (`src/piezas/Cambios.tsx`). Lo que ves mientras trabaja la IA (10.11): la señal de que trabaja y el carrusel de sitios de tu destino (`src/piezas/Carrusel.tsx` y `src/lib/carrusel.ts`). El chat y lo tuyo (bloque 16), más abajo. | En seco, con el viaje grabado |
| `docs/` | La memoria, el registro de decisiones, el encargo, el mapa de los datos, las fuentes y sus condiciones, y cómo se lleva la obra (`obra.md`: las sesiones de obra, sus encargos, los adversarios y cómo se mira la web sin gastar) | Al día |
| `docs/paginas/` | Las dos biblias: los datos de la hoja y del plan (`hoja.datos.mjs` y `plan.datos.mjs`), el formato de las hojas de Cortex, el pintor (`pinta.mjs`) y las páginas que salen de ahí y se publican | La hoja y el plan, versión 3: lo que dicen, firmado el 30-nov; escritos, a la vista del PM. Al día el 1-dic |
| `docs/revisiones/` | El informe de los tres adversarios al cerrar cada tanda o cada bloque: cada hallazgo, con lo que se hizo | La de la tanda 3, del 23-nov; la de la tanda 4, del 24-nov; las de las tandas 5, 6 y 6 bis, del 25-nov; y las de los bloques 15, 16 y 17, del 1-dic |

## Las capas del destino, archivo a archivo

El suelo (14.1) deja lo que comparten las tres capas y el presupuesto entero; cada una rellena lo suyo, en sus
archivos, sin tocar los de las otras. Una línea por capa: cada sesión alarga solo la suya.

- **Lo común**: sus datos (`agent/data/capas.ts`), su forma en el viaje con lo que se comprueba de ella
  (`agent/output/capas.ts`, que `viaje.ts` vuelve a exportar), la forma común de sus entregas y las cuentas que
  comparten, como si un sitio abre un día (`agent/scripts/capas.ts`), y cómo las lleva la casa (`agent/launcher/capas.ts`,
  y `deUnaCapa` en `investigar.ts`). En el caso inventado, `tests/cases/inventado/capas.ts`.
- **El de moverse (14.2)**: `agent/data/capa_moverse.ts`, `agent/scripts/capa_moverse.ts` (con la cuenta de sueltos o
  abono, `cuentaDeMoverse` y `cuentaDelGrupo`), `agent/launcher/capa_moverse.ts`, su contrato en
  `agent/contracts/getting-around/`, su puerta 11 en `agent/gates/puerta_moverse.ts`, sus pruebas en
  `tests/code/moverse.test.ts` y, de mentira, `tests/cases/inventado/moverse.ts`.
- **El que conoce el destino (14.3)**: `agent/data/capa_destino.ts`, `agent/scripts/capa_destino.ts`,
  `agent/launcher/capa_destino.ts` y, de mentira, `tests/cases/inventado/destino.ts`. Su contrato, en
  `agent/contracts/local-knowledge/`; su puerta 12, en `agent/gates/puerta_destino.ts`; sus pruebas, en
  `tests/code/destino.test.ts`.
- **El de las entradas (14.4)**: `agent/data/capa_entradas.ts`, `agent/scripts/capa_entradas.ts` (su entrega, cómo
  pasa al viaje y lo que cierra cada día, `cierraEnElViaje`), `agent/launcher/capa_entradas.ts` (su material, su
  puerta con lo que abrió cada puesto y `cierraEnElRun`), su contrato en `agent/contracts/tickets/`, su puerta 13 en
  `agent/gates/puerta_entradas.ts`, los datos abiertos de verdad en `agent/tools/abiertos.ts` (el horario y si se
  paga, de OpenStreetMap por Overpass, con sus instancias en `ELDORADO_OVERPASS`; la web, de Wikidata) y el horario de OpenStreetMap leído en lo corriente en
  `agent/tools/horarios.ts`; lo que cierra cada día lo miran el ritmo (`agent/scripts/ritmo.ts`) y la puerta 9
  (`agent/gates/puerta_dias.ts`). De mentira, `tests/cases/inventado/entradas.ts`; sus pruebas, en
  `tests/code/entradas.test.ts`.
- **El presupuesto entero (14.5)**: `agent/data/presupuesto.ts`, `agent/scripts/presupuesto.ts` (la cuenta, sin
  Node, que la web puede rehacer con otros días con `conOtrosDias`), `agent/launcher/presupuesto.ts` (cuando se monta
  el viaje, con las zonas de la ruta), `agent/gates/cifras_del_presupuesto.ts` (lo que miran las puertas 6 y 7 de sus
  cifras) y sus pruebas, en `tests/code/presupuesto.test.ts`.
- **En la web (14.6)**: la pestaña «Allí», con lo que te conviene para moverte, la entrada y el horario de cada parada
  (su tarjeta y su ficha), lo que cuesta un trayecto que no se anda y el presupuesto entero en las cuentas, en
  `web/src/piezas/Alli.tsx`; sus cuentas sin pantalla (el precio para tu grupo, cuándo abre en tus días, el billete
  suelto, lo que te conviene y el presupuesto rehecho con tus días), en `web/src/lib/alli.ts`, sin reglas suyas: llaman
  a las del presupuesto (`cadaUnoDelGrupo`, `trayectosQueNoSeAndan`, `cuentaDeMoverseDelViaje`, `presupuestoDe`) y a
  la de moverse (`sueltoDelGrupo`); el nombre de las zonas, en `zonasDeLaRuta` del viaje; sus textos, en el bloque
  `alli` de `web/src/lib/textos.ts`; lo que cuentan en vivo, con `sucesosDeLasCapas` (`agent/scripts/monta_viaje.ts`,
  y `agent/launcher/vivo.ts`); sus pruebas, en `tests/code/alli_web.test.ts`.
- **En la guía (14.6)**: lo que se le da al que escribe la guía de lo de allí y dónde se come cada día
  (`agent/scripts/guia.ts`), su contrato (`agent/contracts/guide-writer/`), «Cómo moverte» (con lo que te conviene,
  `convieneDelCuaderno`, la cuenta del presupuesto), «Antes de ir», la entrada de cada parada y dónde comer en el
  cuaderno (`agent/scripts/cuaderno.ts`), sus rótulos y lo cerca que cae un sitio de comer (`agent/data/guia.ts`), la
  puerta 10 con lo de allí (`agent/gates/puerta_guia.ts`) y sus pruebas (`tests/code/guia_alli.test.ts`); de
  mentira, las capas del viaje de la guía, en `tests/cases/inventado/guia.ts`.
- **En los demás momentos (14.7)**: el presupuesto delante del que cruza, del que explica y del cierre
  (`agent/launcher/presupuesto_delante.ts`); lo que no se miró y tu botón para mirarlo (`agent/launcher/dia_a_dia.ts`,
  `agent/scripts/dia_a_dia.ts` y, en la web, `web/src/piezas/LasEntradas.tsx`); el enlace a las entradas al cerrar
  (`agent/scripts/cierre.ts` y `agent/gates/puerta_cierre.ts`); y el techo de gasto con una capa cortada
  (`agent/launcher/trabajos.ts` y `agent/launcher/casa.ts`). Sus pruebas, en `tests/code/techo_de_las_capas.test.ts`,
  `presupuesto_delante.test.ts`, `cambios_con_capas.test.ts` y `entradas_a_ratos.test.ts`.

## El conductor, archivo a archivo (bloque 16)

El conductor, contigo en cada pantalla, con lo que lo sostiene. Cada archivo, una vez; lo de antes que tocó cada punto
sigue en su fila de arriba.

- **Que no se pare (16.1)**: la segunda llamada a un asiento que no entrega por algo que se pasa solo
  (`agent/launcher/llamadas.ts`); qué fuentes y qué peticiones se vuelven a pedir, y cuáles no tras un tiempo agotado
  (`agent/data/fuentes.ts`, con `POST_QUE_SE_REPITEN`). Lo demás que tocó, en sus archivos de arriba. Sus pruebas, en `tests/code/volver_a_llamar.test.ts` y, de lo cortado a medias y lo que corre
  a la vez, `tests/code/lo_que_corre_y_lo_gastado.test.ts`.
- **Las acciones de la casa (16.2)**: la lista, `agent/data/acciones.ts`: cada acción con su clave, qué hace en inglés
  (la lee el conductor), lo que pide campo a campo, lo que comprueba, si gasta y de dónde sale lo que costaría, si
  cambia el viaje (`cambia`: pedida por el conductor, espera el botón del viajero) y si solo la pide la web
  (`soloWeb`); los tres motores sueltos, con lo mínimo que pide cada uno (`MOTORES`); y lo que enseña un botón
  (`resumenDeLoPedido`). El camino, `agent/launcher/acciones.ts`, con la receta: lo que gasta o cambia el viaje,
  pedido por el conductor, espera un botón guardado en la mesa (`botones/<dueño>/`), que caduca, vale una vez y deja de
  valer si el viaje cambia. Lo que hace cada acción sigue en la puerta a la web, que da el camino como `puerta.acciones`. El motor de los requisitos suelto, `agent/launcher/requisitos.ts`, con su consulta en la mesa
  (`consultas/<dueño>/requisitos/<n>/`). Sus pruebas, en `tests/code/acciones.test.ts` y, de los botones pedidos desde
  el chat, `tests/code/botones_del_chat.test.ts`.
- **El conductor en el chat (16.3)**: la casa del chat, `agent/launcher/chat.ts`, con lo hablado en la mesa por dueño
  y por viaje (`chat/<dueño>/<viaje o _sin-viaje>/<turno>/`); su puerta, `agent/gates/puerta_chat.ts` (la forma, las
  palabras y el cruce con lo hecho); sus datos, `agent/data/chat.ts` (sus topes, las claves que la web pone en
  palabras, lo que no puede decir, las monedas y las marcas de cada idioma); y su contrato, en
  `agent/contracts/conductor-chat/`. De mentira, `tests/cases/inventado/chat.ts`. Sus pruebas, en
  `tests/code/chat.test.ts` y, de sus palabras, `tests/code/chat_palabras.test.ts`.
- **El chat en la web (16.4)**: la pieza, `web/src/piezas/Chat.tsx`, en todas las pantallas del panel; las claves de
  cada pantalla y cómo se lee lo hablado, sin React, `web/src/lib/chat.ts`; y sus ganchos, `web/src/lib/usarChat.ts`.
  Sus pruebas, en `tests/code/chat_web.test.ts` y, contra la casa de verdad, `tests/code/chat_costuras.test.ts`.
- **Lo tuyo y los vuelos (16.5 y 3.7)**: un alojamiento tuyo, `agent/launcher/tuyo.ts`; tu captura de un vuelo,
  `agent/launcher/captura.ts`, con su puerta, `agent/gates/puerta_captura.ts`, y su contrato, en
  `agent/contracts/flight-reader/`; sus números (los candidatos, los topes, la captura y la media),
  `agent/data/tuyo.ts`. La media de los vuelos, `mediaDeAlrededor`, en `agent/scripts/transporte.ts`. En la web,
  `web/src/piezas/LoTuyo.tsx`: la marca de lo tuyo, añadir uno, la media, comprobar tu vuelo, para cuántos es su precio
  y tu captura. De mentira, `tests/cases/inventado/captura.ts`. Sus pruebas, en `tests/code/lo_tuyo.test.ts`.
- **La ruta y los sitios con un mensaje (16.6)**: en la casa, `agent/launcher/ruta_y_sitios.ts` (cambiar la ruta con
  tus palabras, que solo ve el de la ruta, y añadir o quitar un sitio por su nombre); sin Node,
  `agent/scripts/ruta_y_sitios.ts` (lo que pide cada cosa, cómo se busca un sitio por su nombre y la parada de uno que
  añades); y sus números, `agent/data/ruta_y_sitios.ts`. Sus pruebas, en `tests/code/ruta_y_sitios.test.ts`.
- **Arreglar en el momento y el cuaderno (16.7)**: el conductor entra en cada parada (en su archivo de arriba), con
  sus topes en `agent/data/conductor.ts` (sus dos salidas, las clases de parada, lo que puede hacer
  el viajero, sus vueltas por paso y sus llamadas por run); el cuaderno de cada asiento y la lista para el PM, en la mesa
  (`cuadernos/`), `agent/launcher/cuaderno.ts`; su lista cerrada de reglas, con la indicación de la casa para cada una,
  y sus topes, `agent/data/cuaderno.ts`; y su puerta, que saca la regla de la frase de la puerta y no deja guardar
  nada de un viaje ni de una IA, `agent/gates/puerta_cuaderno.ts`. Sus pruebas, en `tests/code/cuaderno.test.ts`.

## Los motores sueltos, archivo a archivo (bloque 17)

Solo una parte de El Dorado, sin un viaje entero, en la misma página: el mapa con el conductor.

- **La forma común (17.1)**: en datos, la fila de cada motor en `MOTORES` (`agent/data/acciones.ts`: lo mínimo que
  pide, sus asientos, sus acciones, su carpeta, su pantalla, lo que deja y su tope) y su pantalla en
  `PANTALLAS_DEL_CHAT` (`agent/data/chat.ts`). En la casa, lo común, `agent/launcher/motor.ts`, **con la receta para
  añadir un motor**: dónde vive una consulta (`consultas/<dueño>/<motor>/<n>/`) y cómo se lista para su dueño, su
  estado con su porqué por clave, lo que gasta y su tope, llevarla con el botón y el techo, y pasar lo que hizo al run
  del viaje que empieza; y los construidos, `agent/launcher/motores.ts`. La puerta da a cada motor sus dos rutas
  (`POST /<ruta>` y `GET /<ruta>/<n>`) y tus consultas (`GET /consultas`). En la web, sin React, sus filas, la forma de
  una consulta y su dirección (`web/src/lib/motores.ts`); sus ganchos (`web/src/lib/usarMotores.ts`); la pantalla común
  de una consulta y la elección del viaje entero o una parte al empezar (`web/src/piezas/MotorSuelto.tsx`); y tus
  consultas, junto a tus viajes, en tu panel. Sus textos, en `motores` (`web/src/lib/textos.ts`). Sus pruebas, en
  `tests/code/motores.test.ts`.
- **El motor de los requisitos (17.2)**: en la casa, `agent/launcher/requisitos.ts` (`MOTOR_DE_LOS_REQUISITOS`); en la
  web, lo que pide y lo que manda a la casa (`web/src/lib/requisitos.ts`) y su pieza, con la tabla de los papeles como
  en un viaje (`web/src/piezas/LosRequisitos.tsx`). Se abre en `/plan?engine=requirements` y, una consulta tuya, con
  `&check=<n>`.
- **El motor del alojamiento (17.3)**: en la casa, `agent/launcher/alojamiento_suelto.ts` (`MOTOR_DEL_ALOJAMIENTO`, y
  `buscarParaLaConsulta`, lo que hace con las fuentes: su `conLasFuentes`, que llama lo común), con su búsqueda en la
  mesa (`consultas/<dueño>/alojamiento/<n>/`); lo que deja, en `agent/output/alojamiento_suelto.ts`; y lo que miró pasa
  al run del viaje que pide lo mismo (`de_una_consulta/`, que lee `miradasDeUnaConsulta`, en
  `agent/launcher/alojamiento.ts`). En la web, lo que pide y lo que manda a la casa
  (`web/src/lib/alojamiento_suelto.ts`) y su pieza, con la lista y la ficha de cada uno como en un viaje
  (`web/src/piezas/DondeDormir.tsx`); en el mapa, cada uno con su precio. Se abre en `/plan?engine=lodging`. Sus
  pruebas, en `tests/code/motor_alojamiento.test.ts`.
- **El motor de las actividades (17.4)**: en la casa, `agent/launcher/actividades.ts` (`MOTOR_DE_LAS_ACTIVIDADES`, y
  `traerLoQueFalta`, lo que hace con las fuentes entre paso y paso: su `conLasFuentes`); usa los pasos de la
  investigación sacados a funciones en `investigar.ts` (los sitios, el del día a día, el de las entradas y los días) y,
  al pasar a un viaje, `entradasDeUnaConsulta` (`capa_entradas.ts`). En la web, lo que pide, su vuelta a un viaje entero
  y su resultado con la forma de un viaje (`web/src/lib/actividades.ts`) y su pieza, con tus días como en un viaje
  (`web/src/piezas/LasActividades.tsx`, con `Dias` de `Pantallas.tsx`). Se abre en `/plan?engine=activities`. Sus
  pruebas, en `tests/code/actividades.test.ts`.

## Los viajes de varias bases, archivo a archivo (bloque 15)

- **La forma del viaje con bases (15.1)**: en `agent/output/bases.ts`, que `viaje.ts` vuelve a exportar: las bases
  con sus fechas, sus zonas y sus días, los traslados, llegar y volver, y en cada manera un alojamiento por base y su
  total por partes (`porBases` del viaje y de cada manera); las cuentas de fechas (`fechasDeLasBases`,
  `diasDeLasBases`, `baseDelDia`, `esDiaDeTraslado`, `basesSeguidas`); la lectura de las dos formas en un solo sitio
  (`porBasesDe` y `maneraPorBasesDe`: un viaje sin bases se lee como de una sola); y su puerta, `pegasDeLasBases`,
  que pasa con `comprobarViaje`. Su cabecera lleva la receta de lo que rellena cada punto del bloque. Sus datos, en
  `agent/data/bases.ts`; las bases que salen de la ruta, en `agent/scripts/bases.ts` (`basesDeLaRuta`); y, para la
  web, `web/src/lib/bases.ts`. De mentira, el caso inventado de varias bases, `tests/cases/inventado/bases.ts`, que
  con `node tests/cases/inventado/bases.ts` se graba en la mesa como viaje grabado de la web. Sus pruebas, en
  `tests/code/bases.test.ts`.
- **Llegar y volver (15.3)**: en `agent/scripts/llegar_y_volver.ts`, la búsqueda de las dos puntas con dos vuelos de
  ida (`buscarLlegarYVolver`, sobre lo de `transporte.ts`, con su media de alrededor y su enlace para verificar), la
  ida y vuelta si la primera y la última base comparten aeropuerto, los billetes que entran en el viaje
  (`billetesDe`, `conLlegarYVolver`) y las dos palancas, entrar por un sitio y salir por otro y cambiar el orden de la
  ruta (`palancasDeLlegarYVolver`, y como fila de la tabla, `filaDePalanca`). En el run,
  `agent/launcher/llegar_y_volver.ts` (`llegarYVolverDelRun`, que guarda `llegar_y_volver.json`, y
  `llegarYVolverDe`). Sus números, en `agent/data/bases.ts`. Sus pruebas, en `tests/code/llegar_y_volver.test.ts`.
- **Dónde dormir, por base (15.4)**: la búsqueda de cada base, con sus fechas, sus zonas y su puerta 4, lo que deja en
  el run (`dormir_por_base.json` y `mirados_por_base.json`) y preparar al que mira solo a los que caben en los topes,
  en `agent/launcher/dormir_por_base.ts` (con su receta en la cabecera); las cuentas (quién se mira, la nota de la zona
  con las paradas de cada base y juntar las búsquedas en una), en `agent/scripts/dormir_por_base.ts`. Lo engancha
  en el recorrido de la investigación el 15.6. Sus pruebas, en `tests/code/dormir_por_base.test.ts`.
- **Qué ver y tus días, por base (15.5)**: los sitios alrededor de cada base, sin repetir y con la base de la que
  queda más cerca cada uno, y cuántos se dan a elegir de cada una, en `agent/scripts/sitios_por_base.ts`
  (`cajaAlrededor`, con su tope, `juntarPorBase`, `cuantosPorBase` y `sitiosParaElegirPorBase`); el reparto de los
  días por base, con el día del traslado a medias, en `agent/scripts/ritmo_por_base.ts` (`repartirPorBases` y
  `topeDelDiaDeTraslado`, sobre `repartir` de `ritmo.ts`, que acepta un tope por día); su radio de partida y su tope,
  en `agent/data/dias.ts`; la puerta 9 con las bases, en `agent/gates/puerta_dias.ts`; y los pasos en el run (traer
  los sitios por base, lo que se le da al del día a día y los días con su puerta), en `agent/launcher/dias_por_base.ts`,
  enganchados en la investigación por el 15.6. Sus pruebas, en `tests/code/dias_por_base.test.ts`.
- **Los traslados (15.2)**: el paso de código que mide cada traslado entre dos bases seguidas, en coche, en
  transporte, en avión y en ferri (`agent/scripts/traslados.ts`: `medirTraslados`, `elMasRapido`, `cabeEnMedioDia` y
  `conLosFerris`, que pone el ferri de la página del de moverse); su sitio en la investigación, que mide la ruta
  entregada antes de su puerta, lo guarda en el run (`traslados.json`) y se lo da al de la ruta en
  `in/transfers.json` (`agent/launcher/traslados.ts`, con `trasladosDeLaRuta` para el 15.6); el tope de medio día y
  lo del avión, en `agent/data/bases.ts`; y la puerta 3, con los traslados medidos (`agent/gates/puerta_ruta.ts`). El
  transporte público suelto de la fuente de rutas, `camino` de `FuenteDeRutas` (`agent/scripts/caminos.ts`). Sus
  fuentes de mentira, en `tests/cases/inventado/traslados.ts`; sus pruebas, en `tests/code/traslados.test.ts`.
- **Las tres maneras con varias bases (15.6)**: el recorrido de un viaje de varias bases en la investigación, de la
  ruta al viaje montado, en `agent/launcher/varias_bases.ts` (llegar y volver, con tu vuelo de una captura en su
  punta; los sitios y la búsqueda por base; los días por base; `por_bases.json`, con los traslados, el ferri y los
  billetes; y la tabla), que `investigar.ts` llama solo con más de una base; la tabla, con un alojamiento por base en
  cada fila y su total por partes, y la regla de las tres maneras, en `agent/scripts/tabla_por_bases.ts`; el viaje
  montado con `porBases`, en `agent/scripts/monta_viaje.ts`; la puerta 6 con las bases (`agent/gates/puerta_cruce.ts`)
  y lo que se le da al que explica (`agent/scripts/explica.ts`); las palancas que dejan de esperar
  (`palancasDelViaje`, en `agent/data/palancas.ts`); y tu captura en una punta (`casaConUnaPunta`, en
  `agent/gates/puerta_captura.ts`). Sus fuentes y asientos de mentira, en `tests/cases/inventado/varias_bases.ts`;
  sus pruebas, en `tests/code/varias_bases.test.ts`.

## Compartir un viaje, archivo a archivo (11.5)

Un enlace de solo lectura para quien viaja contigo. Cada archivo, una vez.

- **Sus números y sus listas**: lo que dura un enlace, lo largo que es su secreto, y lo que sale y lo que no sale nunca
  en un viaje compartido (`agent/data/compartir.ts`); el freno de quien abre enlaces, con los de la puerta
  (`compartidos`, en `agent/data/frenos.ts`).
- **La foto de solo lectura**: su forma y cómo se arma campo a campo, sin copiar nunca el viaje entero
  (`agent/output/compartido.ts`, `fotoCompartida`).
- **El enlace en la casa**: crearlo, verlo, quitarlo y abrirlo, con solo la huella del secreto en la mesa
  (`compartidos/` y `compartido.json` de cada viaje), en `agent/launcher/compartir.ts`; sus tres acciones
  (`share_state`, `share_trip`, solo de la web, y `unshare_trip`), en `agent/data/acciones.ts`; su ruta sin sesión y
  con su freno, en su bloque de `agent/launcher/puerta_a_la_web.ts`, y abierta en `agent/arranque/Caddyfile`.
- **En la web**: la pasarela, que la deja pasar sin la sesión de quien mira (`web/src/lib/casa.ts`); tu enlace y
  abrir el de otro (`web/src/lib/compartir.ts`, sin navegador, y `web/src/lib/usarCompartir.ts`); «Compartir este viaje», al pie de tu viaje
  (`web/src/piezas/Compartir.tsx`); la página de quien lo abre, fuera del panel (`web/src/app/shared/`, con
  `web/src/piezas/ViajeCompartido.tsx`); sus textos, en el bloque `compartir` de `web/src/lib/textos.ts`.
- **Sus pruebas**: `tests/code/compartir.test.ts` (la casa) y `tests/code/compartir_web.test.ts` (la web).

## Lo que aún no existe

El contrato del asiento del transporte (en `agent/contracts/`, junto al método común y a los quince que ya hay) y
`tests/runs/` llegan con su punto del plan.

## Lo que no va aquí

- **Los datos de un viaje**: lo que saca cada búsqueda queda en la mesa, fuera del repositorio (`ELDORADO_MESA` o, si
  no dice nada, la carpeta temporal de la máquina).
- **El `.env` del servidor** (`agent/arranque/.env`): lleva el token de la cuenta de Claude y las claves; no se sube nunca.
- **Las claves de las fuentes**: en el entorno (`LITEAPI_KEY`, `TRAVELPAYOUTS_TOKEN` y `PARALLEL_API_KEY`) o, en las
  sesiones de la nube, puestas por su proxy. Nunca en un archivo del repositorio.
