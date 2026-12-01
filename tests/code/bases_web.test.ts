// La web de varias bases (15.8), sin navegador: los días repartidos base a base, el alojamiento de cada base en cada
// manera, el traslado de cada día con su modo más rápido (o «no se sabe», sin inventarlo), las cuentas por base con lo
// que no se sabe aparte, que un viaje de una base sale igual que antes, que la web solo lee las bases por
// `web/src/lib/bases.ts` y que sus textos están en los dos idiomas. Con el caso inventado: sin internet y sin gastar.

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { fechasDe, repartir } from "../../agent/scripts/ritmo.ts";
import { cierraEnElViaje } from "../../agent/scripts/capa_entradas.ts";
import { viajeDeBasesInventado } from "../cases/inventado/bases.ts";
import { viajeInventado } from "../cases/inventado/viaje.ts";
import {
  alojamientosPorBase,
  baseDelAlojamiento,
  baseDelDia,
  camaDelDia,
  cuentasPorBase,
  esDeVariasBases,
  loQueQuitaElTraslado,
  modoMasRapido,
  porBasesDe,
  repartirPorBases,
  trasladoDelDia,
  trasladosDeLaManera,
} from "../../web/src/lib/bases.ts";
import { IDIOMAS, TEXTOS } from "../../web/src/lib/textos.ts";
import { PALANCAS_DE_LLEGAR_Y_VOLVER } from "../../agent/scripts/llegar_y_volver.ts";

const manera = (v: ReturnType<typeof viajeDeBasesInventado>, id: string) => v.maneras.find((m) => m.id === id)!;

test("un viaje de una base se reparte igual que antes: desde donde duermes, con las mismas cuentas", () => {
  const v = viajeInventado();
  assert.equal(esDeVariasBases(v), false);
  const cama = v.alojamientos.find((a) => a.id === v.maneras[0].alojamiento)!;
  for (const ritmo of ["calm", "normal", "full"] as const) {
    const cambios = { quitadas: [v.paradas[0].id], anadidas: [], fijadas: { [v.paradas[1].id]: 0 } };
    const antes = repartir(
      v.paradas,
      fechasDe(v.entrada, v.salida),
      ritmo,
      cama.punto,
      cambios,
      v.caminos,
      cierraEnElViaje(v),
    );
    assert.deepEqual(
      repartirPorBases(v, ritmo, () => cama.punto, cambios),
      { ...antes, noSeMueven: {} },
    );
  }
  // Sin cama, desde el destino, como antes.
  const sinCama = repartir(v.paradas, fechasDe(v.entrada, v.salida), "normal", v.destino.punto, {}, v.caminos, {});
  assert.deepEqual(
    repartirPorBases(v, "normal", () => null),
    { ...sinCama, noSeMueven: {} },
  );
});

test("con varias bases, cada día va con su base, en el orden del viaje, y cada sitio con la base de su día", () => {
  const v = viajeDeBasesInventado();
  assert.equal(esDeVariasBases(v), true);
  const { bases } = porBasesDe(v);
  const camas = alojamientosPorBase(v, manera(v, "best_value"));
  const r = repartirPorBases(v, "normal", (b) => camas.find((c) => c.base.id === b)?.alojamiento?.punto ?? null);
  assert.deepEqual(
    r.dias.map((d) => d.fecha),
    bases.flatMap((b) => b.dias),
  );
  // Ningún sitio sale dos veces, y todos están en un día o fuera con su porqué.
  const puestas = r.dias.flatMap((d) => d.paradas);
  assert.equal(new Set(puestas).size, puestas.length);
  assert.equal(puestas.length + r.fuera.length, v.paradas.length);
  for (const id of r.fuera) assert.ok(r.porQue[id] !== undefined, id);
  // Cada sitio cae en un día de la base del día en que lo puso la casa.
  for (const d of r.dias)
    for (const id of d.paradas) {
      const deLaCasa = v.dias.find((x) => x.paradas.includes(id))!;
      assert.equal(baseDelDia(bases, d.fecha), baseDelDia(bases, deLaCasa.fecha), id);
    }
  // Con tres bases ya no se quedan seis de nueve fuera por estar lejos de un solo alojamiento.
  assert.ok(puestas.length >= 7, `solo ${puestas.length} puestas`);
});

test("lo que mueves a un día de otra base lejos de ella se queda en la suya, y se dice; lo que quitas, fuera", () => {
  const v = viajeDeBasesInventado();
  const { bases } = porBasesDe(v);
  const fechas = bases.flatMap((b) => b.dias);
  const alLago = fechas.indexOf(bases[2].dias[1]);
  // El muelle, del puerto, a un día del lago: desde el lago no se llega en un día. No se pierde: se queda en el puerto.
  const r = repartirPorBases(v, "normal", () => null, { quitadas: ["Q102"], fijadas: { Q101: alLago } });
  assert.equal(r.dias[alLago].paradas.includes("Q101"), false);
  assert.deepEqual(r.noSeMueven, { Q101: fechas[alLago] });
  const donde = r.dias.find((d) => d.paradas.includes("Q101"))!;
  assert.equal(baseDelDia(bases, donde.fecha), "b1");
  assert.ok(r.fuera.includes("Q102"));
  assert.equal(r.porQue.Q102, "removed");
});

