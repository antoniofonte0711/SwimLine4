// Il link "Guarda il video" si mostra solo se il video sta nel nostro spazio file:
// nel campo si potrebbe scrivere qualunque indirizzo, e il coach lo aprirebbe fidandosi.
export function videoNostro(indirizzo, base = import.meta.env.VITE_SUPABASE_URL) {
  try {
    const u = new URL(indirizzo)
    return u.protocol === 'https:' && u.origin === new URL(base).origin && u.pathname.startsWith('/storage/v1/object/')
  } catch {
    return false
  }
}
