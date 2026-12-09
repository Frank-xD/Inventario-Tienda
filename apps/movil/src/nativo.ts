/**
 * Comportamiento de app Android:
 * - Botón "atrás": vuelve a la pantalla anterior; en la de inicio sale.
 */
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";

if (Capacitor.isNativePlatform()) {
  void App.addListener("backButton", ({ canGoBack }) => {
    // Si hay una ventana abierta (modal), el "atrás" la cierra.
    const dialogo = document.querySelector('[role="dialog"]');
    if (dialogo) {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      return;
    }
    if (canGoBack && window.location.pathname !== "/") window.history.back();
    else void App.exitApp();
  });
}
