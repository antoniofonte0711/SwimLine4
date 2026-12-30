# Foto del foglio (allenamento scritto a mano)

Il coach fotografa il block notes; l'app legge le righe **nel telefono** (la foto non viene inviata né salvata),
le trasforma in lavori e aspetta la sua conferma.

- `src/lib/letturaFoto/lettore.js`: apre i modelli e legge la foto; `righe.js`: i conti senza browser;
  `correggi.js`: rimette a posto gli scambi tipici ("8450" = 8x50) e segnala i dubbi.
- `src/lib/leggiAllenamento.js`: lo stesso lettore di "Incolla o detta"; `mancano` dice dove non sono scritti stile e tipo.
- `src/components/IncollaAllenamento.jsx`: la schermata.
- Programma della stagione (carico, scarico, preparazione gara), dal Calendario: `src/lib/leggiPeriodi.js` dal testo alle date,
  `correggiPeriodi.js` gli scambi tipici, `src/components/FotoPeriodi.jsx` la schermata. Legge righe e tabelle scritte, non i colori.
  `griglia.js`: settimane per giorni con le sigle nelle caselle; guarda il posto di ogni scritta, `src/lib/categorieGiorni.js` salva i lavori dei giorni.

## Modelli
PP-OCRv6 di PaddlePaddle, licenza Apache 2.0, da huggingface.co/PaddlePaddle, senza modifiche:
`trova.onnx` = PP-OCRv6_tiny_det_onnx (1,8 MB), `leggi.onnx` = PP-OCRv6_small_rec_onnx (21 MB; Cloudflare accetta file fino a 25 MB).
`indice.json` contiene la versione (cambiarla se cambiano i modelli) e i soli segni che servono, con il loro posto
nel `character_dict` di `inference.yml` (posto 0 = vuoto, quindi +1).

## Prove (22/12/2026)
Fogli **simulati**: caratteri "a mano", righe storte, prospettiva, ombra, sfocatura. Nessun foglio vero di un coach.
- 45 fogli mai usati per scrivere le correzioni: 246 lavori giusti su 285 (86%) senza toccare niente.
- La versione int8 del modello che legge pesa un quarto ma sbaglia molto di più: non usarla. La "medium" (77 MB) non migliora.
