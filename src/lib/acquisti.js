// Dal pagamento di Stripe all'app (migrazione 88 e supabase/functions/pagamenti).
// Dopo il pagamento Stripe riporta su /benvenuto?sessione=cs_...: quel numero lo conosce solo chi ha pagato.

const CHIAVE = 'swimline4:acquisto'
export const leggiSessione = (testo) => (/^cs_[A-Za-z0-9_]{10,200}$/.test(testo || '') ? testo : '')

// Il pagamento da finire di attivare resta sul telefono: sopravvive a registrazione, email di conferma e accesso
export function ricordaAcquisto(sessione) {
  try { localStorage.setItem(CHIAVE, sessione) } catch { /* memoria piena o bloccata: resta il numero salvato nell'account */ }
}
export function acquistoInSospeso() {
  try { return leggiSessione(localStorage.getItem(CHIAVE)) } catch { return '' }
}
export function dimenticaAcquisto() {
  try { localStorage.removeItem(CHIAVE) } catch { /* ignorato */ }
}

// Chi compra da dentro l'app: Stripe riceve il suo id (così l'acquisto è già suo) e trova l'email scritta
export function linkPagamento(link, utente) {
  if (!link || !utente) return link
  const u = new URL(link)
  u.searchParams.set('client_reference_id', utente.id)
  if (utente.email) u.searchParams.set('prefilled_email', utente.email)
  return u.toString()
}

export const quanteOre = (ore) => `${ore} ${ore === 1 ? 'ora' : 'ore'}`

// Le scelte in vendita, divise in una call unica (a ore) e più call da 1 ora nella stessa settimana.
// "ore" è il totale delle ore, anche per i pacchetti di call.
export function gruppiConsulenza(consulenza, piuCall) {
  return [
    { titolo: 'Una call', voci: consulenza.map((c) => ({ ...c, id: `ore${c.ore}`, quante: 1, durata: c.ore, nome: quanteOre(c.ore), intero: quanteOre(c.ore) })) },
    { titolo: 'Più call da 1 ora in una settimana', voci: piuCall.map((c) => ({ ...c, id: `call${c.call}`, quante: c.call, durata: 1, ore: c.call, nome: `${c.call} call`, intero: `${c.call} call da 1 ora` })) },
  ].map((g) => ({ ...g, voci: g.voci.filter((v) => v.link) })).filter((g) => g.voci.length)
}

// La prenotazione fatta prima di pagare: Stripe la riporta all'avviso di pagamento, il telefono la ritrova su /benvenuto
const PRENOTATA = 'swimline4:prenotazione'
export function ricordaPrenotazione(id) {
  try { localStorage.setItem(PRENOTATA, id) } catch { /* ignorato */ }
}
export function prenotazioneFatta() {
  try { return localStorage.getItem(PRENOTATA) || '' } catch { return '' }
}

// Quanto costa ogni ora del pacchetto e quanto si risparmia rispetto a comprarle una alla volta
export function convenienza({ ore, prezzo }, unaOra) {
  return { alOra: prezzo / ore, risparmio: unaOra * ore - prezzo }
}

// Si va solo sulla pagina di Stripe
export const paginaStripe = (url) => (/^https:\/\/checkout\.stripe\.com\//.test(url || '') ? url : '')

// Quando si rinnova (o finisce, se il rinnovo è spento): lo stesso giorno di ogni anno
export function prossimoRinnovo(creatoIl, adesso = new Date()) {
  const d = new Date(creatoIl)
  do d.setFullYear(d.getFullYear() + 1)
  while (d <= adesso)
  return d
}
export const ultimoGiornoRimborso = (creatoIl, giorni) => new Date(new Date(creatoIl).getTime() + giorni * 864e5)
