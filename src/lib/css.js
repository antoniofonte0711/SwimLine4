// CSS (Critical Swim Speed): il passo che un nuotatore regge a lungo, ricavato da due prove a tutta, 400 e 200 m.
// CSS = (400 − 200) metri ÷ (tempo del 400 − tempo del 200). Wakayoshi et al., Eur J Appl Physiol, 1993.
export const TEST_CSS = 'Test CSS' // tipo_lavoro con cui le due prove restano tra i tempi dell'atleta
const STILE = 'Stile libero'
const GIORNI_VICINI = 45 // gare più lontane tra loro raccontano due stati di forma diversi

// { ms: metri al secondo, passo: secondi ogni 100 m } oppure { errore }
export function calcolaCss(t400, t200) {
  if (!(t400 > 0) || !(t200 > 0)) return { errore: 'Servono tutti e due i tempi.' }
  if (t400 <= t200) return { errore: 'Il tempo dei 400 deve essere più lungo di quello dei 200: controlla di non averli scambiati.' }
  // il passo a lungo non può essere più veloce dei 200 a tutta, né lento il doppio
  if (t400 < t200 * 2) return { errore: 'I 400 risultano più veloci dei 200: uno dei due tempi non è giusto, o i 200 non erano a tutta.' }
  if (t400 > t200 * 3) return { errore: 'I 400 sono troppo lenti rispetto ai 200: controlla i due tempi.' }
  const ms = 200 / (t400 - t200)
  return { ms, passo: 100 / ms }
}

const giorniTra = (a, b) => Math.abs(new Date(a + 'T12:00:00') - new Date(b + 'T12:00:00')) / 86400000

// Tutte le CSS di un atleta, dalla più recente. punti = i tempi della scheda Progressi:
// { data, distanza, stile, lavoro, sec, fonte: 'Gara' | 'Allenamento', vasca (solo gare) }.
// Dagli allenamenti valgono solo i test (gli altri lavori non sono a tutta); dalle gare ogni 400 con il 200
// più vicino nella stessa vasca. Le coppie di tempi impossibili si saltano.
export function storiaCss(punti = []) {
  const validi = punti.filter((p) => p.stile === STILE && p.data && p.sec > 0)
  const storia = []
  const aggiungi = (p400, p200, fonte) => {
    const c = calcolaCss(p400.sec, p200.sec)
    if (!c.errore) storia.push({ ...c, fonte, data: p400.data, data200: p200.data, t400: p400.sec, t200: p200.sec, ...(fonte === 'gare' && { vasca: p400.vasca }) })
  }
  const di = (lista, distanza) => lista.filter((p) => Number(p.distanza) === distanza)

  const test = validi.filter((p) => p.lavoro === TEST_CSS)
  di(test, 400).forEach((p) => {
    const p200 = di(test, 200).find((x) => x.data === p.data)
    if (p200) aggiungi(p, p200, 'test')
  })

  const gare = validi.filter((p) => p.fonte === 'Gara')
  di(gare, 400).forEach((p) => {
    const vicine = di(gare, 200)
      .filter((x) => x.vasca === p.vasca && giorniTra(x.data, p.data) <= GIORNI_VICINI)
      .sort((x, y) => giorniTra(x.data, p.data) - giorniTra(y.data, p.data) || x.sec - y.sec)
    if (vicine[0]) aggiungi(p, vicine[0], 'gare')
  })
  // stesso giorno: vince il test, fatto apposta
  return storia.sort((x, y) => y.data.localeCompare(x.data) || (x.fonte === 'test' ? -1 : 1))
}

// Le due righe da salvare. Se quel giorno c'era già un test, si correggono le sue righe invece di aggiungerne altre.
export function righeTest({ atletaId, data, t400, t200, punti = [], nuovoId = () => crypto.randomUUID() }) {
  return [[400, t400], [200, t200]].map(([distanza, tempo]) => ({
    id: punti.find((p) => p.lavoro === TEST_CSS && p.stile === STILE && p.data === data && Number(p.distanza) === distanza)?.id || nuovoId(),
    atleta_id: atletaId, tipo_lavoro: TEST_CSS, distanza, ripetizioni: 1, stile: STILE, tempo_totale: tempo, data_allenamento: data,
  }))
}
