import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MessageCircle, RefreshCw, ShoppingCart } from 'lucide-react';

import { apiClient, type UnfinishedCart } from '@/api/client';
import { ViewState } from '@/components/app-shell/ViewState';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { hace } from '@/utils/tiempoRelativo';

const pesos = (n: number) => `$${n.toLocaleString('es-AR', { maximumFractionDigits: 2 })}`;
const enlaceDeWhatsApp = (telefono: string, mensaje: string) => `https://wa.me/${telefono.replace(/\D/g, '')}?text=${encodeURIComponent(mensaje)}`;

/** Purchases somebody started and left. Only real ones: with none, it says so. */
export const AbandonedCartRecoveryPanel: React.FC<{ tenantSlug: string | null }> = ({ tenantSlug }) => {
  const [elegido, setElegido] = useState<UnfinishedCart | null>(null);
  const [mensaje, setMensaje] = useState('');
  const { data, isPending, isError, isFetching, refetch } = useQuery({
    queryKey: ['carritos-sin-terminar', tenantSlug], enabled: Boolean(tenantSlug), retry: false,
    queryFn: () => apiClient.adminListUnfinishedCarts(tenantSlug as string),
  });

  if (isPending && tenantSlug) return <ViewState announce status="loading" title="Buscando carritos sin terminar" />;
  if (isError || !data) return <ViewState announce status="error" title="No pudimos cargar los carritos" description="Los pedidos no se ven afectados. Probá de nuevo en un momento." action={<Button className="min-h-11" variant="outline" onClick={() => void refetch()}>Reintentar</Button>} />;
  if (!data.carritos.length) return <ViewState status="empty" title="No hay compras a medio hacer" description="Cuando alguien arme un carrito y pase media hora sin terminarlo, aparece acá para que puedas escribirle." />;

  return (
    <section aria-label="Carritos sin terminar" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground"><strong className="text-base tabular-nums text-foreground">{data.total_abandonados}</strong> {data.total_abandonados === 1 ? 'compra' : 'compras'} a medio hacer · <strong className="tabular-nums text-foreground">{pesos(data.monto_total)}</strong> en juego</p>
        <Button variant="outline" className="min-h-11 sm:min-h-9" disabled={isFetching} onClick={() => void refetch()}><RefreshCw className={cn(isFetching && 'animate-spin motion-reduce:animate-none')} aria-hidden="true" />Actualizar</Button>
      </div>
      <ul className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/70 bg-card">
        {data.carritos.map((carrito) => (
          <li key={carrito.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-3 sm:px-4">
            <ShoppingCart className="hidden h-5 w-5 shrink-0 sm:block text-muted-foreground" aria-hidden="true" />
            <div className="min-w-0 flex-1 basis-40">
              <p className="truncate text-sm font-semibold text-foreground">{carrito.cliente_nombre || 'Visitante sin nombre'}</p>
              <p className="truncate text-xs text-muted-foreground">{carrito.items.map((item) => `${item.cantidad} × ${item.nombre}`).join(', ')}</p>
            </div>
            <p className="ml-auto text-right"><span className="block text-sm font-bold tabular-nums text-foreground">{pesos(carrito.total)}</span><span className="block text-xs text-muted-foreground">{hace(carrito.actualizado_en)}</span></p>
            {carrito.puede_escribirle && carrito.cliente_telefono
              ? <Button variant="outline" className="min-h-11 sm:min-h-9" aria-label={`Escribirle a ${carrito.cliente_nombre || 'este visitante'} por WhatsApp`} onClick={() => { setElegido(carrito); setMensaje(carrito.mensaje_sugerido); }}><MessageCircle aria-hidden="true" />Escribirle</Button>
              : <span className="text-xs text-muted-foreground">No dejó teléfono</span>}
          </li>
        ))}
      </ul>

      <Dialog open={Boolean(elegido)} onOpenChange={(abierto) => { if (!abierto) setElegido(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Escribirle a {elegido?.cliente_nombre || 'este visitante'}</DialogTitle><DialogDescription>Se abre tu WhatsApp con el mensaje listo. Sale de tu número recién cuando lo enviás vos.</DialogDescription></DialogHeader>
          <label className="block text-sm font-medium" htmlFor="carrito-mensaje">Mensaje</label>
          <textarea id="carrito-mensaje" rows={5} maxLength={1000} value={mensaje} onChange={(e) => setMensaje(e.target.value)} className="w-full resize-none rounded-lg border border-input bg-background p-3 text-sm leading-6" />
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" className="min-h-11" onClick={() => setElegido(null)}>Ahora no</Button>
            {elegido?.cliente_telefono && mensaje.trim() ? <Button asChild className="min-h-11"><a href={enlaceDeWhatsApp(elegido.cliente_telefono, mensaje.trim())} target="_blank" rel="noreferrer" onClick={() => setElegido(null)}><MessageCircle aria-hidden="true" />Abrir WhatsApp</a></Button> : null}
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
};

export default AbandonedCartRecoveryPanel;
