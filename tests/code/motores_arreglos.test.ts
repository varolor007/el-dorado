// Los arreglos de la casa de los motores sueltos, tras la revisión del bloque 17. Con el caso inventado, fuentes
// inventadas y asientos de mentira: sin gastar. Cada prueba reproduce un hallazgo de los adversarios.
//
// Lo que se mira: el techo con varias tandas a la vez (se cuenta lo que llevan los que trabajan y se corta al llegar);
// lo que no arrancó por el techo no se queda como una llamada de cero ni da la consulta por lista; lo que se lanza a la
// vez se espera entero aunque uno falle; y lo que suele costar una llamada solo sale de llamadas enteras.

import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { MOTORES } from "../../agent/data/acciones.ts";
import { VARIABLE_DE_LOS_LANZAMIENTOS } from "../../agent/data/pasos.ts";
import { errorDeUnCortado, type Gasto, type Lanzador } from "../../agent/launcher/asiento.ts";
import { darElAdelante } from "../../agent/launcher/casa.ts";
import { gastoPorLlamada } from "../../agent/launcher/gasto.ts";
import { guardarJson } from "../../agent/launcher/mesa.ts";
import { carpetaDeUnaConsulta, llevarConsulta, type MotorSuelto, type Paso } from "../../agent/launcher/motor.ts";
import { montarPuesto } from "../../agent/launcher/puesto.ts";
import { acaboSinEntregar, apuntarTrabajo, gastoDe, trabajosDe } from "../../agent/launcher/trabajos.ts";
import { fuentesInventadas, GASTO, lanzadorDeMentira } from "../cases/inventado/asientos.ts";

const DESDE = new Date("2027-01-01T00:00:00Z").getTime();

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
