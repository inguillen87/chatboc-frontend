import React, { useCallback, useEffect, useId, useState } from 'react';
import { BadgeCheck, Flag, MessageCircle, Plus, Star, X } from 'lucide-react';
import { apiFetch } from '@/utils/api';

export interface Oficio {
  id: number | string; nombre: string; oficio: string; oficio_texto: string; emoji: string; zona?: string | null; matricula?: string | null;
  estrellas: number | null; recomendaciones: number; whatsapp: string; de_la_administracion: boolean; trabajos?: number;
  mi_recomendacion?: { estrellas: number; comentario: string | null } | null;
  comentarios: { estrellas: number; texto: string; fecha: string | null; comunidad: string }[];
}
interface Red { oficios: Oficio[]; de_la_administracion: Oficio[]; categorias: Record<string, { texto: string; emoji: string }> }

const ERRORES: Record<string, string> = {
  oficio_falta_confirmacion: 'Confirmá que es un contacto que la persona ofrece para trabajar.',
  oficio_telefono_invalido: 'Revisá el teléfono: con código de área, por ejemplo 11 5555-0610.',
  oficio_nombre_invalido: 'Poné el nombre de la persona o del negocio.',
  oficio_estrellas_invalidas: 'Elegí de 1 a 5 estrellas.',
  oficio_en_revision: 'Ese contacto está en revisión por la administración.',
};
const codigo = (e: unknown) => (e as { body?: { reason_code?: string } })?.body?.reason_code ?? '';

/** Stars as text a screen reader can say and a person can read at a glance. */
export const estrellasTexto = (valor: number | null, cantidad: number) =>
  valor == null ? 'Sin recomendaciones todavía' : `${valor.toLocaleString('es-AR')} ★ · ${cantidad} ${cantidad === 1 ? 'vecino lo recomienda' : 'vecinos lo recomiendan'}`;

