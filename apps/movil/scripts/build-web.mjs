// Arma www/ (lo que Capacitor mete en la app): el frontend exportado como
// sitio estático en modo local + la API local de dist/local/.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const frontend = resolve(raiz, "../frontend");
const www = join(raiz, "www");

if (!existsSync(join(raiz, "dist/local/api.js"))) throw new Error("Falta dist/local/api.js: corre antes `pnpm build:api`");

console.log("\n▸ Exportando el frontend en modo local");
execFileSync("pnpm", ["build"], {
  cwd: frontend,
  stdio: "inherit",
  env: { ...process.env, NEXT_OUTPUT: "export", NEXT_PUBLIC_MODO_LOCAL: "1", NEXT_PUBLIC_API_URL: "" },
});

console.log("\n▸ Copiando a www/");
rmSync(www, { recursive: true, force: true });
cpSync(join(frontend, "out"), www, { recursive: true });
cpSync(join(raiz, "dist/local"), join(www, "local"), { recursive: true });
console.log("  listo");
