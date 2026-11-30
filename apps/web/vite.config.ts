import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  // API_PROXY_TARGET has no VITE_ prefix, so it is never exposed to the bundle.
  const env = loadEnv(mode, import.meta.dirname, '');
  const apiTarget = env['API_PROXY_TARGET'];

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: { '@': path.resolve(import.meta.dirname, 'src') }
    },
    server: {
      port: 5173,
      // Cognito callback and logout URLs are registered for this exact port.
      strictPort: true,
      proxy: apiTarget
        ? {
            // The browser calls /api/feed, the HttpApi serves /feed.
            // Phase 5 moves routes under /api; then drop the rewrite.
            '/api': {
              target: apiTarget,
              changeOrigin: true,
              rewrite: p => p.replace(/^\/api/, '')
            }
          }
        : undefined
    }
  };
});
