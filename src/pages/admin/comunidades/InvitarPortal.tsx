import React, { useId, useState } from 'react';
import { CheckCircle2, Download, MessageCircle, Send, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { mensaje, panel } from './comunidadesApi';

interface Invitacion { persona_id: number; nombre: string; unidad: string; telefono: string; url: string; mensaje: string }

const CLAVE = (comunidadId: number) => `chatboc.comunidades.invitados.${comunidadId}`;
const leer = (comunidadId: number): number[] => {
  try { const v = JSON.parse(window.localStorage.getItem(CLAVE(comunidadId)) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
};

/** A spreadsheet of who got which link: name, unit and link, one per line. */
export const csvInvitaciones = (filas: Pick<Invitacion, 'nombre' | 'unidad' | 'url'>[]) =>
  ['Nombre;Unidad;Enlace', ...filas.map((f) => [f.nombre, f.unidad, f.url].map((c) => `"${c.replace(/"/g, '""')}"`).join(';'))].join('\n');

/** «Invitar a todos al portal»: one tap per neighbour opens WhatsApp with their own link, ticked off as you go. */
export default function InvitarPortal({ comunidadId, comunidad }: { comunidadId: number; comunidad: string }) {
  const id = useId();
  const [filas, setFilas] = useState<Invitacion[] | null>(null);
  const [sinTelefono, setSinTelefono] = useState(0);
  const [enviados, setEnviados] = useState<number[]>(() => leer(comunidadId));
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const abrir = async () => {
    setOcupado(true); setError(null);
    try {
      const datos = await panel<{ invitaciones: Invitacion[]; sin_telefono: number }>(`/api/v1/comunidades/${comunidadId}/portal/invitaciones`);
      setFilas(datos.invitaciones); setSinTelefono(datos.sin_telefono);
    } catch (e) { setError(mensaje(e)); } finally { setOcupado(false); }
  };
  const marcar = (personaId: number) => {
    const nuevos = Array.from(new Set([...enviados, personaId]));
    setEnviados(nuevos);
    try { window.localStorage.setItem(CLAVE(comunidadId), JSON.stringify(nuevos)); } catch { /* ignore */ }
  };
  const descargar = () => {
    if (!filas) return;
    const blob = new Blob(['﻿' + csvInvitaciones(filas)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `Portal ${comunidad}.csv`; a.click();
    URL.revokeObjectURL(a.href);
  };

  const hechos = filas ? filas.filter((f) => enviados.includes(f.persona_id)).length : 0;
  if (!filas) return <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl bg-gradient-to-r from-indigo-500/10 to-emerald-500/10 p-4">
    <div className="min-w-0 flex-1"><p className="font-semibold">Invitá a los vecinos a su portal</p>
      <p className="text-sm text-foreground/80">Cada uno recibe su enlace personal: cuenta, gastos, obras, votaciones, mercado y oficios.</p></div>
    <Button type="button" onClick={() => void abrir()} disabled={ocupado} className="gap-2"><Send className="h-4 w-4" aria-hidden="true" />Invitar a todos</Button>
    {error && <p role="alert" className="w-full text-sm text-destructive">{error}</p>}
  </div>;

  return <section aria-labelledby={`${id}-t`} className="mt-4 rounded-2xl border border-border bg-card p-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 id={`${id}-t`} className="font-semibold">Invitaciones al portal · {hechos} de {filas.length} enviadas</h3>
      <span className="flex gap-2">
        {filas.length > 0 && <Button type="button" size="sm" variant="outline" onClick={descargar} className="gap-1"><Download className="h-4 w-4" aria-hidden="true" />Planilla</Button>}
        <Button type="button" size="sm" variant="ghost" onClick={() => setFilas(null)} aria-label="Cerrar invitaciones"><X className="h-4 w-4" aria-hidden="true" /></Button>
      </span>
    </div>
    <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={hechos} aria-valuemin={0} aria-valuemax={filas.length} aria-label="Invitaciones enviadas">
      <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${filas.length ? (hechos * 100) / filas.length : 0}%` }} /></div>
    {sinTelefono > 0 && <p className="mt-2 text-sm text-muted-foreground">{sinTelefono} {sinTelefono === 1 ? 'persona no tiene' : 'personas no tienen'} teléfono cargado: sumalo en la planilla de personas para invitarlas.</p>}
    {!filas.length ? <p className="mt-3 text-sm text-muted-foreground">Todavía nadie tiene teléfono cargado en esta comunidad.</p>
      : <ul className="mt-3 divide-y divide-border">{filas.map((f) => {
        const listo = enviados.includes(f.persona_id);
        return <li key={f.persona_id} className="flex items-center justify-between gap-3 py-2 text-sm">
          <span className="min-w-0"><span className="font-medium">{f.nombre}</span> <span className="text-muted-foreground">· {f.unidad}</span></span>
          <a href={`https://wa.me/${f.telefono.replace(/\D/g, '')}?text=${encodeURIComponent(f.mensaje)}`} target="_blank" rel="noopener noreferrer" onClick={() => marcar(f.persona_id)}
            className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold ${listo ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300' : 'bg-[#25D366] text-[#0B1B3A]'}`}>
            {listo ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> : <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />}{listo ? 'Enviada' : 'Enviar'}</a>
        </li>;
      })}</ul>}
  </section>;
}
