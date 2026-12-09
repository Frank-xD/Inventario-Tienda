/**
 * Arma el backend dentro del celular: recorre los @Module del backend,
 * crea cada servicio/controlador con sus dependencias (design:paramtypes,
 * igual que Nest), llama a onModuleInit y registra las rutas en el router.
 */
import "reflect-metadata";
import type { PGlite } from "@electric-sql/pglite";
import { M, type ModuloMeta, type ParamMeta, type RutaMeta } from "./nest/common";
import { APP_GUARD, Reflector } from "./nest/core";
import { ConfigService } from "./nest/config";
import { PrismaService } from "./prisma.service";
import { servidorLocal } from "./eventos";
// Compilado de apps/backend/src con tsc (scripts/build-api.mjs).
import { AppModule } from "../.backend/app.module.js";
import { RealtimeGateway } from "../.backend/realtime/realtime.gateway.js";

type Clase = new (...args: unknown[]) => object;
type Proveedor =
  | Clase
  | { provide: unknown; useClass?: Clase; useValue?: unknown; useFactory?: (...a: unknown[]) => unknown; inject?: unknown[] };

export interface Ruta {
  metodo: RutaMeta["metodo"];
  partes: string[];
  controlador: object;
  clase: Clase;
  handler: (...args: unknown[]) => unknown;
  params: ParamMeta[];
}

export interface Backend {
  rutas: Ruta[];
  guardias: { canActivate(ctx: unknown): boolean | Promise<boolean> }[];
  prisma: PrismaService;
}

export async function armarBackend(db: PGlite): Promise<Backend> {
  const defs = new Map<unknown, Proveedor>();
  const controladores: Clase[] = [];
  const guardias: unknown[] = [];
  const vistos = new Set<unknown>();

  const recorrer = (mod: unknown) => {
    if (!mod || vistos.has(mod)) return;
    vistos.add(mod);
    const meta = Reflect.getMetadata(M.modulo, mod as object) as ModuloMeta | undefined;
    if (!meta) return;
    meta.imports?.forEach(recorrer);
    for (const p of (meta.providers ?? []) as Proveedor[]) {
      const token = typeof p === "function" ? p : p.provide;
      if (token === APP_GUARD) guardias.push(p);
      else defs.set(token, p);
    }
    controladores.push(...((meta.controllers ?? []) as Clase[]));
  };
  recorrer(AppModule);

  const prisma = new PrismaService(db);
  const instancias = new Map<unknown, unknown>([
    [PrismaService, prisma],
    [Reflector, new Reflector()],
    [ConfigService, new ConfigService()],
  ]);

  const crear = (cls: Clase): object => {
    const tipos = (Reflect.getMetadata("design:paramtypes", cls) ?? []) as unknown[];
    return new cls(...tipos.map(obtener));
  };
  const obtener = (token: unknown): unknown => {
    if (instancias.has(token)) return instancias.get(token);
    const def = defs.get(token) ?? (typeof token === "function" ? (token as Clase) : undefined);
    if (!def) throw new Error(`Sin proveedor para ${String((token as { name?: string })?.name ?? token)}`);
    let inst: unknown;
    if (typeof def === "function") inst = crear(def);
    else if (def.useClass) inst = crear(def.useClass);
    else if (def.useFactory) inst = def.useFactory(...(def.inject ?? []).map(obtener));
    else inst = def.useValue;
    if (inst instanceof RealtimeGateway) (inst as unknown as { server: unknown }).server = servidorLocal;
    instancias.set(token, inst);
    return inst;
  };

  for (const token of defs.keys()) obtener(token);
  const guardiasInst = guardias.map((g) => {
    const def = g as { useClass?: Clase };
    return crear(def.useClass!) as Backend["guardias"][number];
  });

  const rutas: Ruta[] = [];
  for (const cls of controladores) {
    const ctrl = crear(cls);
    instancias.set(cls, ctrl);
    const prefijo = (Reflect.getMetadata(M.prefijo, cls) as string) ?? "";
    for (const r of (Reflect.getMetadata(M.rutas, cls) ?? []) as RutaMeta[]) {
      const handler = (ctrl as Record<string, (...a: unknown[]) => unknown>)[r.clave];
      rutas.push({
        metodo: r.metodo,
        partes: ["api", ...prefijo.split("/"), ...r.ruta.split("/")].filter(Boolean),
        controlador: ctrl,
        clase: cls,
        handler,
        params: (Reflect.getMetadata(`${M.params}:${r.clave}`, cls) ?? []) as ParamMeta[],
      });
    }
  }
  // Las rutas fijas ganan a las que tienen :parámetros ("lotes/por-vencer" antes que "lotes/:id").
  const peso = (r: Ruta) => r.partes.map((p) => (p.startsWith(":") ? "1" : "0")).join("");
  rutas.sort((a, b) => peso(a).localeCompare(peso(b)));

  for (const inst of new Set(instancias.values())) {
    const i = inst as { onModuleInit?: () => unknown };
    if (i && typeof i.onModuleInit === "function" && !(inst instanceof PrismaService)) await i.onModuleInit();
  }

  return { rutas, guardias: guardiasInst, prisma };
}
