import { useState } from 'react'
import { normalizzaTempo, tempoValido, ESEMPIO_TEMPO, ERRORE_TEMPO_BREVE } from '../lib/tempo'
import ConEmoji from './ConEmoji'

const CAMPO = 'w-full border bg-gray-50 rounded-xl px-3 py-2.5 focus:outline-none focus:ring-2'

// Campo tempo unico per tutta l'app: completa e formatta da solo quando esci dal campo
export default function InputTempo({ value, onChange, etichetta, ariaLabel, vuotoOk = false, extra = '' }) {
  const [errore, setErrore] = useState(false)
  const [attivo, setAttivo] = useState(false)

  function alUscire() {
    const n = normalizzaTempo(value)
    if (!n && vuotoOk) return setErrore(false)
    if (n !== value) onChange(n)
    setErrore(!tempoValido(n))
  }

  const n = normalizzaTempo(value)
  const anteprima = n && n !== value && tempoValido(n) ? n : ''

  return (
    <div>
      {etichetta && <label className="block text-xs text-slate-500 mb-1"><ConEmoji testo={etichetta} /></label>}
      <div className="relative">
        <input value={value || ''} placeholder={ESEMPIO_TEMPO} aria-label={ariaLabel || etichetta}
          inputMode="decimal" autoComplete="off"
          onChange={(e) => { setErrore(false); onChange(e.target.value) }}
          onFocus={() => setAttivo(true)} onBlur={() => { setAttivo(false); alUscire() }}
          className={`${CAMPO} ${extra} ${attivo ? "pr-20" : ""} ${errore ? 'border-red-400 ring-red-200 focus:ring-red-300' : 'border-gray-200 focus:ring-blue-400'}`} />
        {attivo && (
          <span className="absolute right-1.5 top-1/2 -translate-y-1/2 flex gap-1">
            {[["'", "minuti"], ['"', "secondi"]].map(([c, nome]) => (
              <button key={c} type="button" aria-label={`Inserisci ${nome}`} tabIndex={-1}
                onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()}
                onClick={() => onChange((value || "") + c)}
                className="w-8 h-8 rounded-lg bg-white border border-gray-200 text-slate-600 font-semibold">{c}</button>
            ))}
          </span>
        )}
      </div>
      {errore
        ? <p className="text-xs text-red-500 mt-1">{ERRORE_TEMPO_BREVE}</p>
        : anteprima && <p className="text-xs text-slate-500 mt-1">Capito: {anteprima} <span className="opacity-70">(' = minuti, " = secondi)</span></p>}
    </div>
  )
}
