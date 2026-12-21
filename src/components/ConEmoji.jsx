import { emojiPer } from '../lib/emoji'

// Mette l'emoji giusta davanti a un'etichetta (📍 Luogo, ⏱️ Tempo, 🏊 Vasca…).
// L'emoji è solo un aiuto per gli occhi: i lettori di schermo leggono la parola, non l'emoji.
// Si spegne da Profilo › Aspetto (classe "senza-emoji" su <html>, regola in index.css).
export default function ConEmoji({ testo, children, emoji }) {
  const t = testo ?? children
  const e = emoji ?? emojiPer(typeof t === 'string' ? t : Array.isArray(t) ? t.filter((x) => typeof x === 'string').join('') : '')
  if (!e) return t ?? null
  return <><span aria-hidden="true" className="emoji-campo">{e}</span>{t}</>
}
