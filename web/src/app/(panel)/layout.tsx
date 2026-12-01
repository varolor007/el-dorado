import type { ReactNode } from "react";
import { Carril } from "../../piezas/Carril.tsx";
import { Chat } from "../../piezas/Chat.tsx";

// El panel: lo que hay por dentro. El carril a un lado y, en el resto, la parte en la que estés; y encima, en todas,
// el chat con el conductor (16.4).
export default function Panel({ children }: { children: ReactNode }) {
  return (
    <div className="panel">
      <Carril />
      <div className="panel__cuerpo">{children}</div>
      <Chat />
    </div>
  );
}
