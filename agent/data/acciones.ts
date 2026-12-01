// Las acciones de la casa, en datos (16.2): la lista cerrada de lo que la casa sabe hacer, y con lo que el conductor
// trabaja como con sus herramientas. Cada acción dice su clave, qué hace (en inglés, porque la lee el conductor), lo
// que pide campo a campo, lo que la casa comprueba antes de hacerla, si gasta y de dónde sale lo que costaría, y lo
// que deja o devuelve. Lo que hace cada una no está aquí: está en el código que ya la hacía, y el único camino para
// hacerlas es `agent/launcher/acciones.ts`, que lee esta lista.
//
// Con forma de motor (el PM, 30-nov): cada acción pide lo mínimo que necesita, y no exige un viaje entero si no le
// hace falta. Abajo van los tres motores que se pueden usar sueltos, con lo mínimo que pide cada uno, los tres hechos:
// los requisitos, el alojamiento y las actividades. Los vuelos no son un motor (3.7). Lo común a los tres, con su
// receta, en `agent/launcher/motor.ts`.
//
// El sitio de un motor suelto (arreglo del bloque 17): el conductor no lo pone nunca, ni sus coordenadas ni su caja,
// porque no sale a internet y lo sacaría de memoria. Da solo su nombre, con las palabras del viajero (`place_name`); el
// sitio de verdad lo encuentra el buscador de lugares de la web con ese nombre, y lo confirma el viajero con su botón,
// donde puede elegir otro de los que salgan. Con un viaje detrás, el sitio sale de ese viaje.
//
// Sin nada de Node: la web y el conductor la pueden leer igual.

import { TOQUES_DE_BUSCAR } from "./buscar.ts";
import type { EstadoDelViaje } from "./viaje.ts";

/** La forma de un campo de lo que pide una acción. `any` es un campo que solo mira el código que hace la acción. */
export type Forma = "text" | "number" | "integer" | "boolean" | "object" | "list" | "country" | "date" | "any";

export type Campo = {
  campo: string;
  forma: Forma;
  /** La forma de cada elemento, si es una lista. */
  de?: Forma;
  obligatorio: boolean;
  /** Si vale null: lo mismo que no decirlo. */
  nulo?: true;
  /** Qué es, en una línea, en inglés. */
  que: string;
  /**
   * Si lo pone solo la web, con el viajero delante (el sitio del mapa de un motor suelto): el conductor no lo ve ni lo
   * pone, y la casa se lo quita.
   */
  web?: true;
  /** Si es una lista cerrada: cada valor, uno de estos (sin mayúsculas ni espacios de más). */
  lista?: readonly string[];
};

/**
 * Lo que necesita una acción para hacerse: nada más que la cuenta de quien la pide, o un viaje suyo. Un motor suelto
 * pide la cuenta, nunca un viaje.
 */
export type Necesita = "account" | "trip";

/**
 * Lo que la casa comprueba antes de hacer una acción, por su clave. Las de siempre las mira el camino de las acciones;
 * las demás, el código de cada acción, que las miraba ya antes de esta lista.
 *
 * - `owner`: el viaje existe y es de quien lo pide; si no, no hay tal viaje.
 * - `trip_state`: el viaje está en uno de sus `momentos`.
 * - `nothing_running`: no hay nada en marcha en ese viaje (una investigación, un cierre, una guía, una pregunta o una
 *   búsqueda).
 * - `ai`: hay con qué pensar: la cuenta de la casa, o la clave de IA del viajero.
 * - `ceiling`: el techo de gasto, si se da, es un importe de verdad.
 * - `your_button`: lo que gasta, solo con el botón del viajero para esa acción.
 * - `understood_gate`: lo entendido pasa la puerta 1.
 * - `step_order`: el orden de los pasos (lo que tiene que estar hecho antes, o el turno del viajero).
 * - `daily_cap`: su tope por viaje (o por cuenta) al día.
 * - `version_shown`: lo que se guarda es de la versión que se enseña.
 * - `fields`: cada campo, con su forma y sus valores.
 */
export const COMPROBACIONES = [
  "owner",
  "trip_state",
  "nothing_running",
  "ai",
  "ceiling",
  "your_button",
  "understood_gate",
  "step_order",
  "daily_cap",
  "version_shown",
  "fields",
] as const;
export type Comprobacion = (typeof COMPROBACIONES)[number];

/**
 * Si gasta: nunca; siempre (de la IA del viajero); o según su impacto, que lo dice el código antes de hacer nada (un
 * cambio que no rehace a ningún asiento no gasta).
 */
export type Gasta = "never" | "always" | "per_impact";

/**
 * De dónde sale lo que costaría, por su clave:
 *
 * - `account_research`: lo que costó de media una investigación entera de esa cuenta (`gastoDeLaCuenta`).
 * - `seat:<asiento>`: lo que gastó de media ese asiento en esa cuenta (`gastoPorAsiento`).
 * - `impact`: el impacto del cambio, con lo que gastó cada asiento que se rehace (`agent/scripts/impacto.ts`).
 * - `research_ceiling`: sigue la investigación que ya está en marcha, bajo el adelante y el techo que se dieron.
 */
export type Coste = "account_research" | `seat:${string}` | "impact" | "research_ceiling";

/** El campo de lo pedido que lleva el botón del viajero, cuando la acción lo lleva en su cuerpo. */
export type CampoDelBoton = "go" | "go_ahead";

export type Accion = {
  clave: string;
  /** Qué hace, en una línea y en inglés: lo lee el conductor. */
  que: string;
  necesita: Necesita;
  /** Lo que pide, campo a campo. Fuera de esto no se manda nada. */
  pide: Campo[];
  /** En qué momentos del viaje se puede; sin ellos, en cualquiera (y lo mira el código de la acción). */
  momentos?: readonly EstadoDelViaje[];
  comprueba: readonly Comprobacion[];
  gasta: Gasta;
  coste: Coste | null;
  /** Si el botón del viajero va en un campo de lo pedido (`go`, `go_ahead`); si no, la acción entera es su botón. */
  boton?: CampoDelBoton;
  /** Lo que deja o devuelve, en una línea y en inglés. */
  deja: string;
  /** Si solo lee: no cambia nada, nunca gasta. */
  lee: boolean;
  /**
   * Si cambia el viaje (lo elegido, lo entendido, sus sitios, su versión) o gasta: pedida por el conductor, espera el
   * botón del viajero, gaste o no. Las que solo leen o solo abren algo (un viaje nuevo, una búsqueda) se hacen sin él.
   * Lo prudente, a decisión del PM (hallazgo del bloque 16): un texto de una fuente que llegue al conductor no puede
   * cambiar el viaje sin que el viajero lo vea y lo pulse.
   */
  cambia: boolean;
  /** Si solo la puede pedir la web, con el viajero delante: el conductor no la ve ni la pide (la captura, 1-dic). */
  soloWeb?: true;
  /** El motor suelto al que pertenece, si es de uno. */
  motor?: ClaveDeMotor;
  /** Construida, o por construir: entonces dice en qué punto del plan. */
  estado: "built" | "to_build";
  punto?: string;
  /** Por dónde la pide hoy la web, si la pide: el método y la ruta de la puerta. */
  ruta?: string;
  /**
   * El campo de lo pedido que son las palabras del viajero (16.6): pedido por el conductor, tiene que ser lo que
   * escribió en ese mensaje, entero, o una frase suya entera (`esSuCita`, en `agent/launcher/chat.ts`). Así la cita es
   * suya, y no lo que el conductor diga que dijo; y el botón la enseña como su cita.
   */
  cita?: string;
  /**
   * Si con varias bases es de una base (15.7, arreglo del bloque 15): pedida por el conductor en un viaje de varias
   * bases, lleva `base`, un id de la lista de bases de ese viaje, que la casa comprueba antes de dejar el botón. Sin
   * ella no se hace y se dice que falta (`base_needed`, con las bases para preguntar cuál); con una que no es del
   * viaje, `bad_base`. `una_o_todas`: también todas a la vez (`TODAS_LAS_BASES`), solo con las palabras del viajero
   * que lo piden (su cita). En un viaje de una base no se pide. Por la web, como siempre: la ficha manda su base.
   */
  deUnaBase?: "una" | "una_o_todas";
};

