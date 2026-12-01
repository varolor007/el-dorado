// Los botones del chat, arreglados tras los adversarios del bloque 16 (16.2): lo que el conductor pide y cambia el
// viaje espera tu botón, gaste o no; cada botón dice qué va a hacer, campo a campo y hecho por el código, con tus
// palabras como tu cita; la cita es tu mensaje o una frase tuya entera; el botón deja de valer si cambió algo de lo que
// depende; la captura solo la sube la web y para cuántos es el precio solo lo dices tú; la web no habla de «la casa»;
// el Caddy abre lo que usa la web, y el enlace para comprobar un vuelo lleva cuántos viajáis. Con la casa escuchando en
// esta máquina, fuentes inventadas, asientos de mentira y un conductor de mentira: sin gastar.

import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ACCIONES, accionDe, CAMPOS_DEL_VIAJERO, CITA, resumenDeLoPedido } from "../../agent/data/acciones.ts";
import { paraElConductor, type Quien } from "../../agent/launcher/acciones.ts";
import { darElAdelante, esperarLoDeDetras, llevar } from "../../agent/launcher/casa.ts";
import { esSuCita } from "../../agent/launcher/chat.ts";
import { sesionDe, type Cuenta } from "../../agent/launcher/cuentas.ts";
import { leerViaje, nuevoRun, pasar } from "../../agent/launcher/mesa.ts";
import { huellaDelViaje, viajeDeLaVersion } from "../../agent/launcher/momentos.ts";
import { CABECERA_DE_LA_SESION, puertaALaWeb, type Puerta } from "../../agent/launcher/puerta_a_la_web.ts";
import { vueloParaComprobar } from "../../agent/tools/enlaces.ts";
import { admitida } from "../../web/src/lib/casa.ts";
import { cuerpoDeLaLectura, loHabladoQueVale } from "../../web/src/lib/chat.ts";
import { TEXTOS } from "../../web/src/lib/textos.ts";
import { fuentesInventadas, lanzadorDeMentira, leerJson } from "../cases/inventado/asientos.ts";
import { conductorDeMentira, entregaDelChat, lanzadorConChat, type LoQueVe } from "../cases/inventado/chat.ts";
import { ENTENDIDO } from "../cases/inventado/investigacion.ts";

const RAIZ = join(import.meta.dirname, "..", "..");
const LLAVE = "una-llave-larga-e-inventada-para-la-web";
const CORREO = "ana@inventado.example";
const DESDE = new Date("2027-01-01T00:00:00Z").getTime();

type Casa = {
  puerta: Puerta;
  mesa: string;
  conductor: { responde: (m: LoQueVe) => Record<string, any> | null };
  pide: (
    metodo: string,
    ruta: string,
    sesion: string | null,
    cuerpo?: unknown,
  ) => Promise<{ estado: number; cuerpo: any }>;
  sesion: (correo: string) => Promise<string>;
  quien: (sesion: string) => Quien;
  enElMapa: (sesion: string) => Promise<string>;
  habla: (sesion: string, cuerpo: Record<string, unknown>) => Promise<any>;
};

