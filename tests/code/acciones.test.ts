// Las acciones de la casa, como herramientas (16.2): la lista cerrada, su único camino y el motor de los requisitos,
// suelto. Con la casa escuchando en esta máquina, fuentes inventadas y asientos de mentira: sin gastar.
//
// Lo que se mira: que la lista dice lo que la hoja nombra, con los motores y lo que falta por construir; que cada
// acción comprueba lo que dice; que ninguna que gasta se hace sin el botón del viajero para ella; que pedida por la
// web o por el camino da lo mismo; y que el motor de los requisitos corre sin un viaje entero, con su puerta 2, su
// adelante y su tope, y que lo que sale puede pasar a un viaje.

import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ACCIONES, accionDe, CLAVES_DE_MOTOR, MOTORES, REQUISITOS } from "../../agent/data/acciones.ts";
import { campoQueNoVale, paraElConductor, type Hecho, type Quien } from "../../agent/launcher/acciones.ts";
import type { Lanzador } from "../../agent/launcher/asiento.ts";
import { darElAdelante, esperarLoDeDetras, llevar } from "../../agent/launcher/casa.ts";
import { sesionDe, type Cuenta } from "../../agent/launcher/cuentas.ts";
import { gastoDeLaCuenta } from "../../agent/launcher/gasto.ts";
import { leerViaje, nuevoRun, pasar, viajesDe } from "../../agent/launcher/mesa.ts";
import { PAPELES, papelesDelRun } from "../../agent/launcher/papeles.ts";
import { CABECERA_DE_LA_SESION, puertaALaWeb, type Puerta } from "../../agent/launcher/puerta_a_la_web.ts";
import {
  carpetaDeLaConsulta,
  consultaDeCara,
  entendidoDeLosRequisitos,
  llevarAlRun,
  llevarRequisitos,
  papelesParaElViaje,
  pedirRequisitos,
} from "../../agent/launcher/requisitos.ts";
import { fuentesInventadas, GASTO, lanzadorDeMentira, leerJson } from "../cases/inventado/asientos.ts";
import { ENTENDIDO } from "../cases/inventado/investigacion.ts";

const LLAVE = "una-llave-larga-e-inventada-para-la-web";
const CORREO = "ana@inventado.example";
const DESDE = new Date("2027-01-01T00:00:00Z").getTime();

type Casa = {
  puerta: Puerta;
  mesa: string;
  lanzador: ReturnType<typeof lanzadorDeMentira>;
  /** El reloj de la casa: se adelanta a mano. */
  reloj: { ms: number };
  pide: (
    metodo: string,
    ruta: string,
    sesion: string | null,
    cuerpo?: unknown,
  ) => Promise<{ estado: number; cuerpo: any }>;
  sesion: (correo: string) => Promise<string>;
  quien: (sesion: string) => Quien;
  /** Un viaje de Ana, investigado con asientos de mentira y en el mapa. */
  enElMapa: (sesion: string) => Promise<string>;
};

