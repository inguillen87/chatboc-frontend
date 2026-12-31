import React, { useId, useState } from 'react';
import { motion } from 'framer-motion';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { CheckCircle2, Copy, DoorOpen, MessageCircle, Plus, X } from 'lucide-react';
import { apiFetch } from '@/utils/api';
import { fechaCorta, traducir } from './idioma';
import type { Clave, Idioma } from './idioma';

export interface Visita { id: number; nombre: string; fecha: string; nota: string | null; estado: string; codigo: string }

const isoLocal = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const conEspacio = (codigo: string) => `${codigo.slice(0, 3)} ${codigo.slice(3)}`;

/** The text the neighbour sends their visitor: who, when, where, and the code to say at the gate. */
export function mensajePase(idioma: Idioma, visita: Pick<Visita, 'nombre' | 'fecha' | 'codigo'>, lugar: string, hoy = new Date()) {
  const manana = new Date(hoy); manana.setDate(hoy.getDate() + 1);
  const cuando = visita.fecha === isoLocal(hoy) ? traducir(idioma, 'hoy').toLowerCase()
    : visita.fecha === isoLocal(manana) ? traducir(idioma, 'manana').toLowerCase() : fechaCorta(visita.fecha, idioma);
  return traducir(idioma, 'mensajePase', { nombre: visita.nombre.split(' ')[0], cuando, lugar, codigo: conEspacio(visita.codigo) });
}

