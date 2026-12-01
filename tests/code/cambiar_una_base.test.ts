// Cambiar una base sin rehacer las demás (15.7, su segunda mitad), con el caso inventado de tres bases en una mesa:
// otro alojamiento para la segunda base no vuelve a llamar a la fuente ni al que mira por las otras dos (se cuentan
// las llamadas); cambiar llegar no toca volver ni las bases; uno tuyo entra en su base; lo pedido para una base dura
// cuando se cambia otra; una parada movida a un día de otra base, cabiendo y sin caber; la web reparte como la casa,
// con el día del traslado a medias; tu otro alojamiento y tu otro billete cambian su base o su punta; y lo que se
// pide para los días alrededor de cada base. Un viaje de una base no cambia. Sin internet y sin gastar.

import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { ampliarLosSitiosPorBase, sitiosQueSeDanPorBase } from "../../agent/launcher/dias_por_base.ts";
import { darElAdelante, esperarLoDeDetras, llevar } from "../../agent/launcher/casa.ts";
import type { Lanzador } from "../../agent/launcher/asiento.ts";
import type { Fuentes } from "../../agent/launcher/investigar.ts";
import { abrirViaje, leerVersion, leerViaje, nuevoRun, pasar, type ViajeEnLaMesa } from "../../agent/launcher/mesa.ts";
import { loPedidoDe, rehacer } from "../../agent/launcher/rehacer.ts";
import { abrirConElTuyo, prepararElTuyo } from "../../agent/launcher/tuyo.ts";
import {
  comprobarViaje,
  maneraPorBasesDe,
  porBasesDe,
  totalDeLasPartes,
  type Parada,
  type Viaje,
} from "../../agent/output/viaje.ts";
import {
  comprobarPedido,
  conLoPedidoDeAntes,
  conTuAlojamiento,
  PedidoQueNoVale,
  type PedidoDeAlojamiento,
} from "../../agent/scripts/alojamiento.ts";
import { diasElegidos, SIN_ELEGIR } from "../../agent/scripts/elecciones.ts";
import { conTuTransporte } from "../../agent/scripts/otro_transporte.ts";
import { alAlcance } from "../../agent/scripts/ritmo.ts";
import { repartirElViaje, topeDelDiaDeTraslado } from "../../agent/scripts/ritmo_por_base.ts";
import { caminosDe } from "../../agent/tools/caminos.ts";
import type { Alojamiento, Estancia, FuenteAlojamiento, Vuelo } from "../../agent/tools/fuentes/tipos.ts";
import type { Sitio } from "../../agent/tools/sitios.ts";
import { repartirPorBases } from "../../web/src/lib/bases.ts";
import { GASTO, leerJson, trabaja } from "../cases/inventado/asientos.ts";
import {
  ENTENDIDO_DE_BASES,
  entregaDeRutaDeBases,
  rutaDeBases,
  SITIOS_DE_BASES,
  viajeDeBasesInventado,
  VISTO_DE_BASES,
} from "../cases/inventado/bases.ts";
import { viajeInventado } from "../cases/inventado/viaje.ts";
import { entregaDeSitiosPorBase, fuentesDeVariasBases } from "../cases/inventado/varias_bases.ts";

const ahora = (): Date => new Date("2027-01-10T09:00:00Z");

/** Pone en `entrega` otra entrega entera: así un asiento de mentira entrega lo de varias bases. */
function cambiaPor(entrega: Record<string, unknown>, otra: object): void {
  for (const k of Object.keys(entrega)) delete entrega[k];
  Object.assign(entrega, otra);
}

