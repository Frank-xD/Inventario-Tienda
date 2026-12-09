/**
 * "Servidor" HTTP dentro del celular: recibe lo mismo que recibiría la API
 * (método, ruta, headers, cuerpo) y devuelve un Response de verdad, así el
 * frontend usa exactamente el mismo código que con el backend en línea.
 */
import { Buffer } from "./nest/buffer";
import { M, HttpException, StreamableFile, type ParamMeta } from "./nest/common";
import { Prisma } from "./generated/prisma/client";
import { PrismaExceptionFilter } from "../.backend/common/prisma-exception.filter.js";
import type { Backend, Ruta } from "./app";

const filtroPrisma = new PrismaExceptionFilter();

const json = (estado: number, cuerpo: unknown) =>
  new Response(estado === 204 ? null : JSON.stringify(cuerpo ?? null), {
    status: estado,
    headers: { "Content-Type": "application/json" },
  });

function buscar(rutas: Ruta[], metodo: string, partes: string[]) {
  for (const r of rutas) {
    if (r.metodo !== metodo || r.partes.length !== partes.length) continue;
    const params: Record<string, string> = {};
    const ok = r.partes.every((p, i) => {
      if (p.startsWith(":")) {
        params[p.slice(1)] = decodeURIComponent(partes[i]);
        return true;
      }
      return p === partes[i];
    });
    if (ok) return { ruta: r, params };
  }
  return null;
}

/** Igual que StandardSchemaValidationPipe de Nest (mismos mensajes). */
async function validar(valor: unknown, schema: unknown) {
  const std = (schema as { "~standard": { validate(v: unknown): unknown } })["~standard"];
  const r = (await std.validate(valor)) as { value?: unknown; issues?: { message: string; path?: unknown[] }[] };
  if (r.issues) {
    const mensajes = r.issues.map((i) =>
      i.path?.length
        ? `${i.path.map((s) => String(typeof s === "object" && s ? (s as { key: unknown }).key : s)).join(".")}: ${i.message}`
        : i.message,
    );
    throw new HttpException({ statusCode: 400, message: mensajes, error: "Bad Request" }, 400);
  }
  return r.value;
}

async function argumentos(
  ruta: Ruta,
  params: Record<string, string>,
  query: Record<string, string | string[]>,
  cuerpo: unknown,
) {
  const args: unknown[] = [];
  for (const p of ruta.params as ParamMeta[]) {
    let v: unknown;
    if (p.tipo === "param") v = p.nombre ? params[p.nombre] : params;
    else if (p.tipo === "query") v = p.nombre ? query[p.nombre] : query;
    else if (p.tipo === "body") v = p.nombre ? (cuerpo as Record<string, unknown>)?.[p.nombre] : cuerpo;
    else if (p.tipo === "archivo") {
      const campo = Reflect.getMetadata(M.archivo, ruta.handler) as string | undefined;
      const f = campo && cuerpo instanceof FormData ? cuerpo.get(campo) : null;
      v =
        f instanceof Blob
          ? {
              buffer: Buffer.from(await f.arrayBuffer()),
              mimetype: f.type,
              size: f.size,
              originalname: (f as File).name ?? campo,
              fieldname: campo,
            }
          : undefined;
    }
    args[p.indice] = p.schema ? await validar(v, p.schema) : v;
  }
  return args;
}

function aQuery(sp: URLSearchParams) {
  const q: Record<string, string | string[]> = {};
  for (const [k, v] of sp) {
    const prev = q[k];
    q[k] = prev === undefined ? v : Array.isArray(prev) ? [...prev, v] : [prev, v];
  }
  return q;
}

/**
 * `guardar`: tras cada petición que cambia datos se espera a que la base
 * quede escrita en el almacenamiento del celular antes de responder. Así,
 * si la app se cierra justo después de cobrar, la venta no se pierde.
 */
export function crearFetch(
  backend: Backend,
  procesar: (r: unknown) => Promise<unknown>,
  guardar: () => Promise<void>,
) {
  return async function fetchLocal(entrada: string, init: RequestInit = {}): Promise<Response> {
    const url = new URL(entrada, "http://local");
    const metodo = (init.method ?? "GET").toUpperCase();
    const partes = url.pathname.split("/").filter(Boolean);
    const encontrado = buscar(backend.rutas, metodo, partes);
    if (!encontrado) return json(404, { statusCode: 404, message: `Cannot ${metodo} ${url.pathname}`, error: "Not Found" });
    const { ruta, params } = encontrado;

    const headers = Object.fromEntries(
      Object.entries((init.headers ?? {}) as Record<string, string>).map(([k, v]) => [k.toLowerCase(), v]),
    );
    const ctx = {
      getType: () => "http",
      getHandler: () => ruta.handler,
      getClass: () => ruta.clase,
      switchToHttp: () => ({ getRequest: () => ({ headers }) }),
    };

    try {
      for (const g of backend.guardias) if (!(await g.canActivate(ctx))) throw new HttpException("Forbidden resource", 403);
      const cuerpo =
        init.body instanceof FormData
          ? init.body
          : typeof init.body === "string" && init.body
            ? JSON.parse(init.body)
            : undefined;
      const args = await argumentos(ruta, params, aQuery(url.searchParams), cuerpo);
      const resultado = await ruta.handler.apply(ruta.controlador, args);
      if (metodo !== "GET") await guardar();

      if (resultado instanceof StreamableFile) {
        return new Response(resultado.datos as BodyInit, {
          status: 200,
          headers: { "Content-Type": resultado.opciones.type ?? "application/octet-stream" },
        });
      }
      const codigo = (Reflect.getMetadata(M.codigo, ruta.handler) as number | undefined) ?? (metodo === "POST" ? 201 : 200);
      return json(codigo, await procesar(resultado));
    } catch (e) {
      if (e instanceof HttpException) return json(e.getStatus(), e.getResponse());
      if (e instanceof Prisma.PrismaClientKnownRequestError) {
        let respuesta = json(500, { statusCode: 500, message: "Error interno de base de datos" });
        const res = {
          status: (s: number) => ({ json: (b: unknown) => void (respuesta = json(s, b)) }),
        };
        filtroPrisma.catch(e as never, { switchToHttp: () => ({ getResponse: () => res }) } as never);
        return respuesta;
      }
      console.error(`${metodo} ${url.pathname}`, e);
      return json(500, { statusCode: 500, message: "Internal server error" });
    }
  };
}
