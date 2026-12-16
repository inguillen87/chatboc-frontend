import React, { useCallback, useEffect, useId, useState } from 'react';
import { ShieldAlert, Store } from 'lucide-react';
import { dinero } from './ComunidadExpensas';
import { mensaje, panel } from './comunidadesApi';
import { COLOR_TIPO } from '@/pages/vecino/MercadoVecinal';
import type { Publicacion } from '@/pages/vecino/MercadoVecinal';

type Fila = Publicacion & { denuncias: number };
const ESTADOS: Record<string, string> = { publicada: 'Publicada', reservada: 'Reservada', cerrada: 'Cerrada', vencida: 'Vencida', en_revision: 'Para revisar', quitada: 'Quitada' };

/** What neighbours offer each other, and the posts that three of them reported. */
export default function MercadoModeracion({ comunidadId, moneda = 'ARS' }: { comunidadId: number; moneda?: string }) {
  const id = useId();
  const base = `/api/v1/comunidades/${comunidadId}/mercado`;
  const [datos, setDatos] = useState<{ publicaciones: Fila[]; en_revision: number } | null>(null);
  const [estado, setEstado] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => {
    try { setDatos(await panel(base)); } catch (e) { setEstado(mensaje(e)); }
  }, [base]);
  useEffect(() => { void cargar(); }, [cargar]);
  const moderar = async (p: Fila, accion: 'quitar' | 'restaurar') => {
    setOcupado(true); setEstado(null);
    try { await panel(`${base}/${p.id}/${accion}`, { method: 'POST' }); setEstado(accion === 'quitar' ? 'Publicación quitada.' : 'Publicación restaurada.'); await cargar(); }
    catch (e) { setEstado(mensaje(e)); } finally { setOcupado(false); }
  };

  return <section aria-labelledby={`${id}-t`} className="rounded-xl border border-border bg-card p-5 lg:col-span-2">
    <h3 id={`${id}-t`} className="flex items-center gap-2 font-semibold">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white"><Store className="h-5 w-5" aria-hidden="true" /></span>
      Mercado vecinal
      {datos?.en_revision ? <span className="flex items-center gap-1 rounded-full bg-rose-500 px-2 py-0.5 text-xs text-white"><ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />{datos.en_revision} para revisar</span> : null}</h3>
    <p className="mt-1 text-sm text-muted-foreground">Los vecinos publican desde su portal. Tres denuncias ocultan una publicación hasta que la revises.</p>
    {estado && <p role="status" className="mt-3 rounded-md bg-muted p-3 text-sm">{estado}</p>}
    {!datos ? <p className="mt-3 text-sm text-muted-foreground">Cargando…</p>
      : !datos.publicaciones.length ? <p className="mt-3 text-sm text-muted-foreground">Todavía nadie publicó. Contales a los vecinos que pueden hacerlo escribiendo «mi portal» por WhatsApp.</p>
        : <ul className="mt-3 divide-y divide-border">{datos.publicaciones.map((p) => <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
          <span className="min-w-0">
            <span className={`mr-2 rounded-full px-2 py-0.5 text-xs font-bold text-white ${COLOR_TIPO[p.tipo] ?? 'bg-slate-500'}`}>{p.tipo_texto}</span>
            <span className="font-medium">{p.titulo}</span>{p.precio ? <span className="text-muted-foreground"> · {dinero(p.precio, moneda)}</span> : null}
            <span className="block text-xs text-muted-foreground">{p.vendedor} · {ESTADOS[p.estado] ?? p.estado} · {p.interesados} interesados{p.denuncias ? ` · ${p.denuncias} denuncia${p.denuncias === 1 ? '' : 's'}` : ''}</span></span>
          <span className="flex gap-2">
            {p.estado !== 'quitada' && <button type="button" disabled={ocupado} onClick={() => void moderar(p, 'quitar')} className="rounded-lg bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300">Quitar</button>}
            {(p.estado === 'quitada' || p.estado === 'en_revision') && <button type="button" disabled={ocupado} onClick={() => void moderar(p, 'restaurar')} className="rounded-lg bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">Restaurar</button>}
          </span></li>)}</ul>}
  </section>;
}
