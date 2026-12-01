// Las pruebas de dónde dormir por base (15.4), con el caso inventado de tres bases y una fuente de mentira que
// apunta cada llamada: una búsqueda por base con sus fechas y sus zonas, una base sin nada, la puerta 4 de una base en
// rojo, quién se mira de cerca con sus dos topes (con tres bases y con seis o más), la nota de la zona con las
// paradas de cada base, y que un viaje de una base no cambia en nada, ni en una llamada a la fuente.

import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { MIRADOS_EN_EL_VIAJE, MIRADOS_POR_BASE } from "../../agent/data/bases.ts";
import {
  CANDIDATOS_QUE_BASTAN,
  ESCALERA_DE_MINIMOS,
  ESCALERA_DE_RADIO,
  FINALISTAS,
  MUCHOS_SIN_PRECIO,
  RADIO_MAXIMO,
} from "../../agent/data/cribas.ts";
import {
  buscarPorBase,
  busquedaDelViaje,
  DORMIR_POR_BASE,
  dormirPorBase,
  MIRADOS_POR_BASE_DEL_RUN,
  prepararLosMirados,
  rojosDeLasPuertas,
  rojosSinCama,
} from "../../agent/launcher/dormir_por_base.ts";
import { estanciaDe } from "../../agent/launcher/investigar.ts";
import { masDias, nochesEntre, type PorBases } from "../../agent/output/viaje.ts";
import { imprescindiblesDeLaFuente } from "../../agent/scripts/alojamiento.ts";
import { basesDeLaRuta } from "../../agent/scripts/bases.ts";
import { buscarDondeHaya, type Busqueda } from "../../agent/scripts/busqueda_alojamiento.ts";
import { cribar, type Candidato } from "../../agent/scripts/cribas.ts";
import {
  cribarPorBase,
  juntarLasBusquedas,
  losDosDeLaBase,
  losMirados,
  type BusquedaDeUnaBase,
} from "../../agent/scripts/dormir_por_base.ts";
import { completo, valor } from "../../agent/scripts/finalistas.ts";
import type { Ruta } from "../../agent/scripts/formas.ts";
import { resolverZonas } from "../../agent/scripts/ruta.ts";
import { enLineaRecta, type Punto } from "../../agent/tools/distancias.ts";
import type { Alojamiento, FuenteAlojamiento, Precio } from "../../agent/tools/fuentes/tipos.ts";
import { JPEG } from "../cases/inventado/asientos.ts";
import { ENTENDIDO_DE_BASES, rutaDeBases, SITIOS_DE_BASES, VISTO_DE_BASES } from "../cases/inventado/bases.ts";
import { detalleDe, fuenteInventada, OPINIONES } from "../cases/inventado/inventado.ts";
import { ENTENDIDO, entregaDeRuta, LUGARES } from "../cases/inventado/investigacion.ts";

const FOTOS = { traer: async () => JPEG, segura: () => true, encoger: async (b: Uint8Array) => b };

/** Una fuente que apunta cada llamada, en su orden, con lo que se le pidió. */
function apuntada(f: FuenteAlojamiento): { fuente: FuenteAlojamiento; llamadas: string[] } {
  const llamadas: string[] = [];
  return {
    llamadas,
    fuente: {
      nombre: f.nombre,
      async lista(e, m) {
        llamadas.push(`lista ${e.lat},${e.lon} r${e.radio} ${e.entrada}>${e.salida} ${JSON.stringify(m)}`);
        return f.lista(e, m);
      },
      async precios(ids, e) {
        llamadas.push(`precios ${ids.join(",")} ${e.entrada}>${e.salida}`);
        return f.precios(ids, e);
      },
      async detalle(id) {
        llamadas.push(`detalle ${id}`);
        return f.detalle(id);
      },
      async opiniones(id, n) {
        llamadas.push(`opiniones ${id} ${n}`);
        return f.opiniones(id, n);
      },
    },
  };
}

type Mentira = { vacia?: string; fechasMal?: string; compartido?: boolean };

