/**
 * Reemplazo mínimo de @nestjs/common para correr el backend dentro del
 * celular. Los decoradores solo guardan metadatos (rutas, parámetros,
 * módulos); `src/app.ts` los lee para armar las dependencias y el router.
 * Solo cubre lo que usa el backend de la tienda.
 */
import "reflect-metadata";

export const M = {
  prefijo: "local:prefijo",
  rutas: "local:rutas",
  params: "local:params",
  modulo: "local:modulo",
  codigo: "local:codigo",
  archivo: "local:archivo",
} as const;

export type Metodo = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
export interface RutaMeta {
  metodo: Metodo;
  ruta: string;
  clave: string;
}
export interface ParamMeta {
  indice: number;
  tipo: "body" | "param" | "query" | "archivo";
  nombre?: string;
  schema?: unknown;
}

type Ctor = abstract new (...args: never[]) => unknown;

// ---------------------------------------------------------------- clases

export const Controller =
  (prefijo: string = ""): ClassDecorator =>
  (cls) =>
    Reflect.defineMetadata(M.prefijo, prefijo, cls);

export const Injectable = (): ClassDecorator => () => {};
export const Global = (): ClassDecorator => () => {};
export const Catch =
  (..._tipos: unknown[]): ClassDecorator =>
  () => {};

export interface ModuloMeta {
  imports?: unknown[];
  controllers?: Ctor[];
  providers?: unknown[];
  exports?: unknown[];
}
export const Module =
  (meta: ModuloMeta): ClassDecorator =>
  (cls) =>
    Reflect.defineMetadata(M.modulo, meta, cls);

// ---------------------------------------------------------------- rutas

const ruta =
  (metodo: Metodo) =>
  (path: string = ""): MethodDecorator =>
  (target, clave) => {
    const cls = target.constructor;
    const rutas: RutaMeta[] = Reflect.getOwnMetadata(M.rutas, cls) ?? [];
    rutas.push({ metodo, ruta: path, clave: String(clave) });
    Reflect.defineMetadata(M.rutas, rutas, cls);
  };

export const Get = ruta("GET");
export const Post = ruta("POST");
export const Patch = ruta("PATCH");
export const Put = ruta("PUT");
export const Delete = ruta("DELETE");

export const HttpCode =
  (codigo: number): MethodDecorator =>
  (_t, _k, desc) =>
    Reflect.defineMetadata(M.codigo, codigo, desc.value as object);

export const Header = (_nombre: string, _valor: string): MethodDecorator => () => {};

/** Lo que devuelve FileInterceptor('campo'): el router lee el campo del FormData. */
export interface Interceptor {
  campoArchivo?: string;
}
export const UseInterceptors =
  (...interceptores: Interceptor[]): MethodDecorator =>
  (_t, _k, desc) => {
    const campo = interceptores.find((i) => i?.campoArchivo)?.campoArchivo;
    if (campo) Reflect.defineMetadata(M.archivo, campo, desc.value as object);
  };

/** Metadato propio (p. ej. @Publico()): en la clase o en el método. */
export const SetMetadata =
  (clave: string, valor: unknown) =>
  (target: object, _clave?: string | symbol, desc?: PropertyDescriptor) => {
    Reflect.defineMetadata(clave, valor, desc ? (desc.value as object) : target);
  };

// ---------------------------------------------------------------- parámetros

const parametro =
  (tipo: ParamMeta["tipo"]) =>
  (a?: string | { schema?: unknown }, b?: { schema?: unknown }): ParameterDecorator =>
  (target, clave, indice) => {
    const nombre = typeof a === "string" ? a : undefined;
    const schema = (typeof a === "object" ? a : b)?.schema;
    const cls = target.constructor;
    const k = `${M.params}:${String(clave)}`;
    const lista: ParamMeta[] = Reflect.getOwnMetadata(k, cls) ?? [];
    lista.push({ indice, tipo, nombre, schema });
    Reflect.defineMetadata(k, lista, cls);
  };

export const Body = parametro("body");
export const Param = parametro("param");
export const Query = parametro("query");
export const UploadedFile = parametro("archivo");

// ---------------------------------------------------------------- errores

export enum HttpStatus {
  OK = 200,
  CREATED = 201,
  NO_CONTENT = 204,
  BAD_REQUEST = 400,
  UNAUTHORIZED = 401,
  FORBIDDEN = 403,
  NOT_FOUND = 404,
  CONFLICT = 409,
  PAYLOAD_TOO_LARGE = 413,
  INTERNAL_SERVER_ERROR = 500,
}

const TEXTOS: Record<number, string> = {
  400: "Bad Request",
  401: "Unauthorized",
  404: "Not Found",
  409: "Conflict",
  413: "Payload Too Large",
  500: "Internal Server Error",
};

export class HttpException extends Error {
  constructor(
    private readonly respuesta: string | Record<string, unknown>,
    private readonly estado: number,
  ) {
    super(typeof respuesta === "string" ? respuesta : String(respuesta.message ?? ""));
  }
  getStatus() {
    return this.estado;
  }
  getResponse(): Record<string, unknown> {
    return typeof this.respuesta === "string"
      ? { statusCode: this.estado, message: this.respuesta, error: TEXTOS[this.estado] }
      : this.respuesta;
  }
}

const error = (estado: number) =>
  class extends HttpException {
    constructor(mensaje: string | string[] = TEXTOS[estado]) {
      super(
        Array.isArray(mensaje)
          ? { statusCode: estado, message: mensaje, error: TEXTOS[estado] }
          : mensaje,
        estado,
      );
    }
  };

export const BadRequestException = error(400);
export const UnauthorizedException = error(401);
export const NotFoundException = error(404);
export const ConflictException = error(409);
export const PayloadTooLargeException = error(413);

// ---------------------------------------------------------------- varios

export class Logger {
  constructor(private readonly contexto = "") {}
  log(...a: unknown[]) {
    console.info(`[${this.contexto}]`, ...a);
  }
  debug() {}
  verbose() {}
  warn(...a: unknown[]) {
    console.warn(`[${this.contexto}]`, ...a);
  }
  error(...a: unknown[]) {
    console.error(`[${this.contexto}]`, ...a);
  }
}

/** Bytes de un archivo de respuesta (la foto de un producto). */
export class StreamableFile {
  constructor(
    readonly datos: Uint8Array,
    readonly opciones: { type?: string; length?: number } = {},
  ) {}
}

/** La validación la hace el router local (src/router.ts). */
export class StandardSchemaValidationPipe {}

export type ArgumentsHost = unknown;
export type ExecutionContext = unknown;
export type ExceptionFilter = unknown;
export type CanActivate = unknown;
export type OnModuleInit = { onModuleInit(): unknown };
export type OnModuleDestroy = { onModuleDestroy(): unknown };