test("cada manera tiene su alojamiento en cada base, y cada día duerme en el de su base", () => {
  const v = viajeDeBasesInventado();
  const m = manera(v, "different");
  assert.deepEqual(
    alojamientosPorBase(v, m).map((c) => [c.base.id, c.alojamiento?.id]),
    [
      ["b1", "a-b1-2"],
      ["b2", "a-b2-1"],
      ["b3", "a-b3-2"],
    ],
  );
  const { bases } = porBasesDe(v);
  assert.equal(camaDelDia(v, m, bases[1].dias[0])?.id, "a-b2-1");
  assert.equal(camaDelDia(v, m, bases[2].dias.at(-1)!)?.id, "a-b3-2");
  // La base de un alojamiento: la que le da una manera.
  assert.equal(baseDelAlojamiento(v, "a-b2-2")?.id, "b2");
  assert.equal(baseDelAlojamiento(v, "no-existe"), null);
  // Uno que no está en ninguna manera, a la base que tiene más cerca.
  const suelto = { ...v.alojamientos[0], id: "suelto", punto: { lat: 11.6, lon: 22.0 } };
  const conSuelto = { ...v, alojamientos: [...v.alojamientos, suelto] };
  assert.equal(baseDelAlojamiento(conSuelto, "suelto")?.id, "b3");
});

test("el día del traslado dice de dónde a dónde y lo más rápido que se sabe; lo que no se sabe no se inventa", () => {
  const v = viajeDeBasesInventado();
  const { bases, traslados } = porBasesDe(v);
  assert.equal(trasladoDelDia(v, bases[0].dias[0]), null);
  const primero = trasladoDelDia(v, bases[1].dias[0])!;
  assert.equal(primero.de.id, "b1");
  assert.equal(primero.a.id, "b2");
  assert.equal(modoMasRapido(primero.traslado)?.modo, "car");
  // El ferri sin fuente no gana a nada: no se sabe lo que tarda.
  assert.equal(modoMasRapido(traslados[1])?.modo, "car");
  assert.equal(modoMasRapido({ ...traslados[1], modos: traslados[1].modos.filter((m) => m.modo === "ferry") }), null);
  assert.equal(modoMasRapido({ ...traslados[1], modos: [] }), null);
});

test("las cuentas por base suman lo que se sabe, y lo que no se sabe va aparte y sin sumar", () => {
  const v = viajeDeBasesInventado();
  for (const m of v.maneras) {
    const c = cuentasPorBase(v, m);
    assert.equal(c.total, m.total, m.id);
    assert.deepEqual(
      c.partes.map((p) => (p.que === "dormir" ? p.base.id : p.que)),
      ["b1", "b2", "b3", "llegar", "traslados", "volver"],
    );
    const sabido = c.partes.reduce((s, p) => s + (p.total ?? 0), 0);
    assert.equal(Math.round(sabido * 100) / 100, c.total);
  }
  // La distinta no sabe cómo va en el segundo traslado: suma el primero (60), y el segundo no suma y se dice cuál.
  const distinta = cuentasPorBase(v, manera(v, "different"));
  assert.deepEqual(distinta.noSeSabe, []);
  assert.equal(distinta.partes.find((p) => p.que === "traslados")?.total, 60);
  assert.deepEqual(
    distinta.sinSumar.map((x) => x.traslado.id),
    ["b2>b3"],
  );
  assert.deepEqual(cuentasPorBase(v, manera(v, "cheapest")).noSeSabe, []);
  assert.deepEqual(cuentasPorBase(v, manera(v, "cheapest")).sinSumar, []);
  assert.deepEqual(
    trasladosDeLaManera(v, manera(v, "different")).map((x) => x.modo?.modo ?? null),
    ["car", null],
  );
});

test("la web lee las bases solo por web/src/lib/bases.ts, nunca `porBases` a mano", () => {
  const raiz = resolve(import.meta.dirname, "../../web/src");
  const archivos = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? archivos(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : [],
    );
  for (const f of archivos(raiz)) {
    if (f.endsWith(join("lib", "bases.ts"))) continue;
    assert.doesNotMatch(readFileSync(f, "utf8"), /\.porBases\b/, f);
  }
});

test("los textos de las bases, en los dos idiomas y sin rayas largas, puntos medios ni puntos suspensivos", () => {
  const claves = Object.keys(TEXTOS.en.bases).sort();
  for (const idioma of IDIOMAS) {
    const b = TEXTOS[idioma].bases;
    assert.deepEqual(Object.keys(b).sort(), claves, idioma);
    const frases = [
      b.cuantas(3),
      b.noches(2),
      b.deA("10 abr", "13 abr"),
      b.enElMapa("Sitio", b.noches(3)),
      b.traslado("A", "B"),
      b.diaDeTraslado(4, null),
      b.diaDeTraslado(4, "1 h 15 min"),
      b.masRapido(b.modo.car, "1 h"),
      b.sinSaber,
      b.unModo(b.modo.ferry, null, null),
      b.unModo(b.modo.car, "1 h", "60 €"),
      b.lineaRecta,
      b.enLaBase("Sitio"),
      b.unoPorBase(3),
      b.total(7),
      b.titulo("La barata"),
      b.dormirEn("Sitio", b.noches(2)),
      b.noSeSabe([b.parte.traslados]),
      b.vaEn(null),
      ...Object.values(b.modo),
      ...Object.values(b.parte),
    ];
    for (const f of frases) assert.doesNotMatch(f, new RegExp("[\\u2014\\u00b7\\u2026]"), f);
    for (const modo of ["car", "transit", "flight", "ferry"]) assert.ok(b.modo[modo], `${idioma}: ${modo}`);
  }
});

