// Los motores sueltos construidos (17.1), por su clave: lo que usan la puerta, el gasto de la cuenta y el paso de una
// consulta al viaje que empieza. La forma común, con su receta, en `motor.ts`; cada motor, en su archivo.
//
// Los vuelos no son un motor (3.7). El del alojamiento (17.3) y el de las actividades (17.4) tienen su fila en
// `MOTORES` (`agent/data/acciones.ts`), con su carpeta, su pantalla y su tope, y están por construir: entran aquí con
// una línea cada uno cuando su sesión los haga.

import type { ClaveDeMotor } from "../data/acciones.ts";
import { buscarParaLaConsulta, MOTOR_DEL_ALOJAMIENTO } from "./alojamiento_suelto.ts";
import type { Fuentes } from "./investigar.ts";
import type { MotorSuelto } from "./motor.ts";
import { MOTOR_DE_LOS_REQUISITOS } from "./requisitos.ts";

export const MOTORES_SUELTOS: Readonly<Partial<Record<ClaveDeMotor, MotorSuelto<never>>>> = {
  requirements: MOTOR_DE_LOS_REQUISITOS as unknown as MotorSuelto<never>,
  lodging: MOTOR_DEL_ALOJAMIENTO as unknown as MotorSuelto<never>,
  // activities: el de las actividades (17.4), por construir.
};

/** Los construidos, en el orden de `MOTORES`. */
export const construidos = (): MotorSuelto<never>[] =>
  Object.values(MOTORES_SUELTOS).filter((m): m is MotorSuelto<never> => m !== undefined);

/** Un motor construido, por su clave; null si no lo está. */
export const motorSuelto = (clave: string): MotorSuelto<never> | null =>
  (MOTORES_SUELTOS as Record<string, MotorSuelto<never> | undefined>)[clave] ?? null;

/**
 * Lo que un motor hace con las fuentes de la casa antes de lanzar a nadie (17.3): el del alojamiento, buscar, que es
 * código y no gasta IA, pero habla con las fuentes y tarda. La forma común (`MotorSuelto`) no tiene dónde ponerlo, y
 * su paso desde el disco no puede esperar a una fuente: lo llama la puerta antes de llevar la consulta.
 */
export const ANTES_DE_LLEVAR: Readonly<Partial<Record<ClaveDeMotor, (carpeta: string, f: Fuentes) => Promise<void>>>> =
  {
    lodging: buscarParaLaConsulta,
  };
