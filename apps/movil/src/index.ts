/**
 * Punto de entrada de la API local (se carga desde /local/api.js). Deja en
 * window.__tiendaLocal una promesa con:
 *   fetch(ruta, init)  → Response, como la API en línea (/api/...)
 *   socket             → eventos en tiempo real (on/off)
 *   respaldo           → exportar / importar / traer de Supabase
 */
import "./entorno";
import "./nativo";
import "../.backend/common/bigint-json.js";
import { abrirBd } from "./db";
import { armarBackend } from "./app";
import { crearFetch } from "./router";
import { crearProcesador } from "./fotos";
import { socketLocal } from "./eventos";
import { guardarArchivo } from "./archivos";
import { estaVacia, exportar, importar, leerDeSupabase, type Respaldo } from "./respaldo";

async function iniciar() {
  const db = await abrirBd();
  const backend = await armarBackend(db);
  const fetchLocal = crearFetch(backend, crearProcesador(backend.prisma), () => db.syncToFs());
  // Pide al sistema que no borre los datos por falta de espacio.
  void navigator.storage?.persist?.();

  /**
   * Después de reemplazar los datos la app se recarga. Cerrar la base termina
   * de escribirla en IndexedDB; si no, la recarga puede cortar la escritura
   * y la base vuelve a abrir vacía.
   */
  const cerrarParaRecargar = async () => {
    await db.syncToFs();
    await db.close();
  };

  return {
    fetch: fetchLocal,
    socket: socketLocal,
    respaldo: {
      estaVacia: () => estaVacia(db),
      exportar: () => exportar(db),
      /** Exporta y abre "Compartir" (Android) o descarga (navegador). */
      guardar: async () => {
        const r = await exportar(db);
        const fecha = new Date().toLocaleString("sv-SE", { timeZone: "America/La_Paz" }).slice(0, 16).replace(/[ :]/g, "-");
        await guardarArchivo(`respaldo-tienda-${fecha}.json`, JSON.stringify(r));
        return Object.fromEntries(Object.entries(r.tablas).map(([t, f]) => [t, f.length]));
      },
      /** Reemplaza todos los datos; después hay que recargar la app. */
      importar: async (r: Respaldo) => {
        if (r?.formato !== "tienda-respaldo" || !r.tablas) throw new Error("El archivo no es un respaldo de la tienda.");
        await importar(db, r.tablas);
        await cerrarParaRecargar();
      },
      traerDeSupabase: async (url: string, clave: string, progreso: (t: string) => void) => {
        const tablas = await leerDeSupabase(db, url, clave, progreso);
        progreso("Guardando en el celular…");
        await importar(db, tablas);
        await cerrarParaRecargar();
        return Object.fromEntries(Object.entries(tablas).map(([t, f]) => [t, f.length]));
      },
    },
  };
}

export type TiendaLocal = Awaited<ReturnType<typeof iniciar>>;

const w = window as unknown as { __tiendaLocal?: Promise<TiendaLocal> };
w.__tiendaLocal = iniciar();
w.__tiendaLocal.catch((e) => console.error("No se pudo iniciar la base local", e));
window.dispatchEvent(new Event("tienda-local"));
