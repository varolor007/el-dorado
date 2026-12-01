// El cuaderno de arreglos (16.7): sus topes, sus nombres y su lista cerrada de reglas. Cada asiento tiene el suyo, en
// la mesa, fuera del repositorio. Lo que es del PM (cuántas entradas, cuánto vive una, cuántas veces hacen falta para
// avisarle) está aquí con lo más prudente.
//
// Al cuaderno no entra ningún texto de una IA ni de un viaje: entra cuál regla de una puerta se rompió y se arregló.
// La regla de un rojo la deduce la casa por cómo lo escribe la puerta (`REGLAS`, más abajo), y lo que recibe el
// asiento es la indicación de la casa para esa regla, escrita aquí. Un rojo cuya regla no está en la lista no se
// guarda: se cuenta, para saber qué reglas faltan. Añadir una regla es añadir una línea a la lista.

/** La carpeta de la mesa donde viven los cuadernos, uno por asiento, y la lista para el PM. */
export const CUADERNOS = "cuadernos";
/** La lista para el PM: los rojos que se arreglan una y otra vez en un mismo asiento. */
export const PARA_EL_PM = "para-el-pm.json";
/** Cómo se llama el cuaderno en el material de un asiento, y en el del conductor cuando mira ese asiento. */
export const EN_EL_MATERIAL = "house-fixes.json";
export const EN_EL_DEL_CONDUCTOR = "seat-fixes.json";

/** Cuántas entradas guarda el cuaderno de un asiento. Con una más, se va la que hace más que no se vio. */
export const ENTRADAS_POR_ASIENTO = 12;
/** Cuántas reglas de una parada entran, como mucho, de un mismo arreglo: una por entrada. */
export const ROJOS_POR_ARREGLO = 3;
/** Cuántos días vale una entrada desde la última vez que se arregló con ella. Después, ni se da ni se guarda. */
export const DIAS_DE_UNA_ENTRADA = 90;
/**
 * De dónde salió cada entrada (viaje, run y puesto): se guardan las últimas, para la prueba que va al PM. Y lo mismo
 * de los rojos que no tenían su regla en la lista: dónde mirarlos para escribir la que falta.
 */
export const ORIGENES_POR_ENTRADA = 10;
/** Cuántas veces se arregla el mismo rojo en un asiento para que vaya a la lista para el PM. */
export const VECES_PARA_EL_PM = 3;
/** Lo que pesa, como mucho, el cuaderno que se le da a un asiento, en letras. Lo que no cabe, no va. */
export const PESO_AL_ASIENTO = 6000;

/** Lo que pasó con un arreglo al ir al cuaderno, por claves: queda en lo que dejó el conductor de esa llamada. */
export const AL_CUADERNO = [
  // Guardado: la vuelta pasó todas sus puertas, y el rojo y la indicación pasaron su comprobación.
  "saved",
  // La vuelta de más no pasó sus puertas (o no entregó): no es un arreglo.
  "not_fixed",
  // La parada no venía de un rojo de una puerta (el asiento no entregó): el cuaderno solo sale de los rojos.
  "not_from_a_gate",
  // Ninguno de los rojos que arregló tiene su regla en la lista: no se guarda nada, y se cuenta.
  "rule_not_in_list",
  // El run no vive en una mesa: no hay dónde guardarlo.
  "no_table",
] as const;
export type AlCuaderno = (typeof AL_CUADERNO)[number];

/**
 * Cómo escribe una puerta un rojo de una regla: su frase (`que`), con `{}` donde la puerta pone algo suyo (un
 * archivo, un número, un campo), y en qué puertas está (el nombre de su archivo en `agent/gates/`), para que la
 * prueba mire que la frase sigue ahí. Si lleva `donde`, solo vale para un rojo que señala ese sitio.
 */
export type ComoLoDice = { que: string; puertas: string[]; donde?: string };

/**
 * Una regla de las puertas, en la lista cerrada del cuaderno: su nombre (lo único que se guarda), cómo la escriben
 * las puertas y la indicación de la casa para cumplirla, en inglés, como los contratos. Es lo que recibe el asiento.
 */
export type Regla = { id: string; rojos: ComoLoDice[]; hint: string };

const METODO = ["puerta_metodo"];
/** Las puertas de cada asiento que comprueban la forma de su entrega con las mismas frases. */
const DE_FORMA = ["puerta_como_es", "puerta_cruce", "puerta_dias", "puerta_explica", "puerta_guia", "puerta_ruta"];

