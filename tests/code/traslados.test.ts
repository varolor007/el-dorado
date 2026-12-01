// Las pruebas de los traslados entre bases (15.2), con el caso inventado de tres bases y fuentes de mentira: cada modo
// medido, una fuente que no contesta, el ferri sin fuente y con su página, la puerta 3 con medio día, la vuelta al de
// la ruta con los tiempos medidos, y que un viaje de una base no cambia en nada. Sin internet y sin gastar.

import assert from "node:assert/strict";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { MEDIO_DIA_DE_TRASLADO, MODOS_DE_TRASLADO, VUELO_DE_UN_TRASLADO } from "../../agent/data/bases.ts";
import { puertaRuta, type MaterialDeRuta } from "../../agent/gates/puerta_ruta.ts";
import { sigue, type Estado, type Fuentes } from "../../agent/launcher/investigar.ts";
import { medirLosTrasladosDeLaRuta, TRASLADOS, trasladosDeLaRuta } from "../../agent/launcher/traslados.ts";
import { cuentaDeLosTraslados, pegasDeLasBases, type Traslado } from "../../agent/output/viaje.ts";
import { basesDeLaRuta } from "../../agent/scripts/bases.ts";
import type { EntregaDeMoverse } from "../../agent/scripts/capa_moverse.ts";
import { cabeEnMedioDia, conLosFerris, elMasRapido, medirTraslados } from "../../agent/scripts/traslados.ts";
import {
  ENTENDIDO_DE_BASES,
  entregaDeRutaDeBases,
  LUGARES_DE_BASES,
  rutaDeBases,
  SITIOS_DE_BASES,
  viajeDeBasesInventado,
} from "../cases/inventado/bases.ts";
import { fuentesInventadas, leerJson, runNuevo, trabaja, type Objeto } from "../cases/inventado/asientos.ts";
import { rutasDeTraslados, vuelosDeTraslados } from "../cases/inventado/traslados.ts";
import { trasladoEnGoogleMaps } from "../../agent/tools/enlaces.ts";

const BASES = basesDeLaRuta(rutaDeBases(), ENTENDIDO_DE_BASES.dates.check_in).bases;
const modo = (t: Traslado, m: string) => t.modos.find((x) => x.modo === m)!;

test("cada traslado, en sus cuatro modos: coche y transporte con la de rutas, avión con la de vuelos", async () => {
  const rutas = rutasDeTraslados();
  const vuelos = vuelosDeTraslados();
  const m = await medirTraslados(BASES, ENTENDIDO_DE_BASES, { rutas, vuelos }, { ahora: () => "2027-01-10T10:00:00Z" });
  assert.equal(m.traslados.length, 2);
  const [t1, t2] = m.traslados;
  assert.deepEqual([t1.id, t1.fecha, t2.id, t2.fecha], ["b1>b2", "2027-04-13", "b2>b3", "2027-04-15"]);
  assert.deepEqual(
    t1.modos.map((x) => x.modo),
    [...MODOS_DE_TRASLADO],
  );
  // En coche y en transporte, lo que tarda y su fuente; lo que cuesta, no: la fuente de rutas no da precios.
  const coche = modo(t1, "car");
  assert.ok(coche.minutos! > 50 && coche.minutos! < 80, String(coche.minutos));
  assert.equal(coche.coste, null);
  // Con su enlace al trayecto en Google Maps, de una base a la otra, que arma la casa: nunca uno de fuera.
  assert.deepEqual(coche.origen, {
    fuente: "rutas-inventada",
    visto: "2027-01-10T10:00:00Z",
    enlace: trasladoEnGoogleMaps(BASES[0].punto, BASES[1].punto, "car"),
  });
  assert.match(coche.origen!.enlace!, /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&travelmode=driving&origin=/);
  assert.ok(modo(t1, "transit").minutos! > coche.minutos!);
  assert.equal(modo(t1, "transit").origen?.enlace, trasladoEnGoogleMaps(BASES[0].punto, BASES[1].punto, "transit"));
  assert.match(modo(t1, "transit").origen!.enlace!, /travelmode=transit/);
  // En avión: el precio guardado del día del cambio, para los dos, con su enlace; de puerta a puerta, con los
  // aeropuertos y lo de ir y volver de ellos.
  const avion = modo(t1, "flight");
  assert.deepEqual(avion.coste, { importe: 100, moneda: "EUR" });
  assert.equal(avion.origen?.enlace, "https://vuelos.example.org/buscar");
  assert.ok(avion.minutos! >= 60 + VUELO_DE_UN_TRASLADO.minutosEnLosAeropuertos, String(avion.minutos));
  const ida = vuelos.pedidos.filter((p) => p.como === "fechas");
  assert.ok(ida.length > 0 && ida.every((p) => p.t!.vuelta === null && [t1.fecha, t2.fecha].includes(p.t!.ida)));
  assert.equal(vuelos.pedidos.filter((p) => p.como === "lugares").length, 1, "los aeropuertos, una sola vez");
  assert.ok(ida.length <= VUELO_DE_UN_TRASLADO.pares * 2);
  // El ferri no tiene fuente de código: no se sabe.
  assert.deepEqual(modo(t1, "ferry"), { modo: "ferry", minutos: null, coste: null, origen: null });
  // El más rápido, y si cabe en medio día.
  assert.equal(elMasRapido(t1)?.modo, "car");
  assert.equal(cabeEnMedioDia(t1), true);
  // Lo medido tiene la forma que pide el viaje con bases.
  const v = viajeDeBasesInventado();
  v.porBases!.traslados = m.traslados;
  assert.deepEqual(
    pegasDeLasBases(v).filter((p) => p.donde.includes(".modos")),
    [],
  );
});

