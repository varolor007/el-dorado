"use client";

// Compartir un viaje (11.5), lo que usa el navegador: tu enlace, leído de la casa, crearlo y quitarlo; y abrir el de
// otro con el secreto que va detrás de «#». Lo que no usa el navegador, en `compartir.ts`.

import { useCallback, useEffect, useState } from "react";
import { alAbrirDe, secretoDe, type AlAbrir, type TuEnlace } from "./compartir.ts";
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

/** Abre el viaje compartido del enlace con el que se llegó: lo que va detrás de «#». */
export function useViajeCompartido(): AlAbrir {
  const [visto, setVisto] = useState<AlAbrir>({ como: "llegando" });
  // Otro enlace abierto en la misma pestaña solo cambia lo de detrás de «#»: se vuelve a abrir con el suyo.
  const [fragmento, setFragmento] = useState<string | null>(null);
  useEffect(() => {
    const mira = (): void => setFragmento(window.location.hash);
    mira();
    window.addEventListener("hashchange", mira);
    return () => window.removeEventListener("hashchange", mira);
  }, []);
  useEffect(() => {
    if (fragmento === null) return;
    const secreto = secretoDe(fragmento);
    if (secreto === null) return setVisto({ como: "no_vale" });
    setVisto({ como: "llegando" });
    let vivo = true;
    void pideALaCasa("POST", "compartido", { secret: secreto }).then((r) => {
      if (vivo) setVisto(alAbrirDe(r.estado, r.cuerpo));
    });
    return () => {
      vivo = false;
    };
  }, [fragmento]);
  return visto;
}
