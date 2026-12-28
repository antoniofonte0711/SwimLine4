import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { attivaNotifiche, notificheAttive, notificheSupportate, serveHome } from '../lib/notifiche'
import { useRegole } from '../lib/regole'
import Icona from './Icona'

// Oggi: invito ad attivare le notifiche. L'interruttore nel Profilo da solo non lo trovava nessuno.
// Su iPhone dal browser non si possono attivare: si spiega come aggiungere l'app alla Home.
const CHIAVE = 'avviso-notifiche-rimandato'
const GIORNI = 14

const rimandato = () => {
  try { return Date.now() - Number(localStorage.getItem(CHIAVE) || 0) < GIORNI * 86400000 } catch { return false }
}

export default function AvvisoNotifiche() {
  const { user, staVedendoCome } = useAuth()
  const { puo } = useRegole()
  const [tipo, setTipo] = useState(null) // 'attiva' | 'home' | null
  const [invio, setInvio] = useState(false)
  const [errore, setErrore] = useState('')

  useEffect(() => {
    let attivo = true
    if (rimandato()) return
    if (serveHome()) return setTipo('home')
    if (!notificheSupportate() || Notification.permission === 'denied') return
    notificheAttive().then((si) => { if (attivo && !si) setTipo('attiva') }).catch(() => {})
    return () => { attivo = false }
  }, [])

  function rimanda() {
    try { localStorage.setItem(CHIAVE, String(Date.now())) } catch { /* si ripresenta alla prossima apertura */ }
    setTipo(null)
  }

  async function attiva() {
    setInvio(true)
    setErrore('')
    try {
      await attivaNotifiche(user.id)
      setTipo(null)
    } catch (e) {
      setErrore(e.message)
    }
    setInvio(false)
  }

  if (!tipo || staVedendoCome || !puo('p_notifiche')) return null
  return (
    <section aria-label="Notifiche sul telefono" className="lg:hidden bg-white rounded-3xl p-4 mt-3 mb-3 shadow-card">
      <p className="font-bold text-abisso flex items-center gap-2"><Icona nome="campanella" className="w-5 h-5 text-blue-600" />Attiva le notifiche</p>
      <p className="text-sm text-slate-500 mt-1">
        {tipo === 'home'
          ? <>Su iPhone: tocca <b>Condividi</b>, poi <b>Aggiungi alla schermata Home</b>. Apri SwimLine4 dalla nuova icona, accedi e attivale.</>
          : 'Ti avvisa quando esce l\'allenamento e quando fai un record, anche con l\'app chiusa.'}
      </p>
      {errore && <p role="alert" className="text-sm text-white bg-red-600 rounded-xl px-3 py-2 mt-2">{errore}</p>}
      <div className="flex gap-2 mt-3">
        {tipo === 'attiva' && <button type="button" onClick={attiva} disabled={invio}
          className="cliccabile flex-1 min-h-[44px] rounded-xl font-bold text-white bg-blue-600 disabled:opacity-60">{invio ? 'Attivo…' : 'Attiva'}</button>}
        <button type="button" onClick={rimanda}
          className="cliccabile flex-1 min-h-[44px] rounded-xl font-bold text-slate-600 bg-bordo">Non ora</button>
      </div>
    </section>
  )
}
