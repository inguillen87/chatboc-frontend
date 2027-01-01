import type React from 'react';
import { AlertTriangle, Ban, CloudOff, DatabaseZap, Inbox, Loader2, Layers } from 'lucide-react';

import { cn } from '@/lib/utils';

type AppViewStatus = 'loading' | 'empty' | 'error' | 'denied' | 'offline' | 'stale' | 'partial';

interface ViewStateProps {
  status: AppViewStatus;
  title?: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
  /** Cuando el estado ocupa la pantalla entera (una puerta de acceso), su título es el título de la página. */
  headingLevel?: 1 | 2;
  /**
   * Que un lector de pantalla lo diga al aparecer. Va apagado por defecto porque muchas pantallas ya lo
   * envuelven en su propia región de aviso y se anunciaría dos veces; encenderlo donde nadie más avisa.
   */
  announce?: boolean;
}

const STATUS_META: Record<AppViewStatus, { icon: React.ComponentType<{ className?: string }>; defaultTitle: string }> = {
  loading: { icon: Loader2, defaultTitle: 'Cargando' },
  empty: { icon: Inbox, defaultTitle: 'Sin resultados' },
  error: { icon: AlertTriangle, defaultTitle: 'No pudimos cargar los datos' },
  denied: { icon: Ban, defaultTitle: 'Acceso denegado' },
  offline: { icon: CloudOff, defaultTitle: 'Sin conexión' },
  stale: { icon: DatabaseZap, defaultTitle: 'Mostrando datos previos' },
  partial: { icon: Layers, defaultTitle: 'Contenido parcial disponible' },
};

// Con `announce`, quien no ve la pantalla se entera igual: una carga se anuncia sin interrumpir; un error,
// un acceso denegado o la falta de conexión se anuncian en el momento.
const ANUNCIO: Partial<Record<AppViewStatus, 'status' | 'alert'>> = {
  loading: 'status',
  error: 'alert',
  denied: 'alert',
  offline: 'alert',
};

export function ViewState({ status, title, description, action, className, headingLevel = 2, announce = false }: ViewStateProps) {
  const meta = STATUS_META[status];
  const Icon = meta.icon;
  const Titulo = headingLevel === 1 ? 'h1' : 'h2';
  // The code support asks for is kept, out of the sentence people read.
  const codigo = description?.match(/\s*\(Req ID:\s*([^)]+)\)\s*$/);
  const texto = codigo ? description!.slice(0, codigo.index) : description;

  return (
    <section
      role={announce ? ANUNCIO[status] : undefined}
      aria-busy={(announce && status === 'loading') || undefined}
      className={cn('flex min-h-[220px] flex-col items-center justify-center rounded-lg border bg-muted/20 p-6 text-center', className)}
    >
      <Icon aria-hidden="true" className={cn('mb-3 h-7 w-7 text-muted-foreground', status === 'loading' && 'animate-spin motion-reduce:animate-none')} />
      <Titulo className="text-base font-semibold">{title ?? meta.defaultTitle}</Titulo>
      {texto ? <p className="mt-2 max-w-xl text-sm text-muted-foreground">{texto}</p> : null}
      {codigo ? <p className="mt-1 max-w-full break-all text-xs text-muted-foreground">Código para soporte: {codigo[1]}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </section>
  );
}

export type { AppViewStatus };
