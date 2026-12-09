/**
 * Tiempo real dentro del celular. El backend emite con `gateway.server.emit`
 * y el frontend escucha con un objeto parecido al socket de socket.io
 * (on/off/connected), así lib/socket.ts casi no cambia.
 */
type Oyente = (payload: unknown) => void;
const oyentes = new Map<string, Set<Oyente>>();

export const servidorLocal = {
  emit(evento: string, payload: unknown = {}) {
    // Después de responder la petición, como haría la red.
    setTimeout(() => oyentes.get(evento)?.forEach((f) => f(payload)), 0);
    return true;
  },
};

export const socketLocal = {
  connected: true,
  on(evento: string, f: Oyente) {
    if (!oyentes.has(evento)) oyentes.set(evento, new Set());
    oyentes.get(evento)!.add(f);
    return socketLocal;
  },
  off(evento: string, f: Oyente) {
    oyentes.get(evento)?.delete(f);
    return socketLocal;
  },
};
