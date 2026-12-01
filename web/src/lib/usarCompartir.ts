"use client";

// Compartir un viaje (11.5), lo que usa el navegador: tu enlace, leído de la casa, crearlo y quitarlo; y abrir el de
// otro con el secreto que va detrás de «#», que se quita de la dirección y se guarda en la memoria de la pestaña. Lo
// que no usa el navegador, en `compartir.ts`.

import { useCallback, useEffect, useState } from "react";
import { alAbrirDe, alLlegar, type AlAbrir, type TuEnlace } from "./compartir.ts";
import { pideALaCasa } from "./cuenta.ts";

/** Cómo está tu enlace: mientras se pide, el que hay (o ninguno), y si falló lo último que hiciste. */
export type EstadoDeTuEnlace = {
  enlace: TuEnlace | null | undefined;
  haciendo: boolean;
  fallo: string | null;
  crear: () => Promise<void>;
  quitar: () => Promise<void>;
};

/** Tu enlace de un viaje tuyo: lo lee de la casa, y deja crearlo (quita el de antes) y quitarlo. */
export function useTuEnlace(viaje: string | null): EstadoDeTuEnlace {
  const [enlace, setEnlace] = useState<TuEnlace | null | undefined>(undefined);
  const [haciendo, setHaciendo] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  useEffect(() => {
    setEnlace(undefined);
    setFallo(null);
    if (viaje === null) return;
    let vivo = true;
    void pideALaCasa("GET", `viajes/${viaje}/compartir`).then((r) => {
      if (!vivo) return;
      if (r.estado === 200) setEnlace((r.cuerpo.link as TuEnlace | null) ?? null);
      else setFallo(typeof r.cuerpo.error === "string" ? r.cuerpo.error : "house");
    });
    return () => {
      vivo = false;
    };
  }, [viaje]);
  const hacer = useCallback(
    async (metodo: "POST" | "DELETE"): Promise<void> => {
      if (viaje === null) return;
      setHaciendo(true);
      setFallo(null);
      const r = await pideALaCasa(metodo, `viajes/${viaje}/compartir`);
      setHaciendo(false);
      if (r.estado === 200 || r.estado === 201) setEnlace((r.cuerpo.link as TuEnlace | null) ?? null);
      else setFallo(typeof r.cuerpo.error === "string" ? r.cuerpo.error : "house");
    },
    [viaje],
  );
  return { enlace, haciendo, fallo, crear: () => hacer("POST"), quitar: () => hacer("DELETE") };
}

/** Dónde guarda la pestaña el secreto del enlace con el que llegó: en su memoria, no en el disco. */
const EN_LA_PESTANA = "eldorado.shared";

function deLaPestana(): string | null {
  try {
    return window.sessionStorage.getItem(EN_LA_PESTANA);
  } catch {
    return null;
  }
}

function guardarEnLaPestana(secreto: string): void {
  try {
    window.sessionStorage.setItem(EN_LA_PESTANA, secreto);
  } catch {
    // Sin la memoria de la pestaña, recargar ya no abre; el enlace, sí.
  }
}

/**
 * Abre el viaje compartido del enlace con el que se llegó: lo que va detrás de «#». Lo lee una vez, lo guarda en la
 * memoria de esta pestaña y lo quita de la dirección, para que no se quede en el historial del navegador; al recargar
 * la página, lo abre con el de la pestaña.
 */
export function useViajeCompartido(): AlAbrir {
  const [visto, setVisto] = useState<AlAbrir>({ como: "llegando" });
  // Otro enlace abierto en la misma pestaña solo cambia lo de detrás de «#»: se vuelve a abrir con el suyo.
  const [secreto, setSecreto] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    const mira = (): void => {
      const llega = alLlegar(window.location.hash, deLaPestana());
      if (llega.guardar !== null) guardarEnLaPestana(llega.guardar);
      if (llega.quitar)
        window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
      setSecreto(llega.secreto);
    };
    mira();
    window.addEventListener("hashchange", mira);
    return () => window.removeEventListener("hashchange", mira);
  }, []);
  useEffect(() => {
    if (secreto === undefined) return;
    if (secreto === null) return setVisto({ como: "no_vale" });
    setVisto({ como: "llegando" });
    let vivo = true;
    void pideALaCasa("POST", "compartido", { secret: secreto }).then((r) => {
      if (vivo) setVisto(alAbrirDe(r.estado, r.cuerpo));
    });
    return () => {
      vivo = false;
    };
  }, [secreto]);
  return visto;
}
