// Los motores sueltos construidos (17.1), por su clave: lo que usan la puerta, el gasto de la cuenta y el paso de una
// consulta al viaje que empieza. La forma común, con su receta, en `motor.ts`; cada motor, en su archivo.
//
// Los vuelos no son un motor (3.7). El del alojamiento (17.3) y el de las actividades (17.4) tienen su fila en
// `MOTORES` (`agent/data/acciones.ts`), con su carpeta, su pantalla y su tope, y están por construir: entran aquí con
// una línea cada uno cuando su sesión los haga.

import type { ClaveDeMotor } from "../data/acciones.ts";
import type { MotorSuelto } from "./motor.ts";
import { MOTOR_DE_LOS_REQUISITOS } from "./requisitos.ts";
import { MOTOR_DE_LAS_ACTIVIDADES } from "./actividades.ts";

export const MOTORES_SUELTOS: Readonly<Partial<Record<ClaveDeMotor, MotorSuelto<never>>>> = {
  requirements: MOTOR_DE_LOS_REQUISITOS as unknown as MotorSuelto<never>,
  // lodging: el del alojamiento (17.3), por construir.
  activities: MOTOR_DE_LAS_ACTIVIDADES as unknown as MotorSuelto<never>,
};

/** Los construidos, en el orden de `MOTORES`. */
export const construidos = (): MotorSuelto<never>[] =>
  Object.values(MOTORES_SUELTOS).filter((m): m is MotorSuelto<never> => m !== undefined);

/** Un motor construido, por su clave; null si no lo está. */
export const motorSuelto = (clave: string): MotorSuelto<never> | null =>
  (MOTORES_SUELTOS as Record<string, MotorSuelto<never> | undefined>)[clave] ?? null;
