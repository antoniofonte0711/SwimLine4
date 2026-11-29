// Il calendario personale del coach (Apple o Google): un indirizzo che il telefono rilegge da solo.
// Qui, senza database: il file con gli eventi e i collegamenti per aggiungerlo.
import { categorieDi } from './etichetteGiorno.js'
import { creaCalendario } from './ics.js'

const rigaTesto = (r) => {
  const giri = r.serie ? Math.max(1, Number(r.serie.giri) || 1) : 1
  const n = Math.max(1, Math.round((Number(r.ripetizioni) || 1) / giri))
  return [
    `${n > 1 ? `${n}×` : ''}${r.distanza} ${r.stile || ''}`.trim(),
    r.tipo_lavoro,
    r.serie && `serie ${giri} giri`,
    r.ripartenza && `rip. ${r.ripartenza}`,
  ].filter(Boolean).join(' · ')
}

function eventoAllenamento(p) {
  const nome = categorieDi(p).join(' · ') || 'Allenamento'
  const metri = (p.righe || []).reduce((s, r) => s + (Number(r.distanza) || 0) * (Number(r.ripetizioni) || 1), 0)
  return {
    uid: `allenamento-${p.id}`,
    data: p.data,
    nome: `🏊 ${nome}${p.pubblicato ? '' : ' (bozza)'}`,
    dettagli: [(p.titolo || '').trim(), metri && `${(metri / 1000).toFixed(1).replace('.', ',')} km`, ...(p.righe || []).map(rigaTesto)]
      .filter(Boolean).join('\n'),
  }
}

// Stesso giorno e stesso nome = stesso evento anche quando il telefono rilegge
const eventoGara = (g) => ({
  uid: `gara-${g.data}-${String(g.nome || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60)}`,
  data: g.data,
  nome: `🏆 Gara: ${g.nome || 'Gara'}`,
  luogo: g.luogo,
})

// dati = risposta della funzione calendario_squadra
export function calendarioIcs(dati) {
  return creaCalendario(
    [...(dati.allenamenti || []).map(eventoAllenamento), ...(dati.gare || []).map(eventoGara)],
    `SwimLine4 ${dati.squadra || ''}`.trim(),
  )
}

export function collegamenti(chiave, origine) {
  const indirizzo = `${origine}/api/calendario?k=${chiave}`
  const webcal = indirizzo.replace(/^https?:/, 'webcal:')
  return { indirizzo, apple: webcal, google: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}` }
}