/** Un lanzador de mentira para un viaje de varias bases, que apunta a qué asiento lanza y para qué puesto. */
function lanzadorDeBases(): Lanzador & { lanzados: { asiento: string; puesto: string }[] } {
  const lanzador = (async (_orden, puesto) => {
    lanzador.lanzados.push({ asiento: puesto.asiento, puesto: puesto.id });
    await new Promise((r) => setImmediate(r));
    const run = resolve(puesto.carpeta, "..", "..");
    trabaja(run, puesto.id, (asiento, entrega) => {
      if (asiento === "route-planner") cambiaPor(entrega, entregaDeRutaDeBases());
      if (asiento === "sights-picker")
        cambiaPor(entrega, entregaDeSitiosPorBase(sitiosQueSeDanPorBase(run, ENTENDIDO_DE_BASES)));
    });
    return GASTO;
  }) as Lanzador & { lanzados: { asiento: string; puesto: string }[] };
  lanzador.lanzados = [];
  return lanzador;
}

/** Un alojamiento que el viajero vio por su cuenta, junto al lago de la tercera base. */
const TUYO: Alojamiento = {
  fuente: "inventada",
  visto: VISTO_DE_BASES,
  id: "tuyo-lago",
  nombre: "Casa Tuya del Lago Inventada",
  lat: 11.6,
  lon: 22.006,
  nota: 6.5,
  opiniones: 120,
  estrellas: 3,
  tipo: "hotel",
};

/** Las fuentes de mentira de tres bases, contando cada llamada: a la de alojamiento, por las fechas que pide. */
function fuentesQueCuentan(): Fuentes & { cuenta: { alojamiento: string[]; transporte: number; sitios: number } } {
  const f = fuentesDeVariasBases();
  const cuenta = { alojamiento: [] as string[], transporte: 0, sitios: 0 };
  const camas = f.alojamiento;
  const alojamiento: FuenteAlojamiento = {
    ...camas,
    async lista(e, m) {
      cuenta.alojamiento.push(`${e.entrada}>${e.salida}`);
      return camas.lista(e, m);
    },
    async precios(ids, e: Estancia) {
      cuenta.alojamiento.push(`${e.entrada}>${e.salida}`);
      const suyos = await camas.precios(
        ids.filter((id) => id !== TUYO.id),
        e,
      );
      if (!ids.includes(TUYO.id)) return suyos;
      const [uno] = await camas.precios(["z4-h1"], e);
      return [...suyos, { ...uno, id: TUYO.id, total: 90 }];
    },
    async porNombre(nombre) {
      return nombre.toLowerCase().includes("casa tuya") ? [{ ...TUYO }] : [];
    },
  };
  const transporte = f.transporte!;
  return {
    ...f,
    alojamiento,
    transporte: {
      ...transporte,
      async fechas(t) {
        cuenta.transporte++;
        return transporte.fechas(t);
      },
    },
    sitios: async (e) => {
      cuenta.sitios++;
      return f.sitios(e);
    },
    cuenta,
  };
}

/** Un viaje de tres bases ya en el mapa, hecho con asientos de mentira. */
async function viajeDeTresBases(): Promise<{ mesa: string; v: ViajeEnLaMesa; viaje: Viaje }> {
  const mesa = mkdtempSync(join(tmpdir(), "el-dorado-bases-"));
  const v = abrirViaje({ dueno: "ana", entendido: ENTENDIDO_DE_BASES, mesa, cuando: ahora() });
  pasar(v, "confirmed", ahora());
  const run = nuevoRun(v, ahora());
  darElAdelante(run, null, ahora());
  const r = await llevar(run, fuentesDeVariasBases(), lanzadorDeBases());
  await esperarLoDeDetras(run);
  assert.equal(r.parado, null, JSON.stringify(r.parado));
  assert.equal(r.hecho, true);
  const enLaMesa = leerViaje(v.ficha.id, "ana", mesa);
  return { mesa, v: enLaMesa, viaje: leerVersion(enLaMesa)!.viaje as Viaje };
}

/** Lleva un run que rehace, contando lo que se pide a las fuentes y a quién se lanza. */
async function llevarContando(run: string) {
  darElAdelante(run, null, ahora());
  const f = fuentesQueCuentan();
  const lanzador = lanzadorDeBases();
  const r = await llevar(run, f, lanzador);
  await esperarLoDeDetras(run);
  assert.equal(r.parado, null, JSON.stringify(r.parado));
  assert.equal(r.hecho, true);
  return { cuenta: f.cuenta, lanzados: lanzador.lanzados };
}

