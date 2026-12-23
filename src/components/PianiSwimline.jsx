import { FUNZIONI, PIANI } from '../lib/presentazione'

// I 4 piani e la tabella di cosa comprendono: usati dalla schermata "Piani" e dalla pagina di presentazione.
// scegli(id): il piano toccato.

const Segno = ({ si }) => (si
  ? <svg viewBox="0 0 24 24" className="mx-auto h-6 w-6 text-blue-600" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="Compreso"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
  : <span className="mx-auto block h-0.5 w-3 rounded bg-slate-400" role="img" aria-label="Non compreso" />)

function Piano({ piano, scegli }) {
  const { nome, perChi, prezzo, squadre, atleti, storico, tutto } = piano
  return (
    <li className={`flex flex-col rounded-card p-6 ${tutto ? 'bg-abisso text-white' : 'bg-white'}`}>
      <h3 className="font-display text-2xl font-bold">{nome}</h3>
      <p className={`mt-1 lg:min-h-[72px] ${tutto ? 'text-blue-200' : 'text-slate-500'}`}>{perChi}</p>
      <p className={`mt-4 font-display font-extrabold leading-10 ${prezzo ? 'text-4xl' : 'text-xl'}`}>{prezzo || 'Prezzo da decidere'}</p>
      <ul className={`mb-6 mt-4 grid gap-2 border-t pt-4 font-semibold ${tutto ? 'border-white/20' : 'border-linea'}`}>
        {[squadre, atleti, `storico: ${storico}`].map((v) => <li key={v} className="first-letter:uppercase">{v}</li>)}
      </ul>
      <button type="button" onClick={() => scegli(piano.id)}
        className={`mt-auto min-h-[48px] rounded-2xl font-display font-extrabold transition active:scale-[0.98] ${tutto ? 'bg-white text-blue-600 hover:bg-blue-50' : 'bg-schiuma text-blue-600 hover:bg-blue-200'}`}>
        Scegli {nome}
      </button>
    </li>
  )
}

export default function PianiSwimline({ scegli, className = '' }) {
  return (
    <div className={className}>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {PIANI.map((p) => <Piano key={p.id} piano={p} scegli={scegli} />)}
      </ul>

      <table className="mt-4 block w-full rounded-card bg-white p-5 md:table md:border-separate md:border-spacing-0 md:p-6">
        <caption className="sr-only">Funzioni comprese in ogni piano</caption>
        <thead className="block md:table-header-group">
          <tr className="grid grid-cols-4 md:table-row">
            <td className="hidden md:table-cell md:w-[40%]" />
            {PIANI.map((p) => <th key={p.id} scope="col" className="pb-3 text-center text-[13px] md:w-[15%] font-bold sm:text-base">{p.nome}</th>)}
          </tr>
        </thead>
        <tbody className="block md:table-row-group">
          {FUNZIONI.map(([nome, valori]) => (
            <tr key={nome} className="grid grid-cols-4 items-center border-t border-linea py-3 md:table-row md:py-0">
              <th scope="row" className="col-span-4 pb-2 text-left font-semibold md:border-t md:border-linea md:py-3">{nome}</th>
              {valori.map((v, i) => <td key={PIANI[i].id} className="text-center md:border-t md:border-linea md:py-3"><Segno si={v} /></td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
