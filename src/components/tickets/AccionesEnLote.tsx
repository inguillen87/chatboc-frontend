import React, { useMemo, useRef, useState } from 'react';
import { ChevronDown, CircleDot, Loader2, UserRound } from 'lucide-react';

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useAssignableAgents } from '@/hooks/useAssignableAgents';
import { assignTicketToAgent, isTenantTicketV2, updateTicketStatus, type AssignableAgent } from '@/services/ticketService';
import type { Ticket, TicketStatus } from '@/types/tickets';
import { formatTicketStatusLabel, getPublishedTicketTransitions } from '@/utils/ticketStatus';
import { cn } from '@/lib/utils';

/** What is needed to act on a case: the rows of the inbox have it, and so do the similar cases. */
export type CasoDeLote = Partial<Ticket> & Pick<Ticket, 'id' | 'tipo' | 'estado'> & Record<string, any>;
export interface ResultadoDeLote { bien: CasoDeLote[]; mal: Array<{ caso: CasoDeLote; motivo: string }> }

const motivoDe = (error: unknown) => {
  const status = (error as { status?: number } | null)?.status;
  if (status === 409) return 'cambió mientras tanto';
  if (status === 403 || status === 404) return 'no tenés permiso';
  if (status === 422) return 'ese paso no corresponde';
  return 'no respondió el servidor';
};

/** A few at a time: fast for the person, gentle with the server. One that fails never stops the rest. */
export async function ejecutarEnLote(casos: CasoDeLote[], hacer: (caso: CasoDeLote) => Promise<unknown>, alAvanzar?: (hechos: number) => void, juntos = 3): Promise<ResultadoDeLote> {
  const resultado: ResultadoDeLote = { bien: [], mal: [] };
  const cola = [...casos];
  const trabajar = async () => {
    for (let caso = cola.shift(); caso; caso = cola.shift()) {
      try { await hacer(caso); resultado.bien.push(caso); } catch (error) { resultado.mal.push({ caso, motivo: motivoDe(error) }); }
      alAvanzar?.(resultado.bien.length + resultado.mal.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(juntos, casos.length) }, trabajar));
  return resultado;
}

/** The next steps every chosen case can take. */
export const pasosEnComun = (casos: CasoDeLote[]): TicketStatus[] => casos.length
  ? (casos.map((caso) => getPublishedTicketTransitions(caso as never) as TicketStatus[]).reduce((a, b) => a.filter((x) => b.includes(x))))
  : [];

const cuantos = (n: number) => (n === 1 ? '1 caso' : `${n} casos`);

interface Props {
  casos: CasoDeLote[];
  /** Shows the change at once; called again with the previous values when the server refuses it. */
  onCambio: (id: number, cambios: Partial<Ticket>) => void;
  onListo?: (resultado: ResultadoDeLote) => void;
  className?: string;
}

