import { csvQuadro, euro, quadroSocieta } from '../../lib/societa'
import { scaricaCsv } from '../../lib/csv'
import { dataLocale } from '../../lib/lavori'
import { BOTTONE, Scheda } from '../admin/ui'

// Tutta la società a colpo d'occhio, squadra per squadra
export default function Quadro({ societa, squadre, dati, quote, onApri }) {
  const quadro = quadroSocieta(squadre, dati, quote)
  const { righe, totale } = quadro
  const celle = (r) => (
    <>
      <td className="text-right tabular-nums pr-4">{r.atleti}</td>
      <td className="text-right tabular-nums pr-4">{r.presenze === null ? '—' : `${r.presenze}%`}</td>
      <td className="pr-4 whitespace-nowrap">
        <b>{r.ok}</b> in regola
        {r.in_scadenza > 0 && <span className="ml-2 text-amber-700 font-bold">{r.in_scadenza} in scadenza</span>}
        {r.scaduto > 0 && <span className="ml-2 text-red-700 font-bold">{r.scaduto} {r.scaduto === 1 ? 'scaduto' : 'scaduti'}</span>}
        {r.manca > 0 && <span className="ml-2 text-slate-600">{r.manca} {r.manca === 1 ? 'manca' : 'mancano'}</span>}
      </td>
      <td className="text-right tabular-nums pr-4">{euro(r.da_incassare)}</td>
      <td className={`text-right tabular-nums pr-4 ${r.soldi_scaduti ? 'text-red-700 font-bold' : ''}`}>{euro(r.soldi_scaduti)}</td>
      <td className="text-right tabular-nums">{euro(r.incassato)}</td>
    </>
  )
  return (
    <Scheda titolo={`Quadro di ${societa.nome}`} nota="Presenze da inizio stagione; le giustificate non contano."
      azioni={(
        <div className="print:hidden flex gap-2">
          <button type="button" onClick={() => window.print()} className={BOTTONE}>Stampa</button>
          <button type="button" onClick={() => scaricaCsv(csvQuadro(quadro), `quadro-societa-${dataLocale()}.csv`)} className={BOTTONE}>Scarica per Excel</button>
        </div>
      )}>
      <div className="overflow-x-auto">
        <table className="w-full text-[15px] print:text-[11px]">
          <thead><tr className="text-left text-xs uppercase tracking-wide text-slate-500">
            <th className="py-2">Squadra</th><th className="text-right pr-4">Atleti</th><th className="text-right pr-4">Presenze</th><th>Certificati</th>
            <th className="text-right pr-4">Da incassare</th><th className="text-right pr-4">Di cui scaduto</th><th className="text-right">Incassato</th>
          </tr></thead>
          <tbody>
            {righe.map((r) => (
              <tr key={r.id} className="border-t border-slate-100">
                <td className="py-2 pr-4">
                  <button type="button" onClick={() => onApri(r.id)} className="font-bold text-blue-600 text-left">{r.nome}</button>
                  <span className="block text-xs text-slate-500">{r.coach || 'senza coach'}</span>
                </td>
                {celle(r)}
              </tr>
            ))}
            <tr className="border-t-2 border-slate-300 font-bold"><td className="py-2 pr-4">Totale</td>{celle(totale)}</tr>
          </tbody>
        </table>
      </div>
    </Scheda>
  )
}
