// El chat con el conductor en la web (16.4), sin pantalla: lo que la web le dice de lo que tienes delante, cómo lee
// lo hablado que le da la casa, dónde se ve lo que hizo cada acción y que cada clave tiene su frase en cada idioma.

import assert from "node:assert/strict";
import { test } from "node:test";
import { ACCIONES } from "../../agent/data/acciones.ts";
import { CLAVES_DEL_CHAT } from "../../agent/data/chat.ts";
import { NO_ENTRO } from "../../agent/launcher/captura.ts";
import {
  caducado,
  clavesDeCara,
  comoQuedaLaLectura,
  cambiaElViaje,
  CLAVES_DE_PANTALLA,
  conMapa,
  dondeSeVe,
  esperaTuBoton,
  hechasQueCambian,
  LETRAS_DE_UN_MENSAJE,
  loHabladoQueVale,
  loQueMandas,
  NO_ENTRO_EN_LA_WEB,
  pantallaDelPlan,
  rutaDeLoHablado,
  type EnElPlan,
  type LecturaEnLaWeb,
  type Mensaje,
} from "../../web/src/lib/chat.ts";
import { IDIOMAS, TEXTOS } from "../../web/src/lib/textos.ts";

const VIAJE = "2031-01-02-abc123";
const EN_EL_VIAJE: EnElPlan = {
  etapa: "viaje",
  pestana: "days",
  dia: null,
  parada: null,
  ficha: null,
  transporte: false,
  cambios: false,
};

test("cada pantalla del mapa dice su clave, y la pieza abierta más concreta gana", () => {
  assert.deepEqual(pantallaDelPlan({ ...EN_EL_VIAJE, etapa: "mundo" }), { at: "world", ref: null });
  assert.deepEqual(pantallaDelPlan({ ...EN_EL_VIAJE, etapa: "preguntas" }), { at: "start", ref: null });
  assert.deepEqual(pantallaDelPlan({ ...EN_EL_VIAJE, etapa: "vistazo" }), { at: "first_look", ref: null });
  assert.deepEqual(pantallaDelPlan({ ...EN_EL_VIAJE, etapa: "casa" }), { at: "research", ref: null });
  assert.deepEqual(pantallaDelPlan({ ...EN_EL_VIAJE, etapa: "vivo" }), { at: "research", ref: null });
  assert.deepEqual(pantallaDelPlan(EN_EL_VIAJE), { at: "trip", ref: null });
  // El día va desde 1, como lo cuenta el viajero.
  assert.deepEqual(pantallaDelPlan({ ...EN_EL_VIAJE, dia: 1 }), { at: "day", ref: "2" });
  assert.deepEqual(pantallaDelPlan({ ...EN_EL_VIAJE, dia: 1, parada: "p-7" }), { at: "stop", ref: "p-7" });
  assert.deepEqual(pantallaDelPlan({ ...EN_EL_VIAJE, dia: 1, parada: "p-7", ficha: "a-3" }), {
    at: "lodging",
    ref: "a-3",
  });
  assert.deepEqual(pantallaDelPlan({ ...EN_EL_VIAJE, transporte: true }), { at: "transport", ref: null });
  assert.deepEqual(pantallaDelPlan({ ...EN_EL_VIAJE, ficha: "a-3", cambios: true }), { at: "change", ref: null });
  for (const [pestana, at] of [
    ["stay", "stay"],
    ["money", "money"],
    ["there", "there"],
    ["notes", "notes"],
    ["book", "closing"],
  ] as const)
    assert.deepEqual(pantallaDelPlan({ ...EN_EL_VIAJE, pestana, dia: 0 }), { at, ref: null });
  // Toda clave que sale de aquí está en la lista que lee el conductor.
  assert.ok(CLAVES_DE_PANTALLA.includes("closing"));
  assert.equal(conMapa("day"), true);
  assert.equal(conMapa("trips"), false);
  assert.equal(conMapa(null), false);
});

