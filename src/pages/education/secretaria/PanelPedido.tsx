import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { ArrowLeft, CheckCheck, HandHeart, HeartHandshake, Loader2, Lock, Paperclip, Send, Sparkles } from 'lucide-react';

import { educationApi } from '@/api/education';
import { ViewState } from '@/components/app-shell/ViewState';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { useUser } from '@/hooks/useUser';
import { cn } from '@/lib/utils';
import { normalizeTicketReplyDelivery, sendMessage, updateTicketStatus } from '@/services/ticketService';
import type { TicketStatus } from '@/types/tickets';
import { ApiError, getErrorMessage } from '@/utils/api';
import { comoSalio, ESTADO_CERRADO, fechaLarga, leerMensajes, leerPedido, respuestasRapidas, type Pedido } from './modeloSecretaria';

interface Props {
  pedido: Pedido; slug: string | null; borrador: string; onBorrador: (texto: string) => void;
  onVolver: () => void; onCambio: () => void;
}
type Pregunta = 'cerrar' | 'cuidar' | null;
const motivoDe = (e: unknown, frase: string) => (e instanceof ApiError && e.status === 409 ? 'Alguien del equipo lo cambió recién. Ya ves la última versión.'
  : e instanceof ApiError && e.status === 403 ? 'Tu usuario no tiene permiso para hacer esto. Lo habilita quien administra la escuela.' : getErrorMessage(e, frase));

