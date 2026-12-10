import { useState } from 'react'

// Compare solo sul vecchio indirizzo (Vercel): invita tutti a passare al nuovo.
const NUOVO = 'https://swimline4.swimline.workers.dev'
const VECCHIO = 'swim-line4.vercel.app'
// in sviluppo si può vedere con ?trasloco nell'indirizzo
const daMostrare = window.location.hostname === VECCHIO
  || (import.meta.env.DEV && window.location.search.includes('trasloco'))

export default function AvvisoTrasloco() {
  const [chiuso, setChiuso] = useState(false)
  const [copiato, setCopiato] = useState(false)
  if (!daMostrare || chiuso) return null

  async function copia() {
    try {
      await navigator.clipboard.writeText(NUOVO)
      setCopiato(true)
    } catch {
      window.prompt('Copia questo link', NUOVO) // telefoni che non permettono di copiare da soli
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="titolo-trasloco"
      className="fixed inset-0 z-[10000] bg-slate-900/90 overflow-y-auto flex p-4">
      <div className="m-auto w-full max-w-sm bg-white text-slate-900 rounded-3xl p-5 text-center shadow-2xl">
        <p id="titolo-trasloco" className="font-display text-2xl font-extrabold">SwimLine4 ha un nuovo indirizzo</p>
        <p className="mt-2 text-sm text-slate-600">Da adesso questo sito non è più quello ufficiale.</p>
        <p className="mt-4 select-all break-all rounded-2xl bg-slate-100 px-3 py-3 font-bold text-blue-700">{NUOVO}</p>
        <a href={NUOVO}
          className="mt-3 flex w-full min-h-[52px] items-center justify-center rounded-2xl bg-blue-600 text-lg font-extrabold text-white">
          Vai al nuovo sito
        </a>
        <button type="button" onClick={copia}
          className="mt-2 w-full min-h-[48px] rounded-2xl border-2 border-blue-600 font-extrabold text-blue-700">
          {copiato ? 'Copiato ✓' : 'Copia il link'}
        </button>
        <ol className="mt-4 space-y-1 text-left text-sm text-slate-700 list-decimal pl-5">
          <li>Tocca <b>Copia il link</b>.</li>
          <li>Apri <b>Safari</b> (iPhone) o <b>Chrome</b> e incollalo nella barra in alto.</li>
          <li>Entra con la <b>stessa email e password</b> di sempre: non devi registrarti di nuovo.</li>
          <li>Aggiungi di nuovo l'app alla schermata Home e togli quella vecchia.</li>
        </ol>
        <button type="button" onClick={() => setChiuso(true)}
          className="mt-3 w-full min-h-[44px] text-sm font-bold text-slate-500 underline">
          Per ora continuo qui
        </button>
      </div>
    </div>
  )
}
