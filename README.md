# InfoElection

InfoElection permite consultar los programas electorales incluidos en el catálogo del 29N de 2026 y comparar propuestas por tema. Las referencias enlazan a las páginas físicas de los PDF originales.

| Modo | Resultado |
| --- | --- |
| **Búsqueda semántica** | Fragmentos originales y sus referencias. Combina palabras clave, sinónimos e índices temáticos con el texto extraído de los PDF. |
| **Comparar con IA** | Resumen, propuestas por formación, similitudes y diferencias. Cada afirmación muestra sus referencias y la evidencia documental se puede desplegar. |

El frontend usa React, TypeScript, Vite y Tailwind CSS. El backend usa Node.js, Express y `pdf-parse`. Los PDF y sus metadatos se versionan en el repositorio. OpenAI y PostgreSQL se habilitan por separado.

## Desarrollo local

Usa la versión de Node.js indicada en [`.node-version`](.node-version) y ejecuta desde la raíz del repositorio.

```sh
npm ci
npm run dev
```

El frontend escucha en `http://localhost:5173` y la API en `http://127.0.0.1:3001`. Vite reenvía las peticiones de `/api` al backend. Si solo necesitas la API, ejecuta `npm start` desde la raíz. [`frontend/.env.example`](frontend/.env.example) documenta `API_PROXY_TARGET` para cambiar el destino del proxy local.

Para configurar el backend local, crea `backend/.env` a partir de [`backend/.env.example`](backend/.env.example). Los archivos de ejemplo contienen los nombres de las variables. Las credenciales se guardan en el archivo local ignorado por Git o en los secretos del servicio de despliegue.

## Configuración del backend

| Variable | Uso |
| --- | --- |
| `OPENAI_API_KEY` | Habilita el análisis con IA cuando el límite de llamadas es mayor que cero. |
| `OPENAI_MODEL` | Modelo de análisis. Por defecto, `gpt-4.1-mini`. |
| `OPENAI_DAILY_REQUEST_LIMIT` | Máximo de llamadas efectivas a OpenAI en una ventana de 24 horas. Por defecto, `30`. El valor `0` desactiva el análisis. |
| `DATABASE_URL` | Conexión a PostgreSQL para las estadísticas de temas. Con Neon, usa la URL agrupada que genera la CLI. |
| `DATABASE_URL_UNPOOLED` | Conexión directa para las migraciones de Neon. Si falta, la migración usa `DATABASE_URL`. |
| `CORS_ORIGIN` | Orígenes exactos del frontend, separados por comas. En producción usa la URL HTTPS, sin ruta ni barra final. |
| `PORT` / `HOST` | Configuración de escucha. Por defecto, puerto `3001` y host `127.0.0.1` en local o `0.0.0.0` en producción. Render proporciona `PORT`. |
| `TRUST_PROXY` | Número de saltos de proxy en los que confía Express. El Blueprint de Render configura `1` para los límites por IP. |
| `DATA_DIR` | Directorio de escritura para la caché de PDF y el registro del límite de IA. Por defecto, `backend/data`. |
| `TEST_DATABASE_URL` | Conexión a una base de pruebas. Solo se usa en el conjunto de tests de PostgreSQL. |

### Estadísticas de temas

