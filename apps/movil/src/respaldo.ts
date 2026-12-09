/**
 * Respaldos de la base del celular.
 *
 * Formato: { formato: "tienda-respaldo", version: 1, exportadoEn, migraciones,
 * tablas: { nombre_tabla: filas[] } } con las columnas tal como están en
 * PostgreSQL (bytea como "\\x…", igual que PostgREST de Supabase). Así el
 * mismo importador sirve para un respaldo del celular y para traer los datos
 * del sistema en línea (Supabase).
 */
import type { PGlite } from "@electric-sql/pglite";
import { Capacitor, CapacitorHttp } from "@capacitor/core";

export interface Respaldo {
  formato: "tienda-respaldo";
  version: 1;
  exportadoEn: string;
  migraciones: string[];
  tablas: Record<string, Record<string, unknown>[]>;
}

const INTERNAS = new Set(["_migraciones_app", "_prisma_migrations"]);
const q = (id: string) => `"${id.replace(/"/g, '""')}"`;

/** Tablas de la tienda con su clave primaria (para ordenar y paginar). */
async function tablas(db: PGlite) {
  const r = await db.query<{ tabla: string; pk: string | null }>(`
    SELECT c.relname AS tabla,
           (SELECT string_agg(a.attname, ',' ORDER BY k.ord)
              FROM pg_index i
              CROSS JOIN LATERAL unnest(i.indkey) WITH ORDINALITY AS k(attnum, ord)
              JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = k.attnum
             WHERE i.indrelid = c.oid AND i.indisprimary) AS pk
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relkind = 'r'
     ORDER BY c.relname`);
  return r.rows.filter((t) => !INTERNAS.has(t.tabla));
}

export async function exportar(db: PGlite): Promise<Respaldo> {
  const datos: Respaldo["tablas"] = {};
  for (const { tabla, pk } of await tablas(db)) {
    const orden = pk ? ` ORDER BY ${pk.split(",").map(q).join(",")}` : "";
    const r = await db.query<{ filas: Record<string, unknown>[] | null }>(
      `SELECT json_agg(t) AS filas FROM (SELECT * FROM ${q(tabla)}${orden}) t`,
    );
    datos[tabla] = r.rows[0].filas ?? [];
  }
  const migs = await db.query<{ nombre: string }>("SELECT nombre FROM _migraciones_app ORDER BY nombre");
  return {
    formato: "tienda-respaldo",
    version: 1,
    exportadoEn: new Date().toISOString(),
    migraciones: migs.rows.map((m) => m.nombre),
    tablas: datos,
  };
}

/**
 * Reemplaza TODOS los datos por los del respaldo, en una sola transacción
 * (si algo falla, no cambia nada). Los triggers se apagan mientras tanto:
 * el stock, los totales y los avisos ya vienen calculados en las filas.
 */
export async function importar(db: PGlite, tablasRespaldo: Respaldo["tablas"]) {
  const existentes = await tablas(db);
  const nombres = new Set(existentes.map((t) => t.tabla));
  const desconocidas = Object.keys(tablasRespaldo).filter((t) => !nombres.has(t) && !INTERNAS.has(t));
  if (desconocidas.length) throw new Error(`El respaldo tiene tablas que esta versión no conoce: ${desconocidas.join(", ")}`);

  await db.transaction(async (tx) => {
    await tx.exec("SET LOCAL session_replication_role = replica");
    await tx.exec(`TRUNCATE ${existentes.map((t) => q(t.tabla)).join(", ")} RESTART IDENTITY CASCADE`);
    for (const { tabla } of existentes) {
      const filas = tablasRespaldo[tabla];
      if (!filas?.length) continue;
      const columnas = Object.keys(filas[0]).map(q).join(", ");
      await tx.query(
        `INSERT INTO ${q(tabla)} (${columnas}) SELECT ${columnas} FROM json_populate_recordset(NULL::${q(tabla)}, $1::json)`,
        [JSON.stringify(filas)],
      );
    }
    // Las secuencias siguen desde el id más alto importado.
    const seqs = await tx.query<{ tabla: string; col: string; seq: string }>(`
      SELECT c.relname AS tabla, a.attname AS col, pg_get_serial_sequence(quote_ident(c.relname), a.attname) AS seq
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
       WHERE n.nspname = 'public' AND c.relkind = 'r'
         AND pg_get_serial_sequence(quote_ident(c.relname), a.attname) IS NOT NULL`);
    for (const s of seqs.rows) {
      await tx.query(
        `SELECT setval($1, COALESCE((SELECT max(${q(s.col)}) FROM ${q(s.tabla)}), 0) + 1, false)`,
        [s.seq],
      );
    }
  });
}