test("el día del traslado dice lo que se pierde: lo que tarda el traslado si se sabe, y medio día si no", () => {
  const v = viajeDeBasesInventado();
  const { traslados } = porBasesDe(v);
  // Lo que se le quita al día es lo que dice la casa (75 minutos), no medio día.
  assert.equal(loQueQuitaElTraslado(v, traslados[0]), 75);
  const sinLoDeLaCasa = { ...v, porBases: { ...v.porBases!, deLaCasa: undefined } };
  assert.equal(loQueQuitaElTraslado(sinLoDeLaCasa, traslados[0]), null);
  const conMedioDia = {
    ...v,
    porBases: { ...v.porBases!, deLaCasa: { ...v.porBases!.deLaCasa!, minutos: { "b1>b2": null } } },
  };
  assert.equal(loQueQuitaElTraslado(conMedioDia, traslados[0]), null);
  for (const idioma of IDIOMAS) {
    const b = TEXTOS[idioma].bases;
    assert.match(b.diaDeTraslado(4, null), idioma === "en" ? /half a day/ : /medio día/);
    assert.doesNotMatch(b.diaDeTraslado(4, "1 h 15 min"), idioma === "en" ? /half a day/ : /medio día/);
    assert.match(b.diaDeTraslado(4, "1 h 15 min"), /1 h 15 min/);
  }
});

test("el ferri se llama igual en toda la web, en cada idioma", () => {
  for (const idioma of IDIOMAS) {
    const t = TEXTOS[idioma];
    assert.ok(
      t.bases.modo.ferry.toLowerCase().endsWith(t.alli.modo.ferry.toLowerCase()),
      `${idioma}: ${t.alli.modo.ferry} y ${t.bases.modo.ferry}`,
    );
  }
});

test("Reservar dice lo que tarda un traslado como el resto de la web (2 h 20 min), no en minutos sueltos", () => {
  const codigo = readFileSync(resolve(import.meta.dirname, "../../web/src/piezas/Cerrar.tsx"), "utf8");
  const traslados = codigo.slice(codigo.indexOf("cierre.traslados ?? []).map"));
  assert.match(traslados.slice(0, 1200), /duracion\(x\.minutos\)/);
  assert.doesNotMatch(traslados.slice(0, 1200), /t\.alli\.minutos/);
});

test("las palancas de llegar y volver dicen aparte, en cada idioma, lo que no cuentan: lo escribe el código", () => {
  for (const idioma of IDIOMAS)
    for (const clase of PALANCAS_DE_LLEGAR_Y_VOLVER) {
      const dicho = TEXTOS[idioma].bases.palancaSinContar[clase];
      assert.ok(typeof dicho === "string" && dicho.length > 0, `${idioma}: ${clase}`);
      assert.doesNotMatch(dicho, new RegExp("[\\u2014\\u00b7\\u2026]"));
    }
  // Las demás palancas no llevan nada de más.
  assert.equal(TEXTOS.en.bases.palancaSinContar.other_lodging, undefined);
});

test("en el mapa, el rótulo de una base se lee sobre las chinchetas y su punto va pegado a él", () => {
  const css = readFileSync(resolve(import.meta.dirname, "../../web/src/app/globals.css"), "utf8");
  const regla = (sel: string): string => {
    const i = css.indexOf(`${sel} {`);
    return i < 0 ? "" : css.slice(i, css.indexOf("}", i));
  };
  // El rótulo lleva su fondo, para leerse aunque caiga encima de una parada.
  assert.match(regla(".pin-base"), /background: color-mix/);
  // El punto, a unos pocos píxeles del rótulo, no a un hueco donde caben las chinchetas.
  const hueco = /translate\(-50%, (\d+)px\)/.exec(regla(".pin-base::after"));
  assert.ok(hueco !== null && Number(hueco[1]) <= 8, regla(".pin-base::after"));
  // Con todos los días a la vista, la base va por encima de las paradas, en tu viaje y en uno compartido.
  for (const f of ["web/src/app/(panel)/plan/page.tsx", "web/src/piezas/ViajeCompartido.tsx"]) {
    const codigo = readFileSync(resolve(import.meta.dirname, "../..", f), "utf8");
    assert.match(codigo, /id: `base-\$\{b\.id\}`,\s*punto: b\.punto,\s*encima: ENCIMA_DE_LA_BASE\(/, f);
  }
});
