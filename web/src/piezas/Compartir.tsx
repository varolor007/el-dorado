"use client";

// Compartir tu viaje (11.5), al pie de tu viaje: crear el enlace, copiarlo, saber hasta cuándo vale y quitarlo. El
// enlace se ve una sola vez, al crearlo: la casa solo guarda su huella. Quien lo abre solo mira.

import { useState } from "react";
import { enlaceDe } from "../lib/compartir.ts";
import { useTuEnlace } from "../lib/usarCompartir.ts";
import { diaCorto } from "../lib/formato.ts";
import type { Textos } from "../lib/textos.ts";

export function Compartir({ t, idioma, viaje }: { t: Textos; idioma: string; viaje: string }) {
  const x = t.compartir;
  const { enlace, haciendo, fallo, crear, quitar } = useTuEnlace(viaje);
  const [copiado, setCopiado] = useState(false);
  if (enlace === undefined && fallo === null) return null;
  const dia = (iso: string): string => diaCorto(iso.slice(0, 10), idioma);
  const completo =
    enlace?.secret !== undefined && typeof window !== "undefined"
      ? enlaceDe(window.location.origin, enlace.secret)
      : null;
  const copiar = async (): Promise<void> => {
    if (completo === null) return;
    try {
      await navigator.clipboard.writeText(completo);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      // Sin portapapeles, el enlace sigue a la vista para copiarlo a mano.
    }
  };
  return (
    <section className="grupo compartir" aria-label={x.titulo}>
      <div className="grupo__cab">
        <span className="rotulo">{x.titulo}</span>
      </div>
      <p className="suave">{x.texto}</p>
      {completo !== null && enlace && (
        <div className="compartir__enlace">
          <input
            className="compartir__caja"
            readOnly
            value={completo}
            aria-label={x.etiqueta}
            onFocus={(e) => e.currentTarget.select()}
          />
          <button type="button" className="boton" onClick={() => void copiar()}>
            {copiado ? x.copiado : x.copiar}
          </button>
          <span className="dato">
            {x.soloAhora} {x.hasta(dia(enlace.expires))}
          </span>
        </div>
      )}
      {completo === null && enlace && <p className="dato">{x.tienes(dia(enlace.created), dia(enlace.expires))}</p>}
      {enlace === null && <p className="dato">{x.ninguno}</p>}
      <div className="compartir__mandos">
        <button type="button" className="boton boton--hueco" disabled={haciendo} onClick={() => void crear()}>
          {enlace ? x.otro : x.crear}
        </button>
        {enlace && (
          <button
            type="button"
            className="boton boton--hueco"
            disabled={haciendo}
            title={x.quitarTexto}
            onClick={() => void quitar()}
          >
            {x.quitar}
          </button>
        )}
      </div>
      {enlace && <span className="dato">{x.otroTexto}</span>}
      {fallo !== null && (
        <p className="aviso" role="alert">
          {x.fallo(fallo)}
        </p>
      )}
    </section>
  );
}
