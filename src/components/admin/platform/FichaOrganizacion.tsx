import React from 'react';
import { ArrowLeft, X, type LucideIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface AccionFicha { id: string; label: string; icon: LucideIcon; onClick: () => void; disabled?: boolean }
interface Props { nombre: string; datos: Array<{ nombre: string; valor: string }>; activa: boolean | null; cargando: boolean; error: string | null; acciones: AccionFicha[]; onCerrar: () => void }

/** One organization beside the list: who runs it and everything that can be done with it. */
export default function FichaOrganizacion({ nombre, datos, activa, cargando, error, acciones, onCerrar }: Props) {
  return (
    <section className="platform-panel lg:sticky lg:top-20" aria-labelledby="platform-profile-title" data-testid="platform-organization-profile">
      <header className="flex items-start gap-2 border-b border-border p-4">
        <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0 lg:hidden" aria-label="Volver a la lista" onClick={onCerrar}><ArrowLeft aria-hidden="true" className="h-5 w-5" /></Button>
        <div className="min-w-0 flex-1"><h2 id="platform-profile-title" tabIndex={-1} className="break-words !text-lg">{nombre}</h2>
          {activa === null ? null : <span className={cn('platform-status mt-1', activa ? 'is-active' : 'is-inactive')}>{activa ? 'Activa' : 'Inactiva'}</span>}</div>
        <Button variant="ghost" size="icon" className="hidden h-11 w-11 shrink-0 lg:inline-flex" aria-label="Cerrar ficha" onClick={onCerrar}><X aria-hidden="true" className="h-5 w-5" /></Button>
      </header>
      {error ? <p role="alert" className="p-4 text-sm font-medium text-destructive">{error}</p> : cargando && !datos.length ? <p role="status" className="p-4 text-sm text-muted-foreground">Trayendo la ficha…</p>
        : <dl className="grid grid-cols-2 gap-x-4 gap-y-3 p-4">{datos.map((d) => <div key={d.nombre} className="min-w-0"><dt className="text-xs text-muted-foreground">{d.nombre}</dt><dd className="break-words text-sm font-medium text-foreground">{d.valor}</dd></div>)}</dl>}
      {acciones.length ? <ul className="grid grid-cols-2 gap-2 border-t border-border p-4">{acciones.map(({ id, label, icon: Icono, onClick, disabled }) => <li key={id}><button type="button" disabled={disabled} onClick={onClick}
        className="group flex h-full min-h-16 w-full flex-col items-start gap-1.5 rounded-xl border border-border bg-card p-3 text-left text-sm font-medium text-foreground transition-[border-color,transform,box-shadow] hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-50 motion-reduce:transform-none">
        <Icono aria-hidden="true" className="h-5 w-5 text-primary transition-transform group-hover:scale-110 motion-reduce:transform-none" />{label}</button></li>)}</ul> : null}
    </section>
  );
}
