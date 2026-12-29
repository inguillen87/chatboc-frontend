import React, { useEffect } from 'react';

/** The pages a neighbour opens carry no platform bar or footer: this is what stays at the bottom. */
export default function PieVecino({ privacidad = 'Política de privacidad', hechoCon = 'Funciona con Chatboc', className = '' }:
  { privacidad?: string; hechoCon?: string; className?: string }) {
  return <footer className={`flex flex-wrap items-center justify-center gap-x-4 gap-y-1 px-14 pb-16 text-center text-xs text-slate-600 dark:text-slate-300 ${className}`}>
    <a href="/privacidad" className="inline-flex min-h-11 items-center underline underline-offset-4">{privacidad}</a>
    <span>{hechoCon}</span>
  </footer>;
}

/** The browser tab is named after the community (and what the page is), not after the platform. */
export function useTituloDeComunidad(comunidad: string | null | undefined, seccion?: string) {
  useEffect(() => {
    if (!comunidad) return;
    const anterior = document.title;
    document.title = seccion ? `${seccion} · ${comunidad}` : comunidad;
    return () => { document.title = anterior; };
  }, [comunidad, seccion]);
}
