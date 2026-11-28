import { loadEnvFile } from 'node:process';
import { fileURLToPath } from 'node:url';

// Shell variables take precedence. Neon writes its connection URLs at the workspace root.
for (const file of ['../../.env.local', '../../.env', '../.env']) {
  try {
    loadEnvFile(fileURLToPath(new URL(file, import.meta.url)));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

export function databaseUrl(name = 'DATABASE_URL') {
  const value = process.env[name]?.trim();
  const url = URL.parse(value ?? '');
  if (url?.hostname.endsWith('.neon.tech') && url.searchParams.get('sslmode') === 'require') {
    // Preserve certificate and hostname verification across pg versions.
    url.searchParams.set('sslmode', 'verify-full');
    return url.href;
  }
  return value;
}
