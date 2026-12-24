import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react-swc';
import { readFileSync } from 'node:fs';
import path from 'path';
import { VitePWA } from 'vite-plugin-pwa';
import { configDefaults } from 'vitest/config';

// Git builds on Vercel do not set VITE_APP_VERSION, which left the published
// page with a literal "%VITE_APP_VERSION%" as its build revision. Fall back to
// the commit Vercel is building; an explicitly provided value always wins.
if (!process.env.VITE_APP_VERSION) {
  const vercelCommit = process.env.VERCEL_GIT_COMMIT_SHA;
  process.env.VITE_APP_VERSION =
    vercelCommit && /^[0-9a-f]{40}$/i.test(vercelCommit) ? vercelCommit.toLowerCase() : 'dev';
}

const pwaCoreStaticAssets = [
  'apple-touch-icon.png',
  'masked-icon.svg',
  'favicon/favicon-192x192.png',
  'favicon/favicon-512x512.png',
  'favicon/favicon-maskable-192x192.png',
  'favicon/favicon-maskable-512x512.png',
  'branding/chatboc-2026/chatboc-agent-launcher-static.svg',
  'chatboc_frontend_pack/branding/chatboc/avatar/chatboc-orbit-avatar.svg',
];

type PwaManifestEntry = {
  revision?: string | null;
  size: number;
  url: string;
};

type ViteManifestChunk = {
  assets?: string[];
  css?: string[];
  file: string;
  imports?: string[];
};

type ViteBuildManifest = Record<string, ViteManifestChunk>;

