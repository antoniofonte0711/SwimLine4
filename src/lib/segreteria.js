import { categoriaFin } from './categorie'
import { testoCsv } from './csv'
import { dataLocale } from './lavori'
import { addGiorni } from './pianoSquadra'
import { riepilogoPresenze } from './presenze'

// Conti della segreteria del gestionale (migrazione 93): certificati, presenze del mese e cose da fare

export const CERTIFICATI = { scaduto: 'Scaduto', in_scadenza: 'In scadenza', manca: 'Manca', ok: 'In regola' }
const URGENZA = Object.keys(CERTIFICATI)
export const GIORNI_AVVISO = 3 // la stessa pausa della funzione gestione_avvisa_certificato

export function statoCertificato(scadenza, oggi = dataLocale()) {
  if (!scadenza) return 'manca'
  if (scadenza < oggi) return 'scaduto'
  return scadenza <= addGiorni(oggi, 30) ? 'in_scadenza' : 'ok'
}

// Prima i più urgenti, poi per data e per cognome
export function perUrgenza(atleti, oggi = dataLocale()) {
  const posto = (a) => URGENZA.indexOf(statoCertificato(a.certificato, oggi))
  return [...atleti].sort((a, b) => posto(a) - posto(b) || (a.certificato || '').localeCompare(b.certificato || '') || perCognome(a, b))
}

export const nomeIntero = (a) => `${a.cognome || ''} ${a.nome || ''}`.trim()
export const perCognome = (a, b) => nomeIntero(a).localeCompare(nomeIntero(b), 'it', { sensitivity: 'base' })

export const daAvvisare = (a, oggi = dataLocale(), adesso = Date.now()) => statoCertificato(a.certificato, oggi) !== 'ok'
  && (!a.avvisato_il || adesso - new Date(a.avvisato_il) >= GIORNI_AVVISO * 864e5)

// La categoria scritta dal coach, altrimenti quella calcolata dall'anno di nascita
export const categoriaDi = (a, oggi = new Date()) => a.categoria || categoriaFin(a.anno ? `${a.anno}-01-01` : null, a.sesso, oggi) || ''

export function percentualePresenze(a) {
  const totale = a.presenti + a.assenti
  return totale ? Math.round((a.presenti / totale) * 100) : null
}

export const dataIt = (s) => (s ? s.split('-').reverse().join('/') : '')

export function csvAtleti(atleti, schede, oggi = dataLocale()) {
  const personali = (a) => (schede ? [a.anno, categoriaDi(a), a.id_fin, a.id_uisp] : [])
  return testoCsv([
    ['Cognome', 'Nome', ...(schede ? ['Anno', 'Categoria', 'Tessera FIN', 'Tessera UISP'] : []), 'Certificato', 'Stato certificato', 'Presenze', 'Assenze', 'Giustificate', 'Presenze %'],
    ...atleti.map((a) => [a.cognome, a.nome, ...personali(a), dataIt(a.certificato), CERTIFICATI[statoCertificato(a.certificato, oggi)],
      a.presenti, a.assenti, a.giustificati, percentualePresenze(a)]),
  ])
}

// ---------- Presenze del mese ----------
export const SIGLE = { presente: 'P', assente: 'A', non_penale: 'G' }

export function giorniDelMese(mese) {
  const [y, m] = mese.split('-').map(Number)
  return Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => `${mese}-${String(i + 1).padStart(2, '0')}`)
}

export function spostaMese(mese, n) {
  const [y, m] = mese.split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export const chiaveSegno = (atletaId, data) => `${atletaId}|${data}`

export const contaMese = (atletaId, giorni, segni) =>
  riepilogoPresenze(giorni.map((g) => ({ stato: segni[chiaveSegno(atletaId, g)] })))

export function csvMese(atleti, giorni, segni) {
  return testoCsv([
    ['Atleta', ...giorni.map(dataIt), 'Presenze', 'Assenze', 'Giustificate', 'Presenze %'],
    ...atleti.map((a) => {
      const c = contaMese(a.id, giorni, segni)
      return [nomeIntero(a), ...giorni.map((g) => SIGLE[segni[chiaveSegno(a.id, g)]] || ''), c.presenti, c.assenti, c.nonPenale, c.percentuale]
    }),
  ])
}

// ---------- Da fare ----------
const plurale = (n, uno, molti) => `${n} ${n === 1 ? uno : molti}`

// squadra: quella di gestione_dati; dati: la stessa squadra in gestione_segreteria (può mancare)
// certificati: false se il piano della squadra non li comprende
export function cosaDaFare(squadra, dati, oggi = dataLocale(), conCertificati = true) {
  const cose = []
  const richieste = squadra.persone_si ? squadra.richieste.length + squadra.coach.filter((c) => c.stato === 'in_attesa').length : 0
  if (richieste) cose.push({ id: 'richieste', scheda: 'persone', titolo: plurale(richieste, 'persona da approvare', 'persone da approvare') })
  if (!dati) return cose
  const nomi = (stato) => dati.atleti.filter((a) => statoCertificato(a.certificato, oggi) === stato).map((a) => `${a.nome || ''} ${a.cognome || ''}`.trim())
  const certificati = (stato, uno, molti, urgente) => {
    const chi = conCertificati ? nomi(stato) : []
    if (chi.length) cose.push({ id: stato, scheda: 'certificati', urgente, titolo: plurale(chi.length, uno, molti), sotto: chi.slice(0, 4).join(', ') + (chi.length > 4 ? ` e altri ${chi.length - 4}` : '') })
  }
  certificati('scaduto', 'certificato scaduto', 'certificati scaduti', true)
  certificati('in_scadenza', 'certificato scade entro 30 giorni', 'certificati scadono entro 30 giorni')
  certificati('manca', 'atleta senza certificato', 'atleti senza certificato')
  if (dati.scoperti.length) {
    cose.push({
      id: 'presenze', scheda: 'presenze', mese: dati.scoperti[0].data.slice(0, 7),
      titolo: plurale(dati.scoperti.length, 'giorno con presenze da segnare', 'giorni con presenze da segnare'),
      sotto: dati.scoperti.slice(0, 5).map((s) => `${dataIt(s.data).slice(0, 5)} (${s.segnati} su ${s.atleti})`).join(', '),
    })
  }
  return cose
}