const leerTexto = (ruta: string): string => readFileSync(ruta, "utf8");
const deDormir = (run: string): { base: string; busqueda: { finalistas: { alojamiento: { id: string } }[] } }[] =>
  leerJson(join(run, "dormir_por_base.json")).bases;
/** Los alojamientos que mira un run, por los puestos del que mira que se lanzaron, de `mirar.json`. */
function miradosLanzados(run: string, lanzados: { asiento: string; puesto: string }[]): string[] {
  const quienes = leerJson(join(run, "mirar.json")).quienes as { puesto: string; alojamiento: string }[];
  return lanzados
    .filter((l) => l.asiento === "lodging-viewer")
    .map((l) => quienes.find((q) => q.puesto === l.puesto)!.alojamiento);
}

/** Lo pedido desde la ficha para una base, como lo deja la puerta: comprobado y junto con lo de antes. */
function pedidoParaUnaBase(viaje: Viaje, crudo: Record<string, unknown>, antes: PedidoDeAlojamiento | null) {
  const pedido = comprobarPedido(crudo, viaje.destino.punto, porBasesDe(viaje).bases);
  return { lodging: conLoPedidoDeAntes(pedido, antes, true) };
}

// ---------- otro alojamiento en una base

test("otro alojamiento en la segunda base: solo esa se busca y se mira; las otras dos, sin pagarlas", async () => {
  const { mesa, v, viaje } = await viajeDeTresBases();
  try {
    const uno = join(v.carpeta, "runs", "1");
    const sierra = porBasesDe(viaje).bases[1];
    const pedido = pedidoParaUnaBase(viaje, { base: "b2", minimums: { score: 9, reviews: 100, stars: 3 } }, null);
    const { run } = rehacer(v, { clases: ["lodging"], pedido, cuando: ahora() });
    const { cuenta, lanzados } = await llevarContando(run);
    // A la fuente de alojamiento solo se le pregunta por las fechas de la sierra; a la de vuelos y a la de sitios, no.
    assert.ok(cuenta.alojamiento.length > 0);
    assert.deepEqual([...new Set(cuenta.alojamiento)], [`${sierra.entrada}>${sierra.salida}`]);
    assert.equal(cuenta.transporte, 0);
    assert.equal(cuenta.sitios, 0);
    // La búsqueda del puerto y la del lago son las de antes, tal cual; la de la sierra, con lo pedido.
    const antes = deDormir(uno);
    const ahoraVan = deDormir(run);
    for (const i of [0, 2]) assert.deepEqual(ahoraVan[i], antes[i]);
    assert.ok(ahoraVan[1].busqueda.finalistas.every((x) => ["z3-h3", "z3-h4"].includes(x.alojamiento.id)));
    // Los billetes de llegar y volver, copiados: no se volvieron a pedir.
    assert.equal(leerTexto(join(run, "llegar_y_volver.json")), leerTexto(join(uno, "llegar_y_volver.json")));
    // Al que mira solo se le lanza para los de la sierra que caben; a los demás se les copia su mirada.
    const mirados = miradosLanzados(run, lanzados);
    assert.ok(mirados.length > 0 && mirados.length <= 2, mirados.join(", "));
    assert.ok(
      mirados.every((id) => id.startsWith("z3-")),
      mirados.join(", "),
    );
    // El viaje nuevo vale, y en cada manera el puerto y el lago llevan lo de antes; la sierra, lo pedido.
    const nuevo = leerVersion(leerViaje(v.ficha.id, "ana", mesa))!.viaje as Viaje;
    assert.deepEqual(comprobarViaje(nuevo), []);
    for (const m of nuevo.maneras) {
      const x = maneraPorBasesDe(nuevo, m);
      assert.ok(["z3-h3", "z3-h4"].includes(x.alojamientos[1].alojamiento), m.id);
      assert.ok(x.alojamientos[0].alojamiento.startsWith("z1-") || x.alojamientos[0].alojamiento.startsWith("z2-"));
      assert.ok(x.alojamientos[2].alojamiento.startsWith("z4-"));
      assert.equal(m.total, totalDeLasPartes(x.partes));
    }
    // Lo que cuesta el cambio se dijo antes, como hoy: buscar, mirar, cruzar y explicar.
    assert.deepEqual([...new Set(lanzados.map((l) => l.asiento))].sort(), [
      "lodging-viewer",
      "trip-crosser",
      "trip-explainer",
    ]);
  } finally {
    rmSync(mesa, { recursive: true, force: true });
  }
});