/** La base que dice «todas a la vez», en `base` de una acción `una_o_todas`: solo con las palabras del viajero. */
export const TODAS_LAS_BASES = "all";

/** La base de una acción de una base (`deUnaBase`): un id de la lista de bases del viaje, nunca texto libre. */
const BASE: Campo = {
  campo: "base",
  forma: "text",
  obligatorio: false,
  nulo: true,
  que: "Several bases only: the id of the one base, from bases.json; the others stay. If unclear, ask; never guess",
};

const TECHO: Campo = {
  campo: "ceiling",
  forma: "number",
  obligatorio: false,
  nulo: true,
  que: "The most, in dollars, the traveller accepts to spend on this; given with their button",
};

/** Lo que comprueba toda acción de un viaje que cambia algo: que es suyo, su momento y que no hay nada en marcha. */
/**
 * El sitio que el viajero eligió en el mapa para un motor suelto (17.1): solo para enseñarlo y para hacer con él el
 * viaje entero. Ningún asiento lo lee, y no lo pone el conductor: va en `CAMPOS_DEL_VIAJERO`.
 */
const LUGAR: Campo = {
  campo: "place",
  forma: "object",
  obligatorio: false,
  nulo: true,
  que: "The place picked on the map: { name, country, kind, centre, box }; given by the web",
};

/**
 * El nombre del sitio de un motor suelto, como lo pide el conductor: solo su nombre, con las palabras del viajero. El
 * sitio lo encuentra la web con él, y lo confirma el viajero con su botón (`place`).
 */
const NOMBRE_DEL_SITIO: Campo = {
  campo: "place_name",
  forma: "text",
  obligatorio: false,
  nulo: true,
  que: "The place by its name only, in the traveller's words; never coordinates: the website finds it, they confirm",
};

/** Lo más largo que puede ser el nombre de un sitio que pide el conductor: lo mismo que mira el buscador. */
export const LETRAS_DEL_NOMBRE_DEL_SITIO = 80;

const DE_UN_VIAJE: readonly Comprobacion[] = ["owner", "trip_state", "nothing_running"];
/** Y si gasta: con qué pensar, su techo y el botón del viajero. */
const QUE_GASTA: readonly Comprobacion[] = [...DE_UN_VIAJE, "ai", "ceiling", "your_button"];

const EN_EL_MAPA: readonly EstadoDelViaje[] = ["on_map"];
const CON_VERSION: readonly EstadoDelViaje[] = ["on_map", "closed"];

