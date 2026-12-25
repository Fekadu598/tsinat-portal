import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'logo.webp',
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'የጽናት ሕብረት ዲጂታል የመረጃ እና የሰነድ ማዕከል',
          short_name: 'ጽናት ሕብረት',
          description:
            'በአዲስ አበባ አቃቂ ቃሊቲ ክፍለ ከተማ ወረዳ 12 ብልጽግና ፓርቲ ቅርንጫፍ ጽሕፈት ቤት የጽናት ሕብረት ዲጂታል የመረጃ እና የሰነድ ማዕከል።',
          theme_color: '#2b5ea8',
          background_color: '#F8FAFC',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          lang: 'am',
          icons: [
            {
              src: '/logo.webp',
              sizes: '405x270',
              type: 'image/webp',
              purpose: 'any',
            },
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          navigateFallbackDenylist: [/^\/api\//],
          globPatterns: ['**/*.{js,css,html,ico,png,svg,jpg,jpeg,webp,woff,woff2}'],
          globIgnores: ['src/assets/**'],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      // Disables Vite's client WebSocket handshake when HMR is disabled so
      // Cloud Run / iframe preview environments do not emit WebSocket or
      // SendBeforeConnectError errors.
      {
        name: 'disable-hmr-websocket-connect',
        apply: 'serve' as const,
        transform(code: string, id: string) {
          const cleanId = id.split('?')[0].replace(/\\/g, '/');
          if (cleanId.endsWith('/vite/dist/client/client.mjs')) {
            return code
              .replace(
                'transport.connect(createHMRHandler(handleMessage));',
                '/* HMR WebSocket connection disabled */'
              )
              .replace(
                'else throw new SendBeforeConnectError("send was called before connect");',
                'else return;'
              );
          }
          return null;
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build' as const,
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            const copyDirFiles = (from: string, to: string) => {
              fs.mkdirSync(to, {recursive: true});
              for (const entry of fs.readdirSync(from, {withFileTypes: true})) {
                const srcEntry = path.join(from, entry.name);
                const destEntry = path.join(to, entry.name);
                if (entry.isDirectory()) {
                  copyDirFiles(srcEntry, destEntry);
                } else {
                  fs.copyFileSync(srcEntry, destEntry);
                }
              }
            };
            copyDirFiles(srcAssets, distAssets);
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      hmr: false as const,
      ws: false as const,
      watch: null,
      // Only used when Vite is run standalone (e.g. `npx vite`). When `server.ts`
      // mounts Vite in middlewareMode, /api is served by Express before Vite.
      proxy: {
        '/api': {
          target: process.env.API_PROXY_TARGET || 'http://127.0.0.1:3000',
          changeOrigin: false,
        },
      },
    },
  };
});
