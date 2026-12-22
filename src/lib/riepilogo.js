import { difficoltaPiano } from './difficolta'
import { addGiorni, metriPiano } from './pianoSquadra'
import { recordPersonali, risultati } from './orgoglio'

// Riepilogo di una settimana (o di un giorno) per un atleta.
// piani: allenamenti pubblicati della squadra [{ data, righe }]
// presenze: [{ data, stato }] · allenamenti: tempi registrati [{ id, data_allenamento, tipo_lavoro, distanza, stile, passaggi }]
// gare: [{ id, data_gara, tempo, ... }] · punti: [{ data, punti }]
// extra: allenamenti fuori piano accettati dal coach [{ data, metri }] (contano nei km fatti)
// da, a: '2026-10-05', '2026-10-11' (compresi)

const GG = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab']

export function riepilogoPeriodo({ piani = [], presenze = [], allenamenti = [], gare = [], punti = [], extra = [], da, a }) {
  const dentro = (d) => d && d >= da && d <= a
  const presenza = Object.fromEntries(presenze.filter((p) => dentro(p.data)).map((p) => [p.data, p.stato]))
  const pianiQui = piani.filter((p) => dentro(p.data))

  const giorni = []
  for (let d = new Date(da + 'T12:00:00'); ; d.setDate(d.getDate() + 1)) {
    const g = d.toISOString().slice(0, 10)
    if (g > a) break
    const piano = pianiQui.find((p) => p.data === g)
    const diff = piano ? difficoltaPiano(piano.righe || []) : null
    giorni.push({
      data: g, sigla: GG[d.getDay()], numero: d.getDate(),
      metri: piano ? metriPiano(piano.righe) : 0, voto: diff?.voto ?? null,
      stato: presenza[g] || null,
      tempi: allenamenti.filter((x) => x.data_allenamento === g).length,
      gare: gare.filter((x) => x.data_gara === g && x.tempo).length,
      extra: extra.filter((x) => x.data === g).reduce((s, x) => s + (Number(x.metri) || 0), 0),
    })
  }

  const presente = giorni.filter((g) => g.stato === 'presente')
  const record = recordPersonali(risultati(allenamenti, gare)).filter((r) => dentro(r.data))
  const piuDuro = presente.filter((g) => g.voto).sort((x, y) => y.voto - x.voto)[0] || null

  return {
    giorni,
    metriFatti: presente.reduce((s, g) => s + g.metri, 0) + giorni.reduce((s, g) => s + g.extra, 0),
    metriExtra: giorni.reduce((s, g) => s + g.extra, 0),
    metriProgramma: giorni.reduce((s, g) => s + g.metri, 0),
    allenamentiProgramma: giorni.filter((g) => g.metri > 0).length,
    presenti: presente.length,
    assenti: giorni.filter((g) => g.stato === 'assente').length,
    // allenamenti segnati dal coach: il totale su cui si contano le presenze. Non si usano quelli in programma,
    // perché il coach segna le presenze anche nei giorni in cui non ha scritto l'allenamento nell'app
    segnati: giorni.filter((g) => ['presente', 'assente'].includes(g.stato)).length,
    presentiSenzaKm: presente.filter((g) => !g.metri && !g.extra).length,
    tempi: giorni.reduce((s, g) => s + g.tempi, 0),
    gare: giorni.reduce((s, g) => s + g.gare, 0),
    record,
    punti: punti.filter((p) => dentro(p.data)).reduce((s, p) => s + (Number(p.punti) || 0), 0),
    piuDuro,
  }
}

// Fin dove arriva il confronto con la settimana prima: a settimana in corso ci si ferma allo stesso giorno,
// se no il martedì sembrerebbe sempre di aver fatto molto meno
export const fineConfronto = (a, oggi) => addGiorni(a < oggi ? a : oggi, -7)

// 'lunedì 14 – domenica 20 dicembre' in breve: '14 – 20 dicembre', '28 dicembre – 3 gennaio'
export function intervalloSettimana(lunedi) {
  const dom = addGiorni(lunedi, 6)
  const fmt = (d, mese) => new Date(d + 'T12:00:00').toLocaleDateString('it-IT', mese ? { day: 'numeric', month: 'long' } : { day: 'numeric' })
  return `${fmt(lunedi, lunedi.slice(5, 7) !== dom.slice(5, 7))} – ${fmt(dom, true)}`
}

// La settimana da raccontare in Oggi: sabato e domenica quella in corso, il lunedì quella appena finita.
// Gli altri giorni niente (null). Restituisce il lunedì della settimana.
export function settimanaDaRaccontare(giorno, oggi) {
  if (giorno > oggi) return null
  const g = new Date(giorno + 'T12:00:00').getDay()
  if (g === 6) return addGiorni(giorno, -5)
  if (g === 0) return addGiorni(giorno, -6)
  return g === 1 && giorno === oggi ? addGiorni(giorno, -7) : null
}

export const km = (metri) => (metri / 1000).toFixed(1).replace('.', ',')
