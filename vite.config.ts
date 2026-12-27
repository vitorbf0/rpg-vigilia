import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const base = process.env.VITE_BASE_PATH || '/';

export default defineConfig(({ command, mode }) => {
  // Apenas o servidor local de desenvolvimento recebe as chaves de .env.local.
  // Build, preview, testes (VITEST) e GitHub Pages usam null: nada vai ao bundle.
  const isDevServer = command === 'serve' && mode === 'development' && !process.env.VITEST;
  const devEnv = isDevServer ? loadEnv(mode, process.cwd(), 'VIGILIA_DEV_') : {};
  const devKeys = isDevServer
    ? {
        gemini: devEnv.VIGILIA_DEV_GEMINI_KEY ?? '',
        openrouter: devEnv.VIGILIA_DEV_OPENROUTER_KEY ?? '',
      }
    : null;

  return {
    base,
    define: {
      __VIGILIA_DEV_KEYS__: JSON.stringify(devKeys),
    },
    plugins: [
      react(),
      VitePWA({
        // T-09: o service worker nunca recarrega a aba sozinho. O banner do app
        // pede confirmação e só libera a atualização fora de um turno em andamento.
        registerType: 'prompt',
        injectRegister: null,
        includeAssets: ['favicon.svg'],
        manifest: {
          name: 'Vigília — RPG narrativo solo',
          short_name: 'Vigília',
          description:
            'RPG narrativo solo em português, com Mestre de IA e mundo autoral. Sua chave gratuita, seu ritmo.',
          lang: 'pt-BR',
          theme_color: '#07090f',
          background_color: '#07090f',
          display: 'standalone',
          start_url: '.',
          scope: '.',
          icons: [
            { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
            {
              src: 'icons/icon-maskable-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,woff,woff2}'],
          cleanupOutdatedCaches: true,
          navigateFallback: 'index.html',
        },
      }),
    ],
    server: {
      port: 5173,
      strictPort: false,
    },
    preview: {
      port: 4173,
      strictPort: true,
    },
  };
});
