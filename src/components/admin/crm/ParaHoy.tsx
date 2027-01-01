import React, { useState } from 'react';
import { CalendarClock, UserPlus } from 'lucide-react';

import { cn } from '@/lib/utils';

/** Who to write to today and who has just arrived. Side by side on a computer; one at a time on a phone. */
export default function ParaHoy({ agenda, contactos }: { agenda: React.ReactNode; contactos: React.ReactNode }) {
  const [vista, setVista] = useState<'agenda' | 'contactos'>('agenda');
  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <div role="group" aria-label="Qué lista ver" className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1 lg:hidden">
        {([['agenda', 'Agenda', CalendarClock], ['contactos', 'Recién llegados', UserPlus]] as const).map(([id, nombre, Icono]) => (
          <button key={id} type="button" aria-pressed={vista === id} onClick={() => setVista(id)}
            className={cn('inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-2 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary', vista === id ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground')}>
            <Icono aria-hidden="true" className="h-4 w-4" />{nombre}
          </button>
        ))}
      </div>
      <div className={cn('min-w-0 lg:block', vista !== 'agenda' && 'hidden')}>{agenda}</div>
      <div className={cn('min-w-0 lg:block', vista !== 'contactos' && 'hidden')}>{contactos}</div>
    </div>
  );
}
