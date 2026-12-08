// Logo di SwimLine4 (dicembre 2026, scelto da Antonio): vasca vista da sott'acqua, scritta SWIMLINE4 e il 4 sul fondo.
// Marchio: l'icona quadrata dell'app (public/icons). LogoCompleto: la striscia larga con la vasca e la scritta. Scritta: SWIMLINE4 disegnata.

export function Marchio({ className = 'w-10 h-10', etichetta }) {
  return (
    <img src="/icons/icon-192.png" width="192" height="192" alt={etichetta || ''} aria-hidden={etichetta ? undefined : 'true'}
      className={`${className} rounded-[22%] shrink-0 object-cover`} />
  )
}

export function LogoCompleto({ className = 'w-full max-w-[340px]' }) {
  return (
    <img src="/logo/swimline4-striscia.jpg" width="1200" height="390" alt="SwimLine4"
      className={`${className} h-auto rounded-[20px] shadow-[0_18px_48px_rgba(4,26,77,0.45)]`} />
  )
}

// La scritta SWIMLINE4 disegnata (bianca e azzurra): sui fondi chiari va dentro una pillola blu notte, altrimenti non si legge.
// Il nome resta "SwimLine4" in testo per lettori di schermo e motori di ricerca (alt).
export function Scritta({ className = 'h-6', fondo = false }) {
  const img = <img src="/logo/swimline4-scritta.png" width="640" height="161" alt="SwimLine4" className={`${className} w-auto shrink-0`} />
  return fondo ? <span className="inline-flex items-center rounded-full bg-abisso px-2.5 py-1 shrink-0">{img}</span> : img
}
