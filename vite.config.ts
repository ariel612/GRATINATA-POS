import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages sirve el sitio bajo /GRATINATA-POS/
export default defineConfig({
  base: '/GRATINATA-POS/',
  build: { target: 'es2022' },
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  plugins: [
    VitePWA({
      // SW propio (src/sw.ts) que conserva el comportamiento del sw.js original; el plugin solo
      // le inyecta la lista de archivos del build.
      strategies: 'injectManifest',
      srcDir: 'src/sw',
      filename: 'sw.ts',
      // main.ts registra 'sw.js' igual que antes; el original no tenía web manifest.
      injectRegister: false,
      manifest: false,
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        globIgnores: ['legacy/**'],
        // el SDK de Firebase va en su propio chunk
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
      devOptions: { enabled: false },
    }),
  ],
});
