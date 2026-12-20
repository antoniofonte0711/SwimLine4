# SwimLine: tracciamento del nuotatore da video (prototipo)

Prova fatta sul reel di riferimento: 50 m stile libero, frazione di staffetta, vasca da 25 m. Tempo finale **23,60 s**.

## Cosa mostra il reel (analizzato a 10 immagini al secondo)

- Il cronometro parte dal cambio di staffetta. Le fasi sono: cambio, tuffo, subacquea, nuotata, virata, subacquea, nuotata, arrivo.
- Sott'acqua il cerchietto ha la scritta "sous l'eau (estimé)", cioè posizione **stimata**. La velocità scende in modo regolare (4,50 → 1,07 m/s): è un calcolo, non una misura.
- In nuotata la velocità cambia di 0,01 m/s per volta: è molto smussata. Frequenza e ampiezza si aggiornano circa una volta per ciclo.
- Le etichette "10 m", "15 m", "35 m", "40 m" sono sui galleggianti gialli delle corsie. I passaggi ogni 5 m nascono da lì.

## Risultati del prototipo confrontati col reel

| | Prototipo | Reel |
|---|---|---|
| Passaggio 10 m | 2,92 s | 3,25 s |
| Passaggio 15 m | 5,57 s (interpolato) | 5,95 s |
| Passaggio 20 m | 8,24 s (interpolato) | 8,48 s |
| Virata (25 m) | 10,90 s (inversione telecamera) | 11,17 s (piedi al muro) |
| Passaggio 35 m | 15,97 s | 16,08 s |
| Passaggio 40 m | 18,71 s | 18,70 s |
| Frequenza vasca 1 | 64,8 cicli/min | 60–64 |
| Frequenza vasca 2 | 62,9 cicli/min | 58–61 |
| Velocità di nuotata | 1,88 / 1,95 m/s | ≈ 2,0 / 1,9 m/s |
| Ampiezza | 1,74 / 1,86 m/ciclo | 1,9 / 1,85 m/ciclo |
| Uscita subacquea 1 | 4,5 s (in ritardo) | 3,75 s, 10,8 m |
| Uscita subacquea 2 | 14,8 s (in ritardo) | ≈ 14,1 s, 6,4 m |

I passaggi "interpolati" sono calcolati tra due segni vicini, senza un segno in quel punto. Il tempo finale (23,60 s) l'ho inserito io: è il dato ufficiale, non viene misurato.

## Cosa funziona

1. **SAM 2** segue il nuotatore in nuotata, in virata e in buona parte della seconda subacquea, anche con la telecamera che si muove. Basta un rettangolo all'inizio.
2. **Virata**: si trova da sola, quando la telecamera inverte il senso del movimento.
3. **Galleggianti gialli**: si trovano da soli. I passaggi a 35 e 40 m coincidono col reel entro 0,1 s.
4. **Frequenza di bracciata** dagli spruzzi intorno al nuotatore: 63–65 cicli/min, vicina al reel.

## Cosa manca o non funziona ancora

1. **YOLO standard non vede il nuotatore**: trova solo i giudici a bordo vasca. Serve riaddestrarlo su immagini di nuotatori, oppure usare SAM 2 come qui.
2. **Subacquea profonda dopo il tuffo**: SAM 2 perde il nuotatore tra 0 e 2,4 s. In quel tratto la posizione è solo stimata, come nel reel.
3. **Uscita dalla subacquea** trovata 0,7 s in ritardo, quindi anche i metri di subacquea sono sbagliati. Va migliorata con un modello di posa o con la forma del corpo.
4. **Bandierine e tratti rossi** si trovano da soli, ma in questo video la loro distanza dal muro non torna con i 5 m previsti. Le bandierine sono alte sull'acqua e la telecamera le vede di sbieco. Prima di usarle bisogna misurare dove sono nella propria piscina (opzione `SEGNI` nel notebook).
5. **Il video del reel ha già i disegni sopra** (cerchietto, scritte) e in qualche fotogramma SAM 2 si attacca al cerchietto. Con un video pulito questo non succede.
6. **Conteggio delle singole bracciate e frequenza bracciata per bracciata**: per ora c'è solo la media di ogni vasca. Il prossimo passo è un modello di posa (RTMPose con rtmlib, oppure YOLO-pose) sui polsi.

## Strumenti gratuiti (ricerca breve)

- **SAM 2 / SAMURAI** (Meta, licenza Apache 2.0): segue un oggetto in tutto il video partendo da un clic. È il più adatto al caso "sempre lo stesso nuotatore". https://ai.meta.com/sam2/, https://github.com/yangchris11/samurai
- **YOLO + ByteTrack** (Ultralytics): veloce, ma ha licenza **AGPL**. Per un'app venduta serve una licenza a pagamento. In alternativa c'è **RF-DETR** (Apache 2.0, gratis anche per uso commerciale). https://www.ultralytics.com/licensing, https://blog.roboflow.com/rf-detr-is-free-to-use-commercially/
- **RTMPose** (via `rtmlib`) e **MediaPipe Pose**: entrambi gratis, per i polsi e le bracciate.
- Studi già fatti su questo problema: frequenza di bracciata da riprese dall'alto https://arxiv.org/abs/2104.12056; rilevamento dei nuotatori https://arxiv.org/abs/2001.04433; analisi da drone https://arxiv.org/abs/2503.12981.

## File

- `SwimLine_tracciamento.ipynb`: notebook per Google Colab gratis (GPU T4).
- `swimtrack.py`: il codice, già contenuto nel notebook.
- I risultati sul reel di riferimento (video, CSV, JSON) sono nei file del progetto, cartella `swimline-tracciamento/risultati_reel/`.

## Usarlo nell'app (pagina Analisi video)

1. In Colab esegui il notebook fino in fondo e scarica `risultati.zip`.
2. Nell'app apri **Analisi video**, scegli vasca e stile, carica lo **stesso video** e premi **Vasche**.
3. Tocca i riferimenti sulla corsia (oppure "Non si vede: salta"), poi **Carica il tracciamento** e scegli `risultati.zip` (va bene anche `risultati.json`).
4. L'app propone Via, virate, arrivo, uscite dall'acqua e passaggi ai segni. Con **Vai** controlli ogni momento nel video; togli la spunta a quelli sbagliati e premi **Aggiungi**.
5. **Velocità per tratto** mostra le velocità: per vasca, a nuoto (senza tuffo, virata e arrivo) e tratto per tratto, ognuna con il suo margine (±).

La velocità è sempre metri / secondi tra due punti di cui si sa dove si trova il nuotatore: il Via (0 m), i tocchi del muro, l'uscita dall'acqua e i segni sulla corsia. Il tracciamento serve a trovare quei momenti; il coach li conferma o li sposta di un fotogramma. I punti del tracciamento hanno più margine (±0,1 s, ±1 m) di quelli segnati a mano (±0,04 s, ±0,25 m).