/**
 * La fuente de mentira de las tres bases: cuatro alojamientos junto al centro de cada zona de la ruta, del más barato
 * (y peor nota) al más caro (y mejor nota). Puede dejar una base sin nada, dar a una base precios de otras fechas, o
 * tener un alojamiento que sale en todas.
 */
function fuenteDeBases(o: Mentira = {}): FuenteAlojamiento {
  const ruta = rutaDeBases();
  const todos: { a: Alojamiento; base: string; noche: number }[] = [];
  for (const z of ruta.zonas)
    for (let k = 1; k <= 4; k++)
      todos.push({
        a: {
          fuente: "inventada",
          visto: VISTO_DE_BASES,
          id: `${z.id}-h${k}`,
          nombre: `Hotel ${k} de ${z.name} Inventado`,
          lat: z.centre.lat + 0.001 * k,
          lon: z.centre.lon,
          nota: 8.4 + 0.2 * k,
          opiniones: 200 + 50 * k,
          estrellas: 4,
          tipo: "hotel",
        },
        base: z.base,
        noche: 45 + 15 * k,
      });
  if (o.compartido)
    todos.push({
      a: { ...todos[0].a, id: "compartido", nombre: "Hotel de Todas Partes Inventado", nota: 9.5, opiniones: 900 },
      base: "*",
      noche: 50,
    });
  return {
    nombre: "inventada",
    async lista(e) {
      return todos
        .filter((x) => x.base === "*" || (x.base !== o.vacia && enLineaRecta(x.a, e) <= e.radio))
        .map((x) => ({ ...x.a }));
    },
    async precios(ids, e) {
      return ids.flatMap((id): Precio[] => {
        const x = todos.find((y) => y.a.id === id);
        if (x === undefined) return [];
        const entrada = x.base === o.fechasMal ? masDias(e.entrada, 1) : e.entrada;
        return [
          {
            fuente: "inventada",
            visto: VISTO_DE_BASES,
            id,
            total: x.noche * nochesEntre(e.entrada, e.salida),
            tasasAparte: 0,
            moneda: e.moneda,
            habitacion: "Doble",
            idHabitacion: "h1",
            regimen: null,
            cancelable: true,
            entrada,
            salida: e.salida,
            adultos: e.adultos,
            habitaciones: e.habitaciones,
            vendedor: "inventada",
            enlace: null,
          },
        ];
      });
    },
    async detalle(id) {
      return detalleDe(id);
    },
    async opiniones() {
      return OPINIONES.map((x) => ({ ...x }));
    },
  };
}

const ruta = (): Ruta => rutaDeBases();
const bases = (): PorBases => basesDeLaRuta(ruta(), ENTENDIDO_DE_BASES.dates.check_in);
const nuevoRun = (): string => mkdtempSync(join(tmpdir(), "el-dorado-dormir-"));
const zonaDe = (id: string): string => id.split("-")[0];

test("una búsqueda por base: con las fechas y las zonas de esa base, y su puerta 4 en verde", async () => {
  const pb = bases();
  const { fuente, llamadas } = apuntada(fuenteDeBases());
  const hechas = await buscarPorBase(ENTENDIDO_DE_BASES, ruta(), pb, { alojamiento: fuente });
  assert.deepEqual(
    hechas.map((b) => [b.base, b.nombre, b.entrada, b.salida, b.zonas]),
    pb.bases.map((b) => [b.id, b.nombre, b.entrada, b.salida, b.zonas]),
  );
  for (const [i, h] of hechas.entries()) {
    const base = pb.bases[i];
    assert.equal(h.puerta.verde, true, JSON.stringify(h.puerta.rojos));
    assert.equal(h.busqueda.estancia.entrada, base.entrada);
    assert.equal(h.busqueda.estancia.salida, base.salida);
    assert.ok(h.busqueda.finalistas.length > 0 && h.busqueda.finalistas.length <= FINALISTAS);
    for (const f of h.busqueda.finalistas) {
      assert.ok(base.zonas.includes(zonaDe(f.alojamiento.id)), `${f.alojamiento.id} no es de ${base.id}`);
      assert.equal(f.precio.entrada, base.entrada);
      assert.equal(f.precio.salida, base.salida);
    }
  }
  // Cada llamada a la fuente lleva las fechas de una base, y las tres bases buscan.
  const fechas = new Set(
    llamadas
      .filter((l) => !l.startsWith("detalle") && !l.startsWith("opiniones"))
      .map((l) => /\d{4}-\d{2}-\d{2}>\d{4}-\d{2}-\d{2}/.exec(l)?.[0]),
  );
  assert.deepEqual([...fechas].sort(), pb.bases.map((b) => `${b.entrada}>${b.salida}`).sort());
  assert.deepEqual(rojosDeLasPuertas(hechas), []);
  assert.deepEqual(rojosSinCama(hechas), []);
});

