import React from 'react';
import { ArrowRight } from 'lucide-react';

export interface AccesoInicio { id: string; title: string; description: string; icon: React.ComponentType<{ className?: string }>; enabled?: boolean }

/** Every place this person can go to, one tile each, without leaving the first screen. */
export default function AccesosInicio<T extends AccesoInicio>({ items, onOpen, children }: { items: T[]; onOpen: (item: T) => void; children?: React.ReactNode }) {
  if (!items.length && !children) return null;
  return (
    <section aria-label="Ir a" className="grid gap-3">
      {items.length ? <ul className="grid grid-cols-2 gap-2">
        {items.map((item) => { const Icono = item.icon; return (
          <li key={item.id}><button type="button" disabled={item.enabled === false} onClick={() => onOpen(item)} title={item.description}
            className="group flex h-full min-h-14 w-full items-center gap-2 rounded-xl border border-border/70 bg-card p-2 text-left shadow-sm transition-[border-color,transform,box-shadow] hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-50 motion-reduce:transform-none sm:min-h-16 sm:gap-3 sm:p-3">
            <span aria-hidden="true" className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary transition-transform sm:h-9 sm:w-9 group-hover:scale-110 motion-reduce:transform-none"><Icono className="h-[1.15rem] w-[1.15rem]" /></span>
            <span className="min-w-0 flex-1"><span className="block text-[0.8125rem] font-semibold leading-snug text-foreground sm:text-sm">{item.title}</span><span className="hidden text-xs leading-snug text-muted-foreground sm:line-clamp-2">{item.description}</span></span>
            <ArrowRight aria-hidden="true" className="hidden h-4 w-4 shrink-0 text-primary transition-transform group-hover:translate-x-1 motion-reduce:transform-none sm:block" />
          </button></li>); })}
      </ul> : null}
      {children}
    </section>
  );
}
