import React, { useEffect, useState } from 'react';
import { ArrowLeft, Copy, ExternalLink, Loader2, Mail, MessageCircle, Phone, ShoppingBag, UserSearch } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { fechaCorta } from '@/utils/tiempoRelativo';
import { efectoEtapa, ETAPAS, nombreEtapa, tonoEtapa } from './etapas';

export interface EventoHistorial { event?: string; event_type?: string; stage?: string; to?: string; note?: string | null; created_at?: string; at?: string }
export interface DatosFicha { nombre: string; organizacion: string; numero: string; origen: string; pedido: string; telefono: string; correo: string; etapa: string }
interface Props {
  ficha: DatosFicha; eventos: EventoHistorial[]; nota: string; onNota: (texto: string) => void; onGuardarNota: () => Promise<void> | void;
  onEtapa: (etapa: string, nota: string) => Promise<boolean>; onWhatsApp: () => void; onCopiar: (texto: string, aviso: string) => void;
  onAbrirCaso?: () => void; onAbrirPedido?: () => void; onVolver: () => void;
  sugerencias: Array<{ nombre: string; puntaje: string }>; onSugerir?: (pedido: { categoria: string; zona: string }) => Promise<void>;
}
const EVENTOS: Record<string, string> = {
  stage_update: 'Cambió de etapa', bulk_stage_update: 'Cambió de etapa', tenant_stage_update: 'Cambió de etapa', tenant_bulk_stage_update: 'Cambió de etapa',
  note: 'Nota', tenant_note: 'Nota', playbook_followup_queued: 'Quedó anotado para retomar',
};
const nombreEvento = (e: EventoHistorial) => { const clave = (e.event_type || e.event || '').toLowerCase(); return EVENTOS[clave] ?? (clave ? clave.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase()) : e.note ? 'Nota' : 'Movimiento'); };
const campo = 'min-h-11 w-full rounded-xl border border-input bg-background px-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary sm:text-sm';

