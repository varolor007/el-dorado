// El motor del alojamiento, suelto (17.3). Con la casa escuchando en esta máquina, fuentes inventadas y asientos de
// mentira: sin gastar.
//
// Lo que se mira: lo pedido, campo a campo, y de dónde salen las zonas; una búsqueda de principio a fin sin viaje, con
// su puerta 4, el que mira a cada finalista con su puerta 5 y lo que se quedó fuera por su porqué; que sin ningún
// alojamiento con precio lo dice y no gasta en mirar; su tope por cuenta y el de mirar; que solo la ve su dueño; que
// pasa a un viaje que pide lo mismo sin volver a mirar ni a pagar, y no a uno que pide otra cosa ni cuando ha caducado;
// que pedida por el conductor espera el botón del viajero; y lo de la web: lo que pide, su pantalla y el viaje entero.

import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ALOJAMIENTO_SUELTO, MOTORES } from "../../agent/data/acciones.ts";
import {
  CANDIDATOS_QUE_BASTAN,
  ESCALERA_DE_MINIMOS,
  ESCALERA_DE_RADIO,
  FINALISTAS,
  RADIO_MAXIMO,
} from "../../agent/data/cribas.ts";
import { PANTALLAS_DEL_CHAT } from "../../agent/data/chat.ts";
import type { Hecho, Quien } from "../../agent/launcher/acciones.ts";
import { DE_UNA_CONSULTA } from "../../agent/launcher/alojamiento.ts";
import {
  comprobarPedidoDeAlojamiento,
  fueraPor,
  loQueSale,
  MOTOR_DEL_ALOJAMIENTO,
  pideLoMismo,
  zonasDelPedido,
  type PedidoDeAlojamientoSuelto,
} from "../../agent/launcher/alojamiento_suelto.ts";
import { sesionDe, type Cuenta } from "../../agent/launcher/cuentas.ts";
import type { Fuentes } from "../../agent/launcher/investigar.ts";
import { carpetaDeUnaConsulta, llevarConsulta, pedirConsulta } from "../../agent/launcher/motor.ts";
import { MOTORES_SUELTOS } from "../../agent/launcher/motores.ts";
import { CABECERA_DE_LA_SESION, puertaALaWeb, type Puerta } from "../../agent/launcher/puerta_a_la_web.ts";
import { puestosDe } from "../../agent/launcher/puesto.ts";
import { trabajosDe } from "../../agent/launcher/trabajos.ts";
import { FUERA_POR } from "../../agent/output/alojamiento_suelto.ts";
import type { Entendido } from "../../agent/scripts/formas.ts";
import { respuestasDe } from "../../agent/scripts/empezar.ts";
import { fuentesInventadas, lanzadorDeMentira, leerJson } from "../cases/inventado/asientos.ts";
import { ENTENDIDO } from "../cases/inventado/investigacion.ts";
import { ALOJAMIENTOS, ESTANCIA, fuenteInventada, PRECIOS, precioPara } from "../cases/inventado/inventado.ts";
import { buscarDondeHaya } from "../../agent/scripts/busqueda_alojamiento.ts";
import type { FuenteAlojamiento } from "../../agent/tools/fuentes/tipos.ts";
import { pedidoDelAlojamiento, respuestasDeLaBusqueda } from "../../web/src/lib/alojamiento_suelto.ts";
import { dondeSeVe, pantallaDelPlan } from "../../web/src/lib/chat.ts";
import { consultaQueVale, loQueCostariaUnaConsulta, MOTORES_DE_LA_WEB } from "../../web/src/lib/motores.ts";
import { IDIOMAS, TEXTOS } from "../../web/src/lib/textos.ts";

const LLAVE = "una-llave-larga-e-inventada-para-la-web";
const CORREO = "ana@inventado.example";
const DESDE = new Date("2027-01-01T00:00:00Z").getTime();

