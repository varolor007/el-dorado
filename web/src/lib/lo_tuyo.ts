// El viaje con lo que eligió su dueño encima de la manera (8.2, 8.3 y 15.7): su otro alojamiento y su otro billete,
// sumados por el código de la casa (`conTuAlojamiento` y `conTuTransporte`). Es lo que ve el dueño en su viaje y lo
// que ve quien abre su enlace (11.5): las mismas cuentas en los dos sitios. Sin navegador, para que se pruebe sola.

import type { Compartido } from "../../../agent/output/compartido.ts";
import type { Manera, Viaje } from "../../../agent/output/viaje.ts";
import { conTuAlojamiento } from "../../../agent/scripts/alojamiento.ts";
import { conTuTransporte } from "../../../agent/scripts/otro_transporte.ts";

/**
 * El viaje con la manera `manera` puesta con tu alojamiento y tu billete, y su total contado otra vez. Con varias
 * bases, tu alojamiento entra en la base que le toca y tu billete en su punta; las demás bases y la otra punta se
 * quedan como estaban. Lo que no se puede sumar (de otra moneda, o que ya no es del viaje) se queda como estaba. Un
 * viaje cerrado (`cerrado`) se enseña como se cerró.
 */
export function conLoTuyo(
  viaje: Viaje,
  manera: Manera["id"] | null | undefined,
  alojamiento: string | null | undefined,
  transporte: string | null | undefined,
  cerrado: boolean,
): Viaje {
  if (cerrado || (alojamiento == null && transporte == null)) return viaje;
  const intenta = (m: Manera, f: (m: Manera) => Manera): Manera => {
    try {
      return f(m);
    } catch {
      return m;
    }
  };
  const maneras = viaje.maneras.map((m) =>
    m.id !== manera
      ? m
      : intenta(
          intenta(m, (n) => conTuAlojamiento(viaje, n, alojamiento ?? null)),
          (n) => conTuTransporte(viaje, n, transporte ?? null),
        ),
  );
  return { ...viaje, maneras };
}

/**
 * Lo que ve quien abre el enlace de un viaje: el viaje con lo que eligió el dueño (su otro alojamiento y su otro
 * billete, contados como los cuenta él) y la manera elegida, que es la del cierre si está cerrado.
 */
export function vistaDelCompartido(c: Extract<Compartido, { listo: true }>): {
  viaje: Viaje;
  elegida: Manera | undefined;
} {
  const id = c.cerrado?.manera ?? c.elegido.manera ?? "best_value";
  const viaje = conLoTuyo(c.viaje, id, c.elegido.alojamiento, c.elegido.transporte, c.cerrado !== null);
  return { viaje, elegida: viaje.maneras.find((m) => m.id === id) ?? viaje.maneras[0] };
}
