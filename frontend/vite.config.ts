import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const pagesApiOrigin = 'https://infoelection-api.onrender.com';

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), ['API_PROXY_TARGET', 'VITE_API_URL']);
  const onPages = command === 'build' && process.env.CF_PAGES === '1';
  const value = env.VITE_API_URL?.trim() || (onPages ? pagesApiOrigin : '');
  const api = value ? URL.parse(value) : null;
  if (value && (!api || !['http:', 'https:'].includes(api.protocol) ||
      (onPages && api.protocol !== 'https:') || api.username || api.password ||
      api.search || api.hash || api.pathname.replace(/\/+$/, ''))) {
    throw new Error(onPages
      ? `VITE_API_URL debe contener un origen HTTPS sin ruta. Usa ${pagesApiOrigin} como valor o deja la variable vacía.`
      : 'VITE_API_URL debe contener un origen HTTP o HTTPS sin ruta.');
  }

  const proxy = { '/api': env.API_PROXY_TARGET || 'http://127.0.0.1:3001' };
  return {
    plugins: [react(), tailwindcss()],
    define: { 'import.meta.env.VITE_API_URL': JSON.stringify(api?.origin ?? '') },
    server: { proxy },
    preview: { proxy },
  };
});
