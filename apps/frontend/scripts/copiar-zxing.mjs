// Copia el lector de códigos (zxing_reader.wasm) a public/zxing/ para que el
// escáner lo sirva desde la propia app, sin depender de un CDN. Se ejecuta
// antes de `dev` y `build`; la copia no se versiona (.gitignore).
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const aqui = dirname(fileURLToPath(import.meta.url));
// zxing-wasm es dependencia de barcode-detector: se resuelve desde allí.
const desdeBarcode = createRequire(createRequire(import.meta.url).resolve("barcode-detector"));
const origen = desdeBarcode.resolve("zxing-wasm/reader/zxing_reader.wasm");
const destino = join(aqui, "../public/zxing");
mkdirSync(destino, { recursive: true });
copyFileSync(origen, join(destino, "zxing_reader.wasm"));
