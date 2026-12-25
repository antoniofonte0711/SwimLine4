// Tabella da aprire con Excel in italiano: punto e virgola, accenti giusti, nessun nome che diventa formula
export function testoCsv(righe) {
  const cella = (v) => {
    const s = String(v ?? '')
    const sicura = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
    return /[";\n\r]/.test(sicura) ? `"${sicura.replace(/"/g, '""')}"` : sicura
  }
  return '\ufeff' + righe.map((l) => l.map(cella).join(';')).join('\r\n')
}

export function scaricaCsv(testo, nomeFile) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([testo], { type: 'text/csv;charset=utf-8' }))
  link.download = nomeFile
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 2000)
}
