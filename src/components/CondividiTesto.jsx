import { useState } from 'react'

// Manda un testo (WhatsApp, email…) con il foglio di condivisione del telefono; dove non c'è, lo copia
export default function CondividiTesto({ testo, etichetta }) {
  const [esito, setEsito] = useState('')
  async function condividi() {
    setEsito('')
    if (navigator.share) {
      try { await navigator.share({ text: testo }); return } catch (e) { if (e?.name === 'AbortError') return }
    }
    try {
      await navigator.clipboard.writeText(testo)
      setEsito('Copiato: incollalo dove vuoi.')
    } catch { setEsito('Questo dispositivo non lascia copiare il testo.') }
  }
  return (
    <>
      <button type="button" onClick={condividi}
        className="cliccabile w-full min-h-[48px] rounded-2xl bg-white border border-linea text-blue-600 font-bold">{etichetta}</button>
      {esito && <p role="status" className="text-sm text-slate-500 text-center mt-2">{esito}</p>}
    </>
  )
}