export const ACCIONES: readonly Accion[] = [
  // ---------- empezar
  {
    clave: "open_trip",
    que: "Open a new trip with what has been understood so far; nothing runs yet",
    necesita: "account",
    pide: [{ campo: "understood", forma: "object", obligatorio: true, que: "What was understood of the trip" }],
    comprueba: ["fields", "daily_cap"],
    gasta: "never",
    coste: null,
    deja: "The new trip, in its first moment (started)",
    lee: false,
    cambia: false,
    estado: "built",
    ruta: "POST /viajes",
  },
  {
    clave: "edit_understood",
    que: "Change what was understood of a trip before it is confirmed",
    necesita: "trip",
    pide: [{ campo: "understood", forma: "object", obligatorio: true, que: "What was understood, as it is now" }],
    momentos: ["started"],
    comprueba: ["owner", "trip_state", "fields"],
    gasta: "never",
    coste: null,
    deja: "The trip with what was understood, changed",
    lee: false,
    cambia: true,
    estado: "built",
    ruta: "PUT /viajes/<id>/entendido",
  },
  {
    clave: "start",
    que: "Confirm the trip and launch its whole research, with the traveller's go-ahead and ceiling",
    necesita: "trip",
    pide: [TECHO],
    comprueba: [...QUE_GASTA, "understood_gate"],
    gasta: "always",
    coste: "account_research",
    deja: "A research running, told live; its number",
    lee: false,
    cambia: true,
    estado: "built",
    ruta: "POST /viajes/<id>/empezar",
  },
  {
    clave: "confirm_understood",
    que: "Confirm what was understood, or answer its questions, when it is the traveller's turn; the research goes on",
    necesita: "trip",
    pide: [
      {
        campo: "answers",
        forma: "list",
        de: "object",
        obligatorio: false,
        que: "Answers to the questions: { i, answer }",
      },
      {
        campo: "tastes",
        forma: "list",
        de: "object",
        obligatorio: false,
        que: "Each taste with its weight: { i, weight }",
      },
      { campo: "limits", forma: "any", obligatorio: false, que: "The limits, as the listener left them" },
    ],
    comprueba: [...QUE_GASTA.filter((c) => c !== "ceiling"), "step_order"],
    gasta: "always",
    coste: "research_ceiling",
    deja: "Answered or confirmed; the research goes on under the go-ahead given when it started",
    lee: false,
    cambia: true,
    estado: "built",
    ruta: "POST /viajes/<id>/confirmar",
  },
  {
    clave: "papers_go_on",
    que: "Go on with the research although a paper blocks, or could not be checked: the traveller's decision",
    necesita: "trip",
    pide: [{ campo: "papers", forma: "text", obligatorio: true, que: 'Always "go_on"' }],
    comprueba: [...QUE_GASTA.filter((c) => c !== "ceiling"), "step_order"],
    gasta: "always",
    coste: "research_ceiling",
    deja: "The research goes on past the papers",
    lee: false,
    cambia: true,
    estado: "built",
    ruta: "POST /viajes/<id>/confirmar",
  },
  {
    clave: "retry_step",
    que: "Run again only the step that stopped the research, once more, without starting over",
    necesita: "trip",
    pide: [],
    comprueba: [...QUE_GASTA.filter((c) => c !== "ceiling"), "step_order"],
    gasta: "always",
    coste: "research_ceiling",
    deja: "The stopped step running again; how many retries there have been",
    lee: false,
    cambia: true,
    estado: "built",
    ruta: "POST /viajes/<id>/reintentar",
  },
  // ---------- cambios (8.5)
  {
    clave: "change_request",
    que: "Change what the traveller asked for (dates, who, budget, tastes); redo only what is no longer valid",
    necesita: "trip",
    pide: [
      { campo: "understood", forma: "object", obligatorio: true, que: "What was understood, after the change" },
      TECHO,
    ],
    comprueba: [...QUE_GASTA, "understood_gate", "daily_cap", "fields"],
    gasta: "per_impact",
    coste: "impact",
    boton: "go_ahead",
    deja: "A new version of the trip, redone; the one before stays. Another destination is a new trip",
    lee: false,
    cambia: true,
    estado: "built",
    ruta: "POST /viajes/<id>/cambiar",
  },
  // ---------- el alojamiento (8.2)
  {
    clave: "save_choices",
    que: "Save the traveller's choices on the version shown (way, lodging, transport, pace, stops, tastes); free",
    necesita: "trip",
    pide: [
      { campo: "choices", forma: "object", obligatorio: true, que: "All the choices, as they are now" },
      { campo: "version", forma: "integer", obligatorio: false, que: "The version these choices are for" },
    ],
    momentos: EN_EL_MAPA,
    comprueba: [...DE_UN_VIAJE, "version_shown", "fields"],
    gasta: "never",
    coste: null,
    deja: "The choices, saved on top, without a new version",
    lee: false,
    cambia: true,
    estado: "built",
    ruta: "PUT /viajes/<id>/elecciones",
  },
  {
    clave: "sleep_here",
    que: "Choose one of the trip's lodgings to sleep in; the other choices stay; free",
    necesita: "trip",
    pide: [{ campo: "lodging", forma: "text", obligatorio: true, que: "The id of a lodging of the version shown" }],
    momentos: EN_EL_MAPA,
    comprueba: [...DE_UN_VIAJE, "fields"],
    gasta: "never",
    coste: null,
    deja: "The lodging chosen, saved with the other choices; closing the trip closes with it",
    lee: false,
    cambia: true,
    estado: "built",
  },
  {
    clave: "cross_tastes",
    que: "Cross the trip's lodgings with the traveller's tastes, at once and without AI; saves nothing",
    necesita: "trip",
    pide: [
      { campo: "tastes", forma: "any", obligatorio: false, nulo: true, que: "Each thing: must, like or no matter" },
    ],
    momentos: CON_VERSION,
    comprueba: ["owner", "trip_state", "fields"],
    gasta: "never",
    coste: null,
    deja: "Each lodging with how it fits the tastes",
    lee: true,
    cambia: false,
    estado: "built",
    ruta: "POST /viajes/<id>/gustos",
  },
  {
    clave: "other_lodging",
    que: "Search lodging again with another area, other minimums or another top price, and look at up to two new ones",
    necesita: "trip",
    pide: [
      {
        campo: "search",
        forma: "object",
        obligatorio: true,
        que: "{ zone, minimums, max_price, tastes }: the area, the minimums, the top price or the tastes",
      },
      {
        ...BASE,
        que:
          `Several bases only: one base id of bases.json; "${TODAS_LAS_BASES}" ` +
          "only if the traveller asked for every base",
      },
      {
        campo: "said",
        forma: "text",
        obligatorio: false,
        nulo: true,
        que:
          `With base "${TODAS_LAS_BASES}" only: the traveller's words asking for every base, ` +
          "a whole sentence of theirs",
      },
      TECHO,
    ],
    momentos: CON_VERSION,
    comprueba: [...QUE_GASTA, "daily_cap", "fields"],
    gasta: "always",
    coste: "impact",
    deja: "A new version with the new lodging search; the one before stays. With several bases, only that base's",
    lee: false,
    cambia: true,
    estado: "built",
    ruta: "POST /viajes/<id>/alojamiento",
    cita: "said",
    deUnaBase: "una_o_todas",
  },
  {
    clave: "ask_lodging",
    que: "Ask about one lodging already looked at; the lodging viewer answers with its evidence",
    necesita: "trip",
    pide: [
      { campo: "lodging", forma: "text", obligatorio: true, que: "The id of a lodging of the version shown" },
      {
        campo: "question",
        forma: "text",
        obligatorio: true,
        que: "The traveller's question: their message or one whole sentence of it",
      },
      TECHO,
    ],
    momentos: CON_VERSION,
    comprueba: [...QUE_GASTA, "daily_cap", "fields"],
    gasta: "always",
    coste: "seat:lodging-viewer",
    deja: "The question being answered; its number. The answer passes its word gate before it is shown",
    lee: false,
    cambia: true,
    estado: "built",
    ruta: "POST /viajes/<id>/alojamiento/pregunta",
    cita: "question",
  },
  // ---------- el transporte (8.3)
  {
    clave: "search_transport",
    que: "Search the transport again, moved: other days, another airport, other hours or only direct; code, no AI",
    necesita: "trip",
    pide: [{ campo: "move", forma: "object", obligatorio: false, que: "Where to move the search" }],
    momentos: EN_EL_MAPA,
    comprueba: [...DE_UN_VIAJE, "daily_cap", "fields"],
    gasta: "never",
    coste: null,
    deja: "The search with its options; each says its nights, new countries, stops and what goes up or down",
    lee: false,
    cambia: false,
    estado: "built",
    ruta: "POST /viajes/<id>/transporte",
  },
  {
    clave: "choose_transport",
    que: "Choose an option of the last transport search; redo what stops being valid with it",
    necesita: "trip",
    pide: [
      { campo: "search", forma: "integer", obligatorio: true, que: "The number of the search" },
      { campo: "option", forma: "text", obligatorio: true, que: "The id of the option" },
      TECHO,
    ],
    momentos: EN_EL_MAPA,
    comprueba: [...QUE_GASTA, "daily_cap", "fields"],
    gasta: "per_impact",
    coste: "impact",
    deja: "A new version with that transport; the one before stays",
    lee: false,
    cambia: true,
    estado: "built",
    ruta: "POST /viajes/<id>/transporte/elegir",
  },
  // ---------- el día a día (8.6)
  {
    clave: "day_message",
    que: "A message for the days (or one day): the day planner picks and orders the sights again",
    necesita: "trip",
    pide: [
      {
        campo: "said",
        forma: "text",
        obligatorio: true,
        que: "The traveller's words: their message or one whole sentence of it",
      },
      { campo: "day", forma: "integer", obligatorio: false, nulo: true, que: "Which day, from 0; none is all" },
      TECHO,
    ],
    momentos: CON_VERSION,
    comprueba: [...QUE_GASTA, "daily_cap", "fields"],
    gasta: "always",
    coste: "impact",
    boton: "go",
    deja: "A new version with the days redone; what changed and why",
    lee: false,
    cambia: true,
    estado: "built",
    ruta: "POST /viajes/<id>/dia",
    cita: "said",
  },
  {
    clave: "look_tickets",
    que: "Look at the tickets of the trip's sights that were not looked at",
    necesita: "trip",
    pide: [
      { campo: "sights", forma: "list", de: "text", obligatorio: false, que: "The ids of the sights; none is all" },
      TECHO,
    ],
    momentos: CON_VERSION,
    comprueba: [...QUE_GASTA, "daily_cap", "fields"],
    gasta: "always",
    coste: "impact",
    boton: "go",
    deja: "A new version with their tickets, opening hours and prices",
    lee: false,
    cambia: true,
    estado: "built",
    ruta: "POST /viajes/<id>/entradas",
  },
  // ---------- cerrar (8.4) y la guía (12.1)
  {
    clave: "close",
    que: "Keep this trip: ask today's prices again, the order of the bookings and check it all (gate 8)",
    necesita: "trip",
    pide: [
      { campo: "way", forma: "text", obligatorio: false, que: "The id of the way; the chosen one if none" },
      { campo: "days", forma: "any", obligatorio: false, que: "The days as the traveller left them" },
      { campo: "pace", forma: "any", obligatorio: false, que: "The pace" },
      { campo: "lodging", forma: "text", obligatorio: false, nulo: true, que: "The id of the lodging" },
      { campo: "transport", forma: "text", obligatorio: false, nulo: true, que: "The id of the transport" },
    ],
    momentos: EN_EL_MAPA,
    comprueba: [...DE_UN_VIAJE, "your_button", "daily_cap", "fields"],
    gasta: "always",
    coste: "seat:trip-explainer",
    deja: "A closing running; if a price went up a lot, it waits. Without AI it closes without phrases",
    lee: false,
    cambia: true,
    estado: "built",
    ruta: "POST /viajes/<id>/cerrar",
  },
  {
    clave: "close_go_on",
    que: "Go on with a closing that waits because a price went up a lot: the traveller's decision",
    necesita: "trip",
    pide: [{ campo: "prices", forma: "text", obligatorio: true, que: 'Always "go_on"' }],
    momentos: EN_EL_MAPA,
    comprueba: [...DE_UN_VIAJE, "your_button", "step_order"],
    gasta: "always",
    coste: "seat:trip-explainer",
    deja: "The closing goes on",
    lee: false,
    cambia: true,
    estado: "built",
    ruta: "POST /viajes/<id>/cerrar",
  },
  {
    clave: "guide",
    que: "Write the traveller's guide of a closed trip",
    necesita: "trip",
    pide: [
      { campo: "way", forma: "text", obligatorio: false, nulo: true, que: "The id of the way, if several" },
      TECHO,
    ],
    momentos: ["closed"],
    comprueba: [...QUE_GASTA, "daily_cap", "fields"],
    gasta: "always",
    coste: "seat:guide-writer",
    deja: "The guide being written; its number",
    lee: false,
    cambia: true,
    estado: "built",
    ruta: "POST /viajes/<id>/guia",
  },
  // ---------- versiones (8.1)
  {
    clave: "back_to_version",
    que: "Show an earlier version of the trip again; none is deleted; free",
    necesita: "trip",
    pide: [{ campo: "version", forma: "integer", obligatorio: true, que: "The number of the version" }],
    momentos: CON_VERSION,
    comprueba: [...DE_UN_VIAJE, "fields"],
    gasta: "never",
    coste: null,
    deja: "The trip as that version",
    lee: false,
    cambia: true,
    estado: "built",
    ruta: "POST /viajes/<id>/volver",
  },

  // ---------- las que solo leen
  {
    clave: "list_trips",
    que: "The traveller's trips, each with its state and where it goes",
    necesita: "account",
    pide: [],
    comprueba: [],
    gasta: "never",
    coste: null,
    deja: "The list of trips",
    lee: true,
    cambia: false,
    estado: "built",
    ruta: "GET /viajes",
  },
  {
    clave: "trip_state",
    que: "How the trip is: its state, its versions, its research and what was understood",
    necesita: "trip",
    pide: [],
    comprueba: ["owner"],
    gasta: "never",
    coste: null,
    deja: "The trip, its research (steps, jobs, spent, ceiling, a stop) and what was understood",
    lee: true,
    cambia: false,
    estado: "built",
    ruta: "GET /viajes/<id>",
  },
  {
    clave: "research_progress",
    que: "Where the research of the trip is: each step and its state, what is running and why it stopped",
    necesita: "trip",
    pide: [],
    comprueba: ["owner"],
    gasta: "never",
    coste: null,
    deja: "The research, or null if there is none",
    lee: true,
    cambia: false,
    estado: "built",
  },
  {
    clave: "spent",
    que: "What the traveller's AI has spent: each trip, the total and what the next research would cost",
    necesita: "account",
    pide: [],
    comprueba: [],
    gasta: "never",
    coste: null,
    deja: "The spend of the account",
    lee: true,
    cambia: false,
    estado: "built",
  },
  {
    clave: "waiting_for_you",
    que: "What the trip waits for from the traveller: confirming, the papers, a price, a stopped change or a button",
    necesita: "trip",
    pide: [],
    comprueba: ["owner"],
    gasta: "never",
    coste: null,
    deja: "The list of what waits, by key",
    lee: true,
    cambia: false,
    estado: "built",
  },
  {
    clave: "versions",
    que: "The versions of the trip and which one is shown",
    necesita: "trip",
    pide: [],
    comprueba: ["owner"],
    gasta: "never",
    coste: null,
    deja: "Each version, why it is there and the one shown",
    lee: true,
    cambia: false,
    estado: "built",
    ruta: "GET /viajes/<id>/versiones",
  },
  {
    clave: "version",
    que: "One version of the trip as it is shown: the whole trip and its events",
    necesita: "trip",
    pide: [
      { campo: "n", forma: "integer", obligatorio: false, que: "The number of the version; the shown one if none" },
    ],
    comprueba: ["owner"],
    gasta: "never",
    coste: null,
    deja: "The trip of that version",
    lee: true,
    cambia: false,
    estado: "built",
    ruta: "GET /viajes/<id>/version[/<n>]",
  },
  {
    clave: "pieces",
    que: "The state of each piece of the version shown, each stop and each price",
    necesita: "trip",
    pide: [],
    comprueba: ["owner"],
    gasta: "never",
    coste: null,
    deja: "The pieces and their state",
    lee: true,
    cambia: false,
    estado: "built",
    ruta: "GET /viajes/<id>/piezas",
  },
  // ---------- compartir un viaje (11.5): un enlace de solo lectura para quien viaja contigo
  {
    clave: "share_state",
    que: "Whether the trip has a link to share it read-only, and until when it works; never the link itself",
    necesita: "trip",
    pide: [],
    comprueba: ["owner"],
    gasta: "never",
    coste: null,
    deja: "When the link was made and until when it works, or that there is none",
    lee: true,
    cambia: false,
    estado: "built",
    ruta: "GET /viajes/<id>/compartir",
  },
  {
    // Crearlo da el enlace una sola vez, y el viajero tiene que verlo y copiarlo: solo desde su web.
    clave: "share_trip",
    que: "Make a read-only link to the trip for those travelling with you; one per trip, it replaces the one before",
    necesita: "trip",
    pide: [],
    comprueba: ["owner"],
    gasta: "never",
    coste: null,
    deja: "The link, shown once, and until when it works",
    lee: false,
    cambia: true,
    estado: "built",
    ruta: "POST /viajes/<id>/compartir",
    soloWeb: true,
  },
  {
    clave: "unshare_trip",
    que: "Remove the link to the trip: it stops working at once",
    necesita: "trip",
    pide: [],
    comprueba: ["owner"],
    gasta: "never",
    coste: null,
    deja: "That the trip has no link any more",
    lee: false,
    cambia: true,
    estado: "built",
    ruta: "DELETE /viajes/<id>/compartir",
  },
  {
    clave: "choices",
    que: "The traveller's choices on the version shown",
    necesita: "trip",
    pide: [],
    momentos: EN_EL_MAPA,
    comprueba: ["owner", "trip_state"],
    gasta: "never",
    coste: null,
    deja: "The choices and their version",
    lee: true,
    cambia: false,
    estado: "built",
    ruta: "GET /viajes/<id>/elecciones",
  },
  {
    clave: "impact",
    que: "What a change would redo and cost, before doing anything; code, no AI",
    necesita: "trip",
    pide: [
      { campo: "changes", forma: "list", de: "text", obligatorio: false, que: "The kinds of change" },
      { campo: "understood", forma: "object", obligatorio: false, que: "What was understood, after the change" },
    ],
    momentos: CON_VERSION,
    comprueba: ["owner", "trip_state", "understood_gate", "fields"],
    gasta: "never",
    coste: null,
    deja: "The impact: what stops being valid, what is redone and by whom, and what it would cost",
    lee: true,
    cambia: false,
    estado: "built",
    ruta: "POST /viajes/<id>/impacto",
  },
  {
    clave: "lodging_impact",
    que: "What another lodging search would redo and cost, before doing anything",
    necesita: "trip",
    pide: [
      { campo: "search", forma: "object", obligatorio: false, que: "The area, the minimums or the top price" },
      BASE,
    ],
    momentos: CON_VERSION,
    comprueba: ["owner", "trip_state", "fields"],
    gasta: "never",
    coste: null,
    deja: "The impact of that search",
    lee: true,
    cambia: false,
    estado: "built",
    ruta: "POST /viajes/<id>/alojamiento/impacto",
  },
  {
    clave: "lodging_question_state",
    que: "How the last question about a lodging is, and what each question costs",
    necesita: "trip",
    pide: [],
    comprueba: ["owner"],
    gasta: "never",
    coste: null,
    deja: "The question, its answer if ready, and what one costs",
    lee: true,
    cambia: false,
    estado: "built",
    ruta: "GET /viajes/<id>/alojamiento/pregunta",
  },
  {
    clave: "transport",
    que: "The trip's transport, the last search and what changed",
    necesita: "trip",
    pide: [],
    momentos: CON_VERSION,
    comprueba: ["owner", "trip_state"],
    gasta: "never",
    coste: null,
    deja: "The transport",
    lee: true,
    cambia: false,
    estado: "built",
    ruta: "GET /viajes/<id>/transporte",
  },
  {
    clave: "day_state",
    que: "How the last message for the days is going: what was said and what changed",
    necesita: "trip",
    pide: [],
    comprueba: ["owner"],
    gasta: "never",
    coste: null,
    deja: "The message and its state",
    lee: true,
    cambia: false,
    estado: "built",
    ruta: "GET /viajes/<id>/dia",
  },
  {
    clave: "change_form",
    que: "What the traveller can change: what was understood, how it is redone and what was left behind",
    necesita: "trip",
    pide: [],
    comprueba: ["owner", "nothing_running"],
    gasta: "never",
    coste: null,
    deja: "What was understood, the mode (redo or again) and what was left behind",
    lee: true,
    cambia: false,
    estado: "built",
    ruta: "GET /viajes/<id>/cambiar",
  },
  {
    clave: "closing_state",
    que: "Where the last closing is, of which version, and what changed if it waits for the traveller",
    necesita: "trip",
    pide: [],
    comprueba: ["owner"],
    gasta: "never",
    coste: null,
    deja: "The closing",
    lee: true,
    cambia: false,
    estado: "built",
    ruta: "GET /viajes/<id>/cierre",
  },
  {
    clave: "guide_state",
    que: "How the last guide is: being written, ready, of which version and whether it was left behind",
    necesita: "trip",
    pide: [],
    comprueba: ["owner"],
    gasta: "never",
    coste: null,
    deja: "The guide",
    lee: true,
    cambia: false,
    estado: "built",
    ruta: "GET /viajes/<id>/guia",
  },
  {
    clave: "guide_document",
    que: "The written guide, as the page that is shown, printed and downloaded",
    necesita: "trip",
    pide: [],
    comprueba: ["owner"],
    gasta: "never",
    coste: null,
    deja: "The page of the guide",
    lee: true,
    cambia: false,
    estado: "built",
    ruta: "GET /viajes/<id>/guia/documento",
  },
  {
    clave: "research_record",
    que: "The record of the last research: each step, who did it, its gates and what it cost",
    necesita: "trip",
    pide: [],
    comprueba: ["owner"],
    gasta: "never",
    coste: null,
    deja: "The record",
    lee: true,
    cambia: false,
    estado: "built",
    ruta: "GET /viajes/<id>/acta",
  },
  {
    clave: "carousel",
    que: "Photos and curiosities of the sights, to look at while the AI works",
    necesita: "trip",
    pide: [],
    comprueba: ["owner"],
    gasta: "never",
    coste: null,
    deja: "The cards",
    lee: true,
    cambia: false,
    estado: "built",
    ruta: "GET /viajes/<id>/carrusel",
  },

  // ---------- el motor de los requisitos, suelto
  {
    clave: "check_requirements",
    que: "Check the papers to enter some countries (visa, passport validity, forms, vaccines) without a whole trip",
    necesita: "account",
    pide: [
      {
        campo: "passports",
        forma: "list",
        de: "country",
        obligatorio: true,
        que: "The passport of each traveller, two letters, adults first",
      },
      {
        campo: "children",
        forma: "list",
        de: "integer",
        obligatorio: false,
        que: "The age of each child, in the order of the last passports",
      },
      { campo: "countries", forma: "list", de: "country", obligatorio: true, que: "The countries, two letters" },
      { campo: "dates", forma: "object", obligatorio: true, que: "{ check_in, check_out }, as YYYY-MM-DD" },
      NOMBRE_DEL_SITIO,
      LUGAR,
      TECHO,
    ],
    comprueba: ["ai", "ceiling", "your_button", "daily_cap", "fields"],
    gasta: "always",
    coste: "seat:papers",
    deja: "A check of the papers running, kept with the account; its number. Its table passes gate 2",
    lee: false,
    cambia: true,
    motor: "requirements",
    estado: "built",
    ruta: "POST /requisitos",
  },
  // ---------- las consultas sueltas de todos los motores (17.1)
  {
    clave: "list_checks",
    que: "Checks made with each engine on its own (papers, where to sleep, what to see), newest first, and their cost",
    necesita: "account",
    pide: [],
    comprueba: [],
    gasta: "never",
    coste: null,
    deja: "Each check: its engine, its number, what was asked, its state and what it spent",
    lee: true,
    cambia: false,
    estado: "built",
    ruta: "GET /consultas",
  },
  {
    clave: "requirements_state",
    que: "How a check of the papers is: working, or its table with what blocks and what to do",
    necesita: "account",
    pide: [{ campo: "n", forma: "integer", obligatorio: true, que: "The number of the check" }],
    comprueba: ["owner", "fields"],
    gasta: "never",
    coste: null,
    deja: "The check: what was asked, its state and its table",
    lee: true,
    cambia: false,
    motor: "requirements",
    estado: "built",
    ruta: "GET /requisitos/<n>",
  },

  // ---------- lo tuyo (16.5): un alojamiento que has visto tú y un vuelo con su captura
  {
    clave: "find_own_lodging",
    que: "Find in the lodging source a lodging the traveller found on their own, by its name or a link; code, no AI",
    necesita: "trip",
    pide: [
      { campo: "lodging", forma: "text", obligatorio: true, que: "The name (and where it is) or link they give" },
      {
        ...BASE,
        que: "Only on a trip with several bases, if known: the id of the base to look around; else around each",
      },
    ],
    momentos: CON_VERSION,
    comprueba: ["owner", "trip_state", "daily_cap", "fields"],
    gasta: "never",
    coste: null,
    deja: "The lodgings of the source with that name near the destination, to pick one; none if it is not there",
    lee: true,
    cambia: false,
    estado: "built",
    ruta: "POST /viajes/<id>/alojamiento/encontrar",
  },
  {
    clave: "add_own_lodging",
    que: "Add a lodging the traveller found on their own: found in the source, looked at, priced and marked as theirs",
    necesita: "trip",
    pide: [
      { campo: "lodging", forma: "text", obligatorio: true, que: "The name or link the traveller gives" },
      {
        campo: "choice",
        forma: "text",
        obligatorio: false,
        nulo: true,
        que: "The id of the one they picked, if several",
      },
      BASE,
      TECHO,
    ],
    momentos: CON_VERSION,
    comprueba: [...QUE_GASTA, "daily_cap", "fields"],
    gasta: "always",
    coste: "impact",
    deja: "A new version with the lodging as one more, marked as theirs, in its base; or that it is not in the source",
    lee: false,
    cambia: true,
    estado: "built",
    ruta: "POST /viajes/<id>/alojamiento/tuyo",
    deUnaBase: "una",
  },
  {
    clave: "flight_screenshot",
    que: "Keep the screenshot of a flight the traveller found in a comparison site; only the web uploads it; no AI",
    necesita: "trip",
    pide: [{ campo: "image", forma: "object", obligatorio: true, que: "{ type, data }: the image, in base64" }],
    momentos: CON_VERSION,
    comprueba: ["owner", "trip_state", "daily_cap", "fields"],
    gasta: "never",
    coste: null,
    deja: "The number of the screenshot, kept only for its owner",
    lee: false,
    cambia: false,
    estado: "built",
    ruta: "POST /viajes/<id>/transporte/captura",
    soloWeb: true,
  },
  {
    clave: "add_own_flight",
    que: "Add a flight the traveller found, from their screenshot: read, checked against the trip and marked as theirs",
    necesita: "trip",
    pide: [
      { campo: "screenshot", forma: "integer", obligatorio: true, que: "The number of the uploaded screenshot" },
      {
        campo: "price_for",
        forma: "integer",
        obligatorio: false,
        nulo: true,
        que: "For how many travellers the price is, if the screenshot does not show it: only the traveller says it",
      },
      TECHO,
    ],
    momentos: EN_EL_MAPA,
    comprueba: [...QUE_GASTA, "daily_cap", "fields"],
    gasta: "always",
    coste: "impact",
    deja: "The screenshot being read; if it fits the trip, a new version with that flight, marked as theirs",
    lee: false,
    cambia: true,
    estado: "built",
    ruta: "POST /viajes/<id>/transporte/tuyo",
  },
  // La ruta y los sitios, con un mensaje (16.6): construidas.
  {
    clave: "own_flight_state",
    que: "How the reading of the last flight screenshot is: working, read and in the trip, or why it does not fit",
    necesita: "trip",
    pide: [],
    comprueba: ["owner"],
    gasta: "never",
    coste: null,
    deja: "The reading: its state, what was read and why it does not fit, by keys",
    lee: true,
    cambia: false,
    estado: "built",
    ruta: "GET /viajes/<id>/transporte/tuyo",
  },
  // ---------- la ruta y los sitios, con un mensaje (16.6)
  {
    clave: "change_route",
    que: "Change the route with the traveller's words (a place to skip, one to sleep in); redo what stops being valid",
    necesita: "trip",
    pide: [
      {
        campo: "said",
        forma: "text",
        obligatorio: true,
        que: "The traveller's words about the route: their message or one whole sentence of it",
      },
      TECHO,
    ],
    momentos: CON_VERSION,
    comprueba: [...QUE_GASTA, "daily_cap", "fields"],
    gasta: "always",
    coste: "impact",
    boton: "go",
    deja: "A new version with the route redone, and what comes out of it; the open data sights and the papers stay",
    lee: false,
    cambia: true,
    estado: "built",
    ruta: "POST /viajes/<id>/ruta",
    cita: "said",
  },
  {
    clave: "add_sight",
    que: "Add a sight the traveller has seen, by its name, to their days; free. Several with that name: they choose",
    necesita: "trip",
    pide: [
      {
        campo: "sight",
        forma: "text",
        obligatorio: true,
        que: "The name of the sight, or its id to choose among several",
      },
      {
        campo: "day",
        forma: "integer",
        obligatorio: false,
        nulo: true,
        que: "Which day, from 0; none is the best one",
      },
    ],
    momentos: EN_EL_MAPA,
    comprueba: [...DE_UN_VIAJE, "daily_cap", "fields"],
    gasta: "never",
    coste: null,
    deja: "The sight in the traveller's days, chosen by them; its tickets are looked at with their button",
    lee: false,
    cambia: true,
    estado: "built",
    ruta: "POST /viajes/<id>/sitios",
  },
  {
    clave: "remove_sight",
    que: "Remove a sight from the traveller's days, by its name or id; free, and it does not come back on its own",
    necesita: "trip",
    pide: [{ campo: "sight", forma: "text", obligatorio: true, que: "The name or the id of one of the trip's sights" }],
    momentos: EN_EL_MAPA,
    comprueba: [...DE_UN_VIAJE, "fields"],
    gasta: "never",
    coste: null,
    deja: "The sight out of the traveller's days, as removed by them",
    lee: false,
    cambia: true,
    estado: "built",
    ruta: "POST /viajes/<id>/sitios/quitar",
  },
  // ---------- el motor del alojamiento, suelto (17.3)
  {
    clave: "search_lodging",
    que: "Search lodging for some dates and people, with their tastes, without a trip; the place by its name only",
    necesita: "account",
    pide: [
      NOMBRE_DEL_SITIO,
      {
        campo: "where",
        forma: "object",
        obligatorio: false,
        web: true,
        que: "{ name, country, centre, radius_m, box }: made by the web from the place the traveller picked",
      },
      { campo: "dates", forma: "object", obligatorio: true, que: "{ check_in, check_out }, as YYYY-MM-DD" },
      {
        campo: "who",
        forma: "object",
        obligatorio: true,
        que: "{ adults, children (their ages), rooms, passport (two letters), currency (three letters) }",
      },
      {
        campo: "tastes",
        forma: "list",
        de: "object",
        obligatorio: false,
        que: "{ thing, weight }: views, gym, pool, space, light, bathroom or new; must, like or indifferent",
      },
      LUGAR,
      TECHO,
    ],
    comprueba: ["ai", "ceiling", "your_button", "daily_cap", "fields"],
    gasta: "always",
    coste: "seat:lodging-viewer",
    deja: "A search for lodging running, kept with the account; its number. Gate 4 on the search, gate 5 on each look",
    lee: false,
    cambia: true,
    motor: "lodging",
    estado: "built",
    ruta: "POST /alojamiento",
  },
  {
    clave: "lodging_search_state",
    que: "How a search for lodging is: working, or its lodgings with their price and what was left out",
    necesita: "account",
    pide: [{ campo: "n", forma: "integer", obligatorio: true, que: "The number of the search" }],
    comprueba: ["owner", "fields"],
    gasta: "never",
    coste: null,
    deja: "The search: what was asked, its state and its lodgings",
    lee: true,
    cambia: false,
    motor: "lodging",
    estado: "built",
    ruta: "GET /alojamiento/<n>",
  },
  // ---------- el motor de las actividades, suelto (17.4)
  {
    clave: "find_activities",
    que: "What to see on some dates, without a whole trip; the place from one of their trips or by its name only",
    necesita: "account",
    pide: [
      { campo: "dates", forma: "object", obligatorio: true, que: "{ check_in, check_out }, as YYYY-MM-DD" },
      {
        campo: "travellers",
        forma: "object",
        obligatorio: true,
        que: "{ adults, children }: how many adults, and the age of each child, for the ticket prices",
      },
      {
        campo: "looking_for",
        forma: "list",
        de: "text",
        obligatorio: true,
        lista: [...TOQUES_DE_BUSCAR.en, ...TOQUES_DE_BUSCAR.es],
        que: "What the traveller looks for: only values of its list, in English or Spanish; may be empty",
      },
      { campo: "pace", forma: "text", obligatorio: true, que: "calm, normal or full" },
      { campo: "language", forma: "text", obligatorio: true, que: "The traveller's language, two letters" },
      { campo: "currency", forma: "text", obligatorio: true, que: "The currency they see prices in, three letters" },
      {
        campo: "trip",
        forma: "text",
        obligatorio: false,
        nulo: true,
        que: "The id of one of their trips: the place is its destination, taken by the house; not with place_name",
      },
      NOMBRE_DEL_SITIO,
      LUGAR,
      TECHO,
    ],
    comprueba: ["ai", "ceiling", "your_button", "daily_cap", "fields"],
    gasta: "always",
    coste: "seat:sights-picker",
    deja:
      "A search of what to see running, kept with the account; its number. Its choice passes gate 9 and its " +
      "tickets gate 13",
    lee: false,
    cambia: true,
    motor: "activities",
    estado: "built",
    ruta: "POST /actividades",
  },
  {
    clave: "activities_state",
    que: "How a search of what to see is: working, or its days with each stop, its ticket and its opening hours",
    necesita: "account",
    pide: [{ campo: "n", forma: "integer", obligatorio: true, que: "The number of the search" }],
    comprueba: ["owner", "fields"],
    gasta: "never",
    coste: null,
    deja: "The search: what was asked, its state and its days",
    lee: true,
    cambia: false,
    motor: "activities",
    estado: "built",
    ruta: "GET /actividades/<n>",
  },
];