/**
 * La lista cerrada: por cada regla, la indicación de la casa. Empieza con la puerta de todos (el método, que tiene
 * cada asiento) y con las reglas de forma que repiten las puertas de cada asiento. Las demás se añaden cuando se vea
 * que hacen falta (`node agent/launcher/cuaderno.ts lista` dice cuántos rojos se quedaron sin su regla, y dónde).
 */
export const REGLAS: readonly Regla[] = [
  // La puerta de todos.
  {
    id: "method.plain-files-only",
    rojos: [
      { que: "es un enlace a otro sitio: en un puesto no puede haber", puertas: METODO },
      { que: "no es un archivo ni una carpeta", puertas: METODO },
    ],
    hint: "Write only plain files inside out/: no links to other places and nothing that is not a file or a folder.",
  },
  {
    id: "method.small-files",
    rojos: [{ que: "pesa {} bytes, y caben {}", puertas: METODO }],
    hint:
      "Keep each file you write in out/ small: notes and computations are short lines, never copies of the " +
      "material. Write only what the method asks for.",
  },
  {
    id: "method.every-step-file",
    rojos: [{ que: "falta el archivo de este paso", puertas: METODO }],
    hint:
      "Every step of the method leaves its own file in out/, with its exact name from contract/common/METHOD.md, " +
      "and the delivery goes in out/delivery.json. Write all of them, even when a step has little to say.",
  },
  {
    id: "method.no-empty-step-file",
    rojos: [{ que: "el archivo de este paso está vacío", puertas: METODO }],
    hint: "No step file is empty: when a step has little to say, write one short line that says so.",
  },
  {
    id: "method.steps-in-order",
    rojos: [{ que: "se escribió antes que {}: los pasos van en su orden y no se vuelve atrás", puertas: METODO }],
    hint:
      "Write the step files in their order, one after the other, and never go back to rewrite an earlier one: " +
      "what you find late goes in the step you are in.",
  },
  {
    id: "method.only-method-files",
    rojos: [{ que: "no es un archivo del método", puertas: METODO }],
    hint: "In out/ write only the files of the method, with their exact names: no drafts and no other files.",
  },
  {
    id: "method.material-is-read-only",
    rojos: [
      { que: "la casa lo dio y ya no está", puertas: METODO },
      { que: "la casa lo dio y se ha cambiado", puertas: METODO },
      { que: "no lo dio la casa: se escribió", puertas: METODO },
      { que: "se escribió fuera de la salida", puertas: METODO },
    ],
    hint:
      "Your contract and your material are read only: never change, move or delete them, and never write next to " +
      "them. Everything you write goes in out/.",
  },
  {
    id: "method.acknowledge-every-piece",
    rojos: [{ que: "no acusa la pieza {}", puertas: METODO }],
    hint:
      "The acknowledgement names every file and folder at the top of in/, each with its exact name, and says " +
      "what it holds.",
  },
  {
    id: "method.note-label",
    rojos: [
      { que: "la nota no acaba con su etiqueta: seen, deduced o assumed", puertas: METODO },
      { que: "no hay ninguna nota con la forma del método", puertas: METODO },
    ],
    hint:
      "Every note in out/3-notes.md starts with a dash and ends with its label in brackets: seen, deduced or " +
      "assumed. A seen note puts its source in brackets just before its label.",
  },
  {
    id: "method.seen-note-source",
    rojos: [
      { que: "la nota dice que lo vio y no dice en qué archivo", puertas: METODO },
      { que: "la nota cita {}, que no es de su material", puertas: METODO },
    ],
    hint:
      "A seen note names the file of your material it comes from, in brackets before its label, with its exact " +
      "path from in/ or contract/, as your acknowledgement lists it. Never the whole of in/, never a file you wrote.",
  },
  {
    id: "method.cited-pages-opened",
    rojos: [
      { que: "la nota cita la página {}, y este asiento no sale a internet", puertas: METODO },
      { que: "la nota cita la página {}, que ni se abrió ni se intentó abrir", puertas: METODO },
      {
        que: "la nota nombra la página {}, que ni se abrió ni se intentó abrir ni venía en su material",
        puertas: METODO,
      },
      { que: "el dato cita la página {}, {}", puertas: METODO },
    ],
    hint:
      "Cite a web page only if it came in your material or you opened it yourself in this pass. A seat without " +
      "internet cites only files of its material. Never write an address you did not open.",
  },
  {
    id: "delivery.valid-json",
    rojos: [{ que: "la entrega no es JSON válido", puertas: METODO }],
    hint: "out/delivery.json is one valid JSON object and nothing else: no comments, no text around it.",
  },
  {
    id: "delivery.one-object",
    rojos: [
      { que: "la entrega no es un objeto", puertas: [...METODO, ...DE_FORMA] },
      {
        que: "no es un objeto",
        donde: "delivery",
        puertas: ["puerta_calendario", "puerta_destino", "puerta_entradas", "puerta_escucha", "puerta_papeles"],
      },
    ],
    hint: "out/delivery.json is one JSON object, with the fields of your DELIVERY.md at its top.",
  },
  {
    id: "delivery.seat-name",
    rojos: [
      { que: "la entrega no dice que es de {}", puertas: METODO },
      { que: "no es la entrega del del calendario", puertas: ["puerta_calendario"] },
      { que: "no es la del que lee la captura", puertas: ["puerta_captura"] },
      { que: "la entrega no es del que mira el alojamiento", puertas: ["puerta_como_es"] },
      { que: "la entrega no es del asiento que cruza", puertas: ["puerta_cruce"] },
      { que: "no es la entrega del que conoce el destino", puertas: ["puerta_destino"] },
      { que: "la entrega no es del asiento que elige los sitios", puertas: ["puerta_dias"] },
      { que: "no es la entrega del de las entradas", puertas: ["puerta_entradas"] },
      { que: "no es la entrega del que escucha", puertas: ["puerta_escucha"] },
      { que: "la entrega no es del asiento que explica", puertas: ["puerta_explica"] },
      { que: "la entrega no es del que escribe la guía", puertas: ["puerta_guia"] },
      { que: "no es la entrega del de moverse", puertas: ["puerta_moverse"] },
      { que: "no es la entrega del de los papeles", puertas: ["puerta_papeles"] },
      { que: "no es la del que mira el alojamiento", puertas: ["puerta_respuesta"] },
      { que: "la entrega no es del asiento de la ruta", puertas: ["puerta_ruta"] },
    ],
    hint:
      "The field seat of out/delivery.json is always the name of your own seat, exactly as your DELIVERY.md " +
      "writes it.",
  },
  // La forma de la entrega, con las mismas frases en las puertas de cada asiento.
  {
    id: "shape.every-field",
    rojos: [
      { que: "falta en la entrega", puertas: DE_FORMA },
      { que: "falta", puertas: ["puerta_respuesta"] },
    ],
    hint: "Your delivery carries every field your DELIVERY.md lists, with its exact name, even when it is empty.",
  },
  {
    id: "shape.only-its-fields",
    rojos: [{ que: "no es de la entrega", puertas: [...DE_FORMA, "puerta_entradas"] }],
    hint:
      "Your delivery carries only the fields your DELIVERY.md lists, with their exact names: none added and none " +
      "renamed.",
  },
  {
    id: "shape.objects",
    rojos: [
      {
        que: "no es un objeto",
        puertas: ["puerta_calendario", "puerta_destino", "puerta_entradas", "puerta_escucha"],
      },
    ],
    hint: "Each item your DELIVERY.md shows as an object is a JSON object with its own fields, not a text or a list.",
  },
  {
    id: "shape.lists",
    rojos: [
      { que: "no es una lista", puertas: [...DE_FORMA, "puerta_entradas", "puerta_moverse", "puerta_respuesta"] },
      { que: "falta, o no es una lista", puertas: ["puerta_explica", "puerta_papeles"] },
      {
        que: "falta, o no es una lista: una lista vacía también se dice",
        puertas: ["puerta_calendario", "puerta_destino"],
      },
      { que: "falta, o no es una lista corta: una lista vacía también se dice", puertas: ["puerta_escucha"] },
    ],
    hint:
      "Each field your DELIVERY.md shows as a list is always there and always a JSON list: with nothing in it, an " +
      "empty list, never null, a text or missing.",
  },
  {
    id: "shape.unknowns-are-sentences",
    rojos: [
      {
        que: "cada cosa que no se sabe va en una frase",
        puertas: ["puerta_como_es", "puerta_cruce", "puerta_dias", "puerta_ruta"],
      },
    ],
    hint: "Each item of the field unknowns is one plain sentence, as a text: never an object, a number or empty.",
  },
  {
    id: "shape.no-blank-text",
    rojos: [{ que: "está en blanco", puertas: ["puerta_como_es", "puerta_explica", "puerta_guia"] }],
    hint:
      "A text field your DELIVERY.md asks for is never blank: write what it asks for, or say plainly what is not " +
      "known.",
  },
];
