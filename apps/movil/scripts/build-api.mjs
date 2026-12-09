// Arma la API local (dist/local/): el backend de apps/backend compilado y
// empaquetado para correr en el WebView, con PGlite y Prisma para navegador.
//
// 1. Compila apps/backend/src con tsc → .backend/ (conserva los metadatos de
//    los decoradores, que src/app.ts usa para crear las dependencias).
// 2. Genera el cliente Prisma para navegador (runtime vercel-edge) desde el
//    mismo schema.prisma → src/generated/prisma/.
// 3. Copia las migraciones del backend → src/generated/migraciones.json.
// 4. Empaqueta src/index.ts con esbuild → dist/local/api.js, cambiando
//    @nestjs/*, node:crypto, PrismaService, etc. por los de src/.
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const backend = resolve(raiz, "../backend");
const src = join(raiz, "src");
const gen = join(src, "generated");
const salida = join(raiz, "dist/local");
const require = createRequire(import.meta.url);

const paso = (t) => console.log(`\n▸ ${t}`);
const correr = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, stdio: "inherit" });

// 1 ─ backend → .backend/
paso("Compilando el backend");
rmSync(join(raiz, ".backend"), { recursive: true, force: true });
correr(
  join(backend, "node_modules/.bin/tsc"),
  ["-p", "tsconfig.build.json", "--outDir", join(raiz, ".backend"), "--declaration", "false",
   "--sourceMap", "false", "--incremental", "false", "--noCheck"],
  backend,
);

// 2 ─ Prisma para navegador
paso("Generando Prisma para navegador");
const esquema = readFileSync(join(backend, "prisma/schema.prisma"), "utf8").replace(
  /output\s*=\s*"[^"]*"/,
  'output = "../src/generated/prisma"\n  runtime = "vercel-edge"',
);
mkdirSync(join(raiz, "prisma"), { recursive: true });
writeFileSync(join(raiz, "prisma/schema.prisma"), esquema);
rmSync(join(gen, "prisma"), { recursive: true, force: true });
correr(join(raiz, "node_modules/.bin/prisma"), ["generate", "--schema", "prisma/schema.prisma"], raiz);
// El runtime vercel-edge importa el .wasm como módulo (solo lo entiende
// Vercel): se carga con fetch junto a api.js.
const clase = join(gen, "prisma/internal/class.ts");
const original = readFileSync(clase, "utf8");
const parcheado = original.replace(
  /const \{ default: module \} = await import\("\.\/query_compiler_small_bg\.wasm\?module"\)\s*return module/,
  'return await WebAssembly.compileStreaming(fetch(new URL("./query_compiler_small_bg.wasm", import.meta.url)))',
);
if (parcheado === original) throw new Error("No se encontró la carga del .wasm de Prisma para parchearla");
writeFileSync(clase, parcheado);

// 3 ─ migraciones
paso("Copiando migraciones");
const dirMig = join(backend, "prisma/migrations");
const migraciones = readdirSync(dirMig)
  .filter((m) => /^\d/.test(m))
  .sort()
  .map((nombre) => ({ nombre, sql: readFileSync(join(dirMig, nombre, "migration.sql"), "utf8") }));
writeFileSync(join(gen, "migraciones.json"), JSON.stringify(migraciones));
console.log(`  ${migraciones.length} migraciones`);

// 4 ─ esbuild
paso("Empaquetando la API local");
const shim = (f) => join(src, "nest", f);
const alias = {
  "@nestjs/common": shim("common.ts"),
  "@nestjs/core": shim("core.ts"),
  "@nestjs/config": shim("config.ts"),
  "@nestjs/websockets": shim("websockets.ts"),
  "@nestjs/platform-express": shim("platform-express.ts"),
  "@nestjs/observe": shim("observe.ts"),
  "node:crypto": shim("crypto.ts"),
  "node:util": shim("util.ts"),
};
const reemplazos = {
  name: "reemplazos",
  setup(b) {
    b.onResolve({ filter: /.*/ }, (args) => {
      if (alias[args.path]) return { path: alias[args.path] };
      if (args.path.startsWith("node:")) return { path: args.path, external: true }; // PGlite: solo en Node
      if (args.importer.includes(".backend") && args.path.startsWith(".")) {
        const real = resolve(dirname(args.importer), args.path);
        if (real === join(raiz, ".backend/prisma/prisma.service.js")) return { path: join(src, "prisma.service.ts") };
        if (real === join(raiz, ".backend/generated/prisma/client.js")) return { path: join(gen, "prisma/client.ts") };
      }
      return undefined;
    });
  },
};

rmSync(salida, { recursive: true, force: true });
mkdirSync(salida, { recursive: true });
await esbuild.build({
  entryPoints: [join(src, "index.ts")],
  outfile: join(salida, "api.js"),
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  minify: true,
  sourcemap: false,
  legalComments: "none",
  inject: [shim("buffer-global.ts")],
  plugins: [reemplazos],
  logLevel: "warning",
});

// La extensión pg_trgm busca su archivo en "../" (relativo a contrib/ dentro
// del paquete): en el bundle está junto a api.js. Además se renombra: al armar
// el APK, Android descomprime los archivos ".gz" y les quita la extensión, así
// que "pg_trgm.tar.gz" no existiría dentro de la app.
const api = join(salida, "api.js");
const codigo = readFileSync(api, "utf8");
if (!codigo.includes('new URL("../pg_trgm.tar.gz"')) throw new Error("No se encontró la ruta de pg_trgm para corregirla");
// Prisma pregunta `x instanceof SharedArrayBuffer` sin ver si existe; en el
// WebView de Android (sin aislamiento entre orígenes) no existe y revienta.
const sinSab = codigo
  .replaceAll('new URL("../pg_trgm.tar.gz"', 'new URL("./pg_trgm.paquete"')
  .replace(/([\w$]+) instanceof SharedArrayBuffer(?!\))/g, '(typeof SharedArrayBuffer<"u"&&$1 instanceof SharedArrayBuffer)');
writeFileSync(api, sinSab);

// Archivos que PGlite y Prisma cargan junto a api.js.
const pglite = dirname(require.resolve("@electric-sql/pglite"));
for (const f of ["pglite.wasm", "pglite.data", "initdb.wasm"]) cpSync(join(pglite, f), join(salida, f));
cpSync(join(pglite, "pg_trgm.tar.gz"), join(salida, "pg_trgm.paquete"));
cpSync(join(gen, "prisma/internal/query_compiler_small_bg.wasm"), join(salida, "query_compiler_small_bg.wasm"));

paso("Listo");
for (const f of readdirSync(salida)) console.log(`  dist/local/${f}`);
