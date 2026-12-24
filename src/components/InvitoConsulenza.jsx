import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import Icona from './Icona'
import { convenienza, gruppiConsulenza, linkPagamento } from '../lib/acquisti'
import { CONSULENZA, PIU_CALL, PROVA_PAGAMENTI } from '../lib/presentazione'

// La consulenza per coach e capi di società: in "Altro", sotto Tipi di lavoro.
// Un menu a tendina blu: chiuso invita a toccare, aperto mostra le scelte e il pulsante per prenotare.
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

export default function InvitoConsulenza({ consulenza = CONSULENZA, piuCall = PIU_CALL }) {
  const { user } = useAuth()
  const gruppi = gruppiConsulenza(consulenza, piuCall)
  const voci = gruppi.flatMap((g) => g.voci)
  const [nome, setNome] = useState(voci[0]?.nome)
  const [aperto, setAperto] = useState(false)
  if (!voci.length) return null

  const scelto = voci.find((c) => c.nome === nome) || voci[0]
  const { alOra, risparmio } = convenienza(scelto, consulenza[0].prezzo)

  return (
    <section aria-label="Consulenza" className="relative overflow-hidden rounded-3xl bg-blue-600 text-white shadow-card">
      <Corsie />
      <div className="relative">
        <button type="button" aria-expanded={aperto} aria-controls="consulenza-ore" onClick={() => setAperto(!aperto)}
          className="cliccabile flex min-h-[88px] w-full items-center gap-4 p-4 text-left">
          <span className="min-w-0 flex-1">
            <span className="block font-display text-[22px] font-extrabold leading-tight tracking-[-0.02em]">Una mano per la tua squadra</span>
            <span className="mt-1 block text-[14px] font-semibold text-white">Consulenza con noi, da {voci[0].prezzo} €</span>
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
            <div role="radiogroup" aria-label="Quanta consulenza">
              {gruppi.map((g) => (
                <div key={g.titolo} className="mt-4">
                  <p className="mb-1.5 text-[13px] font-bold">{g.titolo}</p>
                  <div className="grid grid-flow-col auto-cols-fr gap-1.5">
                    {g.voci.map((c) => {
                      const attivo = c.nome === scelto.nome
                      return (
                        <button key={c.nome} type="button" role="radio" aria-checked={attivo} aria-label={`${c.intero}, ${c.prezzo} €`} onClick={() => setNome(c.nome)}
                          className={`flex min-h-[60px] flex-col items-center justify-center rounded-2xl leading-tight transition active:scale-[0.98] ${attivo ? 'bg-white text-abisso' : 'bg-blue-800 text-white'}`}>
                          <span className="text-[13px] font-semibold">{c.nome}</span>
                          <span className="font-display text-lg font-extrabold">{c.prezzo} €</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
            <p aria-live="polite" className="mt-2.5 min-h-[20px] text-sm font-semibold">
              {risparmio > 0 ? <>{euro(alOra)} € all'ora: risparmi {risparmio} €</> : 'Più ore prendi, meno costa ogni ora'}
            </p>
            <a href={linkPagamento(scelto.link, user)}
              className="mt-3 flex min-h-[56px] items-center justify-center rounded-2xl bg-abisso px-4 text-center font-display text-lg font-extrabold transition active:scale-[0.98]">
              Prenota {scelto.intero} a {scelto.prezzo} €
            </a>
            {PROVA_PAGAMENTI && <p className="mt-2 text-center text-[13px] font-semibold">Pagamento di prova: non si paga niente davvero.</p>}
          </div>
        )}
      </div>
    </section>
  )
}
