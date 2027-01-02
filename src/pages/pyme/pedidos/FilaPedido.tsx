import React from 'react';
import type { LucideIcon } from 'lucide-react';

import { cn } from '@/lib/utils';
import { numeroDePedido } from './numeroDePedido';

interface Props {
  id: string | number; cliente: string; detalle: string; cuando: string; total: string;
  estado: { nombre: string; color: string }; canal: { nombre: string; icono: LucideIcon };
  elegido: boolean; posicion: number; tabIndex: number; onAbrir: () => void; onKeyDown?: React.KeyboardEventHandler<HTMLButtonElement>;
  /** What the assistant read, when the order came from a photo, an audio or a list. */
  marca?: { nombre: string; tono: 'revisar' | 'lista' | 'asistida' } | null; nota?: React.ReactNode;
}

const TONO = { revisar: 'border-amber-500/50 bg-amber-500/10 text-amber-800 dark:text-amber-200', lista: 'border-emerald-500/50 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200', asistida: 'border-primary/40 bg-primary/10 text-foreground' };

/** One order in two lines: who, how much, when and in what state. The rest is one click away. */
export function FilaPedido({ id, cliente, detalle, cuando, total, estado, canal, elegido, posicion, tabIndex, onAbrir, onKeyDown, marca, nota }: Props) {
  const Canal = canal.icono;
  return (
    <button type="button" aria-label={`Abrir pedido ${id}`} aria-pressed={elegido} tabIndex={tabIndex} data-pedido-posicion={posicion} onClick={onAbrir} onKeyDown={onKeyDown}
      className={cn('block w-full rounded-xl border px-3 py-2.5 text-left transition-[background-color,border-color,transform] active:scale-[0.99] motion-reduce:transform-none', elegido ? 'border-primary bg-primary/5' : 'border-transparent hover:border-border hover:bg-muted/50')}>
      <span className="flex items-start justify-between gap-3">
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-foreground">{cliente}</span>
          <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground"><Canal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /><span className="sr-only">{canal.nombre}. </span><span className="truncate"><span className="tabular-nums">#{numeroDePedido(id)}</span> · {detalle}</span></span>
        </span>
        <span className="shrink-0 text-right">
          <span className="block text-sm font-bold tabular-nums text-foreground">{total}</span>
          <span className="block text-xs tabular-nums text-muted-foreground">{cuando}</span>
        </span>
      </span>
      <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
        <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium', estado.color)}>{estado.nombre}</span>
        {marca ? <span className={cn('inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium', TONO[marca.tono])}>{marca.nombre}</span> : null}
      </span>
      {nota ? <span className="mt-1.5 block text-xs leading-5 text-muted-foreground">{nota}</span> : null}
    </button>
  );
}
