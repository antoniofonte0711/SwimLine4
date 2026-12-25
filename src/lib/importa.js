// Righe di un foglio (Excel, CSV o celle incollate) → persone { nome, cognome, email }.
// L'email si riconosce da sola; con la riga dei titoli le colonne possono stare in qualunque ordine.
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
const pulisci = (v) => String(v ?? '').trim()

export function persone(righe) {
  const tabella = righe.map((r) => r.map(pulisci)).filter((r) => r.some(Boolean))
  if (!tabella.length) return { valide: [], scartate: 0 }
  const titoli = tabella[0].map((t) => t.toLowerCase())
  const conTitoli = !tabella[0].some((c) => EMAIL.test(c)) && titoli.some((t) => /nome|mail/.test(t))
  const iNome = conTitoli ? titoli.findIndex((t) => t === 'nome' || t === 'name') : -1
  const iCognome = conTitoli ? titoli.findIndex((t) => t.includes('cognome')) : -1
  const viste = new Set()
  const valide = []
  let scartate = 0
  for (const r of tabella.slice(conTitoli ? 1 : 0)) {
    const email = (r.find((c) => EMAIL.test(c)) || '').toLowerCase()
    const altre = r.filter((c) => c && !EMAIL.test(c) && !/^[\d/.+\s-]+$/.test(c))
    let nome = iNome >= 0 ? r[iNome] : altre[0] || ''
    let cognome = iCognome >= 0 ? r[iCognome] : iNome >= 0 ? '' : altre[1] || ''
    if (!email || !nome || viste.has(email)) { scartate += 1; continue }
    viste.add(email)
    valide.push({ nome, cognome, email })
  }
  return { valide, scartate }
}

// celle incollate (tabulazioni) o righe di un CSV (; oppure ,)
export function daTesto(testo) {
  const linee = testo.replace(/^\uFEFF/, '').split(/\r?\n/)
  const sep = linee.some((l) => l.includes('\t')) ? '\t' : linee.some((l) => l.includes(';')) ? ';' : ','
  return linee.map((l) => l.split(sep).map((c) => c.replace(/^\s*"(.*)"\s*$/, '$1')))
}
