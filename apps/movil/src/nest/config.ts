/** Reemplazo de @nestjs/config: en el celular no hay variables de entorno. */
export const ConfigModule = { forRoot: () => null };
export class ConfigService {
  get<T>(clave: string): T | undefined {
    return (globalThis as unknown as { process?: { env: Record<string, T> } }).process?.env[clave];
  }
  getOrThrow<T>(clave: string): T {
    const v = this.get<T>(clave);
    if (v === undefined) throw new Error(`Falta ${clave}`);
    return v;
  }
}