/** «Cambiar estado» and «Asignar» for several cases in one go, telling exactly which ones did not change. */
export function AccionesEnLote({ casos, onCambio, onListo, className }: Props) {
  const tipo = casos[0]?.tipo;
  const { agents, loading: buscandoEquipo } = useAssignableAgents(tipo);
  const pasos = useMemo(() => pasosEnComun(casos), [casos]);
  const sePuedenAsignar = casos.length > 0 && casos.every((caso) => caso.tipo === tipo && !isTenantTicketV2(caso));
  const [porConfirmar, setPorConfirmar] = useState<TicketStatus | null>(null);
  const [avance, setAvance] = useState<{ hechos: number; total: number } | null>(null);
  const [mensaje, setMensaje] = useState<{ texto: string; mal: ResultadoDeLote['mal'] } | null>(null);
  const trabajando = useRef(false);

  const correr = async (hacer: (caso: CasoDeLote) => Promise<unknown>, logrado: (n: number) => string) => {
    if (trabajando.current || !casos.length) return;
    trabajando.current = true;
    setMensaje(null);
    setAvance({ hechos: 0, total: casos.length });
    const resultado = await ejecutarEnLote(casos, hacer, (hechos) => setAvance({ hechos, total: casos.length }));
    trabajando.current = false;
    setAvance(null);
    setMensaje({ texto: resultado.bien.length ? logrado(resultado.bien.length) : 'No se pudo cambiar ninguno.', mal: resultado.mal });
    onListo?.(resultado);
  };

  const cambiarEstado = (estado: TicketStatus) => correr(async (caso) => {
    onCambio(caso.id, { estado });
    try {
      const guardado = await updateTicketStatus(caso.id, caso.tipo, estado, { ticket: caso, expectedStatus: caso.estado });
      onCambio(caso.id, { estado: (guardado.estado || estado) as TicketStatus, next_states: guardado.next_states, workflow: guardado.workflow });
    } catch (error) { onCambio(caso.id, { estado: caso.estado }); throw error; }
  }, (n) => `${cuantos(n)} ${n === 1 ? 'pasó' : 'pasaron'} a ${formatTicketStatusLabel(estado)}.`);

  const asignar = (persona: AssignableAgent) => correr(async (caso) => {
    await assignTicketToAgent(caso.id, caso.tipo, persona.id);
    onCambio(caso.id, { assignedAgent: persona, assigned_user_id: persona.id } as Partial<Ticket>);
  }, (n) => `${cuantos(n)} ${n === 1 ? 'quedó' : 'quedaron'} a cargo de ${persona.nombre_usuario}.`);

  return (
    <div className={cn('space-y-2', className)}>
      <div className="grid grid-cols-2 gap-1.5">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" size="sm" className="min-h-11 justify-between gap-1 px-2.5 text-xs" disabled={Boolean(avance) || !pasos.length} title={casos.length && !pasos.length ? 'Los casos elegidos no comparten un próximo estado' : undefined}>
              <span className="inline-flex items-center gap-1.5"><CircleDot className="h-4 w-4" aria-hidden="true" />Estado</span><ChevronDown className="h-4 w-4" aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {pasos.map((estado) => <DropdownMenuItem key={estado} className="min-h-10" onSelect={() => setPorConfirmar(estado)}>Pasar a {formatTicketStatusLabel(estado)}</DropdownMenuItem>)}
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="outline" size="sm" className="min-h-11 justify-between gap-1 px-2.5 text-xs" disabled={Boolean(avance) || !sePuedenAsignar || (!agents.length && !buscandoEquipo)}>
              <span className="inline-flex items-center gap-1.5"><UserRound className="h-4 w-4" aria-hidden="true" />Asignar</span><ChevronDown className="h-4 w-4" aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="max-h-72 overflow-y-auto">
            {agents.map((persona) => <DropdownMenuItem key={persona.id} className="min-h-10 justify-between gap-4" onSelect={() => void asignar(persona)}>
              {persona.nombre_usuario}{typeof persona.abiertos === 'number' ? <span className="text-xs tabular-nums text-muted-foreground">{persona.abiertos} abiertos</span> : null}</DropdownMenuItem>)}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {casos.length > 1 && !pasos.length && !avance && !mensaje ? <p className="text-xs text-muted-foreground">Estos casos no comparten un próximo estado.</p> : null}
      {avance ? (
        <div className="space-y-1">
          <div role="progressbar" aria-label="Avance" aria-valuemin={0} aria-valuemax={avance.total} aria-valuenow={avance.hechos} className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary transition-[width] duration-200 motion-reduce:transition-none" style={{ width: `${Math.max(6, (avance.hechos / avance.total) * 100)}%` }} /></div>
          <p className="flex items-center gap-1.5 text-xs tabular-nums text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />{avance.hechos} de {avance.total}</p>
        </div>
      ) : null}
      <div role="status" aria-live="polite">
        {mensaje ? (
          <div className={cn('rounded-lg border px-3 py-2 text-xs text-foreground', mensaje.mal.length ? 'border-amber-500/40 bg-amber-500/10' : 'border-emerald-500/40 bg-emerald-500/10')}>
            <p className="font-medium">{mensaje.texto}</p>
            {mensaje.mal.length ? <ul className="mt-1 max-h-24 space-y-0.5 overflow-y-auto">{mensaje.mal.map(({ caso, motivo }) => <li key={caso.id} className="flex flex-wrap gap-x-1"><span className="font-semibold tabular-nums">{caso.nro_ticket || `#${caso.id}`}</span>{motivo}</li>)}</ul> : null}
          </div>
        ) : null}
      </div>
      <AlertDialog open={porConfirmar !== null} onOpenChange={(abierto) => { if (!abierto) setPorConfirmar(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Pasar {cuantos(casos.length)} a {porConfirmar ? formatTicketStatusLabel(porConfirmar) : ''}?</AlertDialogTitle>
            <AlertDialogDescription>Cada persona recibe el mismo aviso que si cambiaras su caso de a uno.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11">Volver</AlertDialogCancel>
            <AlertDialogAction className="min-h-11" onClick={() => { const estado = porConfirmar; setPorConfirmar(null); if (estado) void cambiarEstado(estado); }}>Sí, cambiar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