/**
 * Lee todas las tablas del sistema en línea desde la API REST de Supabase
 * (https://<proyecto>.supabase.co, clave "secret" o "service_role"). Solo
 * lectura: el sistema en línea no cambia.
 */
export async function leerDeSupabase(
  db: PGlite,
  urlProyecto: string,
  clave: string,
  progreso: (texto: string) => void,
): Promise<Respaldo["tablas"]> {
  const base = urlProyecto.trim().replace(/\/+$/, "").replace(/\/rest\/v1$/, "");
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.(co|in)$/i.test(base)) {
    throw new Error("La URL debe ser como https://xxxxxxxx.supabase.co (Supabase → Project Settings → API).");
  }
  const k = clave.trim();
  const headers: Record<string, string> = { apikey: k, Accept: "application/json" };
  if (k.startsWith("eyJ")) headers.Authorization = `Bearer ${k}`; // claves JWT antiguas

  const salida: Respaldo["tablas"] = {};
  const POR_PAGINA = 1000;
  for (const { tabla, pk } of await tablas(db)) {
    const filas: Record<string, unknown>[] = [];
    for (let desde = 0; ; desde += POR_PAGINA) {
      progreso(`Descargando ${tabla.replace(/_/g, " ")}… ${filas.length ? `(${filas.length})` : ""}`);
      const orden = pk ? `&order=${pk.split(",").map((c) => `${c}.asc`).join(",")}` : "";
      const url = `${base}/rest/v1/${tabla}?select=*${orden}&limit=${POR_PAGINA}&offset=${desde}`;
      let res: { status: number; datos: unknown };
      try {
        res = await pedir(url, headers);
      } catch {
        throw new Error("No se pudo conectar con Supabase. Revisa la conexión a internet.");
      }
      if (res.status === 401 || res.status === 403) throw new Error("Supabase rechazó la clave. Usa la clave secret (o service_role).");
      if (res.status < 200 || res.status >= 300) {
        const mensaje = (res.datos as { message?: string } | null)?.message ?? "";
        throw new Error(`Supabase respondió ${res.status} en ${tabla}${mensaje ? `: ${mensaje}` : ""}`);
      }
      const pagina = res.datos as Record<string, unknown>[];
      filas.push(...pagina);
      if (pagina.length < POR_PAGINA) break;
    }
    salida[tabla] = filas;
  }
  return salida;
}

/**
 * GET a Supabase. En el celular sale por la parte nativa de Android y no por
 * el WebView: Supabase rechaza a propósito (401) las claves "sb_secret_…"
 * cuando la petición parece venir de un navegador, y lo decide por el
 * User-Agent. Además así no depende de CORS.
 */
async function pedir(url: string, headers: Record<string, string>) {
  if (Capacitor.isNativePlatform()) {
    const r = await CapacitorHttp.get({
      url,
      headers: { ...headers, "User-Agent": "MiTiendita-Android" },
      responseType: "json",
    });
    let datos: unknown = r.data;
    if (typeof datos === "string") {
      try {
        datos = JSON.parse(datos || "null");
      } catch {
        datos = null;
      }
    }
    return { status: r.status, datos };
  }
  const r = await fetch(url, { headers });
  return { status: r.status, datos: await r.json().catch(() => null) };
}

/** true si la base no tiene datos propios todavía (recién instalada). */
export async function estaVacia(db: PGlite) {
  const r = await db.query<{ n: number }>(
    "SELECT (SELECT count(*) FROM productos) + (SELECT count(*) FROM ventas) + (SELECT count(*) FROM categorias) AS n",
  );
  return Number(r.rows[0].n) === 0;
}
