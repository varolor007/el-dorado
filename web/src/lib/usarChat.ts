"use client";

// Los ganchos del chat con el conductor (16.4): lo que tienes delante, que cada pantalla dice; si el chat está abierto,
// que se recuerda; lo hablado, que se pide otra vez mientras el conductor trabaja; y el aviso a la pantalla de detrás
// cuando una acción cambia tu viaje. Lo que no es de React, en `chat.ts`.

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { pideALaCasa } from "./cuenta.ts";
import {
  cambiaElViaje,
  hechasQueCambian,
  loHabladoQueVale,
  loQueMandas,
  rutaDeLoHablado,
  type ClaveDePantalla,
  type LoHablado,
  type LoQueTienesDelante,
  type LoTuyoAlPulsar,
} from "./chat.ts";

/** Un almacén pequeño para toda la web: quien lo cambia avisa a todos los que lo miran. */
function almacen<T>(inicial: T) {
  let valor = inicial;
  const oyentes = new Set<() => void>();
  return {
    lee: (): T => valor,
    pon: (nuevo: T): void => {
      valor = nuevo;
      for (const avisa of oyentes) avisa();
    },
    oye: (avisa: () => void): (() => void) => {
      oyentes.add(avisa);
      return () => oyentes.delete(avisa);
    },
  };
}

const delante = almacen<LoQueTienesDelante | null>(null);

/** Lo que dice cada pantalla de lo que tienes delante, mientras se ve. */
export function usePantalla(trip: string | null | undefined, at: ClaveDePantalla, ref: string | null = null): void {
  useEffect(() => {
    const esta = { trip: trip ?? null, at, ref };
    delante.pon(esta);
    return () => {
      if (delante.lee() === esta) delante.pon(null);
    };
  }, [trip, at, ref]);
}

/** Lo que tienes delante, como lo dijo la última pantalla; null si ninguna lo ha dicho. */
export function useDelante(): LoQueTienesDelante | null {
  return useSyncExternalStore(delante.oye, delante.lee, () => null);
}

// Cuando una acción del chat cambia tu viaje, la pantalla de detrás se pone al día: cuenta las veces.
const cambios = almacen(0);

/** Las veces que el chat ha cambiado tu viaje: la pantalla que lo enseña lo pide otra vez al cambiar. */
export function useCambiosDelChat(): number {
  return useSyncExternalStore(cambios.oye, cambios.lee, () => 0);
}

const ABIERTO = "eldorado:chat-abierto";

/** Si el chat está abierto: recogido de partida, y se recuerda si lo dejaste abierto. */
export function useAbierto(): [boolean, (abierto: boolean) => void] {
  const [abierto, setAbierto] = useState(false);
  useEffect(() => {
    try {
      setAbierto(window.localStorage.getItem(ABIERTO) === "1");
    } catch {
      // Sin almacén, recogido.
    }
  }, []);
  const pon = useCallback((a: boolean) => {
    setAbierto(a);
    try {
      window.localStorage.setItem(ABIERTO, a ? "1" : "0");
    } catch {
      // Sin almacén, solo mientras dure la página.
    }
  }, []);
  return [abierto, pon];
}

/** Cada cuánto se pide otra vez lo hablado mientras el conductor trabaja. */
const CADA_MS = 2500;
/** Tras mandar o pulsar, las veces que se pide aunque la casa aún no diga que trabaja. */
const DE_GRACIA = 4;

export type FalloDelChat = { clave: string; al: "mandar" | "pulsar" };

export type ElChat = {
  /** `undefined` mientras llega; null si no se pudo leer. */
  hablado: LoHablado | null | undefined;
  /** Si el conductor está trabajando, o acabas de mandarle algo. */
  trabajando: boolean;
  /** Desde cuándo, en milisegundos de la época, si se sabe. */
  desde: number | null;
  mandando: boolean;
  /** Lo que falló al mandar o al pulsar, por la clave de la casa, y en cuál de los dos. */
  fallo: FalloDelChat | null;
  decir: (said: string, delante: LoQueTienesDelante | null) => Promise<boolean>;
  pulsar: (boton: string, mas?: LoTuyoAlPulsar) => Promise<false | { ref: string | null }>;
};

/**
 * Lo hablado de un viaje (o sin viaje, con null), pedido a la casa. `trip` undefined: no se pide nada (sin cuenta o
 * sin IA). Se pide al abrir el chat y, mientras el conductor trabaja, cada pocos segundos hasta que acaba.
 */
