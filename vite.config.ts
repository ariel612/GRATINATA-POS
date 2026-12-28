import { defineConfig } from 'vite';

// GitHub Pages sirve el sitio bajo /GRATINATA-POS/
export default defineConfig({
  base: '/GRATINATA-POS/',
  build: { target: 'es2022' },
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
});
