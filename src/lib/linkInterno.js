// Il link di una notifica porta solo a una pagina dell'app: mai a un altro sito né a "javascript:"
export function linkInterno(link, base = window.location.origin) {
  try {
    const u = new URL(link || '/dashboard', base)
    return u.origin === base && String(link || '/').startsWith('/') ? u.pathname + u.search + u.hash : '/dashboard'
  } catch {
    return '/dashboard'
  }
}