/** Los motores que se pueden usar sueltos, sin un viaje entero. Los vuelos no son uno (el PM, 30-nov; 3.7). */
export const CLAVES_DE_MOTOR = ["requirements", "lodging", "activities"] as const;
export type ClaveDeMotor = (typeof CLAVES_DE_MOTOR)[number];

/**
 * Los topes del motor de los requisitos, de partida: cuántas consultas por cuenta en unas horas, y cuántos días vale
 * una consulta para pasar a un viaje (los requisitos cambian: una de hace más no se reutiliza); y lo que admite lo
 * pedido.
 */
export const REQUISITOS = { deUnaCuenta: 10, horas: 24, diasQueVale: 7, viajeros: 9, paises: 5, diasDeViaje: 366 };

/**
 * Los topes del motor del alojamiento, de partida (el PM, 1-dic): cuántas búsquedas por cuenta en unas horas, y
 * cuántos días vale una para pasar a un viaje (los precios cambian); el radio con que se busca alrededor de un punto
 * si no se dice otro, el mismo que en un viaje; y a cuántos se pide precio como mucho, los mismos que en el primer
 * vistazo (`PRECIOS_DEL_VISTAZO`): con una ciudad grande, pasan el primer escalón cientos.
 */
export const ALOJAMIENTO_SUELTO = { deUnaCuenta: 10, horas: 24, diasQueVale: 2, radioDePartida: 1500, precios: 100 };

