// Los motores sueltos (17.1) y el de los requisitos con su pantalla (17.2). Con la casa escuchando en esta máquina,
// fuentes inventadas y asientos de mentira: sin gastar.
//
// Lo que se mira: la forma común en datos (cada motor construido con sus acciones, su carpeta, su pantalla y su tope;
// los que faltan, declarados y sin construir); una consulta suelta de principio a fin sin viaje; su tope; que solo la
// ve su dueño; su lista en tu panel; que pasa a un viaje que pide lo mismo sin volver a lanzar al de los papeles, y no
// a uno que pide otra cosa; que pedida por el conductor espera el botón del viajero y el botón dice lo pedido; y lo de
// la web: su dirección, su clave de pantalla y lo que se le pide a la casa.

import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { VARIABLE_DE_LOS_LANZAMIENTOS } from "../../agent/data/pasos.ts";
import { MOTOR_DEL_ALOJAMIENTO } from "../../agent/launcher/alojamiento_suelto.ts";
import type { Fuentes } from "../../agent/launcher/investigar.ts";
import type { Entendido } from "../../agent/scripts/formas.ts";
import { ACCIONES, accionDe, CLAVES_DE_MOTOR, MOTORES, REQUISITOS } from "../../agent/data/acciones.ts";
import { PANTALLAS_DEL_CHAT } from "../../agent/data/chat.ts";
import { paraElConductor, type Hecho, type Quien } from "../../agent/launcher/acciones.ts";
import { sesionDe, type Cuenta } from "../../agent/launcher/cuentas.ts";
import { darElAdelante } from "../../agent/launcher/casa.ts";
import { gastoPorLlamada } from "../../agent/launcher/gasto.ts";
import { guardarJson, leerViaje } from "../../agent/launcher/mesa.ts";
import { montarPuesto } from "../../agent/launcher/puesto.ts";
import {
  carpetaDeUnaConsulta,
  consultaDeCara,
  llevarConsulta,
  loQueCostaria,
  lugarQueVale,
  MISMO_SITIO,
  type MotorSuelto,
  type Paso,
} from "../../agent/launcher/motor.ts";
import { MOTORES_SUELTOS, construidos } from "../../agent/launcher/motores.ts";
import { PAPELES } from "../../agent/launcher/papeles.ts";
import { CABECERA_DE_LA_SESION, puertaALaWeb, type Puerta } from "../../agent/launcher/puerta_a_la_web.ts";
import {
  carpetaDeLaConsulta,
  llevarRequisitos,
  MOTOR_DE_LOS_REQUISITOS,
  pedirRequisitos,
} from "../../agent/launcher/requisitos.ts";
import { acaboSinEntregar, cerrarLoCortadoDeLaMesa } from "../../agent/launcher/trabajos.ts";
import { respuestasDe } from "../../agent/scripts/empezar.ts";
import { fuentesInventadas, GASTO, lanzadorDeMentira, leerJson } from "../cases/inventado/asientos.ts";
import { ENTENDIDO } from "../cases/inventado/investigacion.ts";
import { ESTANCIA } from "../cases/inventado/inventado.ts";
import { dondeSeVe, loHabladoQueVale, pantallaDelPlan } from "../../web/src/lib/chat.ts";
import {
  consultaQueVale,
  dondeSeVeLaConsulta,
  loQueCostariaUnaConsulta,
  MOTORES_DE_LA_WEB,
} from "../../web/src/lib/motores.ts";
import { pedidoDeLosRequisitos, respuestasDeLaConsulta, SIN_SITIO } from "../../web/src/lib/requisitos.ts";
import { IDIOMAS, TEXTOS } from "../../web/src/lib/textos.ts";

const LLAVE = "una-llave-larga-e-inventada-para-la-web";
const CORREO = "ana@inventado.example";
const DESDE = new Date("2027-01-01T00:00:00Z").getTime();

