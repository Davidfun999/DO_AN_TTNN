import { fileURLToPath, URL } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const isSplitApp = mode === 'customer' || mode === 'admin';
  const port = mode === 'admin' ? 5174 : 5173;
  const proxy = Object.fromEntries(['/api', '/uploads'].map(prefix => [prefix, {
    target: env.VITE_BACKEND_URL || 'http://127.0.0.1:8082', changeOrigin: true,
  }]));

  return {
    plugins: [react()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      host: '127.0.0.1',
      ...(isSplitApp ? { port, strictPort: true } : {}),
      proxy,
    },
    preview: { host: '127.0.0.1', proxy },
  };
});
