// ============================================
// Vite Configuration
// Handles: development, local, and production
// ============================================

import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'fs';

export default defineConfig(({ mode }) => {
  // Load env variables based on current mode
  // mode = 'development' | 'production'
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [react()],

    // ============================================
    // Path aliases — cleaner imports
    // Instead of: '../../components/Button'
    // Use: '@/components/Button'
    // ============================================
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, './src'),
      },
    },

    // ============================================
    // Dev Server Configuration
    // ============================================
    server: {
      // Port for local development
      port: 5173,

      // Allow connections from ngrok/external tunnels
      host: true,

      // Vite blocks unknown Host headers. A tunnel (Cloudflare / ngrok) has a random
      // hostname, so allow it. This only affects the dev server.
      allowedHosts: true,

      // HTTPS — the Shopify admin (https) refuses to embed plain http://
      // iframes ("This content is blocked..."), so the dev server must serve
      // TLS itself for the no-tunnel localhost flow. Uses the mkcert cert the
      // Shopify CLI generated and trusted (Extension/.shopify/localhost.pem,
      // SAN: DNS:localhost). If those files are missing, fall back to plain
      // HTTP (tunnel workflows do not need TLS here).
      ...(fs.existsSync('../Extension/.shopify/localhost.pem')
        ? {
          https: {
            key: fs.readFileSync('../Extension/.shopify/localhost-key.pem'),
            cert: fs.readFileSync('../Extension/.shopify/localhost.pem'),
          },
        }
        : {}),

      // ============================================
      // Proxy API calls to Express backend
      // Avoids CORS issues in development
      // All /api and /auth calls go to backend
      // ============================================
      proxy: {
        '/api': {
          target: env.VITE_BACKEND_URL || 'http://localhost:3000',
          changeOrigin: true,
          secure: false,
        },
        // Staff routes (phases F2 to F4). Added now so the proxy is ready.
        '/internal': {
          target: env.VITE_BACKEND_URL || 'http://localhost:3000',
          changeOrigin: true,
          secure: false,
        },
        // App Proxy (theme extension calls the backend). Forwarded so one
        // tunnel/host can serve the frontend, the API and the proxy.
        '/proxy': {
          target: env.VITE_BACKEND_URL || 'http://localhost:3000',
          changeOrigin: true,
          secure: false,
        },
        '/auth': {
          target: env.VITE_BACKEND_URL || 'http://localhost:3000',
          changeOrigin: true,
          secure: false,
        },
        '/webhooks': {
          target: env.VITE_BACKEND_URL || 'http://localhost:3000',
          changeOrigin: true,
          secure: false,
        },
      },
    },

    // ============================================
    // Preview Server (npm run preview)
    // Simulates production build locally
    // ============================================
    preview: {
      port: 4173,
      host: true,
    },

    // ============================================
    // Build Configuration (production)
    // ============================================
    build: {
      outDir: 'dist',
      sourcemap: mode !== 'production', // Source maps in dev only
      minify: mode === 'production',    // Minify in production only

      rollupOptions: {
        output: {
          // Split vendor chunk for better caching.
          // Note: Polaris and App Bridge are no longer bundled here —
          // they're loaded via CDN <script> tags in index.html (see
          // "Adding Polaris to your app" in the Shopify docs), so there's
          // nothing Shopify-related left for Rollup to chunk.
          manualChunks(id) {
            if (/node_modules\/(react|react-dom|react-router-dom)\//.test(id)) {
              return 'react';
            }
          },
        },
      },
    },

    // ============================================
    // Environment variable handling
    // Only VITE_ prefixed vars are exposed
    // to the browser
    // ============================================
    define: {
      __DEV__: mode === 'development',
      __PROD__: mode === 'production',
    },
  };
});