test("lo pedido para una base dura: al cambiar después el lago, la sierra sigue con lo suyo sin buscarla", async () => {
  const { mesa, v, viaje } = await viajeDeTresBases();
  try {
    const sierra = pedidoParaUnaBase(viaje, { base: "b2", minimums: { score: 9, reviews: 100, stars: 3 } }, null);
    const dos = rehacer(v, { clases: ["lodging"], pedido: sierra, cuando: ahora() });
    await llevarContando(dos.run);
    const v2 = leerViaje(v.ficha.id, "ana", mesa);
    const antes = loPedidoDe(dos.run, "lodging") as PedidoDeAlojamiento;
    const lago = pedidoParaUnaBase(viaje, { base: "b3", minimums: { score: 9.1, reviews: 100, stars: 3 } }, antes);
    assert.deepEqual(Object.keys(lago.lodging.porBase ?? {}).sort(), ["b2", "b3"]);
    const tres = rehacer(v2, { clases: ["lodging"], pedido: lago, cuando: ahora() });
    const { cuenta } = await llevarContando(tres.run);
    const b3 = porBasesDe(viaje).bases[2];
    assert.deepEqual([...new Set(cuenta.alojamiento)], [`${b3.entrada}>${b3.salida}`]);
    const ahoraVan = deDormir(tres.run);
    // La sierra sigue con lo pedido antes, sin buscarla otra vez; el lago, con lo suyo.
    assert.deepEqual(ahoraVan[1], deDormir(dos.run)[1]);
    assert.deepEqual(
      ahoraVan[2].busqueda.finalistas.map((x) => x.alojamiento.id),
      ["z4-h4"],
    );
  } finally {
    rmSync(mesa, { recursive: true, force: true });
  }
});

test("lo pedido desde la ficha con varias bases dice su base: sin ella, o con una que no es del viaje, no vale", () => {
  const viaje = viajeDeBasesInventado();
  const { bases } = porBasesDe(viaje);
  const falla = (crudo: unknown, b = bases): string => {
    try {
      comprobarPedido(crudo, viaje.destino.punto, b);
      return "";
    } catch (e) {
      assert.ok(e instanceof PedidoQueNoVale);
      return e.message;
    }
  };
  assert.equal(falla({ minimums: { score: 9, reviews: 10, stars: 3 } }), "base");
  assert.equal(falla({ base: "b9", minimums: { score: 9, reviews: 10, stars: 3 } }), "base");
  // En un viaje de una base no se dice ninguna.
  assert.equal(falla({ base: "b1", minimums: { score: 9, reviews: 10, stars: 3 } }, [bases[0]]), "base");
  // Solo tus gustos son del viaje entero: no piden base.
  assert.equal(falla({ tastes: [{ thing: "pool", weight: "must" }] }), "");
  // La zona se mide desde su base: una junto al lago vale para el lago, aunque esté lejos del centro del destino.
  const lago = rutaDeBases().zonas.find((z) => z.id === "z4")!.centre;
  const p = comprobarPedido({ base: "b3", zone: { ...lago, radius_m: 1000 } }, { lat: 0, lon: 0 }, bases);
  assert.equal(p.base, "b3");
  // Lo de antes, junto: lo de esta base pisa lo de antes para ella, y lo de las demás sigue.
  const antes = conLoPedidoDeAntes(
    comprobarPedido({ base: "b2", minimums: { score: 8, reviews: 0, stars: 0 } }, viaje.destino.punto, bases),
    null,
    true,
  );
  const junto = conLoPedidoDeAntes(p, antes, true);
  assert.deepEqual(Object.keys(junto.porBase!).sort(), ["b2", "b3"]);
  assert.equal(junto.base, "b3");
  assert.equal(junto.zone, null);
  // En un viaje de una base, lo pedido tal cual.
  const solo = comprobarPedido({ zone: { lat: 10, lon: 20, radius_m: 1000 } }, { lat: 10, lon: 20 });
  assert.deepEqual(conLoPedidoDeAntes(solo, null, false), solo);
});

