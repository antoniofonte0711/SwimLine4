# SAM 2 nel telefono (Analisi video)

L'app segue il nuotatore con **SAM 2.1 tiny** di Meta (licenza Apache 2.0, uso commerciale permesso),
eseguito nel browser con onnxruntime-web (licenza MIT). Niente Ultralytics/YOLO (AGPL).
Codice nell'app: `src/lib/analisiVideo/sam/` (inseguitore.js, modello.js, segui.js).

I modelli in `public/modelli/sam2/` si rifanno così (PC con Python 3.11+):

```
git clone https://github.com/facebookresearch/sam2      # codice ufficiale (Apache 2.0)
pip install torch hydra-core iopath onnx onnxslim onnxruntime
# pesi ufficiali: https://dl.fbaipublicfiles.com/segment_anything_2/092824/sam2.1_hiera_tiny.pt
python esporta.py uscita 512 sam2.1_hiera_tiny.pt       # 4 modelli + costanti.json
for f in encoder decoder memenc memattn; do onnxslim uscita/$f.onnx uscita/$f.onnx; done
python -c "from onnxruntime.quantization import quantize_dynamic, QuantType as Q
for f in ['encoder','decoder','memenc','memattn']: quantize_dynamic(f'uscita/{f}.onnx', f'int8/{f}.onnx', weight_type=Q.QInt8, per_channel=True)"
split -b 18000000 -d -a 1 int8/encoder.onnx encoder.onnx.   # Cloudflare: massimo 25 MB per file
```

Poi si aggiorna `indice.json` (byte totali e **versione nuova**: i telefoni riscaricano solo se cambia).
`onnxslim` serve: senza, onnxruntime-web rifiuta l'encoder (forme calcolate in modo incoerente).

Scelte (provate sul 50 m IMG_1206, telefono in mano, virata, palo della ringhiera, altri nuotatori):
- modalità video con memoria (fotogramma indicato + ultimi 6, 16 puntatori): la sola immagine non basta,
  la maschera scivola sulla corda;
- i fotogrammi senza nuotatore (sott'acqua, dietro un ostacolo) non entrano in memoria: senza questo
  dopo la virata lo perdeva per 10 s;
- immagine 512 invece di 1024 (7 volte più veloce, stessa tenuta), pesi int8 (52 MB, nessuna perdita);
- 5 fotogrammi al secondo; il coach disegna un rettangolo attorno al nuotatore (un tocco solo prende
  mezzo nuotatore);
- partendo dal blocco (prima del tuffo) lo si perde al tuffo: meglio indicarlo in acqua, poi si segue
  anche all'indietro.
