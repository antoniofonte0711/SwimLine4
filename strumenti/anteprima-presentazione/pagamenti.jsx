// Anteprima della schermata "Piani" con i pagamenti accesi (Stripe di prova: nessun soldo vero): http://localhost:5176/pagamenti.html
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import '../../src/index.css'
import PianiSwimline from '../../src/components/PianiSwimline'
import SchermataPubblica from '../../src/components/SchermataPubblica'

createRoot(document.getElementById('root')).render(
  <MemoryRouter>
    <SchermataPubblica titolo="I piani" sotto="Si parte gratis. L'Avanzato ha tutto, senza limiti." larghezza="max-w-6xl">
      <PianiSwimline scegli={() => {}} />
    </SchermataPubblica>
  </MemoryRouter>,
)
