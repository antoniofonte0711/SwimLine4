import { useState } from 'react'
import PrenotaCall from '../components/PrenotaCall'
import { BOZZA, FUNZIONI, PIANI } from '../lib/presentazione'

// Pagina di presentazione di SwimLine4: cosa fa, i 4 piani, "Prenota la tua call".
// NON è ancora collegata all'app (nessun percorso in App.jsx). Per vederla: strumenti/anteprima-presentazione.
// Prezzi, limiti e orari si cambiano in src/lib/presentazione.js.

const file = (percorso) => import.meta.env.BASE_URL + percorso

const CHI = [
  { titolo: 'Il coach', foto: 'settimana', alt: 'La settimana della squadra: presenze, chilometri e record',
    testo: 'Scrivi l\'allenamento, segni le presenze, vedi com\'è andata la settimana.',
    cosa: ['Scrivi, detti, incolli o fotografi il foglio', 'Chilometri e difficoltà li calcola l\'app', 'Un cronometro per tutti gli atleti in vasca'] },
  { titolo: 'L\'atleta', foto: 'progressi', alt: 'Il grafico dei tempi di un atleta nei 50 stile libero',
    testo: 'Trova l\'allenamento di oggi e tiene i suoi tempi sempre con sé.',
    cosa: ['Passaggi e tempi di ogni lavoro', 'Record e progressi, gara dopo gara', 'Punti e premi per chi si impegna'] },
  { titolo: 'Il genitore', foto: 'gare', alt: 'Le prossime gare con orario, piscina e ritrovo',
    testo: 'Sa quando, dove e com\'è andata, senza chiedere nel gruppo.',
    cosa: ['Gare con orario, piscina e ritrovo', 'Presenze agli allenamenti', 'Risultati e record in gara'] },
]

const DOMANDE = [
  ['Bisogna scaricarla?', 'No. SwimLine4 si apre dal browser del telefono o del computer, e si può aggiungere alla schermata Home come le altre app.'],
  ['I genitori pagano?', 'No. Paga la squadra o la società, e l\'accesso dei genitori è compreso nei piani che lo prevedono.'],
  ['Quali gare arrivano da sole?', 'Oggi quelle FIN della Lombardia, con i tempi. Le altre si aggiungono a mano.'],
  ['Cosa succede nella call?', 'In 30 minuti vedi l\'app dal vivo, racconti come lavora la tua squadra e capisci qual è il piano giusto. Non c\'è nessun impegno.'],
]

function vaiA(id) {
  const fermo = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  document.getElementById(id)?.scrollIntoView({ behavior: fermo ? 'auto' : 'smooth' })
}

// La corda di corsia: rossa verso i bordi, bianca e blu al centro, come in vasca
const boe = (a, b) => `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="16"><rect y="7" width="40" height="2" fill="#0a1a2f"/><rect x="1.5" y="0.5" width="17" height="15" rx="6" fill="${a}" stroke="#0a1a2f" stroke-opacity="0.22"/><rect x="21.5" y="0.5" width="17" height="15" rx="6" fill="${b}" stroke="#0a1a2f" stroke-opacity="0.22"/></svg>`)}")`
// "round" adatta le boe alla larghezza: mai una boa tagliata a metà
const tratto = (a, b) => ({ backgroundImage: boe(a, b), backgroundRepeat: 'round no-repeat' })
const ROSSO = tratto('#d8321f', '#d8321f')
const CENTRO = tratto('#ffffff', '#2563eb')
function Corda() {
  return (
    <div aria-hidden="true" className="relative z-10 -my-2 flex h-4">
      <div className="w-[80px] sm:w-[240px]" style={ROSSO} />
      <div className="flex-1" style={CENTRO} />
      <div className="w-[80px] sm:w-[240px]" style={ROSSO} />
    </div>
  )
}