test("lo hablado se lee con su forma: lo que no la tiene se queda fuera, y en el orden de sus números", () => {
  assert.equal(loHabladoQueVale(null), null);
  assert.equal(loHabladoQueVale({ messages: "no" }), null);
  const h = loHabladoQueVale({
    messages: [
      {
        n: 2,
        who: "dorado",
        at: "2031-01-02T10:00:05Z",
        text: null,
        keys: ["needs_button", 4],
        actions: [
          {
            key: "day_message",
            state: "your_button",
            why: null,
            button: { id: "abc123", impact: {}, expires: "2031-01-02T10:30:00Z" },
          },
          { key: "close", state: "refused", why: "not_now", button: null },
          { key: "look_tickets", state: "who_knows" },
          { key: "guide", state: "your_button", button: { id: "../x", impact: {}, expires: "mañana" } },
        ],
      },
      {
        n: 1,
        who: "you",
        at: "2031-01-02T10:00:00Z",
        text: "menos museos",
        keys: [],
        actions: [{ key: "close", state: "done" }],
      },
      { n: "3", who: "dorado" },
      { n: 4, who: "alguien" },
    ],
    working: true,
    spent: { usd: 0.12, known: false },
  });
  assert.ok(h !== null);
  assert.deepEqual(
    h.messages.map((m) => m.n),
    [1, 2],
  );
  assert.deepEqual(h.messages[0].actions, [], "lo que dices tú no lleva acciones");
  assert.equal(h.messages[1].text, null);
  assert.deepEqual(h.messages[1].keys, ["needs_button"]);
  assert.deepEqual(
    h.messages[1].actions.map((a) => [a.key, a.state, a.button?.id ?? null]),
    [
      ["day_message", "your_button", "abc123"],
      ["close", "refused", null],
      // Un botón sin su forma no se enseña: sin él, no hay nada que pulsar.
      ["guide", "your_button", null],
    ],
  );
  assert.deepEqual([h.working, h.spent], [true, { usd: 0.12, known: false }]);
  assert.deepEqual(loHabladoQueVale({ messages: [] })?.spent, { usd: 0, known: true });
});

test("solo una acción hecha que no solo lee cambia tu viaje, y entonces la pantalla de detrás se pone al día", () => {
  for (const a of ACCIONES) assert.equal(cambiaElViaje(a.clave), !a.lee, a.clave);
  const h = loHabladoQueVale({
    messages: [
      {
        n: 2,
        who: "dorado",
        actions: [
          { key: "trip_state", state: "done" },
          { key: "day_message", state: "done" },
          { key: "close", state: "refused", why: "not_now" },
          { key: "look_tickets", state: "your_button" },
        ],
      },
    ],
  });
  assert.ok(h !== null);
  assert.deepEqual(hechasQueCambian(h), ["2:1"]);
});

test("lo hecho se ve donde está: el día, dónde dormir, el transporte, cerrar o tu guía, y en tu idioma", () => {
  assert.equal(dondeSeVe("day_message", VIAJE), `/plan?trip=${VIAJE}&at=trip&tab=days`);
  assert.equal(dondeSeVe("other_lodging", VIAJE), `/plan?trip=${VIAJE}&at=trip&tab=stay`);
  assert.equal(dondeSeVe("choose_transport", VIAJE), `/plan?trip=${VIAJE}&at=transport`);
  assert.equal(dondeSeVe("close", VIAJE), `/plan?trip=${VIAJE}&at=trip&tab=book`);
  assert.equal(dondeSeVe("guide", VIAJE, "es"), `/guide?trip=${VIAJE}&lang=es`);
  assert.equal(dondeSeVe("change_request", VIAJE), `/plan?trip=${VIAJE}&at=trip`);
  assert.equal(dondeSeVe("list_trips", null, "es"), "/trips?lang=es");
  // Sin viaje, o con uno que no tiene su forma, una acción de un viaje no lleva a ninguna parte.
  assert.equal(dondeSeVe("day_message", null), null);
  assert.equal(dondeSeVe("day_message", "../cuenta"), null);
  // Una consulta suelta (17.1) se ve en su pantalla, por su número; sin él, no hay dónde. Una clave que no está en la
  // lista, tampoco.
  assert.equal(dondeSeVe("check_requirements", null), null);
  assert.equal(dondeSeVe("check_requirements", null, "es", "3"), "/plan?engine=requirements&check=3&lang=es");
  assert.equal(dondeSeVe("requirements_state", VIAJE, null, "12"), "/plan?engine=requirements&check=12");
  assert.equal(dondeSeVe("requirements_state", null, null, "../1"), null);
  assert.equal(dondeSeVe("list_checks", null), "/trips");
  assert.equal(dondeSeVe("otra_cosa", VIAJE), null);
});

