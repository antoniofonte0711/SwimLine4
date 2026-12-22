import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import AppShell from '../components/AppShell'
import Icona from '../components/Icona'
import { disegnaInseguimento, rettangoloVideo } from '../lib/analisiVideo/overlay'
import { salvaFile, salvaSchermata } from '../lib/analisiVideo/schermata'
import { STILI, valoriAl } from '../lib/analisiVideo/serie'
import { correggi, eseguiAnalisi } from '../lib/analisiVideo/analisi'
import { esportaVideo, esportazionePossibile } from '../lib/analisiVideo/esporta'
import { PannelloRisultati } from '../components/analisiVideo/PannelloAnalisi'
import PannelloSegna from '../components/analisiVideo/PannelloSegna'
import PannelloVelocita from '../components/analisiVideo/PannelloVelocita'
import PannelloProposte from '../components/analisiVideo/PannelloProposte'
import { calcolaVelocita, segniVasca, trattoAl } from '../lib/analisiVideo/velocita'
import { applicaProposte, leggiFileTracciamento, proposteDa } from '../lib/analisiVideo/tracciamento'
import { calibra, LARGHEZZA_CORSIA } from '../lib/analisiVideo/calibrazione'
import { eventiVuoti, haEventi, riferimenti, schedaAl, segna, velocitaMassima } from '../lib/analisiVideo/vasche'
import { disegnaCorsia, disegnaRiepilogo, disegnaRiquadriAnalisi, disegnaRiquadriVasche, riassuntoDa } from '../lib/analisiVideo/disegnoVasche'
import { faseAl, serieConPelle, subacqueaAl, subacqueaDa } from '../lib/analisiVideo/subacquea'
import { ritmoAl, ritmoDa } from '../lib/analisiVideo/bracciate'
import { guidaDa, inizioInAcqua } from '../lib/analisiVideo/sam/inseguitore'

// Analisi video: si carica un video dal dispositivo e si tocca il nuotatore. L'app analizza tutto il video
// (al centro: "Analizzo il video" con la percentuale), capisce da sola in che punto della vasca è il nuotatore
// (cambi di colore dei galleggianti a 5 m dalle pareti, vedi zone.js) e alla fine fa ripartire il video con
// velocità istantanea e media scritte sopra, al tempo del video.
// Il video NON va su nessun server e non entra nel database: resta nella memoria del browser e viene tolto
// quando si chiude. Si conservano solo gli screenshot o il video con i dati che il coach decide di salvare.

// Messaggi chiari per i video che il dispositivo non riesce ad aprire
function messaggioErrore(codice) {
  if (codice === 4) return 'Questo video non si apre su questo dispositivo. Succede spesso con i video HEVC dell\'iPhone aperti su un PC Windows: aprilo dal telefono che l\'ha girato, prova con Edge oppure, sull\'iPhone, Impostazioni → Fotocamera → Formati → "Più compatibile".'
  if (codice === 3) return 'Il video è danneggiato o usa un formato che il dispositivo non sa leggere fino in fondo. Prova con un altro file.'
  return 'Il video non si è aperto. Riprova o scegli un altro file.'
}

const metriCorti = (m) => (m % 1 ? m.toFixed(1) : String(m)).replace('.', ',')

export function scriviTempo(s) {
  if (!Number.isFinite(s) || s < 0) s = 0
  const m = Math.floor(s / 60)
  const r = s - m * 60
  return `${m}:${r < 10 ? '0' : ''}${r.toFixed(1).replace('.', ',')}`
}

const VELOCITA_RIPRODUZIONE = [1, 0.5, 0.25]
const PASSO = 1 / 30
const VUOTO = { istantanea: null, media: null, fase: null, affidabilita: null }

// campione più vicino al tempo t
function campioneAl(campioni, t) {
  if (!campioni?.length || t < campioni[0].t - 0.1 || t > campioni[campioni.length - 1].t + 0.1) return null
  let lo = 0, hi = campioni.length - 1
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1
    if (campioni[m].t <= t) lo = m
    else hi = m
  }
  return Math.abs(campioni[hi].t - t) < Math.abs(campioni[lo].t - t) ? campioni[hi] : campioni[lo]
}

