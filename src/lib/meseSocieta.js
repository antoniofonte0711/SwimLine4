const due = (n) => String(n).padStart(2, '0')
export const giornoIso = (a, m, g) => `${a}-${due(m + 1)}-${due(g)}`

// settimane di un mese (m da 0), lunedì per primo; i buchi sono null
export function griglia(a, m) {
  const vuoti = (new Date(a, m, 1).getDay() + 6) % 7
  const giorni = new Date(a, m + 1, 0).getDate()
  const celle = [...Array(vuoti).fill(null), ...Array.from({ length: giorni }, (_, i) => giornoIso(a, m, i + 1))]
  while (celle.length % 7) celle.push(null)
  return celle
}
