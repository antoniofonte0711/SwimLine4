// Anteprima della schermata "Piani" con i pagamenti accesi (link finti): http://localhost:5176/pagamenti.html
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import '../../src/index.css'
import PianiSwimline from '../../src/components/PianiSwimline'
import SchermataPubblica from '../../src/components/SchermataPubblica'
import { CONSULENZA } from '../../src/lib/presentazione'

createRoot(document.getElementById('root')).render(
  <MemoryRouter>
    <SchermataPubblica titolo="I piani" sotto="Si parte gratis. L'Avanzato ha tutto, senza limiti." larghezza="max-w-6xl">
      <PianiSwimline scegli={() => {}} pagamenti={{ base: '#base', intermedio: '#intermedio', consulenza: '#consulenza' }}
        consulenza={{ ...CONSULENZA, prezzo: CONSULENZA.prezzo || 'Prezzo da decidere' }} />
    </SchermataPubblica>
  </MemoryRouter>,
)