export function Lettore({ url, nome, onChiudi, stile, vasca }) {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const areaRef = useRef(null) // zona del video (con un pannello aperto lascia spazio sotto)
  const comandiRef = useRef(null)
  const fasciaRef = useRef(null) // fascia in alto con il tasto Chiudi (comprende la tacca dell'iPhone)
  const pannelloRef = useRef(null)
  const [pronto, setPronto] = useState(false)
  const [inPausa, setInPausa] = useState(true)
  const [tempo, setTempo] = useState(0)
  const [durata, setDurata] = useState(0)
  const [velocita, setVelocita] = useState(1)
  const [errore, setErrore] = useState('')
  const [esito, setEsito] = useState('')

  // 'scegli' (si tocca il nuotatore) | 'guarda' | 'risultati' | 'correggi' | 'segna' (scheda delle vasche)
  // | 'velocita' (tabella delle velocità per tratto) | 'proposte' (punti dal file del tracciamento)
  const [modo, setModo] = useState('scegli')
  const [altezzaPannello, setAltezzaPannello] = useState(0)

  // Analisi
  const [analisi, setAnalisi] = useState(null) // stato del motore: campioni, serie, scala, avanzamento, finito
  const [inCorso, setInCorso] = useState(false)
  // fase della preparazione prima del motore: { titolo, frazione, nota } (scarico del modello, inseguimento SAM 2)
  const [fase, setFase] = useState(null)
  const [riquadro, setRiquadro] = useState(null) // rettangolo che il coach sta disegnando (pixel dello schermo)
  const trascina = useRef(null)
  const [dubbioDaCorreggere, setDubbioDaCorreggere] = useState(null)
  const [scaricando, setScaricando] = useState(null)
  const annullaRef = useRef(false)
  const stileAnalisi = useRef('crawl')

  // Scheda delle vasche: riferimenti toccati sulla corsia e momenti segnati
  const [punti, setPunti] = useState([]) // [{ x, y, d, lato: 0 }] in pixel del video
  const [nRif, setNRif] = useState(0) // riferimento da toccare adesso; oltre l'ultimo = finito
  const [eventi, setEventi] = useState(eventiVuoti)
  const [storia, setStoria] = useState([]) // per "Annulla l'ultimo"
  const [attesaUscita, setAttesaUscita] = useState(null) // momento in cui è uscito, in attesa del tocco
  const [altezzaSegna, setAltezzaSegna] = useState(0)
  const [attesaSegno, setAttesaSegno] = useState(null) // momento in cui passa un segno, in attesa dei metri
  const [tracciamento, setTracciamento] = useState(null) // { dati, inizio } dal file del prototipo
  const calcolo = useMemo(() => calcolaVelocita(eventi, vasca), [eventi, vasca])
  const proposte = useMemo(() => (tracciamento ? proposteDa(tracciamento.dati, { vasca, inizio: tracciamento.inizio }) : null), [tracciamento, vasca])
  const calib = useMemo(() => (punti.length >= 2 ? calibra(punti) : null), [punti])
  const listaRif = useMemo(() => riferimenti(vasca), [vasca])

  const stato = useRef({})
  // subacquea automatica: dal primo tratto sott'acqua dell'analisi
  const seriePelle = useMemo(() => (analisi?.finito ? serieConPelle(analisi.serie, analisi.traccia) : null), [analisi])
  const subacquea = useMemo(() => (seriePelle ? subacqueaDa(seriePelle) : null), [seriePelle])
  // ritmo delle bracciate: solo dove il segnale è netto e fuori dalla subacquea (lì il movimento è un'altra cosa)
  const ritmo = useMemo(() => {
    if (!analisi?.finito || !analisi.ritmo || !analisi.traccia) return null
    const da = inizioInAcqua(analisi.traccia)
    return ritmoDa(analisi.ritmo).filter((w) => da === null || w.da >= da).filter((w) => !subacquea || w.da >= subacquea.a || w.a <= subacquea.da)
  }, [analisi, subacquea])
  stato.current = { modo, analisi, eventi, calib, punti, vasca, calcolo, subacquea, ritmo, seriePelle }
  // solo in sviluppo: per le verifiche dalla console
  useEffect(() => { if (import.meta.env.DEV) window.__analisiVideo = analisi }, [analisi])

  const conPannello = modo === 'risultati' || modo === 'velocita' || modo === 'proposte'

  // Disegna la scheda delle vasche al secondo t. area = spazio disegnabile, r = rettangolo del video,
  // larghezza = pixel veri del video. Usata da schermo, screenshot e video scaricato.
  // riepilogo = null, oppure 0 → 1 per far entrare la scheda finale
  const disegnaVasche = useCallback((ctx, area, r, larghezza, t, margineAlto, riepilogo = null) => {
    const s = stato.current
    const scheda = schedaAl(s.eventi, t, s.vasca)
    const dati = s.analisi?.finito && s.analisi.serie ? valoriAl(s.analisi.serie, t, stileAnalisi.current) : VUOTO
    if (s.calib?.ok) {
      const k = r.w / larghezza
      disegnaCorsia(ctx, (d) => {
        const p = s.calib.pixel(d, LARGHEZZA_CORSIA / 2) // in mezzo alla corsia (con una sola corda: sulla corda)
        return p ? { x: r.x + p.x * k, y: r.y + p.y * k } : null
      }, scheda)
    }
    // Con i punti noti (Via, muri, uscite, segni) la velocità è quella del tratto in cui si trova adesso:
    // metri / secondi tra due punti, con il suo margine. Altrimenti come prima: media dell'ultima vasca finita
    // e, nella prima vasca, quella dell'inseguimento solo se affidabile.
    const tratto = trattoAl(s.calcolo?.tratti, t)
    const nuotati = (s.calcolo?.tratti || []).filter((x) => x.tipo === 'nuoto' && x.aM - x.daM >= 4.5 && x.affidabilita !== 'bassa' && x.aT <= t + 0.02)
    const migliore = nuotati.reduce((m, x) => (!m || x.v > m.v ? x : m), null)
    const massimaInseguimento = velocitaMassima(s.analisi?.finito ? s.analisi.serie : null, s.eventi, t)
    const massima = migliore ? migliore.v : massimaInseguimento
    const media = tratto ? tratto.v : scheda.media ?? (scheda.vasca === 1 && massimaInseguimento !== null ? dati.media : null)
    const nella = (m) => metriCorti(m - Math.floor((m - 1e-6) / s.vasca) * s.vasca)
    disegnaRiquadriVasche(ctx, area, scheda, {
      media, massima,
      etichettaMedia: tratto ? 'Vel. tratto' : undefined,
      sottoMedia: tratto ? `${nella(tratto.daM)}→${nella(tratto.aM)} m ±${tratto.errore.toFixed(2).replace('.', ',')}` : undefined,
      sottoMassima: migliore ? `${nella(migliore.daM)}→${nella(migliore.aM)} m` : undefined,
    }, { margineAlto })
    if (riepilogo !== null) {
      const tempi = scheda.parziali.filter((p) => p.tempo)
      const mediaTot = tempi.length ? (tempi.length * s.vasca) / tempi.reduce((a, p) => a + p.tempo, 0) : null
      const nomeStile = STILI.find(([k]) => k === stileAnalisi.current)?.[1] ?? ''
      const oggi = new Date().toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })
      disegnaRiepilogo(ctx, area, riassuntoDa(scheda, {
        titolo: `Prova ${/^(8|11) /.test(oggi) ? "dell'" : 'del '}${oggi}`, sottotitolo: `${nomeStile} · vasca da ${s.vasca} m`,
        massima: s.calcolo?.massima?.v ?? massima, media: s.calcolo?.mediaTotale?.v ?? mediaTot, nuoto: s.calcolo?.nuotoTotale ?? null,
      }), riepilogo)
    }
  }, [])

  // Riquadri dell'analisi automatica al secondo t: velocità istantanea, media e subacquea.
  // Usata da schermo, screenshot e video scaricato, così sono sempre uguali.
  const disegnaAnalisi = useCallback((ctx, area, t, margineAlto) => {
    const s = stato.current
    const dati = s.analisi?.serie ? valoriAl(s.analisi.serie, t, stileAnalisi.current) : VUOTO
    disegnaRiquadriAnalisi(ctx, area, {
      ...dati, t,
      // "sott'acqua" sotto la velocità: stessa fonte del riquadro Subacquea (la pelle), non la schiuma
      fase: faseAl(s.seriePelle, t) ?? dati.fase,
      subacquea: subacqueaAl(s.subacquea, s.analisi?.serie, t),
      subacqueaAssente: s.subacquea ? '' : 'non vista',
      ritmoDisponibile: !!s.ritmo,
      ritmo: s.ritmo ? ritmoAl(s.ritmo, t) : null,
      duePerCiclo: ['crawl', 'dorso'].includes(stileAnalisi.current),
    }, { margineAlto })
  }, [])

  // Disegna sopra il video: riquadri della velocità e riquadro attorno al nuotatore
  const disegna = useCallback(() => {
    const v = videoRef.current
    const c = canvasRef.current
    const area = areaRef.current
    if (!v || !c || !area) return
    const dpr = window.devicePixelRatio || 1
    const cw = area.clientWidth
    const ch = area.clientHeight
    if (c.width !== Math.round(cw * dpr) || c.height !== Math.round(ch * dpr)) {
      c.width = Math.round(cw * dpr)
      c.height = Math.round(ch * dpr)
    }
    const ctx = c.getContext('2d')
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, cw, ch)
    if (!v.videoWidth) return
    const r = rettangoloVideo(cw, ch, v.videoWidth, v.videoHeight)
    const s = stato.current
    // spazio della fascia in alto (tasto Chiudi + tacca dell'iPhone) meno il bordo dei riquadri
    const alto = Math.max(44, (fasciaRef.current?.offsetHeight || 56) - 4)
    const conVasche = s.modo === 'segna' || haEventi(s.eventi)
    if (!s.analisi?.finito && !conVasche) return // prima e durante l'analisi: video pulito
    const dati = s.analisi?.serie ? valoriAl(s.analisi.serie, v.currentTime, stileAnalisi.current) : VUOTO
    if (s.analisi) {
      const camp = campioneAl(s.analisi.campioni, v.currentTime)
      if (camp && s.analisi.finito) disegnaInseguimento(ctx, r, (r.w / v.videoWidth) * s.analisi.fattore, camp, dati.affidabilita)
    }
    if (conVasche) {
      // i riferimenti toccati restano visibili mentre si segna
      if (s.modo === 'segna') {
        for (const p of s.punti) {
          ctx.beginPath()
          ctx.arc(r.x + p.x * (r.w / v.videoWidth), r.y + p.y * (r.w / v.videoWidth), 5, 0, 7)
          ctx.fillStyle = '#f97316'
          ctx.fill()
        }
      }
      // a fine video, fermo: il riepilogo
      const allaFine = v.paused && v.duration && v.currentTime >= v.duration - 0.05
      disegnaVasche(ctx, { x: 0, y: 0, w: cw, h: ch }, r, v.videoWidth, v.currentTime, alto, allaFine ? 1 : null)
      return
    }
    // in alto, sotto i tasti dello schermo (Chiudi e gli altri): stessa grafica della scheda delle vasche
    disegnaAnalisi(ctx, { x: 0, y: 0, w: cw, h: ch }, v.currentTime, alto)
  }, [disegnaVasche, disegnaAnalisi])

  useEffect(() => { disegna() }, [modo, analisi, altezzaPannello, altezzaSegna, eventi, punti, disegna])

  // mentre si segna, il video si restringe sopra la barra: nessun punto da toccare resta coperto
  useEffect(() => {
    if (modo !== 'segna' || !comandiRef.current) { setAltezzaSegna(0); return }
    const el = comandiRef.current
    const ro = new ResizeObserver(() => setAltezzaSegna(el.offsetHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [modo])

  // Aggiorna tempo e disegno a ogni fotogramma mostrato
  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    let id = null
    let fermo = false
    const usaRvfc = 'requestVideoFrameCallback' in HTMLVideoElement.prototype
    // il disegno va a ogni fotogramma, ma tempo e barra solo 8 volte al secondo: rifare ogni volta tutta la
    // pagina (800 righe di schermata) faceva scattare la riproduzione su telefoni e iPad
    let tMostrato = -1
    const passo = () => {
      if (fermo) return
      if (Math.abs(v.currentTime - tMostrato) >= 0.12) { tMostrato = v.currentTime; setTempo(v.currentTime) }
      disegna()
      id = usaRvfc ? v.requestVideoFrameCallback(passo) : requestAnimationFrame(passo)
    }
    id = usaRvfc ? v.requestVideoFrameCallback(passo) : requestAnimationFrame(passo)
    return () => {
      fermo = true
      if (usaRvfc) v.cancelVideoFrameCallback?.(id)
      else cancelAnimationFrame(id)
    }
  }, [disegna])

  useEffect(() => {
    const ro = new ResizeObserver(disegna)
    if (areaRef.current) ro.observe(areaRef.current)
    return () => ro.disconnect()
  }, [disegna])

  // altezza del pannello aperto: il video si restringe sopra di lui, così nulla resta coperto
  useEffect(() => {
    if (!conPannello || !pannelloRef.current) { setAltezzaPannello(0); return }
    const el = pannelloRef.current
    const ro = new ResizeObserver(() => setAltezzaPannello(el.offsetHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [conPannello, modo])

  // Mentre il lettore è aperto la pagina sotto non scorre; chiudendo si ferma l'analisi
  useEffect(() => {
    const prima = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prima; annullaRef.current = true }
  }, [])

  const playPausa = useCallback(() => {
    const v = videoRef.current
    if (!v || !pronto) return
    if (v.paused) v.play().catch(() => {})
    else v.pause()
  }, [pronto])

  const vaiA = useCallback((t) => {
    const v = videoRef.current
    if (!v || !Number.isFinite(v.duration)) return
    v.currentTime = Math.min(Math.max(t, 0), v.duration)
    setTempo(v.currentTime)
  }, [])

  const fotogramma = useCallback((verso) => {
    const v = videoRef.current
    if (!v) return
    v.pause()
    vaiA(v.currentTime + verso * PASSO)
  }, [vaiA])

  // ---- Scheda delle vasche ----
  const cambiaEventi = useCallback((nuovi) => {
    setStoria((s) => [...s, stato.current.eventi])
    stato.current = { ...stato.current, eventi: nuovi }
    setEventi(nuovi)
  }, [])

  const premi = useCallback((tipo) => {
    const v = videoRef.current
    if (!v) return
    if (tipo === 'uscita') {
      if (!stato.current.calib?.ok) return
      v.pause()
      setAttesaUscita(v.currentTime)
      return
    }
    if (tipo === 'passaggio') {
      v.pause()
      setAttesaSegno(v.currentTime)
      return
    }
    cambiaEventi(segna(stato.current.eventi, tipo, v.currentTime))
  }, [cambiaEventi])

  function segnaSegno(m) {
    if (attesaSegno === null) return
    cambiaEventi(segna(stato.current.eventi, 'passaggio', attesaSegno, m))
    setAttesaSegno(null)
  }

  async function caricaTracciamento(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    videoRef.current?.pause()
    try {
      const dati = await leggiFileTracciamento(file)
      setTracciamento({ dati, inizio: null })
      setModo('proposte')
    } catch (err) {
      setEsito(err.message || 'File non letto.')
    }
  }

  function aggiungiProposte(scelte) {
    cambiaEventi(applicaProposte(stato.current.eventi, scelte, segna))
    setEsito(`${scelte.length} punti aggiunti: apri "Velocità per tratto" per i numeri.`)
    setModo('segna')
  }

  function annullaUltimo() {
    if (!storia.length) return
    setEventi(storia[storia.length - 1])
    setStoria(storia.slice(0, -1))
  }

  function apriVasche() {
    videoRef.current?.pause()
    setModo('segna')
  }

  async function scaricaVasche() {
    const momenti = [eventi.via, eventi.movimento, ...eventi.muri, ...eventi.bracciate, ...eventi.uscite.map((u) => u.t), ...(eventi.passaggi || []).map((p) => p.t)].filter((t) => t !== null)
    if (!momenti.length) return
    videoRef.current?.pause()
    setScaricando(0)
    annullaRef.current = false
    try {
      const larghezza = videoRef.current.videoWidth
      const r = await esportaVideo({
        // tutto il filmato, dall'inizio alla fine; poi 6 secondi fermi con il riepilogo
        url, da: 0, a: durata, coda: 6,
        // nel file la scheda si disegna alla misura del video esportato
        disegnaSopra: (ctx, area, t, quota) => disegnaVasche(ctx, area, area, larghezza, t, 0, quota ?? null),
        onAvanzamento: (p) => setScaricando(p), annullato: () => annullaRef.current,
      })
      if (r) setEsito(await salvaFile(r.blob, `swimline4-vasche.${r.estensione}`))
    } catch {
      setEsito('Su questo dispositivo non si riesce a creare il video. Usa gli screenshot.')
    } finally {
      setScaricando(null)
    }
  }

  // Tastiera (PC): spazio = play/pausa, frecce = un fotogramma, V M E B T = momenti della scheda
  useEffect(() => {
    const tasto = (e) => {
      if (e.target.closest?.('input, textarea, select')) return
      if (e.key === ' ') { e.preventDefault(); playPausa() }
      else if (e.key === 'ArrowRight') { e.preventDefault(); fotogramma(1) }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); fotogramma(-1) }
      else if (stato.current.modo === 'segna' && !e.ctrlKey && !e.metaKey && !e.repeat) {
        const tipo = { v: 'via', m: 'movimento', e: 'uscita', b: 'bracciata', t: 'muro', p: 'passaggio' }[e.key.toLowerCase()]
        if (tipo) premi(tipo)
      }
    }
    window.addEventListener('keydown', tasto)
    return () => window.removeEventListener('keydown', tasto)
  }, [playPausa, fotogramma, premi])

  function caricato() {
    const v = videoRef.current
    if (!v.videoWidth) {
      setErrore('Questo file non ha immagini (solo audio): scegli un video.')
      return
    }
    // Alcuni WebM registrati da app o browser non scrivono la durata (Infinity): il browser la scopre
    // solo andando in fondo. Si salta alla fine e si torna all'inizio, poi il video è pronto.
    if (!Number.isFinite(v.duration)) {
      const scoperta = () => {
        if (!Number.isFinite(v.duration)) return
        v.removeEventListener('durationchange', scoperta)
        v.currentTime = 0
        setDurata(v.duration)
        setPronto(true)
        disegna()
      }
      v.addEventListener('durationchange', scoperta)
      v.currentTime = 1e7
      return
    }
    setDurata(v.duration)
    setPronto(true)
    disegna()
  }

  function cambiaVelocita() {
    const i = VELOCITA_RIPRODUZIONE.indexOf(velocita)
    const nuova = VELOCITA_RIPRODUZIONE[(i + 1) % VELOCITA_RIPRODUZIONE.length]
    setVelocita(nuova)
    if (videoRef.current) videoRef.current.playbackRate = nuova
  }

  async function schermata() {
    const v = videoRef.current
    if (!v || !pronto) return
    v.pause()
    setEsito('')
    try {
      const dati = analisi?.serie ? valoriAl(analisi.serie, v.currentTime, stileAnalisi.current) : VUOTO
      const vasche = haEventi(eventi)
        ? (ctx, area, t) => disegnaVasche(ctx, area, area, v.videoWidth, t, 0)
        : analisi?.finito ? (ctx, area, t) => disegnaAnalisi(ctx, area, t, 0) : undefined
      setEsito(await salvaSchermata(v, dati, vasche))
    } catch {
      setEsito('Screenshot non riuscito su questo dispositivo.')
    }
  }

  useEffect(() => {
    if (!esito) return
    const t = setTimeout(() => setEsito(''), 5000)
    return () => clearTimeout(t)
  }, [esito])

  // ---- Tocchi sul video: nuotatore da seguire, correzione ----
  // da coordinate dello schermo a pixel del video (null se fuori dall'immagine)
  function aVideo(e) {
    const v = videoRef.current
    const area = areaRef.current
    const b = area.getBoundingClientRect()
    const r = rettangoloVideo(b.width, b.height, v.videoWidth, v.videoHeight)
    const sx = e.clientX - b.left
    const sy = e.clientY - b.top
    if (sx < r.x || sx > r.x + r.w || sy < r.y || sy > r.y + r.h) return null
    const k = v.videoWidth / r.w
    return { x: (sx - r.x) * k, y: (sy - r.y) * k }
  }
  // In "scegli" si può trascinare un rettangolo attorno al nuotatore (più preciso) oppure toccarlo
  function inizioTocco(e) {
    if (modo !== 'scegli' || !pronto || inCorso) return
    const b = areaRef.current.getBoundingClientRect()
    trascina.current = { e0: { clientX: e.clientX, clientY: e.clientY }, x0: e.clientX - b.left, y0: e.clientY - b.top }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  function muoviTocco(e) {
    const d = trascina.current
    if (!d) return
    const b = areaRef.current.getBoundingClientRect()
    const x = e.clientX - b.left, y = e.clientY - b.top
    if (Math.hypot(x - d.x0, y - d.y0) > 12) setRiquadro({ x: Math.min(x, d.x0), y: Math.min(y, d.y0), w: Math.abs(x - d.x0), h: Math.abs(y - d.y0) })
  }
  function tocco(e) {
    if (!pronto || inCorso) return
    const d = trascina.current
    trascina.current = null
    if (modo === 'scegli' && d) {
      setRiquadro(null)
      const a = aVideo(d.e0), b = aVideo(e)
      if (a && b && Math.abs(b.x - a.x) > 8 && Math.abs(b.y - a.y) > 4) {
        avviaAnalisi({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, [Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y)])
        return
      }
    }
    const p = aVideo(e)
    if (!p) return
    if (modo === 'scegli') avviaAnalisi(p)
    else if (modo === 'correggi') avviaCorrezione(p)
    else if (modo === 'segna' && nRif < listaRif.length) {
      setPunti((xs) => [...xs, { x: p.x, y: p.y, d: listaRif[nRif].d, lato: listaRif[nRif].lato }])
      setNRif(nRif + 1)
    } else if (modo === 'segna' && attesaUscita !== null && calib?.ok) {
      const d = calib.metri(p.x, p.y)
      if (!Number.isFinite(d) || d < -1 || d > vasca + 1) { setEsito('Quel punto è fuori dalla vasca: tocca di nuovo.'); return }
      cambiaEventi(segna(eventi, 'uscita', attesaUscita, Math.min(vasca, Math.max(0, d))))
      setAttesaUscita(null)
    }
  }

  // ---- Analisi ----
  // Prima SAM 2 segue il nuotatore in tutto il video (anche prima del punto indicato), poi il motore misura
  // i metri con il nuotatore "guidato" da quella traccia. Se SAM 2 non parte (telefono senza le funzioni
  // necessarie, modello non scaricato) si usa il motore da solo, come prima.
  async function preparaGuida(tap, box, t0, avvisi) {
    if (calib?.ok || typeof WebAssembly === 'undefined') return null
    try {
      const { caricaModello } = await import('../lib/analisiVideo/sam/modello')
      const { seguiNuotatore } = await import('../lib/analisiVideo/sam/segui')
      setFase({ titolo: 'Preparo il riconoscimento', frazione: 0, nota: 'Solo la prima volta scarico il modello (52 MB): poi resta sul telefono.' })
      const modello = await caricaModello({ onAvanzamento: (f) => setFase((x) => x && { ...x, frazione: f }) })
      if (annullaRef.current) return null
      setFase({ titolo: 'Seguo il nuotatore', frazione: 0, nota: 'Lo cerco in tutto il video, anche dopo virate e ostacoli. Ci vuole qualche minuto: tieni la pagina aperta.' })
      const r = await seguiNuotatore(url, {
        t0, prompt: box ? { box } : { punto: [tap.x, tap.y] }, modello,
        onAvanzamento: (f) => setFase((x) => x && { ...x, frazione: f }), annullato: () => annullaRef.current,
      })
      if (!r) return null
      const visti = r.traccia.filter((p) => p.x != null)
      if (visti.length < r.traccia.length * 0.3) { avvisi.push('Il riconoscimento ha perso il nuotatore quasi sempre: lo seguo con il metodo di prima.'); return null }
      // i metri si misurano da quando è in acqua (sul blocco e in volo la prospettiva inganna il motore)
      const acqua = inizioInAcqua(r.traccia)
      return { traccia: r.traccia, guida: guidaDa(r.traccia), da: acqua ?? visti[0].t, a: visti[visti.length - 1].t }
    } catch {
      avvisi.push('Il riconoscimento del nuotatore non è partito su questo dispositivo: lo seguo con il metodo di prima (meno sicuro con virate e altri nuotatori).')
      return null
    } finally {
      setFase(null)
    }
  }

  async function avviaAnalisi(tap, box = null) {
    const v = videoRef.current
    v.pause()
    const tScelto = v.currentTime
    stileAnalisi.current = stile
    annullaRef.current = false
    setInCorso(true)
    setAnalisi(null)
    try {
      const avvisiGuida = []
      const sam = await preparaGuida(tap, box, tScelto, avvisiGuida)
      if (annullaRef.current) { setAnalisi(null); return }
      // con la traccia di SAM 2 si misura da quando il nuotatore compare (anche prima del tocco) fino alla fine
      const tInizio = sam ? sam.da : tScelto
      const tapInizio = sam ? sam.guida(tInizio) || tap : tap
      const fine = await eseguiAnalisi(
        // con i riferimenti della scheda la camera è ferma e i metri vengono dai punti toccati
        { url, tInizio, tFine: sam ? Math.min(durata, sam.a + 0.05) : durata, tap: tapInizio, guida: sam?.guida || null, camera: calib?.ok ? 'ferma' : 'movimento', stile, vasca, calib: calib?.ok ? calib : null, punti: calib?.ok ? punti : [], tCalib: tInizio },
        { onAggiornamento: (s) => setAnalisi({ ...s, traccia: sam?.traccia }), annullato: () => annullaRef.current },
      )
      fine.avvisi.unshift(...avvisiGuida)
      if (sam) fine.traccia = sam.traccia
      if (annullaRef.current) { setAnalisi(null); return }
      if (fine.nonMisurabile) { setAnalisi(null); setErrore(fine.nonMisurabile); return }
      setAnalisi({ ...fine, avanzamento: 1, finito: true })
      // il "video con i dati": riparte da dove è iniziata l'analisi, al tempo del video, con i numeri sopra
      rivedi(tScelto)
    } catch {
      setEsito('Analisi non riuscita: il video non si riesce a leggere fotogramma per fotogramma su questo dispositivo.')
      setAnalisi(null)
    } finally {
      setInCorso(false)
    }
  }

  function chiediCorrezione(d) {
    setDubbioDaCorreggere(d)
    vaiA(d.da)
    setModo('correggi')
  }

  async function avviaCorrezione(tap) {
    const d = dubbioDaCorreggere
    if (!d || !analisi) return
    setModo('guarda')
    setInCorso(true)
    annullaRef.current = false
    try {
      await correggi(analisi, { da: d.da, a: d.a, tap }, { onAggiornamento: (s) => setAnalisi({ ...s }), annullato: () => annullaRef.current })
      setEsito('Correzione fatta.')
      rivedi(d.da)
    } catch {
      setEsito('Correzione non riuscita.')
    } finally {
      setInCorso(false)
      setDubbioDaCorreggere(null)
    }
  }

  // Rivedi il video analizzato dall'inizio (senza audio: così parte da solo su tutti i telefoni)
  function rivedi(t) {
    const v = videoRef.current
    if (!v) return
    const da = t ?? analisi?.serie?.t?.[0] ?? 0
    setModo('guarda')
    v.muted = true
    v.currentTime = da
    setTempo(da)
    v.play().catch(() => {})
  }

  async function scaricaVideo() {
    if (!analisi?.serie?.t.length) return
    setScaricando(0)
    annullaRef.current = false
    try {
      const t = analisi.serie.t
      const r = await esportaVideo({
        url, da: t[0], a: t[t.length - 1], serie: analisi.serie, stile: stileAnalisi.current,
        disegnaSopra: (ctx, area, tt) => disegnaAnalisi(ctx, area, tt, 0),
        onAvanzamento: (p) => setScaricando(p), annullato: () => annullaRef.current,
      })
      if (r) setEsito(await salvaFile(r.blob, `swimline4-analisi.${r.estensione}`))
    } catch {
      setEsito('Su questo dispositivo non si riesce a creare il video. Usa gli screenshot.')
    } finally {
      setScaricando(null)
    }
  }

  function chiudi() {
    if ((analisi || haEventi(eventi)) && !window.confirm('Chiudere il video? L\'analisi non viene salvata e andrà persa.')) return
    annullaRef.current = true
    onChiudi()
  }

  const tocchiAttivi = (modo === 'scegli' || modo === 'correggi' || (modo === 'segna' && (nRif < listaRif.length || attesaUscita !== null))) && !inCorso
  const avanzamento = inCorso ? (fase ? fase.frazione : analisi?.avanzamento ?? 0) : null

  return (
    <div className="fixed inset-0 z-[70] bg-black text-white select-none" role="dialog" aria-label={`Analisi video: ${nome}`}>
      <div ref={areaRef} className="absolute inset-x-0 top-0" style={{ bottom: conPannello ? altezzaPannello : modo === 'segna' ? altezzaSegna : 0 }}>
        {/* "#t=0.001": su iPhone senza questo il primo fotogramma resta nero finché non si preme play */}
        <video ref={videoRef} src={`${url}#t=0.001`} playsInline preload="auto"
          className="absolute inset-0 w-full h-full object-contain"
          onLoadedMetadata={caricato}
          onLoadedData={disegna}
          onSeeked={disegna}
          onPlay={() => setInPausa(false)}
          onPause={() => { setInPausa(true); setTempo(videoRef.current?.currentTime ?? 0) }}
          onEnded={() => { setInPausa(true); setTempo(videoRef.current?.currentTime ?? 0) }}
          onError={(e) => setErrore(messaggioErrore(e.currentTarget.error?.code))}
          onClick={modo === 'guarda' || modo === 'segna' ? playPausa : undefined} />
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true" />
        {tocchiAttivi && (
          <div className="absolute inset-0 cursor-crosshair" style={{ touchAction: 'none' }}
            onPointerDown={inizioTocco} onPointerMove={muoviTocco} onPointerUp={tocco}
            onPointerCancel={() => { trascina.current = null; setRiquadro(null) }}
            aria-label="Disegna un rettangolo attorno al nuotatore da seguire, oppure toccalo" />
        )}
        {riquadro && (
          <div className="absolute border-2 border-yellow-300 rounded-sm pointer-events-none shadow-[0_0_0_9999px_rgba(0,0,0,0.25)]"
            style={{ left: riquadro.x, top: riquadro.y, width: riquadro.w, height: riquadro.h }} aria-hidden="true" />
        )}
      </div>

      {/* Fascia in alto: tratto della vasca e media del tratto (dopo l'analisi). A destra "chiudi". */}
      <div ref={fasciaRef} className="absolute top-0 inset-x-0 bg-gradient-to-b from-black/60 to-transparent pt-[env(safe-area-inset-top)] pointer-events-none">
        <div className="h-14 px-3 flex items-center justify-end gap-2">
          <div data-fascia-info className="flex-1 min-w-0 text-sm font-semibold">
          </div>
          <button type="button" onClick={chiudi} aria-label="Chiudi e togli il video"
            className="pointer-events-auto shrink-0 w-11 h-11 rounded-full bg-black/50 flex items-center justify-center text-2xl leading-none">
            ×
          </button>
        </div>
      </div>

      {modo === 'correggi' && (
        <div className="absolute top-[calc(env(safe-area-inset-top)+3.75rem)] inset-x-0 flex justify-center px-4">
          <div className="bg-blue-500 rounded-campo px-4 py-2 text-sm font-bold flex items-center gap-3 shadow-flottante">
            Tocca il nuotatore giusto ({scriviTempo(dubbioDaCorreggere?.da)})
            <button type="button" onClick={() => setModo('risultati')} className="underline">Annulla</button>
          </div>
        </div>
      )}

      {/* Solo una scritta piccola che NON blocca i tocchi (pointer-events-none): stile e vasca si scelgono
          prima di aprire il video, così niente copre il nuotatore */}
      {modo === 'scegli' && !inCorso && pronto && !errore && (
        <div className="absolute top-[calc(env(safe-area-inset-top)+0.75rem)] inset-x-0 flex justify-center px-16 pointer-events-none">
          <p className="bg-blue-600/90 rounded-full px-4 py-2 text-sm font-bold text-center shadow-flottante">
            Disegna un rettangolo attorno al nuotatore (dalla testa ai piedi)
          </p>
        </div>
      )}

      {avanzamento !== null && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/55 px-6" role="status" aria-live="polite">
          <div className="w-full max-w-xs text-center">
            <p className="font-display text-2xl font-extrabold">{fase ? fase.titolo : dubbioDaCorreggere ? 'Correggo' : 'Misuro i metri'}</p>
            <p className="font-display text-6xl font-extrabold tabular-nums my-3">{Math.round(avanzamento * 100)}%</p>
            <div className="h-2 rounded-full bg-white/20 overflow-hidden">
              <div className="h-full bg-blue-500 transition-[width]" style={{ width: `${Math.round(avanzamento * 100)}%` }} />
            </div>
            <p className="text-[12px] text-white/70 mt-3">{fase ? fase.nota : 'Tieni la pagina aperta: alla fine il video riparte con le velocità sopra.'}</p>
            <button type="button" onClick={() => { annullaRef.current = true }} className="mt-4 h-10 px-5 rounded-full bg-white/15 text-sm font-bold">Annulla</button>
          </div>
        </div>
      )}

      {errore && (
        <div className="absolute inset-0 flex items-center justify-center p-6">
          <div role="alert" className="max-w-sm bg-white text-abisso rounded-card p-5 shadow-flottante">
            <p className="font-bold mb-1">Video non analizzabile</p>
            <p className="text-sm text-slate-500 mb-4">{errore}</p>
            <button type="button" onClick={onChiudi} className="w-full min-h-[44px] rounded-campo bg-blue-600 text-white font-bold">
              Scegli un altro video
            </button>
          </div>
        </div>
      )}

      {esito && (
        <div role="status" className="absolute top-[calc(env(safe-area-inset-top)+4rem)] inset-x-0 flex justify-center px-4 pointer-events-none">
          <span className="bg-black/80 rounded-full px-4 py-2 text-sm font-semibold text-center">{esito}</span>
        </div>
      )}

      {/* Pannelli in basso */}
      {!errore && conPannello && (
        <div ref={pannelloRef} className="absolute bottom-0 inset-x-0">
          {modo === 'velocita' && (
            <PannelloVelocita calcolo={calcolo} vasca={vasca} onVai={(t) => { videoRef.current?.pause(); vaiA(t) }} onChiudi={() => setModo('segna')} />
          )}
          {modo === 'proposte' && proposte && (
            <PannelloProposte key={proposte.scarto} proposte={proposte.proposte} avvisi={proposte.avvisi} scarto={proposte.scarto}
              onScarto={(x) => setTracciamento((tr) => ({ ...tr, inizio: x }))}
              onVai={(t) => { videoRef.current?.pause(); vaiA(t) }}
              onAggiungi={aggiungiProposte} onChiudi={() => setModo('segna')} />
          )}
          {modo === 'risultati' && analisi && (
            <PannelloRisultati analisi={analisi} onCorreggi={chiediCorrezione} onScarica={scaricaVideo} scaricando={scaricando}
              esportabile={esportazionePossibile()}
              onRivedi={() => rivedi()}
              onNuova={() => { videoRef.current?.pause(); setAnalisi(null); setModo('scegli') }} onChiudi={() => setModo('guarda')} />
          )}
        </div>
      )}
      {/* Comandi in basso */}
      {!errore && avanzamento === null && (modo === 'guarda' || modo === 'correggi' || modo === 'scegli' || modo === 'segna') && (
        <div ref={comandiRef} className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/80 to-transparent pt-6 px-3 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
          {modo === 'segna' && (
            <PannelloSegna
              riferimento={nRif < listaRif.length ? listaRif[nRif] : null} nPunti={punti.length}
              erroreScala={calib && !calib.ok ? calib.errore : !calib ? 'Senza riferimenti non posso misurare la subacquea.' : punti.every((p) => !p.lato) || punti.every((p) => p.lato) ? 'Hai toccato una corda sola: la subacquea può sbagliare di circa 1 metro.' : ''}
              onSalta={() => setNRif(nRif + 1)} onFatto={() => setNRif(listaRif.length)}
              onRifaiRiferimenti={() => { setPunti([]); setNRif(0); setAttesaUscita(null) }}
              eventi={eventi} attesa={attesaUscita !== null} onSegna={premi} onAnnulla={annullaUltimo} puoAnnullare={storia.length > 0}
              onVelocita={() => { videoRef.current?.pause(); setAnalisi(null); setModo('scegli') }}
              onRivedi={() => rivedi(Math.max(0, (eventi.via ?? 0) - 1))}
              onScarica={scaricaVasche} scaricando={scaricando} esportabile={esportazionePossibile()}
              onChiudi={() => { setAttesaUscita(null); setAttesaSegno(null); setModo('guarda') }}
              attesaSegno={attesaSegno !== null} segni={segniVasca(vasca)} onSegno={segnaSegno} onAnnullaSegno={() => setAttesaSegno(null)}
              onTabella={() => { videoRef.current?.pause(); setAttesaSegno(null); setModo('velocita') }}
              onCaricaTracciamento={caricaTracciamento} />
          )}
          <div className="flex justify-between text-xs font-semibold tabular-nums px-1">
            <span>{scriviTempo(tempo)}</span>
            <span className="text-white/60">{scriviTempo(durata)}</span>
          </div>
          <input type="range" min={0} max={durata || 0} step={0.01} value={Math.min(tempo, durata || 0)}
            onChange={(e) => vaiA(Number(e.target.value))} disabled={!pronto}
            aria-label="Posizione nel video" className="w-full accent-blue-500 h-8" />
          <div className="flex items-center gap-1">
            <button type="button" onClick={playPausa} disabled={!pronto} aria-label={inPausa ? 'Riproduci' : 'Pausa'}
              className="shrink-0 w-11 h-11 rounded-full bg-white text-abisso flex items-center justify-center disabled:opacity-40">
              {inPausa
                ? <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" /></svg>
                : <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor" aria-hidden="true"><rect x="6" y="4.5" width="4" height="15" rx="1" /><rect x="14" y="4.5" width="4" height="15" rx="1" /></svg>}
            </button>
            <button type="button" onClick={() => fotogramma(-1)} disabled={!pronto} aria-label="Fotogramma precedente"
              className="shrink-0 w-11 h-11 rounded-full bg-white/15 flex items-center justify-center disabled:opacity-40">
              <Icona nome="freccia" className="w-5 h-5 rotate-180" />
            </button>
            <button type="button" onClick={() => fotogramma(1)} disabled={!pronto} aria-label="Fotogramma successivo"
              className="shrink-0 w-11 h-11 rounded-full bg-white/15 flex items-center justify-center disabled:opacity-40">
              <Icona nome="freccia" className="w-5 h-5" />
            </button>
            <span className="flex-1" />
            <button type="button" onClick={cambiaVelocita} disabled={!pronto} aria-label={`Velocità di riproduzione ${velocita}x`}
              className="shrink-0 min-w-[44px] h-11 px-2 rounded-full bg-white/15 text-sm font-bold disabled:opacity-40">
              {String(velocita).replace('.', ',')}×
            </button>
            {analisi?.finito && (
              <button type="button" onClick={() => { videoRef.current?.pause(); setModo('risultati') }}
                className="shrink-0 h-11 px-3 rounded-full bg-blue-500 text-sm font-bold">
                Risultati
              </button>
            )}
            {modo !== 'segna' && (
              <button type="button" onClick={apriVasche} disabled={!pronto} className="shrink-0 h-11 px-3 rounded-full bg-orange-500 text-sm font-bold disabled:opacity-40">
                Vasche
              </button>
            )}
            <button type="button" onClick={schermata} disabled={!pronto} aria-label="Screenshot"
              className="shrink-0 w-11 h-11 rounded-full bg-white/15 text-white flex items-center justify-center disabled:opacity-40">
              <Icona nome="fotocamera" className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default function AnalisiVideo() {
  // La pagina deve essere "isolata" (intestazioni in public/_headers) per usare più processori nel
  // riconoscimento del nuotatore. Arrivando da un'altra pagina dell'app non lo è: si ricarica una volta.
  useEffect(() => {
    if (import.meta.env.DEV) return
    try {
      // isolata: si toglie il segno, così la prossima volta che si arriva da un'altra pagina si ricarica di nuovo
      if (globalThis.crossOriginIsolated) { sessionStorage.removeItem('swimline4-analisi-isolata'); return }
      // già ricaricata e ancora non isolata (browser che non lo permette): niente giri a vuoto
      if (sessionStorage.getItem('swimline4-analisi-isolata')) return
      sessionStorage.setItem('swimline4-analisi-isolata', '1')
      window.location.reload()
    } catch { /* senza sessionStorage si resta così: un processore solo, più lento */ }
  }, [])
  const [video, setVideo] = useState(null) // { url, nome }
  const [stile, setStile] = useState('crawl')
  const [vasca, setVasca] = useState(25)
  const [errore, setErrore] = useState('')

  // Il video vive solo nella memoria del browser: quando si chiude (o si lascia la pagina) si libera
  useEffect(() => () => { if (video) URL.revokeObjectURL(video.url) }, [video])

  function scegli(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    // alcuni telefoni non dicono il tipo: in quel caso si prova comunque ad aprirlo
    if (file.type && !file.type.startsWith('video/')) {
      setErrore('Il file scelto non è un video.')
      return
    }
    setErrore('')
    setVideo({ url: URL.createObjectURL(file), nome: file.name })
  }

  return (
    <AppShell titolo="Analisi video" attiva="funzioni" indietro="/funzioni">
      <div className="bg-white rounded-card p-5 shadow-card">
        <h2 className="font-display text-xl font-extrabold text-abisso mb-1">Velocità dell'atleta dal video</h2>
        <p className="text-sm text-slate-500 mb-4">
          Scegli stile e vasca, carica il video e tocca il nuotatore: l'app analizza il video, capisce da sola
          in che punto della vasca è e te lo rifà vedere con la velocità e la media in m/s.
        </p>
        <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">Stile</p>
        <div className="flex flex-wrap gap-2 mb-3" role="group" aria-label="Stile">
          {STILI.map(([k, n]) => (
            <button key={k} type="button" onClick={() => setStile(k)} aria-pressed={stile === k}
              className={`h-10 px-4 rounded-full text-sm font-bold ${stile === k ? 'bg-abisso text-white' : 'bg-slate-100 text-abisso'}`}>{n}</button>
          ))}
        </div>
        <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">Vasca</p>
        <div className="flex flex-wrap gap-2 mb-4" role="group" aria-label="Lunghezza della vasca">
          {[25, 50].map((v) => (
            <button key={v} type="button" onClick={() => setVasca(v)} aria-pressed={vasca === v}
              className={`h-10 px-4 rounded-full text-sm font-bold ${vasca === v ? 'bg-abisso text-white' : 'bg-slate-100 text-abisso'}`}>{v} m</button>
          ))}
        </div>
        <label className="cliccabile flex items-center justify-center gap-2 w-full min-h-[52px] rounded-campo bg-blue-600 text-white font-bold cursor-pointer">
          <Icona nome="video" className="w-5 h-5" />
          Scegli un video
          <input type="file" accept="video/*" className="sr-only" onChange={scegli} />
        </label>
        {errore && <p role="alert" className="mt-3 text-sm font-semibold text-stato-errore">{errore}</p>}
        <p className="mt-4 text-xs text-slate-500">
          Il video resta sul tuo dispositivo: non viene caricato su nessun server né salvato nell'app.
          Quando chiudi, viene tolto insieme all'analisi. Si conservano solo gli screenshot e i video con i dati che salvi tu.
        </p>
      </div>
      <div className="bg-white rounded-card p-5 shadow-card mt-3 text-sm text-slate-500">
        <p className="font-bold text-abisso mb-1">Per un risultato affidabile</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>Riprendi di lato: la corsia deve attraversare l'immagine da sinistra a destra (non dalla testata della vasca).</li>
          <li>Si devono vedere le due file di galleggianti ai lati del nuotatore.</li>
          <li>Più vasca si vede, più i metri sono precisi: con i due cambi di colore dei 5 m nel video la misura è esatta.</li>
          <li>Dove l'immagine non basta l'app lascia un buco ("—") invece di un numero sbagliato.</li>
          <li>Velocità più sicura: premi <b>Vasche</b> e segna Via, tocchi del muro, uscita dall'acqua e i segni che la testa passa (5 m, 10 m, metà vasca…). La velocità è metri / secondi tra questi punti, con il margine di errore.</li>
          <li>Se hai fatto girare il tracciamento in Colab, in <b>Vasche</b> premi <b>Carica il tracciamento</b>: l'app ti propone i punti da controllare.</li>
        </ul>
      </div>
      {video && <Lettore key={video.url} url={video.url} nome={video.nome} stile={stile} vasca={vasca} onChiudi={() => setVideo(null)} />}
    </AppShell>
  )
}
