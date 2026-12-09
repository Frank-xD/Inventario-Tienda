/**
 * En línea, la foto de un producto es una URL de la API (/api/productos/1/foto?v=…)
 * que el <img> descarga. En el celular no hay servidor HTTP: antes de
 * entregar cada respuesta, esas rutas se cambian por URLs blob: con los
 * bytes de la base local (en caché mientras la app está abierta).
 */
import type { PrismaService } from "./prisma.service";

const RUTA = /^\/api\/productos\/(\d+)\/foto\?v=\d+$/;
const cache = new Map<string, Promise<string | null>>();

export function crearProcesador(prisma: PrismaService) {
  const blob = (ruta: string, id: number) => {
    if (!cache.has(ruta)) {
      cache.set(
        ruta,
        prisma.productoFoto.findUnique({ where: { productoId: id } }).then((f) =>
          f ? URL.createObjectURL(new Blob([f.datos as BlobPart], { type: f.tipo })) : null,
        ),
      );
    }
    return cache.get(ruta)!;
  };

  const recorrer = async (v: unknown): Promise<unknown> => {
    if (Array.isArray(v)) return Promise.all(v.map(recorrer));
    if (!v || typeof v !== "object" || Object.getPrototypeOf(v) !== Object.prototype) return v;
    const salida: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) {
      const m = k === "fotoUrl" && typeof x === "string" ? RUTA.exec(x) : null;
      salida[k] = m ? await blob(x as string, Number(m[1])) : await recorrer(x);
    }
    return salida;
  };

  // JSON primero: Decimal, Date y BigInt quedan como en la API en línea.
  return async (resultado: unknown) =>
    resultado === undefined ? undefined : recorrer(JSON.parse(JSON.stringify(resultado)));
}
