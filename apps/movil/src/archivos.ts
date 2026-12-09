/**
 * Guardar un respaldo desde el celular. En Android un <a download> no hace
 * nada dentro de la app: se escribe el archivo y se abre el menú "Compartir"
 * para guardarlo en Drive, Archivos, WhatsApp, correo…
 * En un navegador normal (pruebas) se descarga como siempre.
 */
import { Capacitor } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

export async function guardarArchivo(nombre: string, texto: string) {
  if (!Capacitor.isNativePlatform()) {
    const url = URL.createObjectURL(new Blob([texto], { type: "application/json" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: nombre });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return;
  }
  const { uri } = await Filesystem.writeFile({
    path: nombre,
    data: texto,
    directory: Directory.Cache,
    encoding: Encoding.UTF8,
  });
  try {
    await Share.share({ title: nombre, url: uri, dialogTitle: "Guardar o enviar el respaldo" });
  } catch {
    // El usuario cerró el menú sin elegir: no es un error.
  }
}