test("un botón caducado lo dice, y uno sin fecha que se entienda no vale", () => {
  const ahora = Date.parse("2031-01-02T10:10:00Z");
  assert.equal(caducado("2031-01-02T10:30:00Z", ahora), false);
  assert.equal(caducado("2031-01-02T10:00:00Z", ahora), true);
  assert.equal(caducado("pronto", ahora), true);
});

test("tu mensaje va con lo que tienes delante, sin espacios de más y con su largo", () => {
  assert.deepEqual(loQueMandas("  menos museos ", { trip: VIAJE, at: "day", ref: "2" }), {
    trip: VIAJE,
    screen: { at: "day", ref: "2" },
    said: "menos museos",
  });
  assert.deepEqual(loQueMandas("hola", null), { trip: null, screen: null, said: "hola" });
  assert.equal(loQueMandas("x".repeat(LETRAS_DE_UN_MENSAJE + 50), null).said.length, LETRAS_DE_UN_MENSAJE);
  assert.equal(rutaDeLoHablado(null), "chat");
  assert.equal(rutaDeLoHablado(VIAJE), `chat?trip=${VIAJE}`);
});

for (const idioma of IDIOMAS) {
  const c = TEXTOS[idioma].chat;
  test(`el chat sabe decir cada acción de la casa y cada pantalla, con sus palabras (${idioma})`, () => {
    for (const a of ACCIONES) assert.ok((c.acciones[a.clave] ?? "") !== "", a.clave);
    for (const at of CLAVES_DE_PANTALLA) assert.ok((c.pantallas[at] ?? "") !== "", at);
    // Por qué no se hizo: cada clave conocida, con su frase; una desconocida, con la de siempre.
    const deSiempre = c.porQue("otra_clave");
    for (const clave of ["not_now", "already_running", "no_key", "no_ai", "not_built", "too_many_changes"])
      assert.notEqual(c.porQue(clave), deSiempre, clave);
    assert.equal(c.porQue(null), deSiempre);
    // Lo que dice la casa sin texto, por sus claves, y lo que falla al mandar.
    for (const clave of ["words_gate", "needs_button", "refused", "done"]) assert.ok(c.claves[clave], clave);
    assert.notEqual(c.fallo("no_ai"), c.fallo("otra_clave"));
    assert.match(c.llevas("$0.12", false), /0\.12/);
  });
}

// La costura entre la casa del chat (16.3) y su web (16.4): se hicieron a la vez y cada una puso sus claves.
test("cada clave que manda la casa del chat tiene su frase en la web, en cada idioma", () => {
  for (const idioma of IDIOMAS)
    for (const clave of CLAVES_DEL_CHAT)
      assert.ok((TEXTOS[idioma].chat.claves[clave] ?? "").length > 0, `falta la frase de «${clave}» en ${idioma}`);
});

// ---------- los flecos de la web del bloque 16 (1-dic)

test("un mensaje sin texto con un botón esperando dice que lo necesita, no que lo escrito no pasó", () => {
  const boton = { key: "change_dates", state: "your_button" as const, why: null, button: null };
  const rechazada = { key: "add_sight", state: "refused" as const, why: "not_now", button: null };
  const hecha = { key: "trip_state", state: "done" as const, why: null, button: null };
  const sin = (actions: Mensaje["actions"], keys = ["words_not_shown"]) => ({ text: null, keys, actions });
  assert.deepEqual(clavesDeCara(sin([boton])), ["needs_button"]);
  assert.deepEqual(clavesDeCara(sin([hecha, boton, rechazada])), ["needs_button"]);
  assert.deepEqual(clavesDeCara(sin([rechazada])), ["refused"]);
  // Solo sin nada esperando ni rechazado, lo escrito no pasó su comprobación.
  assert.deepEqual(clavesDeCara(sin([hecha])), ["words_not_shown"]);
  assert.deepEqual(clavesDeCara(sin([])), ["words_not_shown"]);
  // Las demás claves, tal cual; con texto, ninguna.
  assert.deepEqual(clavesDeCara(sin([boton], ["no_answer"])), ["no_answer"]);
  assert.deepEqual(clavesDeCara({ text: "Hola.", keys: [], actions: [boton] }), []);
  for (const idioma of IDIOMAS) {
    const c = TEXTOS[idioma].chat.claves;
    assert.notEqual(c.needs_button, c.words_not_shown);
    assert.ok(!/comprobaci|check/i.test(c.needs_button), "la del botón no habla de un fallo");
  }
});

