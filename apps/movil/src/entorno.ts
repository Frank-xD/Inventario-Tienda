/**
 * El backend lee process.env (APP_PASSWORD, AUTH_SECRET). En el celular:
 * - AUTH_SECRET: aleatorio por dispositivo, guardado en localStorage.
 * - APP_PASSWORD: sin definir → "adm1234" mientras no se cambie en Ajustes
 *   (o se importe la del sistema en línea).
 */
const CLAVE = "tienda-secreto";
let secreto = "";
try {
  secreto = localStorage.getItem(CLAVE) ?? "";
  if (!secreto) {
    secreto = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, "0")).join("");
    localStorage.setItem(CLAVE, secreto);
  }
} catch {
  secreto = "tienda-local";
}
(globalThis as unknown as { process: unknown }).process = { env: { AUTH_SECRET: secreto, NODE_ENV: "production" } };