/** One request: the conversation, who takes it and the answer, without leaving the list. */
export default function PanelPedido({ pedido: resumen, slug, borrador, onBorrador, onVolver, onCambio }: Props) {
  const quieto = useMovimientoReducido(), { user } = useUser();
  const opciones = slug ? { tenantSlug: slug } : undefined;
  const charla = useRef<HTMLDivElement>(null), titulo = useRef<HTMLHeadingElement>(null), caja = useRef<HTMLTextAreaElement>(null);
  const [aviso, setAviso] = useState<{ texto: string; mal: boolean } | null>(null);
  const [pregunta, setPregunta] = useState<Pregunta>(null), [motivo, setMotivo] = useState('');

  const detalle = useQuery({ queryKey: ['education-case', slug, resumen.id], queryFn: () => educationApi.getCase(resumen.id, opciones), retry: 1, refetchInterval: 20_000 });
  const pedido = useMemo(() => leerPedido(detalle.data) ?? resumen, [detalle.data, resumen]);
  const mensajes = useMemo(() => leerMensajes(detalle.data, pedido), [detalle.data, pedido]);
  const cuantos = mensajes.length;
  useEffect(() => { const c = charla.current; if (c) c.scrollTop = c.scrollHeight; }, [cuantos]);

  const despues = () => { void detalle.refetch(); onCambio(); };
  const bien = (texto: string) => { setAviso({ texto, mal: false }); despues(); };
  const mal = (frase: string) => (e: unknown) => { setAviso({ texto: motivoDe(e, frase), mal: true }); if (e instanceof ApiError && e.status === 409) despues(); };

  const responder = useMutation({
    mutationFn: (texto: string) => sendMessage(pedido.ticketId, pedido.tipo, texto),
    onSuccess: (r) => { onBorrador(''); bien(comoSalio(normalizeTicketReplyDelivery((r as { delivery?: unknown } | null)?.delivery)?.delivery_results)); },
    onError: mal('No se pudo enviar. Tu texto sigue acá: probá de nuevo.'),
  });
  const tomar = useMutation({
    mutationFn: () => educationApi.assignCase(pedido.id, { assignee_id: user!.id!, expected_assignee_id: pedido.responsableId }, opciones),
    onSuccess: () => bien('Listo, este pedido es tuyo.'), onError: mal('No se pudo tomar el pedido. Probá de nuevo.'),
  });
  const cuidar = useMutation({
    mutationFn: (por: string) => educationApi.escalateCase(pedido.id, { sensitivity_level: 'sensitive', ...(por ? { reason: por } : {}) }, opciones),
    onSuccess: () => { setPregunta(null); setMotivo(''); bien('Quedó marcado para cuidar. La familia no ve esta marca.'); },
    onError: (e) => { setPregunta(null); mal('No se pudo marcar. Probá de nuevo.')(e); },
  });
  const cerrar = useMutation({
    mutationFn: () => updateTicketStatus(pedido.ticketId, pedido.tipo, ESTADO_CERRADO, { expectedStatus: pedido.estado as TicketStatus }),
    onSuccess: () => { setPregunta(null); bien('Pedido cerrado.'); }, onError: (e) => { setPregunta(null); mal('No se pudo cerrar. Probá de nuevo.')(e); },
  });

  const mio = pedido.responsableId !== null && pedido.responsableId === user?.id;
  const puedeCerrar = !pedido.cerrado && pedido.siguientes.includes('cerrado');
  const enviar = (e?: React.FormEvent) => { e?.preventDefault(); const t = borrador.trim(); if (t && !responder.isPending) { setAviso(null); responder.mutate(t); } };
  const usar = (frase: string) => { onBorrador(borrador.trim() ? `${borrador.trimEnd()} ${frase}` : frase); caja.current?.focus(); };

  return (
    <section aria-labelledby={`titulo-${pedido.id}`} className="flex h-full min-h-0 flex-col">
      <header className="border-b border-border p-3 sm:p-4">
        <div className="flex items-start gap-2">
          <Button type="button" variant="ghost" size="icon" onClick={onVolver} aria-label="Volver a la lista" className="h-11 w-11 shrink-0 lg:hidden"><ArrowLeft aria-hidden="true" className="h-5 w-5" /></Button>
          <div className="min-w-0 flex-1">
            <h2 ref={titulo} id={`titulo-${pedido.id}`} tabIndex={-1} className="text-balance rounded text-lg font-bold leading-snug text-foreground">{pedido.asunto}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{[`N.º ${pedido.numero}`, pedido.areaNombre, pedido.curso, pedido.familia, pedido.canal].filter(Boolean).join(', ')}</p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-1.5 gap-y-1 sm:gap-2">
          <span className={cn('inline-flex min-h-9 items-center rounded-full px-3 text-sm font-semibold', pedido.cerrado ? 'bg-muted text-foreground' : pedido.tocaResponder ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground')}>
            {pedido.cerrado ? 'Cerrado' : pedido.tocaResponder ? 'Te toca responder' : 'Respondido'}</span>
          {pedido.cerrado ? null : mio ? <span className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-foreground"><HandHeart aria-hidden="true" className="h-4 w-4 text-primary" />Lo tenés vos</span>
            : <Button type="button" variant="outline" onClick={() => { setAviso(null); tomar.mutate(); }} disabled={tomar.isPending || !user?.id} className="group min-h-11 sm:min-h-9">
              {tomar.isPending ? <Loader2 aria-hidden="true" className="mr-1.5 h-4 w-4 animate-spin motion-reduce:animate-none" /> : <HandHeart aria-hidden="true" className="mr-1.5 h-4 w-4 transition-transform group-hover:-rotate-12 motion-reduce:transform-none" />}
              {pedido.responsable ? `Lo tiene ${pedido.responsable}. Pasármelo` : 'Lo tomo yo'}</Button>}
          {pedido.cerrado || pedido.delicado ? (pedido.delicado ? <span className="inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-foreground"><HeartHandshake aria-hidden="true" className="h-4 w-4 text-destructive" />Para cuidar</span> : null)
            : <Button type="button" variant="ghost" onClick={() => setPregunta('cuidar')} className="min-h-11 px-2.5 sm:min-h-9 sm:px-4"><HeartHandshake aria-hidden="true" className="mr-1.5 h-4 w-4" /><span className="sr-only sm:not-sr-only">Marcar para cuidar</span><span aria-hidden="true" className="sm:hidden">Cuidar</span></Button>}
          {puedeCerrar ? <Button type="button" variant="ghost" onClick={() => setPregunta('cerrar')} className="min-h-11 px-2.5 sm:ml-auto sm:min-h-9 sm:px-4"><CheckCheck aria-hidden="true" className="mr-1.5 h-4 w-4" /><span className="sr-only sm:not-sr-only">Cerrar pedido</span><span aria-hidden="true" className="sm:hidden">Cerrar</span></Button> : null}
        </div>
      </header>

      <div ref={charla} role="log" aria-label="Conversación con la familia" tabIndex={0} className="flex min-h-40 flex-1 flex-col gap-2.5 overflow-y-auto bg-muted/20 p-3 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:p-4">
        {detalle.isError && !detalle.data ? <ViewState status="error" description={getErrorMessage(detalle.error, 'No pudimos traer la conversación.')} action={<Button type="button" variant="outline" onClick={() => void detalle.refetch()}>Probar de nuevo</Button>} /> : null}
        {mensajes.map((m) => m.de === 'nota'
          ? <p key={m.id} className="mx-auto flex max-w-[90%] items-center gap-1.5 text-center text-xs text-muted-foreground"><Lock aria-hidden="true" className="h-3 w-3 shrink-0" /><span><span className="sr-only">Nota del equipo: </span>{m.texto}</span></p>
          : <motion.div key={m.id} initial={quieto ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}
            className={cn('max-w-[85%] rounded-2xl px-3.5 py-2.5 shadow-sm', m.de === 'escuela' ? 'self-end rounded-tr-sm bg-primary text-primary-foreground' : 'self-start rounded-tl-sm border border-border bg-card text-foreground')}>
            <p className="text-xs font-semibold">{m.de === 'escuela' ? 'La escuela' : pedido.familia ?? 'La familia'}{m.fecha ? <span className="font-normal">, {fechaLarga(m.fecha)}</span> : null}</p>
            {m.texto ? <p className="mt-0.5 whitespace-pre-line break-words text-[0.95rem] leading-relaxed">{m.texto}</p> : null}
            {m.archivo ? <a href={m.archivo.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold underline underline-offset-2"><Paperclip aria-hidden="true" className="h-4 w-4" />{m.archivo.nombre}<span className="sr-only"> (se abre en otra pestaña)</span></a> : null}
          </motion.div>)}
      </div>

      <p role="status" className={cn('px-4 text-sm font-medium', aviso ? 'border-t border-border py-2' : 'sr-only', aviso?.mal ? 'text-destructive' : 'text-foreground')}>{aviso?.texto ?? ''}</p>

      {pedido.cerrado ? <p className="border-t border-border p-4 text-sm text-muted-foreground">Este pedido está cerrado y ya no admite respuestas.</p>
        : <form onSubmit={enviar} className="border-t border-border p-3 sm:p-4">
          <div role="group" aria-label="Respuestas para empezar" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2 [scrollbar-width:thin]">
            {respuestasRapidas(pedido.area).map((r) => <button key={r} type="button" onClick={() => usar(r)} title={r}
              className="group inline-flex min-h-11 max-w-[18rem] shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-sm text-foreground transition-colors hover:border-primary/60 hover:bg-primary/5 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:min-h-9">
              <Sparkles aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-primary transition-transform group-hover:rotate-12 motion-reduce:transform-none" /><span className="truncate">{r}</span></button>)}
          </div>
          <div className="flex items-end gap-2">
            <label className="min-w-0 flex-1"><span className="sr-only">Tu respuesta a la familia</span>
              <textarea ref={caja} value={borrador} onChange={(e) => onBorrador(e.target.value)} rows={2} placeholder="Escribile a la familia" disabled={responder.isPending}
                onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) enviar(); }}
                className="block max-h-40 min-h-[3.25rem] w-full resize-none rounded-xl border border-input bg-background px-3 py-2.5 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" /></label>
            <Button type="submit" disabled={!borrador.trim() || responder.isPending} className="group min-h-[3.25rem] px-5 font-semibold">
              {responder.isPending ? <Loader2 aria-hidden="true" className="mr-1.5 h-4 w-4 animate-spin motion-reduce:animate-none" /> : <Send aria-hidden="true" className="mr-1.5 h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 motion-reduce:transform-none" />}Enviar</Button>
          </div>
        </form>}

      <AlertDialog open={pregunta !== null} onOpenChange={(abierto) => { if (!abierto) setPregunta(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{pregunta === 'cerrar' ? '¿Cerrar este pedido?' : 'Marcar para cuidar'}</AlertDialogTitle>
            <AlertDialogDescription>{pregunta === 'cerrar' ? 'No se puede volver a abrir. Si la familia escribió por WhatsApp, puede recibir el aviso de que quedó resuelto.'
              : 'Queda señalado para que lo atienda la persona indicada. Solo lo ve el equipo.'}</AlertDialogDescription>
          </AlertDialogHeader>
          {pregunta === 'cuidar' ? <label className="grid gap-1.5 text-sm font-semibold text-foreground">¿Por qué? (si querés)
            <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} maxLength={400} className="w-full rounded-xl border border-input bg-background px-3 py-2 text-base font-normal focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" /></label> : null}
          <AlertDialogFooter><AlertDialogCancel className="min-h-11">Volver</AlertDialogCancel>
            <Button type="button" className="min-h-11" disabled={cerrar.isPending || cuidar.isPending} onClick={() => { setAviso(null); if (pregunta === 'cerrar') cerrar.mutate(); else cuidar.mutate(motivo.trim()); }}>{pregunta === 'cerrar' ? 'Cerrar pedido' : 'Marcar para cuidar'}</Button></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
