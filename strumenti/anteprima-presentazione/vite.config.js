// Mostra da sola la pagina di presentazione, che non è ancora collegata all'app.
// Uso: npx vite --config strumenti/anteprima-presentazione/vite.config.js   ->  http://localhost:5176
// Per avere i file da mostrare a qualcuno: npx vite build --config strumenti/anteprima-presentazione/vite.config.js
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const qui = path.dirname(fileURLToPath(import.meta.url))
const progetto = path.resolve(qui, '../..')

export default defineConfig({
  root: qui,
  base: './',
  publicDir: path.join(progetto, 'public'),
  plugins: [react()],
  build: { outDir: path.join(progetto, 'dist-presentazione'), emptyOutDir: true },
  server: { port: 5176, strictPort: true, fs: { allow: [progetto] } },
})
