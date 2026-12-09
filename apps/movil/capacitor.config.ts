import type { CapacitorConfig } from "@capacitor/cli";

/**
 * App Android "Mi Tiendita" (sin internet). www/ lo arma `pnpm build`
 * (scripts/build-api.mjs + build-web.mjs); ver README.md.
 */
const config: CapacitorConfig = {
  appId: "com.mitiendita.inventario",
  appName: "Mi Tiendita",
  webDir: "www",
  android: {
    // La app no necesita contenido http (todo es local).
    allowMixedContent: false,
  },
};

export default config;
