import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import apiLocale from './strumenti/api-locale.js'
import fs from 'node:fs'
import path from 'node:path'

// Numero di versione diverso a ogni rilascio: serve all'app per accorgersi che c'è una versione nuova
const BUILD_ID = String(Date.now())

function versioneApp() {
  let cartella = path.resolve('dist')
  return {
    name: 'versione-app',
    configResolved(c) { cartella = path.resolve(c.root, c.build.outDir) },
    apply: 'build',
    closeBundle() {
      const dist = cartella
      fs.writeFileSync(path.join(dist, 'version.json'), JSON.stringify({ build: BUILD_ID }))
      // sw.js cambia a ogni rilascio, così il telefono lo scarica e svuota la cache vecchia
      const sw = path.join(dist, 'sw.js')
      if (fs.existsSync(sw)) {
        fs.writeFileSync(sw, fs.readFileSync(sw, 'utf8').replace(/const VERSIONE = '[^']*'/, `const VERSIONE = '${BUILD_ID}'`))
      }
    },
  }
}

// Librerie grandi in file separati: restano in cache tra un rilascio e l'altro.
// Ogni voce è l'inizio del percorso dentro node_modules.
const VENDOR = {
  react: ['react/', 'react-dom/', 'react-router/', 'react-router-dom/', 'scheduler/', '@remix-run/'],
  supabase: ['@supabase/'],
  recharts: ['recharts/', 'recharts-scale/', 'react-smooth/', 'd3-', 'victory-vendor/', 'lodash/'],
  motion: ['framer-motion/', 'motion-dom/', 'motion-utils/'],
}

export default defineConfig({
  plugins: [react(), apiLocale(), versioneApp()],
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  // onnxruntime-web (riconoscimento del nuotatore) carica da sé i suoi file .wasm: non va pre-impacchettato
  optimizeDeps: { exclude: ['onnxruntime-web'] },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return
          const pkg = id.replace(/\\/g, '/').split('node_modules/').pop()
          for (const [chunk, inizi] of Object.entries(VENDOR)) {
            if (inizi.some((i) => pkg.startsWith(i))) return chunk
          }
        },
      },
    },
  },
})