// ---------- el billete de una punta

test("otro billete para llegar: volver, las bases y sus miradas no se tocan ni se vuelven a pedir", async () => {
  const { mesa, v, viaje } = await viajeDeTresBases();
  try {
    const uno = join(v.carpeta, "runs", "1");
    const llegar = porBasesDe(viaje).llegar;
    const vuelo: Vuelo = {
      fuente: "vuelos-inventada",
      visto: VISTO_DE_BASES,
      origen: "OOO",
      destino: "AAA",
      sale: `${llegar.fecha}T07:00:00Z`,
      vuelve: null,
      aerolinea: "Otro Aire Inventado",
      numero: "OA1",
      precio: 120,
      pasajeros: 1,
      moneda: "EUR",
      escalasIda: 0,
      escalasVuelta: null,
      minutos: 300,
      minutosIda: 300,
      guardado: true,
      enlace: "https://vuelos.example.org/buscar",
    };
    const { run } = rehacer(v, {
      clases: ["flight"],
      pedido: { moment: "transport", flight: vuelo, countries: [] },
      cuando: ahora(),
    });
    const { cuenta, lanzados } = await llevarContando(run);
    assert.equal(cuenta.transporte, 0);
    assert.deepEqual(cuenta.alojamiento, []);
    assert.equal(cuenta.sitios, 0);
    // Ninguna mirada otra vez: las bases siguen como estaban.
    assert.equal(lanzados.filter((l) => l.asiento === "lodging-viewer").length, 0);
    assert.equal(leerTexto(join(run, "dormir_por_base.json")), leerTexto(join(uno, "dormir_por_base.json")));
    const nuevo = leerVersion(leerViaje(v.ficha.id, "ana", mesa))!.viaje as Viaje;
    assert.deepEqual(comprobarViaje(nuevo), []);
    const deAntes = viaje.maneras.find((m) => m.id === "cheapest")!;
    const m = nuevo.maneras.find((x) => x.id === "cheapest")!;
    const x = maneraPorBasesDe(nuevo, m);
    // Llegar, con tu vuelo (dos que viajan); volver, el mismo billete y el mismo precio de antes.
    assert.equal(x.partes.llegar, 240);
    assert.equal(x.vuelta, maneraPorBasesDe(viaje, deAntes).vuelta);
    assert.equal(x.partes.volver, maneraPorBasesDe(viaje, deAntes).partes.volver);
    assert.deepEqual(x.alojamientos, maneraPorBasesDe(viaje, deAntes).alojamientos);
  } finally {
    rmSync(mesa, { recursive: true, force: true });
  }
});

// ---------- uno tuyo, en su base

