import React, { useId, useState } from 'react';
import { Car, PawPrint, Plus, Trash2 } from 'lucide-react';
import { apiFetch } from '@/utils/api';
import { traducir } from './idioma';
import type { Clave, Idioma } from './idioma';

export interface Registro { id: number; tipo: 'vehiculo' | 'mascota'; nombre: string; detalle: string | null; emoji: string }

/** «Mis vehículos y mascotas»: what the gate and the administration need to know about the unit. */
export default function MiUnidad({ token, comunidadId, registros, opciones, idioma = 'es', onCambio }: {
  token: string; comunidadId: number; registros: Registro[]; opciones: Record<string, unknown>; idioma?: Idioma; onCambio: (lista: Registro[]) => void;
}) {
  const id = useId();
  const t = (clave: Clave) => traducir(idioma, clave);
  const base = `/api/v1/comunidades/vecino/${encodeURIComponent(token)}/registros`;
  const [form, setForm] = useState<null | { tipo: 'vehiculo' | 'mascota'; nombre: string; detalle: string }>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const guardar = async (event: React.FormEvent) => {
    event.preventDefault(); if (!form) return;
    setOcupado(true); setError(null);
    try {
      const { registro } = await apiFetch<{ registro: Registro }>(base, { ...opciones, method: 'POST', body: { comunidad_id: comunidadId, ...form, detalle: form.detalle || undefined } });
      onCambio([...registros, registro]); setForm(null);
    } catch (e) {
      setError((e as { body?: { reason_code?: string } })?.body?.reason_code === 'registro_patente_invalida' ? t('patenteInvalida') : t('noSePudo'));
    } finally { setOcupado(false); }
  };
  const quitar = async (r: Registro) => {
    setOcupado(true);
    try { await apiFetch(`${base}/${r.id}/quitar`, { ...opciones, method: 'POST', body: { comunidad_id: comunidadId } }); onCambio(registros.filter((x) => x.id !== r.id)); }
    catch { setError(t('noSePudo')); } finally { setOcupado(false); }
  };

  return <section id="mi-unidad" aria-labelledby={`${id}-t`} className="scroll-mt-24 rounded-3xl bg-card p-5 shadow-sm">
    <h2 id={`${id}-t`} className="flex items-center gap-2 text-lg font-bold">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-600 text-white"><Car className="h-5 w-5" aria-hidden="true" /></span>{t('vehiculosMascotas')}</h2>
    <p className="mt-1 text-sm text-muted-foreground">{t('vehiculosLead')}</p>
    {!!registros.length && <ul className="mt-3 grid gap-2 sm:grid-cols-2">{registros.map((r) => <li key={r.id} className="flex items-center gap-3 rounded-2xl bg-cyan-50 p-3 dark:bg-cyan-950/30">
      <span className="text-2xl" aria-hidden="true">{r.emoji}</span>
      <span className="min-w-0 flex-1"><span className={`block font-bold ${r.tipo === 'vehiculo' ? 'font-mono tracking-widest' : ''}`}>{r.nombre}</span>
        {r.detalle && <span className="block truncate text-xs text-muted-foreground">{r.detalle}</span>}</span>
      <button type="button" disabled={ocupado} onClick={() => void quitar(r)} aria-label={`${t('quitar')}: ${r.nombre}`} className="rounded-full p-1.5 text-muted-foreground hover:text-destructive">
        <Trash2 className="h-4 w-4" aria-hidden="true" /></button></li>)}</ul>}
    {!form ? <div className="mt-3 grid grid-cols-2 gap-2">
      <button type="button" onClick={() => setForm({ tipo: 'vehiculo', nombre: '', detalle: '' })} className="flex items-center justify-center gap-2 rounded-2xl bg-cyan-600 px-3 py-3 text-sm font-bold text-white hover:bg-cyan-700">
        <Plus className="h-4 w-4" aria-hidden="true" /><Car className="h-4 w-4" aria-hidden="true" />{t('agregarVehiculo')}</button>
      <button type="button" onClick={() => setForm({ tipo: 'mascota', nombre: '', detalle: '' })} className="flex items-center justify-center gap-2 rounded-2xl bg-pink-500 px-3 py-3 text-sm font-bold text-white hover:bg-pink-600">
        <Plus className="h-4 w-4" aria-hidden="true" /><PawPrint className="h-4 w-4" aria-hidden="true" />{t('agregarMascota')}</button>
    </div> : <form onSubmit={guardar} className="mt-3 grid gap-2 rounded-2xl bg-muted/60 p-3">
      <input aria-label={form.tipo === 'vehiculo' ? t('patente') : t('nombreMascota')} required maxLength={form.tipo === 'vehiculo' ? 10 : 40} value={form.nombre}
        onChange={(e) => setForm({ ...form, nombre: form.tipo === 'vehiculo' ? e.target.value.toUpperCase() : e.target.value })}
        placeholder={form.tipo === 'vehiculo' ? 'AB 123 CD' : 'Toby'} className={`h-11 rounded-xl border border-input bg-background px-3 ${form.tipo === 'vehiculo' ? 'font-mono tracking-widest' : ''}`} />
      <input aria-label={t('detalleRegistro')} maxLength={120} value={form.detalle} onChange={(e) => setForm({ ...form, detalle: e.target.value })}
        placeholder={form.tipo === 'vehiculo' ? t('ejemploVehiculo') : t('ejemploMascota')} className="h-11 rounded-xl border border-input bg-background px-3" />
      <div className="flex gap-2"><button type="submit" disabled={ocupado} className="flex-1 rounded-xl bg-cyan-600 py-2.5 font-bold text-white disabled:opacity-60">{t('guardarEvento')}</button>
        <button type="button" onClick={() => setForm(null)} className="rounded-xl px-4 py-2.5 text-sm">{t('cancelar')}</button></div>
    </form>}
    {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
  </section>;
}
