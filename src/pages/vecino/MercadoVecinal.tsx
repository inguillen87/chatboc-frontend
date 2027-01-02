import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Flag, Heart, ImageIcon, MessageCircle, Plus, Search, Store, X } from 'lucide-react';
import { apiFetch } from '@/utils/api';
import { dinero } from '@/pages/admin/comunidades/ComunidadExpensas';
import { abrirFoto } from '@/pages/admin/comunidades/ObrasComunidad';
import { traducir } from './idioma';
import type { Clave, Idioma } from './idioma';

export interface Publicacion {
  id: number; tipo: string; tipo_texto: string; categoria: string; categoria_texto: string; titulo: string; descripcion: string | null;
  precio: string | null; alcance: string; estado: string; fotos: number; interesados: number; me_interesa: boolean;
  comunidad: string; vendedor: string; mia: boolean; publicada: string | null; vence: string; whatsapp?: string;
}
interface Mercado { publicaciones: Publicacion[]; mias: Publicacion[]; tipos: Record<string, string>; categorias: Record<string, string>; alcances: Record<string, string> }

export const COLOR_TIPO: Record<string, string> = {
  vendo: 'bg-emerald-500', compro: 'bg-sky-500', regalo: 'bg-pink-500', canje: 'bg-violet-500', presto: 'bg-amber-700',
  perdido: 'bg-orange-600', encontrado: 'bg-teal-600', perdidos: 'bg-orange-600',
};
/** Lost and found posts: no price, their own filter and their own WhatsApp line. */
export const PERDIDOS = ['perdido', 'encontrado'];
export const esPerdido = (tipo: string) => PERDIDOS.includes(tipo);
const ESTADOS: Record<string, string> = { publicada: 'Publicada', reservada: 'Reservada', cerrada: 'Cerrada', vencida: 'Vencida', en_revision: 'En revisión', quitada: 'Quitada' };
const ERRORES: Record<string, string> = {
  mercado_falta_consentimiento: 'Para publicar tenés que aceptar mostrar tu WhatsApp a tus vecinos.',
  mercado_titulo_invalido: 'Poné un título corto (hasta 120 letras).',
  mercado_precio_invalido: 'Revisá el precio: tiene que ser un número.',
  mercado_demasiadas_abiertas: 'Ya tenés 5 publicaciones abiertas. Cerrá alguna para publicar otra.',
  mercado_foto_invalida: 'Las fotos tienen que ser JPG, PNG o WEBP de hasta 8 MB.',
};
const codigo = (e: unknown) => (e as { body?: { reason_code?: string } })?.body?.reason_code ?? '';

/** The WhatsApp link opens the chat with a first line already written. */
export const enlaceWhatsapp = (base: string, titulo: string, idioma: Idioma = 'es', tipo = '') =>
  `${base}?text=${encodeURIComponent(traducir(idioma, tipo === 'perdido' ? 'mensajePerdido' : tipo === 'encontrado' ? 'mensajeEncontrado' : 'mensajeMercado', { t: titulo }))}`;

/** Which posts a filter shows: «perdidos» groups lost and found together. */
export function filtrar<P extends { tipo: string }>(lista: P[], filtro: string): P[] {
  return lista.filter((p) => filtro === 'todo' || p.tipo === filtro || (filtro === 'perdidos' && esPerdido(p.tipo)));
}