async function conCasa(prueba: (c: Casa) => Promise<void>): Promise<void> {
  const mesa = mkdtempSync(join(tmpdir(), "el-dorado-mesa-"));
  const reloj = { ms: DESDE };
  const hoy = (): Date => new Date(reloj.ms);
  const lanzador = lanzadorDeMentira();
  const puerta = puertaALaWeb({
    mesa,
    llave: LLAVE,
    secreto: Buffer.alloc(32, 7),
    fuentes: fuentesInventadas,
    hoy,
    cadaMs: 15,
    comprobarEnlace: async () => "ok",
    // Solo Ana piensa, con la cuenta de la casa; los demás, sin clave ni casa, no tienen con qué.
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
    const dueno = leerJson(join(mesa, "viajes", id, "ficha.json")).dueno as string;
    const v = leerViaje(id, dueno, mesa);
    pasar(v, "confirmed", hoy());
    const run = nuevoRun(v, hoy());
    darElAdelante(run, null, hoy());
    const r = await llevar(run, fuentesInventadas(), lanzadorDeMentira());
    await esperarLoDeDetras(run);
    assert.equal(r.hecho, true);
    return id;
  };
  try {
    await prueba({ puerta, mesa, lanzador, reloj, pide, sesion, quien, enElMapa });
  } finally {
    await puerta.esperar();
    await puerta.cerrar();
    rmSync(mesa, { recursive: true, force: true });
  }
}

const dueno = (mesa: string, id: string): string => leerJson(join(mesa, "viajes", id, "ficha.json")).dueno as string;
const fichaDe = (mesa: string, id: string) => leerViaje(id, dueno(mesa, id), mesa).ficha;

/** Lo que pide el motor de los requisitos: dos viajeros de YY y una niña, a ZZ, unos días de febrero. */
const PEDIDO = {
  passports: ["YY", "YY", "YY"],
  children: [9],
  countries: ["ZZ"],
  dates: { check_in: "2027-02-10", check_out: "2027-02-14" },
};

const PEDIDO_DE_ALOJAMIENTO = {
  where: { name: "Villa Inventada", country: "ZZ", centre: { lat: 10, lon: 20 } },
  dates: { check_in: "2027-02-10", check_out: "2027-02-14" },
  who: { adults: 2, children: [], rooms: 1, passport: "YY", currency: "EUR" },
};

test("la lista: lo que la hoja nombra, una sola vez, con lo que pide, si gasta y de dónde sale lo que costaría", () => {
  const claves = ACCIONES.map((a) => a.clave);
  assert.equal(new Set(claves).size, claves.length, "una clave, una acción");
  // Las que ya existen, como las nombra la hoja en la caja del conductor; y las que solo leen.
  for (const clave of [
    "start",
    "confirm_understood",
    "papers_go_on",
    "retry_step",
    "change_request",
    "other_lodging",
    "ask_lodging",
    "sleep_here",
    "search_transport",
    "choose_transport",
    "day_message",
    "look_tickets",
    "close",
    "guide",
    "back_to_version",
    "trip_state",
    "research_progress",
    "spent",
    "waiting_for_you",
    // La ruta y los sitios, con un mensaje (16.6).
    "change_route",
    "add_sight",
    "remove_sight",
    // Lo tuyo (16.5): un alojamiento que has visto y un vuelo con su captura.
    "find_own_lodging",
    "add_own_lodging",
    "flight_screenshot",
    "add_own_flight",
    "own_flight_state",
  ])
    assert.equal(accionDe(clave)?.estado, "built", clave);
  // De 16.5 y 16.6 no queda nada por construir.
  for (const a of ACCIONES) assert.ok(a.punto !== "16.5" && a.punto !== "16.6", a.clave);
  for (const a of ACCIONES) {
    // Lo que lee el conductor: en inglés, en una línea y sin lo que no se escribe en ningún texto.
    for (const texto of [a.que, a.deja, ...a.pide.map((c) => c.que)]) {
      assert.match(texto, /^[\x20-\x7e]+$/, `${a.clave}: ${texto}`);
      assert.ok(texto.length <= 120, `${a.clave}: ${texto}`);
    }
    assert.equal(new Set(a.pide.map((c) => c.campo)).size, a.pide.length, a.clave);
    if (a.lee) assert.equal(a.gasta, "never", `${a.clave} solo lee: no gasta`);
    if (a.gasta === "never") assert.equal(a.coste, null, a.clave);
    else {
      assert.notEqual(a.coste, null, `${a.clave} gasta: dice de dónde sale lo que costaría`);
      assert.ok(a.comprueba.includes("your_button"), `${a.clave} gasta: pide el botón del viajero`);
    }
    if (a.estado === "to_build") assert.ok(a.punto !== undefined, a.clave);
    if (a.motor !== undefined) assert.ok(MOTORES.some((m) => m.clave === a.motor && m.acciones.includes(a.clave)));
  }
  // Los tres motores, y los vuelos no son uno.
  assert.deepEqual([...CLAVES_DE_MOTOR], ["requirements", "lodging", "activities"]);
  assert.deepEqual(
    MOTORES.map((m) => [m.clave, m.estado]),
    [
      ["requirements", "built"],
      ["lodging", "built"],
      ["activities", "built"],
    ],
  );
  for (const m of MOTORES)
    for (const clave of m.acciones) {
      const a = accionDe(clave);
      assert.equal(a?.motor, m.clave, clave);
      // Un motor suelto pide la cuenta, nunca un viaje.
      assert.equal(a?.necesita, "account", clave);
      if (m.estado === "built") assert.equal(a?.estado, "built", clave);
    }
  const requisitos = accionDe("check_requirements");
  for (const campo of MOTORES[0].pide) assert.ok(requisitos?.pide.some((c) => c.campo === campo && c.obligatorio));
  // Lo que se le da al conductor: solo lo construido y que no es solo de la web, y sin el techo, que va con el botón
  // del viajero.
  const suyas = paraElConductor();
  assert.deepEqual(
    suyas.map((a) => a.clave),
    ACCIONES.filter((a) => a.estado === "built" && a.soloWeb !== true).map((a) => a.clave),
  );
  assert.ok(suyas.every((a) => a.pide.every((c) => c.campo !== "ceiling")));
});

test("lo pedido se mira con la forma de cada campo: de más, que falta o de otra forma", () => {
  const volver = accionDe("back_to_version")!;
  assert.equal(campoQueNoVale(volver, { version: 2 }), null);
  assert.equal(campoQueNoVale(volver, {}), "version");
  assert.equal(campoQueNoVale(volver, { version: "2" }), "version");
  assert.equal(campoQueNoVale(volver, { version: 2, mas: 1 }), "mas");
  const requisitos = accionDe("check_requirements")!;
  assert.equal(campoQueNoVale(requisitos, PEDIDO), null);
  assert.equal(campoQueNoVale(requisitos, { ...PEDIDO, countries: ["ZZZ"] }), "countries");
  assert.equal(campoQueNoVale(requisitos, { ...PEDIDO, ceiling: null }), null);
});

test("la casa hace su camino con todas las acciones construidas de la lista", async () => {
  await conCasa(async ({ puerta }) => {
    assert.deepEqual(
      puerta.acciones.claves(),
      ACCIONES.filter((a) => a.estado === "built").map((a) => a.clave),
    );
  });
});

test("cada acción comprueba lo que dice: suya, su momento, sus campos, con qué pensar y su turno", async () => {
  await conCasa(async ({ puerta, pide, sesion, quien, enElMapa }) => {
    const ana = await sesion(CORREO);
    const luis = await sesion("luis@inventado.example");
    const id = await enElMapa(ana);
    const yo = quien(ana);
    const no = (h: ReturnType<Puerta["acciones"]["comprobar"]>): string => (h.vale ? "vale" : h.por);
    assert.equal(no(puerta.acciones.comprobar("fly_me_to_the_moon", yo)), "unknown_action");
    assert.equal(
      no(puerta.acciones.comprobar("search_lodging", yo, { pedido: { where: {}, dates: {}, who: {} } })),
      "no_place",
    );
    assert.equal(
      no(puerta.acciones.comprobar("back_to_version", yo, { viaje: id, pedido: { version: "1" } })),
      "bad_request",
    );
    assert.equal(no(puerta.acciones.comprobar("back_to_version", yo, { viaje: id, pedido: { version: 1 } })), "vale");
    // De otro, no hay tal viaje.
    assert.equal(no(puerta.acciones.comprobar("trip_state", quien(luis), { viaje: id })), "not_found");
    assert.equal(no(puerta.acciones.comprobar("trip_state", yo, {})), "not_found");
    // Su momento: lo entendido solo se cambia antes de confirmar; la guía, con el viaje cerrado.
    assert.equal(
      no(puerta.acciones.comprobar("edit_understood", yo, { viaje: id, pedido: { understood: {} } })),
      "not_now",
    );
    assert.equal(no(puerta.acciones.comprobar("guide", yo, { viaje: id })), "not_now");
    // Su turno: no es el de confirmar, ni el de los papeles, ni el de un cierre que espera.
    assert.equal(no(puerta.acciones.comprobar("confirm_understood", yo, { viaje: id })), "not_now");
    assert.equal(
      no(puerta.acciones.comprobar("papers_go_on", yo, { viaje: id, pedido: { papers: "go_on" } })),
      "not_now",
    );
    assert.equal(
      no(puerta.acciones.comprobar("close_go_on", yo, { viaje: id, pedido: { prices: "go_on" } })),
      "not_now",
    );
    // Lo que gasta dice si gasta; lo que no, no.
    assert.deepEqual(puerta.acciones.comprobar("day_message", yo, { viaje: id, pedido: { said: "more markets" } }), {
      vale: true,
      gasta: true,
    });
    assert.deepEqual(puerta.acciones.comprobar("versions", yo, { viaje: id }), { vale: true, gasta: false });
    // Sin con qué pensar: Luis no tiene clave ni piensa con la casa.
    const suyo = await puerta.acciones.hacer("open_trip", quien(luis), { pedido: { understood: ENTENDIDO } });
    assert.equal(suyo.hecho, true);
    const deLuis = ((suyo as Extract<Hecho, { hecho: true }>).respuesta.cuerpo as any).trip.id as string;
    assert.equal(no(puerta.acciones.comprobar("start", quien(luis), { viaje: deLuis })), "no_ai");
    assert.equal(no(puerta.acciones.comprobar("check_requirements", quien(luis), { pedido: PEDIDO })), "no_ai");
    // Y por la web, lo mismo de siempre.
    assert.equal((await pide("POST", `/viajes/${deLuis}/empezar`, luis, {})).cuerpo.error, "no_ai");
  });
});

test("ninguna acción que gasta se hace por el camino sin el botón del viajero para ella", async () => {
  await conCasa(async ({ puerta, mesa, lanzador, sesion, quien, enElMapa }) => {
    const ana = await sesion(CORREO);
    const id = await enElMapa(ana);
    const yo = quien(ana);
    const antes = { runs: fichaDe(mesa, id).runs.length, lanzados: lanzador.ordenes.length };
    const otras = { ...ENTENDIDO, travellers: { ...ENTENDIDO.travellers, adults: 3, passports: ["YY", "YY", "YY"] } };
    const pedidos: Record<string, Record<string, unknown>> = {
      start: {},
      confirm_understood: {},
      papers_go_on: { papers: "go_on" },
      retry_step: {},
      change_request: { understood: otras },
      other_lodging: { search: { max_price: 90 } },
      ask_lodging: { lodging: "x", question: "Is there a gym?" },
      choose_transport: { search: 1, option: "x" },
      // El botón y el techo que pone quien pide no valen: son del viajero.
      day_message: { said: "more markets", day: null, go: true, ceiling: 100 },
      change_route: { said: "not the castle, please", go: true, ceiling: 100 },
      // Con todas las entradas ya miradas, no hay nada que mirar: se dice por su clave, y tampoco se hace.
      look_tickets: { go: true },
      close: {},
      close_go_on: { prices: "go_on" },
      guide: {},
      check_requirements: PEDIDO,
      // El sitio, por su nombre: el de verdad lo elige el viajero con su botón (arreglo del bloque 17).
      search_lodging: { ...PEDIDO_DE_ALOJAMIENTO, place_name: "Villa Inventada" },
      // Las actividades sueltas (17.4): el sitio, del viaje.
      find_activities: {
        dates: PEDIDO.dates,
        travellers: { adults: 2, children: [] },
        looking_for: [],
        pace: "normal",
        language: "en",
        currency: "EUR",
        trip: id,
      },
      // Lo tuyo (16.5): el conductor no lo hace; espera tu botón, con lo que costaría.
      add_own_lodging: { lodging: "Hotel Tres Estrellas Inventado", ceiling: 100 },
      add_own_flight: { screenshot: 1 },
    };
    const gastan = ACCIONES.filter((a) => a.estado === "built" && a.gasta !== "never").map((a) => a.clave);
    assert.deepEqual(Object.keys(pedidos).sort(), [...gastan].sort(), "cada acción que gasta, probada");
    const esperan: string[] = [];
    for (const clave of gastan) {
      const h = await puerta.acciones.hacer(clave, yo, { viaje: id, pedido: pedidos[clave] });
      assert.equal(h.hecho, false, `${clave} no se hace sin su botón`);
      if (!h.hecho && "espera" in h) {
        esperan.push(clave);
        assert.equal(h.espera.action, clave);
        assert.equal(h.espera.impact.spends, true);
      }
    }
    assert.deepEqual(esperan, [
      "start",
      "retry_step",
      "change_request",
      "other_lodging",
      "ask_lodging",
      "day_message",
      "close",
      "check_requirements",
      "add_own_lodging",
      "add_own_flight",
      "change_route",
      "search_lodging",
      "find_activities",
    ]);
    // No se lanzó a nadie, ni se abrió ninguna investigación, ni hay consulta de los requisitos.
    await puerta.esperar();
    assert.deepEqual({ runs: fichaDe(mesa, id).runs.length, lanzados: lanzador.ordenes.length }, antes);
    assert.equal(existsSync(join(mesa, "consultas")), false);
    // Lo que espera el viaje, con sus botones.
    const espera = await puerta.acciones.hacer("waiting_for_you", yo, { viaje: id });
    assert.equal(espera.hecho, true);
    const botones = ((espera as Extract<Hecho, { hecho: true }>).respuesta.cuerpo as any).buttons as {
      action: string;
    }[];
    // Los de este viaje: los de los motores sueltos (los requisitos, el alojamiento, las actividades) no son de
    // ningún viaje.
    assert.deepEqual(
      botones.map((b) => b.action).sort(),
      esperan.filter((c) => accionDe(c)?.necesita !== "account").sort(),
    );
  });
});

test("por la web o por el camino da lo mismo; el botón vale una vez, de su dueño y en su versión", async () => {
  await conCasa(async ({ puerta, mesa, reloj, pide, sesion, quien, enElMapa }) => {
    const ana = await sesion(CORREO);
    const luis = await sesion("luis@inventado.example");
    const id = await enElMapa(ana);
    const yo = quien(ana);
    const delCamino = async (clave: string, pedido?: unknown) => {
      const h = await puerta.acciones.hacer(clave, yo, { viaje: id, pedido });
      assert.equal(h.hecho, true, JSON.stringify(h));
      return (h as Extract<Hecho, { hecho: true }>).respuesta;
    };
    // Lo que solo lee.
    for (const [clave, ruta] of [
      ["trip_state", `/viajes/${id}`],
      ["versions", `/viajes/${id}/versiones`],
      ["pieces", `/viajes/${id}/piezas`],
      ["transport", `/viajes/${id}/transporte`],
      ["choices", `/viajes/${id}/elecciones`],
      ["carousel", `/viajes/${id}/carrusel`],
      ["change_form", `/viajes/${id}/cambiar`],
      ["list_trips", `/viajes`],
    ]) {
      const web = await pide("GET", ruta, ana);
      const suyo = await delCamino(clave);
      assert.deepEqual({ estado: suyo.estado, cuerpo: JSON.parse(JSON.stringify(suyo.cuerpo)) }, web, clave);
    }
    const version = await delCamino("version", { n: 1 });
    assert.deepEqual(
      JSON.parse(JSON.stringify(version.cuerpo)),
      (await pide("GET", `/viajes/${id}/version/1`, ana)).cuerpo,
    );
    // Lo que no gasta y cambia el viaje (volver a una versión, dormir en uno de sus alojamientos): pedido por el
    // conductor espera tu botón, y con él da lo mismo que la web.
    const conBoton = async (clave: string, pedido: unknown) => {
      const h = await puerta.acciones.hacer(clave, yo, { viaje: id, pedido });
      assert.ok(!h.hecho && h.por === "your_button", JSON.stringify(h));
      const b = (h as Extract<Hecho, { por: "your_button" }>).espera;
      assert.equal(b.impact.spends, false);
      const hecho = await puerta.acciones.pulsar(yo, b.button);
      assert.equal(hecho.hecho, true, JSON.stringify(hecho));
      return (hecho as Extract<Hecho, { hecho: true }>).respuesta;
    };
    assert.deepEqual(await pide("POST", `/viajes/${id}/volver`, ana, { version: 1 }), {
      estado: 200,
      cuerpo: JSON.parse(JSON.stringify((await conBoton("back_to_version", { version: 1 })).cuerpo)),
    });
    const viaje = (await pide("GET", `/viajes/${id}/version`, ana)).cuerpo.trip;
    const otro = viaje.alojamientos.at(-1).id as string;
    const dormido = await conBoton("sleep_here", { lodging: otro });
    assert.equal((dormido.cuerpo as any).choices.lodging, otro);
    assert.equal((await pide("GET", `/viajes/${id}/elecciones`, ana)).cuerpo.choices.lodging, otro);

    // Lo que gasta: lo que costaría es lo mismo que enseña la web antes de su botón.
    const previsto = await pide("POST", `/viajes/${id}/dia`, ana, { said: "more markets" });
    assert.equal(previsto.estado, 200);
    const espera = await puerta.acciones.hacer("day_message", yo, { viaje: id, pedido: { said: "more markets" } });
    assert.ok(!espera.hecho && espera.por === "your_button");
    const boton = (espera as Extract<Hecho, { por: "your_button" }>).espera;
    assert.deepEqual(boton.impact.impact, previsto.cuerpo.impact);
    assert.deepEqual(boton.impact.look_for, previsto.cuerpo.look_for);
    // El botón es de su dueño: a otro no le vale, y no se gasta.
    assert.equal((await puerta.acciones.pulsar(quien(luis), boton.button)).hecho, false);
    assert.equal(((await puerta.acciones.pulsar(quien(luis), boton.button)) as any).por, "no_button");
    // Con un techo que no vale, no se hace; y el botón ya no vale (una sola vez).
    const otroBoton = (await puerta.acciones.hacer("day_message", yo, {
      viaje: id,
      pedido: { said: "more markets" },
    })) as any;
    assert.equal(
      ((await puerta.acciones.pulsar(yo, otroBoton.espera.button, { techo: -1 })) as any).por,
      "bad_ceiling",
    );
    assert.equal(((await puerta.acciones.pulsar(yo, otroBoton.espera.button)) as any).por, "no_button");
    // Con su botón, se hace por el mismo camino que la web: el mismo run que abriría el suyo.
    const hecho = await puerta.acciones.pulsar(yo, boton.button, { techo: 5 });
    assert.equal(hecho.hecho, true, JSON.stringify(hecho));
    assert.deepEqual((hecho as any).respuesta, { estado: 202, cuerpo: { run: 2, look_for: previsto.cuerpo.look_for } });
    assert.equal(((await puerta.acciones.pulsar(yo, boton.button)) as any).por, "no_button");
    await puerta.esperar();
    const ficha = fichaDe(mesa, id);
    assert.equal(ficha.runs.length, 2);
    const adelante = leerJson(join(mesa, "viajes", id, "runs", "2", "adelante.json"));
    assert.equal(adelante.techo, 5);
    // Y por la web, el mismo mensaje con su botón da lo mismo: otro run, con su adelante.
    const web = await pide("POST", `/viajes/${id}/dia`, ana, { said: "more markets", go: true, ceiling: 5 });
    assert.deepEqual(web, { estado: 202, cuerpo: { run: 3, look_for: previsto.cuerpo.look_for } });
    await puerta.esperar();

    // Un botón sobre otra versión no vale: el viaje enseña otra desde que se pidió.
    const viejo = (await puerta.acciones.hacer("close", yo, { viaje: id })) as any;
    assert.equal(viejo.por, "your_button");
    assert.equal((await pide("POST", `/viajes/${id}/volver`, ana, { version: 1 })).estado, 200);
    assert.equal(((await puerta.acciones.pulsar(yo, viejo.espera.button)) as any).por, "stale_button");
    // Y caduca.
    const tarde = (await puerta.acciones.hacer("close", yo, { viaje: id })) as any;
    reloj.ms += 31 * 60_000;
    assert.equal(((await puerta.acciones.pulsar(yo, tarde.espera.button)) as any).por, "no_button");
    assert.deepEqual(puerta.acciones.botones(yo), []);
  });
});

test("el motor de los requisitos corre sin un viaje, con su botón, y lo que sale queda en la cuenta", async () => {
  await conCasa(async ({ puerta, mesa, lanzador, pide, sesion, quien }) => {
    const ana = await sesion(CORREO);
    const yo = quien(ana);
    const espera = (await puerta.acciones.hacer("check_requirements", yo, { pedido: PEDIDO })) as any;
    assert.equal(espera.por, "your_button");
    assert.equal(espera.espera.trip, null);
    // Dos filas (adultos de YY y una niña de YY) por diez preguntas a una, y nueve a la otra.
    assert.equal(espera.espera.impact.questions, 19);
    const hecho = (await puerta.acciones.pulsar(yo, espera.espera.button, { techo: 1 })) as any;
    assert.deepEqual(hecho.respuesta, { estado: 202, cuerpo: { check: 1 } });
    await puerta.esperar();
    const estado = (await puerta.acciones.hacer("requirements_state", yo, { pedido: { n: 1 } })) as any;
    const c = estado.respuesta.cuerpo.check;
    assert.equal(c.state, "ready");
    assert.deepEqual(c.asked, PEDIDO);
    assert.equal(c.papers.falta, null);
    assert.equal(c.papers.casillas.length, 19);
    assert.deepEqual(
      c.papers.viajeros.map((f: any) => [f.pasaporte, f.edad, f.cuantos]),
      [
        ["YY", null, 2],
        ["YY", 9, 1],
      ],
    );
    assert.equal(c.spent.usd, GASTO.usd);
    // Sin un viaje: Ana no tiene ninguno, y lo gastado cuenta en su cuenta.
    assert.deepEqual(viajesDe(yo.cuenta.id, mesa), []);
    assert.equal(lanzador.ordenes.length, 1);
    const gasto = gastoDeLaCuenta(yo.cuenta.id, mesa);
    assert.equal(gasto.consultas.usd, GASTO.usd);
    assert.equal(gasto.total.usd, GASTO.usd);
    // Por la web, lo mismo: su ruta es su botón.
    assert.deepEqual(await pide("POST", "/requisitos", ana, { ...PEDIDO, ceiling: 1 }), {
      estado: 202,
      cuerpo: { check: 2 },
    });
    await puerta.esperar();
    assert.equal((await pide("GET", "/requisitos/2", ana)).cuerpo.check.state, "ready");
    // Lo de otro no se ve; lo que no vale se dice por su campo.
    const luis = await sesion("luis@inventado.example");
    assert.equal((await pide("GET", "/requisitos/2", luis)).estado, 404);
    assert.equal(
      (await pide("POST", "/requisitos", ana, { ...PEDIDO, countries: ["Z"] })).cuerpo.error,
      "bad_countries",
    );
    assert.equal(
      (await pide("POST", "/requisitos", ana, { ...PEDIDO, children: [9, 9, 9] })).cuerpo.error,
      "bad_children",
    );
    assert.equal(
      (
        await pide("POST", "/requisitos", ana, {
          ...PEDIDO,
          dates: { check_in: "2026-01-01", check_out: "2026-01-03" },
        })
      ).cuerpo.error,
      "bad_dates",
    );
    assert.equal((await pide("POST", "/requisitos", ana, { ...PEDIDO, name: "Ana" })).cuerpo.error, "bad_request");
    assert.equal((await pide("GET", "/requisitos", ana)).estado, 405);
  });
});

/** Un asiento de los papeles que entrega lo que la puerta 2 no deja pasar: una tabla vacía. */
function deLosQueNoPasan(): Lanzador & { veces: number } {
  const l = (async (_orden, puesto) => {
    l.veces++;
    mkdirSync(join(puesto.carpeta, "out"), { recursive: true });
    writeFileSync(
      join(puesto.carpeta, "out", "delivery.json"),
      JSON.stringify({ seat: "papers", cells: [], unknowns: [] }),
    );
    return GASTO;
  }) as Lanzador & { veces: number };
  l.veces = 0;
  return l;
}

test("el motor de los requisitos, por dentro: la puerta 2, el techo, el adelante y su tope", async () => {
  const mesa = mkdtempSync(join(tmpdir(), "el-dorado-mesa-"));
  const hoy = new Date(DESDE);
  try {
    // Lo que no pasa la puerta 2 vuelve a su asiento, dos veces; después, la tabla falta y se dice.
    const malo = deLosQueNoPasan();
    const a = pedirRequisitos({ mesa, dueno: "u-ana", pedido: PEDIDO, techo: null, hoy });
    assert.equal(
      (await llevarRequisitos(carpetaDeLaConsulta(mesa, "u-ana", a.n), malo, { hoy: () => hoy })).estado,
      "ready",
    );
    assert.equal(malo.veces, 3);
    assert.equal(consultaDeCara(mesa, "u-ana", a.n, false)?.papers?.falta, "rejected");
    // Con un techo que ya se gastó en la primera vuelta, no se lanza otra.
    const conTecho = deLosQueNoPasan();
    const b = pedirRequisitos({ mesa, dueno: "u-ana", pedido: PEDIDO, techo: GASTO.usd / 2, hoy });
    const parada = await llevarRequisitos(carpetaDeLaConsulta(mesa, "u-ana", b.n), conTecho, { hoy: () => hoy });
    assert.equal(parada.estado, "stopped");
    assert.equal(conTecho.veces, 1);
    // Sin el adelante del viajero no se lanza nada.
    const c = pedirRequisitos({ mesa, dueno: "u-ana", pedido: PEDIDO, techo: null, hoy });
    rmSync(join(carpetaDeLaConsulta(mesa, "u-ana", c.n), "adelante.json"));
    const sinBoton = lanzadorDeMentira();
    assert.equal(
      (await llevarRequisitos(carpetaDeLaConsulta(mesa, "u-ana", c.n), sinBoton, { hoy: () => hoy })).estado,
      "stopped",
    );
    assert.equal(sinBoton.ordenes.length, 0);
    // Un asiento que no entrega deja la tabla en falta: sin saber, no se dice que nada bloquee.
    const d = pedirRequisitos({ mesa, dueno: "u-ana", pedido: PEDIDO, techo: null, hoy });
    await llevarRequisitos(carpetaDeLaConsulta(mesa, "u-ana", d.n), lanzadorDeMentira({ falla: () => "calla" }), {
      hoy: () => hoy,
    });
    assert.equal(consultaDeCara(mesa, "u-ana", d.n, false)?.papers?.falta, "failed");
    // Quien viaja solo por el país de su pasaporte no tiene nada que preguntar: la tabla, vacía, sin lanzar a nadie.
    const nadie = lanzadorDeMentira();
    const e = pedirRequisitos({
      mesa,
      dueno: "u-ana",
      pedido: { ...PEDIDO, passports: ["ZZ"], children: [] },
      techo: null,
      hoy,
    });
    assert.equal(
      (await llevarRequisitos(carpetaDeLaConsulta(mesa, "u-ana", e.n), nadie, { hoy: () => hoy })).estado,
      "ready",
    );
    assert.equal(nadie.ordenes.length, 0);
    assert.deepEqual(consultaDeCara(mesa, "u-ana", e.n, false)?.papers?.casillas, []);
    // Su tope por cuenta al día; otro dueño tiene el suyo, y al día siguiente vuelve a haber.
    for (let i = consultaDeCaraN(mesa); i < REQUISITOS.deUnaCuenta; i++)
      pedirRequisitos({ mesa, dueno: "u-ana", pedido: PEDIDO, techo: null, hoy });
    assert.throws(() => pedirRequisitos({ mesa, dueno: "u-ana", pedido: PEDIDO, techo: null, hoy }), /too_many_checks/);
    pedirRequisitos({ mesa, dueno: "u-luis", pedido: PEDIDO, techo: null, hoy });
    pedirRequisitos({ mesa, dueno: "u-ana", pedido: PEDIDO, techo: null, hoy: new Date(DESDE + 25 * 3_600_000) });
    // Un dueño que no cabe en una ruta del disco no abre nada.
    assert.throws(() => pedirRequisitos({ mesa, dueno: "../ana", pedido: PEDIDO, techo: null, hoy }), /not_found/);
  } finally {
    rmSync(mesa, { recursive: true, force: true });
  }
});

const consultaDeCaraN = (mesa: string): number => readdirSync(join(mesa, "consultas", "u-ana", "requisitos")).length;

test("una consulta pasa a un viaje que pide lo mismo, si es reciente; si no, el viaje mira los suyos", async () => {
  const mesa = mkdtempSync(join(tmpdir(), "el-dorado-mesa-"));
  const run = mkdtempSync(join(tmpdir(), "el-dorado-run-"));
  const hoy = new Date(DESDE);
  try {
    const a = pedirRequisitos({ mesa, dueno: "u-ana", pedido: PEDIDO, techo: null, hoy });
    const carpeta = carpetaDeLaConsulta(mesa, "u-ana", a.n);
    await llevarRequisitos(carpeta, lanzadorDeMentira(), { hoy: () => hoy });
    const mismo = {
      ...ENTENDIDO,
      ...entendidoDeLosRequisitos(PEDIDO),
      destination: { ...ENTENDIDO.destination, country: "ZZ" },
    };
    // Otras fechas, otro país u otro pasaporte: no vale.
    for (const otro of [
      { ...mismo, dates: { ...mismo.dates, check_out: "2027-02-15" } },
      { ...mismo, destination: { ...mismo.destination, country: "XX" } },
      { ...mismo, travellers: { ...mismo.travellers, passports: ["YY", "XX", "YY"] } },
    ])
      assert.equal(papelesParaElViaje(carpeta, otro, [], hoy), null);
    // Demasiado vieja: los requisitos cambian.
    assert.equal(papelesParaElViaje(carpeta, mismo, [], new Date(DESDE + 8 * 86_400_000)), null);
    // Un viajero más con el mismo pasaporte y la misma edad: la misma tabla, con sus cuentas.
    const unoMas = { ...mismo, travellers: { ...mismo.travellers, adults: 3, passports: ["YY", "YY", "YY", "YY"] } };
    assert.equal(papelesParaElViaje(carpeta, unoMas, [], hoy)?.viajeros[0].cuantos, 3);
    // Al run: la investigación la encuentra hecha y no lanza al de los papeles.
    assert.equal(llevarAlRun(carpeta, run, mismo, [], hoy), true);
    assert.equal(papelesDelRun(run)?.casillas.length, 19);
    assert.equal(llevarAlRun(carpeta, run, mismo, [], hoy), false, "una tabla que ya está no se pisa");
    assert.ok(existsSync(join(run, PAPELES)));
  } finally {
    rmSync(mesa, { recursive: true, force: true });
    rmSync(run, { recursive: true, force: true });
  }
});