test("el paso guarda lo de cada base en el run, y no vuelve a buscar si ya está", async () => {
  const run = nuevoRun();
  try {
    const { fuente, llamadas } = apuntada(fuenteDeBases());
    const dicho = await dormirPorBase(run, ENTENDIDO_DE_BASES, ruta(), bases(), { alojamiento: fuente });
    assert.deepEqual(dicho, { puerta: [], sinCama: [] });
    const guardado = JSON.parse(readFileSync(join(run, DORMIR_POR_BASE), "utf8")) as { bases: BusquedaDeUnaBase[] };
    assert.deepEqual(
      guardado.bases.map((b) => b.base),
      ["b1", "b2", "b3"],
    );
    const antes = llamadas.length;
    await dormirPorBase(run, ENTENDIDO_DE_BASES, ruta(), bases(), { alojamiento: fuente });
    assert.equal(llamadas.length, antes);
    // La búsqueda del viaje lleva los finalistas de todas las bases, en su orden, y sabe de qué base es cada uno.
    const { busqueda, deLaBase } = busquedaDelViaje(run, ENTENDIDO_DE_BASES);
    assert.deepEqual(
      busqueda.finalistas.map((f) => f.alojamiento.id),
      guardado.bases.flatMap((b) => b.busqueda.finalistas.map((f) => f.alojamiento.id)),
    );
    for (const b of guardado.bases)
      for (const f of b.busqueda.finalistas) assert.equal(deLaBase[f.alojamiento.id], b.base);
    assert.equal(busqueda.estancia.entrada, ENTENDIDO_DE_BASES.dates.check_in);
    assert.equal(busqueda.estancia.salida, ENTENDIDO_DE_BASES.dates.check_out);
  } finally {
    rmSync(run, { recursive: true, force: true });
  }
});

/** La fuente de las tres bases que deja de contestar en cuanto se le pide la lista de una base (por su entrada). */
function queFallaEn(entrada: string): FuenteAlojamiento {
  const f = fuenteDeBases();
  return {
    ...f,
    async lista(e, m) {
      if (e.entrada === entrada) throw new Error("la fuente no contesta");
      return f.lista(e, m);
    },
  };
}

test("si la fuente falla a mitad de las bases, al volver solo se busca en las que faltan", async () => {
  const run = nuevoRun();
  const limpio = nuevoRun();
  try {
    const [, , b3] = bases().bases;
    await assert.rejects(
      dormirPorBase(run, ENTENDIDO_DE_BASES, ruta(), bases(), { alojamiento: queFallaEn(b3.entrada) }),
      /no contesta/,
    );
    assert.equal(existsSync(join(run, DORMIR_POR_BASE)), false);
    const { fuente, llamadas } = apuntada(fuenteDeBases());
    const dicho = await dormirPorBase(run, ENTENDIDO_DE_BASES, ruta(), bases(), { alojamiento: fuente });
    assert.deepEqual(dicho, { puerta: [], sinCama: [] });
    // Solo la tercera base pide a la fuente: las dos de antes ya estaban guardadas.
    assert.ok(llamadas.length > 0);
    for (const l of llamadas.filter((x) => x.startsWith("lista") || x.startsWith("precios")))
      assert.ok(l.includes(`${b3.entrada}>${b3.salida}`), l);
    // Y lo guardado es lo mismo que sin fallo.
    await dormirPorBase(limpio, ENTENDIDO_DE_BASES, ruta(), bases(), { alojamiento: fuenteDeBases() });
    const leer = (r: string) => JSON.parse(readFileSync(join(r, DORMIR_POR_BASE), "utf8")) as { bases: unknown[] };
    assert.deepEqual(leer(run), leer(limpio));
  } finally {
    rmSync(run, { recursive: true, force: true });
    rmSync(limpio, { recursive: true, force: true });
  }
});