test("el transporte público aproximado no cuenta, y una fuente sin camino suelto lo deja sin saber", async () => {
  const aprox = await medirTraslados(BASES, ENTENDIDO_DE_BASES, { rutas: rutasDeTraslados({ aproximado: true }) });
  assert.equal(modo(aprox.traslados[0], "transit").minutos, null);
  assert.ok(aprox.avisos.some((a) => /aproximado/.test(a)));
  const sin = await medirTraslados(BASES, ENTENDIDO_DE_BASES, { rutas: rutasDeTraslados({ sinCamino: true }) });
  assert.equal(modo(sin.traslados[0], "transit").origen, null);
  assert.ok(modo(sin.traslados[0], "car").minutos! > 0);
});

test("sin precio guardado ese día, el avión es la media de los días de alrededor, dicha como cuenta", async () => {
  const m = await medirTraslados(BASES, ENTENDIDO_DE_BASES, { vuelos: vuelosDeTraslados({ sinElDia: true }) });
  const avion = modo(m.traslados[0], "flight");
  // Dos días de alrededor, a 40 y a 60 por billete: 100 de media para los dos. El de nueve días después no cuenta.
  // La media es una cuenta, no un precio: va aparte, y su coste sigue sin saberse, así que no suma en ningún total.
  assert.equal(avion.coste, null);
  assert.deepEqual(avion.media, { importe: 100, moneda: "EUR" });
  const v = viajeDeBasesInventado();
  v.porBases!.traslados = m.traslados;
  assert.deepEqual(
    pegasDeLasBases(v).filter((p) => p.donde.includes(".modos")),
    [],
  );
  const elegidos = m.traslados.map((t) => ({ traslado: t.id, modo: "flight" as const }));
  const cuenta = cuentaDeLosTraslados(m.traslados, elegidos, "EUR");
  assert.ok(cuenta.sinSumar.includes(m.traslados[0].id));
  assert.equal(avion.origen?.enlace, null);
  assert.match(avion.origen!.fuente, /media de 2 días de alrededor/);
  assert.ok(m.avisos.some((a) => /media.*cuenta y no un precio/.test(a)));
  // Con un solo día no hay media: no se sabe.
  const uno = await medirTraslados(BASES, ENTENDIDO_DE_BASES, {
    vuelos: vuelosDeTraslados({ sinElDia: true, unDiaAlrededor: true }),
  });
  assert.equal(modo(uno.traslados[0], "flight").coste, null);
});

