import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import { avviaAspetto } from './lib/preferenze'
import { avviaRegistroErrori } from './lib/registroErrori'
import ReteDiSicurezza from './components/ReteDiSicurezza'
import { avviaControlloAggiornamenti } from './lib/aggiornamento'

avviaAspetto()
avviaRegistroErrori()

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ReteDiSicurezza>
      <App />
    </ReteDiSicurezza>
  </React.StrictMode>
)

// Dopo un nuovo rilascio i file delle pagine cambiano nome: se una pagina
// non si carica (app rimasta aperta), ricarico una volta per prendere la versione nuova
window.addEventListener('vite:preloadError', (e) => {
  try {
    if (sessionStorage.getItem('ricaricato')) return
    sessionStorage.setItem('ricaricato', '1')
  } catch { return }
  e.preventDefault()
  window.location.reload()
})
window.addEventListener('load', () => {
  setTimeout(() => { try { sessionStorage.removeItem('ricaricato') } catch { /* non disponibile */ } }, 10000)
})

if (import.meta.env.PROD) avviaControlloAggiornamenti()

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  })
}