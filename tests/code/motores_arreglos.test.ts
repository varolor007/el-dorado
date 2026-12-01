// Los arreglos de la casa de los motores sueltos, tras la revisión del bloque 17. Con el caso inventado, fuentes
// inventadas y asientos de mentira: sin gastar. Cada prueba reproduce un hallazgo de los adversarios.
//
// Lo que se mira: el techo con varias tandas a la vez (se cuenta lo que llevan los que trabajan y se corta al llegar);
// lo que no arrancó por el techo no se queda como una llamada de cero ni da la consulta por lista; lo que se lanza a la
// vez se espera entero aunque uno falle; y lo que suele costar una llamada solo sale de llamadas enteras.

import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { TROZOS_DE_UNA_CAJA } from "../../agent/data/sitios.ts";
import { puertaEntendido } from "../../agent/gates/puerta_entendido.ts";
import { ACTIVIDADES_SUELTAS, ALOJAMIENTO_SUELTO, MOTORES, motorDe } from "../../agent/data/acciones.ts";
import {
  CANDIDATOS_QUE_BASTAN,
  ESCALERA_DE_MINIMOS,
  ESCALERA_DE_RADIO,
  FINALISTAS,
  MUCHOS_SIN_PRECIO,
  RADIO_MAXIMO,
} from "../../agent/data/cribas.ts";
import { LLAMADAS_DE_MAS, VARIABLE_DE_LOS_LANZAMIENTOS } from "../../agent/data/pasos.ts";
import { errorDeUnCortado, type Gasto, type Lanzador } from "../../agent/launcher/asiento.ts";
import {
  comprobarPedidoDeActividades,
  MOTOR_DE_LAS_ACTIVIDADES,
  pideLoMismo as pideLoMismoLasActividades,
} from "../../agent/launcher/actividades.ts";
import {
  comprobarPedidoDeAlojamiento,
  MOTOR_DEL_ALOJAMIENTO,
  pideLoMismo as pideLoMismoElAlojamiento,
  zonasDelPedido,
} from "../../agent/launcher/alojamiento_suelto.ts";
import { VUELTAS, type Fuentes } from "../../agent/launcher/investigar.ts";
import { CABECERA_DE_LA_SESION, puertaALaWeb } from "../../agent/launcher/puerta_a_la_web.ts";
import { MOTOR_DE_LOS_REQUISITOS } from "../../agent/launcher/requisitos.ts";
import { darElAdelante } from "../../agent/launcher/casa.ts";
import { gastoPorLlamada } from "../../agent/launcher/gasto.ts";
import { guardarJson } from "../../agent/launcher/mesa.ts";
import {
  carpetaDeUnaConsulta,
  CLAVES_DE_PARADA,
  consultaDeCara,
  llevarConsulta,
  lugarQueVale,
  pedirConsulta,
  type MotorSuelto,
  type Paso,
} from "../../agent/launcher/motor.ts";
import { montarPuesto } from "../../agent/launcher/puesto.ts";
import { acaboSinEntregar, apuntarTrabajo, gastoDe, trabajosDe } from "../../agent/launcher/trabajos.ts";
import { trozosDeUnaCaja } from "../../agent/tools/sitios.ts";
import { fuentesInventadas, GASTO, lanzadorDeMentira, leerJson } from "../cases/inventado/asientos.ts";
import { ENTENDIDO } from "../cases/inventado/investigacion.ts";
import { ALOJAMIENTOS, ESTANCIA, fuenteInventada, PRECIOS, precioPara } from "../cases/inventado/inventado.ts";
import { buscarDondeHaya } from "../../agent/scripts/busqueda_alojamiento.ts";
import type { Entendido } from "../../agent/scripts/formas.ts";
import type { FuenteAlojamiento } from "../../agent/tools/fuentes/tipos.ts";

const DESDE = new Date("2027-01-01T00:00:00Z").getTime();
const LUGAR_DE_PRUEBA = {
  name: "Villa Inventada",
  country: "ZZ",
  kind: "city",
  centre: ENTENDIDO.destination.centre,
  box: ENTENDIDO.destination.box,
};

