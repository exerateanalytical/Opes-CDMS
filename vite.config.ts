import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

const PWA_MANIFEST = {
  id: '/',
  name: 'OPES CDMS',
  short_name: 'OPES CDMS',
  description:
    'Healthcare Document Management System (DMS) for clinical forms, admin workflows, QR-verified printouts, e-signatures, versioning, and offline access.',
  theme_color: '#0F2942',
  background_color: '#FFFFFF',
  display: 'standalone' as const,
  start_url: '/',
  scope: '/',
  icons: [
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
};

export default defineConfig(({command}) => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      ...(command === 'build'
        ? [
            VitePWA({
              registerType: 'autoUpdate',
              includeAssets: ['icon.svg', 'apple-touch-icon.png'],
              manifest: PWA_MANIFEST,
              workbox: {
                maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
                globPatterns: ['**/*.{js,css,html,ico,png,svg,jpg,woff,woff2}'],
                globIgnores: ['assets/aistudio/**'],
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
                      cacheableResponse: {statuses: [0, 200]},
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
                      cacheableResponse: {statuses: [0, 200]},
                    },
                  },
                  {
                    urlPattern: /^\/api\/v1\/(departments|openapi\.json)$/i,
                    handler: 'NetworkFirst',
                    options: {
                      cacheName: 'clinical-catalog-cache',
                      networkTimeoutSeconds: 4,
                      expiration: {
                        maxEntries: 30,
                        maxAgeSeconds: 60 * 60 * 24 * 7,
                      },
                      cacheableResponse: {statuses: [0, 200]},
                    },
                  },
                ],
              },
              devOptions: {
                enabled: false,
                type: 'module',
              },
            }),
          ]
        : [
            // Safe PWA dev shim: serves /manifest.webmanifest in dev without invoking
            // vite-plugin-pwa's HMR import.meta.hot.send() hook (which throws
            // SendBeforeConnectError in Vite 8 when HMR is disabled or before WS connect)
            // and neutralizes any stale cached /@vite-plugin-pwa/pwa-entry-point-loaded
            // or /dev-sw.js requests from earlier browser sessions.
            {
              name: 'safe-pwa-dev-shim',
              apply: 'serve' as const,
              transformIndexHtml(html: string) {
                if (html.includes('rel="manifest"')) return html;
                return html.replace(
                  '</head>',
                  '    <link rel="manifest" href="/manifest.webmanifest" />\n  </head>',
                );
              },
              configureServer(server: {
                middlewares: {
                  use: (
                    fn: (
                      req: {url?: string},
                      res: {
                        statusCode: number;
                        setHeader: (k: string, v: string) => void;
                        end: (body: string) => void;
                      },
                      next: () => void,
                    ) => void,
                  ) => void;
                };
              }) {
                server.middlewares.use((req, res, next) => {
                  const pathname = (req.url || '').split('?')[0];
                  if (pathname === '/manifest.webmanifest') {
                    res.statusCode = 200;
                    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
                    res.end(JSON.stringify(PWA_MANIFEST, null, 2));
                    return;
                  }
                  if (pathname === '/@vite-plugin-pwa/pwa-entry-point-loaded') {
                    res.statusCode = 200;
                    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
                    res.setHeader('Cache-Control', 'no-store');
                    res.end('export default function registerDevSW() {}\n');
                    return;
                  }
                  if (pathname === '/dev-sw.js') {
                    res.statusCode = 200;
                    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
                    res.setHeader('Cache-Control', 'no-store');
                    res.end(
                      'self.addEventListener("install", () => self.skipWaiting());\n' +
                        'self.addEventListener("activate", (event) => {\n' +
                        '  event.waitUntil(self.registration.unregister());\n' +
                        '});\n',
                    );
                    return;
                  }
                  next();
                });
              },
            },
          ]),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react', 'recharts'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