/**
 * Los topes del motor de las actividades, de partida: cuántas consultas por cuenta en unas horas, y cuántos días vale
 * una para pasar a un viaje (lo que cuesta entrar y cuándo abre cambian con menos prisa que un precio de hotel).
 */
export const ACTIVIDADES_SUELTAS = { deUnaCuenta: 10, horas: 24, diasQueVale: 7 };

/**
 * La forma común de un motor suelto (17.1), en datos. Lo que hace cada uno está en su archivo de la casa, y lo común
 * (dónde vive una consulta, su estado, su tope, su botón y cómo pasa a un viaje), en `agent/launcher/motor.ts`, con su
 * receta.
 */
export type Motor = {
  clave: ClaveDeMotor;
  que: string;
  /** Lo mínimo que pide, por su nombre: lo que no está aquí no hace falta. */
  pide: readonly string[];
  /** Los asientos que trabajan en él (y el código que les da el material). */
  asientos: readonly string[];
  /** Sus acciones, por su clave: la que pide una consulta (gasta, con el botón del viajero) y la que la mira. */
  acciones: readonly string[];
  estado: "built" | "to_build";
  /** Su punto del plan, si está por construir. */
  punto?: string;
  /** Su carpeta en la mesa, dentro de las consultas de cada dueño: `consultas/<dueño>/<carpeta>/<n>/`. */
  carpeta: string;
  /** Su pantalla, como se la dice la web al conductor (`PANTALLAS_DEL_CHAT`): `ref` es el número de la consulta. */
  pantalla: string;
  /** El campo de lo que deja, con la misma forma que su parte de un viaje entero. */
  deja: string;
  /** Cuántas consultas por cuenta en unas horas, y cuántos días vale una hecha para pasar a un viaje. */
  tope: { deUnaCuenta: number; horas: number; diasQueVale: number };
};

