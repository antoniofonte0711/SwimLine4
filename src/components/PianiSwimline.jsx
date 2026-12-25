import { Link } from 'react-router-dom'
import { gruppiConsulenza, linkPagamento } from '../lib/acquisti'
import { CONSULENZA, FUNZIONI, PAGAMENTI, PIANI, PIU_CALL, PROVA_PAGAMENTI } from '../lib/presentazione'

// I 4 piani in una riga sola e sotto tutte le funzioni: usati dalla schermata "Piani" e dalla pagina di presentazione.
// scegli(id): il piano toccato, se non ha ancora un link di pagamento.
// utente: chi è già nell'app compra con il suo account.
// pagamenti, consulenza e piuCall si passano solo per l'anteprima: i valori veri stanno in src/lib/presentazione.js.

// telefono: il nome della funzione sta sopra le quattro colonne; da md in poi ha la sua colonna
const RIGA = 'grid grid-cols-4 md:grid-cols-[minmax(0,1.7fr)_repeat(4,minmax(0,1fr))]'
const NOME = 'col-span-4 text-left md:col-span-1'
const tono = (p) => (p.tutto ? 'bg-schiuma' : '')

const Segno = ({ si }) => (si
  ? <svg viewBox="0 0 24 24" className="mx-auto h-6 w-6 text-blue-600" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="Compreso"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
  : <span className="mx-auto block h-0.5 w-3 rounded bg-slate-400" role="img" aria-label="Non compreso" />)

const PULSANTE = 'flex min-h-[44px] items-center justify-center rounded-campo px-1 text-[13px] font-extrabold leading-tight transition active:scale-[0.98] sm:text-base'
const BLU = 'bg-blue-600 text-white hover:bg-blue-700'

// Consulenza a ore: una fascia larga quanto la tabella, subito sopra la riga "Squadre"
// Ogni pulsante porta a scegliere giorno e ora, poi si paga.
function Consulenza({ gruppi }) {
  return (
    <tr className="block py-3">
      <td className="flex flex-col gap-3 rounded-2xl bg-schiuma p-4 md:flex-row md:items-center md:justify-between md:gap-6">
        <div>
          <p className="font-display text-lg font-bold">Ore di consulenza</p>
          <p className="text-slate-600">In videochiamata, su quello che ti serve. Più ore prendi, meno costa ogni ora.</p>
        </div>
        <div className="flex shrink-0 flex-col gap-3">
          {gruppi.map((g) => (
            <div key={g.titolo}>
              <p className="mb-1 text-sm font-bold">{g.titolo}</p>
              <div className="flex gap-1.5 sm:gap-2">
                {g.voci.map((c) => (
                  <Link key={c.nome} to={`/prenota?consulenza=${c.id}`} aria-label={`Prenota ${c.intero} di consulenza a ${c.prezzo} €`}
                    className={`${PULSANTE} ${BLU} min-h-[60px] flex-1 flex-col md:min-w-[76px]`}>
                    <span className="font-semibold">{c.nome}</span>
                    <span className="text-base sm:text-lg">{c.prezzo} €</span>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </td>
    </tr>
  )
}

function Intestazione({ piano, scegli, link }) {
  const { nome, perChi, prezzo, periodo, tutto } = piano
  return (
    <th scope="col" className={`flex flex-col items-center rounded-2xl px-1 py-3 text-center sm:px-2 ${tutto ? 'bg-abisso text-white' : ''}`}>
      <span className="font-display text-sm font-bold sm:text-xl">{nome}</span>
      <span className={`hidden min-h-[40px] text-sm font-normal leading-5 md:block ${tutto ? 'text-blue-200' : 'text-slate-500'}`}>{perChi}</span>
      <span className={`mt-2 font-display font-extrabold leading-8 ${prezzo ? 'text-2xl sm:text-3xl' : 'text-[13px] sm:text-lg'}`}>{prezzo || 'Su richiesta'}</span>
      <span className={`mb-3 min-h-[20px] text-xs font-normal sm:text-sm ${tutto ? 'text-blue-200' : 'text-slate-500'}`}>{periodo}</span>
      {link
        ? <a href={link} aria-label={`Abbonati a ${nome}`} className={`${PULSANTE} ${BLU} mt-auto w-full`}>Abbonati</a>
        : (
          <button type="button" onClick={() => scegli(piano.id)} aria-label={prezzo ? `Scegli ${nome}` : `Richiedi la call per ${nome}`}
            className={`${PULSANTE} mt-auto w-full ${tutto ? 'bg-white text-blue-600 hover:bg-blue-50' : BLU}`}>
            {prezzo ? 'Scegli' : 'Richiedi la call'}
          </button>
        )}
    </th>
  )
}

const LIMITI = [['Squadre', 'squadre'], ['Atleti', 'atleti'], ['Storico', 'storico'], ['Foto del foglio', 'foto'], ['Grafici dei progressi', 'grafici']]

export default function PianiSwimline({ scegli, utente = null, className = '', pagamenti = PAGAMENTI, consulenza = CONSULENZA, piuCall = PIU_CALL }) {
  const gruppi = gruppiConsulenza(consulenza, piuCall)
  return (
    <table className={`block w-full rounded-card bg-white p-2 text-abisso shadow-card sm:p-5 ${className}`}>
      <caption className="sr-only">I piani di SwimLine4 e le funzioni comprese in ognuno</caption>
      <thead className="block">
        {PROVA_PAGAMENTI && <tr className="block"><td className="block pb-2 text-center text-sm font-semibold text-slate-600">Pagamenti di prova: non si paga niente davvero.</td></tr>}
        <tr className={`${RIGA} items-stretch`}>
          <td className="hidden md:block" />
          {PIANI.map((p) => <Intestazione key={p.id} piano={p} scegli={scegli} link={linkPagamento(pagamenti[p.id], utente)} />)}
        </tr>
      </thead>
      <tbody className="block">
        {gruppi.length > 0 && <Consulenza gruppi={gruppi} />}
        {LIMITI.map(([nome, campo]) => (
          <tr key={campo} className={`${RIGA} items-center border-b border-linea`}>
            <th scope="row" className={`${NOME} px-2 pt-2 font-semibold md:py-3`}>{nome}</th>
            {PIANI.map((p) => <td key={p.id} className={`self-stretch px-0.5 py-2 text-center text-[13px] font-bold sm:text-base md:py-3 ${tono(p)}`}>{p[campo]}</td>)}
          </tr>
        ))}
      </tbody>
      {FUNZIONI.map(([gruppo, righe]) => (
        <tbody key={gruppo} className="block">
          <tr className="block"><th scope="colgroup" className="block px-2 pb-2 pt-6 text-left font-display text-lg font-bold">{gruppo}</th></tr>
          {righe.map(([nome, da]) => (
            <tr key={nome} className={`${RIGA} items-center border-b border-linea`}>
              <th scope="row" className={`${NOME} px-2 pt-2 font-medium md:py-3`}>{nome}</th>
              {PIANI.map((p, i) => <td key={p.id} className={`flex items-center justify-center self-stretch py-2 md:py-3 ${tono(p)}`}><Segno si={i >= da} /></td>)}
            </tr>
          ))}
        </tbody>
      ))}
    </table>
  )
}
