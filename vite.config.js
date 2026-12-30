import path from 'node:path';
import { defineConfig } from 'vite';

// PORT and BASE_PATH are provided by the hosting environment; the defaults let
// `npm install && npm run dev` work on any machine.
const port = Number(process.env.PORT || 5173);

export default defineConfig({
  base: process.env.BASE_PATH || '/',
  root: import.meta.dirname,
  build: {
    outDir: path.resolve(import.meta.dirname, 'dist/public'),
    emptyOutDir: true,
  },
  server: { port, strictPort: true, host: 'localhost', allowedHosts: true },
  preview: { port, host: 'localhost', allowedHosts: true },
});
