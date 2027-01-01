import React from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle, RefreshCw, UserPlus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { fechaCorta, hace } from '@/utils/tiempoRelativo';

interface Props { contactos: any[]; cargando: boolean; error: string | null; enVivo: boolean; ultimaSenal: string | null; resumen: (contacto: any) => string; enlaceOrganizacion: (slug: string) => string; onActualizar: () => void }
const INTERES: Record<string, { nombre: string; tono: string }> = {
  hot: { nombre: 'Muy interesado', tono: 'bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200' }, warm: { nombre: 'Interesado', tono: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200' }, cold: { nombre: 'Recién llegó', tono: 'bg-primary/10 text-foreground' },
};

/** The last people who wrote, the most interested first. Opens WhatsApp or their organization in one press. */
export default function ContactosRecientes({ contactos, cargando, error, enVivo, ultimaSenal, resumen, enlaceOrganizacion, onActualizar }: Props) {
  return (
    <section aria-labelledby="contactos-recientes" className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm lg:h-[calc(100dvh-17.5rem)] lg:min-h-[28rem]">
      <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-2.5">
        <div><h2 id="contactos-recientes" className="flex items-center gap-2 font-bold text-foreground"><UserPlus aria-hidden="true" className="h-[1.1rem] w-[1.1rem] text-primary" />Últimos contactos</h2>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><span aria-hidden="true" className={cn('h-2 w-2 rounded-full', enVivo ? 'bg-emerald-600' : 'bg-muted-foreground/50')} />{enVivo ? 'Se actualiza solo.' : 'Actualización en vivo desconectada.'}{ultimaSenal ? ` Última novedad, ${fechaCorta(ultimaSenal)}.` : ''}</p></div>
        <Button type="button" variant="outline" size="icon" className="group h-11 w-11" aria-label="Actualizar contactos" disabled={cargando} onClick={onActualizar}><RefreshCw aria-hidden="true" className={cn('h-4 w-4 transition-transform group-hover:rotate-45 motion-reduce:transform-none', cargando && 'animate-spin motion-reduce:animate-none')} /></Button>
      </header>
      {cargando && !contactos.length ? <p role="status" className="p-6 text-sm text-muted-foreground">Trayendo los contactos…</p> : error ? <p role="alert" className="p-6 text-sm font-medium text-destructive">{error}</p> : !contactos.length ? <p className="p-6 text-sm text-muted-foreground">Todavía no escribió nadie.</p>
        : <ul className="min-h-0 flex-1 divide-y divide-border overflow-y-auto">{contactos.map((c, i) => {
          const telefono = c.phone || c.telefono || '', nombre = c.name || telefono || c.email || 'Contacto sin nombre', interes = INTERES[c.lead_temperature], slug = c.tenant?.slug || c.tenant_slug, organizacion = c.tenant?.nombre || c.tenant_nombre || slug;
          return <li key={c.contact_id || i} className="flex items-center gap-2 px-4 py-2.5 transition-colors hover:bg-muted/50">
            <div className="min-w-0 flex-1"><div className="flex items-center gap-2"><h3 className="truncate text-sm font-semibold text-foreground">{nombre}</h3>{interes ? <span className={cn('whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold', interes.tono)}>{interes.nombre}</span> : null}</div>
              <p className="line-clamp-2 text-sm text-foreground">{resumen(c)}</p>
              <p className="text-xs text-muted-foreground">{organizacion ? slug ? <Link to={enlaceOrganizacion(slug)} className="inline-flex min-h-6 items-center font-medium text-foreground underline decoration-dotted underline-offset-2 hover:decoration-solid">{organizacion}</Link> : organizacion : 'Sin organización'}{hace(c.last_seen || c.updated_at || c.created_at) ? `, ${hace(c.last_seen || c.updated_at || c.created_at)}` : ''}</p></div>
            {telefono ? <a href={`https://wa.me/${String(telefono).replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer" aria-label={`Escribirle a ${nombre} por WhatsApp (se abre en otra pestaña)`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-emerald-700 transition-[background-color,transform] hover:scale-110 hover:bg-emerald-500/15 motion-reduce:transform-none dark:text-emerald-300"><MessageCircle aria-hidden="true" className="h-5 w-5" /></a> : null}
          </li>; })}</ul>}
    </section>
  );
}
