import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), ['API_PROXY_TARGET', 'VITE_API_URL']);
  const onPages = command === 'build' && process.env.CF_PAGES === '1';
  const value = env.VITE_API_URL?.trim();
  const api = value ? URL.parse(value) : null;
  if ((value || onPages) && (!api || !['http:', 'https:'].includes(api.protocol) ||
      (onPages && api.protocol !== 'https:') || api.username || api.password ||
      api.search || api.hash || api.pathname.replace(/\/+$/, ''))) {
    throw new Error('Configura VITE_API_URL con el origen de la API, por ejemplo https://tu-api.onrender.com. Cloudflare Pages requiere HTTPS.');
  }

  const proxy = { '/api': env.API_PROXY_TARGET || 'http://127.0.0.1:3001' };
  return {
    plugins: [react(), tailwindcss()],
    define: { 'import.meta.env.VITE_API_URL': JSON.stringify(api?.origin ?? '') },
    server: { proxy },
    preview: { proxy },
  };
});