/** Marketplace vecinal: buy, sell, give away, swap and lend between neighbours. */
export default function MercadoVecinal({ token, comunidadId, moneda, opciones, idioma = 'es' }: {
  token: string; comunidadId: number; moneda: string; opciones: Record<string, unknown>; idioma?: Idioma;
}) {
  const id = useId();
  const t = (clave: Clave, vars?: Record<string, string | number>) => traducir(idioma, clave, vars);
  const base = `/api/v1/comunidades/vecino/${encodeURIComponent(token)}/mercado`;
  const [datos, setDatos] = useState<Mercado | null>(null);
  const [filtro, setFiltro] = useState('todo');
  const [form, setForm] = useState<null | { tipo: string; titulo: string; descripcion: string; precio: string; categoria: string; alcance: string; acepto: boolean }>(null);
  const [fotos, setFotos] = useState<File[]>([]);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [vistas, setVistas] = useState<Record<number, number>>({});
  const elegir = useRef<HTMLInputElement>(null);

  const cargar = useCallback(async () => {
    try { setDatos(await apiFetch<Mercado>(`${base}?comunidad_id=${comunidadId}&idioma=${idioma}`, opciones)); } catch { setDatos(null); }
  }, [base, comunidadId, opciones, idioma]);
  useEffect(() => { void cargar(); }, [cargar]);

  const accion = async (p: Publicacion, que: string, listo?: string) => {
    setOcupado(true); setAviso(null);
    try {
      await apiFetch(`${base}/${p.id}`, { ...opciones, method: 'POST', body: { comunidad_id: comunidadId, accion: que } });
      if (listo) setAviso(listo);
      await cargar();
    } catch { setAviso(t('noSePudo')); } finally { setOcupado(false); }
  };

  const publicar = async (event: React.FormEvent) => {
    event.preventDefault(); if (!form) return;
    setOcupado(true); setAviso(null);
    try {
      const conPrecio = form.tipo === 'vendo' || form.tipo === 'compro';
      const { publicacion } = await apiFetch<{ publicacion: { id: number } }>(base, { ...opciones, method: 'POST', body: {
        comunidad_id: comunidadId, tipo: form.tipo, titulo: form.titulo, descripcion: form.descripcion || undefined, categoria: form.categoria,
        alcance: form.alcance, precio: conPrecio && form.precio ? form.precio : undefined, acepto_mostrar_whatsapp: form.acepto } });
      let fallaron = 0;
      for (const archivo of fotos.slice(0, 4)) {
        const cuerpo = new FormData(); cuerpo.append('comunidad_id', String(comunidadId)); cuerpo.append('archivo', archivo);
        try { await apiFetch(`${base}/${publicacion.id}/fotos`, { ...opciones, method: 'POST', body: cuerpo }); } catch { fallaron += 1; }
      }
      setForm(null); setFotos([]);
      setAviso(fallaron ? `${t('publicado')} (${fallaron} ✕ 📷)` : t('publicado'));
      await cargar();
    } catch (e) { setAviso((idioma === 'es' ? ERRORES[codigo(e)] : null) ?? t('noSePudo')); } finally { setOcupado(false); }
  };

  if (!datos) return null;
  const lista: Publicacion[] = filtrar<Publicacion>(datos.publicaciones, filtro);
  const perdidosAbiertos = datos.publicaciones.filter((p) => esPerdido(p.tipo)).length;
  const filtros: [string, string][] = [['todo', t('todo')], ...Object.entries<string>(datos.tipos).filter(([clave]) => !esPerdido(clave))];
  if (Object.keys(datos.tipos).some(esPerdido)) filtros.push(['perdidos', t('perdidosEncontrados')]);
  return <section id="mercado" aria-labelledby={`${id}-t`} className="scroll-mt-24 rounded-3xl bg-card p-5 shadow-sm">
    <div className="flex items-center justify-between gap-3">
      <h2 id={`${id}-t`} className="flex items-center gap-2 text-lg font-bold">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white"><Store className="h-5 w-5" aria-hidden="true" /></span>{t('mercadoVecinal')}</h2>
      {!form && <button type="button" onClick={() => setForm({ tipo: 'vendo', titulo: '', descripcion: '', precio: '', categoria: 'hogar', alcance: 'comunidad', acepto: false })}
        className="flex items-center gap-1 rounded-2xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-800"><Plus className="h-4 w-4" aria-hidden="true" />{t('publicar')}</button>}
    </div>
    <p className="mt-1 text-sm text-muted-foreground">{t('mercadoLead')}</p>
    {aviso && <p role="status" className="mt-3 rounded-2xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">{aviso}</p>}

    {form && <form onSubmit={publicar} className="mt-4 space-y-3 rounded-2xl bg-muted/60 p-4">
      <div className="flex items-center justify-between"><p className="font-semibold">{t('queQueres')}</p>
        <button type="button" aria-label={t('cancelar')} onClick={() => setForm(null)} className="rounded-full p-1 hover:bg-muted"><X className="h-5 w-5" aria-hidden="true" /></button></div>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Tipo de publicación">{Object.entries<string>(datos.tipos).map(([clave, texto]) =>
        <button key={clave} type="button" role="radio" aria-checked={form.tipo === clave} onClick={() => setForm({ ...form, tipo: clave, categoria: esPerdido(clave) && form.categoria === 'hogar' && datos.categorias.llaves ? 'llaves' : form.categoria })}
          className={`rounded-full px-4 py-2 text-sm font-bold transition ${form.tipo === clave ? `${COLOR_TIPO[clave]} text-white` : 'bg-white text-slate-700 dark:bg-slate-800 dark:text-slate-100'}`}>{texto}</button>)}</div>
      {esPerdido(form.tipo) && <p className="flex gap-2 rounded-xl bg-orange-50 p-3 text-sm text-orange-900 dark:bg-orange-950/40 dark:text-orange-100">
        <Search className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{t(form.tipo === 'perdido' ? 'consejoPerdido' : 'consejoEncontrado')}</p>}
      <label className="block text-sm font-semibold" htmlFor={`${id}-titulo`}>{t('titulo')}</label>
      <input id={`${id}-titulo`} required maxLength={120} value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })}
        placeholder={idioma === 'es' ? ({ compro: 'Busco cochecito de bebé', perdido: 'Llavero rojo con 3 llaves', encontrado: 'Anteojos de sol en el SUM' }[form.tipo] ?? 'Bicicleta rodado 26') : ''} className="h-11 w-full rounded-xl border border-input bg-background px-3" />
      <textarea aria-label="Detalle (opcional)" rows={2} maxLength={1000} value={form.descripcion} onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
        placeholder={t('detalleOpcional')} className="w-full rounded-xl border border-input bg-background p-3 text-sm" />
      <div className="grid gap-3 sm:grid-cols-2">
        {(form.tipo === 'vendo' || form.tipo === 'compro') && <input aria-label="Precio" inputMode="decimal" value={form.precio}
          onChange={(e) => setForm({ ...form, precio: e.target.value })} placeholder={t('precioEj')} className="h-11 rounded-xl border border-input bg-background px-3" />}
        <select aria-label={t('categoria')} value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })} className="h-11 rounded-xl border border-input bg-background px-3 text-sm">
          {Object.entries<string>(datos.categorias).map(([clave, texto]) => <option key={clave} value={clave}>{texto}</option>)}</select>
      </div>
      <fieldset className="space-y-1 text-sm"><legend className="font-semibold">{t('quienLoVe')}</legend>
        {Object.entries<string>(datos.alcances).map(([clave, texto]) => <label key={clave} className="flex items-center gap-2">
          <input type="radio" name={`${id}-alcance`} checked={form.alcance === clave} onChange={() => setForm({ ...form, alcance: clave })} className="accent-emerald-600" />{texto}</label>)}</fieldset>
      <div className="flex flex-wrap items-center gap-2">
        <input ref={elegir} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" aria-label="Fotos"
          onChange={(e) => setFotos(Array.from(e.target.files ?? []).slice(0, 4))} />
        <button type="button" onClick={() => elegir.current?.click()} className="flex items-center gap-1 rounded-xl bg-white px-3 py-2 text-sm font-semibold shadow-sm dark:bg-slate-800">
          <ImageIcon className="h-4 w-4" aria-hidden="true" />{fotos.length ? t('nFotos', { n: fotos.length }) : t('agregarFotos')}</button>
      </div>
      <label className="flex items-start gap-2 rounded-xl bg-white p-3 text-sm dark:bg-slate-800">
        <input type="checkbox" checked={form.acepto} onChange={(e) => setForm({ ...form, acepto: e.target.checked })} className="mt-1 accent-emerald-600" />
        <span>{t('consentimiento')}</span></label>
      <button type="submit" disabled={ocupado || !form.acepto} className="h-12 w-full rounded-2xl bg-emerald-700 font-bold text-white hover:bg-emerald-800 disabled:opacity-50">
        {ocupado ? t('publicando') : t('publicar')}</button>
    </form>}

    {perdidosAbiertos > 0 && filtro !== 'perdidos' && <button type="button" onClick={() => setFiltro('perdidos')}
      className="mt-4 flex w-full items-center gap-3 rounded-2xl bg-gradient-to-r from-orange-500/15 to-teal-500/10 p-3 text-left text-sm font-semibold text-orange-900 transition hover:from-orange-500/25 dark:text-orange-100 motion-reduce:transition-none">
      <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-orange-700 text-white"><Search className="h-5 w-5" aria-hidden="true" />
        <span className="absolute -right-1 -top-1 flex h-3 w-3"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-orange-400 opacity-75 motion-reduce:animate-none" />
          <span className="relative inline-flex h-3 w-3 rounded-full bg-orange-500" /></span></span>
      {t('perdidosEncontrados')}: {perdidosAbiertos}</button>}
    <div className="mt-4 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Filtrar">{filtros.map(([clave, texto]) =>
      <button key={clave} type="button" role="tab" aria-selected={filtro === clave} onClick={() => setFiltro(clave)}
        className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold ${filtro === clave ? (COLOR_TIPO[clave] ?? 'bg-slate-800 dark:bg-slate-200 dark:text-slate-900') + ' text-white' : 'bg-muted'}`}>{texto}</button>)}</div>

    {!lista.length ? <p className="mt-4 rounded-2xl bg-muted/50 p-4 text-center text-sm text-muted-foreground">
      {t('sinPublicaciones')}</p>
      : <ul className="mt-4 grid gap-3 sm:grid-cols-2">{lista.map((p) => <li key={p.id} className="flex flex-col rounded-2xl border border-border p-4">
        <div className="flex items-start justify-between gap-2">
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold text-white ${COLOR_TIPO[p.tipo] ?? 'bg-slate-500'}`}>{p.tipo_texto}</span>
          <span className="flex items-center gap-1">
            {p.estado === 'reservada' && <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">{t('reservada')}</span>}
            <button type="button" disabled={ocupado} onClick={() => void accion(p, 'denunciar', t('graciasAviso'))}
              className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive" aria-label={`${t('denunciar')}: ${p.titulo}`} title={t('denunciar')}>
              <Flag className="h-4 w-4" aria-hidden="true" /></button>
          </span>
        </div>
        <p className="mt-2 font-semibold">{p.titulo}</p>
        {p.precio && <p className="text-xl font-black tabular-nums text-emerald-700 dark:text-emerald-300">{dinero(p.precio, moneda)}</p>}
        {p.descripcion && <p className="mt-1 line-clamp-3 text-sm text-muted-foreground">{p.descripcion}</p>}
        <p className="mt-2 text-xs text-muted-foreground">{p.vendedor} · {p.comunidad} · {p.categoria_texto}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {p.whatsapp && <a href={enlaceWhatsapp(p.whatsapp, p.titulo, idioma, p.tipo)} target="_blank" rel="noopener noreferrer"
            className="flex items-center gap-1 rounded-xl bg-[#25D366] px-3 py-2 text-sm font-bold text-[#0B1B3A]"><MessageCircle className="h-4 w-4" aria-hidden="true" />
            {t(p.tipo === 'perdido' ? 'loTengo' : p.tipo === 'encontrado' ? 'esMio' : 'escribir')}</a>}
          <button type="button" disabled={ocupado} aria-pressed={p.me_interesa} onClick={() => void accion(p, 'interes')}
            className={`flex items-center gap-1 rounded-xl px-3 py-2 text-sm font-semibold ${p.me_interesa ? 'bg-pink-600 text-white' : 'bg-pink-50 text-pink-700 dark:bg-pink-950/40 dark:text-pink-200'}`}>
            <Heart className={`h-4 w-4 ${p.me_interesa ? 'fill-current' : ''}`} aria-hidden="true" />{p.interesados || ''}</button>
          {p.fotos > 0 && (() => { const n = (vistas[p.id] ?? 0) % p.fotos; return <button type="button" aria-label={`Ver foto ${n + 1} de ${p.fotos} de ${p.titulo}`}
            onClick={() => { setVistas({ ...vistas, [p.id]: n + 1 }); void abrirFoto(() => apiFetch<{ url: string }>(`${base}/${p.id}/fotos/${n}?comunidad_id=${comunidadId}`, opciones)); }}
            className="flex items-center gap-1 rounded-xl bg-muted px-3 py-2 text-sm font-semibold"><ImageIcon className="h-4 w-4" aria-hidden="true" />Foto {n + 1}/{p.fotos}</button>; })()}
        </div>
      </li>)}</ul>}

    {datos.mias.length > 0 && <div className="mt-5">
      <p className="font-semibold">{t('misPublicaciones')}</p>
      <ul className="mt-2 space-y-2">{datos.mias.map((p) => <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-muted/60 p-3 text-sm">
        <span className="min-w-0"><span className="block truncate font-semibold">{p.titulo}</span>
          <span className="text-xs text-muted-foreground">{idioma === 'es' ? (ESTADOS[p.estado] ?? p.estado) : ''}{idioma === 'es' ? ' · ' : ''}{t('interesados', { n: p.interesados })}</span></span>
        <span className="flex gap-2">
          {p.estado === 'publicada' && !esPerdido(p.tipo) && <button type="button" disabled={ocupado} onClick={() => void accion(p, 'reservada')} className="rounded-xl bg-amber-700 px-3 py-1.5 text-xs font-bold text-white">{t('reservada')}</button>}
          {p.estado === 'reservada' && <button type="button" disabled={ocupado} onClick={() => void accion(p, 'publicada')} className="rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white">{t('disponible')}</button>}
          {(p.estado === 'vencida' || p.estado === 'cerrada') && <button type="button" disabled={ocupado} onClick={() => void accion(p, 'renovar')} className="rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white">{t('renovar')}</button>}
          {(p.estado === 'publicada' || p.estado === 'reservada') && <button type="button" disabled={ocupado} onClick={() => void accion(p, 'cerrada')} className="rounded-xl bg-slate-600 px-3 py-1.5 text-xs font-bold text-white">{t(esPerdido(p.tipo) ? 'aparecio' : 'cerrar')}</button>}
        </span></li>)}</ul>
    </div>}
    <p className="mt-4 text-xs text-muted-foreground">{t('acordar')}</p>
  </section>;
}