export const MOTORES: readonly Motor[] = [
  {
    clave: "requirements",
    que: "The papers to enter some countries, for some passports and some dates",
    pide: ["passports", "countries", "dates"],
    asientos: ["papers"],
    acciones: ["check_requirements", "requirements_state"],
    estado: "built",
    carpeta: "requisitos",
    pantalla: "requirements",
    deja: "papers",
    tope: { deUnaCuenta: REQUISITOS.deUnaCuenta, horas: REQUISITOS.horas, diasQueVale: REQUISITOS.diasQueVale },
  },
  {
    clave: "lodging",
    que: "Where to sleep somewhere, for some dates and some people, with their tastes",
    pide: ["where", "dates", "who", "tastes"],
    asientos: ["lodging-viewer"],
    acciones: ["search_lodging", "lodging_search_state"],
    estado: "built",
    carpeta: "alojamiento",
    pantalla: "lodging_search",
    deja: "lodgings",
    tope: {
      deUnaCuenta: ALOJAMIENTO_SUELTO.deUnaCuenta,
      horas: ALOJAMIENTO_SUELTO.horas,
      diasQueVale: ALOJAMIENTO_SUELTO.diasQueVale,
    },
  },
  {
    clave: "activities",
    que: "What to do somewhere on some dates: the sights, the ones picked and their tickets",
    pide: ["place", "dates", "travellers", "looking_for", "pace"],
    asientos: ["sights-picker", "tickets"],
    acciones: ["find_activities", "activities_state"],
    estado: "built",
    carpeta: "actividades",
    pantalla: "activities_search",
    deja: "activities",
    tope: {
      deUnaCuenta: ACTIVIDADES_SUELTAS.deUnaCuenta,
      horas: ACTIVIDADES_SUELTAS.horas,
      diasQueVale: ACTIVIDADES_SUELTAS.diasQueVale,
    },
  },
];

