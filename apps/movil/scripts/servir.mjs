// Sirve www/ como lo hace Capacitor en Android (rutas sin extensión →
// index.html), para probar la app en un navegador: http://localhost:4300
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const www = resolve(dirname(fileURLToPath(import.meta.url)), "../www");
const TIPOS = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".wasm": "application/wasm", ".txt": "text/plain", ".ico": "image/x-icon", ".svg": "image/svg+xml",
  ".woff2": "font/woff2", ".png": "image/png", ".data": "application/octet-stream", ".gz": "application/gzip",
};
const puerto = Number(process.env.PORT ?? 4300);

createServer((req, res) => {
  const ruta = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let archivo = join(www, ruta);
  if (!archivo.startsWith(www)) return res.writeHead(403).end();
  if (ruta === "/" || !extname(ruta)) archivo = join(www, "index.html");
  if (!existsSync(archivo) || statSync(archivo).isDirectory()) return res.writeHead(404).end();
  res.writeHead(200, { "Content-Type": TIPOS[extname(archivo)] ?? "application/octet-stream" });
  createReadStream(archivo).pipe(res);
}).listen(puerto, () => console.log(`App en http://localhost:${puerto}`));
