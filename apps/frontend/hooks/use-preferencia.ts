"use client";

import { useSyncExternalStore } from "react";

const EVENTO = "preferencia-cambiada";

function suscribir(cb: () => void) {
  window.addEventListener(EVENTO, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENTO, cb);
    window.removeEventListener("storage", cb);
  };
}

function leer(clave: string): string | null {
  try {
    return localStorage.getItem(clave);
  } catch {
    return null;
  }
}

/**
 * Preferencia de este navegador guardada en localStorage (p. ej. ver los
 * productos como lista o tarjetas). En el servidor devuelve el valor por
 * defecto, así la página sigue siendo estática.
 */
export function usePreferencia<T extends string>(
  clave: string,
  porDefecto: T,
  validos: readonly T[],
): [T, (v: T) => void] {
  const guardado = useSyncExternalStore(suscribir, () => leer(clave), () => null);
  const valor = validos.includes(guardado as T) ? (guardado as T) : porDefecto;
  const cambiar = (v: T) => {
    try {
      localStorage.setItem(clave, v);
    } catch {
      /* almacenamiento bloqueado: no se recuerda */
    }
    window.dispatchEvent(new Event(EVENTO));
  };
  return [valor, cambiar];
}
