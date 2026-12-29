import { useRegole } from '../lib/regole'
import DalPiano from './DalPiano'

function ScegliFoto({ onFoto, rifai, somma }) {
  const scelto = (e) => {
    const f = e.target.files?.[0]
    e.target.value = '' // la stessa foto si può riprovare
    if (f) onFoto(f)
  }
  return (
    <div className="grid grid-cols-2 gap-2 mt-3">
      {[[rifai ? (somma ? 'Aggiungi una foto' : 'Rifai la foto') : 'Scatta la foto', { capture: 'environment' }, rifai ? 'text-blue-600 bg-schiuma' : 'text-white bg-blue-600'], ['Dalla galleria', {}, 'text-blue-600 bg-schiuma']].map(([nome, extra, colori]) => (
        <label key={nome} className={`cliccabile flex items-center justify-center min-h-[48px] px-2 rounded-2xl font-bold text-center focus-within:ring-2 focus-within:ring-blue-400 ${colori}`}>
          {nome}
          <input type="file" accept="image/*" {...extra} onChange={scelto} className="sr-only" />
        </label>
      ))}
    </div>
  )
}

// La parte "foto" di chi legge un foglio (allenamento o tempi): scatta, avanzamento, errori e foto rimaste nella settimana.
// Lo stato arriva da useFotoFoglio. I figli (che cosa scrivere sul foglio) si vedono prima di scattare.
export default function FotoFoglio({ foto, leggendo, onFoto, contate, restano, finite, alt, somma = false, children }) {
  const { puo } = useRegole()
  return (
    <>
      {finite && <DalPiano piano={puo('p_foto') ? 'Intermedio' : 'Base'} limite className="">{puo('p_foto') ? 'Le 3 foto di questa settimana sono finite.' : 'La foto di questa settimana è già stata usata.'}</DalPiano>}
      {!foto && !finite && children}
      {contate && restano > 0 && <p className="text-xs font-semibold text-slate-600 mt-2">{restano === 1 ? 'Ti resta 1 foto' : `Ti restano ${restano} foto`} questa settimana.</p>}
      {!foto && !finite && <p className="text-xs text-slate-500 mt-2">La foto resta sul telefono. La prima volta si scarica il lettore (circa 40 MB).</p>}
      {foto && (
        <a href={foto.url} target="_blank" rel="noreferrer" aria-label="Apri la foto grande">
          <img src={foto.url} alt={alt} className="w-full max-h-72 object-contain rounded-2xl bg-bordo" />
        </a>
      )}
      {leggendo && (
        <div role="status" className="mt-3">
          <p className="text-sm font-semibold text-abisso">{foto.fase === 'scarico' ? 'Preparo il lettore…' : 'Leggo il foglio…'}</p>
          <div className="h-2 mt-2 rounded-full bg-bordo overflow-hidden"><div className="h-full bg-blue-600" style={{ width: `${Math.round(foto.quanto * 100)}%` }} /></div>
        </div>
      )}
      {foto?.errore && <p role="alert" className="mt-3 text-[13px] font-semibold text-amber-900 bg-amber-100 rounded-2xl px-3 py-2">{foto.errore}</p>}
      {!leggendo && !finite && <ScegliFoto onFoto={onFoto} rifai={!!foto} somma={somma} />}
    </>
  )
}
