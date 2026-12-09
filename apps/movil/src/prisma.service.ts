/**
 * Reemplaza apps/backend/src/prisma/prisma.service.ts: el mismo PrismaClient
 * (generado para navegador) pero conectado a PGlite en vez de a Postgres.
 */
import { PrismaPGlite } from "pglite-prisma-adapter";
import { PrismaClient } from "./generated/prisma/client";
import type { PGlite } from "@electric-sql/pglite";

export class PrismaService extends PrismaClient {
  constructor(db: PGlite) {
    super({ adapter: new PrismaPGlite(db) });
  }
}

/** Lo importa prisma-exception.filter (no se usa en el celular). */
export const opcionesConexion = () => ({});
