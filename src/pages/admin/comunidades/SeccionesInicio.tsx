import React, { useEffect, useId, useRef, useState } from 'react';
import { type LucideIcon } from 'lucide-react';
import { movimientoReducidoAhora } from '@/hooks/movimientoDelSitio';

export interface SeccionInicio { id: string; titulo: string; icono: LucideIcon; tono: string; contenido: React.ReactNode }
const ANGOSTO = '(max-width: 767px)';
const esAngosto = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(ANGOSTO).matches;

/**
 * The reports of the home screen. On a computer they are all there, one under the other. On a phone that was
 * ten screens of scrolling: there they are big buttons, and each report is fetched only when it is opened.
 */
export default function SeccionesInicio({ secciones }: { secciones: SeccionInicio[] }) {
  const id = useId(), panel = useRef<HTMLDivElement>(null);
  const [angosto, setAngosto] = useState(esAngosto);
  const [abierta, setAbierta] = useState<string | null>(null);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const medio = window.matchMedia(ANGOSTO), mirar = () => setAngosto(medio.matches);
    medio.addEventListener?.('change', mirar);
    return () => medio.removeEventListener?.('change', mirar);
  }, []);
  useEffect(() => {
    if (!abierta || !panel.current) return;
    const quieto = movimientoReducidoAhora();
    panel.current.scrollIntoView?.({ block: 'nearest', behavior: quieto ? 'auto' : 'smooth' });
  }, [abierta]);

  if (!angosto) return <>{secciones.map((seccion) => <React.Fragment key={seccion.id}>{seccion.contenido}</React.Fragment>)}</>;
  const actual = secciones.find((seccion) => seccion.id === abierta);
  return <section aria-labelledby={`${id}-t`} className="mt-8">
    <h2 id={`${id}-t`} className="text-lg font-semibold">Más para mirar</h2>
    <ul className="mt-3 grid grid-cols-3 gap-2">{secciones.map(({ id: clave, titulo, icono: Icono, tono }) => { const activa = clave === abierta; return <li key={clave}>
      <button type="button" aria-expanded={activa} aria-controls={`${id}-panel`} onClick={() => setAbierta(activa ? null : clave)}
        className={`flex h-full min-h-[5.5rem] w-full flex-col items-center justify-center gap-1.5 rounded-2xl border px-1 py-2.5 text-center text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-reduce:transition-none ${activa ? 'border-primary bg-muted ring-1 ring-primary' : 'border-border bg-card'}`}>
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${tono}`}><Icono className="h-5 w-5" aria-hidden="true" /></span>
        <span className="max-w-full leading-tight">{titulo}</span></button></li>; })}</ul>
    <div id={`${id}-panel`} ref={panel} className="scroll-mt-20">{actual && <div key={actual.id} className="mt-2">
      {actual.contenido}
      {/* A report with nothing to show draws nothing: say so instead of leaving a gap. It waits, so a report that is loading does not flash it. */}
      <p className="hidden rounded-2xl border border-dashed border-border p-4 text-sm text-muted-foreground animate-in fade-in fill-mode-both delay-1000 duration-300 only:block">Todavía no hay datos para mostrar acá.</p>
    </div>}</div>
  </section>;
}
