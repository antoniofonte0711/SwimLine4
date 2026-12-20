import { haEventi } from '../../lib/analisiVideo/vasche'

// Barra per segnare i momenti della scheda delle vasche. Sta sopra i comandi del video.
// Prima i riferimenti sulla corsia (si toccano sul video), poi i momenti mentre il video va piano.

const TASTI = [
  ['via', 'Via', 'V'],
  ['movimento', 'Si muove', 'M'],
  ['uscita', 'Esce dall\'acqua', 'E'],
  ['bracciata', 'Bracciata', 'B'],
  ['passaggio', 'Passa un segno', 'P'],
  ['muro', 'Tocca il muro', 'T'],
]

const n1 = (v) => String(v).replace('.', ',')

const piccolo = 'h-9 px-3 rounded-full bg-white/15 text-xs font-bold disabled:opacity-40'

export default function PannelloSegna({
  riferimento, nPunti, erroreScala, onSalta, onFatto, onRifaiRiferimenti,
  eventi, attesa, onSegna, onAnnulla, puoAnnullare, onVelocita, onRivedi, onScarica, scaricando, esportabile, onChiudi,
  attesaSegno, segni, onSegno, onAnnullaSegno, onTabella, onCaricaTracciamento,
}) {
  if (riferimento) {
    return (
      <div className="mb-2" aria-live="polite">
        <p className="text-sm font-bold text-center mb-2">Tocca sul video {riferimento.testo}</p>
        <p className="text-[11px] text-white/70 text-center mb-2">Servono le due corde della corsia: quella dietro e quella davanti. Il telefono deve essere fermo.</p>
        <div className="flex justify-center gap-2 flex-wrap">
          <button type="button" onClick={onSalta} className={piccolo}>Non si vede: salta</button>
          <button type="button" onClick={onFatto} disabled={nPunti < 2} className={piccolo}>Ho finito ({nPunti})</button>
          <button type="button" onClick={onChiudi} className={piccolo}>Chiudi</button>
        </div>
      </div>
    )
  }
  if (attesaSegno) {
    return (
      <div className="mb-2" aria-live="polite">
        <p className="text-sm font-bold text-center mb-2">Che segno ha passato la testa? (metri dal muro da cui è partito)</p>
        <div className="flex justify-center gap-1.5 flex-wrap mb-2">
          {segni.map((m) => (
            <button key={m} type="button" onClick={() => onSegno(m)} className="h-11 min-w-[56px] px-3 rounded-campo bg-green-600 text-sm font-bold">{n1(m)} m</button>
          ))}
        </div>
        <div className="flex justify-center">
          <button type="button" onClick={onAnnullaSegno} className={piccolo}>Annulla</button>
        </div>
      </div>
    )
  }
  return (
    <div className="mb-2">
      {erroreScala && <p role="alert" className="text-[12px] text-amber-300 text-center mb-1">{erroreScala}</p>}
      {attesa
        ? <p className="text-sm font-bold text-center mb-2" aria-live="polite">Tocca sul video la testa dove esce dall'acqua</p>
        : <p className="text-[11px] text-white/70 text-center mb-2">Ferma il video nel momento giusto e premi il tasto (frecce = un fotogramma).</p>}
      <div className="flex justify-center gap-1.5 flex-wrap mb-2">
        {TASTI.map(([tipo, nome, tasto]) => (
          <button key={tipo} type="button" onClick={() => onSegna(tipo)} aria-keyshortcuts={tasto}
            disabled={tipo === 'uscita' && nPunti < 2}
            className={`h-11 px-3 rounded-campo text-sm font-bold disabled:opacity-40 ${tipo === 'bracciata' ? 'bg-blue-500' : attesa && tipo === 'uscita' ? 'bg-green-600' : 'bg-white/15'}`}>
            {nome}
          </button>
        ))}
      </div>
      <div className="flex justify-center gap-1.5 flex-wrap">
        <button type="button" onClick={onAnnulla} disabled={!puoAnnullare} className={piccolo}>Annulla l'ultimo</button>
        <button type="button" onClick={onRifaiRiferimenti} className={piccolo}>Rifai i riferimenti</button>
        <button type="button" onClick={onTabella} className={`${piccolo} !bg-green-600`}>Velocità per tratto</button>
        <label className={`${piccolo} inline-flex items-center cursor-pointer`}>
          Carica il tracciamento
          <input type="file" accept=".json,.zip,application/json,application/zip" className="sr-only" onChange={onCaricaTracciamento} />
        </label>
        <button type="button" onClick={onVelocita} className={piccolo}>Segui il nuotatore</button>
        <button type="button" onClick={onRivedi} disabled={!haEventi(eventi)} className={piccolo}>Rivedi</button>
        {esportabile && (
          <button type="button" onClick={onScarica} disabled={!haEventi(eventi) || scaricando !== null} className={piccolo}>
            {scaricando !== null ? `Creo il video ${Math.round(scaricando * 100)}%` : 'Scarica il video'}
          </button>
        )}
        <button type="button" onClick={onChiudi} className={piccolo}>Chiudi</button>
      </div>
    </div>
  )
}
