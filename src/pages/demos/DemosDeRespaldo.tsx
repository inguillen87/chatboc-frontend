import React from 'react';
import { ArrowRight, RefreshCw } from 'lucide-react';
import { DEMOS, RUTAS_DEMO } from '@/demoLinks';
import { TARJETA } from './OtrasDemos';

/**
 * Shown in place of the guided demo when its catalogue cannot be loaded: nobody who pressed «Ver demo»
 * should land on an error and nothing else. These four demos run in the browser, with example data.
 */
export default function DemosDeRespaldo({ onRetry, retrying = false }: { onRetry: () => void; retrying?: boolean }) {
  return <section aria-labelledby="demos-respaldo-titulo" className="rounded-2xl border border-border bg-card p-5 text-left">
    <h2 id="demos-respaldo-titulo" className="text-lg font-semibold text-foreground">La demo guiada no está disponible en este momento</h2>
    <p className="mt-1 text-sm leading-6 text-muted-foreground">No es un problema tuyo. Mientras tanto podés probar estas demos, que funcionan ahora mismo con datos de ejemplo:</p>
    <ul className="mt-4 grid gap-3 sm:grid-cols-2">{RUTAS_DEMO.map((ruta) => { const { nombre, icono: Icono, color } = TARJETA[ruta]; return <li key={ruta}>
      <a href={ruta} className="group flex h-full min-h-20 items-center gap-3 rounded-xl border border-border bg-background p-4 transition-colors hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none">
        <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl text-[#0B1B3A] ${color}`}><Icono className="h-6 w-6" aria-hidden="true" /></span>
        <span className="min-w-0 flex-1"><b className="flex items-center gap-1 text-base text-foreground">{nombre}<ArrowRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" aria-hidden="true" /></b>
          <span className="block text-sm text-muted-foreground">{DEMOS[ruta].texto}</span></span></a></li>; })}</ul>
    <button type="button" onClick={onRetry} disabled={retrying}
      className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm font-semibold text-foreground hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60">
      <RefreshCw className={`h-4 w-4 ${retrying ? 'animate-spin motion-reduce:animate-none' : ''}`} aria-hidden="true" />{retrying ? 'Probando de nuevo…' : 'Probar de nuevo la demo guiada'}</button>
    <p className="sr-only" role="status">{retrying ? 'Probando de nuevo la demo guiada.' : ''}</p>
  </section>;
}
