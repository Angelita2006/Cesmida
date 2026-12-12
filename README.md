# Cesmida

Aplicación personal para despensa, compras semanales, recetas y finanzas. Usa Expo/React Native para Android y web, FastAPI para la API y PostgreSQL para los datos.

## Producción autoalojada con Docker

La instalación despliega tres servicios: web con Nginx, API y PostgreSQL. La base vive en un volumen Docker persistente y se inicializa con tablas, tipos, vistas e informes; el puerto PostgreSQL solo queda dentro de la red privada de Docker.

En **Despensa**, registra cada alimento con una cantidad actual, una unidad base (por ejemplo, latas, rebanadas, g o ml) y, si quieres, una cantidad ideal. En **Recetas**, elige alimentos de tu despensa y define cantidades con esas mismas unidades. Al marcar una receta como cocinada se descuentan sus ingredientes. **Compra** genera la diferencia entre la cantidad ideal y lo que tienes.

1. Instala Docker Desktop en Windows o Docker Engine en tu servidor Linux.
2. Copia .env.example como .env y cambia POSTGRES_PASSWORD por una clave aleatoria larga.
3. Arranca en la carpeta Cesmida con el comando: docker compose up -d --build
4. Abre http://localhost:8088. La API está disponible bajo /api; su estado se consulta en /api/health.

La versión web se puede instalar como aplicación de escritorio desde Microsoft Edge o Chrome: abre Cesmida por HTTPS en el dominio del servidor y elige Instalar Cesmida en el menú del navegador. En Android, abre la dirección del PC desde el móvil conectado a la misma red. Para instalar la PWA, sirve la web por HTTPS y elige **Añadir a pantalla de inicio**; la sincronización requiere que el PC y el servidor estén encendidos.

Para generar el instalador de escritorio Windows: desde `frontend`, ejecuta `npm run build:desktop`. El instalador `.exe` aparece en `frontend/desktop-release`; al abrir Cesmida, iniciará Docker Compose y la API cuando Docker Desktop y su motor Linux estén disponibles. El instalador se configura para iniciarse al iniciar sesión en Windows.

Para generar una APK Android instalable: desde `frontend`, ejecuta primero `npx eas-cli login` y después `npm run build:android`. La APK se construye con Expo Application Services y requiere una cuenta Expo. Para usar el backend del PC desde la app Android nativa, configura `EXPO_PUBLIC_API_URL` con `http://IP-LOCAL-DEL-PC:8001` durante la compilación. La APK y la PWA móvil se conectan al servidor del PC; ese servidor debe estar funcionando en la misma red.

## Publicar la web y distribuir las aplicaciones

La web puede publicarse gratis en Vercel usando el subdominio que proporciona (`*.vercel.app`); no hace falta comprar un dominio. La configuración de Vercel usa `frontend/vercel.json`, con el comando `npm run build:web` y la salida estática `dist`.

Para habilitar cuentas y datos separados por usuario, configura primero la infraestructura:

1. Crea un proyecto Supabase. En **SQL Editor**, ejecuta el contenido de `database/init.sql`. Al arrancar, la API aplica la migración `backend/app/migrations/001_user_isolation.sql`, que activa el aislamiento por cuenta mediante PostgreSQL RLS.
2. En Supabase Auth, configura la URL de sitio y las URL de redirección con la dirección `https://<tu-proyecto>.vercel.app`.
3. Importa el repositorio en Render usando el blueprint `render.yaml`. En el servicio, configura `DATABASE_URL` con la URL PostgreSQL del **Session Pooler** de Supabase, el prefijo `postgresql+psycopg://` y `sslmode=require`; `SUPABASE_URL` con la URL del proyecto Supabase; y `ALLOWED_ORIGINS` con el origen exacto de Vercel. No publiques el puerto PostgreSQL.
4. Si el proyecto Supabase todavía firma JWT con HS256, añade `SUPABASE_JWT_SECRET` como variable privada del servicio Render. No pongas este secreto en Vercel.
5. En Vercel, configura `EXPO_PUBLIC_API_URL` con la URL HTTPS del servicio Render, `EXPO_PUBLIC_AUTH_REQUIRED=true`, `EXPO_PUBLIC_SUPABASE_URL` con la URL Supabase y `EXPO_PUBLIC_SUPABASE_ANON_KEY` con la clave pública `anon`/publishable. Vuelve a desplegar.

La API exige sesiones Supabase y aplica políticas RLS; la conexión PostgreSQL privada solo se configura en Render. Nunca pongas `DATABASE_URL`, contraseñas de base de datos ni claves `service_role` en variables `EXPO_PUBLIC_*` o en Vercel. Esta configuración empieza con una base online vacía; no importa los datos de Docker local. El plan gratuito de Render puede suspender el servicio cuando está inactivo, por lo que la primera petición puede tardar en responder.

Android puede conectarse a la misma API si se compila con `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_AUTH_REQUIRED=true`, `EXPO_PUBLIC_SUPABASE_URL` y `EXPO_PUBLIC_SUPABASE_ANON_KEY`. El instalador de escritorio actual inicia una base de datos local con Docker y no sincroniza con la cuenta online.

La página `/downloads` enlaza a **GitHub Releases**. Para distribuir las aplicaciones, crea una versión en GitHub y adjunta sus instaladores:

- **Android:** desde `frontend`, ejecuta `npx eas-cli login` y `npm run build:android`; descarga la APK generada por EAS y adjúntala a la versión de GitHub.
- **Windows:** desde `frontend`, ejecuta `npm run build:desktop`; adjunta `frontend/desktop-release/Cesmida-Setup-1.0.0-x64.exe` a la versión. El instalador actual requiere Docker Desktop.

La APK necesita una URL de API HTTPS configurada mediante `EXPO_PUBLIC_API_URL` durante la compilación. No distribuyas una APK que apunte a `localhost` o a una IP local. La versión de escritorio actual inicia una API y base de datos locales con Docker, por lo que sus datos no se sincronizan automáticamente con la web ni con Android.

Para un despliegue autoalojado tradicional, apunta el dominio del servidor a Docker y termina HTTPS con Caddy, Nginx o un proxy TLS equivalente. Añade el origen HTTPS a `ALLOWED_ORIGINS`. No expongas el puerto 5432 de PostgreSQL.

## Android y desarrollo local

Desde `frontend`, ejecuta `npm install` y `npm run android` o `npm run web`. Con Docker Compose, la API queda disponible en `http://localhost:8001`, y Expo Web puede abrirse en `http://localhost:8081`. Si ejecutas la API manualmente desde `backend`, copia `.env.example` como `.env`, deja `AUTH_REQUIRED=false`, usa Python 3.12, instala `requirements.txt` y ejecuta `uvicorn app.main:app --reload --host 0.0.0.0 --port 8001`. En un móvil físico, configura `EXPO_PUBLIC_API_URL` con `http://IP-LOCAL-DEL-PC:8001`.

## Datos y copias de seguridad

La base Docker se llama houseStore, es independiente de cualquier PostgreSQL instalado en Windows, y guarda tus datos en el volumen cesmida_postgres. La primera inicialización crea la estructura y categorías de finanzas. Las tablas vacías no inventan alimentos ni movimientos.

Copia de seguridad manual desde PowerShell: docker compose exec -T db pg_dump -U cesmida houseStore > cesmida-backup.sql

Al restaurar, conserva el volumen anterior o restaura el volcado. El script de inicialización solo se ejecuta cuando Docker crea un volumen vacío.