/** Everything about one deal: how to reach the person, where it stands and what was said. */
export default function FichaOportunidad({ ficha, eventos, nota, onNota, onGuardarNota, onEtapa, onWhatsApp, onCopiar, onAbrirCaso, onAbrirPedido, onVolver, sugerencias, onSugerir }: Props) {
  const [etapa, setEtapa] = useState(ficha.etapa), [motivo, setMotivo] = useState(''), [guardando, setGuardando] = useState<'etapa' | 'nota' | 'sugerir' | null>(null), [pedido, setPedido] = useState({ categoria: '', zona: '' });
  useEffect(() => { setEtapa(ficha.etapa); setMotivo(''); }, [ficha.etapa, ficha.numero]);
  const cambio = etapa !== ficha.etapa;
  const hacer = async (que: 'etapa' | 'nota' | 'sugerir', tarea: () => Promise<unknown> | unknown) => { setGuardando(que); try { await tarea(); } finally { setGuardando(null); } };
  const espera = (que: typeof guardando) => guardando === que ? <Loader2 aria-hidden="true" className="mr-1.5 h-4 w-4 animate-spin motion-reduce:animate-none" /> : null;
  return (
    <article aria-labelledby="ficha-oportunidad" className="flex h-full min-h-0 flex-col">
      <header className="flex items-start gap-2 border-b border-border p-4">
        <Button type="button" variant="ghost" size="icon" onClick={onVolver} aria-label="Volver a la lista" className="h-11 w-11 shrink-0 lg:hidden"><ArrowLeft aria-hidden="true" className="h-5 w-5" /></Button>
        <div className="min-w-0 flex-1"><h2 id="ficha-oportunidad" tabIndex={-1} className="text-balance rounded text-lg font-bold leading-snug text-foreground">{ficha.nombre}</h2>
          <p className="text-sm text-muted-foreground">{[ficha.organizacion, ficha.numero && `caso n.º ${ficha.numero}`, ficha.origen].filter(Boolean).join(', ')}</p></div>
        <span className={cn('whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold', tonoEtapa(ficha.etapa))}>{nombreEtapa(ficha.etapa)}</span>
      </header>
      <div className="grid min-h-0 flex-1 content-start gap-5 overflow-y-auto p-4">
        <div className="grid grid-cols-2 gap-2">
          {ficha.telefono ? <Button type="button" onClick={onWhatsApp} className="group min-h-11 bg-emerald-700 text-white hover:bg-emerald-800"><MessageCircle aria-hidden="true" className="mr-1.5 h-4 w-4 transition-transform group-hover:-rotate-12 motion-reduce:transform-none" />WhatsApp</Button> : null}
          {ficha.correo ? <Button asChild variant="outline" className="min-h-11"><a href={`mailto:${ficha.correo}`}><Mail aria-hidden="true" className="mr-1.5 h-4 w-4" />Correo</a></Button> : null}
          {ficha.telefono ? <Button type="button" variant="outline" className="min-h-11" onClick={() => onCopiar(ficha.telefono, 'Teléfono copiado')}><Phone aria-hidden="true" className="mr-1.5 h-4 w-4" />Copiar teléfono</Button> : null}
          {ficha.correo || ficha.telefono ? <Button type="button" variant="outline" className="min-h-11" onClick={() => onCopiar([ficha.correo, ficha.telefono].filter(Boolean).join(' | '), 'Datos copiados')}><Copy aria-hidden="true" className="mr-1.5 h-4 w-4" />Copiar datos</Button> : <p className="col-span-2 text-sm text-muted-foreground">No dejó teléfono ni correo.</p>}
          {onAbrirCaso ? <Button type="button" variant="outline" className="min-h-11" onClick={onAbrirCaso}><ExternalLink aria-hidden="true" className="mr-1.5 h-4 w-4" />Abrir caso</Button> : null}
          {onAbrirPedido ? <Button type="button" variant="outline" className="min-h-11" onClick={onAbrirPedido}><ShoppingBag aria-hidden="true" className="mr-1.5 h-4 w-4" />Abrir pedido {ficha.pedido}</Button> : null}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); if (cambio && !guardando) void hacer('etapa', async () => { if (await onEtapa(etapa, motivo.trim())) setMotivo(''); }); }} className="grid gap-2">
          <label className="grid gap-1.5 text-sm font-semibold text-foreground">Etapa
            <select value={etapa} onChange={(e) => setEtapa(e.target.value)} className={cn(campo, 'font-normal')}>{ETAPAS.some((x) => x.id === ficha.etapa) ? null : <option value={ficha.etapa}>{nombreEtapa(ficha.etapa)}</option>}{ETAPAS.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></label>
          {cambio ? <><p className="text-sm text-foreground">{efectoEtapa(etapa)}</p><label className="grid gap-1.5 text-sm font-semibold text-foreground">¿Qué pasó? (si querés)<input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={400} className={cn(campo, 'font-normal')} /></label>
            <div className="flex gap-2"><Button type="submit" className="min-h-11" disabled={guardando !== null}>{espera('etapa')}Pasar a {nombreEtapa(etapa)}</Button><Button type="button" variant="ghost" className="min-h-11" onClick={() => setEtapa(ficha.etapa)}>Cancelar</Button></div></> : null}
        </form>
        {onSugerir ? <details className="rounded-xl border border-border"><summary className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-3 text-sm font-semibold text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"><UserSearch aria-hidden="true" className="h-4 w-4 text-primary" />¿Quién puede atenderlo?</summary>
          <form className="grid gap-2 p-3 pt-1" onSubmit={(e) => { e.preventDefault(); if (!guardando) void hacer('sugerir', () => onSugerir(pedido)); }}>
            <div className="grid grid-cols-2 gap-2"><label className="grid gap-1 text-sm">Tema<input value={pedido.categoria} onChange={(e) => setPedido({ ...pedido, categoria: e.target.value })} className={campo} /></label><label className="grid gap-1 text-sm">Zona<input value={pedido.zona} onChange={(e) => setPedido({ ...pedido, zona: e.target.value })} className={campo} /></label></div>
            <Button type="submit" variant="outline" className="min-h-11 justify-self-start" disabled={guardando !== null}>{espera('sugerir')}Sugerir responsable</Button>
            {sugerencias.length ? <ol className="grid gap-1 text-sm text-foreground">{sugerencias.map((s, i) => <li key={`${s.nombre}-${i}`} className="flex justify-between gap-2 rounded-lg bg-muted/60 px-3 py-2"><span>{s.nombre}</span><span className="text-muted-foreground">{s.puntaje}</span></li>)}</ol> : null}
          </form></details> : null}
        <section aria-label="Historial" className="grid gap-3">
          <h3 className="text-sm font-semibold text-foreground">Historial</h3>
          <form onSubmit={(e) => { e.preventDefault(); if (nota.trim() && !guardando) void hacer('nota', onGuardarNota); }} className="flex gap-2">
            <label className="min-w-0 flex-1"><span className="sr-only">Nota</span><input value={nota} onChange={(e) => onNota(e.target.value)} placeholder="Agregar nota" className={campo} /></label>
            <Button type="submit" variant="outline" className="min-h-11" disabled={!nota.trim() || guardando !== null}>{espera('nota')}Guardar</Button></form>
          {eventos.length ? <ol className="grid gap-3 border-l-2 border-border pl-4">{[...eventos].reverse().map((e, i) => <li key={`${e.created_at ?? e.at ?? ''}-${i}`} className="relative text-sm">
            <span aria-hidden="true" className="absolute -left-[1.33rem] top-1.5 h-2.5 w-2.5 rounded-full bg-primary" /><p className="font-medium text-foreground">{nombreEvento(e)}{e.to || e.stage ? `: ${nombreEtapa(e.to || e.stage)}` : ''}</p>{e.note ? <p className="text-foreground">{e.note}</p> : null}<p className="text-xs text-muted-foreground">{fechaCorta(e.created_at ?? e.at)}</p></li>)}</ol>
            : <p className="text-sm text-muted-foreground">Todavía no hay movimientos anotados.</p>}
        </section>
      </div>
    </article>
  );
}
