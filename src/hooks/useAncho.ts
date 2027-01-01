import { useEffect, useState } from 'react';

/** Whether two panels fit side by side: the same breakpoint as Tailwind's `lg`. */
export function useAncho(consulta = '(min-width: 1024px)'): boolean {
  const [ancho, setAncho] = useState(() => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(consulta).matches);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const medida = window.matchMedia(consulta), cambiar = () => setAncho(medida.matches);
    cambiar(); medida.addEventListener?.('change', cambiar);
    return () => medida.removeEventListener?.('change', cambiar);
  }, [consulta]);
  return ancho;
}