/** Tres tandas del de las entradas que pueden ir a la vez. */
const TRES = ["t1", "t2", "t3"];

/** Un motor de prueba: le falta algo de fuera hasta que se trae; después, tres puestos a la vez; listo con los tres. */
function motorDePrueba(): MotorSuelto<Record<string, never>> {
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
    conLasFuentes: { traer: async (carpeta) => guardarJson(join(carpeta, "traido.json"), {}), veces: 1 },
  };
}

/** Una consulta de prueba con el botón del viajero y su techo. */
function consultaDePrueba(mesa: string, techo: number | null): string {
  const carpeta = carpetaDeUnaConsulta(mesa, "u-ana", MOTORES[0], 1);
  mkdirSync(carpeta, { recursive: true });
  const cuando = new Date(DESDE).toISOString();
  guardarJson(join(carpeta, "pedida.json"), { n: 1, motor: "requirements", pedido: {}, cuando, lugar: null });
  darElAdelante(carpeta, techo, new Date(DESDE));
  return carpeta;
}

const tic = (): Promise<void> => new Promise((r) => setImmediate(r));

/**
 * Un lanzador que, como uno de verdad, va diciendo lo que lleva gastado mientras trabaja (0,02 cada vez); si la casa
 * le corta, lo dice con lo contado hasta el corte; si no, acaba como el de mentira (0,05).
 */
function lanzadorQueCuenta(): Lanzador & { cortados: string[] } {
  const deMentira = lanzadorDeMentira();
  const lanzador = (async (orden, puesto, corte, alContar) => {
    let llevo = 0;
    for (let vez = 0; vez < 2; vez++) {
      llevo += 0.02;
      alContar?.({ turnos: vez + 1, entrada: 100, salida: 10, usd: llevo }, 0);
      for (let i = 0; i < 3; i++) await tic();
      if (corte?.aborted) {
        lanzador.cortados.push(puesto.id);
        throw errorDeUnCortado("se le cortó", { turnos: vez + 1, entrada: 100, salida: 10, usd: llevo }, 0);
      }
    }
    return deMentira(orden, puesto, corte, alContar);
  }) as Lanzador & { cortados: string[] };
  lanzador.cortados = [];
  return lanzador;
}

const LLAVE = "una-llave-larga-e-inventada-para-la-web";

type Casa = {
  mesa: string;
  pide: (
    metodo: string,
    ruta: string,
    sesion: string | null,
    cuerpo?: unknown,
  ) => Promise<{ estado: number; cuerpo: any }>;
  sesion: (correo: string) => Promise<string>;
  esperar: () => Promise<void>;
};

