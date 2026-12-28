// Il pagamento di un piano: lo apre il server (supabase/functions/compra), qui si manda solo la scelta.
import { supabase } from './supabaseClient'
import { paginaStripe } from './acquisti'
import { PROVA_PAGAMENTI, URL_COMPRA } from './presentazione'

const ERRORI = {
  troppe: 'Troppi tentativi da questo collegamento: riprova tra un\'ora.',
  gia_attivo: 'Hai già questo piano: lo trovi nel tuo Profilo.',
  condizioni: 'Prima accetta le condizioni di vendita.',
  accesso: 'L\'accesso è scaduto: esci e rientra, poi riprova.',
  non_trovato: 'Non trovo questo abbonamento: scrivici da "Segnala un problema".',
}
export const spiegaErrore = (codice) => ERRORI[codice] || 'Non riesco ad aprire il pagamento. Controlla la rete e riprova: non hai pagato niente.'

async function chiedi(corpo) {
  const { data } = await supabase.auth.getSession()
  const token = data?.session?.access_token
  const r = await fetch(URL_COMPRA, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(corpo),
  }).catch(() => null)
  const esito = await r?.json().catch(() => null)
  if (!r?.ok || !esito) throw new Error(esito?.errore || 'non_disponibile')
  return esito
}

// scelta: { piano } oppure { verifica: true }
export async function apriPagamento(scelta) {
  const { url } = await chiedi({ ...scelta, accetto: true, prova: PROVA_PAGAMENTI })
  if (!paginaStripe(url)) throw new Error('non_disponibile')
  window.location.assign(url)
}

export const disdiciRinnovo = (sessione) => chiedi({ disdici: sessione })
