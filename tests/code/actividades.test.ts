// El motor de las actividades, suelto (17.4). Con la casa escuchando en esta máquina, fuentes inventadas y asientos
// de mentira: sin gastar.
//
// Lo que se mira: su fila construida, con sus acciones, su ruta y su pantalla; lo pedido, campo a campo; una consulta
// de principio a fin sin viaje (los sitios, el del día a día con su puerta 9, el de las entradas por tandas con su
// puerta 13 y los días desde el centro); sin ningún sitio en los datos, que lo dice y no gasta; con el de las entradas
// fallando, que sale sin ellas y lo dice; su tope y que solo la ve su dueño; lo que pasa a un viaje que pide lo mismo
// (las entradas miradas, por sitio) y lo que no (lo elegido, y nada a uno que pide otra cosa); que pedida por el
// conductor espera el botón y saca el sitio de tu viaje; y lo de la web.

import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { SITIOS_EN_TOTAL, SITIOS_POR_LLAMADA } from "../../agent/data/capa_entradas.ts";
import { accionDe, motorDe } from "../../agent/data/acciones.ts";
import { PANTALLAS_DEL_CHAT } from "../../agent/data/chat.ts";
import type { Hecho, Quien } from "../../agent/launcher/acciones.ts";
import {
  ACTIVIDADES,
  comprobarPedidoDeActividades,
  MOTOR_DE_LAS_ACTIVIDADES,
  pideLoMismo,
} from "../../agent/launcher/actividades.ts";
import { ENTRADAS_DE_UNA_CONSULTA } from "../../agent/launcher/capa_entradas.ts";
import { sesionDe, type Cuenta } from "../../agent/launcher/cuentas.ts";
import type { Fuentes } from "../../agent/launcher/investigar.ts";
import {
  carpetaDeUnaConsulta,
  llevarConsulta,
  pedirConsulta,
  type ConsultaPedida,
} from "../../agent/launcher/motor.ts";
import { MOTORES_SUELTOS } from "../../agent/launcher/motores.ts";
import { CABECERA_DE_LA_SESION, puertaALaWeb, type Puerta } from "../../agent/launcher/puerta_a_la_web.ts";
import { respuestasDe } from "../../agent/scripts/empezar.ts";
import { fuentesInventadas, lanzadorDeMentira, leerJson, type DeMentira } from "../cases/inventado/asientos.ts";
import { ENTENDIDO } from "../cases/inventado/investigacion.ts";
import { ESTANCIA } from "../cases/inventado/inventado.ts";
import {
  comoUnViaje,
  loQueMira,
  pedidoDeLasActividades,
  respuestasDeLaConsulta,
} from "../../web/src/lib/actividades.ts";
import { pantallaDelPlan } from "../../web/src/lib/chat.ts";
import {
  consultaQueVale,
  dondeSeVeLaConsulta,
  loQueCostariaUnaConsulta,
  motorDeLaWeb,
} from "../../web/src/lib/motores.ts";
import { IDIOMAS, TEXTOS } from "../../web/src/lib/textos.ts";

const LLAVE = "una-llave-larga-e-inventada-para-la-web";
const CORREO = "ana@inventado.example";
const DESDE = new Date("2027-01-01T00:00:00Z").getTime();

/** Lo que pediría un viaje como el inventado: a Villa Inventada, en sus fechas, dos adultos, lo mismo que busca. */
const COMO_EL_VIAJE = {
  dates: { check_in: ESTANCIA.entrada, check_out: ESTANCIA.salida },
  travellers: { adults: 2, children: [] },
  looking_for: [...ENTENDIDO.looking_for],
  pace: "normal",
  language: "es",
  currency: "EUR",
};
const LUGAR = {
  name: "Villa Inventada",
  country: "ZZ",
  kind: "city",
  centre: { lat: ESTANCIA.lat, lon: ESTANCIA.lon },
  box: ENTENDIDO.destination.box,
};

type Casa = {
  puerta: Puerta;
  mesa: string;
  lanzador: ReturnType<typeof lanzadorDeMentira>;
  pide: (
    metodo: string,
    ruta: string,
    sesion: string | null,
    cuerpo?: unknown,
  ) => Promise<{ estado: number; cuerpo: any }>;
  sesion: (correo: string) => Promise<string>;
  quien: (sesion: string) => Quien;
};

