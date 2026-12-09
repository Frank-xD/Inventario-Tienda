/**
 * Reemplazo de @nestjs/websockets: no hay socket.io en el celular. src/app.ts
 * le pone a cada gateway un `server` local que reparte los eventos al
 * frontend (src/eventos.ts).
 */
export const WebSocketGateway = (_opciones?: unknown): ClassDecorator => () => {};
export const WebSocketServer = (): PropertyDecorator => () => {};
export type OnGatewayConnection = unknown;
