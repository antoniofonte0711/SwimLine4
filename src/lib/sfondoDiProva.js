// Sfondo delle schermate d'ingresso (dicembre 2026): di serie la vasca sott'acqua, scelta da Antonio il 10/12.
// Per le prove: ?sfondo=a vasca dall'alto · ?sfondo=0 quello disegnato di prima · ?sfondo=b torna a quello di serie.
export function sfondoDiProva() {
  try {
    const q = new URLSearchParams(window.location.search).get('sfondo')
    if (q) sessionStorage.setItem('sfondo-prova', q)
    const scelta = sessionStorage.getItem('sfondo-prova')
    if (scelta === '0') return null
    return scelta === 'a' ? 'alto' : 'sotto'
  } catch {
    return 'sotto'
  }
}
