import { coloreLavoro } from '../lib/lavori'
import PiuStili from './PiuStili'
import EtichettaRip from './EtichettaRip'
import { blocchiPiano, giriSerie, metriPiano, minutiPiano, perGiro, riassuntoVarianti, ripartenzeDiRiga } from '../lib/pianoSquadra'
import { infoLavoro } from '../lib/tipiLavoro'
import { useTipiLavoro } from '../lib/useTipiLavoro'
import Difficolta from './Difficolta'

// Sigla della zona sul blocco colorato (Riscaldamento -> RIS, Passo gara 200 -> PG 200).
// I lavori aggiunti dalla squadra (es. EN2, A1L) restano come li ha scritti il coach fino a 5 caratteri.
export const siglaLavoro = (t = '') => {
  if (t.startsWith('Passo gara')) return 'PG ' + t.split(' ').pop()
  const aggiunto = infoLavoro(t) && infoLavoro(t).origine !== 'base'
  if (t.length <= 3 || (aggiunto && t.length <= 5)) return t
  return t.slice(0, aggiunto ? 4 : 3).toUpperCase()
}
const metri = (n) => n.toLocaleString('it-IT')

// intero: il nome per esteso (Riscaldamento, Passo gara 100…) invece della sigla, per chi non conosce le sigle
export function ChipZona({ tipo, intero = false }) {
  useTipiLavoro() // colore giusto anche per i lavori aggiunti dalla squadra
  return (
    <span title={tipo} className={`inline-flex items-center justify-center min-w-[52px] h-7 px-2 rounded-[10px] text-xs font-extrabold whitespace-nowrap ${coloreLavoro(tipo)}`}>
      {intero ? tipo : siglaLavoro(tipo)}
    </span>
  )
}

// Gli appunti del coach ("cambio ritmo", "paracadute"): un foglietto accanto al lavoro
export function NotaCoach({ testo }) {
  if (!testo) return null
  return <span className="inline-block max-w-full mt-1 text-[13px] leading-snug text-amber-900 bg-amber-100 rounded-lg px-2 py-0.5 break-words">📝 {testo}</span>
}

// Una riga del piano; dentro una serie a giri mostra le ripetizioni di un solo giro
function RigaPiano({ r, inSerie }) {
  // In una serie: una ripartenza per giro se il coach le ha cambiate, altrimenti quella generale
  const rip = ripartenzeDiRiga(r)
  const n = inSerie ? perGiro(r) : r.ripetizioni
  const dettagli = [
    riassuntoVarianti(r),
    !inSerie && Number(r.minuti) > 0 && `⏱ ${Number(r.minuti)} min`,
  ].filter(Boolean).join('  ')
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-3 items-center">
      <ChipZona tipo={r.tipo_lavoro} intero />
      <span className="min-w-0">
        <b className="text-[15px] text-abisso">{n > 1 ? `${n}×` : ''}{r.distanza} {r.stile}</b> <PiuStili r={r} />
        {rip.length > 0 && <EtichettaRip lista={rip} perGiro={inSerie ? perGiro(r) : 1} className="ml-1 align-middle" />}
        {dettagli && <span className="block text-[13px] text-slate-500 leading-snug">{dettagli}</span>}
        <NotaCoach testo={r.note} />
      </span>
      {!inSerie && <span className="text-[13px] font-bold text-slate-500">{metri(r.distanza * r.ripetizioni)}</span>}
    </div>
  )
}

// Allenamento del coach in sola lettura (lo vedono gli atleti)
export default function PianoCard({ piano, senzaTesta = false }) {
  if (!piano) return null
  const min = minutiPiano(piano.righe)
  return (
    <div className="mb-3">
      {!senzaTesta && (
        <div className="bg-white rounded-3xl p-4 mb-2">
          <div className="flex items-baseline justify-between gap-2 mb-2">
            <p className="font-display font-extrabold text-lg">{piano.titolo || 'Allenamento del coach'}</p>
            <span className="text-[13px] font-semibold text-slate-500 whitespace-nowrap">
              {(metriPiano(piano.righe) / 1000).toFixed(1).replace('.', ',')} km{min > 0 && ` · ${min} min`}
            </span>
          </div>
          <Difficolta righe={piano.righe} />
        </div>
      )}
      <div className="flex flex-col gap-2">
        {blocchiPiano(piano.righe).map((b, i) => b.serie ? (
          <div key={i} className="bg-white rounded-[20px] px-3.5 py-3">
            <p className="flex justify-between text-sm font-extrabold text-blue-600 mb-2">
              <span>
                {giriSerie(b.righe[0].riga)} giri
                {b.serie.recupero && <span className="font-semibold text-slate-500"> · rec {b.serie.recupero}</span>}
                {Number(b.serie.minuti) > 0 && <span className="font-semibold text-slate-500"> · {Number(b.serie.minuti)} min</span>}
              </span>
              <span className="text-slate-500">{metri(b.righe.reduce((s, { riga }) => s + riga.distanza * riga.ripetizioni, 0))}</span>
            </p>
            <div className="flex flex-col gap-2">
              {b.righe.map(({ riga }, k) => <RigaPiano key={k} r={riga} inSerie />)}
            </div>
          </div>
        ) : (
          <div key={i} className="bg-white rounded-[20px] px-3.5 py-3"><RigaPiano r={b.riga} /></div>
        ))}
      </div>
    </div>
  )
}

export function SenzaSquadra() {
  return (
    <p className="text-sm text-slate-500 bg-white rounded-3xl p-6 text-center shadow-card">
      Non trovo una squadra collegata a questo account. Il primo coach entra con il codice titolare; se stai
      provando come admin, assegna un nome squadra al tuo profilo o crea una squadra con coach_id uguale al tuo utente.
    </p>
  )
}
