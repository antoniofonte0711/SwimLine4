import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import Icona from './Icona'
import { convenienza, linkPagamento, quanteOre } from '../lib/acquisti'
import { CONSULENZA } from '../lib/presentazione'

// La consulenza per coach e capi di società: in "Altro", sotto Tipi di lavoro.
// Un menu a tendina blu: chiuso invita a toccare, aperto mostra le ore e il pulsante per prenotare.
// Compare solo se in src/lib/presentazione.js ci sono i link di pagamento.
const euro = (n) => n.toLocaleString('it-IT', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })

function Corsie() {
  return (
    <svg aria-hidden="true" viewBox="0 0 400 300" preserveAspectRatio="xMaxYMid slice" className="pointer-events-none absolute inset-0 h-full w-full">
      <g fill="none" stroke="#ffffff" strokeLinecap="round" strokeWidth="3" strokeDasharray="14 10" opacity="0.18">
        <path d="M190 -10 C 250 60, 210 130, 290 190 S 330 280, 400 320" />
        <path d="M250 -10 C 310 60, 270 130, 350 190 S 390 280, 460 320" />
        <path d="M310 -10 C 370 60, 330 130, 410 190 S 450 280, 520 320" />
      </g>
    </svg>
  )
}

export default function InvitoConsulenza({ consulenza = CONSULENZA }) {
  const { user } = useAuth()
  const pacchetti = consulenza.filter((c) => c.link)
  const [ore, setOre] = useState(pacchetti[0]?.ore)
  const [aperto, setAperto] = useState(false)
  if (!pacchetti.length) return null

  const scelto = pacchetti.find((c) => c.ore === ore) || pacchetti[0]
  const { alOra, risparmio } = convenienza(scelto, consulenza[0].prezzo)

  return (
    <section aria-label="Consulenza" className="relative overflow-hidden rounded-3xl bg-blue-600 text-white shadow-card">
      <Corsie />
      <div className="relative">
        <button type="button" aria-expanded={aperto} aria-controls="consulenza-ore" onClick={() => setAperto(!aperto)}
          className="cliccabile flex min-h-[88px] w-full items-center gap-4 p-4 text-left">
          <span className="min-w-0 flex-1">
            <span className="block font-display text-[22px] font-extrabold leading-tight tracking-[-0.02em]">Una mano per la tua squadra</span>
            <span className="mt-1 block text-[14px] font-semibold text-white">Consulenza con noi, da {pacchetti[0].prezzo} €</span>
          </span>
          <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-blue-600">
            <Icona nome="freccia" className={`h-5 w-5 transition-transform ${aperto ? '-rotate-90' : 'rotate-90'}`} />
          </span>
        </button>

        {aperto && (
          <div id="consulenza-ore" className="px-4 pb-4">
            <p className="max-w-[38ch] text-[15px] font-medium leading-snug">
              In videochiamata, solo tu e noi, su quello che ti serve adesso. Tu porti le domande, ne esci con le cose da fare.
            </p>
            <div role="radiogroup" aria-label="Quante ore" className="mt-4 grid grid-flow-col auto-cols-fr gap-1.5">
              {pacchetti.map((c) => {
                const attivo = c.ore === scelto.ore
                return (
                  <button key={c.ore} type="button" role="radio" aria-checked={attivo} aria-label={`${quanteOre(c.ore)}, ${c.prezzo} €`} onClick={() => setOre(c.ore)}
                    className={`flex min-h-[60px] flex-col items-center justify-center rounded-2xl leading-tight transition active:scale-[0.98] ${attivo ? 'bg-white text-abisso' : 'bg-blue-800 text-white'}`}>
                    <span className="text-[13px] font-semibold">{quanteOre(c.ore)}</span>
                    <span className="font-display text-lg font-extrabold">{c.prezzo} €</span>
                  </button>
                )
              })}
            </div>
            <p aria-live="polite" className="mt-2.5 min-h-[20px] text-sm font-semibold">
              {risparmio > 0 ? <>{euro(alOra)} € all'ora: risparmi {risparmio} €</> : 'Con più ore, ogni ora costa meno'}
            </p>
            <a href={linkPagamento(scelto.link, user)}
              className="mt-3 flex min-h-[56px] items-center justify-center rounded-2xl bg-abisso px-4 text-center font-display text-lg font-extrabold transition active:scale-[0.98]">
              Prenota {quanteOre(scelto.ore)} a {scelto.prezzo} €
            </a>
          </div>
        )}
      </div>
    </section>
  )
}
