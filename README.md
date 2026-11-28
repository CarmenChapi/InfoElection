# InfoElection

Aplicación en español para consultar programas electorales y comparar propuestas por tema. El catálogo reúne los cuatro PDF del 29N de 2026 aportados en [`backend/pe`](backend/pe). Las referencias indican el número de página del archivo PDF.

El frontend usa React, TypeScript, Vite y Tailwind CSS. La API usa Node.js, Express y `pdf-parse`. Los metadatos y el texto extraído se guardan en JSON. La búsqueda semántica recupera fragmentos originales. El análisis con IA los usa para redactar un resumen, presentar medidas y señalar similitudes y diferencias con referencias a las páginas del PDF.

## Desarrollo local

Con Node.js 22.13 o superior, ejecuta desde la raíz:

```sh
npm ci
npm run dev
```

La aplicación está en `http://localhost:5173` y la API escucha en `http://127.0.0.1:3001`. El proxy de Vite conecta ambos servicios. El catálogo y la búsqueda de fragmentos funcionan desde el primer arranque. Usa `node --test backend/test/search.test.js backend/test/analysis.test.js` para ejecutar los tests de búsqueda y análisis. `npm run build` verifica TypeScript y compila el frontend en `frontend/dist`.

Para habilitar el análisis, copia [`backend/.env.example`](backend/.env.example) a `backend/.env`, configura `OPENAI_API_KEY` y reinicia la API. El modelo se puede cambiar con `OPENAI_MODEL`. La clave reside en el backend. Al elegir **Comparar con IA**, se envían el tema y hasta seis fragmentos por documento a OpenAI, con sus números de página. [Guía de la API de OpenAI](https://developers.openai.com/api/docs/quickstart)

## Análisis y límites de uso

Cada consulta de análisis con evidencia usa una sola llamada a OpenAI. El servidor coteja hasta tres citas por programa y admite afirmaciones cuya evidencia referenciada supera la comprobación. Las similitudes y diferencias requieren referencias válidas de al menos dos programas. La búsqueda ignora mayúsculas y tildes, prioriza las coincidencias con la consulta e incluye sinónimos y términos relacionados del diccionario. Consulta también el texto de todas las páginas para recuperar pasajes que quedaron sin etiqueta. La app indica cuándo la información encontrada es insuficiente. Las fichas y los resultados muestran el año de la edición del PDF.

Se permiten hasta cinco solicitudes de análisis por dirección IP cada 15 minutos. `OPENAI_DAILY_REQUEST_LIMIT` limita las llamadas efectivas a OpenAI a 30 en las últimas 24 horas por defecto. El valor `0` desactiva el análisis. Una búsqueda sin fragmentos coincidentes evita la llamada, y las solicitudes de análisis idénticas reutilizan resultados durante una hora mientras siga activa la instancia. El límite global se registra en `analysis-budget.json` dentro de `DATA_DIR`. Un disco persistente conserva el registro tras reinicios y despliegues del backend.

## Estadísticas de temas

Configura `DATABASE_URL` en `backend/.env` con la URL de PostgreSQL. Ejecuta `npm run db:migrate -w backend` desde la raíz para crear la tabla `topic_statistics` y reinicia la API. En Render, configura `DATABASE_URL` como variable del servicio y ejecuta la migración contra esa base.

- `POST /api/compare` incrementa una vez el contador del tema cuando la comparación termina correctamente, tanto en la búsqueda de fragmentos como en el análisis con IA. El contador agrupa las diferencias de mayúsculas y espacios.
- `GET /api/statistics/topics` devuelve todos los temas en orden descendente por consultas.
- `GET /api/statistics/topics/top` devuelve hasta cinco temas siguiendo el mismo orden. El parámetro `limit` acepta un entero del 1 al 5. Usa `GET /api/statistics/topics/top?limit=3` para mostrar tres temas.

Ambas rutas de estadísticas devuelven un objeto `topics` con filas que incluyen `topic`, `total_searches` y `updated_at`. Un empate se ordena por nombre del tema. Si falta `DATABASE_URL`, el comparador queda disponible y las rutas de estadísticas devuelven `503`.

### Pruebas de PostgreSQL

Configura `TEST_DATABASE_URL` en `backend/.env` con una base PostgreSQL de pruebas cuyo usuario pueda crear esquemas. Desde la raíz, ejecuta `npm run test:db`. Cada ejecución crea un esquema temporal, levanta la API en un puerto libre y simula OpenAI. Al terminar, elimina el esquema y los archivos generados para la prueba.

## Cloudflare Pages y Render

1. Crea el servicio web de Render desde [`render.yaml`](render.yaml), o usa los comandos de compilación y arranque del archivo al configurarlo manualmente. Configura `OPENAI_API_KEY` si quieres habilitar el análisis. [Node y Express en Render](https://render.com/docs/deploy-node-express-app)
2. Conecta el mismo repositorio a un proyecto de **Cloudflare Pages**. Usa la raíz del repositorio, `npm run build` como comando de compilación y `frontend/dist` como directorio de salida. Configura `VITE_API_URL` con la URL HTTPS del backend. El archivo [`wrangler.toml`](wrangler.toml) permite también desplegar `frontend/dist` con la CLI de Pages. [React en Cloudflare Pages](https://developers.cloudflare.com/pages/framework-guides/deploy-a-react-site/)
3. Configura `CORS_ORIGIN` en Render con el origen HTTPS del frontend. Para permitir varios orígenes exactos, sepáralos con comas. Redepliega cada servicio tras configurar sus variables.

## Almacenamiento

El catálogo está en `backend/pe/catalog.json`. El diccionario `topics.json` y los índices temáticos de los cuatro programas se incluyen en `backend/pe/topic-index`. Las etiquetas localizan fragmentos en el texto del PDF original. Por defecto, ese texto se extrae en la primera consulta y se conserva en `backend/data/index`. `DATA_DIR` cambia la carpeta donde se guardan el índice de texto y el registro del límite de IA.

El Blueprint usa el plan gratuito de Render con disco efímero. Para conservar el índice y el registro del límite de IA entre despliegues y reinicios, adjunta un disco persistente en un plan compatible y configura `DATA_DIR` en su ruta de montaje. El almacenamiento JSON está diseñado para una instancia de la API. [Discos persistentes de Render](https://render.com/docs/disks)