test("uno tuyo entra en su base: con el precio de sus fechas, mirado fuera del tope, sin buscar otras", async () => {
  const { mesa, v } = await viajeDeTresBases();
  try {
    const f = fuentesQueCuentan();
    const t = await prepararElTuyo(v, { lodging: "Casa Tuya del Lago", hoy: ahora() }, f.alojamiento);
    // Junto al lago: su base es la tercera, y su precio, de las noches del lago.
    assert.equal(t.ficha.tuyo?.base, "b3");
    const lago = porBasesDe(leerVersion(v)!.viaje as Viaje).bases[2];
    assert.equal(t.ficha.precio.entrada, lago.entrada);
    assert.equal(t.ficha.precio.salida, lago.salida);
    // Lo que no cumple, con los mínimos de su base: la nota.
    assert.ok(t.ficha.tuyo?.noCumple.some((n) => n.que === "score"));
    // La base que dices manda, y se busca alrededor de ella: la del lago, dicha, va al lago; la sierra queda a más de
    // lo que se busca alrededor de una base, y allí no está. Una base que no es del viaje no vale.
    const dicho = await prepararElTuyo(v, { lodging: "Casa Tuya del Lago", base: "b3", hoy: ahora() }, f.alojamiento);
    assert.equal(dicho.ficha.tuyo?.base, "b3");
    await assert.rejects(
      prepararElTuyo(v, { lodging: "Casa Tuya del Lago", base: "b2", hoy: ahora() }, f.alojamiento),
      /not_in_source/,
    );
    await assert.rejects(
      prepararElTuyo(v, { lodging: "Casa Tuya del Lago", base: "b9", hoy: ahora() }, f.alojamiento),
      /bad_base/,
    );
    const hecho = abrirConElTuyo(v, t, ahora());
    const { cuenta, lanzados } = await llevarContando(hecho.run);
    assert.deepEqual(cuenta.alojamiento, []);
    assert.equal(cuenta.transporte, 0);
    // Solo se le mira a él: a los demás se les copia su mirada.
    assert.deepEqual(miradosLanzados(hecho.run, lanzados), [TUYO.id]);
    assert.ok(deDormir(hecho.run)[2].busqueda.finalistas.some((x) => x.alojamiento.id === TUYO.id));
    const nuevo = leerVersion(leerViaje(v.ficha.id, "ana", mesa))!.viaje as Viaje;
    assert.deepEqual(comprobarViaje(nuevo), []);
    assert.equal(porBasesDe(nuevo).deLaCasa?.alojamientos[TUYO.id], "b3");
  } finally {
    rmSync(mesa, { recursive: true, force: true });
  }
});

// ---------- tus días

test("la web reparte como la casa: los mismos días, con el traslado a medias o con lo que tarda", async () => {
  const { mesa, viaje } = await viajeDeTresBases();
  try {
    const pb = porBasesDe(viaje);
    assert.ok(pb.deLaCasa !== undefined);
    assert.deepEqual(comprobarViaje(viaje), []);
    // Sin tocar nada, la web y el cierre dan los días que dio la casa.
    const r = repartirPorBases(viaje, viaje.ritmo, () => null);
    assert.deepEqual(r.dias, viaje.dias);
    assert.deepEqual(
      diasElegidos(viaje, SIN_ELEGIR),
      viaje.dias.map((d) => ({ fecha: d.fecha, paradas: d.paradas })),
    );
    // El día del traslado lleva lo que deja libre lo que tarda, con el ritmo que elijas.
    const elViaje = repartirElViaje(viaje, "calm");
    for (const t of pb.traslados) {
      const dia = pb.bases.find((b) => b.id === t.a)!.dias[0];
      assert.deepEqual(elViaje.topes[dia], topeDelDiaDeTraslado("calm", pb.deLaCasa!.minutos[t.id] ?? null));
    }
  } finally {
    rmSync(mesa, { recursive: true, force: true });
  }
  // Con el viaje grabado: los mismos días y lo mismo fuera, y el día del traslado con lo que deja libre lo que tarda.
  const grabado = viajeDeBasesInventado();
  const r = repartirPorBases(grabado, "normal", () => null);
  assert.deepEqual(r.dias, grabado.dias);
  assert.deepEqual(r.fuera, grabado.fuera);
  assert.deepEqual(r.porQue, grabado.porQueFuera);
  const llegaALaSierra = porBasesDe(grabado).bases[1].dias[0];
  const tope = repartirElViaje(grabado, "normal").topes[llegaALaSierra];
  assert.deepEqual(tope, topeDelDiaDeTraslado("normal", 75));
});