test("una captura leída que no entró dice por qué, por cada motivo de la casa y en cada idioma", () => {
  assert.deepEqual([...NO_ENTRO_EN_LA_WEB], [...NO_ENTRO]);
  for (const idioma of IDIOMAS) {
    const x = TEXTOS[idioma].tuyo;
    const frases = NO_ENTRO.map((k) => x.porQueNoEntro[k] ?? "");
    for (const [i, f] of frases.entries()) assert.ok(f.length > 0, `falta «${NO_ENTRO[i]}» en ${idioma}`);
    assert.equal(new Set(frases).size, frases.length, "una frase por motivo");
    assert.ok(x.otraVez.length > 0 && x.otraVezGasta.length > 0);
    for (const f of [...frases, x.noEntro, x.paroOtraVez, x.otraVez, x.otraVezGasta])
      assert.ok(!/\bla casa\b|\bthe house\b|[\u2014\u00b7\u2026]/i.test(f), f);
  }
  const l = (o: Partial<LecturaEnLaWeb>): LecturaEnLaWeb => ({
    screenshot: 2,
    state: "not_in_trip",
    read: null,
    why_not: [],
    not_in: "trip_changed",
    can_ask_again: false,
    ...o,
  });
  assert.deepEqual(comoQuedaLaLectura(l({}), true), { frase: "no_entro", noEntro: "trip_changed", otraVez: false });
  assert.equal(comoQuedaLaLectura(l({ not_in: null }), false).noEntro, "house");
  // El botón de pedirla otra vez, solo cuando la casa dice que se puede.
  assert.deepEqual(comoQuedaLaLectura(l({ state: "stopped", can_ask_again: true }), true), {
    frase: "paro",
    noEntro: null,
    otraVez: true,
  });
  assert.equal(comoQuedaLaLectura(l({ state: "stopped" }), false).otraVez, false);
  assert.equal(comoQuedaLaLectura(l({ state: "working", can_ask_again: true }), true).otraVez, false);
  // Al abrir, lo que ya entró o no casaba no se repite; al leerla, sí.
  assert.equal(comoQuedaLaLectura(l({ state: "in_trip" }), true).frase, null);
  assert.equal(comoQuedaLaLectura(l({ state: "no_fit" }), true).frase, null);
  assert.equal(comoQuedaLaLectura(l({ state: "in_trip" }), false).frase, "leida");
  assert.equal(comoQuedaLaLectura(l({ state: "uploaded" }), false).frase, null);
  assert.equal(comoQuedaLaLectura(null, false).frase, null);
});

test("con un botón tuyo que aún vale en el último mensaje, la hoja del chat crece; pulsado o caducado, no", () => {
  const ahora = Date.parse("2031-01-02T10:00:00Z");
  const boton = { id: "b-1", expires: "2031-01-02T11:00:00Z", impact: {}, asked: [] };
  const conBoton = (who: "you" | "dorado" = "dorado"): Mensaje => ({
    n: 2,
    who,
    at: "2031-01-02T10:00:00Z",
    text: null,
    keys: ["words_not_shown"],
    actions: [{ key: "add_own_flight", state: "your_button", why: null, button: boton as never }],
  });
  const h = (m: Mensaje[], alive: ReadonlySet<string> | null = null) => ({ messages: m, alive });
  assert.equal(esperaTuBoton(h([conBoton()]), ahora, new Set()), true);
  assert.equal(esperaTuBoton(h([conBoton()]), ahora, new Set(["b-1"])), false, "pulsado");
  assert.equal(esperaTuBoton(h([conBoton()], new Set()), ahora, new Set()), false, "usado");
  assert.equal(esperaTuBoton(h([conBoton()]), Date.parse("2031-01-02T12:00:00Z"), new Set()), false, "caducado");
  assert.equal(esperaTuBoton(h([conBoton(), { ...conBoton("you"), actions: [] }]), ahora, new Set()), false);
  assert.equal(esperaTuBoton(null, ahora, new Set()), false);
  // Cuál de tus capturas lee el botón se dice por su número, no como una cifra suelta.
  for (const idioma of IDIOMAS) assert.match(TEXTOS[idioma].chat.laCaptura(3), /3/);
});
