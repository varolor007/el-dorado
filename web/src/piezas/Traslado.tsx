// El traslado de una base a la siguiente (15.8), como se enseña en tu viaje y en un viaje compartido (11.5): de qué
// base a cuál, lo más rápido que se sabe y cada modo medido, con lo que tarda, lo que cuesta si se sabe y su enlace.
// El Dorado no reserva ningún traslado: lo enseña con su enlace (el de Google Maps del coche y del transporte público,
// que arma la casa; el de la página del ferri; el de la búsqueda del vuelo). Lo que no se sabe se dice.

import type { ModoMedido, Traslado, Viaje } from "../../../agent/output/viaje.ts";
import { enlaceQueVale } from "../../../agent/tools/enlaces.ts";
import type { BaseDelViaje } from "../lib/bases.ts";
import { loQueQuitaElTraslado, modoMasRapido } from "../lib/bases.ts";
import { dinero, duracion } from "../lib/formato.ts";
import type { Textos } from "../lib/textos.ts";

type Comun = { t: Textos; idioma: string };

/** El enlace de un modo, si lo tiene y es una dirección segura; si no, ninguno. */
export const enlaceDelModo = (m: ModoMedido | null): string | null => {
  const e = m?.origen?.enlace ?? null;
  return e !== null && enlaceQueVale(e) ? e : null;
};

/** Un modo de ir de una base a otra, dicho con lo que se sabe: lo que tarda y lo que cuesta, o que no se sabe. */
export function modoDicho(t: Textos, idioma: string, m: ModoMedido): string {
  const dicho = t.bases.unModo(
    t.bases.modo[m.modo] ?? m.modo,
    m.minutos === null ? null : duracion(m.minutos),
    m.coste === null ? null : dinero(m.coste.importe, m.coste.moneda, idioma),
  );
  // La media de los días de alrededor, si la hay: dicha como cuenta, y no se suma (la cuenta la deja fuera).
  return m.coste !== null || m.media == null
    ? dicho
    : `${dicho}; ${t.bases.mediaDeAlrededor(dinero(m.media.importe, m.media.moneda, idioma))}`;
}

/** El enlace de un modo, para mirarlo fuera: abre en otra pestaña y no dice de dónde vienes. */
export function MirarElModo({ t, m }: { t: Textos; m: ModoMedido | null }) {
  const href = enlaceDelModo(m);
  if (href === null) return null;
  return (
    <a className="enlace traslado__enlace" href={href} target="_blank" rel="noreferrer">
      {t.bases.mirarlo}
    </a>
  );
}

/**
 * El traslado de un día: lo que le quita al día, de qué base a cuál, lo más rápido que se sabe con lo que tarda (o
 * que no se sabe) y cada modo medido, con su enlace. Lo que no se sabe se dice; no se inventa.
 */
export function ElTraslado({
  t,
  idioma,
  viaje,
  traslado,
  de,
  a,
  dia,
}: Comun & { viaje: Viaje; traslado: Traslado; de: BaseDelViaje; a: BaseDelViaje; dia: number }) {
  const rapido = modoMasRapido(traslado);
  // Lo que se le quita al día, el mismo número con que la casa reparte: lo que tarda, o medio día si no se sabe.
  const quita = loQueQuitaElTraslado(viaje, traslado);
  return (
    <div className="traslado" role="note">
      <span className="rotulo">{t.bases.diaDeTraslado(dia, quita === null ? null : duracion(quita))}</span>
      <b className="traslado__de">{t.bases.traslado(de.nombre, a.nombre)}</b>
      <span className="dato">
        {rapido === null || rapido.minutos === null
          ? t.bases.sinSaber
          : t.bases.masRapido(t.bases.modo[rapido.modo] ?? rapido.modo, duracion(rapido.minutos))}
      </span>
      {traslado.modos.length > 0 && (
        <ul className="traslado__modos">
          {traslado.modos.map((m) => (
            <li key={m.modo} className="dato">
              {modoDicho(t, idioma, m)} <MirarElModo t={t} m={m} />
            </li>
          ))}
        </ul>
      )}
      <span className="credito">{t.bases.noSeReserva}</span>
    </div>
  );
}