test("lo guardado a medias no vale con otras zonas: esa base y las de detrás se buscan otra vez", async () => {
  const run = nuevoRun();
  try {
    const [, , b3] = bases().bases;
    await assert.rejects(
      dormirPorBase(run, ENTENDIDO_DE_BASES, ruta(), bases(), { alojamiento: queFallaEn(b3.entrada) }),
    );
    // La ruta de ahora da a la primera base otra zona: lo guardado de ella ya no vale.
    const otras = bases();
    otras.bases[0].zonas = otras.bases[0].zonas.slice(0, 1);
    const { fuente, llamadas } = apuntada(fuenteDeBases());
    await dormirPorBase(run, ENTENDIDO_DE_BASES, ruta(), otras, { alojamiento: fuente });
    // Cada base quita lo que ya salía en las de antes: si cambia la primera, las de detrás se buscan con ella.
    for (const b of otras.bases)
      assert.ok(
        llamadas.some((l) => l.startsWith("lista") && l.includes(`${b.entrada}>${b.salida}`)),
        b.id,
      );
  } finally {
    rmSync(run, { recursive: true, force: true });
  }
});

test("una base sin ningún alojamiento se dice con su nombre, y las demás siguen con el suyo", async () => {
  const hechas = await buscarPorBase(ENTENDIDO_DE_BASES, ruta(), bases(), {
    alojamiento: fuenteDeBases({ vacia: "b2" }),
  });
  const sin = rojosSinCama(hechas);
  assert.equal(sin.length, 1);
  assert.equal(sin[0].donde, "alojamiento");
  assert.match(sin[0].que, /^Sierra Inventada: /);
  assert.match(sin[0].que, /no tiene ningún alojamiento/);
  assert.ok(hechas[0].busqueda.finalistas.length > 0 && hechas[2].busqueda.finalistas.length > 0);
  // Con una base sin cama el paso dice que se pare: no se monta un viaje con una base sin dormir.
  const run = nuevoRun();
  try {
    const dicho = await dormirPorBase(run, ENTENDIDO_DE_BASES, ruta(), bases(), {
      alojamiento: fuenteDeBases({ vacia: "b2" }),
    });
    assert.deepEqual(dicho.sinCama, sin);
  } finally {
    rmSync(run, { recursive: true, force: true });
  }
});

test("la puerta 4 de una base en rojo: se dice de qué base es, y las demás siguen en verde", async () => {
  const hechas = await buscarPorBase(ENTENDIDO_DE_BASES, ruta(), bases(), {
    alojamiento: fuenteDeBases({ fechasMal: "b3" }),
  });
  assert.equal(hechas[0].puerta.verde, true);
  assert.equal(hechas[1].puerta.verde, true);
  assert.equal(hechas[2].puerta.verde, false);
  const rojos = rojosDeLasPuertas(hechas);
  assert.ok(rojos.length > 0);
  for (const r of rojos) {
    assert.match(r.donde, /^b3: /);
    assert.match(r.que, /otras fechas/);
  }
});

