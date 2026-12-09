# Mi Tiendita · App Android sin internet

App Android **independiente**: no necesita servidor ni internet. Todo el
sistema (frontend y backend) corre dentro del celular y los datos se guardan
en el propio celular. Es independiente del despliegue en línea (rama
`deploy/produccion`): no lo usa ni lo modifica.

## Cómo funciona

| Pieza | En línea (Render + Supabase) | En la app |
|---|---|---|
| Pantallas | `apps/frontend` | El mismo frontend, exportado como sitio estático con `NEXT_PUBLIC_MODO_LOCAL=1` |
| API | NestJS en Render | **El mismo código** de `apps/backend/src`, compilado y ejecutado dentro del WebView |
| Base de datos | PostgreSQL en Supabase | PostgreSQL de verdad compilado a WebAssembly ([PGlite](https://pglite.dev)), guardado en el almacenamiento de la app |
| Migraciones, triggers, vistas | `apps/backend/prisma/migrations` | Las mismas, se aplican al abrir la app |
| Tiempo real | Socket.IO | Eventos dentro de la app (`src/eventos.ts`) |

`src/` tiene solo el "pegamento":

- `nest/`: reemplazos mínimos de `@nestjs/*`, `node:crypto` y `Buffer`, para que el backend corra en el navegador sin cambios.
- `app.ts`: recorre los `@Module` del backend, crea los servicios con sus dependencias y registra las rutas.
- `router.ts`: recibe las peticiones del frontend (`/api/...`) y devuelve un `Response` como la API en línea. Valida con los mismos esquemas zod y traduce los errores de Prisma con el mismo filtro.
- `db.ts`: abre PGlite y aplica las migraciones.
- `prisma.service.ts`: el mismo `PrismaClient`, pero generado para navegador y conectado a PGlite.
- `fotos.ts`: las fotos llegan al frontend como URLs `blob:`.
- `respaldo.ts`: exportar e importar todos los datos, y traerlos de Supabase.

Cuando cambia el backend o el frontend, la app se vuelve a armar con lo nuevo; no hay que tocar nada aquí.

## Primer uso

Al abrir la app por primera vez se elige con qué datos empezar:

1. **Traer mis datos del sistema en línea.** Lee todas las tablas desde la API REST de Supabase y las copia al celular. Necesita internet solo esa vez y no cambia nada en el sistema en línea. Pide:
   - la **URL del proyecto**, `https://xxxx.supabase.co`, que está en Supabase → *Project Settings* → *Data API* / *API Keys*;
   - la clave **secret** (o **service_role**).
2. **Restaurar un respaldo** (`.json` hecho desde la app).
3. **Empezar sin datos.**

La contraseña es la misma del sistema en línea si se cambió desde *Configuración*. Si no, es `adm1234`.

## Respaldos

En **Configuración → Datos del celular**:

- **Hacer un respaldo:** crea un `.json` con todo y abre "Compartir", para guardarlo en Drive, Archivos, WhatsApp o donde quieras. Hazlo seguido: si se desinstala la app o se cambia de celular, con ese archivo se recupera todo.
- **Restaurar un respaldo** / **Traer del sistema en línea:** reemplazan **todos** los datos del celular.

## Instalar en el celular

Cada push a la rama `app-android` arma el APK con GitHub Actions (`.github/workflows/app-android.yml`) y lo publica en **Releases** del repositorio. Desde el celular:

1. Abre la página de Releases y toca el `.apk` de la versión más reciente.
2. Acepta "Instalar apps desconocidas" para el navegador.

Las versiones nuevas se instalan encima y conservan los datos, siempre que estén firmadas con la misma llave.

### Llave de firma (una sola vez)

Agrega en GitHub → *Settings* → *Secrets and variables* → *Actions*:

| Secreto | Contenido |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | El archivo `.keystore` en base64 |
| `ANDROID_KEYSTORE_PASSWORD` | Su contraseña (alias `tienda`) |

Guarda el `.keystore` y la contraseña en un lugar seguro: si se pierden, la siguiente versión no se podrá instalar encima y habrá que desinstalar (primero haz un respaldo). Sin estos secretos, el workflow arma un APK **de prueba** con una llave de depuración pública (`android/app/debug.keystore`).

## Desarrollo

```bash
pnpm install
pnpm --filter movil build:api   # backend + Prisma + PGlite → dist/local/
pnpm --filter movil build:web   # frontend en modo local + dist/local → www/
pnpm --filter movil probar      # sirve www/ en http://localhost:4300 (como en el celular)
pnpm --filter movil build       # todo lo anterior + cap sync android
```

Para compilar el APK en tu computadora necesitas Android Studio (JDK 21 y Android SDK 36): abre `apps/movil/android` y usa *Build → Build APK*.
