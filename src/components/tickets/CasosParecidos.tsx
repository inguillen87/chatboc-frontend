import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Layers, MapPin } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';

import { AccionesEnLote } from '@/components/tickets/AccionesEnLote';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { getSimilarTickets, type SimilarTicket } from '@/services/ticketService';
import type { Ticket } from '@/types/tickets';
import { formatTicketStatusLabel } from '@/utils/ticketStatus';
import { hace } from '@/utils/tiempoRelativo';

const donde = (caso: SimilarTicket) => caso.reason === 'same_address' ? 'Misma dirección' : `A ${caso.distance_m} m`;

/**
 * «2 parecidos cerca»: open cases of the same subject in the same place. Whoever attends decides whether
 * they are the same problem; nothing is joined by itself and nobody is chosen in advance.
 */
export function CasosParecidos({ caso, tenantSlug, onCambio, onAbrir }: {
  caso: Ticket; tenantSlug?: string | null;
  onCambio: (id: number, cambios: Partial<Ticket>) => void;
  onAbrir: (caso: SimilarTicket) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [elegidos, setElegidos] = useState<number[]>([]);
  // What was just changed from here, until the list is asked for again.
  const [cambios, setCambios] = useState<Record<number, Partial<Ticket>>>({});
  const { data = [], refetch } = useQuery({
    queryKey: ['casos-parecidos', tenantSlug ?? '', caso.tipo, caso.id],
    queryFn: () => getSimilarTickets(caso, tenantSlug),
    staleTime: 60_000, retry: false,
  });
  useEffect(() => { setAbierto(false); setElegidos([]); setCambios({}); }, [caso.id]);
  const parecidos = data.map((p) => ({ ...p, ...cambios[p.id] }) as SimilarTicket);
  if (!parecidos.length) return null;
  const alCambiar = (id: number, nuevo: Partial<Ticket>) => { setCambios((antes) => ({ ...antes, [id]: { ...antes[id], ...nuevo } })); onCambio(id, nuevo); };

  const marcar = (id: number) => setElegidos((antes) => antes.includes(id) ? antes.filter((x) => x !== id) : [...antes, id]);
  const juntos = [caso, ...parecidos.filter((p) => elegidos.includes(p.id))];
  const nombre = parecidos.length === 1 ? '1 parecido cerca' : `${parecidos.length} parecidos cerca`;
  return (
    <>
      <button type="button" onClick={() => setAbierto(true)} aria-haspopup="dialog" data-atajo="p" data-atajo-nombre="Ver casos parecidos" aria-keyshortcuts="p"
        className="inline-flex min-h-6 items-center gap-1 rounded-full border border-amber-500/50 bg-amber-500/10 px-2 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-500/20 dark:text-amber-200">
        <Layers className="h-3.5 w-3.5" aria-hidden="true" />{nombre}
      </button>
      <Dialog open={abierto} onOpenChange={(si) => { setAbierto(si); if (!si && Object.keys(cambios).length) { setElegidos([]); setCambios({}); void refetch(); } }}>
        <DialogContent className="max-w-lg gap-4">
          <div className="pr-8">
            <DialogTitle className="text-lg">¿Es el mismo problema?</DialogTitle>
            <DialogDescription>Casos abiertos del mismo tema, en el mismo lugar. Marcá los que correspondan y resolvelos juntos.</DialogDescription>
          </div>
          <ul className="max-h-[45dvh] divide-y divide-border/70 overflow-y-auto rounded-xl border border-border/70">
            <li className="flex items-center gap-3 bg-primary/5 px-3 py-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><MapPin className="h-4 w-4" aria-hidden="true" /></span>
              <span className="min-w-0"><span className="block truncate text-sm font-semibold text-foreground">{caso.asunto || caso.categoria || 'Este caso'}</span>
                <span className="block text-xs text-muted-foreground">{caso.nro_ticket} · el que tenés abierto</span></span>
            </li>
            {parecidos.map((p) => (
              <li key={p.id} className="flex items-center gap-1 pr-1">
                <label className="flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 px-3 py-2 hover:bg-muted/50">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center"><Checkbox checked={elegidos.includes(p.id)} onCheckedChange={() => marcar(p.id)} aria-label={`Es el mismo problema: ${p.asunto}, ${p.nro_ticket}`} /></span>
                  <span className="min-w-0"><span className="block truncate text-sm font-medium text-foreground">{p.asunto}</span>
                    <span className="block text-xs tabular-nums text-muted-foreground">{[donde(p), formatTicketStatusLabel(p.estado), hace(p.fecha), p.nro_ticket].filter(Boolean).join(' · ')}</span></span>
                </label>
                <button type="button" onClick={() => { setAbierto(false); onAbrir(p); }} aria-label={`Abrir ${p.nro_ticket}`} title="Abrir este caso"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"><ArrowUpRight className="h-4 w-4" aria-hidden="true" /></button>
              </li>
            ))}
          </ul>
          {elegidos.length ? (
            <div className="space-y-2"><p className="text-sm font-medium text-foreground">Los {juntos.length} casos juntos</p>
              <AccionesEnLote casos={juntos} onCambio={alCambiar} /></div>
          ) : <p className="text-sm text-muted-foreground">Marcá al menos uno para actuar sobre todos a la vez.</p>}
        </DialogContent>
      </Dialog>
    </>
  );
}