test("una fuente que no contesta no rompe nada: sus modos quedan sin saber, y se dice", async () => {
  const m = await medirTraslados(BASES, ENTENDIDO_DE_BASES, {
    rutas: rutasDeTraslados({ falla: true }),
    vuelos: vuelosDeTraslados({ falla: true }),
  });
  for (const t of m.traslados)
    for (const x of t.modos) assert.deepEqual([x.minutos, x.coste, x.origen], [null, null, null]);
  assert.ok(m.avisos.some((a) => /rutas no contesta/.test(a)));
  assert.ok(m.avisos.some((a) => /vuelos no dice sus aeropuertos/.test(a)));
  assert.ok(m.avisos.some((a) => /no se sabe lo que tarda de ninguna manera/.test(a)));
  assert.equal(cabeEnMedioDia(m.traslados[0]), null);
  // Ni sin ninguna fuente.
  const nada = await medirTraslados(BASES, ENTENDIDO_DE_BASES, {});
  assert.ok(nada.avisos.some((a) => /sin fuente de rutas/.test(a)));
  assert.ok(nada.avisos.some((a) => /sin fuente de vuelos/.test(a)));
});

test("lo ya medido no se vuelve a pedir", async () => {
  const rutas = rutasDeTraslados();
  const primera = await medirTraslados(BASES, ENTENDIDO_DE_BASES, { rutas });
  const pedidos = rutas.pedidos.length;
  const otra = await medirTraslados(BASES, ENTENDIDO_DE_BASES, { rutas }, { yaMedidos: primera.medidos });
  assert.equal(rutas.pedidos.length, pedidos);
  assert.deepEqual(otra.traslados, primera.traslados);
  // Una base sola no tiene traslados: no se pide nada.
  const una = await medirTraslados(BASES.slice(0, 1), ENTENDIDO_DE_BASES, { rutas });
  assert.deepEqual([una.traslados, rutas.pedidos.length], [[], pedidos]);
});

test("el ferri, de la página del de moverse: lo que tarda y cuesta para el grupo; sin página, no se sabe", async () => {
  const m = await medirTraslados(BASES, ENTENDIDO_DE_BASES, {});
  const pagina = "https://ferries.example.org/tarifas";
  const moverse: Pick<EntregaDeMoverse, "between_bases"> = {
    between_bases: [
      {
        from_base: "b2",
        to_base: "b3",
        mode: "ferry",
        minutes: 50,
        prices: [{ for: "adult", ages: null, amount: 12, currency: "EUR", source: pagina, seen: "2027-01-09" }],
        source: pagina,
        seen: "2027-01-09",
      },
      // Uno sin página de verdad no cuenta.
      {
        from_base: "b1",
        to_base: "b2",
        mode: "ferry",
        minutes: 20,
        prices: "unknown",
        source: "no",
        seen: "2027-01-09",
      },
    ],
  };
  const con = conLosFerris(m.traslados, moverse, { adultos: 2, ninos: [] }, "EUR");
  assert.deepEqual(modo(con[1], "ferry"), {
    modo: "ferry",
    minutos: 50,
    coste: { importe: 24, moneda: "EUR" },
    origen: { fuente: "ferries.example.org", visto: "2027-01-09", enlace: pagina },
  });
  assert.equal(modo(con[0], "ferry").origen, null);
  assert.deepEqual(conLosFerris(m.traslados, null, { adultos: 2, ninos: [] }, "EUR"), m.traslados);
  const v = viajeDeBasesInventado();
  v.porBases!.traslados = con;
  assert.deepEqual(
    pegasDeLasBases(v).filter((p) => p.donde.includes(".modos")),
    [],
  );
});

const material = (o: Partial<MaterialDeRuta> = {}): MaterialDeRuta => ({
  viaje: ENTENDIDO_DE_BASES,
  noches: 7,
  lugares: LUGARES_DE_BASES,
  traslados: [],
  ...o,
});

test("la puerta 3, con los traslados de verdad: lo que no cabe en medio día es un rojo; lo que no se sabe, no", () => {
  const e = entregaDeRutaDeBases();
  const medidos = [
    { de: "b1", a: "b2", minutos: MEDIO_DIA_DE_TRASLADO + 60, modo: "car" as const, refs: ["t1"] },
    { de: "b2", a: "b3", minutos: null, modo: null, refs: [] },
  ];
  const rojos = puertaRuta(e, material({ medidos })).rojos;
  assert.equal(rojos.length, 1, JSON.stringify(rojos));
  assert.match(rojos[0].que, /de b1 a b2 tarda 300 minutos.*medio día son 240: no cabe/);
  // Lo que cabe, o no se sabe, pasa.
  medidos[0].minutos = MEDIO_DIA_DE_TRASLADO;
  assert.equal(puertaRuta(e, material({ medidos })).verde, true);
});