test("una parada movida a un día de otra base: va si desde allí se llega en un día; si no, se queda y se dice", () => {
  const v = viajeDeBasesInventado();
  const { bases } = porBasesDe(v);
  const fechas = bases.flatMap((b) => b.dias);
  // Un sitio de la sierra, hacia el lago: desde el lago se llega dentro de un día.
  const cerca: Parada = { ...v.paradas.find((p) => p.id === "Q203")!, id: "Q250", punto: { lat: 11.52, lon: 21.88 } };
  const conCerca: Viaje = {
    ...v,
    paradas: [...v.paradas, cerca],
    porBases: {
      ...v.porBases!,
      deLaCasa: { ...v.porBases!.deLaCasa!, paradas: { ...v.porBases!.deLaCasa!.paradas, Q250: "b2" } },
    },
  };
  assert.ok(alAlcance(bases[2].punto, cerca, caminosDe(v.caminos)));
  const alLago = fechas.indexOf(bases[2].dias[1]);
  const va = repartirElViaje(conCerca, "normal", { fijadas: { Q250: alLago } });
  assert.ok(va.dias[alLago].paradas.includes("Q250"));
  assert.equal(va.deQueBase.Q250, "b3");
  assert.deepEqual(va.noSeMueven, {});
  // El muelle, del puerto, a un día del lago: no se llega. Se queda en el puerto, y se dice con la fecha pedida.
  const noVa = repartirElViaje(conCerca, "normal", { fijadas: { Q101: alLago } });
  assert.equal(noVa.dias[alLago].paradas.includes("Q101"), false);
  assert.deepEqual(noVa.noSeMueven, { Q101: fechas[alLago] });
  assert.ok(noVa.dias.some((d) => d.paradas.includes("Q101") && bases[0].dias.includes(d.fecha)));
  // El cierre parte de los mismos días que la web.
  const e = { ...SIN_ELEGIR, moved: { Q250: alLago } };
  assert.deepEqual(diasElegidos(conCerca, e)[alLago].paradas, va.dias[alLago].paradas);
});

// ---------- tu otro alojamiento y tu otro billete, en la web

test("tu otro alojamiento cambia su base y sus partes; tu otro billete, su punta; lo demás se queda", () => {
  const v = viajeDeBasesInventado();
  const m = v.maneras.find((x) => x.id === "cheapest")!;
  const antes = maneraPorBasesDe(v, m);
  const otro = conTuAlojamiento(v, m, "a-b2-2");
  const x = maneraPorBasesDe(v, otro);
  assert.deepEqual(
    x.alojamientos.map((a) => a.alojamiento),
    ["a-b1-1", "a-b2-2", "a-b3-1"],
  );
  assert.equal(otro.alojamiento, "a-b1-1");
  assert.deepEqual(
    x.partes.dormir.map((d) => d.total),
    [210, 190, 150],
  );
  assert.equal(x.partes.llegar, antes.partes.llegar);
  assert.equal(otro.total, totalDeLasPartes(x.partes));
  assert.equal(otro.total, m.total + 60);
  // Uno de la primera base cambia también el alojamiento de la manera.
  assert.equal(conTuAlojamiento(v, m, "a-b1-2").alojamiento, "a-b1-2");
  // Uno que no es del viaje no se suma.
  assert.throws(() => conTuAlojamiento(v, m, "no-existe"));
  // Otro billete de volver: cambia volver y el total; llegar y las bases, no.
  const conOtroBillete: Viaje = {
    ...v,
    transportes: [
      ...v.transportes,
      { ...v.transportes[1], id: "t-vuelta-2", precio: { ...v.transportes[1].precio, total: 130 } },
    ],
    porBases: { ...v.porBases!, volver: { ...v.porBases!.volver, transportes: ["t-vuelta", "t-vuelta-2"] } },
  };
  const vuelta = conTuTransporte(conOtroBillete, m, "t-vuelta-2");
  const y = maneraPorBasesDe(conOtroBillete, vuelta);
  assert.equal(vuelta.transporte, "t-ida");
  assert.equal(y.vuelta, "t-vuelta-2");
  assert.equal(y.partes.volver, 130);
  assert.deepEqual(y.alojamientos, antes.alojamientos);
  assert.equal(vuelta.total, m.total - 40);
  assert.deepEqual(comprobarViaje({ ...conOtroBillete, maneras: [vuelta] }), []);
  // Uno que no es de ninguna punta no entra.
  assert.throws(() => conTuTransporte({ ...conOtroBillete, porBases: v.porBases }, m, "t-vuelta-2"));
});

