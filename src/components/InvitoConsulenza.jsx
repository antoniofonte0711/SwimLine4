import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { convenienza, linkPagamento, quanteOre } from '../lib/acquisti'
import { CONSULENZA } from '../lib/presentazione'

// Il riquadro grande che propone la consulenza a coach e capi di società, dentro l'app.
// Compare solo se in src/lib/presentazione.js ci sono i link di pagamento.
// chiudibile: "Non ora" lo nasconde per due settimane (nel Profilo resta sempre).
const CHIAVE = 'swimline4:consulenzaNonOra'
const euro = (n) => n.toLocaleString('it-IT', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })
const PAUSA = 14 * 864e5
const inPausa = () => {
  try { return Date.now() - Number(localStorage.getItem(CHIAVE) || 0) < PAUSA } catch { return false }
}

function Corsie() {
  return (
    <svg aria-hidden="true" viewBox="0 0 400 300" preserveAspectRatio="xMaxYMid slice" className="pointer-events-none absolute inset-0 h-full w-full">
      <g fill="none" stroke="#5aa2ff" strokeLinecap="round" strokeWidth="3" strokeDasharray="14 10" opacity="0.28">
        <path d="M190 -10 C 250 60, 210 130, 290 190 S 330 280, 400 320" />
        <path d="M250 -10 C 310 60, 270 130, 350 190 S 390 280, 460 320" />
        <path d="M310 -10 C 370 60, 330 130, 410 190 S 450 280, 520 320" />
      </g>
    </svg>
  )
}

export default function InvitoConsulenza({ chiudibile = false, consulenza = CONSULENZA }) {
  const { user } = useAuth()
  const pacchetti = consulenza.filter((c) => c.link)
  const [ore, setOre] = useState(pacchetti[0]?.ore)
  const [chiuso, setChiuso] = useState(() => chiudibile && inPausa())
  if (!pacchetti.length || chiuso) return null

  const scelto = pacchetti.find((c) => c.ore === ore) || pacchetti[0]
  const { alOra, risparmio } = convenienza(scelto, consulenza[0].prezzo)
  function nonOra() {
    try { localStorage.setItem(CHIAVE, String(Date.now())) } catch { /* ricompare al prossimo avvio */ }
    setChiuso(true)
  }

  return (
    <section aria-label="Consulenza" className="relative mb-3 overflow-hidden rounded-[28px] bg-abisso p-5 text-white lg:p-7">
      <Corsie />
      <div className="relative">
        <h2 className="max-w-[15ch] font-display text-[32px] font-extrabold leading-[1.02] tracking-[-0.03em] lg:text-[42px]">Una mano per la tua squadra</h2>
        <p className="mt-3 max-w-[38ch] text-[15px] font-medium leading-snug text-blue-200 lg:text-base">
          In videochiamata, solo tu e noi, su quello che ti serve adesso. Tu porti le domande, ne esci con le cose da fare.
        </p>

        <div role="radiogroup" aria-label="Quante ore" className="mt-5 grid grid-flow-col auto-cols-fr gap-1.5">
          {pacchetti.map((c) => {
            const attivo = c.ore === scelto.ore
            return (
              <button key={c.ore} type="button" role="radio" aria-checked={attivo} aria-label={`${quanteOre(c.ore)}, ${c.prezzo} €`} onClick={() => setOre(c.ore)}
                className={`flex min-h-[60px] flex-col items-center justify-center rounded-2xl leading-tight transition active:scale-[0.98] ${attivo ? 'bg-white text-abisso' : 'bg-[#1c3150] text-white'}`}>
                <span className="text-[13px] font-semibold">{quanteOre(c.ore)}</span>
                <span className="font-display text-lg font-extrabold">{c.prezzo} €</span>
              </button>
            )
          })}
        </div>
        <p aria-live="polite" className="mt-2.5 min-h-[20px] text-sm font-semibold text-blue-200">
          {risparmio > 0 ? <>{euro(alOra)} € all'ora: risparmi {risparmio} €</> : 'Con più ore, ogni ora costa meno'}
        </p>

        <a href={linkPagamento(scelto.link, user)}
          className="mt-3 flex min-h-[56px] items-center justify-center rounded-2xl bg-blue-600 px-4 text-center font-display text-lg font-extrabold transition hover:bg-blue-500 active:scale-[0.98]">
          Prenota {quanteOre(scelto.ore)} a {scelto.prezzo} €
        </a>
        {chiudibile && (
          <button type="button" onClick={nonOra} className="mt-1 min-h-[44px] w-full text-sm font-semibold text-blue-200">Non ora</button>
        )}
      </div>
    </section>
  )
}