/** Lo que pediría un viaje como el inventado: sus dos viajeros de YY, a ZZ, en sus fechas. */
const COMO_EL_VIAJE = {
  passports: ["YY", "YY"],
  children: [],
  countries: ["ZZ"],
  dates: { check_in: ESTANCIA.entrada, check_out: ESTANCIA.salida },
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

async function conCasa(prueba: (c: Casa) => Promise<void>): Promise<void> {
  const mesa = mkdtempSync(join(tmpdir(), "el-dorado-mesa-"));
  const hoy = (): Date => new Date(DESDE);
  const lanzador = lanzadorDeMentira();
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
  try {
    await prueba({ puerta, mesa, lanzador, pide, sesion, quien });
  } finally {
    await puerta.esperar();
    await puerta.cerrar();
    rmSync(mesa, { recursive: true, force: true });
  }
}

const dueno = (mesa: string, id: string): string => leerJson(join(mesa, "viajes", id, "ficha.json")).dueno as string;
const runDe = (mesa: string, id: string, n = 1): string => join(mesa, "viajes", id, "runs", String(n));
/** Si en ese run se montó el puesto del de los papeles: es lo que se lanza y se paga. */
const conElDeLosPapeles = (run: string): boolean =>
  existsSync(join(run, "sellos")) && readdirSync(join(run, "sellos")).some((x) => x.startsWith("papeles"));

// ---------- 1. la forma común, en datos

test("la forma común, en datos: los motores construidos con lo suyo, los que faltan declarados y sin hacer", () => {
  assert.deepEqual(
    MOTORES.map((m) => m.clave),
    [...CLAVES_DE_MOTOR],
  );
  // Los vuelos no son un motor (3.7).
  assert.ok(!MOTORES.some((m) => /flight|vuelo/.test(m.clave)));
  assert.equal(new Set(MOTORES.map((m) => m.carpeta)).size, MOTORES.length, "una carpeta por motor");
  for (const m of MOTORES) {
    assert.ok(m.tope.deUnaCuenta > 0 && m.tope.horas > 0 && m.tope.diasQueVale > 0, m.clave);
    const suyas = m.acciones.map((c) => accionDe(c));
    assert.ok(
      suyas.every((a) => a?.motor === m.clave && a.necesita === "account"),
      m.clave,
    );
    if (m.estado === "built") {
      // Su acción que pide gasta, cambia (espera el botón del viajero si la pide el conductor) y lleva el sitio; la
      // que mira solo lee. Las dos, con su ruta, y su pantalla en las del chat.
      const pide = suyas.find((a) => a?.gasta !== "never");
      const mira = suyas.find((a) => a?.lee === true);
      assert.ok(pide?.cambia && pide.gasta === "always" && pide.estado === "built", m.clave);
      assert.ok(
        pide.pide.some((c) => c.campo === "place" && !c.obligatorio),
        m.clave,
      );
      assert.ok(mira?.estado === "built" && mira.ruta?.startsWith("GET /"), m.clave);
      assert.ok(m.pantalla in PANTALLAS_DEL_CHAT, m.pantalla);
      assert.equal(MOTORES_SUELTOS[m.clave]?.datos, m, m.clave);
    } else {
      // Su hueco: declarado, con su punto del plan, y sin construir ni en la casa ni en la web.
      assert.match(m.punto ?? "", /^17\.[34]$/);
      assert.equal(MOTORES_SUELTOS[m.clave], undefined, m.clave);
      assert.ok(
        suyas.every((a) => a?.estado === "to_build"),
        m.clave,
      );
    }
  }
  assert.deepEqual(
    construidos().map((m) => m.datos.clave),
    MOTORES.filter((m) => m.estado === "built").map((m) => m.clave),
  );
  // El sitio del mapa no lo pone el conductor: va con lo del viajero, y no entra en lo que se le da.
  assert.ok(paraElConductor().every((a) => a.pide.every((c) => c.campo !== "place")));
  // La lista de tus consultas solo lee.
  const lista = accionDe("list_checks");
  assert.equal(lista?.gasta, "never");
  assert.equal(lista?.lee, true);
  assert.equal(lista?.ruta, "GET /consultas");
  // La web conoce los mismos motores, y solo deja tocar los construidos.
  assert.deepEqual(
    MOTORES_DE_LA_WEB.map((m) => [m.clave, m.hecho, m.pantalla]),
    MOTORES.map((m) => [m.clave, m.estado === "built", m.pantalla]),
  );
  for (const m of MOTORES_DE_LA_WEB) {
    const pide = ACCIONES.find((a) => a.motor === m.clave && a.gasta !== "never");
    if (m.hecho) assert.equal(pide?.ruta, `POST /${m.ruta}`, m.clave);
  }
});

test("el sitio del mapa se mira: su forma o nada, y ningún campo de más", () => {
  assert.equal(lugarQueVale(undefined), null);
  assert.equal(lugarQueVale(null), null);
  assert.deepEqual(lugarQueVale({ ...LUGAR, country: "zz" })?.country, "ZZ");
  for (const malo of [
    "Villa",
    { ...LUGAR, name: "" },
    { ...LUGAR, name: "x".repeat(121) },
    { ...LUGAR, name: "Villa\u202eInventada" },
    { ...LUGAR, kind: "planet" },
    { ...LUGAR, centre: { lat: 91, lon: 0 } },
    { ...LUGAR, box: { west: 0, south: 2, east: 1, north: 1 } },
    { ...LUGAR, said: "algo" },
  ])
    assert.throws(() => lugarQueVale(malo), /bad_place/, JSON.stringify(malo));
});

// ---------- 1 bis. lo que comparten los motores: las fuentes, lo que va a la vez y lo que cuesta

/** Tres puestos del de las entradas que pueden ir a la vez. */
const TRES = ["t1", "t2", "t3"];

/**
 * Un motor de prueba, con la forma común: le falta algo de fuera hasta que se trae (`traido.json`); después monta tres
 * puestos que pueden ir a la vez, y acaba cuando han entregado todos.
 */
function motorDePrueba(traer: (carpeta: string) => Promise<void>, veces = 1): MotorSuelto<Record<string, never>> {
  return {
    datos: MOTORES[0],
    comprobar: () => ({}),
    sigue: (carpeta): Paso => {
      if (existsSync(join(carpeta, "hecho.json"))) return { estado: "ready" };
      if (!existsSync(join(carpeta, "traido.json"))) return { estado: "working", espera: null };
      for (const id of TRES) if (!existsSync(join(carpeta, "puestos", id))) montarPuesto(carpeta, id, "tickets", []);
      const pendientes = TRES.filter(
        (id) => !existsSync(join(carpeta, "puestos", id, "out", "delivery.json")) && !acaboSinEntregar(carpeta, id),
      );
      if (pendientes.length > 0) return { estado: "working", espera: pendientes[0], aLaVez: pendientes };
      guardarJson(join(carpeta, "hecho.json"), {});
      return { estado: "ready" };
    },
    resultado: () => null,
    llamadas: () => ({ tickets: TRES.length }),
    llamadasComoMucho: () => ({ tickets: TRES.length * 2 }),
    impacto: () => ({}),
    pasos: 4,
    conLasFuentes: { traer: (carpeta) => traer(carpeta), veces },
  };
}

/** Una consulta de prueba, con lo pedido y el botón del viajero. */
function consultaDePrueba(mesa: string): string {
  const carpeta = carpetaDeUnaConsulta(mesa, "u-ana", MOTORES[0], 1);
  mkdirSync(carpeta, { recursive: true });
  const cuando = new Date(DESDE).toISOString();
  guardarJson(join(carpeta, "pedida.json"), { n: 1, motor: "requirements", pedido: {}, cuando, lugar: null });
  darElAdelante(carpeta, null, new Date(DESDE));
  return carpeta;
}

test("lo común trae de las fuentes lo que le falta a un motor, y lanza a la vez lo que puede ir a la vez", async () => {
  const mesa = mkdtempSync(join(tmpdir(), "el-dorado-mesa-"));
  try {
    const carpeta = consultaDePrueba(mesa);
    let traidas = 0;
    const motor = motorDePrueba(async (c) => {
      traidas++;
      guardarJson(join(c, "traido.json"), {});
    });
    const lanzador = lanzadorDeMentira();
    const e = await llevarConsulta(motor, carpeta, lanzador, {
      hoy: () => new Date(DESDE),
      fuentes: fuentesInventadas(),
    });
    assert.equal(e.estado, "ready");
    assert.equal(traidas, 1, "lo de fuera, una vez");
    assert.equal(lanzador.ordenes.length, 3);
    assert.equal(lanzador.aLaVez, 3, "los tres a la vez");
    // Lo que costó cada llamada, contando las de las consultas sueltas, y lo que costaría por las que hace.
    const cada = gastoPorLlamada("u-ana", mesa);
    assert.equal(cada.tickets.de, 3);
    assert.ok(Math.abs(cada.tickets.usd - GASTO.usd) < 1e-9);
    const deUnaLlamada = (a: string) => ({ usd: cada[a]?.usd ?? null, from: cada[a]?.de ?? 0 });
    assert.ok(Math.abs((loQueCostaria({ tickets: 3 }, deUnaLlamada).usd ?? 0) - 3 * GASTO.usd) < 1e-9);
    assert.deepEqual(loQueCostaria({ tickets: 3, papers: 1 }, deUnaLlamada), { usd: null, from: 0 });
    // El del alojamiento mira hasta cinco: lo que costaría es cinco llamadas al que mira.
    const conMiradas = (a: string) => (a === "lodging-viewer" ? { usd: 0.2, from: 4 } : { usd: null, from: 0 });
    const imp = MOTOR_DEL_ALOJAMIENTO.impacto(null as never, conMiradas) as { seat: { usd: number } };
    assert.ok(Math.abs(imp.seat.usd - 0.2 * MOTOR_DEL_ALOJAMIENTO.llamadas(null)["lodging-viewer"]) < 1e-9);
    // Y la web suma igual: cada asiento por sus llamadas, y sin saber uno que llama, no se sabe.
    assert.ok(
      Math.abs(
        (loQueCostariaUnaConsulta([
          { seat: "sights-picker", usd: 0.1, from: 1, calls: 1 },
          { seat: "tickets", usd: 0.05, from: 3, calls: 3 },
        ]) ?? 0) - 0.25,
      ) < 1e-9,
    );
    assert.equal(loQueCostariaUnaConsulta([{ seat: "tickets", usd: null, from: 0, calls: 3 }]), null);
    assert.equal(loQueCostariaUnaConsulta([{ seat: "tickets", usd: null, from: 0, calls: 0 }]), 0);
  } finally {
    rmSync(mesa, { recursive: true, force: true });
  }
});

test("lo que va a la vez nunca pasa del tope de asientos de la casa", async () => {
  const mesa = mkdtempSync(join(tmpdir(), "el-dorado-mesa-"));
  const antes = process.env[VARIABLE_DE_LOS_LANZAMIENTOS];
  process.env[VARIABLE_DE_LOS_LANZAMIENTOS] = "2";
  try {
    const carpeta = consultaDePrueba(mesa);
    const motor = motorDePrueba(async (c) => guardarJson(join(c, "traido.json"), {}));
    const lanzador = lanzadorDeMentira();
    const e = await llevarConsulta(motor, carpeta, lanzador, {
      hoy: () => new Date(DESDE),
      fuentes: fuentesInventadas(),
    });
    assert.equal(e.estado, "ready");
    assert.equal(lanzador.ordenes.length, 3);
    assert.equal(lanzador.aLaVez, 2);
  } finally {
    if (antes === undefined) delete process.env[VARIABLE_DE_LOS_LANZAMIENTOS];
    else process.env[VARIABLE_DE_LOS_LANZAMIENTOS] = antes;
    rmSync(mesa, { recursive: true, force: true });
  }
});

test("sin las fuentes, si no contestan o si no trae lo que falta, la consulta se para sin lanzar a nadie", async () => {
  const casos: [string, (c: string) => Promise<void>, Fuentes | undefined][] = [
    ["sin fuentes", async (c) => guardarJson(join(c, "traido.json"), {}), undefined],
    [
      "no contestan",
      async () => {
        throw new Error("la fuente dice algo que no se guarda");
      },
      fuentesInventadas(),
    ],
    ["no trae nada", async () => {}, fuentesInventadas()],
  ];
  for (const [que, traer, fuentes] of casos) {
    const mesa = mkdtempSync(join(tmpdir(), "el-dorado-mesa-"));
    try {
      const carpeta = consultaDePrueba(mesa);
      const lanzador = lanzadorDeMentira();
      const e = await llevarConsulta(motorDePrueba(traer), carpeta, lanzador, { hoy: () => new Date(DESDE), fuentes });
      assert.deepEqual([e.estado, e.estado === "stopped" ? e.por : null], ["stopped", "house"], que);
      assert.equal(lanzador.ordenes.length, 0, que);
      assert.ok(!JSON.stringify(leerJson(join(carpeta, "parada.json"))).includes("no se guarda"), que);
    } finally {
      rmSync(mesa, { recursive: true, force: true });
    }
  }
});

test("pedir lo mismo: los tres comparan igual el sitio, las fechas y el grupo", () => {
  const fechas = { check_in: ESTANCIA.entrada, check_out: ESTANCIA.salida };
  const centro = ENTENDIDO.destination.centre;
  const lugar = {
    name: "Villa Inventada",
    country: "ZZ",
    kind: "city",
    centre: centro,
    box: ENTENDIDO.destination.box,
  };
  const crudo: Record<string, Record<string, unknown>> = {
    requirements: { passports: ["YY", "YY", "YY", "YY"], children: [9, 4], countries: ["ZZ"], dates: fechas },
    lodging: {
      where: { name: lugar.name, country: "ZZ", centre: centro, box: lugar.box },
      dates: fechas,
      who: { adults: 2, children: [9, 4], rooms: 1, passport: "YY", currency: "EUR" },
      tastes: [
        { thing: "gym", weight: "must" },
        { thing: "views", weight: "like" },
      ],
    },
    activities: {
      dates: fechas,
      travellers: { adults: 2, children: [9, 4] },
      looking_for: [...ENTENDIDO.looking_for],
      pace: "normal",
      language: "es",
      currency: "EUR",
    },
  };
  const viaje: Entendido = {
    ...ENTENDIDO,
    travellers: { ...ENTENDIDO.travellers, children: [4, 9], passports: ["YY", "YY", "YY", "YY"] },
  };
  const motores = construidos();
  assert.deepEqual(
    motores.map((m) => [m.datos.clave, m.pideLoMismo !== undefined]),
    [
      ["requirements", true],
      ["lodging", true],
      ["activities", true],
    ],
  );
  const pide = (cambio: Partial<Entendido>): Record<string, boolean> =>
    Object.fromEntries(
      motores.map((m) => {
        const pedido = m.comprobar(crudo[m.datos.clave], "2027-01-01");
        const pedida = { n: 1, motor: m.datos.clave, cuando: new Date(DESDE).toISOString(), pedido, lugar };
        return [m.datos.clave, m.pideLoMismo!(pedida as never, { ...viaje, ...cambio } as Entendido)];
      }),
    );
  const todos = (v: boolean) => ({ requirements: v, lodging: v, activities: v });
  // Lo mismo, con los niños en otro orden y otro nombre del sitio: los tres, sí.
  assert.deepEqual(pide({}), todos(true));
  assert.deepEqual(pide({ destination: { ...viaje.destination, name: "Inventada" } }), todos(true));
  // Otras fechas, u otra edad de un niño: los tres, no.
  assert.deepEqual(pide({ dates: { ...viaje.dates, check_out: "2027-03-09" } }), todos(false));
  assert.deepEqual(pide({ travellers: { ...viaje.travellers, children: [4, 10] } }), todos(false));
  // El centro a menos de `MISMO_SITIO`, el mismo sitio; más lejos, otro. Los requisitos no tienen un punto en el
  // mapa: su sitio son sus países, y un adulto más con el mismo pasaporte pide los mismos papeles.
  const corrido = (metros: number) => ({ lat: centro.lat + metros / 111_320, lon: centro.lon });
  assert.deepEqual(pide({ destination: { ...viaje.destination, centre: corrido(MISMO_SITIO / 2) } }), todos(true));
  assert.deepEqual(pide({ destination: { ...viaje.destination, centre: corrido(MISMO_SITIO * 3) } }), {
    requirements: true,
    lodging: false,
    activities: false,
  });
  assert.deepEqual(
    pide({ travellers: { ...viaje.travellers, adults: 3, passports: ["YY", "YY", "YY", "YY", "YY"] } }),
    {
      requirements: true,
      lodging: false,
      activities: false,
    },
  );
  // Otro país, los tres no.
  assert.deepEqual(pide({ destination: { ...viaje.destination, country: "YY" } }), todos(false));
});

// ---------- 2. una consulta suelta, de principio a fin, sin viaje

test("una consulta suelta de principio a fin, sin viaje: su botón, su tabla, su lista y lo que gastó", async () => {
  await conCasa(async ({ puerta, mesa, lanzador, pide, sesion }) => {
    const ana = await sesion(CORREO);
    assert.deepEqual((await pide("GET", "/consultas", ana)).cuerpo.checks, []);
    const pedida = await pide("POST", "/requisitos", ana, { ...COMO_EL_VIAJE, place: LUGAR, ceiling: null });
    assert.deepEqual(pedida, { estado: 202, cuerpo: { check: 1 } });
    await puerta.esperar();
    const { check: c } = (await pide("GET", "/requisitos/1", ana)).cuerpo;
    assert.equal(c.engine, "requirements");
    assert.equal(c.state, "ready");
    assert.equal(c.why, null);
    assert.deepEqual(c.asked, COMO_EL_VIAJE);
    assert.equal(c.place.name, "Villa Inventada");
    assert.equal(c.papers.falta, null);
    assert.ok(c.papers.casillas.length > 0);
    assert.deepEqual(c.trips, []);
    assert.equal(lanzador.ordenes.length, 1, "solo el de los papeles, una vez");
    // Ningún viaje: la consulta vive aparte, por su dueño.
    assert.deepEqual((await pide("GET", "/viajes", ana)).cuerpo.trips, []);
    assert.ok(existsSync(join(mesa, "consultas")));
    // En tu panel, sin su tabla, y con lo que cuesta una de media.
    const lista = (await pide("GET", "/consultas", ana)).cuerpo;
    assert.equal(lista.checks.length, 1);
    assert.equal(lista.checks[0].n, 1);
    assert.equal(lista.checks[0].state, "ready");
    assert.equal("papers" in lista.checks[0], false);
    assert.equal(lista.running, false);
    assert.deepEqual(Object.keys(lista.each), ["requirements", "lodging", "activities"]);
    assert.equal(lista.each.requirements[0].seat, "papers");
    // La web lo lee con su forma.
    const deLaWeb = consultaQueVale(c);
    assert.equal(deLaWeb?.papers?.casillas.length, c.papers.casillas.length);
    assert.equal(deLaWeb?.place?.country, "ZZ");
    // Lo que no vale se dice por su campo, también el sitio.
    assert.equal(
      (await pide("POST", "/requisitos", ana, { ...COMO_EL_VIAJE, place: { name: "x" } })).cuerpo.error,
      "bad_place",
    );
    assert.equal((await pide("GET", "/requisitos/9", ana)).estado, 404);
    assert.equal((await pide("POST", "/consultas", ana, {})).estado, 405);
  });
});

test("su tope por cuenta, y solo la ve su dueño", async () => {
  await conCasa(async ({ puerta, mesa, pide, sesion, quien }) => {
    const ana = await sesion(CORREO);
    const luis = await sesion("luis@inventado.example");
    const yo = quien(ana).cuenta.id;
    for (let i = 0; i < REQUISITOS.deUnaCuenta - 1; i++)
      pedirRequisitos({ mesa, dueno: yo, pedido: COMO_EL_VIAJE, techo: null, hoy: new Date(DESDE) });
    assert.equal((await pide("POST", "/requisitos", ana, COMO_EL_VIAJE)).estado, 202);
    await puerta.esperar();
    const tope = await pide("POST", "/requisitos", ana, COMO_EL_VIAJE);
    assert.deepEqual([tope.estado, tope.cuerpo.error], [429, "too_many_checks"]);
    // Las de Ana no son de Luis: ni en su lista, ni por su número, ni por el camino.
    assert.deepEqual((await pide("GET", "/consultas", luis)).cuerpo.checks, []);
    assert.equal((await pide("GET", "/requisitos/1", luis)).estado, 404);
    const deLuis = await puerta.acciones.hacer("requirements_state", quien(luis), { pedido: { n: 1 } });
    assert.equal(deLuis.hecho, false);
    assert.equal((deLuis as Extract<Hecho, { hecho: false }>).por, "not_found");
    assert.equal((await pide("GET", "/consultas", ana)).cuerpo.checks.length, REQUISITOS.deUnaCuenta);
    // Las que no se llegaron a lanzar en esta casa se dicen paradas, con su porqué: cortadas.
    const sinLanzar = consultaDeCara(MOTOR_DE_LOS_REQUISITOS, mesa, yo, 1, false);
    assert.deepEqual([sinLanzar?.state, sinLanzar?.why], ["stopped", "cut"]);
  });
});

// ---------- 3. pasa a un viaje que pide lo mismo, y no a uno que pide otra cosa

test("lo que sale pasa al viaje que empiezas si pide lo mismo, sin volver a lanzar al de los papeles", async () => {
  await conCasa(async ({ puerta, mesa, lanzador, pide, sesion }) => {
    const ana = await sesion(CORREO);
    await pide("POST", "/requisitos", ana, { ...COMO_EL_VIAJE, place: LUGAR });
    await puerta.esperar();
    const lanzadasAntes = lanzador.ordenes.length;
    // El mismo viaje: ZZ, dos de YY, sus fechas.
    const id = (await pide("POST", "/viajes", ana, { understood: ENTENDIDO })).cuerpo.trip.id as string;
    assert.equal((await pide("POST", `/viajes/${id}/empezar`, ana, {})).estado, 202);
    await puerta.esperar();
    const run = runDe(mesa, id);
    assert.ok(existsSync(join(run, PAPELES)), "la tabla está en su run");
    assert.equal(conElDeLosPapeles(run), false, "y no se montó al de los papeles");
    const tabla = leerJson(join(run, PAPELES));
    assert.equal(tabla.falta, null);
    // La consulta dice a qué viaje pasó.
    assert.deepEqual((await pide("GET", "/requisitos/1", ana)).cuerpo.check.trips, [id]);
    // El viaje sí lanzó a otros (el que escucha, el del calendario), pero no al de los papeles.
    assert.ok(lanzador.ordenes.length > lanzadasAntes);

    // Otro viaje, con otras fechas: no pide lo mismo, y mira sus papeles.
    const otras = {
      ...ENTENDIDO,
      dates: { ...ENTENDIDO.dates, check_out: "2027-03-09" },
    };
    const otro = (await pide("POST", "/viajes", ana, { understood: otras })).cuerpo.trip.id as string;
    await pide("POST", `/viajes/${otro}/empezar`, ana, {});
    await puerta.esperar();
    assert.equal(conElDeLosPapeles(runDe(mesa, otro)), true, "otro viaje lanza al suyo");
    assert.deepEqual((await pide("GET", "/requisitos/1", ana)).cuerpo.check.trips, [id]);
    // Y la de otro dueño no pasa nunca a un viaje de Ana.
    assert.equal(dueno(mesa, id), dueno(mesa, otro));
    assert.ok(leerViaje(id, dueno(mesa, id), mesa).ficha.runs.length === 1);
  });
});

test("la de otro dueño, o una vieja, no pasa a tu viaje", async () => {
  await conCasa(async ({ puerta, mesa, pide, sesion, quien }) => {
    const ana = await sesion(CORREO);
    const luis = await sesion("luis@inventado.example");
    // Luis tiene una hecha, que pide lo mismo; Ana, una de hace más de los días que vale.
    const suya = pedirRequisitos({
      mesa,
      dueno: quien(luis).cuenta.id,
      pedido: COMO_EL_VIAJE,
      techo: null,
      hoy: new Date(DESDE),
    });
    await llevarRequisitos(carpetaDeLaConsulta(mesa, quien(luis).cuenta.id, suya.n), lanzadorDeMentira(), {
      hoy: () => new Date(DESDE),
    });
    const vieja = new Date(DESDE - (REQUISITOS.diasQueVale + 1) * 86_400_000);
    const deAna = pedirRequisitos({
      mesa,
      dueno: quien(ana).cuenta.id,
      pedido: COMO_EL_VIAJE,
      techo: null,
      hoy: vieja,
    });
    await llevarRequisitos(carpetaDeLaConsulta(mesa, quien(ana).cuenta.id, deAna.n), lanzadorDeMentira(), {
      hoy: () => vieja,
    });
    const id = (await pide("POST", "/viajes", ana, { understood: ENTENDIDO })).cuerpo.trip.id as string;
    await pide("POST", `/viajes/${id}/empezar`, ana, {});
    await puerta.esperar();
    assert.equal(conElDeLosPapeles(runDe(mesa, id)), true, "mira los suyos");
    assert.deepEqual((await pide("GET", "/requisitos/1", ana)).cuerpo.check.trips, []);
  });
});

// ---------- 4. pedida por el conductor, espera el botón

test("pedida por el conductor, espera el botón del viajero, que dice lo pedido; y lleva a su pantalla", async () => {
  await conCasa(async ({ puerta, mesa, lanzador, quien, sesion }) => {
    const ana = await sesion(CORREO);
    const yo = quien(ana);
    // Lo que el conductor no puede poner (el sitio, el techo) se le quita.
    const h = (await puerta.acciones.hacer("check_requirements", yo, {
      pedido: { ...COMO_EL_VIAJE, place: LUGAR, ceiling: 100 },
    })) as Extract<Hecho, { por: "your_button" }>;
    assert.equal(h.por, "your_button");
    assert.equal(lanzador.ordenes.length, 0, "nada se lanza sin tu botón");
    assert.equal(existsSync(join(mesa, "consultas")), false, "ni se abre la consulta");
    const campos = h.espera.asked.map((l) => l.field);
    assert.ok(campos.includes("passports") && campos.includes("countries") && campos.includes("dates.check_in"));
    assert.ok(!campos.some((c) => c.startsWith("place") || c === "ceiling"));
    assert.equal(h.espera.impact.spends, true);
    // Tu botón la pide; lo que vuelve dice su número, y la web sabe dónde se ve.
    const hecho = (await puerta.acciones.pulsar(yo, h.espera.button, { techo: null })) as Extract<
      Hecho,
      { hecho: true }
    >;
    assert.deepEqual(hecho.respuesta, { estado: 202, cuerpo: { check: 1 } });
    await puerta.esperar();
    assert.equal(lanzador.ordenes.length, 1);
    assert.equal(dondeSeVe(hecho.clave, null, null, "1"), "/plan?engine=requirements&check=1");
    // Mirarla, por el conductor, solo lee, y lo hecho dice su número.
    const mira = await puerta.acciones.hacer("requirements_state", yo, { pedido: { n: 1 } });
    assert.equal(mira.hecho, true);
    const lista = await puerta.acciones.hacer("list_checks", yo);
    assert.equal(lista.hecho, true);
  });
});

// ---------- 5. lo cortado se cierra, sea del motor que sea

test("al arrancar la casa se cierra lo cortado de una consulta suelta, de cualquier motor", () => {
  const mesa = mkdtempSync(join(tmpdir(), "el-dorado-mesa-"));
  try {
    const c = pedirRequisitos({ mesa, dueno: "u-ana", pedido: COMO_EL_VIAJE, techo: null, hoy: new Date(DESDE) });
    assert.equal(c.n, 1);
    assert.equal(cerrarLoCortadoDeLaMesa(mesa, new Date(DESDE)), 0, "sin trabajos, nada que cerrar");
  } finally {
    rmSync(mesa, { recursive: true, force: true });
  }
});

// ---------- 6. la web

test("la web: la pantalla del motor dice su clave y su consulta, y su dirección es la del mapa", () => {
  const plan = { pestana: "days", dia: null, parada: null, ficha: null, transporte: false, cambios: false } as const;
  assert.deepEqual(pantallaDelPlan({ ...plan, etapa: "motor", motor: { clave: "requirements", n: null } }), {
    at: "requirements",
    ref: null,
  });
  assert.deepEqual(pantallaDelPlan({ ...plan, etapa: "motor", motor: { clave: "requirements", n: 4 } }), {
    at: "requirements",
    ref: "4",
  });
  // Los tres, cada uno con la suya; uno que no es un motor no se inventa una.
  assert.deepEqual(pantallaDelPlan({ ...plan, etapa: "motor", motor: { clave: "lodging", n: 2 } }), {
    at: "lodging_search",
    ref: "2",
  });
  assert.deepEqual(pantallaDelPlan({ ...plan, etapa: "motor", motor: { clave: "activities", n: null } }), {
    at: "activities_search",
    ref: null,
  });
  assert.deepEqual(pantallaDelPlan({ ...plan, etapa: "motor", motor: { clave: "flights", n: null } }), {
    at: "world",
    ref: null,
  });
  assert.equal(dondeSeVeLaConsulta("requirements", 3, "es"), "/plan?engine=requirements&check=3&lang=es");
  assert.equal(dondeSeVeLaConsulta("requirements", null), "/plan?engine=requirements");
  // Lo hecho en el chat lleva el número de su consulta, si lo trae.
  const h = loHabladoQueVale({
    messages: [
      {
        n: 2,
        who: "dorado",
        at: "",
        text: null,
        keys: [],
        actions: [
          { key: "requirements_state", state: "done", why: null, button: null, ref: "3" },
          { key: "requirements_state", state: "done", why: null, button: null, ref: "../3" },
        ],
      },
    ],
    working: false,
    spent: { usd: 0, known: true },
    each: { usd: null, from: 0 },
  });
  assert.deepEqual(
    h?.messages[0].actions.map((a) => a.ref ?? null),
    ["3", null],
  );
  // Cada texto del motor, en cada idioma.
  for (const idioma of IDIOMAS) {
    const x = TEXTOS[idioma].motores;
    for (const m of MOTORES_DE_LA_WEB) assert.ok(x.partes[m.clave], `${idioma} ${m.clave}`);
    for (const m of MOTORES_DE_LA_WEB.filter((m) => m.hecho)) {
      assert.ok(x.titulo[m.clave] && x.sub[m.clave] && x.boton[m.clave] && x.trabaja[m.clave] && x.tarda[m.clave]);
      assert.ok(TEXTOS[idioma].chat.pantallas[m.pantalla], `${idioma} ${m.pantalla}`);
    }
    for (const por of ["no_button", "ceiling", "house", "cut"]) assert.ok(x.parada[por], `${idioma} ${por}`);
    assert.ok(TEXTOS[idioma].chat.acciones.list_checks);
    // Lo que ve el viajero lo dice El Dorado: ni la casa ni un asiento. Solo las frases: las claves son de la casa
    // (`seat_failed`), y no se ven.
    const frases = (v: unknown): string[] =>
      typeof v === "string"
        ? [v]
        : typeof v === "function"
          ? [String((v as (...a: unknown[]) => unknown)("1", 1, 1))]
          : typeof v === "object" && v !== null
            ? Object.values(v).flatMap(frases)
            : [];
    for (const f of frases(x)) assert.doesNotMatch(f, /\bthe house\b|\bla casa\b|seat|asiento/i, f);
  }
});

test("la web: lo que pide la pantalla de los papeles, lo que falta, y el viaje entero con lo pedido", () => {
  const hoy = "2027-01-01";
  const sitio = {
    nombre: "Villa Inventada",
    pais: "ZZ",
    clase: "city" as const,
    centro: { lat: 10, lon: 20 },
    caja: null,
  };
  const r = respuestasDe(sitio, { entrada: "2027-03-05", salida: "2027-03-08" }, { idioma: "es", moneda: "EUR" });
  assert.deepEqual(pedidoDeLosRequisitos(r, "ZZ", [], hoy), { falta: "sinPasaporte" });
  const conPasaportes = { ...r, adultos: 1, ninos: [null], pasaportes: ["YY", "YY"] };
  assert.deepEqual(pedidoDeLosRequisitos(conPasaportes, "ZZ", [], hoy), { falta: "sinEdad" });
  const listo = { ...conPasaportes, ninos: [7] };
  assert.deepEqual(pedidoDeLosRequisitos(listo, "", [], hoy), { falta: "sinPais" });
  assert.deepEqual(pedidoDeLosRequisitos({ ...listo, entrada: "2026-12-01" }, "ZZ", [], hoy), { falta: "sinFechas" });
  assert.deepEqual(pedidoDeLosRequisitos({ ...listo, adultos: 9 }, "ZZ", [], hoy), { falta: "demasiados" });
  const bien = pedidoDeLosRequisitos(listo, "ZZ", ["XX", "ZZ", "XX", ""], hoy);
  assert.ok("pedido" in bien);
  assert.deepEqual(bien.pedido.countries, ["ZZ", "XX"]);
  assert.deepEqual(bien.pedido.children, [7]);
  assert.equal(bien.pedido.place?.name, "Villa Inventada");
  // El sitio del mapa va solo si es del país al que vas.
  const otroPais = pedidoDeLosRequisitos(listo, "XX", [], hoy);
  assert.ok("pedido" in otroPais && otroPais.pedido.place === null);
  assert.ok("pedido" in pedidoDeLosRequisitos({ ...listo, destino: SIN_SITIO }, "ZZ", [], hoy));
  // El viaje entero con lo pedido: el sitio, las fechas, quién viaja y sus pasaportes; sin sitio, no se puede aquí.
  const viaje = respuestasDeLaConsulta(
    { asked: bien.pedido as unknown as Record<string, unknown>, place: bien.pedido.place },
    { idioma: "es", moneda: "EUR" },
  );
  assert.deepEqual(
    [viaje?.destino.nombre, viaje?.entrada, viaje?.adultos, viaje?.ninos, viaje?.pasaportes],
    ["Villa Inventada", "2027-03-05", 1, [7], ["YY", "YY"]],
  );
  assert.equal(respuestasDeLaConsulta({ asked: {}, place: null }, { idioma: "es", moneda: null }), null);
});