// ---------- lo que pides para un día, alrededor de cada base

test("lo que pides para un día y no estaba se busca alrededor de cada base, y va con la suya", async () => {
  const run = mkdtempSync(join(tmpdir(), "el-dorado-ampliar-"));
  try {
    writeFileSync(join(run, "ruta.json"), JSON.stringify(rutaDeBases()));
    // Los sitios ya traídos por base, como los deja `traerSitiosPorBase`.
    const { traerSitiosPorBase } = await import("../../agent/launcher/dias_por_base.ts");
    writeFileSync(join(run, "sitios.json"), JSON.stringify({ sitios: [], resumenes: {} }));
    const f = fuentesDeVariasBases();
    await traerSitiosPorBase(run, ENTENDIDO_DE_BASES, f);
    // Un mensaje que pide mercados, en un run que rehace un día.
    writeFileSync(
      join(run, "rehecho.json"),
      JSON.stringify({
        de: 1,
        version: 1,
        cambio: ["day"],
        conserva: [],
        rehace: ["pick"],
        pedido: {
          kind: "day_message",
          said: "quiero mercados",
          day: null,
          days: [],
          removed: [],
          choices: SIN_ELEGIR,
          look_for: ["market"],
        },
        cuando: ahora().toISOString(),
      }),
    );
    const mercado = (id: string, lat: number, lon: number): Sitio => ({
      ...SITIOS_DE_BASES[1],
      id,
      nombre: `Mercado ${id} Inventado`,
      punto: { lat, lon },
    });
    const pedidas: number[] = [];
    const avisos = await ampliarLosSitiosPorBase(run, ENTENDIDO_DE_BASES, {
      ...f,
      sitiosDeClases: async (e) => {
        pedidas.push(e.destination.box.west);
        // Uno junto a la sierra y otro junto al lago, cada uno en la caja de su base.
        return [mercado("Q290", 11.31, 21.51), mercado("Q390", 11.6, 22.01)].filter(
          (s) =>
            s.punto.lat >= e.destination.box.south &&
            s.punto.lat <= e.destination.box.north &&
            s.punto.lon >= e.destination.box.west &&
            s.punto.lon <= e.destination.box.east,
        );
      },
    });
    assert.deepEqual(avisos, []);
    // Una petición por base, y cada mercado, con la suya.
    assert.equal(pedidas.length, 3);
    const d = leerJson(join(run, "sitios.json"));
    assert.equal(d.porBase.deQueBase.Q290, "b2");
    assert.equal(d.porBase.deQueBase.Q390, "b3");
    assert.deepEqual(d.anadidosEn.sort(), ["Q290", "Q390"]);
    const dados = sitiosQueSeDanPorBase(run, ENTENDIDO_DE_BASES).map((s) => s.id);
    assert.ok(dados.includes("Q290") && dados.includes("Q390"));
    // Una vez por run.
    assert.deepEqual(await ampliarLosSitiosPorBase(run, ENTENDIDO_DE_BASES, f), []);
  } finally {
    rmSync(run, { recursive: true, force: true });
  }
});

// ---------- un viaje de una base

test("un viaje de una base no cambia: sin bases en la forma, sus días, su alojamiento y su billete como antes", () => {
  const v = viajeInventado();
  assert.equal(v.porBases, undefined);
  const m = v.maneras[0];
  const otro = v.alojamientos.find((a) => a.id !== m.alojamiento && a.descartado == null)!;
  const con = conTuAlojamiento(v, m, otro.id);
  const precio = (id: string): number => v.alojamientos.find((a) => a.id === id)!.precio.total;
  assert.equal(con.total, Math.round((m.total - precio(m.alojamiento) + otro.precio.total) * 100) / 100);
  assert.equal(con.porBases, undefined);
  assert.equal(existsSync(join(tmpdir(), "no-existe")), false);
  // Sus días, como siempre: los de una base, sin nada que no se mueva.
  const r = repartirPorBases(v, v.ritmo, () => null);
  assert.deepEqual(r.noSeMueven, {});
});