test("un alojamiento que sale en dos bases va solo con la primera, y se dice", async () => {
  const hechas = await buscarPorBase(ENTENDIDO_DE_BASES, ruta(), bases(), {
    alojamiento: fuenteDeBases({ compartido: true }),
  });
  const conEl = hechas.filter((h) => h.busqueda.finalistas.some((f) => f.alojamiento.id === "compartido"));
  assert.deepEqual(
    conEl.map((h) => h.base),
    ["b1"],
  );
  assert.ok(hechas.slice(1).every((h) => h.avisos.some((a) => /base de antes/.test(a))));
  const { busqueda } = juntarLasBusquedas(hechas, estanciaDe(ENTENDIDO_DE_BASES));
  const ids = busqueda.finalistas.map((f) => f.alojamiento.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("quién se mira con tres bases: dos por base, el mejor por lo que cuesta y el más barato", async () => {
  const hechas = await buscarPorBase(ENTENDIDO_DE_BASES, ruta(), bases(), { alojamiento: fuenteDeBases() });
  const mirados = losMirados(hechas);
  assert.equal(mirados.length, 3 * MIRADOS_POR_BASE);
  // En el puerto el más barato no es el mejor por lo que cuesta: se miran los dos.
  assert.ok(mirados.some((m) => m.base === "b1" && m.motivo === "cheapest"));
  for (const h of hechas) {
    const suyos = mirados.filter((m) => m.base === h.base);
    const suelo = h.busqueda.minimos.nota - 0.5;
    const porValor = [...h.busqueda.finalistas].sort((x, y) => valor(y, suelo) - valor(x, suelo));
    const porPrecio = [...h.busqueda.finalistas].sort((x, y) => completo(x.precio) - completo(y.precio));
    assert.deepEqual(suyos[0], { base: h.base, alojamiento: porValor[0].alojamiento.id, motivo: "best_value" });
    // Si el más barato ya es el mejor por lo que cuesta, el segundo es el siguiente por lo que cuesta.
    const mismo = porPrecio[0] === porValor[0];
    assert.deepEqual(suyos[1], {
      base: h.base,
      alojamiento: (mismo ? porValor[1] : porPrecio[0]).alojamiento.id,
      motivo: mismo ? "best_value" : "cheapest",
    });
  }
});

test("si el más barato es también el mejor por lo que cuesta, el segundo es el siguiente por valor", async () => {
  const [b1] = await buscarPorBase(ENTENDIDO_DE_BASES, ruta(), bases(), { alojamiento: fuenteDeBases() });
  const b: Busqueda = structuredClone(b1.busqueda);
  // El más barato pasa a tener la mejor nota de todas: es también el mejor por lo que cuesta.
  const barato = [...b.finalistas].sort((x, y) => completo(x.precio) - completo(y.precio))[0];
  barato.alojamiento.nota = 9.9;
  const dos = losDosDeLaBase(b);
  assert.equal(dos.length, 2);
  assert.deepEqual(dos[0], { alojamiento: barato.alojamiento.id, motivo: "best_value" });
  assert.equal(dos[1].motivo, "best_value");
  assert.notEqual(dos[1].alojamiento, barato.alojamiento.id);
});

/** Seis bases (o las que se digan) con sus noches, hechas de las tres de verdad con otros nombres. */
async function variasBases(noches: number[]): Promise<BusquedaDeUnaBase[]> {
  const hechas = await buscarPorBase(ENTENDIDO_DE_BASES, ruta(), bases(), { alojamiento: fuenteDeBases() });
  return noches.map((n, i) => ({ ...structuredClone(hechas[i % hechas.length]), base: `x${i + 1}`, noches: n }));
}

test("quién se mira con seis bases: uno por base y lo que queda, a las de más noches, hasta diez", async () => {
  const seis = await variasBases([1, 3, 2, 2, 1, 4]);
  const mirados = losMirados(seis);
  assert.equal(mirados.length, MIRADOS_EN_EL_VIAJE);
  const cuantos = (b: string): number => mirados.filter((m) => m.base === b).length;
  // Las cuatro que sobran van a las de más noches: x6 (4), x2 (3), y de las de 2, x3 antes que x4.
  assert.deepEqual(
    seis.map((b) => cuantos(b.base)),
    [1, 2, 2, 2, 1, 2],
  );
  // El de cada base que solo tiene uno es el mejor por lo que cuesta.
  for (const b of ["x1", "x5"]) assert.equal(mirados.find((m) => m.base === b)?.motivo, "best_value");
  // En el orden de las bases.
  assert.deepEqual(
    [...new Set(mirados.map((m) => m.base))],
    seis.map((b) => b.base),
  );
});

test("con más bases que el tope, el mejor de las de más noches, y las demás sin mirar", async () => {
  const doce = await variasBases([1, 1, 2, 1, 1, 3, 1, 1, 1, 2, 1, 1]);
  const mirados = losMirados(doce);
  assert.equal(mirados.length, MIRADOS_EN_EL_VIAJE);
  assert.ok(mirados.every((m) => m.motivo === "best_value"));
  const sin = doce.map((b) => b.base).filter((b) => !mirados.some((m) => m.base === b));
  // Se quedan sin mirar las dos últimas de una noche.
  assert.deepEqual(sin, ["x11", "x12"]);
});

test("con cinco bases caben dos en cada una", async () => {
  const cinco = await variasBases([2, 2, 1, 1, 1]);
  assert.equal(losMirados(cinco).length, 5 * MIRADOS_POR_BASE);
});

/** Las paradas de cada base del caso inventado: los sitios del puerto, de la sierra y del lago. */
const PARADAS: Record<string, Punto[]> = {
  b1: SITIOS_DE_BASES.filter((s) => s.id.startsWith("Q1")).map((s) => s.punto),
  b2: SITIOS_DE_BASES.filter((s) => s.id.startsWith("Q2")).map((s) => s.punto),
  b3: SITIOS_DE_BASES.filter((s) => s.id.startsWith("Q3")).map((s) => s.punto),
};

test("la nota de la zona de cada alojamiento sale de las paradas de su base, no de las de todo el viaje", async () => {
  const hechas = await buscarPorBase(ENTENDIDO_DE_BASES, ruta(), bases(), { alojamiento: fuenteDeBases() });
  const porBase = hechas.map((h) => ({
    base: h.base,
    candidatos: h.busqueda.finalistas.map((ficha): Candidato => ({ ficha, mirado: null })),
  }));
  const ctx = { gustos: ENTENDIDO_DE_BASES.tastes, caminos: null };
  const cribados = cribarPorBase(porBase, PARADAS, ctx);
  const todas = Object.values(PARADAS).flat();
  for (const [i, c] of cribados.entries()) {
    assert.equal(c.base, porBase[i].base);
    assert.deepEqual(c.cribados, cribar(porBase[i].candidatos, { ...ctx, paradas: PARADAS[c.base] }));
    const conTodas = cribar(porBase[i].candidatos, { ...ctx, paradas: todas });
    // Con las de su base, lo de cerca se anda y la zona puntúa; con las de todo el viaje, el resto queda lejos.
    for (const [j, x] of c.cribados.entries()) {
      assert.ok((x.nota.partes.zona ?? 0) > (conTodas[j].nota.partes.zona ?? 0), `${x.id}: la zona no sube`);
      assert.ok((x.minutos ?? Infinity) < (conTodas[j].minutos ?? Infinity));
    }
  }
  // Una base sin paradas: la zona no cuenta, y se dice.
  const [sinParadas] = cribarPorBase([porBase[0]], {}, ctx);
  assert.ok(sinParadas.cribados.every((x) => x.nota.partes.zona === null && x.nota.sinConfirmar.includes("zona")));
});

test("preparar los mirados: solo los del tope, cada uno con las fechas de su base", async () => {
  const run = nuevoRun();
  try {
    const pb = bases();
    await dormirPorBase(run, ENTENDIDO_DE_BASES, ruta(), pb, { alojamiento: fuenteDeBases() });
    const p = await prepararLosMirados(run, ENTENDIDO_DE_BASES, { fotos: FOTOS });
    assert.equal(p.quienes.length, 3 * MIRADOS_POR_BASE);
    assert.deepEqual(p.quienes.map((q) => q.alojamiento).sort(), p.mirados.map((m) => m.alojamiento).sort());
    const { busqueda, deLaBase } = busquedaDelViaje(run, ENTENDIDO_DE_BASES);
    assert.equal(p.sinMirar.length, busqueda.finalistas.length - p.quienes.length);
    assert.ok(p.avisos.some((a) => /sin mirar/.test(a)));
    for (const [i, f] of busqueda.finalistas.entries()) {
      const puesto = p.puestos.find((x) => x.id === `a${i + 1}-p1`);
      if (!p.mirados.some((m) => m.alojamiento === f.alojamiento.id)) {
        assert.equal(puesto, undefined);
        continue;
      }
      assert.ok(puesto !== undefined);
      const hoja = JSON.parse(readFileSync(join(puesto.carpeta, "in", "sheet.json"), "utf8"));
      const base = pb.bases.find((b) => b.id === deLaBase[f.alojamiento.id])!;
      assert.equal(hoja.stay.check_in, base.entrada);
      assert.equal(hoja.stay.check_out, base.salida);
    }
    assert.ok(existsSync(join(run, "mirar.json")));
    const guardados = JSON.parse(readFileSync(join(run, MIRADOS_POR_BASE_DEL_RUN), "utf8"));
    assert.deepEqual(guardados, { mirados: p.mirados, sinMirar: p.sinMirar });
  } finally {
    rmSync(run, { recursive: true, force: true });
  }
});

/** La ruta de una sola base del caso inventado de siempre. */
function rutaDeUnaBase(): Ruta {
  const entrega = entregaDeRuta();
  return { entrega, zonas: resolverZonas(entrega, LUGARES) };
}

test("un viaje de una base no cambia en nada: la misma búsqueda y ni una llamada de más a la fuente", async () => {
  const r = rutaDeUnaBase();
  const pb = basesDeLaRuta(r, ENTENDIDO.dates.check_in);
  assert.equal(pb.bases.length, 1);
  // Lo de hoy: `buscar` de la investigación, con sus zonas, su estancia y su escalera.
  const hoy = apuntada(fuenteInventada());
  const deHoy = await buscarDondeHaya(
    hoy.fuente,
    estanciaDe(ENTENDIDO),
    r.zonas.map((z) => ({ id: z.id, nombre: z.label, lat: z.centre.lat, lon: z.centre.lon, radio: z.radius_m })),
    {
      minimos: ESCALERA_DE_MINIMOS,
      bastan: CANDIDATOS_QUE_BASTAN,
      radios: ESCALERA_DE_RADIO,
      radioMaximo: RADIO_MAXIMO,
      muchosSinPrecio: MUCHOS_SIN_PRECIO,
    },
    { finalistas: FINALISTAS, imprescindibles: imprescindiblesDeLaFuente(ENTENDIDO.tastes), tope: null },
  );
  const porBase = apuntada(fuenteInventada());
  const [una] = await buscarPorBase(ENTENDIDO, r, pb, { alojamiento: porBase.fuente });
  assert.deepEqual(porBase.llamadas, hoy.llamadas);
  assert.deepEqual(una.busqueda, deHoy);
  assert.deepEqual(una.avisos, []);
  // Juntar una sola base es su búsqueda tal cual, y se mira a todos sus finalistas, como hoy.
  assert.equal(juntarLasBusquedas([una], estanciaDe(ENTENDIDO)).busqueda, una.busqueda);
  assert.equal(losMirados([una]).length <= MIRADOS_POR_BASE, true);
  const run = nuevoRun();
  try {
    await dormirPorBase(run, ENTENDIDO, r, pb, { alojamiento: fuenteInventada() });
    const p = await prepararLosMirados(run, ENTENDIDO, { fotos: FOTOS });
    assert.equal(p.quienes.length, deHoy.finalistas.length);
    assert.deepEqual(p.sinMirar, []);
    assert.equal(existsSync(join(run, MIRADOS_POR_BASE_DEL_RUN)), false);
  } finally {
    rmSync(run, { recursive: true, force: true });
  }
});
