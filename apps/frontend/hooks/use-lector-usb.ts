"use client";

import { useEffect, useRef } from "react";

/** Un lector escribe cada carácter a pocos ms del anterior; una persona, no. */
const MAX_PAUSA_MS = 60;
const MIN_LARGO = 6;

const esEditable = (el: EventTarget | null) =>
  el instanceof HTMLElement &&
  (el.isContentEditable || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement ||
    (el instanceof HTMLInputElement && !["button", "checkbox", "radio", "submit", "reset", "file"].includes(el.type)));

/**
 * Lector de códigos de barras USB o Bluetooth (los que funcionan como un
 * teclado: escriben el código muy rápido y terminan con Enter o Tab).
 * Captura el código aunque no haya ningún campo seleccionado; si el foco está
 * en un campo de texto, no hace nada y el campo lo recibe como siempre.
 *
 * `enDialogo`: false (por defecto) ignora la lectura mientras haya una
 * ventana abierta encima; true es para usarlo dentro de esa ventana.
 */
export function useLectorUsb(onCodigo: (codigo: string) => void, { enDialogo = false } = {}) {
  const onCodigoRef = useRef(onCodigo);
  useEffect(() => {
    onCodigoRef.current = onCodigo;
  });

  useEffect(() => {
    let buffer = "";
    let ultimo = 0;

    const tecla = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey || esEditable(e.target)) return;
      const hayDialogo = !!document.querySelector('[role="dialog"]');
      if (hayDialogo !== enDialogo) return;

      const ahora = e.timeStamp;
      if (ahora - ultimo > MAX_PAUSA_MS) buffer = "";
      ultimo = ahora;

      if (e.key === "Enter" || e.key === "Tab") {
        if (buffer.length >= MIN_LARGO) {
          // Que el Enter del lector no "pulse" el botón que tenga el foco.
          e.preventDefault();
          e.stopPropagation();
          onCodigoRef.current(buffer);
        }
        buffer = "";
      } else if (e.key.length === 1) {
        buffer += e.key;
      }
    };

    window.addEventListener("keydown", tecla, true);
    return () => window.removeEventListener("keydown", tecla, true);
  }, [enDialogo]);
}
