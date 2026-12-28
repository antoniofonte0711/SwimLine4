import { lazy as reactLazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import { AuthProvider, useAuth } from './context/AuthContext'
import { CarrelloProvider } from './context/CarrelloContext'
import ProtectedRoute from './components/ProtectedRoute'
import AvvisoErrore from './components/AvvisoErrore'
import { useSegnalaAttivita } from './lib/attivita'
import Home from './pages/Home'
import Login from './pages/Login'
// Registrati arriva subito insieme ad Accedi: passando da una all'altra non lampeggia "Carico…"
import Registrati from './pages/Registrati'

// Le altre pagine si scaricano solo quando servono (bundle iniziale più leggero).
// Dashboard è lazy anche lei: porta con sé framer-motion (~120 KB).
// Dopo un nuovo rilascio main.jsx ricarica la pagina e l'import torna vuoto: si resta su "Carico…"
// finché il ricaricamento parte, invece di rompere la pagina (errore "reading 'default'" del 12/10)
const caricatori = []
const lazy = (carica) => {
  caricatori.push(carica)
  return reactLazy(() => carica().then((m) => m ?? new Promise(() => {})))
}
// Dopo l'accesso scarica in silenzio tutte le pagine: cambiando schermata non si aspetta più il download
function scaricaPagine() {
  caricatori.forEach((c) => c().catch(() => {}))
}
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Riepilogo = lazy(() => import('./pages/Riepilogo'))
const Funzioni = lazy(() => import('./pages/Funzioni'))
const Profilo = lazy(() => import('./pages/Profilo'))
const Allenamenti = lazy(() => import('./pages/Allenamenti'))
const Gare = lazy(() => import('./pages/Gare'))
const Storico = lazy(() => import('./pages/Storico'))
const Progressi = lazy(() => import('./pages/Progressi'))
const Previsioni = lazy(() => import('./pages/Previsioni'))
const Privacy = lazy(() => import('./pages/Privacy'))
const Guida = lazy(() => import('./pages/Guida'))
const Piani = lazy(() => import('./pages/Piani'))
const Prenota = lazy(() => import('./pages/Prenota'))
const Acquista = lazy(() => import('./pages/Acquista'))
const Condizioni = lazy(() => import('./pages/Condizioni'))
const Benvenuto = lazy(() => import('./pages/Benvenuto'))
const Presenze = lazy(() => import('./pages/Presenze'))
const Squadra = lazy(() => import('./pages/Squadra'))
const Record = lazy(() => import('./pages/Record'))
const Archivio = lazy(() => import('./pages/Archivio'))
const InArrivo = lazy(() => import('./pages/InArrivo'))
const AnalisiVideo = lazy(() => import('./pages/AnalisiVideo'))
const AdminPanel = lazy(() => import('./pages/AdminPanel'))
const Gestione = lazy(() => import('./pages/Gestione'))
const Impostazioni = lazy(() => import('./pages/Impostazioni'))
const Lavori = lazy(() => import('./pages/Lavori'))
const Calendario = lazy(() => import('./pages/Calendario'))
const Punti = lazy(() => import('./pages/Punti'))
const RisultatiAllenamento = lazy(() => import('./pages/RisultatiAllenamento'))
const Cronometro = lazy(() => import('./pages/Cronometro'))
const PresenzeAtleta = lazy(() => import('./pages/PresenzeAtleta'))
const NuovaPassword = lazy(() => import('./pages/NuovaPassword'))
const NonTrovata = lazy(() => import('./pages/NonTrovata'))
const Notifiche = lazy(() => import('./pages/Notifiche'))
const Iscrizione = lazy(() => import('./pages/Iscrizione'))

function SegnalaAttivita() {
  useSegnalaAttivita()
  const { user } = useAuth()
  useEffect(() => {
    if (!user) return
    const avvia = window.requestIdleCallback || ((f) => setTimeout(f, 1500))
    avvia(scaricaPagine)
  }, [user])
  return null
}

export default function App() {
  return (
    // reducedMotion="user": chi ha chiesto meno animazioni al telefono non vede movimenti
    <MotionConfig reducedMotion="user">
    <AuthProvider>
      <SegnalaAttivita />
      <CarrelloProvider>
        <BrowserRouter>
          <AvvisoErrore />
          <Suspense fallback={<div className="p-6 text-center text-slate-500">Carico…</div>}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/login" element={<Login />} />
              <Route path="/registrati" element={<Registrati />} />
              <Route path="/nuova-password" element={<NuovaPassword />} />
              <Route path="/iscrizione/:chiave" element={<Iscrizione />} />
              <Route path="/privacy" element={<Privacy />} />
              <Route path="/guida" element={<Guida />} />
              <Route path="/piani" element={<Piani />} />
              <Route path="/prenota" element={<Prenota />} />
              <Route path="/acquista" element={<Acquista />} />
              <Route path="/condizioni" element={<Condizioni />} />
              {/* qui riporta Stripe dopo il pagamento */}
              <Route path="/benvenuto" element={<Benvenuto />} />

              <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
              <Route path="/riepilogo" element={<ProtectedRoute><Riepilogo /></ProtectedRoute>} />
              <Route path="/funzioni" element={<ProtectedRoute><Funzioni /></ProtectedRoute>} />
              <Route path="/profilo" element={<ProtectedRoute><Profilo /></ProtectedRoute>} />
              <Route path="/notifiche" element={<ProtectedRoute><Notifiche /></ProtectedRoute>} />
              <Route path="/allenamenti" element={<ProtectedRoute><Allenamenti /></ProtectedRoute>} />
              <Route path="/gare" element={<ProtectedRoute><Gare /></ProtectedRoute>} />

              <Route path="/storico" element={<ProtectedRoute><Storico /></ProtectedRoute>} />
              <Route path="/progressi" element={<ProtectedRoute><Progressi /></ProtectedRoute>} />
              <Route path="/previsioni" element={<ProtectedRoute><Previsioni /></ProtectedRoute>} />
              <Route path="/squadra" element={<ProtectedRoute><Squadra /></ProtectedRoute>} />
              <Route path="/record" element={<ProtectedRoute><Record /></ProtectedRoute>} />
              <Route path="/archivio" element={<ProtectedRoute><Archivio /></ProtectedRoute>} />
              <Route path="/presenze" element={<ProtectedRoute requireCoach><Presenze /></ProtectedRoute>} />

              <Route path="/punti" element={<ProtectedRoute><Punti /></ProtectedRoute>} />
              <Route path="/calendario" element={<ProtectedRoute><Calendario /></ProtectedRoute>} />
              <Route path="/impostazioni" element={<ProtectedRoute requireCoach><Impostazioni /></ProtectedRoute>} />
              <Route path="/lavori" element={<ProtectedRoute requireCoach><Lavori /></ProtectedRoute>} />
              <Route path="/risultati" element={<ProtectedRoute requireCoach><RisultatiAllenamento /></ProtectedRoute>} />
              <Route path="/cronometro" element={<ProtectedRoute requireCoach><Cronometro /></ProtectedRoute>} />
              <Route path="/squadra/presenze/:id" element={<ProtectedRoute requireCoach><PresenzeAtleta /></ProtectedRoute>} />

              {/* Video: la sezione c'è per tutti, con l'avviso "attualmente non in funzione" */}
              <Route path="/video" element={<ProtectedRoute><InArrivo titolo="Video" fermo /></ProtectedRoute>} />
              {/* Analisi video (velocità dall'immagine): solo coach, in costruzione -> solo sviluppo e anteprima */}
              <Route path="/analisi-video" element={<ProtectedRoute requireCoach><AnalisiVideo /></ProtectedRoute>} />

              {/* Sezione riservata: solo account con role = 'admin' */}
              <Route path="/gestione" element={<ProtectedRoute><Gestione /></ProtectedRoute>} />
              <Route path="/admin" element={<ProtectedRoute requireAdmin><AdminPanel /></ProtectedRoute>} />

              <Route path="*" element={<NonTrovata />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </CarrelloProvider>
    </AuthProvider>
    </MotionConfig>
  )
}
