import React, { useCallback, useEffect, useId, useState } from 'react';
import { BadgeCheck, ShieldAlert } from 'lucide-react';
import { mensaje, panel } from './comunidadesApi';
import { estrellasTexto } from '@/pages/vecino/OficiosConfianza';
import type { Oficio } from '@/pages/vecino/OficiosConfianza';

type Fila = Oficio & { estado: string; denuncias: number };

/** The trades neighbours recommend, shared by every community; three reports send one here for review. */
export default function OficiosModeracion() {
  const id = useId();
  const [datos, setDatos] = useState<{ oficios: Fila[]; en_revision: number } | null>(null);
  const [estado, setEstado] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const cargar = useCallback(async () => {
    try { setDatos(await panel('/api/v1/comunidades/oficios')); } catch (e) { setEstado(mensaje(e)); }
  }, []);
  useEffect(() => { void cargar(); }, [cargar]);
  const moderar = async (o: Fila, accion: 'quitar' | 'restaurar') => {
    setOcupado(true); setEstado(null);
    try { await panel(`/api/v1/comunidades/oficios/${o.id}/${accion}`, { method: 'POST' }); setEstado(accion === 'quitar' ? 'Contacto quitado de la red.' : 'Contacto restaurado.'); await cargar(); }
    catch (e) { setEstado(mensaje(e)); } finally { setOcupado(false); }
  };

  return <section aria-labelledby={`${id}-t`} className="rounded-xl border border-border bg-card p-5 lg:col-span-2">
    <h3 id={`${id}-t`} className="flex items-center gap-2 font-semibold">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white"><BadgeCheck className="h-5 w-5" aria-hidden="true" /></span>
      Oficios de confianza
      {datos?.en_revision ? <span className="flex items-center gap-1 rounded-full bg-rose-500 px-2 py-0.5 text-xs text-white"><ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />{datos.en_revision} para revisar</span> : null}</h3>
    <p className="mt-1 text-sm text-muted-foreground">La red es de toda tu administración: lo que recomienda un edificio lo ven todos. Tus proveedores con teléfono aparecen solos.</p>
    {estado && <p role="status" className="mt-3 rounded-md bg-muted p-3 text-sm">{estado}</p>}
    {!datos ? <p className="mt-3 text-sm text-muted-foreground">Cargando…</p>
      : !datos.oficios.length ? <p className="mt-3 text-sm text-muted-foreground">Todavía no hay recomendaciones de vecinos.</p>
        : <ul className="mt-3 divide-y divide-border">{datos.oficios.map((o) => <li key={String(o.id)} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
          <span className="min-w-0"><span className="mr-1" aria-hidden="true">{o.emoji}</span><span className="font-medium">{o.nombre}</span>
            <span className="text-muted-foreground"> · {o.oficio_texto}</span>
            <span className="block text-xs text-muted-foreground">{estrellasTexto(o.estrellas, o.recomendaciones)}{o.estado !== 'activo' ? ` · ${o.estado === 'en_revision' ? 'para revisar' : 'quitado'}` : ''}{o.denuncias ? ` · ${o.denuncias} denuncia${o.denuncias === 1 ? '' : 's'}` : ''}</span></span>
          <span className="flex gap-2">
            {o.estado !== 'quitado' && <button type="button" disabled={ocupado} onClick={() => void moderar(o, 'quitar')} className="rounded-lg bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300">Quitar</button>}
            {o.estado !== 'activo' && <button type="button" disabled={ocupado} onClick={() => void moderar(o, 'restaurar')} className="rounded-lg bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">Restaurar</button>}
          </span></li>)}</ul>}
  </section>;
}