/** Un motor por su clave, o null. */
export const motorDe = (clave: string): Motor | null => MOTORES.find((m) => m.clave === clave) ?? null;

/**
 * El botón que espera: lo que pidió el conductor y gasta queda guardado con su impacto hasta que el viajero lo pulsa,
 * una sola vez, o hasta que caduca. Cuántos puede haber a la vez por cuenta, de partida.
 */
export const BOTONES = { minutos: 30, deUnaCuenta: 20 };

/** Una acción por su clave, o null si no está en la lista. */
export const accionDe = (clave: string): Accion | null => ACCIONES.find((a) => a.clave === clave) ?? null;

/**
 * Los campos de lo pedido que son del viajero y van con su botón: el techo, el botón mismo y, de un vuelo suyo, para
 * cuántos es el precio («si la captura no dice para cuántos es el precio, lo dice el viajero», 1-dic); y el sitio que
 * eligió en el mapa para un motor suelto (17.1). El conductor no los pone: la casa se los quita.
 */
export const CAMPOS_DEL_VIAJERO: readonly string[] = ["ceiling", "go", "go_ahead", "price_for", "place"];

/**
 * La cita del viajero (16.6): su mensaje entero o una frase suya entera, de signo a signo, y con un largo mínimo, en
 * letras sin contar espacios ni signos. Una frase acaba en un punto, un cierre de exclamación o de interrogación, un
 * punto y coma, dos puntos o un salto de línea; una coma no la parte.
 */