/** Lo que pediría un viaje como el inventado: su sitio, sus fechas, sus dos viajeros de YY, en euros, y sus gustos. */
const COMO_EL_VIAJE = {
  where: {
    name: "Villa Inventada",
    country: "ZZ",
    centre: { lat: ESTANCIA.lat, lon: ESTANCIA.lon },
    box: ENTENDIDO.destination.box,
  },
  dates: { check_in: ESTANCIA.entrada, check_out: ESTANCIA.salida },
  who: { adults: 2, children: [], rooms: 1, passport: "YY", currency: "EUR" },
  tastes: [
    { thing: "gym", weight: "must" },
    { thing: "views", weight: "like" },
  ],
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

async function conCasa(prueba: (c: Casa) => Promise<void>, fuentes: () => Fuentes = fuentesInventadas): Promise<void> {
  const mesa = mkdtempSync(join(tmpdir(), "el-dorado-mesa-"));
  const hoy = (): Date => new Date(DESDE);
  const lanzador = lanzadorDeMentira();
  const puerta = puertaALaWeb({
    mesa,
    llave: LLAVE,
    secreto: Buffer.alloc(32, 7),
    fuentes,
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
  try {
    await prueba({ puerta, mesa, lanzador, pide, sesion, quien });
  } finally {
    await puerta.esperar();
    await puerta.cerrar();
    rmSync(mesa, { recursive: true, force: true });
  }
}

const runDe = (mesa: string, id: string, n = 1): string => join(mesa, "viajes", id, "runs", String(n));
/** Los puestos del que mira que trabajaron en una carpeta: es lo que se lanza y se paga. */
/** Los alojamientos que una carpeta miró y pasaron sus puertas. */
const bienMirados = (carpeta: string): string[] =>
  leerJson(join(carpeta, "como_es.json"))
    .alojamientos.filter((a: any) => a.pasadas.some((x: any) => x.metodo.verde && x.comoEs.verde))
    .map((a: any) => a.alojamiento);

const miradasPagadas = (carpeta: string): string[] =>
  trabajosDe(carpeta)
    .filter((t) => /^a\d+-p\d+$/.test(t.puesto) && t.estado !== "queued")
    .map((t) => t.puesto);

/** Una búsqueda hecha a mano, en la mesa, para un dueño y un día: lo pedido, la búsqueda y el que mira. */
async function hechaAMano(mesa: string, dueno: string, cuando: Date, pedido: unknown = COMO_EL_VIAJE): Promise<string> {
  const c = pedirConsulta({ motor: MOTOR_DEL_ALOJAMIENTO, mesa, dueno, pedido, techo: null, hoy: cuando });
  const carpeta = carpetaDeUnaConsulta(mesa, dueno, MOTOR_DEL_ALOJAMIENTO.datos, c.n);
  await llevarConsulta(MOTOR_DEL_ALOJAMIENTO, carpeta, lanzadorDeMentira(), {
    hoy: () => cuando,
    fuentes: fuentesInventadas(),
  });
  return carpeta;
}

// ---------- 1. en datos, y lo pedido

test("el del alojamiento, en datos: construido, con sus dos acciones, su pantalla, su tope y sus dos días", () => {
  const m = MOTORES.find((x) => x.clave === "lodging");
  assert.equal(m?.estado, "built");
  assert.deepEqual(m?.acciones, ["search_lodging", "lodging_search_state"]);
  assert.equal(m?.pantalla, "lodging_search");
  assert.ok(m !== undefined && m.pantalla in PANTALLAS_DEL_CHAT);
  assert.deepEqual(m?.tope, { deUnaCuenta: 10, horas: 24, diasQueVale: 2 });
  assert.equal(MOTORES_SUELTOS.lodging?.datos, m);
  assert.equal(MOTORES_DE_LA_WEB.find((x) => x.clave === "lodging")?.hecho, true);
});

test("lo pedido se mira campo a campo, y lo que no vale se dice por su clave", () => {
  const hoy = "2027-01-01";
  const bien = comprobarPedidoDeAlojamiento(COMO_EL_VIAJE, hoy);
  assert.deepEqual(bien.tastes, COMO_EL_VIAJE.tastes);
  assert.equal(bien.where.radius_m, null);
  const malo = (cambio: Record<string, unknown>, clave: string): void =>
    assert.throws(() => comprobarPedidoDeAlojamiento({ ...COMO_EL_VIAJE, ...cambio }, hoy), new RegExp(clave));
  malo({ said: "algo" }, "bad_request");
  malo({ where: { ...COMO_EL_VIAJE.where, country: "Z" } }, "bad_where");
  malo({ where: { ...COMO_EL_VIAJE.where, name: "" } }, "bad_where");
  malo({ where: { ...COMO_EL_VIAJE.where, radius_m: 50 } }, "bad_where");
  malo({ where: { ...COMO_EL_VIAJE.where, box: { west: 0, south: 2, east: 1, north: 1 } } }, "bad_where");
  // Un país entero no es un sitio donde dormir.
  malo({ where: { ...COMO_EL_VIAJE.where, box: { west: 10, south: 5, east: 30, north: 15 } } }, "too_wide");
  malo({ dates: { check_in: "2026-12-01", check_out: "2026-12-03" } }, "bad_dates");
  malo({ dates: { check_in: "2027-03-05", check_out: "2027-03-05" } }, "bad_dates");
  malo({ who: { ...COMO_EL_VIAJE.who, adults: 0 } }, "bad_who");
  malo({ who: { ...COMO_EL_VIAJE.who, rooms: 3 } }, "bad_rooms");
  malo({ who: { ...COMO_EL_VIAJE.who, children: [18] } }, "bad_children");
  malo({ who: { ...COMO_EL_VIAJE.who, passport: "Y" } }, "bad_passport");
  malo({ who: { ...COMO_EL_VIAJE.who, currency: "EU" } }, "bad_currency");
  malo(
    {
      tastes: [
        { thing: "gym", weight: "must" },
        { thing: "gym", weight: "like" },
      ],
    },
    "bad_tastes",
  );
  malo({ tastes: [{ thing: "the lighthouse", weight: "must" }] }, "bad_tastes");
});

test("de dónde salen las zonas: un punto con su radio; una ciudad entera, como la parte el primer vistazo", () => {
  const hoy = "2027-01-01";
  const punto = comprobarPedidoDeAlojamiento({ ...COMO_EL_VIAJE, where: { ...COMO_EL_VIAJE.where, box: null } }, hoy);
  assert.deepEqual(
    zonasDelPedido(punto).map((z) => z.radio),
    [ALOJAMIENTO_SUELTO.radioDePartida],
  );
  const conRadio = { ...punto, where: { ...punto.where, radius_m: 800 } };
  assert.deepEqual(
    zonasDelPedido(conRadio).map((z) => z.radio),
    [800],
  );
  // Una ciudad que cabe en el radio más ancho que se busca: un círculo, en su centro, que la encierra.
  const ciudad = comprobarPedidoDeAlojamiento(COMO_EL_VIAJE, hoy);
  const [una, ...otras] = zonasDelPedido(ciudad);
  assert.equal(otras.length, 0);
  assert.ok(una.radio > 3000 && una.radio < RADIO_MAXIMO);
  // Una región ancha, en trozos, cada uno con su radio.
  const region = comprobarPedidoDeAlojamiento(
    { ...COMO_EL_VIAJE, where: { ...COMO_EL_VIAJE.where, box: { west: 19.7, south: 9.7, east: 20.3, north: 10.3 } } },
    hoy,
  );
  assert.equal(zonasDelPedido(region).length, 9);
  assert.ok(zonasDelPedido(region).every((z) => z.radio <= RADIO_MAXIMO && z.nombre === "Villa Inventada"));
  // Lo que se quedó fuera de los mínimos, por su clave, lo dice el código.
  assert.deepEqual(fueraPor("nota 7.9, por debajo de 8.5"), { why: "score", value: "7.9" });
  assert.deepEqual(fueraPor("12 opiniones, menos de 200"), { why: "reviews", value: "12" });
  assert.deepEqual(fueraPor("3 estrellas, menos de 4"), { why: "stars", value: "3" });
  assert.deepEqual(fueraPor("no declara gym, que es imprescindible"), { why: "must", value: "gym" });
  assert.deepEqual(fueraPor("sin nota"), { why: "no_score", value: "" });
  assert.deepEqual(fueraPor("lo que sea"), { why: "other", value: "" });
});

// ---------- 2. de principio a fin, sin viaje

test("una búsqueda de principio a fin, sin viaje: su botón, la puerta 4, el que mira y lo de fuera", async () => {
  await conCasa(async ({ puerta, mesa, lanzador, pide, sesion, quien }) => {
    const ana = await sesion(CORREO);
    const pedida = await pide("POST", "/alojamiento", ana, { ...COMO_EL_VIAJE, place: LUGAR, ceiling: null });
    assert.deepEqual(pedida, { estado: 202, cuerpo: { check: 1 } });
    await puerta.esperar();
    const { check: c } = (await pide("GET", "/alojamiento/1", ana)).cuerpo;
    assert.equal(c.engine, "lodging");
    assert.equal(c.state, "ready", JSON.stringify(c));
    assert.equal(c.place.name, "Villa Inventada");
    const d = c.lodgings;
    assert.ok(d.lodgings.length > 0 && d.lodgings.length <= FINALISTAS);
    assert.equal(d.none, null);
    assert.deepEqual(d.stay, {
      check_in: ESTANCIA.entrada,
      check_out: ESTANCIA.salida,
      nights: 3,
      adults: 2,
      children: [],
      rooms: 1,
    });
    // Cada uno con su precio para esas noches y ese grupo, su enlace y su fecha, y lo que se vio de él.
    for (const a of d.lodgings) {
      assert.ok(a.precio.total > 0 && a.precio.moneda === "EUR" && typeof a.precio.visto === "string");
      // Sin sitios que ver no hay nota de la zona: no se inventa.
      assert.equal(a.zona, null);
      assert.equal(a.andando, null);
      assert.ok(Array.isArray(a.unknown_musts));
    }
    assert.equal(d.no_zone_score, true);
    // A cada uno se le lanzó; el que no pasa su puerta 5 se queda sin mirar, y se dice.
    assert.ok(d.looked > 0);
    assert.equal(d.looked, d.lodgings.filter((a: any) => a.comoEs.length > 0).length);
    // Lo que se quedó fuera de los mínimos, con su porqué por clave.
    assert.equal(d.left_out.total, d.found.devueltos - d.found.pasan);
    assert.ok(d.left_out.some.every((o: any) => FUERA_POR.includes(o.why) && o.why !== "other"));
    // El que mira, una vez por finalista, y nada más: ni ruta, ni sitios, ni el que cruza.
    const carpeta = carpetaDeUnaConsulta(mesa, quien(ana).cuenta.id, MOTOR_DEL_ALOJAMIENTO.datos, 1);
    assert.equal(lanzador.ordenes.length, d.lodgings.length);
    assert.ok(puestosDe(carpeta).every((p) => p.asiento === "lodging-viewer"));
    assert.equal(leerJson(join(carpeta, "busqueda.json")).puerta.verde, true, "la puerta 4");
    assert.ok(leerJson(join(carpeta, "como_es.json")).alojamientos.length > 0, "la puerta 5");
    assert.ok(c.spent.usd > 0);
    // Ningún viaje: vive aparte, por su dueño, y está en tu panel.
    assert.deepEqual((await pide("GET", "/viajes", ana)).cuerpo.trips, []);
    const lista = (await pide("GET", "/consultas", ana)).cuerpo;
    assert.deepEqual(
      lista.checks.map((x: any) => [x.engine, x.n, x.state, "lodgings" in x]),
      [["lodging", 1, "ready", false]],
    );
    assert.equal(lista.each.lodging[0].seat, "lodging-viewer");
    // La web lo lee con su forma.
    assert.equal(consultaQueVale(c)?.lodgings?.lodgings.length, d.lodgings.length);
    // Lo que no vale se dice por su campo.
    assert.equal((await pide("POST", "/alojamiento", ana, { ...COMO_EL_VIAJE, where: {} })).cuerpo.error, "bad_where");
    assert.equal((await pide("GET", "/alojamiento/9", ana)).estado, 404);
  });
});

test("sin ningún alojamiento con precio lo dice, y no gasta en mirar", async () => {
  const sinPrecios = (): Fuentes => {
    const f = fuentesInventadas();
    return { ...f, alojamiento: { ...f.alojamiento, precios: async () => [] } };
  };
  await conCasa(async ({ puerta, lanzador, pide, sesion }) => {
    const ana = await sesion(CORREO);
    assert.equal((await pide("POST", "/alojamiento", ana, COMO_EL_VIAJE)).estado, 202);
    await puerta.esperar();
    const { check: c } = (await pide("GET", "/alojamiento/1", ana)).cuerpo;
    assert.equal(c.state, "ready");
    assert.equal(c.lodgings.none, "none_priced");
    assert.deepEqual(c.lodgings.lodgings, []);
    assert.ok(c.lodgings.without_price > 0);
    assert.equal(lanzador.ordenes.length, 0, "nadie mira");
    assert.equal(c.spent.usd, 0);
  }, sinPrecios);
  // Y si la fuente no contesta, se para sin decir lo que contestó.
  const rota = (): Fuentes => {
    const f = fuentesInventadas();
    return {
      ...f,
      alojamiento: {
        ...f.alojamiento,
        lista: async () => {
          throw new Error("contestó algo raro de la fuente");
        },
      },
    };
  };
  await conCasa(async ({ puerta, mesa, lanzador, pide, sesion, quien }) => {
    const ana = await sesion(CORREO);
    await pide("POST", "/alojamiento", ana, COMO_EL_VIAJE);
    await puerta.esperar();
    const { check: c } = (await pide("GET", "/alojamiento/1", ana)).cuerpo;
    assert.deepEqual([c.state, c.why], ["stopped", "house"]);
    assert.equal(lanzador.ordenes.length, 0);
    const carpeta = carpetaDeUnaConsulta(mesa, quien(ana).cuenta.id, MOTOR_DEL_ALOJAMIENTO.datos, 1);
    assert.doesNotMatch(JSON.stringify(leerJson(join(carpeta, "parada.json"))), /raro/);
  }, rota);
});

test("su tope por cuenta y el de mirar, y solo la ve su dueño", async () => {
  await conCasa(async ({ puerta, mesa, pide, sesion, quien }) => {
    const ana = await sesion(CORREO);
    const luis = await sesion("luis@inventado.example");
    const yo = quien(ana).cuenta.id;
    for (let i = 0; i < ALOJAMIENTO_SUELTO.deUnaCuenta - 1; i++)
      pedirConsulta({
        motor: MOTOR_DEL_ALOJAMIENTO,
        mesa,
        dueno: yo,
        pedido: COMO_EL_VIAJE,
        techo: null,
        hoy: new Date(DESDE),
      });
    const ultima = await pide("POST", "/alojamiento", ana, COMO_EL_VIAJE);
    assert.equal(ultima.estado, 202);
    await puerta.esperar();
    const tope = await pide("POST", "/alojamiento", ana, COMO_EL_VIAJE);
    assert.deepEqual([tope.estado, tope.cuerpo.error], [429, "too_many_checks"]);
    // El de mirar: como mucho, los finalistas de un viaje.
    const carpeta = carpetaDeUnaConsulta(mesa, yo, MOTOR_DEL_ALOJAMIENTO.datos, ultima.cuerpo.check);
    assert.ok(puestosDe(carpeta).length > 0 && puestosDe(carpeta).length <= FINALISTAS);
    assert.ok(MOTOR_DEL_ALOJAMIENTO.pasos > FINALISTAS);
    // Lo que costaría, antes: cuántos se miran como mucho, y lo de cada uno.
    const impacto = MOTOR_DEL_ALOJAMIENTO.impacto(comprobarPedidoDeAlojamiento(COMO_EL_VIAJE, "2027-01-01"), () => ({
      usd: 0.75,
      from: 3,
    }));
    assert.deepEqual(impacto, {
      seat: { usd: 0.75 * FINALISTAS, from: 3 },
      seat_at_most: { usd: 0.75 * FINALISTAS * 2, from: 3 },
      looks: { at_most: FINALISTAS, each_usd: 0.75 },
    });
    // Las de Ana no son de Luis: ni en su lista, ni por su número, ni por el camino.
    assert.deepEqual((await pide("GET", "/consultas", luis)).cuerpo.checks, []);
    assert.equal((await pide("GET", `/alojamiento/${ultima.cuerpo.check}`, luis)).estado, 404);
    const deLuis = await puerta.acciones.hacer("lodging_search_state", quien(luis), {
      pedido: { n: ultima.cuerpo.check },
    });
    assert.equal((deLuis as Extract<Hecho, { hecho: false }>).por, "not_found");
  });
});

test("con una ciudad grande, pide precio a cien como mucho, los más opinados, y dice a cuántos no", async () => {
  const base = fuenteInventada();
  const muchos = Array.from({ length: 300 }, (_, i) => ({ ...ALOJAMIENTOS[0], id: `c${i}`, opiniones: 300 + i }));
  const preguntados: string[] = [];
  const fuente: FuenteAlojamiento = {
    ...base,
    lista: async () => muchos.map((a) => ({ ...a })),
    async precios(ids, e) {
      preguntados.push(...ids);
      return ids.map((id) => ({ ...precioPara(PRECIOS[0], e), id }));
    },
    detalle: async (id) => ({ ...(await base.detalle("a1")), id }),
  };
  const p = comprobarPedidoDeAlojamiento(COMO_EL_VIAJE, "2027-01-01");
  const b = await buscarDondeHaya(
    fuente,
    ESTANCIA,
    zonasDelPedido(p),
    {
      minimos: ESCALERA_DE_MINIMOS,
      bastan: CANDIDATOS_QUE_BASTAN,
      radios: ESCALERA_DE_RADIO,
      radioMaximo: RADIO_MAXIMO,
    },
    { finalistas: FINALISTAS, precios: ALOJAMIENTO_SUELTO.precios },
  );
  assert.equal(ALOJAMIENTO_SUELTO.precios, 100);
  assert.equal(preguntados.length, 100);
  // Los más opinados primero.
  assert.deepEqual(
    [...preguntados].sort(),
    muchos
      .slice(200)
      .map((a) => a.id)
      .sort(),
  );
  assert.equal(b.sinPedir, 200);
  assert.ok(b.avisos.some((x) => x.includes("200 pasan los mínimos y se quedaron sin pedir precio")));
  const sale = loQueSale(b, null, p);
  assert.deepEqual([sale.not_asked, sale.without_price], [200, 0]);
  // Sin su tope, como en un viaje, a todos.
  preguntados.length = 0;
  const todos = await buscarDondeHaya(fuente, ESTANCIA, zonasDelPedido(p), {
    minimos: ESCALERA_DE_MINIMOS,
    bastan: CANDIDATOS_QUE_BASTAN,
    radios: ESCALERA_DE_RADIO,
    radioMaximo: RADIO_MAXIMO,
  });
  assert.equal(preguntados.length, 300);
  assert.equal(todos.sinPedir, undefined);
});

// ---------- 3. pasa a un viaje que pide lo mismo, y no a otro

test("lo mirado pasa al viaje que pide lo mismo, sin volver a mirar ni a pagar", async () => {
  await conCasa(async ({ puerta, mesa, pide, sesion, quien }) => {
    const ana = await sesion(CORREO);
    const yo = quien(ana).cuenta.id;
    const carpeta = await hechaAMano(mesa, yo, new Date(DESDE - 86_400_000));
    const miradas = bienMirados(carpeta);
    assert.ok(miradas.length > 0);
    const id = (await pide("POST", "/viajes", ana, { understood: ENTENDIDO })).cuerpo.trip.id as string;
    assert.equal((await pide("POST", `/viajes/${id}/empezar`, ana, {})).estado, 202);
    await puerta.esperar();
    const run = runDe(mesa, id);
    assert.ok(existsSync(join(run, DE_UNA_CONSULTA, "como_es.json")), "lo mirado está en su run");
    // Lo de la consulta que no es del viaje no pasa: su botón, su gasto, lo pedido.
    for (const nombre of ["adelante.json", "trabajos.json", "pedida.json"])
      assert.equal(existsSync(join(run, DE_UNA_CONSULTA, nombre)), false, nombre);
    // La consulta dice a qué viaje pasó.
    assert.deepEqual((await pide("GET", "/alojamiento/1", ana)).cuerpo.check.trips, [id]);
    // Si la investigación llega a mirar, a quien ya se miró no se le lanza otra vez.
    if (existsSync(join(run, "mirar.json"))) {
      const finalistas = leerJson(join(run, "busqueda.json")).busqueda.finalistas.map((f: any) => f.alojamiento.id);
      const yaMirados = finalistas.filter((x: string) => miradas.includes(x));
      assert.ok(yaMirados.length > 0);
      assert.equal(miradasPagadas(run).length, finalistas.length - yaMirados.length);
    }
  });
});

test("lo mirado llega a la investigación: quien ya se miró no se vuelve a lanzar", async () => {
  // La investigación de un viaje, de la mano, con la búsqueda que ya pasó a su run.
  const { llevar, darElAdelante } = await import("../../agent/launcher/casa.ts");
  const { leerViaje, nuevoRun, pasar } = await import("../../agent/launcher/mesa.ts");
  const { llevarLasConsultasAlRun } = await import("../../agent/launcher/motor.ts");
  await conCasa(async ({ mesa, pide, sesion, quien }) => {
    const ana = await sesion(CORREO);
    const yo = quien(ana).cuenta.id;
    const carpeta = await hechaAMano(mesa, yo, new Date(DESDE));
    const miradas = bienMirados(carpeta);
    const id = (await pide("POST", "/viajes", ana, { understood: ENTENDIDO })).cuerpo.trip.id as string;
    const v = leerViaje(id, yo, mesa);
    pasar(v, "confirmed", new Date(DESDE));
    const run = nuevoRun(v, new Date(DESDE), (aparte) => {
      const llevadas = llevarLasConsultasAlRun([MOTOR_DEL_ALOJAMIENTO as never], {
        mesa,
        dueno: yo,
        run: aparte,
        viaje: leerJson(join(aparte, "entendido.json")) as unknown as Entendido,
        hoy: new Date(DESDE),
      });
      assert.deepEqual(llevadas, [{ motor: "lodging", n: 1 }]);
    });
    darElAdelante(run, null, new Date(DESDE));
    await llevar(run, fuentesInventadas(), lanzadorDeMentira());
    const finalistas = leerJson(join(run, "busqueda.json")).busqueda.finalistas.map((f: any) => f.alojamiento.id);
    const yaMirados = finalistas.filter((x: string) => miradas.includes(x));
    assert.ok(yaMirados.length > 0, "alguno sale otra vez");
    // Se miran todos los finalistas, y solo se lanza a los que no se miraron en la consulta.
    assert.equal(leerJson(join(run, "como_es.json")).alojamientos.length, finalistas.length);
    assert.equal(miradasPagadas(run).length, finalistas.length - yaMirados.length);
  });
});

test("no pasa a un viaje que pide otra cosa, ni cuando ha caducado, ni la de otro dueño", async () => {
  await conCasa(async ({ puerta, mesa, pide, sesion, quien }) => {
    const ana = await sesion(CORREO);
    const luis = await sesion("luis@inventado.example");
    // Ana: una de hace más de los dos días que vale. Luis: una que pide lo mismo, de hoy.
    await hechaAMano(mesa, quien(ana).cuenta.id, new Date(DESDE - (ALOJAMIENTO_SUELTO.diasQueVale + 1) * 86_400_000));
    await hechaAMano(mesa, quien(luis).cuenta.id, new Date(DESDE));
    const id = (await pide("POST", "/viajes", ana, { understood: ENTENDIDO })).cuerpo.trip.id as string;
    await pide("POST", `/viajes/${id}/empezar`, ana, {});
    await puerta.esperar();
    assert.equal(existsSync(join(runDe(mesa, id), DE_UNA_CONSULTA)), false);
    assert.deepEqual((await pide("GET", "/alojamiento/1", ana)).cuerpo.check.trips, []);
  });
  // Pedir lo mismo: cada cosa que cambia lo que se busca o su precio cuenta.
  const p = comprobarPedidoDeAlojamiento(COMO_EL_VIAJE, "2027-01-01");
  const viaje = ENTENDIDO as unknown as Entendido;
  assert.equal(pideLoMismo(p, viaje), true);
  const otro = (cambio: Partial<Entendido>): boolean => pideLoMismo(p, { ...viaje, ...cambio } as Entendido);
  assert.equal(otro({ dates: { ...viaje.dates, check_out: "2027-03-09" } }), false);
  assert.equal(otro({ travellers: { ...viaje.travellers, rooms: 2 } }), false);
  assert.equal(otro({ travellers: { ...viaje.travellers, children: [5] } }), false);
  assert.equal(otro({ currency: "USD" } as Partial<Entendido>), false);
  // Sus gustos no cuentan: el viaje busca con los suyos, y solo reusa lo mirado de quien vuelve a salir.
  assert.equal(otro({ tastes: [] }), true);
  assert.equal(
    otro({ destination: { ...viaje.destination, centre: { lat: ESTANCIA.lat + 0.05, lon: ESTANCIA.lon } } }),
    false,
  );
  // Lo que no es del alojamiento (un sitio que ver) no cuenta como un gusto suyo.
  const conOtro: PedidoDeAlojamientoSuelto = { ...p, tastes: [...p.tastes] };
  assert.equal(pideLoMismo(conOtro, { ...viaje, tastes: [...viaje.tastes] }), true);
});

// ---------- 4. pedida por el conductor, espera el botón

test("pedida por el conductor, espera el botón del viajero, que dice lo pedido; y lleva a su pantalla", async () => {
  await conCasa(async ({ puerta, mesa, lanzador, quien, sesion }) => {
    const ana = await sesion(CORREO);
    const yo = quien(ana);
    // El conductor da el sitio por su nombre; sus coordenadas, si las pone, se las quita la casa (arreglo del 17).
    const h = (await puerta.acciones.hacer("search_lodging", yo, {
      pedido: { ...COMO_EL_VIAJE, place_name: "Villa Inventada", place: LUGAR, ceiling: 100 },
    })) as Extract<Hecho, { por: "your_button" }>;
    assert.equal(h.por, "your_button");
    assert.equal(lanzador.ordenes.length, 0, "nada se lanza sin tu botón");
    assert.equal(existsSync(join(mesa, "consultas")), false, "ni se busca");
    const campos = h.espera.asked.map((l) => l.field);
    assert.ok(campos.includes("place_name") && campos.includes("dates.check_in") && campos.includes("who.adults"));
    assert.ok(!campos.some((c) => c.startsWith("where") || c.startsWith("place.") || c === "ceiling"));
    assert.equal(h.espera.impact.spends, true);
    assert.deepEqual((h.espera.impact as any).looks.at_most, FINALISTAS);
    // Con el sitio que eligió el viajero en la web con ese nombre.
    const hecho = (await puerta.acciones.pulsar(yo, h.espera.button, { techo: null, lugar: LUGAR })) as Extract<
      Hecho,
      { hecho: true }
    >;
    assert.deepEqual(hecho.respuesta, { estado: 202, cuerpo: { check: 1 } });
    await puerta.esperar();
    assert.ok(lanzador.ordenes.length > 0);
    assert.equal(dondeSeVe(hecho.clave, null, null, "1"), "/plan?engine=lodging&check=1");
    const mira = await puerta.acciones.hacer("lodging_search_state", yo, { pedido: { n: 1 } });
    assert.equal(mira.hecho, true);
    assert.ok(readdirSync(join(mesa, "consultas")).length === 1);
  });
});

// ---------- 5. la web

test("la web: lo que pide la pantalla de dónde dormir, lo que falta, su pantalla y el viaje entero", () => {
  const hoy = "2027-01-01";
  const sitio = {
    nombre: "Villa Inventada",
    pais: "ZZ",
    clase: "city" as const,
    centro: { lat: 10, lon: 20 },
    caja: ENTENDIDO.destination.box,
  };
  const r = respuestasDe(sitio, { entrada: "2027-03-05", salida: "2027-03-08" }, { idioma: "es", moneda: "EUR" });
  assert.deepEqual(pedidoDelAlojamiento(r, [], hoy), { falta: "sinPasaporte" });
  const listo = { ...r, adultos: 2, ninos: [], habitaciones: 1, pasaportes: ["YY", "YY"] };
  assert.deepEqual(pedidoDelAlojamiento({ ...listo, destino: { ...sitio, nombre: "" } }, [], hoy), {
    falta: "sinSitio",
  });
  assert.deepEqual(pedidoDelAlojamiento({ ...listo, destino: { ...sitio, pais: null } }, [], hoy), {
    falta: "sinPaisDelSitio",
  });
  assert.deepEqual(pedidoDelAlojamiento({ ...listo, entrada: "2026-12-01" }, [], hoy), { falta: "sinFechas" });
  assert.deepEqual(pedidoDelAlojamiento({ ...listo, ninos: [null] }, [], hoy), { falta: "sinEdad" });
  assert.deepEqual(pedidoDelAlojamiento({ ...listo, moneda: null }, [], hoy), { falta: "sinMoneda" });
  const bien = pedidoDelAlojamiento(
    listo,
    [...COMO_EL_VIAJE.tastes, { thing: "pool", weight: "indifferent" }] as never,
    hoy,
  );
  assert.ok("pedido" in bien);
  // Lo que manda la web lo acepta la casa tal cual, sin lo que da igual.
  const { place, ...suyo } = bien.pedido;
  assert.equal(place.name, "Villa Inventada");
  assert.deepEqual(comprobarPedidoDeAlojamiento(suyo, hoy).tastes, COMO_EL_VIAJE.tastes);
  // El viaje entero con lo pedido: el sitio, las fechas, quiénes, sus habitaciones, su pasaporte y su moneda.
  const viaje = respuestasDeLaBusqueda(
    { asked: bien.pedido as unknown as Record<string, unknown>, place: { ...place, country: "ZZ" } },
    { idioma: "es", moneda: null },
  );
  assert.deepEqual(
    [viaje?.destino.nombre, viaje?.entrada, viaje?.adultos, viaje?.habitaciones, viaje?.pasaportes, viaje?.moneda],
    ["Villa Inventada", "2027-03-05", 2, 1, ["YY", "YY"], "EUR"],
  );
  assert.equal(respuestasDeLaBusqueda({ asked: {}, place: null }, { idioma: "es", moneda: null }), null);
  // Lo que costaría: lo de una mirada, por cada finalista que se mira como mucho.
  assert.equal(
    loQueCostariaUnaConsulta([{ seat: "lodging-viewer", usd: 0.75, from: 2, calls: FINALISTAS }]),
    0.75 * FINALISTAS,
  );
  assert.equal(loQueCostariaUnaConsulta(undefined), null);
  // Su pantalla, para el chat, con el número de su búsqueda.
  const plan = { pestana: "days", dia: null, parada: null, ficha: null, transporte: false, cambios: false } as const;
  assert.deepEqual(pantallaDelPlan({ ...plan, etapa: "motor", motor: { clave: "lodging", n: 2 } }), {
    at: "lodging_search",
    ref: "2",
  });
  // Sus textos, en cada idioma, sin la casa ni un asiento.
  for (const idioma of IDIOMAS) {
    const x = TEXTOS[idioma].motores;
    assert.ok(x.titulo.lodging && x.sub.lodging && x.boton.lodging && x.trabaja.lodging && x.tarda.lodging);
    assert.ok(TEXTOS[idioma].chat.pantallas.lodging_search);
    assert.ok(TEXTOS[idioma].chat.acciones.search_lodging && TEXTOS[idioma].chat.acciones.lodging_search_state);
    for (const clave of ["bad_where", "too_wide", "bad_who", "bad_rooms", "bad_passport", "bad_currency"])
      assert.notEqual(x.fallo(clave), x.fallo("una_clave_que_no_existe"), `${idioma} ${clave}`);
    for (const por of FUERA_POR.filter((p) => p !== "other"))
      assert.notEqual(x.alojamiento.porque(por, "1"), x.alojamiento.porque("other", "1"), `${idioma} ${por}`);
    for (const n of ["nothing", "none_pass", "none_priced"]) assert.ok(x.alojamiento.ninguno[n], `${idioma} ${n}`);
    assert.doesNotMatch(JSON.stringify(x.alojamiento), /\bthe house\b|\bla casa\b|seat|asiento/i);
  }
});
