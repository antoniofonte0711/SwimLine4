import { CERTIFICATI, statoCertificato } from '../../lib/segreteria'

const TINTE = { scaduto: 'bg-red-50 text-red-700', in_scadenza: 'bg-amber-50 text-amber-800', manca: 'bg-slate-100 text-slate-600', ok: 'bg-emerald-50 text-emerald-700' }

export default function ChipCertificato({ scadenza }) {
  const stato = statoCertificato(scadenza)
  return <span className={`inline-block text-xs font-extrabold rounded-full px-2.5 py-1 whitespace-nowrap ${TINTE[stato]}`}>{CERTIFICATI[stato]}</span>
}
