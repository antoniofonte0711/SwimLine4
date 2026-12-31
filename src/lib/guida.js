// Guida all'app, pagina per pagina: il "?" in alto apre la scheda della pagina in cui sei, per il tuo ruolo.
// pagine: i percorsi dove vale la scheda (vuoto = scheda generale, solo nella guida completa)
// per: a chi serve (atleta, genitore, coach, admin). Ogni passo è [tasto, cosa fa].
export const RUOLI_GUIDA = [
  ['atleta', 'Atleta'],
  ['genitore', 'Genitore'],
  ['coach', 'Coach'],
  ['admin', 'Admin'],
]

const TUTTI = ['atleta', 'genitore', 'coach', 'admin']
const ATLETI = ['atleta', 'admin'] // l'admin usa l'app anche come atleta

export const GUIDA = [
  // ---------- generali ----------
  {
    id: 'inizio', titolo: 'Primi passi', pagine: [], per: TUTTI,
    intro: 'Per usare SwimLine4 ti serve un account. Ci si registra una volta sola, poi si entra con email e password.',
    passi: [
      ['Registrati', 'Scrivi nome, cognome, data di nascita (solo i numeri: le barre si mettono da sole), chi sei (atleta, genitore o coach), email e una password di almeno 8 caratteri. Spunta l\'informativa privacy e premi "Crea account".'],
      ['Barra della password', 'Mentre scrivi la password la barra si riempie: rossa = debole, verde = buona. Se diventa "Rubata", quella password è uscita da furti di dati in altri siti: scegline un\'altra.'],
      ['Sotto i 14 anni', 'Se l\'atleta ha meno di 14 anni compare una casella gialla: la deve spuntare un genitore, che dà il consenso.'],
      ['Chiedi di entrare in una squadra', 'In registrazione puoi scegliere la tua squadra: al coach arriva una notifica e ti fa entrare. Puoi farlo anche dopo, dal Profilo. Intanto usi l\'app con le tue impostazioni; "Annulla richiesta" se ci ripensi.'],
      ['Controlla la tua email', 'Dopo "Crea account" compare la schermata "Controlla la tua email": apri l\'email (anche con "Apri Gmail") e tocca il link: entri direttamente nell\'app. Non arriva? Guarda nello spam, poi "Rimanda l\'email".'],
      ['Password dimenticata?', 'Nella pagina di accesso scrivi la tua email e tocca "Password dimenticata?": ti arriva un\'email con il link per sceglierne una nuova (e una notifica sui telefoni dove hai già attivato le notifiche).'],
      ['Installa l\'app sul telefono', 'Android: menu ⋮ › "Aggiungi a schermata Home". iPhone: tasto Condividi › "Aggiungi a Home".'],
    ],
  },
  {
    id: 'menu', titolo: 'Il menu e la parte in alto', pagine: [], per: TUTTI,
    intro: 'Le stesse cose si trovano su tutte le pagine.',
    passi: [
      ['SwimLine4 (in alto)', 'Tocca il nome dell\'app per tornare alla pagina principale, da qualsiasi pagina.'],
      ['? (punto di domanda)', 'Apre la guida della pagina in cui sei: spiega i tasti che hai davanti.'],
      ['Orologio da vasca', 'L\'orologio a quattro lancette della piscina, a tutto schermo. Non si fa partire: segna i secondi dell\'ora del telefono, e lo schermo resta acceso.'],
      ['Campanella', 'Le notifiche: nuovi record, gare, richieste. Il numero rosso dice quante sono nuove.'],
      ['Cerchio con l\'iniziale', 'Porta al Profilo.'],
      ['Oggi · Riepilogo · Funzioni · Profilo', 'Il menu in basso (sul computer è a sinistra): la giornata, la settimana, tutte le sezioni, i tuoi dati.'],
      ['← Indietro', 'Torna alla pagina di prima.'],
    ],
  },

  // ---------- Oggi ----------
  {
    id: 'oggi', titolo: 'Oggi', pagine: ['/dashboard'], per: ATLETI,
    passi: [
      ['Giorni della settimana', 'Tocca un giorno per vederne l\'allenamento. La barretta sotto il numero è più alta quando l\'allenamento è più duro.'],
      ['‹ e ›', 'Settimana prima e settimana dopo. "Mese ▾" apre il calendario per saltare a qualsiasi giorno.'],
      ['Riquadro blu', 'L\'allenamento del coach: chilometri, minuti e difficoltà. Tocca la difficoltà per vedere dove va la fatica.'],
      ['Inizia in vasca', 'Modalità piscina: un lavoro alla volta a caratteri grandi. "Fatto" quando finisci; alla fine "Registra i tempi" o "Torna a Oggi".'],
      ['Scrivi i tempi', 'Nel riquadro blu: apre i lavori del coach con le caselle per i tuoi tempi. Se il coach non ha pubblicato niente, non ci sono tempi da scrivere.'],
      ['Il programma', 'Tutti i lavori del giorno, in ordine.'],
      ['Com\'è andata?', 'Solo se la tua squadra la usa: dopo l\'allenamento apri la tendina e tocca quanta fatica hai fatto, come hai dormito e se hai dolori. Si salva da solo e lo vede il coach, non i compagni. Puoi rispondere anche il giorno dopo. Serve un consenso: sotto i 14 anni lo dà un genitore dal suo telefono.'],
      ['Com\'è andata oggi', 'Riassunto del giorno: km, tempi, record, punti. Sabato, domenica e lunedì c\'è anche la card della settimana, il lunedì quella appena finita (la X la chiude).'],
      ['Barra in basso', 'Oggi, I miei tempi (progressi, record, previsioni, storico, punti), Gare, Altro e Profilo.'],
      ['Ho nuotato da solo (fuori piano)', 'Hai nuotato fuori dal piano del coach (negli ultimi 30 giorni)? Scrivi metri e cosa hai fatto e premi "Manda al coach": se lo accetta, conta nei tuoi km.'],
    ],
  },
  {
    id: 'oggi-genitore', titolo: 'Oggi (genitore)', pagine: ['/dashboard'], per: ['genitore'],
    intro: 'Qui segui tuo figlio: guardi e incoraggi, ma non puoi modificare nulla.',
    passi: [
      ['Collega tuo figlio', 'Se non vedi niente, vai nel Profilo › "Chi sono i tuoi figli?" e chiedi di collegarti: tuo figlio approva dal suo Profilo.'],
      ['Com\'è andata?', 'Se la squadra la usa e tuo figlio ha meno di 14 anni, qui decidi se può dire al coach fatica, sonno e dolori. Cambi idea quando vuoi da Profilo › I miei figli.'],
      ['Nomi in alto', 'Se hai più figli, tocca il nome di quello che vuoi guardare.'],
      ['Record in gara', 'Quando tuo figlio migliora in gara lo vedi qui, con il tempo.'],
      ['Ultimi tempi', 'I tempi delle sue gare più recenti; "Record!" se è il suo miglior tempo.'],
      ['Cuore e pollice', 'Manda un cuore o un "Bravo!" su un risultato: a tuo figlio arriva una notifica.'],
      ['Presenza e gare del giorno', 'Se era presente o assente e se c\'è una gara. Gli allenamenti non si vedono: sono per atleti e coach.'],
    ],
  },
  {
    id: 'editor', titolo: 'Oggi e l\'allenamento (coach)', pagine: ['/dashboard', '/allenamenti'], per: ['coach'],
    intro: 'La tua giornata: l\'allenamento del giorno scelto, le presenze e gli atleti.',
    passi: [
      ['Striscia dei giorni', 'Scegli il giorno. Sotto il numero c\'è il quadratino con la categoria che hai scelto (o "Gara"; tratteggiato = bozza), poi la barretta della difficoltà. Toccando il mese si apre il calendario, con gli stessi quadratini.'],
      ['Categoria del giorno', 'Scrivendo l\'allenamento: scegli la categoria (di solito una; con "+" ne aggiungi altre, la × la toglie). Se non la scegli non compare il quadratino.'],
      ['Il tuo calendario', 'In fondo a Oggi: "Collega il calendario", poi Apple o Google. Si fa una volta sola: categorie, allenamenti e gare arrivano nel calendario del telefono (non subito: su Google anche dopo un giorno). L\'indirizzo è privato.'],
      ['Scrivi l\'allenamento / Continua e pubblica / Modifica', 'Apre l\'allenamento del giorno.'],
      ['Aggiungi lavoro', 'Sale un pannello: ripetizioni con − e +, distanza, tipo e stile con un tocco. Con "+" scrivi una distanza o uno stile che non c\'è, o crei un tipo di lavoro nuovo.'],
      ['Incolla o detta', 'Scrivi o incolla l\'allenamento come testo ("8x100 sl B1 rip 1\'30", una riga per lavoro), oppure dettalo col microfono della tastiera. Sotto vedi subito i lavori riconosciuti e, in giallo, quello che è da controllare; poi "Aggiungi". Per i giri: "3 giri di 400-300-200" o "3x(4x50 + 200)".'],
      ['Foto del foglio', 'Se hai scritto l\'allenamento sul block notes, fotografalo: l\'app lo legge e ti scrive il testo. Controllalo con la foto, correggi se serve e tocca "Conferma"; poi pubblica come sempre. Servono i metri: dove stile e tipo di lavoro non sono scritti mette stile libero e A2 (il tipo si cambia in un tocco, o lavoro per lavoro dopo). La foto resta sul telefono.'],
      ['Ripartenza', 'Si scrive come vuoi (130 diventa 1\'30"). Note, minuti, ripartenze diverse o che scalano (es. −5" a ogni ripetizione) sono in "+ Note, tempo…".'],
      ['Stili diversi nelle ripetizioni', 'Nel pannello di un lavoro con più ripetizioni: scegli stile e nota per ognuna (es. 1ª Stile libero "forte", 2ª Proprio stile "piano"). Dove non scegli nulla vale lo stile generale. Vale anche nelle serie a giri (lo schema si ripete a ogni giro). Accanto al tipo di lavoro compare la sigla "+ stili".'],
      ['Stile "A scelta"', 'Lascia decidere all\'atleta: scrivendo i tempi sceglie lo stile che ha fatto (uno per tutto il lavoro, oppure uno diverso per ogni passaggio) e ogni tempo va nella categoria del suo stile. Con "A scelta" non ci sono stili diversi per ripetizione né vasche da cronometrare.'],
      ['← Indietro', 'In alto nel pannello di un lavoro: chiude il pannello e torna all\'allenamento. Quello che hai cambiato resta.'],
      ['Toccare un lavoro', 'Lo riapre per cambiarlo. Nel pannello: frecce ↑ ↓ per spostarlo. Si sposta anche trascinando ⠿.'],
      ['Cestino', 'A destra di ogni lavoro: lo toglie subito. Per qualche secondo compare "Annulla" se hai sbagliato.'],
      ['Serie a giri', 'Lavori da ripetere più volte (es. 3 giri di 400-300-200), con giri e recupero.'],
      ['Opzioni', 'Titolo, chi lo vede (solo coach o tutta la squadra) e copia su altri giorni.'],
      ['Bozza / Pubblica', 'La bozza non la vede nessuno; "Pubblica" la manda alla squadra: entro 5 minuti (o all\'ora che hai scelto) arriva un avviso sul telefono agli atleti che hanno acceso le notifiche. Uno solo per allenamento, mai tra le 22 e le 7.'],
      ['Chiudi', 'Torna alla giornata (se hai cambiato qualcosa ti chiede conferma).'],
      ['Da fare', 'Solo le cose in sospeso: presenze da segnare, tempi da scrivere, certificati medici scaduti o in scadenza, prossima gara. Tocca una riga per andarci.'],
      ['Com\'è andata?', 'Se l\'amministratore l\'ha accesa: fatica, sonno e dolori scritti dagli atleti quel giorno, prima chi ha dolori. Compare solo chi ha dato il consenso.'],
      ['Barra in basso', 'Oggi, Presenze, Atleti, Altro (tutto il resto, con una riga che dice a cosa serve) e Profilo.'],
      ['Domande per entrare', 'In alto compaiono le richieste di chi vuole entrare in squadra (ti arriva anche una notifica): Approva o Rifiuta.'],
      ['Allenamenti fuori piano', 'Quando un atleta ha nuotato da solo e te lo propone, ti arriva una notifica senza suono e qui compare il riquadro: Accetta (i metri contano nei suoi km) o Rifiuta.'],
    ],
  },

  // ---------- Allenamenti (atleta) ----------
  {
    id: 'allenamenti', titolo: 'Scrivere i tempi', pagine: ['/allenamenti'], per: ATLETI,
    passi: [
      ['I lavori del coach', 'Se il coach ha pubblicato l\'allenamento di oggi, sotto ogni lavoro ci sono le caselle: scrivi i tempi (anche solo alcuni) e premi "Salva i tempi". Un lavoro già salvato compare in verde: "Correggi" riapre le caselle per cambiare un tempo.'],
      ['Lavori con più stili', 'Se il coach ha messo stili diversi nelle ripetizioni, ogni casella dice il suo (es. "2ª · Proprio stile · piano"): scrivi il tempo nella casella giusta. Ogni tempo va nella categoria del suo stile (progressi, record).'],
      ['Lavori "A scelta"', 'Il coach ti lascia scegliere lo stile: prima dei tempi tocca quello che hai fatto (Stile libero, Dorso, Rana, Farfalla o Misti). Se hai cambiato stile durante il lavoro tocca "Stili diversi nei passaggi" e scegli lo stile sotto ogni tempo. Senza la scelta i tempi di quel lavoro non si salvano.'],
      ['Non ricordo tutti i tempi: scrivo la media', 'Sotto le caselle: se non ricordi i singoli passaggi scrivi un tempo medio indicativo. Conta come un tempo normale. (Non c\'è nelle serie a giri.)'],
      ['Tempi senza limiti', 'L\'app non blocca nessun tempo, nemmeno uno molto veloce o molto lento: controlla tu di averlo scritto bene. Scrivendo 1.20 o 120 capisce 1\'20"00 (sotto il campo compare "Capito: …"); i tasti \' e " compaiono mentre scrivi.'],
      ['Ho fatto un altro stile', 'Sotto le caselle di un lavoro del coach: se hai nuotato uno stile diverso da quello scritto, toccalo e sotto ogni tempo scegli lo stile che hai fatto. Ogni tempo va nella categoria del suo stile. "Torna agli stili del coach" annulla. (Non c\'è nelle serie a giri e quando il coach ha scelto le vasche da cronometrare.)'],
      ['I lavori del coach non si cambiano', 'Non puoi cambiare tipo o distanza dei lavori del coach: scrivi solo i tempi (e, se serve, lo stile che hai fatto).'],
      ['+ Lavoro oltre l\'allenamento', 'Per un lavoro fuori programma: si apre il modulo qui sotto.'],
      ['Aggiungi lavoro / Storico (admin)', 'Due schede: la prima per scrivere, la seconda per vedere quello che hai già salvato.'],
      ['Tipo di lavoro', 'A2, B1, C1… come ha scritto il coach.'],
      ['Distanza e Passaggi', 'Quanti metri e quante ripetizioni (es. 4 × 100).'],
      ['Stile', 'Stile libero, dorso, rana, farfalla o misti.'],
      ['Risultato di ogni passaggio', 'Un tempo per ripetizione. Scrivili anche senza simboli: 5810 diventa 58"10, 12350 diventa 1\'23"50.'],
      ['Aggiungi alla lista di oggi', 'Mette il lavoro nella lista "Da salvare oggi" (non è ancora salvato). Puoi aggiungerne altri.'],
      ['↑ ↓ ×', 'Nell\'elenco della giornata: sposta su, sposta giù, togli.'],
      ['Ho finito, salva la giornata', 'Salva tutto in una volta. Se sei offline, parte appena torna internet.'],
    ],
  },

  // ---------- Riepilogo ----------
  {
    id: 'riepilogo', titolo: 'Riepilogo della settimana', pagine: ['/riepilogo'], per: ['atleta', 'genitore', 'admin'],
    passi: [
      ['Settimana · Stagione', 'Stagione riassume tutto da settembre: presenze mese per mese, km, gare e i tuoi miglioramenti. Il genitore vede solo la settimana.'],
      ['‹ e ›', 'Settimana (o stagione) prima e dopo.'],
      ['Com\'è andata la settimana', 'Km nuotati, quanti allenamenti hai fatto su quelli segnati dal coach e il confronto con la settimana prima. Se un allenamento non è scritto nell\'app, i suoi km mancano e te lo dice.'],
      ['I sette cerchi', 'Verde = presente, rosso chiaro = assente, azzurro = allenamento in programma; "gara" se c\'era una gara.'],
      ['Nuovi record · lavori con tempi · punti', 'I numeri della settimana.'],
      ['I record e le gare della settimana', 'Ogni record con il tempo e di quanto è migliorato (in verde), e i tempi delle gare.'],
      ['Presenze · ultime 4 settimane', 'La percentuale di allenamenti fatti.'],
      ['Genitore', 'Vedi solo le presenze del figlio scelto (i sette cerchi e la percentuale); chilometri, record e lavori sono per atleta e coach. Con più figli tocca il nome in alto.'],
    ],
  },
  {
    id: 'riepilogo-coach', titolo: 'La settimana (coach)', pagine: ['/riepilogo'], per: ['coach'],
    passi: [
      ['‹ e ›', 'Sfogli le settimane passate: cambia tutta la pagina.'],
      ['Com\'è andata la settimana', 'Presenze della squadra, km a testa, record e gare, con il confronto con la settimana prima. Ti dice anche chi non si è mai visto. Da sabato a lunedì la trovi anche in Oggi.'],
      ['Manda il riassunto alla squadra', 'Un messaggio pronto con i numeri e i record, da mandare per esempio su WhatsApp. Non dice chi è mancato.'],
      ['Presenze', 'Tocca una casella per cambiarla (P presente · A assente · G giustificato): il riassunto si aggiorna.'],
      ['Atleta per atleta', 'Presenze, km e record di ognuno. Tocca un nome per vedere tutte le sue presenze.'],
      ['Allenamenti della settimana', 'Quelli scritti nell\'app con lo stato (Bozza, Solo coach, Pubblicato): tocca per aprirlo.'],
      ['Stagione', 'Tutto da settembre: presenze mese per mese, km, gare, miglioramenti. "Manda il riepilogo" e "Scarica la tabella per Excel" servono per il presidente.'],
    ],
  },

  // ---------- Funzioni ----------
  {
    id: 'altro-coach', titolo: 'Altro (coach)', pagine: ['/funzioni'], per: ['coach'],
    intro: 'Tutto quello che non usi ogni giorno. Sotto ogni voce c\'è scritto a cosa serve.',
    passi: [
      ['La squadra', 'La settimana e la stagione (km e presenze), Gare (in programma, iscritti, risultati), Calendario del mese.'],
      ['Come migliorano gli atleti', 'Progressi (grafico dei tempi), Previsioni (tempi a fine stagione), Record della squadra, Punti e premi.'],
      ['Impostazioni', 'Persone della squadra; Tipi di lavoro: le sigle (A1, A2, B1…) che compaiono quando scrivi l\'allenamento e quanto stanca ognuna, per calcolare la difficoltà.'],
    ],
  },
  {
    id: 'altro-atleta', titolo: 'Altro', pagine: ['/funzioni'], per: ['atleta'],
    intro: 'Quello che non usi ogni giorno. Sotto ogni voce c\'è scritto a cosa serve.',
    passi: [
      ['La squadra', 'La settimana e la stagione (km fatti e presenze), Calendario del mese, Compagni e le loro gare, Punti e premi.'],
      ['Scrivi i tempi', 'Gli stessi tempi del pulsante nel riquadro blu di Oggi, più i lavori fuori programma.'],
      ['Come si usa l\'app?', 'In fondo: apre la guida completa.'],
    ],
  },
  {
    id: 'altro-genitore', titolo: 'Altro (genitore)', pagine: ['/funzioni'], per: ['genitore'],
    intro: 'Sotto ogni voce c\'è scritto a cosa serve. In basso hai già Oggi, Presenze e Gare di tuo figlio.',
    passi: [
      ['Come va tuo figlio', 'Progressi (grafico dei tempi in gara) e Record in gara.'],
      ['La squadra', 'Calendario del mese (gare e presenze) e Compagni con le loro gare.'],
      ['Come si usa l\'app?', 'In fondo: apre la guida completa.'],
    ],
  },
  {
    id: 'funzioni', titolo: 'Funzioni', pagine: ['/funzioni'], per: ['admin'],
    passi: [
      ['I riquadri', 'Ogni riquadro apre una sezione: Allenamenti, Storico, Progressi, Previsioni, Record, Gare, Squadra, Calendario, Punti…'],
      ['Vedi solo le tue', 'Ognuno vede solo le sezioni che gli servono (il genitore, per esempio, non scrive tempi).'],
      ['Come si usa l\'app?', 'In fondo: apre la guida completa.'],
    ],
  },

  // ---------- Gare ----------
  {
    id: 'gare', titolo: 'Gare', pagine: ['/gare'], per: ['atleta', 'genitore', 'admin'],
    passi: [
      ['Prossime gare', 'Le gare messe in calendario dal coach: data, ora, luogo, cosa nuoti e in che vasca.'],
      ['Aggiungi al calendario', 'Salva la gara nel calendario del telefono.'],
      ['Nuova gara', 'Scrivi una gara fatta: nome, data, distanza, stile, vasca e tempo finale. I passaggi sono facoltativi.'],
      ['Vasca 25 m / 50 m', 'Importante: i tempi in vasca corta e lunga non si confrontano tra loro.'],
      ['Salva gara', 'Salva il risultato. Se è il tuo miglior tempo arriva "Nuovo primato!".'],
      ['Le mie gare', 'Tutte le gare; il cestino elimina (il genitore le vede soltanto).'],
    ],
  },
  {
    id: 'gare-coach', titolo: 'Gare (coach)', pagine: ['/gare'], per: ['coach'],
    passi: [
      ['+ Nuova gara', 'Nome del trofeo, data, orario, luogo, vasca e note per atleti e genitori.'],
      ['Gare del trofeo', 'Distanza e stile di ogni gara. ⠿ per trascinare, ↑ ↓ per spostare, × per togliere; "+ Aggiungi gara al trofeo".'],
      ['A chi assegni la gara?', 'Tocca gli atleti (o "Seleziona tutti") e scrivi, se vuoi, il tempo di iscrizione. Ricevono una notifica anche i genitori.'],
      ['Risultati', 'Scegli trofeo e gara, tocca l\'atleta e scrivi tempo e passaggi: i parziali li calcola l\'app. Il confronto con l\'iscrizione è in verde se migliora.'],
      ['✏️ Modifica gara', 'Cambia nome, data, orario, luogo, vasca e note per tutti (arriva l\'avviso "Gara modificata").'],
      ['Elimina', 'Toglie la gara agli atleti scelti (chi non ha ancora il tempo riceve "Gara cancellata").'],
    ],
  },

  // ---------- Storico ----------
  {
    id: 'storico', titolo: 'Storico', pagine: ['/storico'], per: ['atleta', 'genitore', 'admin'],
    passi: [
      ['Giorno per giorno', 'Tutti i lavori con i tempi, dal più recente.'],
      ['⏳ da inviare', 'Lavoro salvato sul telefono senza rete: parte da solo appena torna internet.'],
      ['Modifica i tempi', 'Sotto ogni lavoro (non per il genitore): cambia un tempo sbagliato, aggiungi la media se non ricordi i passaggi e premi "Salva i tempi".'],
      ['Cestino', 'Elimina un lavoro (il genitore vede soltanto).'],
      ['Genitore', 'Vedi lo storico del figlio scelto.'],
    ],
  },
  {
    id: 'storico-coach', titolo: 'Storico (coach)', pagine: ['/storico'], per: ['coach'],
    passi: [
      ['Gli allenamenti fatti', 'Ogni allenamento della squadra fino a oggi, dal più recente.'],
      ['Risultati ›', 'Apre la registrazione dei tempi di quel giorno.'],
    ],
  },

  // ---------- Progressi ----------
  {
    id: 'progressi', titolo: 'Progressi', pagine: ['/progressi'], per: ['atleta', 'genitore', 'admin'],
    passi: [
      ['Passo CSS (atleta)', 'Il ritmo ogni 100 m che reggi a lungo. Toccalo per i passaggi e per inserire un test: 400 e 200 a tutta. Se hai gare di 400 e 200 vicine, si calcola da solo.'],
      ['Distanza e Stile', 'Quale prova guardare.'],
      ['Lavoro', 'Confronta i tempi dello stesso lavoro (A2, B1…) oppure solo le gare: un 100 in A2 e uno in B1 non si confrontano. "Tutto insieme" li mescola.'],
      ['Vasca delle gare', '25 m o 50 m: le gare si guardano una vasca alla volta.'],
      ['Dal / Al', 'Il periodo (vuoto = tutto).'],
      ['Grafico', 'Più la linea scende, più sei veloce. Sopra c\'è il migliore del periodo.'],
      ['Elenco', 'Tutti i tempi dal più vecchio al più nuovo.'],
    ],
  },
  {
    id: 'progressi-coach', titolo: 'Progressi (coach)', pagine: ['/progressi'], per: ['coach'],
    passi: [
      ['Atleti della squadra', 'Tocca la freccia › per aprire la scheda di un atleta.'],
      ['+ Aggiungi tempo a questo atleta', 'Scrivi tu un tempo di gara (con vasca) o di allenamento.'],
      ['Passo CSS', 'Il ritmo ogni 100 m che l\'atleta regge a lungo: più piano è base aerobica, più forte è da ripetute. Si calcola da un test (400 e 200 a tutta) o dalle sue gare.'],
      ['Filtri e grafico', 'Come per l\'atleta: distanza, stile, cosa mostrare, vasca, date.'],
      ['Cestino', 'Elimina un tempo sbagliato.'],
      ['← Atleti', 'Torna all\'elenco.'],
    ],
  },

  // ---------- Previsioni ----------
  {
    id: 'previsioni', titolo: 'Previsioni', pagine: ['/previsioni'], per: TUTTI,
    intro: 'Dove si potrebbe arrivare se ci si allena con costanza (senza infortuni o pause). Sono ipotesi basate sull\'andamento dei tempi, non certezze.',
    passi: [
      ['Atleta (coach)', 'Il coach sceglie di chi vedere le previsioni.'],
      ['Fino a quando', 'Metà stagione (fine gennaio) o Fine stagione (fine luglio). Dopo gennaio resta solo Fine stagione.'],
      ['Tempi da usare', 'Dal / Al: il periodo da cui prendere i tempi (di solito dall\'inizio della stagione a oggi, 1° settembre).'],
      ['Gare / Allenamenti', 'Previsioni sui tempi di gara o di allenamento.'],
      ['Ogni riga', 'Tempo di oggi → tempo previsto, quanto migliora, e "tra … e …" (stima ottimista e prudente).'],
      ['Pallino', 'Quanti dati ci sono dietro la stima. Verde: tanti. Giallo: pochi tempi o periodo breve. Grigio: pochissimi.'],
    ],
  },

  // ---------- Record ----------
  {
    id: 'record', titolo: 'Record', pagine: ['/record'], per: TUTTI,
    passi: [
      ['Fonte', 'Record di gara o di allenamento.'],
      ['Di chi', '"I miei" (per il genitore: del figlio) oppure la Squadra.'],
      ['Stile e Vasca', 'Quale stile e, per le gare, vasca da 25 o da 50 m.'],
      ['Classifica', 'Per ogni distanza, il miglior tempo di ciascuno; il primo ha il numero giallo.'],
      ['Coach: tocca un record', 'Vedi quando è stato fatto e puoi "Cambia tempo" o "Elimina".'],
    ],
  },

  // ---------- Archivio gare ----------
  {
    id: 'archivio', titolo: 'Archivio gare', pagine: ['/archivio'], per: TUTTI,
    passi: [
      ['Manifestazione', 'Le gare già fatte, dalla più recente: tocca il nome per aprirla o chiuderla.'],
      ['Atleta', 'Solo coach: tutta la squadra oppure un atleta. L\'atleta vede le sue gare, il genitore quelle del figlio.'],
      ['Tempi', 'Tempo, passaggi, parziali ogni 50 e ogni 100 m e posto in classifica. Qui si guarda soltanto: per correggere vai in Gare.'],
    ],
  },

  // ---------- Squadra ----------
  {
    id: 'squadra', titolo: 'Squadra', pagine: ['/squadra'], per: ['atleta', 'genitore', 'admin'],
    passi: [
      ['Compagni di squadra', 'Tutti i compagni con la categoria FIN (Esordienti, Ragazzi, Juniores…). L\'anno di nascita non si vede: lo sa solo il coach.'],
      ['Compagno', 'Tocca un nome per vedere i suoi tempi di gara (solo se lo permette dal suo Profilo). "‹ Tutti i compagni" torna all\'elenco.'],
      ['Migliori tempi in gara', 'Il suo miglior tempo per ogni distanza, stile e vasca.'],
    ],
  },
  {
    id: 'squadra-coach', titolo: 'Atleti (coach)', pagine: ['/squadra'], per: ['coach'],
    passi: [
      ['Elenco', 'Tutti gli atleti con categoria FIN e anno di nascita: tocca un nome per aprire la sua scheda.'],
      ['In alto', 'Presenze delle ultime 4 settimane e il giorno degli ultimi tempi scritti.'],
      ['Oggi', 'I suoi tempi dell\'allenamento di oggi: puoi scriverli tu.'],
      ['Tempi', 'Grafico, allenamenti già fatti, previsioni e riferimenti.'],
      ['Riferimenti', 'Anagrafica, gare maschili o femminili (per la categoria), ID FIN e UISP, categoria (vuota = calcolata), certificato medico con scadenza e tesserini (foto o PDF): li vedono solo i coach. "Salva riferimenti".'],
      ['Presenze · Gare', 'Assenze e percentuale (con il grafico completo); gare e migliori tempi.'],
    ],
  },

  // ---------- Calendario ----------
  {
    id: 'calendario', titolo: 'Calendario', pagine: ['/calendario'], per: TUTTI,
    passi: [
      ['‹ e ›', 'Mese prima e mese dopo.'],
      ['Pallini (atleta e genitore)', 'Blu = allenamento, verde = presente, rosso = assente, arancio = assenza giustificata, coppa = gara.'],
      ['12/15 (coach)', 'Presenti su atleti della squadra in quel giorno.'],
      ['Tocca un giorno', 'Sotto vedi l\'allenamento, i lavori fatti e le gare di quel giorno.'],
      ['Crea / Apri allenamento, Risultati (coach)', 'Vai a preparare l\'allenamento o a scrivere i tempi.'],
    ],
  },

  // ---------- Punti ----------
  {
    id: 'punti', titolo: 'Punti e premi', pagine: ['/punti'], per: ATLETI,
    passi: [
      ['Livello', 'Bronzo, Argento, Oro secondo i punti totali; la barra dice quanto manca al prossimo premio.'],
      ['Apri il tuo premio', 'Ogni 100 punti (o la soglia del coach) apri un premio a sorpresa.'],
      ['Premio grande 🏆', 'Si sblocca solo dopo 6 premi piccoli, e anche allora non è sicuro.'],
      ['I tuoi premi', '"Da usare" finché il coach non lo segna usato.'],
      ['Movimenti', 'Da dove arrivano i punti: presenza, tempi registrati, gara, tempo migliorato.'],
    ],
  },
  {
    id: 'punti-coach', titolo: 'Punti e premi (coach)', pagine: ['/punti'], per: ['coach'],
    passi: [
      ['Premi da confermare', 'Quando l\'atleta usa il premio, tocca "Segna usato".'],
      ['Quanti punti si guadagnano', 'Punti per presenza, risultati, gara, miglioramento e soglia per un premio. Poi "Salva punti".'],
      ['Aggiungi i premi di esempio', '4 premi piccoli e 2 grandi già pronti.'],
      ['Piccolo / Grande', 'Il premio grande esce solo dopo 6 premi piccoli.'],
      ['Raro / Normale / Comune', 'Quanto spesso esce un premio piccolo.'],
      ['Attiva / Disattiva · Elimina', 'Sospende o toglie un premio.'],
      ['+ Aggiungi premio', 'Scrivi un premio tuo e scegli il tipo.'],
    ],
  },

  // ---------- Coach: Risultati, Presenze, Impostazioni ----------
  {
    id: 'risultati', titolo: 'Risultati (coach)', pagine: ['/risultati'], per: ['coach'],
    passi: [
      ['Data dell\'allenamento', 'Il giorno di cui scrivere i tempi.'],
      ['Inserisci i risultati di oggi', 'Tutto l\'allenamento in una volta: fotografa il foglio (anche più foto) oppure scrivi. Il lavoro (8x100 sl) e sotto gli atleti con i tempi (Rossi 1\'05 1\'06), oppure l\'atleta e sotto i suoi lavori. Un trattino salta una ripetizione. Controlla e salva; quello che manca lo aggiungi dopo.'],
      ['Atleta', 'Per vedere o correggere i tempi di uno solo. Se hai segnato le presenze di quel giorno compaiono solo i presenti (senza presenze segnate si vedono tutti).'],
      ['Passaggio 1, 2…', 'Un tempo per ogni ripetizione (5810 = 58"10; 1.20 = 1\'20"). Con stili diversi ogni casella dice il suo stile. Nelle serie a giri i tempi vanno giro per giro.'],
      ['Tempo medio', 'Se un atleta non ricorda i singoli passaggi: "Non ricordo tutti i tempi: scrivo la media". Conta come un tempo normale.'],
      ['Salva risultati', 'Gli atleti li vedono subito; poi passa all\'atleta successivo.'],
    ],
  },
  {
    id: 'cronometro', titolo: 'Cronometro (coach)', pagine: ['/cronometro'], per: ['coach'],
    passi: [
      ['Per atleta', 'Metti gli atleti nell\'ordine di partenza trascinandoli dalle righette, poi "OK, vai al cronometro".'],
      ['Un tocco parte, uno arriva', 'Tocca l\'atleta quando parte e di nuovo quando arriva. Il tocco dopo fa partire la ripetizione successiva.'],
      ['Con ripartenze', 'L\'altro modo: atleti in corsia, un VIA e un solo tocco all\'arrivo. Le voci qui sotto spiegano questo.'],
      ['Chi nuota dove', 'Scegli la corsia e tocca i nomi nell\'ordine in cui partono. L\'app se lo ricorda per la volta dopo.'],
      ['Distacco', 'Quanti secondi passano tra un atleta e l\'altro della stessa corsia: il tempo di ognuno parte dalla sua partenza.'],
      ['Ripartenze', 'Le prende dal lavoro. Per una corsia più lenta o più veloce scrivi la sua. Senza ripartenza dai il via a ogni ripetizione.'],
      ['VIA e un tocco all\'arrivo', 'Dopo il via tocca ogni atleta quando arriva: la partenza dopo la calcola l\'app da sola.'],
      ['Tasto giallo', 'L\'atleta ha superato la sua ripartenza. Toccalo all\'arrivo, e poi un\'altra volta quando riparte.'],
      ['+10" recupero · Ferma le ripartenze', 'Sposta le prossime partenze della corsia, oppure le ferma finché non dai un nuovo via.'],
      ['⋯ sull\'atleta', 'Correggi un tempo, aggiungi un arrivo perso, salta una ripetizione o fai uscire l\'atleta dal lavoro.'],
      ['Annulla', 'Toglie l\'ultimo tocco, anche il via dato per sbaglio.'],
      ['Salvataggio', 'I tempi si salvano da soli quando un atleta finisce il lavoro (per atleta: anche quando chiudi il cronometro). Senza rete restano sul telefono: riapri il cronometro quando torna.'],
    ],
  },
  {
    id: 'presenze', titolo: 'Presenze (coach)', pagine: ['/presenze'], per: ['coach'],
    passi: [
      ['Giorno / Settimana', 'Giorno: un atleta per riga, giorno dalla striscia in alto. Settimana: la tabella da lunedì a venerdì (P presente · A assente · G giustificato); tocca una casella e scegli sotto.'],
      ['Tutti presenti', 'Segna presenti tutti quelli non ancora segnati; poi cambi solo chi manca.'],
      ['Presente / Assente / Giustificato', 'Un tocco per atleta. "Giustificato" (giallo) per malattia, scuola, festività: non toglie punti.'],
      ['Si salva da solo', 'Le presenze contano per i punti e per il riepilogo.'],
    ],
  },
  {
    id: 'lavori', titolo: 'Tipi di lavoro (coach)', pagine: ['/lavori'], per: ['coach'],
    intro: 'Non tutti usano le stesse sigle: qui scegli i lavori della tua squadra e ne aggiungi di tuoi.',
    passi: [
      ['Spunta', 'Lavoro acceso: compare quando prepari l\'allenamento e quando gli atleti scrivono i tempi. Senza spunta sparisce dai menu; gli allenamenti già fatti restano come sono.'],
      ['+ Nuovo tipo di lavoro', 'Scrivi la sigla (es. A1) e che lavoro è.'],
      ['Quanto stanca?', 'Confrontalo con quelli che conosci: "Come B1", "Tra A2 e B1"… L\'app ne ricava la difficoltà e il tipo di fatica (puoi cambiarlo).'],
      ['Esempio sotto', 'Quanto varrebbe un allenamento di 4 km tutto di quel lavoro, per capire se l\'hai messo giusto.'],
      ['Modifica · Elimina', 'Solo per i lavori aggiunti dalla squadra. Se vuoi solo non vederlo più, basta togliere la spunta.'],
    ],
  },
  {
    id: 'impostazioni', titolo: 'Impostazioni della squadra (coach)', pagine: ['/impostazioni'], per: ['coach'],
    passi: [
      ['Cosa vede la squadra', 'Gli interruttori di atleti e genitori: nelle squadre nuove sono accese solo le funzioni essenziali, le altre le accendi tu. Ciò che l\'amministratore ha bloccato resta spento.'],
      ['Cerca', 'Scrivi almeno 2 lettere del nome o del cognome, oppure l\'email esatta.'],
      ['Aggiungi', 'Mette la persona in squadra (riceve una notifica).'],
      ['Invia richiesta', 'Per un account admin: entra solo se accetta.'],
      ['Togli', 'Toglie la persona dalla squadra, dopo una conferma. Per un atleta, al primo coach chiede anche se cancellare per sempre tempi, gare, presenze e punti.'],
    ],
  },

  // ---------- Notifiche, Profilo, Video ----------
  {
    id: 'notifiche', titolo: 'Notifiche', pagine: ['/notifiche'], per: TUTTI,
    passi: [
      ['Una notifica', 'Toccala per andare alla pagina giusta (gara, progressi, profilo…).'],
      ['Bordo blu', 'Notifica ancora da leggere.'],
      ['Cancella tutte', 'Svuota l\'elenco (ti chiede conferma).'],
    ],
  },
  {
    id: 'profilo', titolo: 'Profilo', pagine: ['/profilo'], per: TUTTI,
    passi: [
      ['Squadra', 'Scrivi il nome della squadra (te lo dà il coach) per chiedere di entrare: compare "Il coach ha ricevuto la tua richiesta", con "Ho capito" o "Annulla richiesta". Il coach qui rinomina la sua squadra.'],
      ['Chi sono i tuoi figli? (genitore)', 'Scegli tuo figlio e "Chiedi di collegarmi"; aspetta che approvi. "Scollega" per smettere.'],
      ['Genitori (atleta)', 'Chi chiede di seguirti: "Approva" o "Rifiuta"; "Scollega" per toglierlo.'],
      ['Account', '"Cambia" accanto a Nome o Password (la barra dice se la password è sicura). Categoria nelle gare: maschile o femminile, per calcolare la categoria FIN.'],
      ['Allenamento', 'Lavoro e stile già scelti quando registri i tempi, e la distanza preferita in gara (già scelta quando inserisci una gara).'],
      ['In vasca', 'Schermo sempre acceso e vibrazione durante la modalità vasca.'],
      ['Notifiche', 'Interruttore per ricevere le notifiche su questo telefono. "Silenzia" per 1 ora, 8 ore, 1 giorno, 1 settimana o sempre: restano nella campanella ma il telefono non suona. "Riattiva" per riaverle.'],
      ['Aspetto', 'Tema chiaro o scuro e testo più grande.'],
      ['Privacy', 'Decidi se la squadra (compagni e loro genitori) vede i tuoi tempi di gara. Se usi «Com\'è andata?», qui ritiri il consenso.'],
      ['Aiuto', 'Guida all\'app, Segnala un problema, Informativa privacy.'],
      ['Esci', 'Esce dall\'account su questo telefono.'],
      ['Elimina il mio account', 'Chiude l\'account (scrivi ELIMINA per confermare). Per 30 giorni solo l\'amministratore può recuperarlo, poi si cancella per sempre con tutti i dati.'],
      ['Vedi l\'app come (admin e coach)', 'L\'admin guarda l\'app come coach, atleta o genitore; il coach come atleta. "Torna admin" o "Torna coach" dalla barra gialla. Cambia solo cosa si vede: i dati restano i tuoi, quindi i tempi scritti in questa vista finiscono sul tuo account.'],
    ],
  },
  {
    id: 'video', titolo: 'Video', pagine: ['/video'], per: TUTTI,
    passi: [['Attualmente non in funzione', 'Per ora non si possono caricare né guardare video: la sezione arriverà più avanti.']],
  },
  {
    id: 'analisi-video', titolo: 'Analisi video (in prova)', pagine: ['/analisi-video'], per: ['coach', 'admin'],
    passi: [
      ['È in prova', 'La vedono solo le squadre abilitate. Controlla sempre i numeri con il cronometro.'],
      ['Scegli un video', 'Dal telefono o dal PC. Il video resta sul dispositivo: non va su nessun server e non viene salvato. Quando chiudi, viene tolto insieme all’analisi.'],
      ['Analizza', 'Metti in pausa dove vuoi iniziare e premi Analizza: scegli camera (ferma o in movimento), stile e quanto analizzare, poi tocca il nuotatore. L’app lo segue anche se altri lo superano (resta nella sua corsia).'],
      ['Scala in metri', 'Con camera ferma: tocca i cambi di colore della corsia (5 m, 15 m…) su tutte e due le file di galleggianti (minimo 3 punti, meglio 6). Con camera in movimento la scala la cerco anche da sola dai cambi di colore; se la corsia è di un solo colore, impostala tu.'],
      ['Riquadri in basso a destra', 'Velocità istantanea (grande) e media, in m/s; in delfino e rana anche la media dell’ultimo ciclo. Sopra: subacquea o superficie. La barretta colorata dice quanto fidarsi: verde alta, arancione media, rossa bassa. "—" = numero non affidabile, mai inventato.'],
      ['Punti dubbi', 'A fine analisi Risultati elenca i tratti in cui il nuotatore si è perso o la misura è incerta: Correggi, tocca il nuotatore giusto e l’app rifà quel pezzo.'],
      ['Controllo e video', 'Risultati mostra distanza e tempo misurati: confrontali con un tratto noto e il cronometro. Scarica video con i dati crea il video con i riquadri sul tuo dispositivo (dura quanto il tratto). Screenshot: sul PC si scarica, sul telefono scegli Salva immagine.'],
    ],
  },

  // ---------- Admin ----------
  {
    id: 'admin', titolo: 'Pannello di controllo (admin)', pagine: ['/admin'], per: ['admin'],
    intro: 'Solo l\'amministratore lo vede: nessun altro può entrarci.',
    passi: [
      ['Dashboard', 'Numeri dell\'app: nuovi utenti, accessi, coach in attesa, segnalazioni.'],
      ['Squadre', 'Le squadre con coach e atleti; "Crea squadra" con nome (e coach facoltativo); in una squadra senza coach "Mostra il codice" dà il codice titolare da mandare all\'allenatore (vale una volta sola); permessi della squadra a interruttori.'],
      ['Dentro una società', 'Con "Apri società" hai il suo menu: gruppi e piano, utenti, calendario, messaggi e assistenza.'],
      ['Convocazioni, iscrizioni e funzioni', 'Dentro una società: convochi gli atleti a una gara e vedi i Sì e i No; accendi il modulo d\'iscrizione e importi da Excel; accendi o spegni le funzioni per tutti i suoi gruppi.'],
      ['Modelli email', 'I testi delle email, con le variabili come {{nome}} e l\'anteprima a fianco. Si sceglie dal menu a tendina e si invia come notifica nell\'app, con quanti l\'hanno letta.'],
      ['Assistenza', 'Una bacheca con quello che scrivono gli utenti, società a sinistra. Trascina una scheda da una colonna all\'altra (o aprila): "Visto" e "Risolto" avvisano chi ha scritto. Se il problema c\'è ancora, torna in cima come urgente. Sotto ci sono gli "Errori dell\'app" arrivati da soli.'],
      ['Squadra › Lavori', 'I tipi di lavoro della squadra con la spunta e "+ Aggiungi lavoro nuovo": solo per quella squadra o nell\'elenco generale.'],
      ['Cosa fare?', 'Per le persone selezionate: Cambia ruolo, Sposta in un\'altra squadra, Togli dalla squadra.'],
      ['Utenti di una società', 'In Società e gruppi premi "Apri società", poi Utenti. "Entra ›" apre l\'app come quella persona (link monouso, da aprire in una finestra privata). Ogni accesso resta nel Registro accessi (Impostazioni, Sicurezza e backup).'],
      ['Account eliminati', 'Chi ha chiuso il proprio account: "Ripristina" se è stato uno sbaglio, "Cancella ora" per toglierlo subito. Dopo 30 giorni si cancellano da soli.'],
      ['Coach da approvare', 'Dal 12/10 i coach entrano subito con la loro squadra; qui restano solo eventuali richieste vecchie: "Approva" o "Rifiuta".'],
      ['Funzioni dell\'app', 'Accendi o spegni sezioni e notifiche per tutti.'],
      ['Invia avviso', 'Un messaggio a tutti, a un ruolo o a una squadra: arriva nella campanella.'],
      ['Scarica una copia dei dati', 'Backup dei dati in un file.'],
      ['Torna all\'app', 'Esce dal Pannello.'],
    ],
  },
]

// Guida completa per un ruolo (l'admin vede tutto)
export const guidaPer = (ruolo) => GUIDA.filter((s) => ruolo === 'admin' || s.per.includes(ruolo))

// L'admin in queste pagine vede la versione del coach (le altre le vede da atleta)
const ADMIN_COME_COACH = ['/squadra', '/presenze', '/impostazioni', '/risultati', '/cronometro', '/lavori']

// Schede della pagina in cui sei, per il tuo ruolo; se la pagina non ne ha, la scheda del menu
export function guidaPagina(percorso, ruolo) {
  const chi = ruolo === 'admin' && ADMIN_COME_COACH.includes(percorso) ? 'coach' : ruolo
  const qui = GUIDA.filter((s) => s.pagine.includes(percorso) && s.per.includes(chi))
  return qui.length ? qui : GUIDA.filter((s) => s.id === 'menu')
}
