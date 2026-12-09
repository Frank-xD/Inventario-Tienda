/**
 * node:crypto → lo que usa auth.service, con @noble/hashes. scrypt usa los
 * mismos parámetros por defecto que Node (N=16384, r=8, p=1), así la
 * contraseña importada del sistema en línea sigue funcionando.
 */
import { Buffer } from "./buffer";
import { hmac } from "@noble/hashes/hmac.js";
import { scryptAsync } from "@noble/hashes/scrypt.js";
import { sha256 } from "@noble/hashes/sha2.js";

type Datos = string | Uint8Array;
const bytes = (d: Datos) => (typeof d === "string" ? new TextEncoder().encode(d) : d);

function salida(b: Uint8Array, formato?: string): Buffer | string {
  const buf = Buffer.from(b);
  if (formato === "base64url") return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return formato ? buf.toString(formato as BufferEncoding) : buf;
}

class Resumen {
  private partes: Uint8Array[] = [];
  constructor(private readonly calcular: (d: Uint8Array) => Uint8Array) {}
  update(d: Datos) {
    this.partes.push(bytes(d));
    return this;
  }
  digest(formato?: string) {
    return salida(this.calcular(Buffer.concat(this.partes)), formato);
  }
}

export function createHash(alg: string) {
  if (alg !== "sha256") throw new Error(`Hash no soportado: ${alg}`);
  return new Resumen((d) => sha256(d));
}

export function createHmac(alg: string, clave: Datos) {
  if (alg !== "sha256") throw new Error(`HMAC no soportado: ${alg}`);
  return new Resumen((d) => hmac(sha256, bytes(clave), d));
}

export function randomBytes(n: number) {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(n)));
}

export function scrypt(
  clave: Datos,
  sal: Datos,
  largo: number,
  cb: (err: Error | null, r?: Buffer) => void,
) {
  scryptAsync(bytes(clave), bytes(sal), { N: 16384, r: 8, p: 1, dkLen: largo }).then(
    (r) => cb(null, Buffer.from(r)),
    (e: Error) => cb(e),
  );
}

export function timingSafeEqual(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) throw new RangeError("Input buffers must have the same byte length");
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a[i] ^ b[i];
  return r === 0;
}
