// Prova dei nuovi sfondi d'ingresso (dicembre 2026), in attesa che Antonio scelga.
// ?sfondo=a vasca dall'alto · ?sfondo=b sott'acqua · ?sfondo=0 torna a quello di sempre.
// Senza quel pezzo nel link non cambia niente per nessuno.
export function sfondoDiProva() {
  try {
    const q = new URLSearchParams(window.location.search).get('sfondo')
    if (q) sessionStorage.setItem('sfondo-prova', q)
    return { a: 'alto', b: 'sotto' }[sessionStorage.getItem('sfondo-prova')] || null
  } catch {
    return null
  }
}