function Telefono({ foto, alt, className = '', subito }) {
  return (
    <div className={`overflow-hidden rounded-[36px] border-[7px] border-abisso bg-abisso shadow-flottante ${className}`}>
      <img src={file(`presentazione/${foto}.webp`)} alt={alt} width="640" height="1280" loading={subito ? 'eager' : 'lazy'} className="block h-auto w-full rounded-[28px]" />
    </div>
  )
}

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

export default function Presentazione({ onConferma }) {
  const [piano, setPiano] = useState('')
  const scegli = (id) => { setPiano(id); vaiA('prenota') }

  return (
    <div className="overflow-x-clip bg-bordo text-base leading-relaxed text-abisso">
      {BOZZA && (
        <p className="bg-abisso px-5 py-2.5 text-center text-sm font-semibold text-white">
          Bozza: prezzi, limiti dei piani e orari sono esempi da decidere. Il modulo non invia nulla.
        </p>
      )}

      <div className="relative bg-[#04205f] text-white">
        <picture>
          <source media="(max-width: 767px)" srcSet={file('sfondi/vasca-sotto-verticale.webp')} />
          <img src={file('sfondi/vasca-sotto-orizzontale.webp')} alt="" className="absolute inset-0 h-full w-full object-cover" />
        </picture>
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(2,14,45,0.72),rgba(2,14,45,0.5)_60%,rgba(2,14,45,0.25))] md:bg-[linear-gradient(90deg,rgba(2,14,45,0.85),rgba(2,14,45,0.6)_50%,rgba(2,14,45,0.05)_85%)]" />

        <header className="relative mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4">
          <img src={file('logo/swimline4-scritta.png')} alt="SwimLine4" width="640" height="161" className="h-10 w-auto sm:h-12" />
          <nav aria-label="Sezioni" className="flex items-center gap-1 font-semibold">
            {[['cosa-fa', 'Cosa fa'], ['piani', 'Piani'], ['domande', 'Domande']].map(([id, nome]) => (
              <button key={id} type="button" onClick={() => vaiA(id)} className="hidden min-h-[44px] rounded-campo px-3 hover:bg-white/15 md:block">{nome}</button>
            ))}
            <button type="button" onClick={() => vaiA('prenota')} className="min-h-[44px] rounded-campo bg-white/15 px-4 font-bold hover:bg-white/25 md:ml-2">Prenota<span className="hidden sm:inline"> la tua call</span></button>
          </nav>
        </header>

        <div className="relative mx-auto grid max-w-6xl gap-10 px-5 pt-10 md:grid-cols-[1.1fr_1fr] md:items-center md:pt-4">
          <div className="md:pb-20">
            <h1 className="text-balance font-display text-[42px] font-extrabold leading-[1.03] sm:text-6xl">La tua squadra di nuoto in un'app sola</h1>
            <p className="mt-5 max-w-[46ch] text-lg text-white/90">Il coach scrive l'allenamento, gli atleti segnano i tempi, i genitori seguono gare e presenze. Fine dei fogli sparsi.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <button type="button" onClick={() => vaiA('prenota')} className="min-h-[56px] rounded-2xl bg-white px-7 font-display text-lg font-extrabold text-blue-600 transition hover:bg-blue-50 active:scale-[0.98]">Prenota la tua call</button>
              <button type="button" onClick={() => vaiA('piani')} className="min-h-[56px] rounded-2xl border border-white/50 bg-[rgba(4,26,77,0.45)] px-6 font-display text-lg font-extrabold transition hover:bg-[rgba(4,26,77,0.7)] active:scale-[0.98]">Vedi i piani</button>
            </div>
            <p className="mt-5 text-white/90">Disponibile dall'11 gennaio 2027</p>
          </div>
          <div className="relative mx-auto h-[380px] w-full max-w-[460px] overflow-hidden md:h-[600px]">
            <Telefono subito foto="presenze" alt="Le presenze di oggi: 11 atleti presenti" className="absolute right-0 top-20 w-[52%] md:top-24" />
            <Telefono subito foto="oggi" alt="L'allenamento di oggi con chilometri e difficoltà" className="absolute left-0 top-2 w-[58%]" />
          </div>
        </div>
      </div>
      <Corda />

      <section id="cosa-fa" className="mx-auto max-w-6xl scroll-mt-4 px-5 pt-20 md:pt-28">
        <h2 className="max-w-[18ch] text-balance font-display text-4xl font-bold leading-[1.05] sm:text-5xl">Ognuno apre l'app e trova il suo</h2>
        <div className="mt-12 grid gap-x-10 gap-y-14 md:grid-cols-3">
          {CHI.map(({ titolo, testo, cosa, foto, alt }) => (
            <article key={titolo} className="flex flex-col">
              <h3 className="font-display text-2xl font-bold">{titolo}</h3>
              <p className="mt-2 text-lg">{testo}</p>
              <ul className="mb-8 mt-4 grid gap-2 text-slate-500">
                {cosa.map((c) => <li key={c}>{c}</li>)}
              </ul>
              <div className="mx-auto mt-auto h-[400px] w-full max-w-[290px] overflow-hidden px-1 pt-1">
                <Telefono foto={foto} alt={alt} />
              </div>
            </article>
          ))}
        </div>
      </section>
      <Corda />

      <section id="piani" className="scroll-mt-0 bg-blue-600 py-20 md:py-28">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className="font-display text-4xl font-bold leading-[1.05] text-white sm:text-5xl">Quattro piani, si parte gratis</h2>
          <p className="mt-4 max-w-[56ch] text-lg text-white/90">Dalla prova con pochi atleti fino alla società con tutto sbloccato.</p>
          <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
      </section>
      <Corda />

      <section id="prenota" className="mx-auto grid max-w-6xl scroll-mt-0 grid-cols-[minmax(0,1fr)] gap-10 px-5 py-20 md:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] md:gap-16 md:py-28">
        <div>
          <h2 className="font-display text-4xl font-bold leading-[1.05] sm:text-5xl">Prenota la tua call</h2>
          <p className="mt-4 max-w-[42ch] text-lg">30 minuti, gratis, nell'orario che scegli tu. Vedi SwimLine4 dal vivo e fai tutte le domande che vuoi.</p>
          <dl className="mt-8 grid gap-5">
            {[['Vediamo l\'app insieme', 'Dal lato del coach, dell\'atleta e del genitore.'], ['Parliamo della tua squadra', 'Quanti siete, come lavorate, cosa usate adesso.'], ['Troviamo il piano giusto', 'Se non ti serve, te lo dico.']].map(([t, d]) => (
              <div key={t}><dt className="font-bold">{t}</dt><dd className="text-slate-500">{d}</dd></div>
            ))}
          </dl>
        </div>
        <PrenotaCall piano={piano} onConferma={onConferma} />
      </section>

      <section id="domande" className="scroll-mt-0 border-t border-linea bg-white py-20 md:py-24">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 md:grid-cols-[1fr_1.8fr]">
          <h2 className="font-display text-4xl font-bold leading-[1.05]">Domande</h2>
          <dl className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
            {DOMANDE.map(([d, r]) => (
              <div key={d}><dt className="text-lg font-bold">{d}</dt><dd className="mt-1 text-slate-500">{r}</dd></div>
            ))}
          </dl>
        </div>
      </section>

      <Corda />
      <footer className="bg-[#04205f] text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-5 py-14">
          <div>
            <img src={file('logo/swimline4-scritta.png')} alt="SwimLine4" width="640" height="161" className="h-14 w-auto" />
            <p className="mt-2 text-white/90">I tuoi tempi, la tua squadra.</p>
          </div>
          <button type="button" onClick={() => vaiA('prenota')} className="min-h-[52px] rounded-2xl bg-white px-6 font-display text-lg font-extrabold text-blue-600 transition hover:bg-blue-50">Prenota la tua call</button>
        </div>
      </footer>
    </div>
  )
}
