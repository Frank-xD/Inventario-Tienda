/** Reemplazo mínimo de @nestjs/core (ver nest/common.ts). */
import "reflect-metadata";

export const APP_GUARD = "APP_GUARD";

export class Reflector {
  getAllAndOverride<T>(clave: string, objetivos: object[]): T | undefined {
    for (const o of objetivos) {
      const v = Reflect.getMetadata(clave, o) as T | undefined;
      if (v !== undefined) return v;
    }
    return undefined;
  }
}

export const NestFactory = {
  create() {
    throw new Error("NestFactory no se usa en el celular");
  },
};