/** La casa escuchando en esta máquina, con fuentes inventadas y asientos de mentira. */
async function conCasa(prueba: (c: Casa) => Promise<void>, fuentes = fuentesInventadas): Promise<void> {
  const mesa = mkdtempSync(join(tmpdir(), "el-dorado-mesa-"));
  const puerta = puertaALaWeb({
    mesa,
    llave: LLAVE,
    secreto: Buffer.alloc(32, 7),
    fuentes,
    hoy: () => new Date(DESDE),
    cadaMs: 15,
    comprobarEnlace: async () => "ok",
    lanzadorDeLaCasa: lanzadorDeMentira(),
    correosDeLaCasa: ["ana@inventado.example"],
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
  try {
    await prueba({ mesa, pide, sesion, esperar: () => puerta.esperar() });
  } finally {
    await puerta.esperar();
    await puerta.cerrar();
    rmSync(mesa, { recursive: true, force: true });
  }
}

async function conMesa(prueba: (mesa: string) => Promise<void>): Promise<void> {
  const mesa = mkdtempSync(join(tmpdir(), "el-dorado-mesa-"));
  try {
    await prueba(mesa);
  } finally {
    rmSync(mesa, { recursive: true, force: true });
  }
}

async function conLanzamientos(cuantos: string, prueba: () => Promise<void>): Promise<void> {
  const antes = process.env[VARIABLE_DE_LOS_LANZAMIENTOS];
  process.env[VARIABLE_DE_LOS_LANZAMIENTOS] = cuantos;
  try {
    await prueba();
  } finally {
    if (antes === undefined) delete process.env[VARIABLE_DE_LOS_LANZAMIENTOS];
    else process.env[VARIABLE_DE_LOS_LANZAMIENTOS] = antes;
  }
}

// ---------- 1. el techo con tandas a la vez

test("con techo, las tandas a la vez cuentan lo que llevan y se cortan al llegar a él", async () => {
  await conMesa(async (mesa) => {
    const carpeta = consultaDePrueba(mesa, 0.06);
    const lanzador = lanzadorQueCuenta();
    const e = await llevarConsulta(motorDePrueba(), carpeta, lanzador, {
      hoy: () => new Date(DESDE),
      fuentes: fuentesInventadas(),
    });
    assert.deepEqual([e.estado, e.estado === "stopped" ? e.por : null], ["stopped", "ceiling"]);
    assert.ok(lanzador.cortados.length > 0, "la casa corta a los que trabajan");
    const g = gastoDe(carpeta);
    assert.ok(g.usd < TRES.length * GASTO.usd, `no llega a lo de las tres enteras: ${g.usd}`);
    assert.ok(g.usd <= 0.06 + 1e-9, `no pasa del techo más que lo contado hasta el corte: ${g.usd}`);
  });
});

test("sin techo, las tandas a la vez acaban todas, aunque digan lo que llevan", async () => {
  await conMesa(async (mesa) => {
    const carpeta = consultaDePrueba(mesa, null);
    const lanzador = lanzadorQueCuenta();
    const e = await llevarConsulta(motorDePrueba(), carpeta, lanzador, {
      hoy: () => new Date(DESDE),
      fuentes: fuentesInventadas(),
    });
    assert.equal(e.estado, "ready");
    assert.deepEqual(lanzador.cortados, []);
  });
});

// ---------- 2. lo que no arrancó por el techo

test("lo que no arrancó por el techo no es una llamada de cero, y la consulta para por el techo", async () => {
  await conLanzamientos("1", () =>
    conMesa(async (mesa) => {
      const carpeta = consultaDePrueba(mesa, 0.06);
      const lanzador = lanzadorDeMentira();
      const e = await llevarConsulta(motorDePrueba(), carpeta, lanzador, {
        hoy: () => new Date(DESDE),
        fuentes: fuentesInventadas(),
      });
      assert.deepEqual([e.estado, e.estado === "stopped" ? e.por : null], ["stopped", "ceiling"]);
      // El que no arrancó no queda como un trabajo: no se lanzó.
      const lanzados = trabajosDe(carpeta).map((t) => t.puesto);
      assert.equal(lanzados.length, lanzador.ordenes.length, JSON.stringify(trabajosDe(carpeta)));
      assert.ok(lanzados.length < TRES.length);
      // Y lo que suele costar una llamada no baja por él.
      const cada = gastoPorLlamada("u-ana", mesa);
      assert.ok(Math.abs(cada.tickets.usd - GASTO.usd) < 1e-9, JSON.stringify(cada.tickets));
      assert.equal(cada.tickets.de, lanzador.ordenes.length);
    }),
  );
});

test("lo que suele costar una llamada sale solo de las que acabaron entregando", async () => {
  await conMesa(async (mesa) => {
    const carpeta = consultaDePrueba(mesa, null);
    const base = { asiento: "tickets", desde: new Date(DESDE).toISOString(), hasta: new Date(DESDE).toISOString() };
    const gasto = (usd: number): Gasto => ({ turnos: 1, entrada: 10, salida: 1, usd });
    apuntarTrabajo(carpeta, { ...base, puesto: "t1", estado: "done", gasto: gasto(0.05), fallo: null });
    // Falló a medias: lo gastado hasta fallar es de verdad, pero no es una llamada entera.
    apuntarTrabajo(carpeta, { ...base, puesto: "t2", estado: "failed", gasto: gasto(0.01), fallo: "se cortó" });
    // Parado por la casa sin arrancar: no costó nada, y no es una llamada.
    apuntarTrabajo(carpeta, { ...base, puesto: "t3", estado: "stopped", gasto: gasto(0), fallo: "no arrancó" });
    const cada = gastoPorLlamada("u-ana", mesa);
    assert.deepEqual(cada.tickets, { usd: 0.05, de: 1 });
  });
});

// ---------- 3. lo que va a la vez se espera entero

test("si un lanzamiento de los que van a la vez se rompe, se espera a los demás antes de soltar", async () => {
  await conMesa(async (mesa) => {
    const carpeta = consultaDePrueba(mesa, null);
    const motor = motorDePrueba();
    guardarJson(join(carpeta, "traido.json"), {});
    motor.sigue(carpeta, { n: 1, pedido: {}, cuando: new Date(DESDE).toISOString() }, new Date(DESDE));
    // El puesto de en medio ya tiene algo en su salida: lanzarlo se rompe al momento.
    writeFileSync(join(carpeta, "puestos", "t2", "out", "basura.txt"), "x");
    const lento = lanzadorDeMentira();
    const lanzador: Lanzador = async (orden, puesto, corte, alContar) => {
      for (let i = 0; i < 20; i++) await tic();
      return lento(orden, puesto, corte, alContar);
    };
    await assert.rejects(
      llevarConsulta(motor, carpeta, lanzador, { hoy: () => new Date(DESDE), fuentes: fuentesInventadas() }),
    );
    // Al soltar, nada sigue trabajando por detrás: lo que gasta está apuntado y acabado.
    const sueltos = trabajosDe(carpeta).filter((t) => t.estado === "queued" || t.estado === "working");
    assert.deepEqual(sueltos, []);
    assert.equal(lento.ordenes.length, 2);
  });
});

// ---------- 4 y 5. la caja del sitio y su nombre

/** Cajas de verdad, redondeadas: lo más grande que se pide, y lo que no. */
const CAJAS = {
  mundo: { west: -180, south: -90, east: 180, north: 90 },
  // El país más grande, con su caja cruzando el meridiano 180 (su oeste mayor que su este).
  rusia: { west: 19.6, south: 41.2, east: -169.0, north: 81.9 },
  canada: { west: -141.0, south: 41.7, east: -52.6, north: 83.1 },
  // Una isla que cruza el meridiano 180, pequeña.
  fiyi: { west: 177.0, south: -19.2, east: -178.0, north: -16.0 },
};

test("la caja del sitio tiene un tope, por los trozos que pediría a los datos abiertos, también por el 180", () => {
  const lugar = (box: unknown) => ({ ...LUGAR_DE_PRUEBA, box });
  assert.ok(TROZOS_DE_UNA_CAJA < trozosDeUnaCaja(CAJAS.mundo) / 4, "muy lejos del mundo entero");
  for (const pais of [CAJAS.rusia, CAJAS.canada, CAJAS.fiyi])
    assert.ok(trozosDeUnaCaja(pais) <= TROZOS_DE_UNA_CAJA * 0.8, `holgado: ${JSON.stringify(pais)}`);
  // Cruzar el meridiano no es medio mundo: Fiyi son unos pocos trozos.
  assert.ok(trozosDeUnaCaja(CAJAS.fiyi) <= 4);
  for (const pais of [CAJAS.rusia, CAJAS.canada, CAJAS.fiyi]) assert.ok(lugarQueVale(lugar(pais)) !== null);
  assert.throws(() => lugarQueVale(lugar(CAJAS.mundo)), /too_wide/);
  // Una caja de casi todo el mundo, escrita cruzando el meridiano, tampoco.
  assert.throws(() => lugarQueVale(lugar({ west: 1, south: -80, east: 0, north: 80 })), /too_wide/);
  // Ni una caja sin ancho.
  assert.throws(() => lugarQueVale(lugar({ west: 1, south: 0, east: 1, north: 1 })), /bad_place/);
  // Y la puerta de lo entendido de un viaje, igual.
  const viaje = (box: unknown) => {
    const v = structuredClone(ENTENDIDO) as Record<string, any>;
    v.destination.box = box;
    return puertaEntendido(v).rojos.map((r) => r.donde);
  };
  assert.deepEqual(viaje(CAJAS.rusia), []);
  assert.deepEqual(viaje(CAJAS.fiyi), []);
  assert.deepEqual(viaje(CAJAS.mundo), ["destination.box"]);
});

test("el nombre del sitio se mira como el de un viaje: sin direcciones, llaves ni ángulos", () => {
  for (const name of ["Villa <b>Inventada</b>", "Villa {Inventada}", "https://inventada.example", "www.inventada"])
    assert.throws(() => lugarQueVale({ ...LUGAR_DE_PRUEBA, name }), /bad_place/, name);
  assert.equal(lugarQueVale({ ...LUGAR_DE_PRUEBA, name: "Villa Inventada" })?.name, "Villa Inventada");
  // Y el de dónde se busca alojamiento, que va a la búsqueda y a lo que lee el que mira.
  const where = { name: "Villa Inventada", country: "ZZ", centre: ENTENDIDO.destination.centre };
  const pedido = (name: string) => ({
    where: { ...where, name },
    dates: { check_in: "2027-03-05", check_out: "2027-03-08" },
    who: { adults: 2, children: [], rooms: 1, passport: "YY", currency: "EUR" },
  });
  assert.equal(comprobarPedidoDeAlojamiento(pedido("Villa Inventada"), "2027-01-01").where.name, "Villa Inventada");
  for (const name of ["Villa <b>Inventada</b>", "Villa {Inventada}", "https://inventada.example"])
    assert.throws(() => comprobarPedidoDeAlojamiento(pedido(name), "2027-01-01"), /bad_where/, name);
});

// ---------- 6. lo que suele costar y lo más que puede costar

test("cada motor da dos números: lo que suele costar y lo más que puede costar, con sus otras llamadas", async () => {
  const una = (_asiento: string) => ({ usd: 0.1, from: 3 });
  const pedidoDeActividades = comprobarPedidoDeActividades(
    {
      dates: { check_in: "2027-03-05", check_out: "2027-03-08" },
      travellers: { adults: 2, children: [] },
      looking_for: [],
      pace: "normal",
      language: "es",
      currency: "EUR",
    },
    "2027-01-01",
  );
  const casos: [MotorSuelto<never>, unknown][] = [
    [MOTOR_DE_LOS_REQUISITOS as never, null],
    [MOTOR_DEL_ALOJAMIENTO as never, null],
    [MOTOR_DE_LAS_ACTIVIDADES as never, pedidoDeActividades],
  ];
  for (const [motor, pedido] of casos) {
    const normales = motor.llamadas(pedido as never);
    const comoMucho = motor.llamadasComoMucho(pedido as never);
    assert.deepEqual(Object.keys(comoMucho).sort(), Object.keys(normales).sort(), motor.datos.clave);
    for (const [asiento, veces] of Object.entries(normales)) {
      // Su otra llamada, siempre; y sus vueltas, al que su puerta devuelve.
      const vueltas = motor.datos.clave === "lodging" ? 0 : VUELTAS;
      assert.equal(
        comoMucho[asiento],
        veces * (1 + LLAMADAS_DE_MAS) * (1 + vueltas),
        `${motor.datos.clave} ${asiento}`,
      );
    }
    if (pedido === null) continue;
    const imp = motor.impacto(pedido as never, una) as { seat: { usd: number }; seat_at_most: { usd: number } };
    assert.ok(imp.seat_at_most.usd > imp.seat.usd, motor.datos.clave);
  }
  const imp = MOTOR_DEL_ALOJAMIENTO.impacto(null as never, una) as Record<string, { usd: number }>;
  assert.ok(Math.abs(imp.seat_at_most.usd - 0.1 * FINALISTAS * (1 + LLAMADAS_DE_MAS)) < 1e-9);
  assert.ok(Math.abs(imp.seat.usd - 0.1 * FINALISTAS) < 1e-9, "el de hoy sigue siendo lo que suele costar");
  // Y la casa los da a la web, asiento a asiento, en tus consultas.
  await conCasa(async ({ pide, sesion }) => {
    const ana = await sesion("ana@inventado.example");
    const { each } = (await pide("GET", "/consultas", ana)).cuerpo;
    for (const [clave, asientos] of Object.entries(each as Record<string, any[]>))
      for (const a of asientos) assert.ok(a.calls_at_most >= a.calls * 2 && a.calls > 0, `${clave} ${a.seat}`);
  });
});

// ---------- 7, 9 y 10. el alojamiento suelto

/** Lo que pediría un viaje como el inventado, con sus gustos del alojamiento. */
const DONDE_DORMIR = {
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

test("lo mirado en una búsqueda con gustos pasa a un viaje sin ellos: solo se reusa lo que vuelve a salir", () => {
  const p = comprobarPedidoDeAlojamiento(DONDE_DORMIR, "2027-01-01");
  const viaje = ENTENDIDO as unknown as Entendido;
  assert.equal(pideLoMismoElAlojamiento(p, { ...viaje, tastes: [] }), true);
  assert.equal(pideLoMismoElAlojamiento({ ...p, tastes: [] }, viaje), true);
  // Lo demás sigue contando: otra moneda, otras habitaciones, otro sitio.
  assert.equal(pideLoMismoElAlojamiento(p, { ...viaje, currency: "USD" } as Entendido), false);
  assert.equal(pideLoMismoElAlojamiento(p, { ...viaje, travellers: { ...viaje.travellers, rooms: 2 } }), false);
});

test("con el tope de precios alcanzado, la búsqueda no sigue bajando mínimos ni ensanchando", async () => {
  const base = fuenteInventada();
  const muchos = Array.from({ length: 300 }, (_, i) => ({ ...ALOJAMIENTOS[0], id: `c${i}`, opiniones: 300 + i }));
  let listas = 0;
  const fuente: FuenteAlojamiento = {
    ...base,
    lista: async () => {
      listas++;
      return muchos.map((a) => ({ ...a }));
    },
    // Solo dos de los que se preguntan tienen precio para esas noches.
    precios: async (ids, e) => ids.slice(0, 2).map((id) => ({ ...precioPara(PRECIOS[0], e), id })),
    detalle: async (id) => ({ ...(await base.detalle("a1")), id }),
  };
  const p = comprobarPedidoDeAlojamiento(DONDE_DORMIR, "2027-01-01");
  const zonas = zonasDelPedido(p);
  const b = await buscarDondeHaya(
    fuente,
    ESTANCIA,
    zonas,
    {
      minimos: ESCALERA_DE_MINIMOS,
      bastan: CANDIDATOS_QUE_BASTAN,
      radios: ESCALERA_DE_RADIO,
      radioMaximo: RADIO_MAXIMO,
      muchosSinPrecio: MUCHOS_SIN_PRECIO,
    },
    { finalistas: FINALISTAS, precios: ALOJAMIENTO_SUELTO.precios },
  );
  assert.equal(b.conPrecio.length, 2);
  assert.equal(listas, zonas.length, "una lista por zona, sin ensanchar");
  assert.equal(b.pasos?.length, 1, "sin bajar los mínimos");
  assert.ok(b.avisos.some((x) => x.includes("tope")));
});

test("lo que sale dice cuántos con precio no se miraron, y por qué", async () => {
  await conMesa(async (mesa) => {
    const c = pedirConsulta({
      motor: MOTOR_DEL_ALOJAMIENTO,
      mesa,
      dueno: "u-ana",
      pedido: DONDE_DORMIR,
      techo: null,
      hoy: new Date(DESDE),
    });
    const carpeta = carpetaDeUnaConsulta(mesa, "u-ana", MOTOR_DEL_ALOJAMIENTO.datos, c.n);
    await llevarConsulta(MOTOR_DEL_ALOJAMIENTO, carpeta, lanzadorDeMentira(), {
      hoy: () => new Date(DESDE),
      fuentes: fuentesInventadas(),
    });
    const sale = leerJson(join(carpeta, "alojamientos.json"));
    const conPrecio = leerJson(join(carpeta, "busqueda.json")).busqueda.conPrecio.length;
    assert.ok(sale.lodgings.length < conPrecio, "el caso inventado deja fuera a alguno con precio");
    assert.equal(sale.lodgings.length + sale.priced_not_looked.total, conPrecio);
    const por = sale.priced_not_looked.by as Record<string, number>;
    assert.equal(
      Object.values(por).reduce((s, x) => s + x, 0),
      sale.priced_not_looked.total,
    );
    assert.ok(Object.keys(por).every((k) => ["finalists_cap", "above_median", "no_valid_price"].includes(k)));
  });
});

// ---------- 8 y 11. las actividades

test("las entradas de una consulta no pasan a un viaje en otra moneda", () => {
  const pedido = comprobarPedidoDeActividades(
    {
      dates: { check_in: ESTANCIA.entrada, check_out: ESTANCIA.salida },
      travellers: { adults: 2, children: [] },
      looking_for: [...ENTENDIDO.looking_for],
      pace: "normal",
      language: ENTENDIDO.language,
      currency: ENTENDIDO.currency,
    },
    "2027-01-01",
  );
  const pedida = { n: 1, pedido, cuando: new Date(DESDE).toISOString(), lugar: lugarQueVale(LUGAR_DE_PRUEBA) };
  const viaje = ENTENDIDO as unknown as Entendido;
  assert.equal(pideLoMismoLasActividades(pedida, viaje), true);
  const otra = ENTENDIDO.currency === "USD" ? "EUR" : "USD";
  assert.equal(pideLoMismoLasActividades(pedida, { ...viaje, currency: otra }), false);
});

test("el tope de las actividades está en datos, como el de los otros motores", () => {
  const tope = motorDe("activities")?.tope;
  assert.deepEqual(tope, {
    deUnaCuenta: ACTIVIDADES_SUELTAS.deUnaCuenta,
    horas: ACTIVIDADES_SUELTAS.horas,
    diasQueVale: ACTIVIDADES_SUELTAS.diasQueVale,
  });
});

// ---------- 12. por qué se paró, por una clave segura

/** Una búsqueda de alojamiento, llevada a mano con unas fuentes, y cómo la ve su dueño. */
async function unaBusqueda(mesa: string, fuentes: Fuentes) {
  const c = pedirConsulta({
    motor: MOTOR_DEL_ALOJAMIENTO,
    mesa,
    dueno: "u-ana",
    pedido: DONDE_DORMIR,
    techo: null,
    hoy: new Date(DESDE),
  });
  const carpeta = carpetaDeUnaConsulta(mesa, "u-ana", MOTOR_DEL_ALOJAMIENTO.datos, c.n);
  await llevarConsulta(MOTOR_DEL_ALOJAMIENTO, carpeta, lanzadorDeMentira(), { hoy: () => new Date(DESDE), fuentes });
  return consultaDeCara(MOTOR_DEL_ALOJAMIENTO, mesa, "u-ana", c.n, false);
}

test("una consulta parada por una puerta dice por qué con una clave de la casa, no con un rojo", async () => {
  await conMesa(async (mesa) => {
    // La fuente da sus precios en otra moneda que la pedida: la para la puerta 4.
    const f = fuentesInventadas();
    const enOtra: Fuentes = {
      ...f,
      alojamiento: {
        ...f.alojamiento,
        precios: async (ids, e) => (await f.alojamiento.precios(ids, e)).map((p) => ({ ...p, moneda: "XXX" })),
      },
    };
    const c = await unaBusqueda(mesa, enOtra);
    assert.deepEqual([c?.state, c?.why, c?.stop_reason], ["stopped", "house", "currency_not_offered"]);
    assert.ok(CLAVES_DE_PARADA.includes(c?.stop_reason as never));
    assert.ok(!JSON.stringify(c).includes("XXX"), "ni la moneda de la fuente ni el rojo");
  });
  await conMesa(async (mesa) => {
    const f = fuentesInventadas();
    const caida: Fuentes = {
      ...f,
      alojamiento: {
        ...f.alojamiento,
        lista: async () => {
          throw new Error("lo que diga la fuente");
        },
      },
    };
    const c = await unaBusqueda(mesa, caida);
    assert.deepEqual([c?.state, c?.why, c?.stop_reason], ["stopped", "house", "source_down"]);
  });
  // Sin parar, o parada por el techo o sin botón, no lleva clave de puerta.
  await conMesa(async (mesa) => {
    const c = await unaBusqueda(mesa, fuentesInventadas());
    assert.deepEqual([c?.state, c?.stop_reason], ["ready", null]);
  });
});
