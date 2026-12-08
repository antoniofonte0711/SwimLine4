// Sonda: camera ferma su tutta la vasca, riferimenti sulle due corde: il motore misura la velocità giusta?
// Uso: npx vite-node strumenti/analisi-video/sonda-vasche-ferma.js
import { scena, VERITA } from './finto-vasche.js'
import { creaAnalizzatore } from '../../src/lib/analisiVideo/analisi.js'
import { calibra } from '../../src/lib/analisiVideo/calibrazione.js'
import { riferimenti } from '../../src/lib/analisiVideo/vasche.js'

globalThis.localStorage = { getItem: () => null, setItem: () => {} }
const s = scena()
// tocchi perfetti: corda dietro = file[1], corda davanti = file[2]
const punti = riferimenti(25).map((r) => { const f = s.file[r.lato ? 2 : 1]; return { x: s.w / 2 + f.k * (r.d - 12.5), y: f.y, d: r.d, lato: r.lato } })
const calib = calibra(punti)
console.log('scala', calib.ok, calib.metodo, calib.affidabilita)
for (const u of VERITA.uscite) console.log('uscita vera', u.d.toFixed(2), 'm; letta toccando la testa/centro', calib.metri(s.colonnaNuotatore(u.t - 0.001), s.yNuotatore).toFixed(2))
const t0 = 8
const an = creaAnalizzatore({ tInizio: t0, tFine: VERITA.durata, tap: { x: s.colonnaNuotatore(t0), y: s.yNuotatore }, camera: 'ferma', stile: 'crawl', vasca: 25, calib, punti })
for (let i = 0; i <= (VERITA.durata - t0) * 30; i++) an.aggiungi(s.fotogramma(t0 + i / 30), t0 + i / 30, 1)
const st = an.concludi()
console.log(st.nonMisurabile || 'misurabile', st.scala?.fonte)
for (let t = 9; t < 34; t += 2) {
  const i = st.serie.t.findIndex((x) => x >= t)
  console.log(t, 's trovato', st.campioni[i].trovato ? 'sì' : 'NO', ' v', st.serie.v[i]?.toFixed(2) ?? '—', st.serie.aff[i])
}
