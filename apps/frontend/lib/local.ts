/**
 * App de celular sin internet (apps/movil). Con NEXT_PUBLIC_MODO_LOCAL=1 el
 * frontend no llama a un servidor: usa la API que corre dentro de la app
 * (/local/api.js), con su base de datos en el propio celular.
 */
export const MODO_LOCAL = process.env.NEXT_PUBLIC_MODO_LOCAL === "1";

type Conteo = Record<string, number>;

export interface TiendaLocal {
  fetch: (ruta: string, init?: RequestInit) => Promise<Response>;
  socket: {
    connected: boolean;
    on: (e: string, f: (p: unknown) => void) => unknown;
    off: (e: string, f: (p: unknown) => void) => unknown;
  };
  respaldo: {
    estaVacia: () => Promise<boolean>;
    guardar: () => Promise<Conteo>;
    importar: (r: unknown) => Promise<void>;
    traerDeSupabase: (url: string, clave: string, progreso: (t: string) => void) => Promise<Conteo>;
  };
}

declare global {
  interface Window {
    __tiendaLocal?: Promise<TiendaLocal>;
  }
}

/** La API local, cuando /local/api.js terminó de cargar e iniciar la base. */
export function tiendaLocal(): Promise<TiendaLocal> {
  if (window.__tiendaLocal) return window.__tiendaLocal;
  return new Promise((res, rej) =>
    window.addEventListener("tienda-local", () => window.__tiendaLocal!.then(res, rej), { once: true }),
  );
}

/** Total de filas importadas, para mostrarlo al usuario. */
export const resumenConteo = (c: Conteo) =>
  `${c.productos ?? 0} productos, ${c.ventas ?? 0} ventas y ${c.compras ?? 0} compras`;
