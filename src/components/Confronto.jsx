import { km } from '../lib/riepilogo'

const segno = (n, testo) => `${n > 0 ? '+' : '−'}${testo}`

// "Rispetto alla settimana prima": solo i numeri che si possono confrontare davvero (i km mancano se il coach
// non ha scritto l'allenamento nell'app, e in quel caso il confronto direbbe una cosa falsa)
export function Confronto({ ora, prima, inCorso, campoKm = 'metriFatti', unita = 'presenze' }) {
  const pezzi = []
  const senza = (r) => r.presentiSenzaKm ?? r.seduteSenzaPiano ?? 0
  const dKm = ora[campoKm] - prima[campoKm]
  if (ora[campoKm] && prima[campoKm] && !senza(ora) && !senza(prima) && Math.abs(dKm) >= 50) pezzi.push([dKm > 0, segno(dKm, `${km(Math.abs(dKm))} km${unita === '%' ? ' a testa' : ''}`)])
  if (unita === '%') {
    const d = ora.percentuale === null || prima.percentuale === null ? 0 : ora.percentuale - prima.percentuale
    if (d) pezzi.push([d > 0, segno(d, `${Math.abs(d)}% di presenze`)])
  } else if (ora.segnati && prima.segnati && ora.presenti !== prima.presenti) {
    const d = ora.presenti - prima.presenti
    pezzi.push([d > 0, segno(d, `${Math.abs(d)} ${Math.abs(d) === 1 ? 'presenza' : 'presenze'}`)])
  }
  if (!pezzi.length) return null
  return (
    <div className="flex flex-wrap items-center gap-2 mt-3">
      {pezzi.map(([su, testo]) => (
        <span key={testo} className={`text-[13px] font-bold rounded-full px-3 py-1 ${su ? 'bg-green-100 text-green-700' : 'bg-bordo text-slate-600'}`}>{testo}</span>
      ))}
      <span className="text-[13px] text-slate-500">{inCorso ? 'rispetto allo stesso giorno della settimana prima' : 'rispetto alla settimana prima'}</span>
    </div>
  )
}
