import { fileURLToPath, URL } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

function splitPortalEntryPlugin(mode) {
  const entryHtml = mode === 'admin' ? '/admin.html' : '/customer.html';
  return {
    name: 'split-portal-entry',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (req.url === '/' || req.url === '/index.html') {
          req.url = entryHtml;
        }
        next();
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const isSplitApp = mode === 'customer' || mode === 'admin';
  const port = mode === 'admin' ? 5174 : 5173;
  const proxy = Object.fromEntries(['/api', '/uploads'].map(prefix => [prefix, {
    target: env.VITE_BACKEND_URL || 'http://127.0.0.1:8082',
    changeOrigin: true,
  }]));

  const customerHtml = fileURLToPath(new URL('./customer.html', import.meta.url));
  const adminHtml = fileURLToPath(new URL('./admin.html', import.meta.url));
  const rollupInput = mode === 'admin'
    ? { admin: adminHtml }
    : mode === 'customer'
      ? { customer: customerHtml }
      : { customer: customerHtml, admin: adminHtml };

  return {
    plugins: [react(), splitPortalEntryPlugin(mode)],
    resolve: {
      alias: {
        '@customer': fileURLToPath(new URL('./src/customer', import.meta.url)),
        '@admin': fileURLToPath(new URL('./src/admin', import.meta.url)),
      },
    },
    build: {
      rollupOptions: {
        input: rollupInput,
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
