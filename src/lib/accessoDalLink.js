// Pagina "Nuova password": se il telefono ha perso l'accesso aperto dal link dell'email
// (visto su iPhone il 16/12: "Auth session missing"), lo si rimette dalla copia tenuta in pagina.
export async function ripristinaAccesso(auth, copia) {
  const { data } = await auth.getSession()
  if (data?.session) return true
  if (!copia?.access_token || !copia?.refresh_token) return false
  const { error } = await auth.setSession({ access_token: copia.access_token, refresh_token: copia.refresh_token })
  return !error
}
