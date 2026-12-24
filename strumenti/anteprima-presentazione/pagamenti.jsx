// Anteprima della schermata "Piani" con i pagamenti accesi (link di prova di Stripe: nessun soldo vero): http://localhost:5176/pagamenti.html
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import '../../src/index.css'
import PianiSwimline from '../../src/components/PianiSwimline'
import SchermataPubblica from '../../src/components/SchermataPubblica'
import { CONSULENZA, PIU_CALL } from '../../src/lib/presentazione'

const PROVA = {
  base: 'https://buy.stripe.com/test_00w5kD8ElcqzaX00YifUQ05',
  intermedio: 'https://buy.stripe.com/test_14AaEX1bTcqz9SW9uOfUQ06',
}
const PROVA_ORE = {
  1: 'https://buy.stripe.com/test_dRmbJ1cUBbmvd586iCfUQ00',
  2: 'https://buy.stripe.com/test_dRm9AT1bT1LV3uy5eyfUQ01',
  3: 'https://buy.stripe.com/test_aFacN54o51LV5CGbCWfUQ02',
  4: 'https://buy.stripe.com/test_7sYcN59IpeyHghkfTcfUQ03',
}

createRoot(document.getElementById('root')).render(
  <MemoryRouter>
    <SchermataPubblica titolo="I piani" sotto="Si parte gratis. L'Avanzato ha tutto, senza limiti." larghezza="max-w-6xl">
      <PianiSwimline scegli={() => {}} pagamenti={PROVA}
        consulenza={CONSULENZA.map((c) => ({ ...c, link: PROVA_ORE[c.ore] }))}
        piuCall={PIU_CALL.map((c) => ({ ...c, link: PROVA_ORE[c.call] }))} />
    </SchermataPubblica>
  </MemoryRouter>,
)
