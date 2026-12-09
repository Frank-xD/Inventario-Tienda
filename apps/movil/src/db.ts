/**
 * Base de datos del celular: PostgreSQL de verdad (PGlite, compilado a
 * WebAssembly) guardado en IndexedDB del WebView. Corre las mismas
 * migraciones del backend, así los triggers, vistas y reglas son idénticos
 * a los del sistema en línea.
 */
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import migraciones from "./generated/migraciones.json";

export const NOMBRE_BD = "idb://tienda";

let bd: Promise<PGlite> | null = null;

export function abrirBd(): Promise<PGlite> {
  bd ??= (async () => {
    const db = await PGlite.create(NOMBRE_BD, { extensions: { pg_trgm }, relaxedDurability: false });
    await migrar(db);
    return db;
  })();
  return bd;
}

/** Aplica, en orden, las migraciones que falten (registro en _migraciones_app). */
async function migrar(db: PGlite) {
  await db.exec(`CREATE TABLE IF NOT EXISTS _migraciones_app (
    nombre text PRIMARY KEY, aplicada_en timestamptz NOT NULL DEFAULT now())`);
  const hechas = new Set(
    (await db.query<{ nombre: string }>("SELECT nombre FROM _migraciones_app")).rows.map((r) => r.nombre),
  );
  for (const m of migraciones as { nombre: string; sql: string }[]) {
    if (hechas.has(m.nombre)) continue;
    await db.transaction(async (tx) => {
      await tx.exec(m.sql);
      await tx.query("INSERT INTO _migraciones_app (nombre) VALUES ($1)", [m.nombre]);
    });
  }
}
