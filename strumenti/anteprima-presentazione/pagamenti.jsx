// Anteprima della schermata "Piani" con i pagamenti accesi (link di prova di Stripe: nessun soldo vero): http://localhost:5176/pagamenti.html
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import '../../src/index.css'
import PianiSwimline from '../../src/components/PianiSwimline'
import SchermataPubblica from '../../src/components/SchermataPubblica'

const PROVA = {
  base: 'https://buy.stripe.com/test_00w5kD8ElcqzaX00YifUQ05',
  intermedio: 'https://buy.stripe.com/test_14AaEX1bTcqz9SW9uOfUQ06',
}
createRoot(document.getElementById('root')).render(
  <MemoryRouter>
    <SchermataPubblica titolo="I piani" sotto="Si parte gratis. L'Avanzato ha tutto, senza limiti." larghezza="max-w-6xl">
      <PianiSwimline scegli={() => {}} pagamenti={PROVA} />
    </SchermataPubblica>
  </MemoryRouter>,
)
