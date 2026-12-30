import { supabase } from './supabaseClient'

const uguali = (a, b) => JSON.stringify(a || []) === JSON.stringify(b)

// Le categorie (C1, B1…) di molti giorni insieme, come fa l'editor per un giorno solo: dove c'è già un allenamento cambia
// solo la categoria, dove non c'è nasce una bozza che gli atleti non vedono.
// Restituisce { errore } oppure { annulla }: una funzione che rimette tutto com'era.
export async function segnaCategorie({ squadra, coachId, giorni }) {
  const perData = new Map()
  for (const g of giorni) perData.set(g.data, [...new Set([...(perData.get(g.data) || []), ...g.categorie])])
  if (!perData.size) return { annulla: async () => null }
  const tabella = () => supabase.from('allenamenti_squadra')
  const no = (error) => ({ errore: 'Non sono riuscito a segnare i lavori dei giorni: ' + error.message })

  const { data: gia, error } = await tabella().select('id, data, categorie').eq('squadra_id', squadra.id).in('data', [...perData.keys()])
  if (error) return no(error)
  const cambiati = (gia || []).filter((p) => !uguali(p.categorie, perData.get(p.data)))
  const nuovi = [...perData].filter(([d]) => !(gia || []).some((p) => p.data === d))

  let nati = []
  const fatti = []
  async function annulla() {
    // una bozza che intanto il coach ha scritto o pubblicato non si tocca
    const ora = nati.length ? await tabella().select('id, righe, pubblicato').in('id', nati) : { data: [] }
    const vuote = (ora.data || []).filter((p) => !p.pubblicato && !p.righe?.length).map((p) => p.id)
    const via = vuote.length ? await tabella().delete().in('id', vuote) : ora
    const indietro = await Promise.all(fatti.map((p) => tabella().update({ categorie: p.categorie ?? [] }).eq('id', p.id)))
    window.dispatchEvent(new Event('allenamenti-cambiati'))
    return [via, ...indietro].find((r) => r.error)?.error.message || null
  }

  if (nuovi.length) {
    const r = await tabella().insert(nuovi.map(([data, categorie]) => ({
      squadra_id: squadra.id, coach_id: squadra.coach_id || coachId, data, categorie, righe: [],
      visibilita: 'squadra', pubblicato: false, visibile_dal: null,
    }))).select('id')
    if (r.error) return no(r.error)
    nati = (r.data || []).map((x) => x.id)
  }
  const esiti = await Promise.all(cambiati.map((p) => tabella().update({ categorie: perData.get(p.data) }).eq('id', p.id)))
  esiti.forEach((r, i) => { if (!r.error) fatti.push(cambiati[i]) })
  const male = esiti.find((r) => r.error)
  if (male) { await annulla(); return no(male.error) } // o tutti o nessuno
  window.dispatchEvent(new Event('allenamenti-cambiati'))
  return { annulla }
}
