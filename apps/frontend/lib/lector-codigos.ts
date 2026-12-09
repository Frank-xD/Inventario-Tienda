"use client";

/**
 * Lector de códigos de barras para el escáner con cámara.
 *
 * Usa el BarcodeDetector del navegador cuando existe y lee EAN/UPC (Chrome
 * en Android, macOS y ChromeOS). Si no (iPhone/Safari, Firefox, Chrome en
 * Windows), carga un lector ZXing en WebAssembly (paquete barcode-detector),
 * servido desde /zxing/ en la propia app.
 */

export interface LectorCodigos {
  detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>;
}
type LectorCtor = (new (opts?: { formats?: string[] }) => LectorCodigos) & {
  getSupportedFormats?: () => Promise<string[]>;
};

const FORMATOS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39"];

async function lectorNativo(): Promise<LectorCodigos | null> {
  const Nativo = (window as unknown as { BarcodeDetector?: LectorCtor }).BarcodeDetector;
  if (!Nativo) return null;
  try {
    const soportados = (await Nativo.getSupportedFormats?.()) ?? [];
    const formats = FORMATOS.filter((f) => soportados.includes(f));
    // Sin EAN-13 no sirve para productos de tienda: mejor el de respaldo.
    if (!formats.includes("ean_13")) return null;
    return new Nativo({ formats });
  } catch {
    return null;
  }
}

let respaldo: Promise<LectorCodigos> | null = null;

function lectorRespaldo(): Promise<LectorCodigos> {
  respaldo ??= import("barcode-detector/ponyfill").then(({ BarcodeDetector, prepareZXingModule }) => {
    prepareZXingModule({
      overrides: {
        locateFile: (ruta: string, prefijo: string) =>
          ruta.endsWith(".wasm") ? `/zxing/${ruta}` : prefijo + ruta,
      },
    });
    return new BarcodeDetector({ formats: FORMATOS as never });
  });
  respaldo.catch(() => (respaldo = null)); // permite reintentar si falló la descarga
  return respaldo;
}

/** El mejor lector disponible en este navegador. */
export async function crearLector(): Promise<LectorCodigos> {
  return (await lectorNativo()) ?? lectorRespaldo();
}