export const CITA = { letras: 6 };

/** Una línea de lo que va a hacer un botón: su campo (con su camino si va dentro de otro), su valor y, si se sabe, su
 * nombre; `quote` si son las palabras del viajero. */
export type LineaDelResumen = {
  field: string;
  value: string | number | boolean | (string | number | boolean)[];
  name?: string;
  quote?: true;
};

/** Lo más que dice un resumen: líneas, letras de un valor, elementos de una lista y cuánto baja dentro de un objeto. */
export const RESUMEN = { lineas: 16, letras: 400, elementos: 12, hondo: 3 };

/**
 * Lo pedido en un botón, campo a campo, hecho por el código: los campos de la fila, en su orden, sin los del viajero;
 * lo que va dentro de un objeto, por su camino (`dates.check_in`); lo largo, cortado; y el nombre de un identificador
 * si el código lo sabe (`nombres`, del viaje). La cita del viajero va como su cita. Lo que no es de la fila no entra.
 */
export function resumenDeLoPedido(
  a: Accion,
  pedido: Record<string, unknown>,
  nombres: Readonly<Record<string, string>> = {},
): LineaDelResumen[] {
  const lineas: LineaDelResumen[] = [];
  const corto = (t: string): string => (t.length > RESUMEN.letras ? t.slice(0, RESUMEN.letras) : t);
  const escalar = (v: unknown): v is string | number | boolean =>
    typeof v === "string" || typeof v === "boolean" || (typeof v === "number" && Number.isFinite(v));
  const nombre = (v: unknown): { name?: string } =>
    typeof v === "string" && Object.hasOwn(nombres, v) ? { name: corto(nombres[v]) } : {};
  const pon = (campo: string, v: unknown, hondo: number, cita: boolean): void => {
    if (lineas.length >= RESUMEN.lineas || v === undefined || v === null) return;
    if (escalar(v)) {
      const valor = typeof v === "string" ? corto(v) : v;
      lineas.push({ field: campo, value: valor, ...nombre(v), ...(cita ? { quote: true as const } : {}) });
      return;
    }
    if (Array.isArray(v)) {
      if (v.every(escalar)) {
        lineas.push({
          field: campo,
          value: v.slice(0, RESUMEN.elementos).map((x) => (typeof x === "string" ? corto(x) : x)),
        });
        return;
      }
      v.slice(0, RESUMEN.elementos).forEach((x, i) => pon(`${campo}.${i + 1}`, x, hondo + 1, false));
      return;
    }
    if (typeof v === "object" && hondo < RESUMEN.hondo)
      for (const [k, x] of Object.entries(v as Record<string, unknown>)) pon(`${campo}.${k}`, x, hondo + 1, false);
  };
  for (const c of a.pide)
    if (!CAMPOS_DEL_VIAJERO.includes(c.campo) && c.web !== true) pon(c.campo, pedido[c.campo], 0, a.cita === c.campo);
  return lineas;
}
