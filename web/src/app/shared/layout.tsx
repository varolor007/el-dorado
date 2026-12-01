import type { Metadata } from "next";
import type { ReactNode } from "react";

// El viaje compartido (11.5), fuera del panel: sin carril, sin chat y sin tu cuenta. Ningún buscador lo indexa, y la
// página no dice de dónde viene a nadie: ni a las fotos ni a las teselas del mapa.
export const metadata: Metadata = {
  title: "El Dorado",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

export default function Compartido({ children }: { children: ReactNode }) {
  return children;
}