export function useLoHablado(trip: string | null | undefined, abierto: boolean): ElChat {
  const [hablado, setHablado] = useState<LoHablado | null | undefined>(undefined);
  const [mandando, setMandando] = useState(false);
  const [fallo, setFallo] = useState<FalloDelChat | null>(null);
  const [desde, setDesde] = useState<number | null>(null);
  const [despierta, setDespierta] = useState(0);
  const gracia = useRef(0);
  const trabaja = useRef(false);
  const vistas = useRef<Set<string> | null>(null);

  useEffect(() => {
    setHablado(undefined);
    setFallo(null);
    vistas.current = null;
    gracia.current = 0;
    trabaja.current = false;
  }, [trip]);

  useEffect(() => {
    if (trip === undefined || (!abierto && gracia.current === 0 && !trabaja.current)) return;
    let vivo = true;
    let reloj: ReturnType<typeof setTimeout> | undefined;
    const leer = async (): Promise<void> => {
      const r = await pideALaCasa("GET", rutaDeLoHablado(trip));
      if (!vivo) return;
      const h = r.estado === 200 ? loHabladoQueVale(r.cuerpo) : null;
      if (h === null) {
        gracia.current = 0;
        trabaja.current = false;
        return setHablado((antes) => antes ?? null);
      }
      // Una acción hecha que no estaba la vez anterior, y que cambia tu viaje: la pantalla de detrás se pone al día.
      const hechas = hechasQueCambian(h);
      if (vistas.current !== null && hechas.some((x) => !vistas.current?.has(x))) cambios.pon(cambios.lee() + 1);
      vistas.current = new Set(hechas);
      if (h.working) gracia.current = 0;
      else if (gracia.current > 0) gracia.current -= 1;
      trabaja.current = h.working || gracia.current > 0;
      if (h.working) {
        const tuyo = [...h.messages].reverse().find((m) => m.who === "you");
        const cuando = tuyo === undefined ? NaN : Date.parse(tuyo.at);
        setDesde((ya) => ya ?? (Number.isNaN(cuando) ? Date.now() : cuando));
      } else if (!trabaja.current) setDesde(null);
      setHablado(h);
    };
    const vuelta = async (): Promise<void> => {
      await leer();
      if (vivo && trabaja.current) reloj = setTimeout(() => void vuelta(), CADA_MS);
    };
    void vuelta();
    return () => {
      vivo = false;
      if (reloj !== undefined) clearTimeout(reloj);
    };
  }, [trip, abierto, despierta]);

  const empieza = (): void => {
    gracia.current = DE_GRACIA;
    trabaja.current = true;
    setDesde(Date.now());
    setDespierta((n) => n + 1);
  };

  const decir = async (said: string, aqui: LoQueTienesDelante | null): Promise<boolean> => {
    const cuerpo = loQueMandas(said, aqui);
    if (cuerpo.said === "" || trip === undefined) return false;
    setMandando(true);
    setFallo(null);
    const r = await pideALaCasa("POST", "chat", cuerpo);
    setMandando(false);
    if (r.estado !== 202) {
      setFallo({ clave: typeof r.cuerpo.error === "string" ? r.cuerpo.error : "other", al: "mandar" });
      return false;
    }
    empieza();
    return true;
  };

  /**
   * Tu botón: false si no se hizo; si se hizo, el número de lo que abrió, si es una consulta suelta (17.1), para ir a
   * verla.
   */
  const pulsar = async (boton: string, mas?: LoTuyoAlPulsar): Promise<false | { ref: string | null }> => {
    setFallo(null);
    // La web no pone techo hoy: lo que se gasta lo limita cada uno en su cuenta (16.1). Lo que es tuyo decir (para
    // cuántos es el precio de tu vuelo, o el sitio que eliges para un motor suelto) va con tu botón.
    const r = await pideALaCasa("POST", `chat/botones/${encodeURIComponent(boton)}`, { ceiling: null, ...mas });
    if (r.estado !== 202) {
      setFallo({ clave: typeof r.cuerpo.error === "string" ? r.cuerpo.error : "other", al: "pulsar" });
      setDespierta((n) => n + 1);
      return false;
    }
    // Lo hecho con tu botón no vuelve a lo hablado: la casa contesta con su clave (`{ key, response }`), y si cambia
    // tu viaje, la pantalla de detrás y tus viajes se ponen al día.
    if (typeof r.cuerpo.key !== "string" || cambiaElViaje(r.cuerpo.key)) cambios.pon(cambios.lee() + 1);
    empieza();
    const hecha = r.cuerpo.response as { check?: unknown } | null | undefined;
    const n = hecha?.check;
    return { ref: typeof n === "number" && Number.isInteger(n) && n > 0 ? String(n) : null };
  };

  const trabajando = (hablado?.working ?? false) || (mandando ? false : gracia.current > 0);
  return { hablado, trabajando, desde, mandando, fallo, decir, pulsar };
}
