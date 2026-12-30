import React from 'react';
import { Button } from '@/components/ui/button';

/**
 * Why the list of communities is not on screen. The platform account has none of its own: that is not a
 * failure, so it gets an explanation and a way forward instead of an alarm and a «retry» that cannot work.
 */
export default function AvisoListaComunidades({ fallo, onReintentar }: { fallo: string; onReintentar: () => void }) {
  if (/usuario de la administraci[oó]n/i.test(fallo)) return <div role="status" className="rounded-lg border border-border bg-card p-5">
    <p className="font-medium">Estás con la cuenta de plataforma</p>
    <p className="mt-1 text-sm text-muted-foreground">Las comunidades pertenecen a cada administración. Para verlas, abrí la organización desde el panel de plataforma.</p>
    <a href="/admin/tenants" className="mt-3 inline-flex min-h-11 items-center rounded-md border border-border px-4 text-sm font-semibold text-foreground hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">Ir al panel de plataforma</a>
  </div>;
  return <div role="alert" className="rounded-lg border border-border bg-card p-5">
    <p className="font-medium">No pudimos leer tus comunidades</p>
    <p className="mt-1 text-sm text-muted-foreground">{fallo}</p>
    <Button className="mt-3" variant="secondary" onClick={onReintentar}>Reintentar</Button>
  </div>;
}
