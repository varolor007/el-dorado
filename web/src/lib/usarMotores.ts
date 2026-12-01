"use client";

// Los motores sueltos en el navegador (17.1): pedir una consulta (tu botón), seguirla mientras trabaja y listar las
// tuyas. Lo puro (sus filas, la forma de una consulta, su dirección), en `motores.ts`.

import { useEffect, useState } from "react";
import type { ClaveDeMotor } from "../../../agent/data/acciones.ts";
import { pideALaCasa } from "./cuenta.ts";
import { consultaQueVale, type Consulta, type CosteDeUnMotor, type MotorDeLaWeb } from "./motores.ts";
import { useCambiosDelChat } from "./usarChat.ts";

const objeto = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

export type TusConsultas = {
  checks: Consulta[];
  each: Partial<Record<ClaveDeMotor, CosteDeUnMotor>>;
  running: boolean;
};

/** Tus consultas sueltas, de todos los motores: undefined mientras llegan; null si no se pueden leer. */
export function useTusConsultas(activo = true, otraVez = 0): TusConsultas | null | undefined {
  const [tuyas, setTuyas] = useState<TusConsultas | null | undefined>(undefined);
  const delChat = useCambiosDelChat();
  useEffect(() => {
    if (!activo) return;
    let vivo = true;
    void pideALaCasa("GET", "consultas").then((r) => {
      if (!vivo) return;
      if (r.estado !== 200 || !Array.isArray(r.cuerpo.checks)) return setTuyas(null);
      const each = objeto(r.cuerpo.each) ? (r.cuerpo.each as TusConsultas["each"]) : {};
      setTuyas({
        checks: r.cuerpo.checks.map(consultaQueVale).filter((c): c is Consulta => c !== null),
        each,
        running: r.cuerpo.running === true,
      });
    });
    return () => {
      vivo = false;
    };
  }, [activo, otraVez, delChat]);
  return tuyas;
}

/** Cada cuánto se pregunta por una consulta que trabaja. */
const CADA_MS = 4000;

/**
 * Una consulta tuya, por su número: se pregunta otra vez mientras trabaja. undefined mientras llega; null si no es
 * tuya o no está.
 */
export function useConsulta(motor: MotorDeLaWeb | null, n: number | null): Consulta | null | undefined {
  const [c, setC] = useState<Consulta | null | undefined>(undefined);
  useEffect(() => {
    setC(undefined);
    if (motor === null || n === null) return;
    let vivo = true;
    let reloj: ReturnType<typeof setTimeout> | undefined;
    const pide = async (): Promise<void> => {
      const r = await pideALaCasa("GET", `${motor.ruta}/${n}`);
      if (!vivo) return;
      // Si la casa no contesta un momento, se vuelve a preguntar; si dice que no está, no está.
      if (r.estado === 404) return setC(null);
      const dada = r.estado === 200 ? consultaQueVale(r.cuerpo.check) : undefined;
      if (dada !== undefined) setC(dada);
      if (dada === undefined || dada?.state === "working") reloj = setTimeout(() => void pide(), CADA_MS);
    };
    void pide();
    return () => {
      vivo = false;
      if (reloj !== undefined) clearTimeout(reloj);
    };
  }, [motor, n]);
  return c;
}

/** Pide una consulta: es tu botón. Su número, o la clave de por qué no. */
export async function pedirLaConsulta(
  motor: MotorDeLaWeb,
  pedido: Record<string, unknown>,
): Promise<{ n: number } | { fallo: string }> {
  // La web no pone techo: lo que se gasta lo limita cada uno en su cuenta (16.1).
  const r = await pideALaCasa("POST", motor.ruta, { ...pedido, ceiling: null });
  if (r.estado === 202 && typeof r.cuerpo.check === "number") return { n: r.cuerpo.check };
  return { fallo: typeof r.cuerpo.error === "string" ? r.cuerpo.error : "other" };
}