test("la puerta 3 mira lo que cita la ruta: de esas dos bases, con sus minutos y en lo que dice su fuente", () => {
  const vistos = [
    { ref: "t1", minutes: 70, by: "car" },
    { ref: "t2", minutes: 150, by: "transit" },
  ];
  const medidos = [
    { de: "b1", a: "b2", minutos: 70, modo: "car" as const, refs: ["t1", "t2"] },
    { de: "b2", a: "b3", minutos: 80, modo: "car" as const, refs: ["t3"] },
  ];
  const e = entregaDeRutaDeBases();
  e.transfers[0] = { from: "b1", to: "b2", minutes: 70, by: "car", source: "t1" };
  assert.equal(puertaRuta(e, material({ traslados: vistos, medidos })).verde, true);
  // Si su material traía ese traslado, «unknown» es un rojo; el de otro par que no vio, no.
  const sinCopiar = entregaDeRutaDeBases();
  assert.match(
    puertaRuta(sinCopiar, material({ traslados: vistos, medidos }))
      .rojos.map((r) => r.que)
      .join(" "),
    /su material trae traslados/,
  );
  // Un traslado de otras bases, o en otra cosa que su fuente.
  e.transfers[1] = { from: "b2", to: "b3", minutes: 150, by: "transit", source: "t2" };
  assert.match(puertaRuta(e, material({ traslados: vistos, medidos })).rojos[0].que, /es de otras bases/);
  e.transfers[1] = { from: "b2", to: "b3", minutes: "unknown", by: "car", source: "unknown" };
  e.transfers[0] = { from: "b1", to: "b2", minutes: 70, by: "bus", source: "t1" };
  assert.match(puertaRuta(e, material({ traslados: vistos, medidos })).rojos[0].que, /no va en lo que dice su fuente/);
});

/** Las fuentes del caso de tres bases: las inventadas, con sus sitios y las de los traslados que se den. */
function fuentesDeBases(extra: Partial<Fuentes>): () => Fuentes {
  return () => ({ ...fuentesInventadas(), sitios: async () => SITIOS_DE_BASES, transporte: undefined, ...extra });
}

/** Lleva una investigación hasta que pare o acabe, con cada asiento de mentira trabajando. */
async function investiga(
  run: string,
  fuentes: () => Fuentes,
  estropea: (asiento: string, entrega: Objeto, puesto: string) => void,
): Promise<{ estado: Estado; lanzados: string[] }> {
  const lanzados: string[] = [];
  const hechos: string[] = [];
  let estado = await sigue(run, fuentes());
  for (let i = 0; i < 30 && estado.esperan.length + (estado.porDetras ?? []).length > 0; i++) {
    const todos = [...estado.esperan, ...(estado.porDetras ?? [])].filter((id) => !hechos.includes(id));
    if (todos.length === 0) break;
    for (const id of todos) trabaja(run, id, (asiento, entrega) => estropea(asiento, entrega, id));
    hechos.push(...todos);
    lanzados.push(...todos.filter((id) => /^ruta-/.test(id)));
    estado = await sigue(run, fuentes());
  }
  return { estado, lanzados };
}

