# InfoElection

Aplicación en español para consultar programas electorales y comparar propuestas por tema. El catálogo inicial se basa en los cuatro PDF aportados en [`backend/pe`](backend/pe). Las referencias indican el número de página del archivo PDF.

El frontend usa React, TypeScript, Vite y Tailwind CSS. La API usa Node.js, Express y `pdf-parse`. Los metadatos y el texto extraído se guardan en JSON. La API de OpenAI genera análisis a partir de fragmentos recuperados y cada propuesta publicada incluye una cita contrastable.

## Desarrollo local

Con Node.js 22.13 o superior, ejecuta desde la raíz:

```sh
npm ci
npm run dev
```

La aplicación está en `http://localhost:5173` y la API escucha en `http://127.0.0.1:3001`. El proxy de Vite conecta ambos servicios. El catálogo, la subida local y la búsqueda de fragmentos funcionan desde el primer arranque. Usa `npm run build` para verificar TypeScript y compilar el frontend en `frontend/dist`.

Para habilitar el análisis, copia [`backend/.env.example`](backend/.env.example) a `backend/.env`, configura `OPENAI_API_KEY` y reinicia la API. El modelo se puede cambiar con `OPENAI_MODEL`. La clave reside en el backend. Al elegir **Analizar con IA**, se envían el tema, los fragmentos recuperados y los identificadores de sus documentos a OpenAI. [Guía de la API de OpenAI](https://developers.openai.com/api/docs/quickstart)

## Cloudflare Pages y Render

1. Crea el servicio web de Render desde [`render.yaml`](render.yaml), o usa los comandos de compilación y arranque del archivo al configurarlo manualmente. Configura `OPENAI_API_KEY` si quieres habilitar el análisis. [Node y Express en Render](https://render.com/docs/deploy-node-express-app)
2. Conecta el mismo repositorio a un proyecto de **Cloudflare Pages**. Usa la raíz del repositorio, `npm run build` como comando de compilación y `frontend/dist` como directorio de salida. Configura `VITE_API_URL` con la URL HTTPS del backend. El archivo [`wrangler.toml`](wrangler.toml) permite también desplegar `frontend/dist` con la CLI de Pages. [React en Cloudflare Pages](https://developers.cloudflare.com/pages/framework-guides/deploy-a-react-site/)
3. Configura `CORS_ORIGIN` en Render con el origen HTTPS del frontend. Para permitir varios orígenes exactos, sepáralos con comas. Redepliega cada servicio tras configurar sus variables.

## Almacenamiento

El catálogo base está en `backend/pe/catalog.json`. Por defecto, el texto de los programas iniciales se indexa en la primera consulta y se conserva en `backend/data/index`. Las nuevas cargas guardan el PDF original, sus metadatos y el texto por página en `backend/data/uploads`. `DATA_DIR` cambia la carpeta de escritura. `ALLOW_UPLOADS` controla la posibilidad de añadir documentos al catálogo compartido.

El Blueprint usa el plan gratuito de Render con disco efímero y la subida pública desactivada. Para conservar cargas entre despliegues y reinicios, adjunta un disco persistente en un plan compatible y configura `DATA_DIR` en su ruta de montaje antes de habilitar `ALLOW_UPLOADS=true`. El almacenamiento JSON está diseñado para una instancia de la API. [Discos persistentes de Render](https://render.com/docs/disks)