function Estrellas({ valor, onChange, tam = 'h-7 w-7' }: { valor: number; onChange?: (n: number) => void; tam?: string }) {
  return <span className="flex gap-0.5" role={onChange ? 'radiogroup' : undefined} aria-label={onChange ? 'Estrellas' : `${valor} estrellas`}>
    {[1, 2, 3, 4, 5].map((n) => onChange
      ? <button key={n} type="button" role="radio" aria-checked={valor === n} aria-label={`${n} estrella${n === 1 ? '' : 's'}`} onClick={() => onChange(n)}>
        <Star className={`${tam} ${n <= valor ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} aria-hidden="true" /></button>
      : <Star key={n} className={`${tam} ${n <= Math.round(valor) ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} aria-hidden="true" />)}
  </span>;
}

/** Red de oficios de confianza: who neighbours call when something breaks. */
export default function OficiosConfianza({ token, comunidadId, opciones }: { token: string; comunidadId: number; opciones: Record<string, unknown> }) {
  const id = useId();
  const base = `/api/v1/comunidades/vecino/${encodeURIComponent(token)}/oficios`;
  const [red, setRed] = useState<Red | null>(null);
  const [filtro, setFiltro] = useState('todo');
  const [abierto, setAbierto] = useState<string | number | null>(null);
  const [form, setForm] = useState<null | { oficio_id?: number; nombre: string; oficio: string; telefono: string; zona: string; estrellas: number; comentario: string; confirmo: boolean }>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => {
    try { setRed(await apiFetch<Red>(`${base}?comunidad_id=${comunidadId}`, opciones)); } catch { setRed(null); }
  }, [base, comunidadId, opciones]);
  useEffect(() => { void cargar(); }, [cargar]);

  const enviar = async (event: React.FormEvent) => {
    event.preventDefault(); if (!form) return;
    setOcupado(true); setAviso(null);
    try {
      await apiFetch(base, { ...opciones, method: 'POST', body: form.oficio_id
        ? { comunidad_id: comunidadId, oficio_id: form.oficio_id, estrellas: form.estrellas, comentario: form.comentario || null }
        : { comunidad_id: comunidadId, nombre: form.nombre, oficio: form.oficio, telefono: form.telefono, zona: form.zona || undefined,
          estrellas: form.estrellas, comentario: form.comentario || null, confirmo_contacto_comercial: form.confirmo } });
      setForm(null); setAviso('¡Gracias! Tu recomendación ya ayuda a tus vecinos (y sumaste 10 puntos).');
      await cargar();
    } catch (e) { setAviso(ERRORES[codigo(e)] ?? 'No pudimos guardarla. Probá de nuevo en un momento.'); } finally { setOcupado(false); }
  };
  const denunciar = async (o: Oficio) => {
    setOcupado(true);
    try { await apiFetch(`${base}/${o.id}/denunciar`, { ...opciones, method: 'POST', body: { comunidad_id: comunidadId } }); setAviso('Gracias por avisar: la administración lo va a revisar.'); }
    catch { setAviso('No pudimos enviar el aviso.'); } finally { setOcupado(false); }
  };

  if (!red) return null;
  const todos = [...red.oficios, ...red.de_la_administracion].filter((o) => filtro === 'todo' || o.oficio === filtro);
  const presentes = new Set([...red.oficios, ...red.de_la_administracion].map((o) => o.oficio));
  return <section id="oficios" aria-labelledby={`${id}-t`} className="scroll-mt-24 rounded-3xl bg-card p-5 shadow-sm">
    <div className="flex items-center justify-between gap-3">
      <h2 id={`${id}-t`} className="flex items-center gap-2 text-lg font-bold">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-blue-600 text-white"><BadgeCheck className="h-5 w-5" aria-hidden="true" /></span>Oficios de confianza</h2>
      {!form && <button type="button" onClick={() => setForm({ nombre: '', oficio: 'plomero', telefono: '', zona: '', estrellas: 5, comentario: '', confirmo: false })}
        className="flex items-center gap-1 rounded-2xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-700"><Plus className="h-4 w-4" aria-hidden="true" />Recomendar</button>}
    </div>
    <p className="mt-1 text-sm text-muted-foreground">Plomeros, electricistas, gasistas… los que tus vecinos ya probaron.</p>
    {aviso && <p role="status" className="mt-3 rounded-2xl bg-indigo-50 p-3 text-sm font-semibold text-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200">{aviso}</p>}

    {form && <form onSubmit={enviar} className="mt-4 space-y-3 rounded-2xl bg-muted/60 p-4">
      <div className="flex items-center justify-between"><p className="font-semibold">{form.oficio_id ? `Recomendar a ${form.nombre}` : '¿A quién recomendás?'}</p>
        <button type="button" aria-label="Cancelar" onClick={() => setForm(null)} className="rounded-full p-1 hover:bg-muted"><X className="h-5 w-5" aria-hidden="true" /></button></div>
      {!form.oficio_id && <>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Oficio">{Object.entries<{ texto: string; emoji: string }>(red.categorias).map(([clave, c]) =>
          <button key={clave} type="button" role="radio" aria-checked={form.oficio === clave} onClick={() => setForm({ ...form, oficio: clave })}
            className={`rounded-full px-3 py-1.5 text-sm font-semibold ${form.oficio === clave ? 'bg-indigo-600 text-white' : 'bg-white dark:bg-slate-800'}`}>{c.emoji} {c.texto}</button>)}</div>
        <input aria-label="Nombre" required maxLength={120} value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })}
          placeholder="Nombre o negocio" className="h-11 w-full rounded-xl border border-input bg-background px-3" />
        <div className="grid gap-3 sm:grid-cols-2">
          <input aria-label="Teléfono o WhatsApp" required inputMode="tel" value={form.telefono} onChange={(e) => setForm({ ...form, telefono: e.target.value })}
            placeholder="Teléfono, ej. 11 5555-0610" className="h-11 rounded-xl border border-input bg-background px-3" />
          <input aria-label="Zona (opcional)" maxLength={120} value={form.zona} onChange={(e) => setForm({ ...form, zona: e.target.value })}
            placeholder="Zona (opcional)" className="h-11 rounded-xl border border-input bg-background px-3" />
        </div>
      </>}
      <div className="flex items-center gap-3"><span className="text-sm font-semibold">¿Cómo te fue?</span><Estrellas valor={form.estrellas} onChange={(n) => setForm({ ...form, estrellas: n })} /></div>
      <textarea aria-label="Comentario (opcional)" rows={2} maxLength={280} value={form.comentario} onChange={(e) => setForm({ ...form, comentario: e.target.value })}
        placeholder="Ej.: vino en el día, cobró lo que dijo." className="w-full rounded-xl border border-input bg-background p-3 text-sm" />
      {!form.oficio_id && <label className="flex items-start gap-2 rounded-xl bg-white p-3 text-sm dark:bg-slate-800">
        <input type="checkbox" checked={form.confirmo} onChange={(e) => setForm({ ...form, confirmo: e.target.checked })} className="mt-1 accent-indigo-600" />
        <span>Es un contacto que esta persona ofrece para trabajar, y lo comparto con los vecinos de mi administración.</span></label>}
      <button type="submit" disabled={ocupado || (!form.oficio_id && !form.confirmo)} className="h-12 w-full rounded-2xl bg-indigo-600 font-bold text-white hover:bg-indigo-700 disabled:opacity-50">
        {ocupado ? 'Guardando…' : 'Recomendar'}</button>
    </form>}

    <div className="mt-4 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Filtrar por oficio">
      {[['todo', { texto: 'Todos', emoji: '✨' }] as const, ...Object.entries<{ texto: string; emoji: string }>(red.categorias).filter(([k]) => presentes.has(k))].map(([clave, c]) =>
        <button key={clave} type="button" role="tab" aria-selected={filtro === clave} onClick={() => setFiltro(clave)}
          className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold ${filtro === clave ? 'bg-indigo-600 text-white' : 'bg-muted'}`}>{c.emoji} {c.texto}</button>)}</div>

    {!todos.length ? <p className="mt-4 rounded-2xl bg-muted/50 p-4 text-center text-sm text-muted-foreground">Todavía no hay recomendados. ¿Tenés un plomero o electricista de confianza? Recomendalo y ayudás a todos.</p>
      : <ul className="mt-4 space-y-3">{todos.map((o) => <li key={String(o.id)} className="rounded-2xl border border-border p-4">
        <div className="flex items-start gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-2xl dark:bg-indigo-950/40" aria-hidden="true">{o.emoji}</span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{o.nombre}</p>
            <p className="text-xs text-muted-foreground">{o.oficio_texto}{o.zona ? ` · ${o.zona}` : ''}</p>
            {o.de_la_administracion
              ? <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />Trabaja con tu administración{o.trabajos ? ` · ${o.trabajos} trabajos registrados` : ''}</p>
              : <div className="mt-1 text-xs">{o.estrellas != null && <Estrellas valor={o.estrellas} tam="h-4 w-4" />}<span className="mt-0.5 block text-muted-foreground">{estrellasTexto(o.estrellas, o.recomendaciones)}</span></div>}
          </div>
          {!o.de_la_administracion && <button type="button" disabled={ocupado} onClick={() => void denunciar(o)} aria-label={`Denunciar a ${o.nombre}`} title="Denunciar"
            className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive"><Flag className="h-4 w-4" aria-hidden="true" /></button>}
        </div>
        {abierto === o.id && o.comentarios.length > 0 && <ul className="mt-3 space-y-2 text-sm">{o.comentarios.map((c, i) => <li key={i} className="rounded-xl bg-muted/60 p-2">
          <span className="flex items-center gap-2"><Estrellas valor={c.estrellas} tam="h-3.5 w-3.5" /><span className="text-xs text-muted-foreground">{c.comunidad}</span></span>«{c.texto}»</li>)}</ul>}
        <div className="mt-3 flex flex-wrap gap-2">
          <a href={`${o.whatsapp}?text=${encodeURIComponent('¡Hola! Me pasaron tu contacto mis vecinos. ¿Podrías venir a ver un trabajo?')}`} target="_blank" rel="noopener noreferrer"
            className="flex items-center gap-1 rounded-xl bg-[#25D366] px-3 py-2 text-sm font-bold text-white"><MessageCircle className="h-4 w-4" aria-hidden="true" />Escribir</a>
          {!o.de_la_administracion && typeof o.id === 'number' && <button type="button" onClick={() => setForm({ oficio_id: o.id as number, nombre: o.nombre, oficio: o.oficio, telefono: '', zona: '',
            estrellas: o.mi_recomendacion?.estrellas ?? 5, comentario: o.mi_recomendacion?.comentario ?? '', confirmo: true })}
            className="flex items-center gap-1 rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            <Star className="h-4 w-4" aria-hidden="true" />{o.mi_recomendacion ? 'Cambiar mi opinión' : 'Yo también lo recomiendo'}</button>}
          {o.comentarios.length > 0 && <button type="button" onClick={() => setAbierto(abierto === o.id ? null : o.id)} aria-expanded={abierto === o.id}
            className="rounded-xl bg-muted px-3 py-2 text-sm">{abierto === o.id ? 'Ocultar opiniones' : `Ver opiniones (${o.comentarios.length})`}</button>}
        </div>
      </li>)}</ul>}
  </section>;
}
