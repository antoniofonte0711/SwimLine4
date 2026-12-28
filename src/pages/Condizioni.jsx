import SchermataPubblica from '../components/SchermataPubblica'
import { CONTATTO, TITOLARE } from '../lib/privacy'
import { PIANI, IN_VENDITA } from '../lib/presentazione'
import { CONDIZIONI, GIORNI_RIMBORSO } from '../../supabase/functions/compra/checkout'

// Condizioni di vendita dei piani. Se cambia il testo cambia anche la data CONDIZIONI in supabase/functions/compra/checkout.js:
// resta scritta in ogni acquisto.
function Punto({ titolo, children }) {
  return (
    <section className="mb-5">
      <h2 className="mb-1.5 font-display text-lg font-extrabold">{titolo}</h2>
      <div className="space-y-2 text-[15px] leading-relaxed text-slate-600">{children}</div>
    </section>
  )
}

export default function Condizioni() {
  const email = <a href={`mailto:${CONTATTO}`} className="inline-block break-all py-1 font-bold text-blue-700 underline">{CONTATTO}</a>
  return (
    <SchermataPubblica titolo="Condizioni di vendita" sotto={`Aggiornate il ${new Date(CONDIZIONI + 'T12:00:00').toLocaleDateString('it-IT')}`}>
      <article className="rounded-card bg-white p-6 shadow-card">
        <Punto titolo="Chi vende"><p>{TITOLARE}, SwimLine4. Contatto: {email}</p></Punto>
        <Punto titolo="Cosa compri">
          <p>Un abbonamento annuale all'app SwimLine4. Cosa comprende ogni piano è scritto nella pagina dei piani.</p>
          <ul className="list-disc pl-5">{PIANI.filter((p) => IN_VENDITA.includes(p.id)).map((p) => <li key={p.id}>{p.nome}: {p.prezzo} all'anno</li>)}</ul>
        </Punto>
        <Punto titolo="Quando si attiva"><p>Appena Stripe ci conferma il pagamento. Con alcuni metodi, come il bonifico, può servire qualche giorno.</p></Punto>
        <Punto titolo="Rinnovo e disdetta">
          <p>L'abbonamento si rinnova ogni anno allo stesso prezzo. Puoi disdire quando vuoi da Profilo › Il tuo piano › Disdici il rinnovo: il piano resta attivo fino alla fine dell'anno già pagato e poi non paghi più.</p>
        </Punto>
        <Punto titolo={`Recesso e rimborso entro ${GIORNI_RIMBORSO} giorni`}>
          <p>Entro {GIORNI_RIMBORSO} giorni dal pagamento puoi recedere dal contratto senza dire perché e riavere tutto l'importo. Premi Profilo › Il tuo piano › Recedi e chiedi il rimborso, oppure scrivi a {email}</p>
          <p>I soldi tornano sul metodo con cui hai pagato, entro {GIORNI_RIMBORSO} giorni dalla richiesta. La banca può impiegare qualche giorno in più a mostrarli.</p>
          <p>Dopo il rimborso il piano smette di funzionare. La squadra e i suoi dati restano, con le funzioni del piano Free.</p>
        </Punto>
        <Punto titolo="Pagamento"><p>Si paga sulla pagina di Stripe. SwimLine4 non vede e non conserva i dati della carta.</p></Punto>
        <Punto titolo="Se qualcosa non va"><p>Scrivi a {email} Restano validi i diritti che la legge riconosce ai consumatori.</p></Punto>
      </article>
    </SchermataPubblica>
  )
}