Con el repositorio vinculado a Neon, ejecuta `neon deploy` desde la raíz. La CLI guarda `DATABASE_URL` y `DATABASE_URL_UNPOOLED` en `.env.local` o en `.env` si ya existe. Express conserva el controlador `pg` y usa la URL agrupada en las peticiones. La migración usa la conexión directa. [Conexión a PostgreSQL con Neon](https://neon.com/docs/connect/connect-from-any-app) · [Conexiones agrupadas](https://neon.com/docs/connect/connection-pooling)

El backend lee primero las variables del proceso, luego `.env.local` y `.env` de la raíz, y finalmente `backend/.env`. Aplica la migración desde la raíz del repositorio. Puede volver a ejecutarse con datos existentes.

```sh
npm run db:migrate -w backend
```

Cada comparación completada intenta registrar una consulta mediante un incremento atómico en PostgreSQL. El contador agrupa variantes de mayúsculas y espacios. El ranking público se ordena por frecuencia descendente y, en caso de empate, por tema. Si PostgreSQL está sin configurar o no está disponible, las comparaciones siguen funcionando y las rutas de estadísticas responden con `503`.

El frontend consulta hasta cuatro entradas. Con al menos cuatro temas distintos, muestra los tres más consultados antes de la metodología. Elegir uno rellena el comparador.

### Evidencia y consumo de IA

El análisis reutiliza la recuperación de fragmentos. Envía el tema y hasta seis fragmentos por programa a OpenAI en una sola llamada. El servidor coteja hasta tres citas por formación con el texto recuperado y sus páginas. Las similitudes y diferencias requieren referencias verificadas de al menos dos programas. Una consulta con evidencia insuficiente se indica expresamente en la interfaz.

La API admite hasta 30 consultas por IP cada cinco minutos y hasta cinco solicitudes de análisis con IA por IP cada 15 minutos. Las consultas de análisis sin fragmentos evitan la llamada a OpenAI. Un análisis idéntico reutiliza su resultado durante una hora en la misma instancia. El presupuesto de llamadas se registra en `analysis-budget.json` dentro de `DATA_DIR`.

## API HTTP

| Método y ruta | Resultado |
| --- | --- |
| `GET /api/health` | Estado del proceso. |
| `GET /api/programs` | Catálogo de programas e indicador de disponibilidad de IA. |
| `GET /api/programs/:id/pdf` | PDF original. El lector puede abrir una página con `#page=N`. |
| `POST /api/compare` | Resultados del tema por programa. Acepta entre uno y cuatro identificadores distintos y un tema de 2 a 80 caracteres. |
| `GET /api/statistics/topics` | Todos los temas registrados y sus frecuencias. |
| `GET /api/statistics/topics/top?limit=3` | Temas más consultados. Acepta un límite de 1 a 5 y devuelve hasta cinco si se omite. |

Ejemplo de búsqueda de fragmentos contra la API local.

```sh
curl -fsS http://127.0.0.1:3001/api/compare \
  -H 'Content-Type: application/json' \
  -d '{"programIds":["pp","psoe"],"topic":"alquiler","mode":"excerpts"}'
```

Usa `mode: "analysis"` para solicitar la síntesis con IA. Las rutas de estadísticas devuelven `topics` con `topic`, `total_searches` y `updated_at`.

## Pruebas

Ejecuta estos comandos desde la raíz.

| Comando | Cobertura |
| --- | --- |
| `npm test` | Recuperación por sinónimos, relevancia, integridad de los PDF e índices, verificación de citas y síntesis con OpenAI simulado. |
| `npm run test:db` | Migración, API de estadísticas, escrituras concurrentes, orden del ranking y continuidad de las comparaciones si falla el contador. |
| `npm run build` | Comprobación de TypeScript y compilación en `frontend/dist`. |
| `npm audit --omit=dev --workspace backend` | Avisos de seguridad de las dependencias de producción del backend. |
| `npm audit --workspace frontend` | Avisos de seguridad del frontend y de sus herramientas de compilación. |

Para `npm run test:db`, configura `TEST_DATABASE_URL` con una base PostgreSQL de pruebas cuyo usuario pueda crear esquemas. La suite crea y elimina un esquema propio, usa puertos libres y simula OpenAI. `npm test` se puede ejecutar sin PostgreSQL ni credenciales de OpenAI.

Para revisar la compilación del frontend en local, arranca la API con `npm start` en una terminal. En otra terminal, compila y sirve el resultado desde la raíz.

```sh
npm run build
npm run preview -w frontend
```

Abre `http://localhost:4173` y comprueba la selección de programas, una búsqueda semántica y sus enlaces a las páginas de los PDF. El botón de análisis con IA se habilita cuando el catálogo indica que la API ofrece ese modo.

## Despliegue

### Backend en Render

Crea un servicio web Node.js con [`render.yaml`](render.yaml) o usa esta configuración en Render. El directorio raíz debe ser el del repositorio, donde están el lockfile y los workspaces. [Servicios web de Render](https://render.com/docs/web-services) · [Soporte para monorepos](https://render.com/docs/monorepo-support)

| Ajuste | Valor |
| --- | --- |
| Directorio raíz | Raíz del repositorio |
| Comando de compilación | `npm ci --omit=dev --workspace backend` |
| Comando de arranque | `npm start` |
| Ruta de salud | `/api/health` |
| Entorno | `NODE_ENV=production` y `TRUST_PROXY=1` |
| Origen del frontend | `CORS_ORIGIN=https://infoelection.pages.dev` |

Configura `OPENAI_API_KEY` y la `DATABASE_URL` agrupada de Neon como secretos del servicio si habilitas esas funciones. En el plan gratuito, ejecuta la migración desde tu equipo con la URL directa de Neon. Render ofrece comandos de predespliegue en los servicios de pago. [Fases del despliegue en Render](https://render.com/docs/deploys)

Después del despliegue, comprueba el estado y el catálogo con la URL pública del servicio.

```sh
curl -fsS https://infoelection-api.onrender.com/api/health
curl -fsS https://infoelection-api.onrender.com/api/programs
```

### Frontend en Cloudflare Pages

| Ajuste | Valor |
| --- | --- |
| Directorio raíz | Raíz del repositorio |
| Comando de compilación | `npm run build` |
| Directorio de salida | `frontend/dist`, también indicado en [`wrangler.toml`](wrangler.toml) |
| Versión de Node.js | La indicada en [`.node-version`](.node-version) |
| API por defecto | `https://infoelection-api.onrender.com` |
| Variable opcional | `VITE_API_URL` para usar otro origen HTTPS |

Cloudflare Pages usa por defecto la API de InfoElection en Render. Si quieres usar otro backend en producción o en las vistas previas, configura `VITE_API_URL` con su origen HTTPS, sin el sufijo `/api`. La URL se incorpora al JavaScript público en cada compilación. Las credenciales de OpenAI y Neon pertenecen al backend. [Configuración de compilación de Pages](https://developers.cloudflare.com/pages/configuration/build-configuration/) · [Variables de Vite](https://vite.dev/guide/env-and-mode)

Añade el origen publicado del frontend a `CORS_ORIGIN` en la API. Si usas varios dominios o vistas previas, añade sus orígenes exactos separados por comas. [`frontend/public/_headers`](frontend/public/_headers) aplica en Pages la política contra la incrustación en marcos y la caché de los recursos con huella de compilación. [Cabeceras de Pages](https://developers.cloudflare.com/pages/configuration/headers/)

#### Cookies y Google Analytics

El pie de página enlaza a `/politica-de-cookies`. Para habilitar la medición, configura `VITE_COOKIE_PUBLISHER` con el nombre público que identifica a la persona responsable en las variables de compilación de Cloudflare Pages y vuelve a desplegar. El valor aparece en el aviso y la política. Si la variable está vacía, la medición está desactivada.

La propiedad `G-PJD1B4BH5E` se carga tras aceptar las cookies de análisis. La elección se recuerda durante 180 días y se puede cambiar desde el pie de página. [Guía sobre el uso de las cookies de la AEPD](https://www.aepd.es/guias/guia-cookies.pdf) · [Modo de consentimiento básico de Google](https://developers.google.com/tag-platform/security/concepts/consent-mode)

## Documentos y almacenamiento

- [`backend/pe/catalog.json`](backend/pe/catalog.json) identifica los PDF del catálogo, su edición y número de páginas.
- [`backend/pe/topic-index/`](backend/pe/topic-index/) contiene el diccionario, los índices temáticos y el manifiesto de verificación. Al sustituir un PDF, actualiza su catálogo, índice, secciones y manifiesto.
- El texto extraído se guarda en `DATA_DIR/index` a partir de la primera consulta. El registro del límite diario se conserva en el mismo directorio base y la caché de resultados de IA vive en memoria.

El Blueprint usa una instancia gratuita de Render con almacenamiento de archivos efímero. El índice y el registro del límite de IA pueden perderse tras reinicios o despliegues. Para conservar ambos, usa un plan compatible con disco persistente y configura `DATA_DIR` en la ruta de montaje. El límite basado en JSON está diseñado para una instancia del backend. [Discos persistentes en Render](https://render.com/docs/disks)
