import { CONTATTO, LINK_POLICY, TITOLARE } from '../lib/privacy'

const DA_INDICARE = '[da indicare]'

function Paragrafo({ titolo, children }) {
  return (
    <section className="mb-5">
      <h2 className="font-display text-lg font-extrabold text-abisso mb-1.5">{titolo}</h2>
      <div className="text-[15px] text-slate-600 space-y-2 leading-relaxed">{children}</div>
    </section>
  )
}

// Il testo dell'informativa: pagina Privacy, registrazione e primo accesso mostrano lo stesso
export default function TestoPrivacy() {
  return (
    <>
      <Paragrafo titolo="Chi è il titolare">
        <p>Titolare del trattamento: <b>{TITOLARE || DA_INDICARE}</b>. Contatto: {CONTATTO
          ? <a href={`mailto:${CONTATTO}`} className="inline-block py-1 font-bold text-blue-600 underline break-all">{CONTATTO}</a>
          : <b>{DA_INDICARE}</b>}.</p>
        <p>Puoi scriverci anche dall'app: Profilo › Aiuto › Segnala un problema.</p>
      </Paragrafo>

      <Paragrafo titolo="Quali dati raccogliamo">
        <p>Nome, cognome, data di nascita, email e ruolo (atleta, genitore o coach); la squadra di cui fai parte.</p>
        <p>Per gli atleti, se lo indichi: se gareggi nelle gare maschili o femminili (serve solo a calcolare la categoria FIN).</p>
        <p>Per gli atleti: tempi di allenamento e di gara, allenamenti fuori piano che proponi al coach, presenze, punti e premi, eventuali documenti caricati dal coach (tesserino e certificato medico: il certificato è un dato sulla salute, lo vedete solo tu, i coach della tua squadra e l'amministratore; il responsabile della tua società vede solo la data di scadenza).</p>
        <p>Solo se la tua squadra usa «Com'è andata?» e solo con un consenso a parte: quanta fatica hai fatto, come hai dormito e se hai dolori. Sono dati sulla salute: li vedete solo tu, i coach della tua squadra e l'amministratore, mai compagni e genitori.</p>
        <p>Tempi, serie, corsia e posto in classifica delle gare possono arrivare anche dai risultati pubblicati online (nuoto.ficr.it, Federazione Italiana Nuoto e UISP): l'app li cerca e li abbina alle tue gare.</p>
        <p>Per chi è della società ma non ha un account, l'app può conservare cognome, nome e tempi presi dai risultati UISP pubblici: li vede solo il coach (e l'amministratore). Per farli cancellare scrivi al contatto qui sopra.</p>
        <p>I messaggi che coach e responsabile della società mandano alle squadre, con chi li ha scritti e quando.</p>
        <p>Le notifiche dell'app e, se le attivi, l'indirizzo tecnico del telefono per le notifiche push.</p>
        <p>Quanto tempo l'app resta aperta ogni giorno (solo i minuti totali, non le pagine che guardi). Lo vede l'amministratore per capire se l'app viene usata e come migliorarla.</p>
      </Paragrafo>

      <Paragrafo titolo="Perché li usiamo">
        <p>Solo per far funzionare l'app della squadra: allenamenti, risultati, presenze, gare, progressi e comunicazioni tra coach, atleti e genitori. Non vendiamo i dati e non li usiamo per pubblicità.</p>
        <p>La base giuridica è il servizio che chiedi registrandoti e, per i minori di 14 anni, il consenso di un genitore.</p>
        <p>Per «Com'è andata?» la base è il consenso esplicito: lo dà l'atleta dai 14 anni, un genitore collegato se ne ha meno. Dire di no non cambia niente nel resto dell'app.</p>
      </Paragrafo>

      <Paragrafo titolo="Chi li vede">
        <p><b>I coach della tua squadra</b> vedono i dati dei loro atleti: tempi, gare, presenze, data di nascita e documenti.</p>
        <p><b>Il responsabile della tua società</b> vede chi è in ogni squadra, le presenze e la data di scadenza del certificato medico, per avvisarti quando va rinnovato. Non vede il file del certificato, i tempi né «Com'è andata?».</p>
        <p><b>I genitori</b> vedono presenze, riscaldamenti di gara e tutte le gare del figlio solo dopo che l'atleta ha approvato la richiesta. Il programma di allenamento lo vedono solo se il coach lo permette, senza i tempi.</p>
        <p><b>La tua squadra</b> (compagni e loro genitori) vede il tuo nome e la tua categoria FIN (es. Ragazzi), mai la data o l'anno di nascita: quelli li vede solo il coach. Vede anche i tuoi risultati di gara, a meno che tu non li nasconda (Profilo › Privacy). I tempi di allenamento li vedete solo tu, i coach e l'amministratore.</p>
        <p><b>L'amministratore dell'app</b> può accedere ai dati per assistenza e sicurezza; ogni accesso a un altro account resta registrato.</p>
      </Paragrafo>

      <Paragrafo titolo="Servizi che usiamo">
        <p>Per far funzionare l'app alcuni dati passano da questi servizi, ognuno solo per la sua parte:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li><b>Supabase</b>: conserva i dati e gestisce gli accessi.</li>
          <li><b>Cloudflare</b> (e Vercel, al vecchio indirizzo): consegna le pagine dell'app.</li>
          <li><b>Brevo</b>: spedisce le email dell'app, per esempio per cambiare la password.</li>
          <li><b>Apple, Google, Mozilla o Microsoft</b>, secondo il telefono: recapitano le notifiche, se le attivi.</li>
          <li><b>Google Fonts</b>: fornisce i caratteri di scrittura; riceve l'indirizzo internet del tuo apparecchio.</li>
          <li><b>Google Drive</b>: l'amministratore vi tiene un elenco privato degli iscritti (email, nome, cognome, età, ruolo e ultimo accesso).</li>
          <li><b>Google Fogli</b>: solo se la tua squadra tiene lì il registro delle presenze (cognome, nome, anno di nascita e presenze).</li>
        </ul>
        <p>Alcune di queste aziende hanno sede fuori dall'Unione Europea.</p>
      </Paragrafo>

      <Paragrafo titolo="Dove sono e per quanto">
        <p>I dati stanno su server nell'Unione Europea (Supabase, Irlanda); l'app è servita da Cloudflare (e da Vercel al vecchio indirizzo, finché resta attivo). Restano finché l'account è attivo.</p>
        <p>Ogni notte si fa una copia di sicurezza dei dati, nello stesso posto; si tengono le ultime 14, quindi un dato cancellato può restare nelle copie ancora per 14 giorni.</p>
        <p>Le risposte a «Com'è andata?» si tengono 12 mesi. Il consenso si ritira quando vuoi (Profilo › Privacy, oppure Profilo › I miei figli per il genitore): le risposte si cancellano subito. Si cancellano anche se cambi squadra.</p>
        <p>Quando accetti questa informativa l'app conserva la versione e la data, e per chi ha meno di 14 anni che ha accettato un genitore. Se il testo cambia te lo chiede di nuovo.</p>
        <p>Se l'app va in errore sul tuo telefono, l'amministratore riceve il messaggio d'errore con la pagina, il tipo di telefono e il tuo account, per sistemarlo; si tiene 60 giorni.</p>
        <p>Quando scegli una password, l'app controlla che non compaia negli elenchi pubblici di password rubate (haveibeenpwned.com): viene inviato solo un frammento cifrato di 5 caratteri, mai la password.</p>
        <p>Atleti e genitori possono eliminare l'account da Profilo › Elimina il mio account: l'account si chiude subito (nessuno lo vede più e non si può entrare) e resta recuperabile dall'amministratore per 30 giorni, nel caso sia stato uno sbaglio (per esempio di un ragazzo). Dopo 30 giorni si cancellano per sempre profilo, tempi, gare, presenze, punti e documenti caricati (certificato, tesserini). Per un account coach scrivi all'amministratore.</p>
        <p>Se scrivi una segnalazione (Profilo › Aiuto › Segnala un problema) la legge solo l'amministratore.</p>
      </Paragrafo>

      <Paragrafo titolo="Modulo d’iscrizione e inviti">
        <p>Chi compila il modulo d’iscrizione di una società manda nome, cognome, data di nascita, email, telefono, nome del genitore e note. Li vedono il capo della società e l’amministratore, e si cancellano quando la richiesta viene accettata o scartata. Se la società importa l’elenco dei suoi atleti, teniamo nome ed email finché restano in lista.</p>
      </Paragrafo>

      <Paragrafo titolo="Minori di 14 anni">
        <p>Per un atleta che non ha ancora 14 anni, la registrazione la fa o la autorizza un genitore (o chi ne fa le veci), che dà il consenso al posto suo.</p>
      </Paragrafo>

      <Paragrafo titolo="I tuoi diritti">
        <p>Una copia dei tuoi dati la scarichi da solo quando vuoi: Profilo › I miei dati › Scarica. Puoi anche chiedere di vederli, correggerli, cancellarli o riceverne una copia, e opporti al loro uso, scrivendo al contatto qui sopra. Puoi anche rivolgerti al Garante per la protezione dei dati personali (garanteprivacy.it).</p>
      </Paragrafo>

      {LINK_POLICY && (
        <Paragrafo titolo="Policy completa">
          <p><a href={LINK_POLICY} target="_blank" rel="noreferrer" className="inline-block py-1 font-bold text-blue-600 underline">Leggi la privacy policy ufficiale</a></p>
        </Paragrafo>
      )}
    </>
  )
}