test("si un traslado no cabe en medio día, la ruta vuelve con los tiempos medidos, y se guardan", async () => {
  // Desde el puerto, la carretera es lenta: cinco minutos por kilómetro, y pasa de medio día. Sin vuelos.
  const rutas = rutasDeTraslados({ coche: (de) => (de.lon < 21.2 ? 5 : 1), transporte: 10 });
  const run = runNuevo(ENTENDIDO_DE_BASES);
  try {
    const { estado, lanzados } = await investiga(run, fuentesDeBases({ rutas }), (asiento, entrega, puesto) => {
      if (asiento !== "route-planner") return;
      for (const k of Object.keys(entrega)) delete entrega[k];
      Object.assign(entrega, entregaDeRutaDeBases());
      // En su segunda vuelta, con los tiempos delante, se queda en dos bases: la sierra y el lago, con su traslado.
      if (puesto === "ruta-v2") {
        const vistos = leerJson(join(run, "puestos", "ruta-v2", "in", "transfers.json")) as unknown as Objeto[];
        assert.ok(vistos.length > 0 && vistos.some((t) => t.minutes > MEDIO_DIA_DE_TRASLADO));
        assert.deepEqual(vistos[0].from, { name: "Puerto Inventado", anchors: ["Q101", "Q103"] });
        entrega.bases = entrega.bases.slice(1);
        entrega.bases[0].nights = 5;
        entrega.bases[0].zones.push({ ...entrega.bases[0].zones[0], id: "z5", anchors: ["Q201"], near: ["Q201"] });
        entrega.transfers = entrega.transfers.slice(1);
        entrega.entry.base = "b2";
      }
    });
    assert.deepEqual(lanzados, ["ruta-v1", "ruta-v2"]);
    const primera = leerJson(join(run, "ruta-v1.puertas.json"));
    assert.equal(primera.verde, false);
    assert.ok(primera.rojos.some((r: Objeto) => /de b1 a b2 tarda \d+ minutos.*no cabe/.test(r.que)));
    // Lo medido queda en el run: los tres traslados que se midieron, cada uno con sus cuatro modos.
    const guardado = leerJson(join(run, TRASLADOS));
    assert.equal(guardado.puesto, "ruta-v2");
    assert.equal(Object.keys(guardado.medidos).length, 3);
    assert.equal(leerJson(join(run, "ruta-v2.puertas.json")).verde, true);
    // Y ya no se para tras la ruta (15.6): sigue por los pasos de varias bases.
    assert.notEqual(estado.parado?.en, "route");
    // Los traslados de la ruta aceptada, para el 15.6, con lo medido.
    const ruta = leerJson(join(run, "ruta.json")) as never;
    const deLaRuta = trasladosDeLaRuta(run, ruta, ENTENDIDO_DE_BASES.dates.check_in);
    assert.equal(deLaRuta.length, 1);
    assert.ok(modo(deLaRuta[0], "car").minutos! > 0);
    // Lo pedido a la fuente de rutas, contado en el run.
    assert.equal(guardado.pedidos.rutas, rutas.pedidos.length);
  } finally {
    rmSync(run, { recursive: true, force: true });
  }
});

test("un traslado que cabe pasa a la primera, y uno del que no se sabe nada no para la ruta", async () => {
  const run = runNuevo(ENTENDIDO_DE_BASES);
  try {
    const conRutas = await investiga(run, fuentesDeBases({ rutas: rutasDeTraslados() }), (asiento, entrega) => {
      if (asiento !== "route-planner") return;
      for (const k of Object.keys(entrega)) delete entrega[k];
      Object.assign(entrega, entregaDeRutaDeBases());
    });
    assert.deepEqual(conRutas.lanzados, ["ruta-v1"]);
  } finally {
    rmSync(run, { recursive: true, force: true });
  }
  const otro = runNuevo(ENTENDIDO_DE_BASES);
  try {
    const sinNada = await investiga(otro, fuentesDeBases({}), (asiento, entrega) => {
      if (asiento !== "route-planner") return;
      for (const k of Object.keys(entrega)) delete entrega[k];
      Object.assign(entrega, entregaDeRutaDeBases());
    });
    assert.deepEqual(sinNada.lanzados, ["ruta-v1"]);
    assert.ok(sinNada.estado.avisos.some((a) => /no se sabe lo que tarda de ninguna manera/.test(a)));
  } finally {
    rmSync(otro, { recursive: true, force: true });
  }
});

test("un viaje de una base no cambia: no se mide nada ni se pide nada de más a ninguna fuente", async () => {
  const rutas = rutasDeTraslados();
  const vuelos = vuelosDeTraslados();
  const run = runNuevo();
  try {
    const { lanzados } = await investiga(
      run,
      () => ({ ...fuentesInventadas(), rutas, transporte: vuelos }),
      () => {},
    );
    assert.ok(lanzados.includes("ruta-v1"));
    assert.equal(existsSync(join(run, TRASLADOS)), false);
    assert.equal(readFileSync(join(run, "puestos", "ruta-v1", "in", "transfers.json"), "utf8"), "[]");
    // Ningún camino suelto, ni un vuelo de solo ida.
    assert.equal(rutas.pedidos.filter((p) => p.como === "camino").length, 0);
    assert.equal(vuelos.pedidos.filter((p) => p.t?.vuelta === null).length, 0);
    assert.equal(await medirLosTrasladosDeLaRuta(run, ENTENDIDO_DE_BASES, LUGARES_DE_BASES, { rutas, vuelos }), null);
  } finally {
    rmSync(run, { recursive: true, force: true });
  }
});