async function conCasa(
  prueba: (c: Casa) => Promise<void>,
  o: { fuentes?: () => Fuentes; mentira?: DeMentira; retener?: Promise<void> } = {},
): Promise<void> {
  const mesa = mkdtempSync(join(tmpdir(), "el-dorado-mesa-"));
  const hoy = (): Date => new Date(DESDE);
  const lanzador = lanzadorDeMentira(o.mentira);
  const puerta = puertaALaWeb({
    mesa,
    llave: LLAVE,
    secreto: Buffer.alloc(32, 7),
    fuentes: o.fuentes ?? fuentesInventadas,
    hoy,
    cadaMs: 15,
    comprobarEnlace: async () => "ok",
    // Con `retener`, cada asiento espera a que se suelte: así se ve la consulta mientras trabaja.
    lanzadorDeLaCasa:
      o.retener === undefined
        ? lanzador
        : ((async (...a: Parameters<typeof lanzador>) => {
            await o.retener;
            return lanzador(...a);
          }) as typeof lanzador),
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
  try {
    await prueba({ puerta, mesa, lanzador, pide, sesion, quien });
  } finally {
    await puerta.esperar();
    await puerta.cerrar();
    rmSync(mesa, { recursive: true, force: true });
  }
}

const runDe = (mesa: string, id: string, n = 1): string => join(mesa, "viajes", id, "runs", String(n));
/** Los puestos de un asiento que se montaron en una carpeta: es lo que se lanza y se paga. */
const puestosDe = (carpeta: string, prefijo: string): string[] =>
  existsSync(join(carpeta, "sellos")) ? readdirSync(join(carpeta, "sellos")).filter((x) => x.startsWith(prefijo)) : [];

// ---------- 1. sus datos y lo pedido

test("las actividades, en datos: construido, con sus dos acciones, su ruta, su pantalla y su tope", () => {
  const m = motorDe("activities");
  assert.equal(m?.estado, "built");
  assert.equal(m?.punto, undefined);
  assert.deepEqual(m?.tope, { deUnaCuenta: 10, horas: 24, diasQueVale: 7 });
  assert.deepEqual(m?.asientos, ["sights-picker", "tickets"]);
  assert.equal(MOTORES_SUELTOS.activities, MOTOR_DE_LAS_ACTIVIDADES as unknown);
  assert.equal(accionDe("find_activities")?.ruta, "POST /actividades");
  assert.equal(accionDe("activities_state")?.ruta, "GET /actividades/<n>");
  assert.ok("activities_search" in PANTALLAS_DEL_CHAT);
  assert.equal(motorDeLaWeb("activities")?.hecho, true);
});

test("lo pedido se mira campo a campo, con los topes de un viaje", () => {
  const hoy = "2027-01-01";
  const bueno = comprobarPedidoDeActividades({ ...COMO_EL_VIAJE, trip: "un-viaje", ceiling: 5 }, hoy);
  assert.deepEqual(bueno, { ...COMO_EL_VIAJE, travellers: { adults: 2, children: [] } });
  assert.equal("trip" in bueno, false, "el viaje solo lo usa la puerta");
  for (const [malo, clave] of [
    [{ ...COMO_EL_VIAJE, dates: { check_in: "2026-12-01", check_out: "2026-12-03" } }, "bad_dates"],
    [{ ...COMO_EL_VIAJE, dates: { check_in: "2027-03-05", check_out: "2027-03-05" } }, "bad_dates"],
    [{ ...COMO_EL_VIAJE, travellers: { adults: 0, children: [] } }, "bad_travellers"],
    [{ ...COMO_EL_VIAJE, travellers: { adults: 2, children: [18] } }, "bad_travellers"],
    [{ ...COMO_EL_VIAJE, travellers: { adults: 2, children: [], passports: ["YY"] } }, "bad_travellers"],
    [{ ...COMO_EL_VIAJE, looking_for: ["x".repeat(301)] }, "bad_looking_for"],
    [{ ...COMO_EL_VIAJE, pace: "fast" }, "bad_pace"],
    [{ ...COMO_EL_VIAJE, language: "spanish" }, "bad_language"],
    [{ ...COMO_EL_VIAJE, currency: "EU" }, "bad_currency"],
    [{ ...COMO_EL_VIAJE, trip: "../otro" }, "bad_trip"],
    [{ ...COMO_EL_VIAJE, where: "Villa" }, "bad_request"],
  ] as const)
    assert.throws(() => comprobarPedidoDeActividades(malo, hoy), new RegExp(clave), JSON.stringify(malo));
});

// ---------- 2. de principio a fin, sin viaje

test("de principio a fin, sin viaje: elige, mira las entradas y reparte los días", async () => {
  await conCasa(async ({ puerta, mesa, lanzador, pide, sesion, quien }) => {
    const ana = await sesion(CORREO);
    // Sin sitio del mapa ni viaje, no hay dónde mirar.
    assert.equal((await pide("POST", "/actividades", ana, COMO_EL_VIAJE)).cuerpo.error, "no_place");
    const r = await pide("POST", "/actividades", ana, { ...COMO_EL_VIAJE, place: LUGAR });
    assert.deepEqual([r.estado, r.cuerpo], [202, { check: 1 }]);
    await puerta.esperar();
    const c = (await pide("GET", "/actividades/1", ana)).cuerpo.check;
    assert.equal(c.engine, "activities");
    assert.equal(c.state, "ready");
    const a = c.activities;
    assert.equal(a.falta, null);
    assert.ok(a.paradas.length > 0, "elige");
    assert.ok(a.noVan.length > 0 && a.noVan.every((s: any) => s.nombre && s.porQue), "y dice lo que no, con su porqué");
    assert.equal(a.dias.length, 4, "tres noches, cuatro días");
    assert.equal(a.desdeElCentro, true);
    assert.deepEqual(a.destino.punto, LUGAR.centre);
    // Las entradas, miradas por su asiento, con su fuente y su fecha.
    assert.equal(a.entradas.falta, null);
    assert.ok(a.entradas.sitios.some((e: any) => e.mirado && e.precios?.length > 0));
    // Lanzó al del día a día y al de las entradas, una vez por tanda: nada más.
    const carpeta = carpetaDeUnaConsulta(mesa, quien(ana).cuenta.id, MOTOR_DE_LAS_ACTIVIDADES.datos, 1);
    const tandas = Math.ceil(Math.min(a.paradas.length, SITIOS_EN_TOTAL) / SITIOS_POR_LLAMADA);
    assert.equal(lanzador.ordenes.length, 1 + tandas);
    assert.equal(puestosDe(carpeta, "sitios").length, 1);
    // El del día a día vio una sola base y una sola zona, la del sitio elegido.
    const ruta = leerJson(join(carpeta, "puestos", "sitios-v1", "in", "route.json"));
    assert.equal(ruta.bases.length, 1);
    assert.equal(ruta.zones.length, 1);
    assert.deepEqual(ruta.zones[0].centre, LUGAR.centre);
    // Lo que gastó cuenta, y la web lo lee con su forma.
    assert.ok(c.spent.usd > 0);
    const deLaWeb = consultaQueVale(c);
    assert.equal(deLaWeb?.activities?.paradas.length, a.paradas.length);
    // Y sus días se pintan como los de un viaje, sin lo que es de un viaje.
    const v = comoUnViaje(deLaWeb!.activities!);
    assert.deepEqual([v.alojamientos, v.maneras, v.transportes], [[], [], []]);
    const lista = (await pide("GET", "/consultas", ana)).cuerpo;
    assert.deepEqual(
      lista.checks.map((x: any) => [x.engine, x.n, x.state]),
      [["activities", 1, "ready"]],
    );
    assert.deepEqual(
      lista.each.activities.map((x: any) => x.seat),
      ["sights-picker", "tickets"],
    );
    // Lo que suele costar ya se sabe, con lo que gastó esta consulta: una llamada de cada asiento, por las que hace.
    assert.deepEqual(
      lista.each.activities.map((x: any) => [x.seat, x.usd !== null, x.calls]),
      [
        ["sights-picker", true, 1],
        ["tickets", true, Math.ceil(SITIOS_EN_TOTAL / SITIOS_POR_LLAMADA)],
      ],
    );
    assert.ok((loQueCostariaUnaConsulta(lista.each.activities) ?? 0) > 0);
    assert.equal((await pide("GET", "/actividades/9", ana)).estado, 404);
  });
});

test("sin ningún sitio en los datos abiertos, lo dice y no lanza a nadie", async () => {
  await conCasa(
    async ({ puerta, lanzador, pide, sesion }) => {
      const ana = await sesion(CORREO);
      await pide("POST", "/actividades", ana, { ...COMO_EL_VIAJE, place: LUGAR });
      await puerta.esperar();
      const c = (await pide("GET", "/actividades/1", ana)).cuerpo.check;
      assert.equal(c.state, "ready");
      assert.equal(c.activities.falta, "no_sights");
      assert.deepEqual(c.activities.paradas, []);
      assert.equal(lanzador.ordenes.length, 0, "no se lanza a nadie");
      assert.equal(c.spent.usd, 0, "ni se gasta");
    },
    { fuentes: () => ({ ...fuentesInventadas(), sitios: async () => [] }) },
  );
});

test("con el de las entradas fallando, sale sin ellas y lo dice", async () => {
  await conCasa(
    async ({ puerta, pide, sesion }) => {
      const ana = await sesion(CORREO);
      await pide("POST", "/actividades", ana, { ...COMO_EL_VIAJE, place: LUGAR });
      await puerta.esperar();
      const c = (await pide("GET", "/actividades/1", ana)).cuerpo.check;
      assert.equal(c.state, "ready");
      assert.equal(c.activities.entradas.falta, "failed");
      assert.ok(c.activities.paradas.length > 0, "los días salen igual");
      assert.ok(c.activities.dias.some((d: any) => d.paradas.length > 0));
    },
    { mentira: { falla: (asiento) => (asiento === "tickets" ? "rompe" : null) } },
  );
});

// ---------- 3. su tope, y solo su dueño

test("su tope por cuenta, y solo la ve su dueño", async () => {
  await conCasa(async ({ puerta, mesa, pide, sesion, quien }) => {
    const ana = await sesion(CORREO);
    const luis = await sesion("luis@inventado.example");
    const yo = quien(ana).cuenta.id;
    const m = MOTOR_DE_LAS_ACTIVIDADES;
    for (let i = 0; i < m.datos.tope.deUnaCuenta - 1; i++)
      pedirConsulta({
        motor: m,
        mesa,
        dueno: yo,
        pedido: { ...COMO_EL_VIAJE, place: LUGAR },
        techo: null,
        hoy: new Date(DESDE),
      });
    assert.equal((await pide("POST", "/actividades", ana, { ...COMO_EL_VIAJE, place: LUGAR })).estado, 202);
    await puerta.esperar();
    const tope = await pide("POST", "/actividades", ana, { ...COMO_EL_VIAJE, place: LUGAR });
    assert.deepEqual([tope.estado, tope.cuerpo.error], [429, "too_many_checks"]);
    assert.deepEqual((await pide("GET", "/consultas", luis)).cuerpo.checks, []);
    assert.equal((await pide("GET", "/actividades/1", luis)).estado, 404);
    const deLuis = await puerta.acciones.hacer("activities_state", quien(luis), { pedido: { n: 10 } });
    assert.equal((deLuis as Extract<Hecho, { hecho: false }>).por, "not_found");
  });
});

// ---------- 4. lo que pasa a un viaje, y lo que no

test("al viaje que pide lo mismo pasan sus entradas, no lo elegido; y a otro, nada", async () => {
  await conCasa(async ({ puerta, mesa, pide, sesion }) => {
    const ana = await sesion(CORREO);
    await pide("POST", "/actividades", ana, { ...COMO_EL_VIAJE, place: LUGAR });
    await puerta.esperar();
    const id = (await pide("POST", "/viajes", ana, { understood: ENTENDIDO })).cuerpo.trip.id as string;
    assert.equal((await pide("POST", `/viajes/${id}/empezar`, ana, {})).estado, 202);
    await puerta.esperar();
    const run = runDe(mesa, id);
    assert.ok(existsSync(join(run, ENTRADAS_DE_UNA_CONSULTA)), "sus entradas, en el run");
    // Lo elegido se elige otra vez, con la ruta del viaje; las entradas de lo elegido otra vez no se miran.
    assert.equal(puestosDe(run, "sitios").length, 1, "el del día a día, otra vez");
    assert.deepEqual(puestosDe(run, "entradas"), [], "el de las entradas, no");
    const entradas = leerJson(join(run, "entradas.json"));
    assert.equal(entradas.falta, null);
    assert.ok(entradas.sitios.some((e: any) => e.mirado && e.precios?.length > 0));
    assert.deepEqual((await pide("GET", "/actividades/1", ana)).cuerpo.check.trips, [id]);

    // Otro viaje, que busca otra cosa: no pide lo mismo, y mira las suyas.
    const otro = (await pide("POST", "/viajes", ana, { understood: { ...ENTENDIDO, looking_for: ["museos"] } })).cuerpo
      .trip.id as string;
    await pide("POST", `/viajes/${otro}/empezar`, ana, {});
    await puerta.esperar();
    assert.equal(existsSync(join(runDe(mesa, otro), ENTRADAS_DE_UNA_CONSULTA)), false);
    assert.ok(puestosDe(runDe(mesa, otro), "entradas").length > 0, "otro viaje mira las suyas");
  });
});

test("pedir lo mismo: el mismo sitio, las mismas fechas, lo que buscas, el mismo grupo y el mismo idioma", () => {
  const pedida: ConsultaPedida = {
    n: 1,
    motor: "activities",
    cuando: new Date(DESDE).toISOString(),
    pedido: comprobarPedidoDeActividades(COMO_EL_VIAJE, "2027-01-01"),
    lugar: LUGAR as ConsultaPedida["lugar"],
  };
  const p = pedida as never;
  assert.equal(pideLoMismo(p, ENTENDIDO), true);
  // El ritmo no cuenta: los días se reparten otra vez. El nombre del sitio tampoco: cambia con el idioma, y el sitio
  // es su país y su centro, como en los otros motores.
  assert.equal(pideLoMismo(p, { ...ENTENDIDO, pace: "full" }), true);
  assert.equal(pideLoMismo(p, { ...ENTENDIDO, destination: { ...ENTENDIDO.destination, name: "Otra Villa" } }), true);
  for (const otro of [
    { ...ENTENDIDO, destination: { ...ENTENDIDO.destination, country: "YY" } },
    { ...ENTENDIDO, destination: { ...ENTENDIDO.destination, centre: { lat: 10.1, lon: 20 } } },
    { ...ENTENDIDO, dates: { ...ENTENDIDO.dates, check_out: "2027-03-09" } },
    { ...ENTENDIDO, looking_for: ["comer bien"] },
    { ...ENTENDIDO, travellers: { ...ENTENDIDO.travellers, children: [7] } },
    { ...ENTENDIDO, language: "en" },
  ])
    assert.equal(pideLoMismo(p, otro), false, JSON.stringify(otro).slice(0, 80));
});

// ---------- 5. pedida por el conductor

test("pedida por el conductor, espera el botón, y el sitio sale de tu viaje", async () => {
  await conCasa(async ({ puerta, mesa, lanzador, pide, quien, sesion }) => {
    const ana = await sesion(CORREO);
    const yo = quien(ana);
    const id = (await pide("POST", "/viajes", ana, { understood: ENTENDIDO })).cuerpo.trip.id as string;
    const { language: _l, currency: _c, ...sinIdioma } = COMO_EL_VIAJE;
    // Lo que buscas, pedido por el conductor: de la lista cerrada, como en un viaje (arreglo del bloque 17).
    const h = (await puerta.acciones.hacer("find_activities", yo, {
      pedido: {
        ...sinIdioma,
        looking_for: ["Comer bien"],
        language: "es",
        currency: "EUR",
        trip: id,
        place: LUGAR,
        ceiling: 100,
      },
    })) as Extract<Hecho, { por: "your_button" }>;
    assert.equal(h.por, "your_button");
    assert.equal(lanzador.ordenes.length, 0, "nada se lanza sin tu botón");
    assert.equal(existsSync(join(mesa, "consultas")), false, "ni se abre la consulta");
    const campos = h.espera.asked.map((l) => l.field);
    assert.ok(campos.includes("dates.check_in") && campos.includes("pace") && campos.includes("trip"));
    assert.ok(!campos.some((c) => c.startsWith("place") || c === "ceiling"));
    assert.equal(h.espera.impact.spends, true);
    const hecho = (await puerta.acciones.pulsar(yo, h.espera.button, { techo: null })) as Extract<
      Hecho,
      { hecho: true }
    >;
    assert.deepEqual(hecho.respuesta, { estado: 202, cuerpo: { check: 1 } });
    await puerta.esperar();
    const c = (await pide("GET", "/actividades/1", ana)).cuerpo.check;
    assert.equal(c.state, "ready");
    assert.equal(c.place.name, ENTENDIDO.destination.name, "el sitio, del viaje");
    // Un viaje que no es tuyo no da sitio.
    const luis = await sesion("luis@inventado.example");
    const r = await pide("POST", "/actividades", luis, { ...COMO_EL_VIAJE, trip: id });
    assert.equal(r.estado, 404);
  });
});

test("llevarla a mano sigue desde el disco: sin botón no lanza nada", async () => {
  const mesa = mkdtempSync(join(tmpdir(), "el-dorado-mesa-"));
  try {
    const pedida = pedirConsulta({
      motor: MOTOR_DE_LAS_ACTIVIDADES,
      mesa,
      dueno: "u-ana",
      pedido: { ...COMO_EL_VIAJE, place: LUGAR },
      techo: null,
      hoy: new Date(DESDE),
    });
    const carpeta = carpetaDeUnaConsulta(mesa, "u-ana", MOTOR_DE_LAS_ACTIVIDADES.datos, pedida.n);
    rmSync(join(carpeta, "adelante.json"));
    const lanzador = lanzadorDeMentira();
    const e = await llevarConsulta(MOTOR_DE_LAS_ACTIVIDADES, carpeta, lanzador, {
      hoy: () => new Date(DESDE),
      fuentes: fuentesInventadas(),
    });
    assert.deepEqual([e.estado, e.estado === "stopped" ? e.por : null], ["stopped", "no_button"]);
    assert.equal(lanzador.ordenes.length, 0);
    assert.equal(existsSync(join(carpeta, ACTIVIDADES)), false);
  } finally {
    rmSync(mesa, { recursive: true, force: true });
  }
});

// ---------- 6. la web

test("la web: lo que pide, su pantalla, su dirección y sus textos", () => {
  const r = {
    ...respuestasDe(
      { nombre: "Villa Inventada", pais: "ZZ", clase: "city", centro: LUGAR.centre, caja: LUGAR.box },
      { entrada: ESTANCIA.entrada, salida: ESTANCIA.salida },
      { idioma: "es", moneda: "EUR" },
    ),
    adultos: 2,
    buscas: [...ENTENDIDO.looking_for],
  };
  const dado = pedidoDeLasActividades(r, "2027-01-01");
  assert.ok("pedido" in dado);
  // El sitio lo mira lo común; lo demás, el motor, y es lo mismo que pide un viaje como el inventado.
  const { place, ...suyo } = dado.pedido;
  assert.deepEqual(place, LUGAR);
  assert.deepEqual(comprobarPedidoDeActividades(suyo, "2027-01-01"), COMO_EL_VIAJE);
  assert.deepEqual(pedidoDeLasActividades({ ...r, ninos: [null] }, "2027-01-01"), { falta: "sinEdad" });
  assert.deepEqual(pedidoDeLasActividades({ ...r, moneda: null }, "2027-01-01"), { falta: "sinMoneda" });
  assert.deepEqual(pedidoDeLasActividades({ ...r, entrada: "2026-01-01" }, "2027-01-01"), { falta: "sinFechas" });
  // De una consulta, a las respuestas de un viaje entero: lo mismo que pediste.
  const vuelta = respuestasDeLaConsulta({ asked: dado.pedido, place: dado.pedido.place }, "es");
  assert.deepEqual(
    [vuelta?.destino.nombre, vuelta?.entrada, vuelta?.adultos, vuelta?.buscas, vuelta?.ritmo, vuelta?.moneda],
    ["Villa Inventada", ESTANCIA.entrada, 2, ENTENDIDO.looking_for, "normal", "EUR"],
  );
  assert.deepEqual(loQueMira(ESTANCIA.entrada, ESTANCIA.salida).entradas, SITIOS_EN_TOTAL);
  const plan = { pestana: "days", dia: null, parada: null, ficha: null, transporte: false, cambios: false } as const;
  assert.deepEqual(pantallaDelPlan({ ...plan, etapa: "motor", motor: { clave: "activities", n: 2 } }), {
    at: "activities_search",
    ref: "2",
  });
  assert.equal(dondeSeVeLaConsulta("activities", 2), "/plan?engine=activities&check=2");
  for (const idioma of IDIOMAS) {
    const x = TEXTOS[idioma].motores;
    assert.ok(x.actividades.desdeElCentro("Villa").includes("Villa"));
    for (const falta of ["failed", "late", "rejected", "no_contract"]) assert.ok(x.actividades.sinEntradas[falta]);
    for (const clave of ["no_place", "bad_travellers", "bad_pace", "bad_currency"])
      assert.notEqual(x.fallo(clave), x.fallo("otra"), `${idioma} ${clave}`);
    assert.doesNotMatch(JSON.stringify(x.actividades), /\bthe house\b|\bla casa\b|seat|asiento/i);
  }
});

// ---------- la espera: algo que mirar y por dónde va (arreglos de la revisión del bloque 17)

test("mientras trabaja salen las cartas del carrusel y por dónde va; al acabar, no", async () => {
  let soltar = (): void => {};
  const retener = new Promise<void>((r) => (soltar = r));
  await conCasa(
    async ({ puerta, pide, sesion }) => {
      // Si algo falla antes de soltarlos, se sueltan igual: la casa no se queda esperando.
      setTimeout(() => soltar(), 20_000).unref();
      const ana = await sesion(CORREO);
      assert.equal((await pide("POST", "/actividades", ana, { ...COMO_EL_VIAJE, place: LUGAR })).estado, 202);
      let c: any;
      for (let i = 0; i < 200; i++) {
        c = (await pide("GET", "/actividades/1", ana)).cuerpo.check;
        if (c.step?.seat === "sights-picker") break;
        await new Promise((r) => setTimeout(r, 10));
      }
      assert.equal(c.state, "working");
      assert.ok(c.cards.length > 0, "hay cartas que mirar");
      assert.ok(c.cards.every((k: any) => k.nombre && (k.foto === null || k.foto.url.startsWith("https://"))));
      assert.deepEqual(Object.keys(c.step).sort(), ["calls_at_most", "calls_done", "seat"]);
      assert.equal(c.step.calls_done, 0);
      assert.ok(c.step.calls_at_most >= 2);
      // En la lista de tus consultas, sin las cartas.
      const lista = (await pide("GET", "/consultas", ana)).cuerpo.checks;
      assert.equal(lista[0].cards, undefined);
      soltar();
      await puerta.esperar();
      const lista2 = (await pide("GET", "/actividades/1", ana)).cuerpo.check;
      assert.equal(lista2.state, "ready");
      assert.equal(lista2.cards, undefined, "al acabar, sin cartas");
      assert.equal(lista2.step, undefined);
    },
    { retener },
  );
});

test("si el carrusel falla, la consulta sigue sin cartas; y una parada no las enseña", async () => {
  const sinCarrusel = (): Fuentes => ({
    ...fuentesInventadas(),
    fotos: async () => {
      throw new Error("no contesta");
    },
    curiosidades: async () => {
      throw new Error("no contesta");
    },
  });
  // Las fotos de los días también fallan: sale sin fotos, y lo dice, como antes.
  await conCasa(
    async ({ puerta, pide, sesion }) => {
      const ana = await sesion(CORREO);
      await pide("POST", "/actividades", ana, { ...COMO_EL_VIAJE, place: LUGAR });
      await puerta.esperar();
      const c = (await pide("GET", "/actividades/1", ana)).cuerpo.check;
      assert.equal(c.state, "ready");
      assert.ok(c.activities.paradas.length > 0);
      assert.equal(c.cards, undefined);
    },
    { fuentes: sinCarrusel },
  );
  await conCasa(
    async ({ puerta, pide, sesion }) => {
      const ana = await sesion(CORREO);
      await pide("POST", "/actividades", ana, { ...COMO_EL_VIAJE, place: LUGAR });
      await puerta.esperar();
      const c = (await pide("GET", "/actividades/1", ana)).cuerpo.check;
      assert.equal(c.state, "stopped");
      assert.equal(c.cards, undefined);
    },
    { mentira: { falla: (asiento) => (asiento === "sights-picker" ? "rompe" : null) } },
  );
});
