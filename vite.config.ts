import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

function htmlNoCacheHeaders(): Plugin {
  const applyHeader = (
    req: { url?: string },
    res: { setHeader: (name: string, value: string) => void },
    next: () => void,
  ): void => {
    const url = req.url ?? '/';
    if (url === '/' || url === '/index.html' || url.startsWith('/?')) {
      res.setHeader('Cache-Control', 'no-cache');
    }
    next();
  };

  return {
    name: 'extremia-html-no-cache',
    configureServer(server) {
      server.middlewares.use(applyHeader);
    },
    configurePreviewServer(server) {
      server.middlewares.use(applyHeader);
    },
  };
}

export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [
    htmlNoCacheHeaders(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      workbox: {
        cleanupOutdatedCaches: true,
        // Cinematic SFX packs (public/audio/pack_a, pack_b) are precached for offline play
        globPatterns: ['**/*.{js,css,html,ico,png,svg,wasm,glb,ogg}'],
      },
      manifest: {
        name: 'Extremia',
        short_name: 'Extremia',
        description: '3rd-person 3D cel-shaded anime 1v1 combat game.',
        theme_color: '#0f1117',
        background_color: '#0f1117',
        display: 'standalone',
        orientation: 'landscape',
        start_url: './',
        scope: './',
        icons: [
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
          {
            src: 'icons/favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
          },
        ],
      },
    }),
  ],
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) {
            return 'three';
          }
          return undefined;
        },
      },
    },
  },
});