/** «Mis visitas»: let someone in and hand them a code the gate checks. */
export default function MisVisitas({ token, comunidadId, comunidad, visitas, opciones, idioma = 'es', onCambio }: {
  token: string; comunidadId: number; comunidad: string; visitas: Visita[]; opciones: Record<string, unknown>; idioma?: Idioma;
  onCambio: (lista: Visita[]) => void;
}) {
  const id = useId();
  const quieto = useMovimientoReducido();
  const t = (clave: Clave) => traducir(idioma, clave);
  const base = `/api/v1/comunidades/vecino/${encodeURIComponent(token)}/visitas`;
  const hoy = new Date();
  const manana = new Date(hoy); manana.setDate(hoy.getDate() + 1);
  const [form, setForm] = useState<null | { nombre: string; fecha: string; nota: string }>(null);
  const [recien, setRecien] = useState<Visita | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const autorizar = async (event: React.FormEvent) => {
    event.preventDefault(); if (!form) return;
    setOcupado(true); setError(null);
    try {
      const { visita } = await apiFetch<{ visita: Visita }>(base, { ...opciones, method: 'POST',
        body: { comunidad_id: comunidadId, nombre: form.nombre.trim(), fecha: form.fecha, nota: form.nota.trim() || undefined } });
      onCambio([...visitas, visita].sort((a, b) => a.fecha.localeCompare(b.fecha)));
      setRecien(visita); setForm(null); setCopiado(false);
    } catch { setError(t('noSePudo')); } finally { setOcupado(false); }
  };
  const cancelar = async (v: Visita) => {
    setOcupado(true);
    try {
      await apiFetch(`${base}/${v.id}/cancelar`, { ...opciones, method: 'POST', body: { comunidad_id: comunidadId } });
      onCambio(visitas.filter((x) => x.id !== v.id)); if (recien?.id === v.id) setRecien(null);
    } catch { setError(t('noSePudo')); } finally { setOcupado(false); }
  };
  const copiar = async (codigo: string) => {
    try { await navigator.clipboard.writeText(codigo); setCopiado(true); window.setTimeout(() => setCopiado(false), 1800); } catch { /* the code stays on screen */ }
  };
  const whatsapp = (v: Visita) => `https://wa.me/?text=${encodeURIComponent(mensajePase(idioma, v, comunidad))}`;
  const dia = (fecha: string) => fecha === isoLocal(hoy) ? t('hoy') : fecha === isoLocal(manana) ? t('manana') : fechaCorta(fecha, idioma);

  return <section id="mis-visitas" aria-labelledby={`${id}-t`} className="scroll-mt-24 rounded-3xl bg-card p-5 shadow-sm">
    <h2 id={`${id}-t`} className="flex items-center gap-2 text-lg font-bold">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-600 text-white"><DoorOpen className="h-5 w-5" aria-hidden="true" /></span>{t('visitas')}</h2>
    <p className="mt-1 text-sm text-muted-foreground">{t('visitasLead')}</p>

    {recien && <motion.div initial={quieto ? false : { opacity: 0, scale: 0.9, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 260, damping: 20 }}
      className="relative mt-4 overflow-hidden rounded-3xl bg-gradient-to-br from-violet-600 to-fuchsia-500 p-5 text-white shadow-lg" role="status">
      <button type="button" onClick={() => setRecien(null)} aria-label={t('cancelar')} className="absolute right-3 top-3 rounded-full p-1 text-white/80 hover:bg-white/20">
        <X className="h-4 w-4" aria-hidden="true" /></button>
      <p className="text-sm font-semibold text-white/90">{t('paseListo')}</p>
      <p className="mt-1 text-sm">{recien.nombre} · {dia(recien.fecha)}</p>
      <p className="mt-3 text-xs font-semibold uppercase text-white/80">{t('codigoIngreso')}</p>
      <p className="mt-1 flex gap-1.5 font-mono text-4xl font-black" aria-label={recien.codigo.split('').join(' ')}>
        {recien.codigo.split('').map((n, i) => <motion.span key={i} initial={quieto ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 + i * 0.07 }} className={`rounded-xl bg-white/20 px-2 py-1 ${i === 3 ? 'ml-2' : ''}`}>{n}</motion.span>)}
      </p>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <a href={whatsapp(recien)} target="_blank" rel="noreferrer" className="flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-white px-3 text-sm font-bold text-violet-700 transition-transform active:scale-95">
          <MessageCircle className="h-4 w-4" aria-hidden="true" />{t('compartirPase')}</a>
        <button type="button" onClick={() => void copiar(recien.codigo)} className="flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-white/20 px-3 text-sm font-bold transition-transform active:scale-95">
          {copiado ? <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}{copiado ? t('copiado') : t('copiarCodigo')}</button>
      </div>
    </motion.div>}

    {!!visitas.length && <ul className="mt-4 space-y-2">{visitas.map((v) => {
      const entro = v.estado === 'ingreso';
      return <li key={v.id} className={`flex items-center gap-3 rounded-2xl p-3 ${entro ? 'bg-emerald-50 dark:bg-emerald-950/30' : 'bg-violet-50 dark:bg-violet-950/30'}`}>
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white ${entro ? 'bg-emerald-700' : 'bg-violet-600'}`}>
          {entro ? <CheckCircle2 className="h-5 w-5" aria-hidden="true" /> : <DoorOpen className="h-5 w-5" aria-hidden="true" />}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold">{v.nombre}</span>
          <span className="block text-xs text-muted-foreground">{dia(v.fecha)} · {entro ? t('ingresoVisita') : <span className="font-mono font-bold tracking-widest text-foreground">{conEspacio(v.codigo)}</span>}</span>
        </span>
        {!entro && <>
          <a href={whatsapp(v)} target="_blank" rel="noreferrer" aria-label={`${t('compartirPase')}: ${v.nombre}`} className="rounded-full p-2 text-emerald-600 hover:bg-emerald-100 dark:hover:bg-emerald-900/40">
            <MessageCircle className="h-5 w-5" aria-hidden="true" /></a>
          <button type="button" disabled={ocupado} onClick={() => void cancelar(v)} aria-label={`${t('cancelar')}: ${v.nombre}`} className="rounded-full p-2 text-muted-foreground hover:text-destructive">
            <X className="h-4 w-4" aria-hidden="true" /></button></>}
      </li>;
    })}</ul>}

    {!form ? <button type="button" onClick={() => { setForm({ nombre: '', fecha: isoLocal(hoy), nota: '' }); setRecien(null); }}
      className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-violet-600 px-3 py-3.5 text-base font-bold text-white shadow-md transition-all hover:-translate-y-0.5 hover:bg-violet-700 active:scale-95">
      <Plus className="h-5 w-5" aria-hidden="true" />{t('autorizarVisita')}</button>
      : <form onSubmit={autorizar} className="mt-4 grid gap-3 rounded-2xl bg-muted/60 p-3">
        <input aria-label={t('nombreVisita')} required maxLength={120} autoFocus value={form.nombre} placeholder={t('nombreVisita')}
          onChange={(e) => setForm({ ...form, nombre: e.target.value })} className="h-12 rounded-xl border border-input bg-background px-3 text-base" />
        <div className="grid grid-cols-3 gap-2" role="group" aria-label={t('otroDia')}>
          {[[isoLocal(hoy), t('hoy')], [isoLocal(manana), t('manana')]].map(([valor, texto]) => <button key={valor} type="button" aria-pressed={form.fecha === valor}
            onClick={() => setForm({ ...form, fecha: valor })}
            className={`min-h-11 rounded-xl text-sm font-bold transition-all active:scale-95 ${form.fecha === valor ? 'bg-violet-600 text-white shadow' : 'bg-background'}`}>{texto}</button>)}
          <input type="date" aria-label={t('otroDia')} min={isoLocal(hoy)} value={[isoLocal(hoy), isoLocal(manana)].includes(form.fecha) ? '' : form.fecha} onChange={(e) => e.target.value && setForm({ ...form, fecha: e.target.value })}
            className={`min-h-11 min-w-0 rounded-xl border px-1 text-xs ${![isoLocal(hoy), isoLocal(manana)].includes(form.fecha) ? 'border-violet-600 ring-2 ring-violet-600' : 'border-input'} bg-background`} />
        </div>
        <input aria-label={t('notaVisita')} maxLength={200} value={form.nota} placeholder={t('notaVisita')}
          onChange={(e) => setForm({ ...form, nota: e.target.value })} className="h-11 rounded-xl border border-input bg-background px-3" />
        <div className="flex gap-2"><button type="submit" disabled={ocupado || !form.nombre.trim()} className="flex-1 rounded-xl bg-violet-600 py-3 font-bold text-white transition-transform active:scale-95 disabled:opacity-60">{t('autorizar')}</button>
          <button type="button" onClick={() => setForm(null)} className="rounded-xl px-4 py-2.5 text-sm">{t('cancelar')}</button></div>
      </form>}
    {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
  </section>;
}