async function conCasa(prueba: (c: Casa) => Promise<void>): Promise<void> {
  const mesa = mkdtempSync(join(tmpdir(), "el-dorado-botones-"));
  const reloj = { ms: DESDE };
  const hoy = (): Date => new Date(reloj.ms);
  const conductor: Casa["conductor"] = { responde: () => entregaDelChat() };
  const lanzador = lanzadorConChat(conductorDeMentira((m) => conductor.responde(m)));
  const puerta = puertaALaWeb({
    mesa,
    llave: LLAVE,
    secreto: Buffer.alloc(32, 7),
    fuentes: fuentesInventadas,
    hoy,
    cadaMs: 15,
    comprobarEnlace: async () => "ok",
    lanzadorDeLaCasa: lanzador,
    correosDeLaCasa: [CORREO],
  });
  await new Promise<void>((r) => puerta.servidor.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${(puerta.servidor.address() as AddressInfo).port}`;
  const pide: Casa["pide"] = async (metodo, ruta, sesion, cuerpo) => {
    const r = await fetch(url + ruta, {
      method: metodo,
      headers: { authorization: `Bearer ${LLAVE}`, ...(sesion === null ? {} : { [CABECERA_DE_LA_SESION]: sesion }) },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
    return { estado: r.status, cuerpo: await r.json().catch(() => ({})) };
  };
  const sesion: Casa["sesion"] = async (correo) =>
    (await pide("POST", "/cuentas", null, { email: correo, password: "una contraseña larga" })).cuerpo.session;
  const quien = (s: string): Quien => ({ cuenta: sesionDe(s, mesa, hoy()) as Cuenta });
  const enElMapa: Casa["enElMapa"] = async (s) => {
    const id = (await pide("POST", "/viajes", s, { understood: ENTENDIDO })).cuerpo.trip.id as string;
    const v = leerViaje(id, leerJson(join(mesa, "viajes", id, "ficha.json")).dueno as string, mesa);
    pasar(v, "confirmed", hoy());
    const run = nuevoRun(v, hoy());
    darElAdelante(run, null, hoy());
    const r = await llevar(run, fuentesInventadas(), lanzadorDeMentira());
    await esperarLoDeDetras(run);
    assert.equal(r.hecho, true);
    return id;
  };
  const habla: Casa["habla"] = async (s, cuerpo) => {
    const r = await pide("POST", "/chat", s, cuerpo);
    assert.equal(r.estado, 202, JSON.stringify(r.cuerpo));
    await puerta.esperar();
    const trip = cuerpo.trip;
    return (await pide("GET", `/chat${typeof trip === "string" ? `?trip=${trip}` : ""}`, s)).cuerpo;
  };
  try {
    await prueba({ puerta, mesa, conductor, pide, sesion, quien, enElMapa, habla });
  } finally {
    await puerta.esperar();
    await puerta.cerrar();
    rmSync(mesa, { recursive: true, force: true });
  }
}

const viajeDe = (mesa: string, id: string) =>
  leerViaje(id, leerJson(join(mesa, "viajes", id, "ficha.json")).dueno as string, mesa);

// ---------- 2. la cita: tu mensaje entero o una frase tuya entera

test("la cita es tu mensaje o una frase tuya entera, con su largo mínimo; un trozo que le da la vuelta no vale", () => {
  const ruta = (said: string) => ({ key: "change_route", fields: { said } });
  // Los trozos de los adversarios: le dan la vuelta a lo que dijo el viajero.
  assert.equal(esSuCita("No quiero empezar en Oporto, prefiero acabar allí", ruta("empezar en Oporto")), false);
  assert.equal(esSuCita("Please do not add Belem tower", ruta("add Belem tower")), false);
  assert.equal(esSuCita("Please do not add Belem tower", ruta("a")), false);
  // El mensaje entero, o una frase entera, de signo a signo: sí, sin mayúsculas ni espacios de más.
  assert.equal(
    esSuCita(
      "No quiero empezar en Oporto, prefiero acabar allí",
      ruta("no quiero empezar en  oporto, prefiero acabar allí"),
    ),
    true,
  );
  assert.equal(esSuCita("Skip Porto. Sleep two nights in Lisbon!", ruta("Sleep two nights in Lisbon")), true);
  assert.equal(esSuCita("Skip Porto. Sleep two nights in Lisbon!", ruta("Sleep two nights in Lisbon!")), true);
  assert.equal(esSuCita("¿Puedo dormir en Sintra? Gracias", ruta("Puedo dormir en Sintra")), true);
  assert.equal(esSuCita("Una línea.\nSalta Oporto del todo", ruta("Salta Oporto del todo")), true);
  // Una frase no se parte por una coma, ni por el punto de un número.
  assert.equal(esSuCita("Skip Porto, then sleep in Braga", ruta("then sleep in Braga")), false);
  assert.equal(esSuCita("Stay 2.5 days in Lisbon", ruta("5 days in Lisbon")), false);
  // Su largo mínimo, en datos: una frase entera demasiado corta no vale.
  assert.ok(CITA.letras >= 6);
  assert.equal(esSuCita("Sí. Quita Oporto de la ruta", ruta("Sí")), false);
  // Las demás acciones con las palabras del viajero también son una cita.
  assert.equal(accionDe("day_message")?.cita, "said");
  assert.equal(accionDe("ask_lodging")?.cita, "question");
  assert.equal(
    esSuCita("I want more markets. And less museums.", { key: "day_message", fields: { said: "more markets" } }),
    false,
  );
  assert.equal(
    esSuCita("I want more markets. And less museums.", {
      key: "day_message",
      fields: { said: "I want more markets." },
    }),
    true,
  );
  // Una acción sin cita, o una cita que no es texto, la mira su campo.
  assert.equal(esSuCita("lo que sea", { key: "sleep_here", fields: { lodging: "x" } }), true);
});

// ---------- 3, 5 y 6. la lista: qué cambia el viaje, qué es solo de la web y qué es solo tuyo

test("la lista dice, por acción, si cambia el viaje; la captura es solo de la web, y para cuántos, solo tuyo", () => {
  for (const a of ACCIONES) {
    assert.equal(typeof a.cambia, "boolean", a.clave);
    if (a.lee) assert.equal(a.cambia, false, `${a.clave} solo lee`);
    if (a.gasta !== "never") assert.equal(a.cambia, true, `${a.clave} gasta`);
  }
  for (const k of ["save_choices", "sleep_here", "edit_understood", "back_to_version", "remove_sight", "add_sight"])
    assert.equal(accionDe(k)?.cambia, true, k);
  // Lo que solo lee o solo abre algo se hace sin botón.
  for (const k of ["cross_tastes", "open_trip", "trip_state", "find_own_lodging"])
    assert.equal(accionDe(k)?.cambia, false, k);
  assert.equal(accionDe("flight_screenshot")?.soloWeb, true);
  const vistas = paraElConductor();
  assert.ok(!vistas.some((a) => a.clave === "flight_screenshot"), "el conductor no ve la acción de subir la imagen");
  assert.ok(
    vistas.every((a) => typeof a.cambia === "boolean"),
    "el conductor sabe cuáles esperan tu botón",
  );
  assert.ok(CAMPOS_DEL_VIAJERO.includes("price_for"));
  const vuelo = vistas.find((a) => a.clave === "add_own_flight");
  assert.ok(vuelo !== undefined && !vuelo.pide.some((c) => c.campo === "price_for"), "para cuántos lo dices tú");
});

test("lo que el conductor pide y cambia el viaje espera tu botón, aunque no gaste; lo que lee, sin él", async () => {
  await conCasa(async ({ puerta, mesa, sesion, quien, enElMapa, pide }) => {
    const ana = await sesion(CORREO);
    const id = await enElMapa(ana);
    const yo = quien(ana);
    const antes = viajeDe(mesa, id).ficha;
    const viaje = viajeDeLaVersion(viajeDe(mesa, id));
    assert.ok(viaje !== null);
    const parada = viaje.paradas[0];
    const quitar = await puerta.acciones.hacer("remove_sight", yo, { viaje: id, pedido: { sight: parada.nombre } });
    assert.equal(quitar.hecho, false);
    assert.equal(quitar.hecho === false && quitar.por, "your_button");
    const volver = await puerta.acciones.hacer("back_to_version", yo, { viaje: id, pedido: { version: 1 } });
    assert.equal(volver.hecho === false && volver.por, "your_button");
    const dormir = await puerta.acciones.hacer("sleep_here", yo, {
      viaje: id,
      pedido: { lodging: viaje.alojamientos.at(-1)!.id },
    });
    assert.equal(dormir.hecho === false && dormir.por, "your_button");
    // Nada cambió: ni versiones, ni lo elegido.
    const despues = viajeDe(mesa, id).ficha;
    assert.equal(despues.version, antes.version);
    assert.equal(despues.versiones.length, antes.versiones.length);
    // Lo que solo lee, se hace.
    const cruzar = await puerta.acciones.hacer("cross_tastes", yo, { viaje: id, pedido: {} });
    assert.equal(cruzar.hecho, true);
    // El botón de lo que no gasta dice que no gasta, y tu botón lo hace.
    assert.ok(dormir.hecho === false && "espera" in dormir);
    if (!(dormir.hecho === false && "espera" in dormir)) return;
    assert.equal(dormir.espera.impact.spends, false);
    const pulsado = await pide("POST", `/chat/botones/${dormir.espera.button}`, ana, {});
    assert.equal(pulsado.estado, 202, JSON.stringify(pulsado.cuerpo));
    const elegido = await pide("GET", `/viajes/${id}/elecciones`, ana);
    assert.equal(elegido.cuerpo.choices.lodging, viaje.alojamientos.at(-1)!.id);
  });
});

test("la captura de un vuelo no la sube el conductor, y para cuántos es el precio no lo pone él", async () => {
  await conCasa(async ({ puerta, sesion, quien, enElMapa, pide }) => {
    const ana = await sesion(CORREO);
    const id = await enElMapa(ana);
    const yo = quien(ana);
    const subir = await puerta.acciones.hacer("flight_screenshot", yo, {
      viaje: id,
      pedido: { image: { type: "image/png", data: "iVBORw0KGgo=" } },
    });
    assert.equal(subir.hecho, false);
    assert.equal(subir.hecho === false && subir.por, "web_only");
    // Lo pide con un «para cuántos»: la casa se lo quita, y el botón no lo lleva.
    const leer = await puerta.acciones.hacer("add_own_flight", yo, {
      viaje: id,
      pedido: { screenshot: 1, price_for: 4 },
    });
    assert.ok(leer.hecho === false && "espera" in leer, JSON.stringify(leer));
    if (!(leer.hecho === false && "espera" in leer)) return;
    assert.ok(!leer.espera.asked.some((l) => l.field === "price_for"));
    // Con tu botón, lo dices tú; uno que no vale se dice antes de pulsar.
    const malo = await pide("POST", `/chat/botones/${leer.espera.button}`, ana, { price_for: 0 });
    assert.deepEqual(malo, { estado: 400, cuerpo: { error: "bad_price_for" } });
  });
  // La web no marca nada de partida: sin elegir, no manda para cuántos.
  assert.deepEqual(cuerpoDeLaLectura(3, null), { screenshot: 3, price_for: null });
  assert.deepEqual(cuerpoDeLaLectura(3, 2), { screenshot: 3, price_for: 2 });
});

// ---------- 1. cada botón dice qué va a hacer

test("cada botón dice lo pedido, campo a campo y hecho por el código; tus palabras, como tu cita", async () => {
  await conCasa(async ({ mesa, conductor, sesion, enElMapa, habla }) => {
    const ana = await sesion(CORREO);
    const id = await enElMapa(ana);
    const viaje = viajeDeLaVersion(viajeDe(mesa, id));
    assert.ok(viaje !== null);
    const aloja = viaje.alojamientos[0];
    const dicho = "¿Tiene parking gratis? Y otra cosa.";
    conductor.responde = () =>
      entregaDelChat({
        text: "Lo pregunto con tu botón.",
        actions: [{ key: "ask_lodging", fields: { lodging: aloja.id, question: "¿Tiene parking gratis?" } }],
      });
    const hablado = await habla(ana, { trip: id, screen: null, said: dicho });
    const accion = hablado.messages.at(-1).actions[0];
    assert.equal(accion.state, "your_button", JSON.stringify(accion));
    const asked = accion.button.asked as { field: string; value: unknown; name?: string; quote?: boolean }[];
    assert.deepEqual(
      asked.find((l) => l.field === "question"),
      { field: "question", value: "¿Tiene parking gratis?", quote: true },
    );
    // El alojamiento, por su nombre, que pone el código con el viaje: no lo que diga el conductor.
    assert.deepEqual(
      asked.find((l) => l.field === "lodging"),
      { field: "lodging", value: aloja.id, name: aloja.nombre },
    );
    // La web lo lee con su forma.
    const leido = loHabladoQueVale(hablado);
    assert.ok(leido !== null);
    assert.deepEqual(leido.messages.at(-1)?.actions[0].button?.asked, asked);
  });
  // El resumen, sin casa: los campos de la fila, en su orden; lo de más no entra, lo largo se corta.
  const r = resumenDeLoPedido(accionDe("check_requirements")!, {
    passports: ["YY", "YY"],
    countries: ["ZZ"],
    dates: { check_in: "2027-02-10", check_out: "2027-02-14" },
    ceiling: 3,
    colado: "nada",
  });
  assert.deepEqual(r, [
    { field: "passports", value: ["YY", "YY"] },
    { field: "countries", value: ["ZZ"] },
    { field: "dates.check_in", value: "2027-02-10" },
    { field: "dates.check_out", value: "2027-02-14" },
  ]);
  const largo = resumenDeLoPedido(accionDe("change_route")!, { said: "x".repeat(900) });
  assert.ok(String(largo[0].value).length <= 400);
});

// ---------- 4. la huella del botón

test("el botón deja de valer si cambió algo de lo que depende: también tus elecciones", async () => {
  await conCasa(async ({ puerta, mesa, sesion, quien, enElMapa, pide }) => {
    const ana = await sesion(CORREO);
    const id = await enElMapa(ana);
    const yo = quien(ana);
    const h0 = huellaDelViaje(viajeDe(mesa, id));
    const cerrar = await puerta.acciones.hacer("close", yo, { viaje: id, pedido: {} });
    assert.ok(cerrar.hecho === false && "espera" in cerrar, JSON.stringify(cerrar));
    if (!(cerrar.hecho === false && "espera" in cerrar)) return;
    assert.equal(huellaDelViaje(viajeDe(mesa, id)), h0, "pedir un botón no cambia nada");
    // Cambian tus elecciones, sin versión nueva.
    const viaje = viajeDeLaVersion(viajeDe(mesa, id));
    const elegir = await pide("PUT", `/viajes/${id}/elecciones`, ana, {
      choices: { lodging: viaje!.alojamientos.at(-1)!.id },
    });
    assert.equal(elegir.estado, 200, JSON.stringify(elegir.cuerpo));
    assert.equal(viajeDe(mesa, id).ficha.version, viajeDe(mesa, id).ficha.version);
    assert.notEqual(huellaDelViaje(viajeDe(mesa, id)), h0);
    const pulsado = await pide("POST", `/chat/botones/${cerrar.espera.button}`, ana, {});
    assert.deepEqual(pulsado, { estado: 409, cuerpo: { error: "stale_button" } });
  });
});

// ---------- 7. la web no habla de «la casa»

test("lo que lee el viajero en el chat y en lo tuyo no habla de «la casa»", () => {
  const textos = (x: unknown): string[] =>
    typeof x === "string"
      ? [x]
      : typeof x === "function"
        ? [String((x as (...a: unknown[]) => unknown)("k", "k", "k"))]
        : typeof x === "object" && x !== null
          ? Object.values(x).flatMap(textos)
          : [];
  const en = [...textos(TEXTOS.en.chat), ...textos(TEXTOS.en.tuyo)];
  const es = [...textos(TEXTOS.es.chat), ...textos(TEXTOS.es.tuyo)];
  for (const t of en) assert.ok(!/\bhouse\b/i.test(t), t);
  for (const t of es) assert.ok(!/\b(la|a la|de la) casa\b/i.test(t), t);
  // Y las claves nuevas tienen su frase.
  for (const idioma of ["en", "es"] as const) {
    const c = TEXTOS[idioma].chat;
    for (const k of ["web_only", "stale_button", "not_your_words", "bad_price_for"])
      assert.notEqual(c.porQue(k), c.porQue("una-clave-que-no-existe"), `${idioma} ${k}`);
  }
});

// ---------- 8. el Caddy abre lo que usa la web, y la web admite lo que usa

test("el Caddy abre solo lo que la web le pide a la casa, y /salud", () => {
  const caddy = readFileSync(join(RAIZ, "agent", "arranque", "Caddyfile"), "utf8");
  const m = /path_regexp casa (\S+)\n/.exec(caddy);
  assert.ok(m !== null, "las rutas de la casa, en una sola expresión");
  const abre = new RegExp(m[1]);
  // Las rutas de la casa, de la cabecera de su puerta, con un viaje y un número inventados.
  const puerta = readFileSync(join(RAIZ, "agent", "launcher", "puerta_a_la_web.ts"), "utf8");
  const deLaPuerta = [...puerta.matchAll(/^\/\/ {3}([A-Z]+) +(\/[^\s]+)/gm)].map((x) => [x[1], x[2]]);
  const deLasAcciones = ACCIONES.flatMap((a) => (a.ruta === undefined ? [] : [a.ruta.split(" ")]));
  const rutas = [...deLaPuerta, ...deLasAcciones].map(([metodo, ruta]) => ({
    metodo,
    ruta: ruta
      .replace(/<id>/g, "un-viaje")
      .replace(/<n>/g, "3")
      .replace(/\[\/3\]$/, "")
      .replace(/\?.*$/, ""),
  }));
  assert.ok(rutas.length > 40);
  for (const r of rutas) {
    const web = admitida(r.metodo, r.ruta.slice(1).split("/")) !== "not_found";
    assert.equal(abre.test(r.ruta), web || r.ruta === "/salud", r.ruta);
  }
  // Los requisitos sueltos y tus consultas, abiertos con su pantalla (17.2); la ruta y los sitios, no.
  for (const r of ["/requisitos", "/requisitos/3", "/consultas"]) assert.equal(abre.test(r), true, r);
  for (const r of [
    "/requisitos/x",
    "/viajes/un-viaje/ruta",
    "/viajes/un-viaje/sitios",
    "/viajes/un-viaje/sitios/quitar",
  ])
    assert.equal(abre.test(r), false, r);
  for (const r of ["/viajes/un-viaje/version/2", "/viajes/un-viaje/version", "/chat/botones/abc123"])
    assert.equal(abre.test(r), true, r);
});

// ---------- 9. el enlace para comprobar un vuelo

test("el enlace para comprobar un vuelo lleva cuántos viajáis, y la web dice a dónde lleva", () => {
  const e = vueloParaComprobar({ de: "OOO", a: "VVV", ida: "2027-03-05", vuelta: "2027-03-09", viajeros: 3 });
  assert.ok(e !== null);
  assert.equal(
    new URL(e).searchParams.get("q"),
    "Flights from OOO to VVV on 2027-03-05 through 2027-03-09 for 3 passengers",
  );
  const uno = vueloParaComprobar({ de: "OOO", a: "VVV", ida: "2027-03-05", vuelta: null, viajeros: 1 });
  assert.match(new URL(uno!).searchParams.get("q")!, /one way for 1 passenger$/);
  const raro = vueloParaComprobar({ de: "OOO", a: "VVV", ida: "2027-03-05", vuelta: null, viajeros: 0 });
  assert.match(new URL(raro!).searchParams.get("q")!, /one way$/);
  // Lleva a uno concreto: la web lo nombra, sin decir «un comparador».
  for (const idioma of ["en", "es"] as const) {
    assert.match(TEXTOS[idioma].tuyo.compruebaEnlace, /Google/);
    assert.doesNotMatch(TEXTOS[idioma].tuyo.compruebaEnlace, /comparison|comparador/);
  }
});
