/**
 * Buffer global para el código del backend (en el navegador no existe).
 * El paquete `buffer` no conoce "base64url" (lo usa auth.service): se agrega.
 */
import { Buffer } from "buffer";

const aB64 = (s: string) => s.replace(/-/g, "+").replace(/_/g, "/");
const aB64url = (s: string) => s.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const desde = Buffer.from.bind(Buffer) as (...a: unknown[]) => Buffer;
(Buffer as unknown as { from: unknown }).from = (valor: unknown, cod?: unknown, largo?: unknown) =>
  cod === "base64url" && typeof valor === "string" ? desde(aB64(valor), "base64") : desde(valor, cod, largo);

const aTexto = Buffer.prototype.toString;
Buffer.prototype.toString = function (this: Buffer, cod?: string, ...resto: number[]) {
  return cod === "base64url" ? aB64url(aTexto.call(this, "base64", ...resto)) : aTexto.call(this, cod as BufferEncoding, ...resto);
} as typeof Buffer.prototype.toString;

export { Buffer };
