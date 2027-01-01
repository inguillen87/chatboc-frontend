import { useState } from 'react';
import { Link } from 'react-router-dom';

import { cn } from '@/lib/utils';

export interface FilaAntiguedad { id: string; label: string; count: number; href?: string }

const numero = new Intl.NumberFormat('es-AR');

/** How long the open cases have been waiting. Pointing at a column lights it up and says its figure. */
export function AntiguedadDeCasos({ filas }: { filas: FilaAntiguedad[] }) {
  const [foco, setFoco] = useState<string | null>(null);
  const mayor = Math.max(1, ...filas.map((f) => f.count));
  const total = filas.reduce((suma, f) => suma + f.count, 0);
  const elegida = filas.find((f) => f.id === foco) ?? filas.reduce((a, b) => (b.count > a.count ? b : a), filas[0]);
  return (
    <section aria-label="Cuánto hace que esperan" className="flex flex-col rounded-xl border border-border/70 bg-background p-3">
      <h4 className="text-sm font-semibold text-foreground">Cuánto hace que esperan</h4>
      <p className="mt-1 text-sm text-muted-foreground" aria-hidden="true"><strong className="text-lg tabular-nums text-foreground">{numero.format(elegida.count)}</strong> {elegida.label.toLocaleLowerCase('es')}{total ? ` · ${Math.round((elegida.count / total) * 100)} %` : ''}</p>
      <ul className="mt-2 grid flex-1 grid-flow-col items-end gap-1.5" style={{ gridAutoColumns: 'minmax(0,1fr)' }} onMouseLeave={() => setFoco(null)}>
        {filas.map((f) => {
          const barra = (
            <>
              <span className="sr-only">{f.label}: {numero.format(f.count)}</span>
              <span aria-hidden="true" className="flex h-24 w-full items-end"><span className={cn('block w-full rounded-t-md bg-primary transition-opacity duration-150', f.id !== elegida.id && 'opacity-40')} style={{ height: f.count ? `max(4px, ${(f.count / mayor) * 100}%)` : '2px' }} /></span>
            </>
          );
          return <li key={f.id} onMouseEnter={() => setFoco(f.id)} onClick={() => setFoco(f.id)}>{f.href ? <Link to={f.href} onFocus={() => setFoco(f.id)} className="block rounded-md">{barra}</Link> : barra}</li>;
        })}
      </ul>
      <p aria-hidden="true" className="mt-1 flex justify-between gap-2 text-xs text-muted-foreground"><span>{filas[0].label}</span><span className="text-right">{filas[filas.length - 1].label}</span></p>
    </section>
  );
}
