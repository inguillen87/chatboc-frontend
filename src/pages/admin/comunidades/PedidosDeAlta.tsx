import { useCallback, useEffect, useId, useState } from 'react';
import { Check, UserPlus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { mensaje, panel } from './comunidadesApi';

export interface PedidoAlta {
  id: number; nombre: string; rol: string; telefono: string; unidad: string | null;
  comunidad_id: number; comunidad: string; creado: string | null;
}

export const ROL_ALTA: Record<string, string> = { propietario: 'Propietario/a', inquilino: 'Inquilino/a' };
export const telefonoVisible = (digits: string) => (digits ? `+${digits}` : '');
export const cuando = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';

/** Neighbours who signed themselves up from WhatsApp. Nothing about a unit is answered to them until approved. */
export default function PedidosDeAlta({ onCambio }: { onCambio?: () => void }) {
  const id = useId();
  const [lista, setLista] = useState<PedidoAlta[] | null>(null);
  const [estado, setEstado] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<number | null>(null);
  const cargar = useCallback(async () => {
    try { setLista((await panel<{ pedidos: PedidoAlta[] }>('/api/v1/comunidades/altas')).pedidos); } catch { setLista([]); }
  }, []);
  useEffect(() => { void cargar(); }, [cargar]);
  const resolver = async (p: PedidoAlta, accion: 'aprobar' | 'rechazar') => {
    setOcupado(p.id); setEstado(null);
    try {
      await panel(`/api/v1/comunidades/${p.comunidad_id}/altas/${p.id}/${accion}`, { method: 'POST', body: {} });
      setEstado(accion === 'aprobar' ? `${p.nombre} ya puede consultar su unidad por WhatsApp.` : `Pedido de ${p.nombre} rechazado.`);
      await cargar(); onCambio?.();
    } catch (error) { setEstado(mensaje(error)); } finally { setOcupado(null); }
  };
  if (!lista?.length && !estado) return null;

  return <section aria-labelledby={`${id}-t`} className="mb-6 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-5">
    <div className="flex items-center gap-2"><UserPlus className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
      <h2 id={`${id}-t`} className="font-semibold">Vecinos que pidieron sumarse</h2>
      {!!lista?.length && <span className="rounded-full bg-emerald-500/15 px-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">{lista.length}</span>}</div>
    <p className="text-xs text-muted-foreground">Escribieron por WhatsApp desde un número nuevo. Al aprobar, ese número queda asociado a la unidad.</p>
    {estado && <p role="status" className="mt-3 text-sm">{estado}</p>}
    {!!lista?.length && <ul className="mt-3 divide-y divide-border">{lista.map((p) => <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="font-medium">{p.nombre} <span className="font-normal text-muted-foreground">· {ROL_ALTA[p.rol] ?? p.rol}</span></p>
        <p className="text-sm text-muted-foreground">{p.comunidad} · Unidad {p.unidad ?? 'sin indicar'} · <span className="tabular-nums">{telefonoVisible(p.telefono)}</span></p>
        <p className="text-xs text-muted-foreground">Pedido el {cuando(p.creado)}</p>
      </div>
      <div className="flex gap-2">
        <Button size="sm" className="bg-emerald-600 text-white hover:bg-emerald-700" disabled={ocupado !== null}
          aria-label={`Aprobar a ${p.nombre}`} onClick={() => void resolver(p, 'aprobar')}><Check className="mr-1 h-4 w-4" aria-hidden="true" />Aprobar</Button>
        <Button size="sm" variant="outline" disabled={ocupado !== null}
          aria-label={`Rechazar a ${p.nombre}`} onClick={() => void resolver(p, 'rechazar')}><X className="mr-1 h-4 w-4" aria-hidden="true" />Rechazar</Button>
      </div></li>)}</ul>}
  </section>;
}
