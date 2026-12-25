import { Scheletro } from '../admin/ui'
import Iscrizioni from '../iscrizioni/Iscrizioni'
import Messaggi from './Messaggi'
import Quadro from './Quadro'

export const SCHEDE_SOCIETA = [['quadro', 'Quadro'], ['messaggi', 'Messaggi'], ['iscrizioni', 'Iscrizioni']]

// Le pagine del capo sull'intera società
export default function Societa({ societa, squadre, nomi, dati, scheda, onApri, onSquadra }) {
  return (
    <>
      <div className="print:hidden">
        <h1 className="font-display text-[34px] font-extrabold leading-tight">{societa.nome}</h1>
        <p className="text-slate-600">{squadre.length} {squadre.length === 1 ? 'squadra' : 'squadre'} · sei il capo della società</p>
      </div>
      <div role="tablist" aria-label="Sezioni della società" className="print:hidden flex flex-wrap gap-1 border-b border-slate-300">
        {SCHEDE_SOCIETA.map(([k, nome]) => (
          <button key={k} type="button" role="tab" aria-selected={scheda === k} onClick={() => onApri(k)}
            className={`min-h-[48px] px-4 font-bold border-b-[3px] -mb-px ${scheda === k ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-600'}`}>{nome}</button>
        ))}
      </div>
      {scheda === 'iscrizioni' ? <Iscrizioni societaId={societa.id} squadre={squadre} />
        : scheda === 'messaggi' ? <Messaggi squadre={squadre} nomi={nomi} insieme="tutta la società" />
        : !dati ? <Scheletro righe={5} />
          : <Quadro societa={societa} squadre={squadre} dati={dati} onApri={onSquadra} />}
    </>
  )
}