const normalizePwaAssetUrl = (url: string) => url.replace(/^\/+/, '').split(/[?#]/, 1)[0];

const offlineEntrySources = [
  // The public shell mounts these lazy components on its first render.
  'src/components/chat/ChatWidget.tsx',
  'src/components/chat/ProactiveBubble.tsx',
  // `/encuestas` was part of the production offline smoke. Resolve by source
  // path because Rollup may emit either `encuestas-*` or `index-*` chunks.
  'src/pages/encuestas/index.tsx',
  // Default route of the separately installed portal shell.
  'src/pages/user-portal/UserDashboardPage.tsx',
];

const keepInitialPwaShell = (manifestEntries: PwaManifestEntry[]) => {
  const indexHtml = readFileSync(path.resolve(__dirname, 'dist/index.html'), 'utf8');
  const portalHtml = readFileSync(path.resolve(__dirname, 'dist/portal/index.html'), 'utf8');
  const viteManifest = JSON.parse(
    readFileSync(path.resolve(__dirname, 'dist/.vite/manifest.json'), 'utf8'),
  ) as ViteBuildManifest;
  const manifestUrls = new Set(manifestEntries.map((entry) => normalizePwaAssetUrl(entry.url)));
  // `includeAssets` is appended by vite-plugin-pwa after this transform.
  // Keeping it out of this set prevents duplicate precache entries.
  const shellUrls = new Set<string>(['index.html', 'portal/index.html']);

  for (const html of [indexHtml, portalHtml]) {
    for (const match of html.matchAll(/\b(?:src|href)=["']\/([^"'?#]+)(?:[?#][^"']*)?["']/g)) {
      const assetUrl = normalizePwaAssetUrl(match[1]);
      // The generated root web manifest is appended after Workbox transforms.
      if (assetUrl !== 'manifest.webmanifest') shellUrls.add(assetUrl);
    }
  }

  const visitedViteEntries = new Set<string>();
  const addViteEntry = (entryKey: string) => {
    if (visitedViteEntries.has(entryKey)) return;
    visitedViteEntries.add(entryKey);

    const chunk = viteManifest[entryKey];
    if (!chunk) {
      throw new Error(`PWA shell source missing from Vite manifest: ${entryKey}`);
    }

    for (const assetUrl of [chunk.file, ...(chunk.css ?? []), ...(chunk.assets ?? [])]) {
      const normalizedUrl = normalizePwaAssetUrl(assetUrl);
      if (manifestUrls.has(normalizedUrl)) shellUrls.add(normalizedUrl);
    }

    for (const importedEntry of chunk.imports ?? []) addViteEntry(importedEntry);
  };

  for (const htmlEntryKey of ['index.html', 'portal/index.html']) {
    if (viteManifest[htmlEntryKey]) addViteEntry(htmlEntryKey);
  }
  // When two HTML shells share the same application bootstrap, Rollup may
  // expose that bootstrap as a shared manifest chunk instead of retaining an
  // `index.html` key. The URLs parsed from each generated HTML file remain the
  // source of truth, so follow every matching chunk and its imports.
  for (const [entryKey, chunk] of Object.entries(viteManifest)) {
    if (shellUrls.has(normalizePwaAssetUrl(chunk.file))) addViteEntry(entryKey);
  }
  for (const source of offlineEntrySources) addViteEntry(source);

  // Registration itself lazy-loads Workbox Window. Keeping this tiny helper
  // cached avoids noisy retry loops during an offline app-shell reload.
  for (const url of manifestUrls) {
    if (/^assets\/workbox-window\..*\.js$/.test(url)) shellUrls.add(url);
  }

  return {
    manifest: manifestEntries.filter((entry) => shellUrls.has(normalizePwaAssetUrl(entry.url))),
    warnings: [],
  };
};

const deferredModulePreloadPatterns = [
  /(^|\/)assets\/vendor-(?:compression|pdf|charts|flow|xlsx|docx|canvas-export|maplibre|google-maps)-/,
  /(^|\/)assets\/widgetCommerce-/,
  /(^|\/)assets\/ChatWidget-/,
  /(^|\/)assets\/TrackingMap-/,
  /(^|\/)assets\/MapLibreMap-/,
];

const shouldDeferModulePreload = (dependencyPath: string) =>
  deferredModulePreloadPatterns.some((pattern) => pattern.test(dependencyPath));

const institutionalDisabilityShell = () => ({
  name: 'institutional-disability-shell',
  enforce: 'post' as const,
  transformIndexHtml: {
    order: 'post' as const,
    handler(html: string, context: { filename: string }) {
      const normalizedFilename = context.filename.replaceAll('\\', '/');
      if (!normalizedFilename.endsWith('/demo/institucional/tdf-discapacidad/index.html')
          && !normalizedFilename.endsWith('/demo/evaluation/index.html')) {
        return html;
      }
      // This presentation is a separate white-label entry and must not expose
      // the global Chatboc installation manifest.
      return html.replace(/\s*<link\s+rel=["']manifest["'][^>]*>/gi, '');
    },
  },
});

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // Keep the browser-facing backend URL and the local proxy target independent.
  // This lets local QA use a same-origin `/api` base while explicitly proxying
  // requests to a Preview backend, avoiding both CORS and proxy loops.
  const backendTarget = (env.VITE_PROXY_TARGET || env.VITE_BACKEND_URL || 'https://api.chatboc.ar').replace(/\/+$/, '');
  const socketTarget = backendTarget.replace(/^http/i, 'ws');

  return {
    envPrefix: ['VITE_', 'NEXT_PUBLIC_'],
    plugins: [
      react(),
      VitePWA({
        // We manually register the service worker in index.html to avoid
        // unintentionally registering it inside the embeddable iframe.
        injectRegister: null,
        registerType: 'prompt',
        includeAssets: pwaCoreStaticAssets,
        manifest: {
          id: '/',
          name: 'Chatboc · Agentes IA con tu marca',
          short_name: 'Chatboc',
          description: 'Agentes IA con tu marca para gobiernos, colegios y empresas. Web, WhatsApp, reclamos, encuestas y CRM.',
          lang: 'es-AR',
          dir: 'ltr',
          start_url: '/?pwa=1',
          scope: '/',
          display: 'standalone',
          display_override: ['window-controls-overlay', 'standalone', 'minimal-ui'],
          orientation: 'any',
          background_color: '#ffffff',
          theme_color: '#0f62fe',
          categories: ['business', 'productivity', 'utilities'],
          icons: [
            {
              src: 'favicon/favicon-192x192.png',
              sizes: '192x192',
              type: 'image/png',
            },
            {
              src: 'favicon/favicon-512x512.png',
              sizes: '512x512',
              type: 'image/png',
            },
            {
              src: 'favicon/favicon-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
            {
              src: 'favicon/favicon-maskable-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          shortcuts: [
            {
              name: 'Abrir demo',
              short_name: 'Demo',
              description: 'Probar las demos interactivas de Chatboc.',
              url: '/demo?pwa=1',
              icons: [{ src: 'favicon/favicon-192x192.png', sizes: '192x192' }],
            },
            {
              name: 'Panel',
              short_name: 'Panel',
              description: 'Entrar al panel operativo.',
              url: '/login?pwa=1',
              icons: [{ src: 'favicon/favicon-192x192.png', sizes: '192x192' }],
            },
            {
              name: 'Seguimiento',
              short_name: 'Estado',
              description: 'Consultar estado de reclamos o pedidos.',
              url: '/tracking?pwa=1',
              icons: [{ src: 'favicon/favicon-192x192.png', sizes: '192x192' }],
            },
          ],
        },
        workbox: {
          // Keep installation fast and deterministic: cache the generated HTML
          // entry graph plus explicitly supported public offline routes.
          globPatterns: ['**/*.{js,css,html,webmanifest,ico,png,svg}'],
          manifestTransforms: [keepInitialPwaShell],
          navigateFallback: 'index.html',
          navigateFallbackDenylist: [
            /^\/(?:api|ask|archivos|public|socket\.io)(?:\/|$)/,
            /^\/(?:iframe|widget)(?:\/|$)/,
            /^\/demo\/institucional\/tdf-discapacidad(?:\/|$)/,
            /^\/widget\.js$/,
            /^\/portal(?:\/|$)/,
            // A demo link sent to a client always opens today's demo, not the one this browser kept.
            /^\/(?:comunidades|municipios|comercios|colegios)\/probar\/?$/,
            /^\/iframe\.html$/,
          ],
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: false,
          importScripts: ['sw-cache-hygiene.js'],
          globIgnores: [
            'logopro.png',
            'chatboc_widget_white_outline.png',
            'logo/chatboc_logo_original.png',
            'images/chatpos*.png',
            'images/chatcrm*.png',
            'chatboc_frontend_pack/branding/chatboc/avatar/chatboc-orbit-reference.png',
          ],
          // Precache only the initial app shell. Route-only vendors stay lazy.
          maximumFileSizeToCacheInBytes: 1024 * 1024,
          runtimeCaching: [
            {
              urlPattern: ({ request, url }) =>
                request.mode === 'navigate' && url.pathname.startsWith('/portal/'),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'portal-navigation',
                networkTimeoutSeconds: 3,
                precacheFallback: {
                  fallbackURL: '/portal/index.html',
                },
              },
            },
            {
              // API responses may vary by Authorization, entity token, tenant,
              // anonymous cart or chat-session headers. Cache Storage keys only
              // by URL, so keep all API data network-only to prevent cross-user
              // replay on shared devices.
              urlPattern: ({ url }) => url.pathname.startsWith('/api/'),
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /^https:\/\/maps\.googleapis\.com\/.*/,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'google-maps-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 30 // 30 días
                },
                cacheableResponse: {
                  statuses: [0, 200]
                }
              }
            }
          ]
        }
      }),
      institutionalDisabilityShell(),
    ],
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: backendTarget,
          changeOrigin: true,
          secure: false,
          // Removed the rewrite to ensure /api/ prefix is forwarded to the backend
          // rewrite: (path) => path.replace(/^\/api/, ''),
        },
        '/ask': {
          target: backendTarget,
          changeOrigin: true,
          secure: false,
        },
        '/archivos': {
          target: backendTarget,
          changeOrigin: true,
          secure: false,
        },
        '/auth': {
          target: backendTarget,
          changeOrigin: true,
          secure: false,
        },
        '/admin': {
          target: backendTarget,
          changeOrigin: true,
          secure: false,
        },
        '/me': {
          target: backendTarget,
          changeOrigin: true,
          secure: false,
        },
        '/municipal': {
          target: backendTarget,
          changeOrigin: true,
          secure: false,
        },
        '/estadisticas': {
          target: backendTarget,
          changeOrigin: true,
          secure: false,
        },
        '/socket.io': {
          target: socketTarget,
          ws: true,
          changeOrigin: true,
          secure: false,
        },
        '/api/socket.io': {
          target: socketTarget,
          ws: true,
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
        'server': path.resolve(__dirname, './server'),
      }
    },
    build: {
      chunkSizeWarningLimit: 1600,
      manifest: true,
      modulePreload: {
        resolveDependencies(_url, deps) {
          return deps.filter((dep) => !shouldDeferModulePreload(dep));
        },
      },
      rollupOptions: {
        input: {
          main: path.resolve(__dirname, "index.html"),
          iframe: path.resolve(__dirname, "iframe.html"),
          portal: path.resolve(__dirname, "portal/index.html"),
          tdfDisabilityDemo: path.resolve(
            __dirname,
            "demo/institucional/tdf-discapacidad/index.html",
          ),
          evaluation: path.resolve(__dirname, "demo/evaluation/index.html"),
        },
        output: {
          manualChunks(id) {
            const normalizedId = id.replaceAll('\\', '/');
            // The public claim form and the institutional assistant reuse the
            // same small control. Keep it in the UI runtime already loaded by
            // the offline shell so reuse does not add a precache file.
            if (normalizedId.endsWith('/src/components/knowledge/DictationControl.tsx')) return 'vendor-ui';
            // This helper is shared by every dynamic import. Letting Rollup
            // merge it into a lazy export chunk pulls PDF/compression into the
            // initial shell again, even though PDF tools load only on export.
            if (id === '\0vite/preload-helper.js') return 'vendor-preload';
            if (!id.includes('node_modules')) return;

            // clsx is used by both the app shell and Recharts. Do not let the
            // chart chunk own it: a class-name helper must not load all charts.
            if (id.replaceAll('\\', '/').includes('/node_modules/clsx/')) {
              return 'vendor-classnames';
            }

            // Keep React Flow outside the React runtime chunk. Matching the
            // generic `react/` substring first also catches `@xyflow/react/`
            // and creates a vendor-react <-> d3 charts cycle at runtime.
            if (id.includes('@xyflow/react') || id.includes('@xyflow/system')) {
              return 'vendor-flow';
            }
            // Los íconos se resuelven antes que React: `lucide-react/` contiene
            // `react/` y caía en vendor-react, así que hasta las entradas que
            // no dibujan íconos al arrancar descargaban todos. Van en un grupo
            // propio (uno solo: sueltos superan el límite del modo sin conexión).
            if (id.replaceAll('\\', '/').includes('/node_modules/lucide-react/')) return 'vendor-icons';
            if (id.includes('react-dom') || id.includes('react/') || id.includes('scheduler')) {
              return 'vendor-react';
            }
            if (id.includes('react-router') || id.includes('@remix-run/router')) {
              return 'vendor-router';
            }
            if (id.includes('maplibre-gl')) return 'vendor-maplibre';
            if (id.includes('@react-google-maps/api')) return 'vendor-google-maps';
            if (id.includes('recharts') || id.includes('/d3-') || id.includes('chart.js') || id.includes('react-chartjs-2')) {
              return 'vendor-charts';
            }
            if (id.includes('xlsx')) return 'vendor-xlsx';
            if (id.includes('mammoth')) return 'vendor-docx';
            if (id.includes('jspdf') || id.includes('jspdf-autotable')) return 'vendor-pdf';
            if (id.includes('html2canvas') || id.includes('canvg')) return 'vendor-canvas-export';
            if (id.includes('jszip') || id.includes('fflate') || id.includes('pako')) {
              return 'vendor-compression';
            }
            if (id.includes('@radix-ui') || id.includes('framer-motion')) {
              return 'vendor-ui';
            }

            return;
          },
          // Use content hashes to avoid stale asset mixes (old chunks with new entries)
          // that can trigger runtime errors after deployments or SW updates.
          entryFileNames: 'assets/[name]-[hash].js',
          chunkFileNames: 'assets/[name]-[hash].js',
          assetFileNames: 'assets/[name]-[hash][extname]'
        }
      },
    },
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: './tests/setup.ts',
      exclude: [...configDefaults.exclude, 'tests/**/*.spec.ts'],
      css: false,
      alias: {
        '@': path.resolve(__dirname, './src'),
        'server': path.resolve(__dirname, './server'),
      }
    }
  };
});
