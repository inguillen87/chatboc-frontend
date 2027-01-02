import React from 'react';
import { Check, Loader2, PackageCheck, Truck, XCircle } from 'lucide-react';

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { momentoDe, type Momento } from '@/features/orders/momentoDelPedido';
import { cn } from '@/lib/utils';

const PASOS: Array<{ id: Momento; nombre: string }> = [{ id: 'nuevos', nombre: 'Recibido' }, { id: 'despachar', nombre: 'Confirmado' }, { id: 'camino', nombre: 'Enviado' }, { id: 'entregados', nombre: 'Entregado' }];

interface Props {
  estado: string; cuando?: string | null; guardando: boolean;
  confirmar: { nombre: string; sePuede: boolean; motivo?: string };
  onCambiar: (estado: string) => void;
  children?: React.ReactNode;
}

/** Where the order is and the one thing that comes next, in the same place. */
export function EstadoPedido({ estado, cuando, guardando, confirmar, onCambiar, children }: Props) {
  const momento = momentoDe(estado);
  const lugar = PASOS.findIndex((p) => p.id === momento);
  const cancelado = momento === 'cancelados';
  const sigue = momento === 'nuevos' ? { a: 'confirmed', nombre: confirmar.nombre, icono: Check }
    : momento === 'despachar' ? { a: 'shipped', nombre: 'Marcar despachado', icono: Truck }
      : momento === 'camino' ? { a: 'delivered', nombre: 'Marcar entregado', icono: PackageCheck } : null;
  const trabado = momento === 'nuevos' && !confirmar.sePuede;
  const Icono = sigue?.icono;
  return (
    <section aria-label="Estado del pedido" className="rounded-xl border border-border/70 bg-muted/30 p-3 sm:p-4">
      {cancelado ? <p className="flex items-center gap-2 text-sm font-semibold text-red-800 dark:text-red-200"><XCircle className="h-5 w-5" aria-hidden="true" />Pedido cancelado</p> : (
        <ol className="grid grid-cols-4">
          {PASOS.map((paso, i) => {
            const hecho = i <= lugar, actual = i === lugar;
            return (
              <li key={paso.id} aria-current={actual ? 'step' : undefined} className="relative flex flex-col items-center gap-1.5 text-center">
                {i ? <span aria-hidden="true" className={cn('absolute right-1/2 top-3.5 h-0.5 w-full transition-colors duration-300 motion-reduce:transition-none', hecho ? 'bg-primary' : 'bg-border')} /> : null}
                <span aria-hidden="true" className={cn('relative z-10 flex h-7 w-7 items-center justify-center rounded-full border-2 text-xs font-bold transition-colors duration-300 motion-reduce:transition-none', hecho ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-muted-foreground', actual && 'ring-4 ring-primary/20')}>{hecho ? <Check className="h-4 w-4" strokeWidth={3} /> : i + 1}</span>
                <span className={cn('text-xs', actual ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{paso.nombre}<span className="sr-only">{hecho ? ' (listo)' : ''}</span></span>
                {i === 0 && cuando ? <span className="text-xs tabular-nums text-muted-foreground">{cuando}</span> : null}
              </li>
            );
          })}
        </ol>
      )}
      {children ? <div className="mt-3 flex flex-wrap gap-2">{children}</div> : null}
      {sigue && !cancelado ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/60 pt-3">
          <Button className="min-h-11" data-atajo="e" data-atajo-nombre={sigue.nombre} aria-keyshortcuts="e" disabled={trabado || guardando} title={trabado ? confirmar.motivo : undefined} aria-describedby={trabado ? 'pedido-por-que-no' : undefined} onClick={() => onCambiar(sigue.a)}>
            {guardando ? <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : Icono ? <Icono aria-hidden="true" /> : null}{sigue.nombre}
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild><Button variant="ghost" className="min-h-11 text-destructive hover:bg-destructive/10 hover:text-destructive" disabled={guardando}>Cancelar pedido</Button></AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader><AlertDialogTitle>¿Cancelar este pedido?</AlertDialogTitle><AlertDialogDescription>Deja de estar en preparación. Si hay un pago, la devolución se hace aparte.</AlertDialogDescription></AlertDialogHeader>
              <AlertDialogFooter><AlertDialogCancel className="min-h-11">Volver</AlertDialogCancel><AlertDialogAction className="min-h-11 bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => onCambiar('cancelled')}>Sí, cancelar</AlertDialogAction></AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          {trabado && confirmar.motivo ? <p id="pedido-por-que-no" className="basis-full text-xs text-amber-800 dark:text-amber-200">{confirmar.motivo}</p> : null}
        </div>
      ) : null}
    </section>
  );
}
