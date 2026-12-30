import { parolaVicina, SICURA } from './correggi'
import { NOMI_MESI } from '../leggiPeriodi'
import { leggiGriglia } from './griglia'

// Le correzioni per il programma della stagione: qui contano le date e le parole carico, scarico e preparazione gara.
const PAROLE = [...NOMI_MESI, 'carico', 'scarico', 'settimana', 'settimane', 'preparazione', 'tapering', 'recupero']

export function correggiRigaPeriodi(letta) {
  let t = letta.replace(/[’′`]/g, "'").replace(/\s+/g, ' ').trim()
  const prima = t
  // "2O/12", "l4/12", "I5-2l": lettere al posto delle cifre, solo dentro una data
  t = t.replace(/(?<![\p{L}\d])[\dOolI|]{1,2}(?=\s?[-/.]\s?[\dOolI|]{1,2}(?![\p{L}\d]))|(?<=[\dOolI|]\s?[-/.]\s?)[\dOolI|]{1,2}(?![\p{L}\d])/gu, (n) => (/\d/.test(n) || /^[lI|][lI|oO]$/.test(n) ? n.replace(/[oO]/g, '0').replace(/[lI|]/g, '1') : n))
  t = t.replace(/(?<![\p{L}\d])([0-3])[oO](?![\p{L}\d])/gu, '$10') // "2o dicembre"
  t = t.replace(/(?<!\d)([0-3]?\d)1(0[1-9]|1[0-2])(?!\d)/g, (n, g, m) => (n.length === 5 ? `${g}/${m}` : n)) // "20112" = 20/12
  t = t.replace(/(?<=\d )a[/|1I](?= \d)/g, 'al') // "dal 14 a/ 20"
  // la S di scarico letta 5 o staccata: "5carico", "S carico". Sbagliarla dice il contrario, quindi il coach la controlla
  t = t.replace(/(?<![\p{L}\d])[5$sS]\s?(?=[cC][aA][rR][iI1l][cC][oO0])/gu, 's')
  // parole attaccate alle date: "14/12carico", "20dicembre"
  t = t.replace(/(\d)(?=\p{L}{3,})/gu, '$1 ').replace(/(\p{L}{3,})(?=\d)/gu, '$1 ')
  const conferma = t !== prima && /\d/.test(t)
  t = t.replace(/\p{L}[\p{L}\d]{4,}/gu, (p) => parolaVicina(p, PAROLE))
  // "carico" e "scarico" si somigliano: una parola storta fra i due va guardata
  const incerta = /(?<!\p{L})\S?car\S{2,3}/iu.test(prima) && !/(?<!\p{L})s?caric[oh]/iu.test(prima)
  return { testo: t, dubbia: conferma || incerta }
}

// Tutte le righe lette dalla foto -> { testo, dubbi: [{ letto, scritto }] }, come correggiLettura
// Una griglia (settimane e giorni) diventa una riga per settimana: "7/12 - 13/12 carico: lun C1, mar B1"
export function correggiPeriodi(righe, { oggi, sigle } = {}) {
  const griglia = leggiGriglia(righe, { oggi, sigle })
  if (griglia) return griglia
  const dubbi = []
  const testo = righe.filter((r) => r.testo).map((r) => {
    const { testo: scritto, dubbia } = correggiRigaPeriodi(r.testo)
    if (dubbia || r.sicurezza < SICURA) dubbi.push({ letto: r.testo, scritto })
    return scritto
  }).filter(Boolean).join('\n')
  return { testo, dubbi }
}
