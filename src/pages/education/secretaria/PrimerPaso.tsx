import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Loader2, School } from 'lucide-react';

import { educationApi } from '@/api/education';
import { Button } from '@/components/ui/button';
import { ApiError, getErrorMessage } from '@/utils/api';

/** Without a school on record the requests of the families are not listed. One field and it works. */
export default function PrimerPaso({ sugerido, publica, slug, onListo }: { sugerido: string; publica: boolean; slug: string | null; onListo: () => void }) {
  const [nombre, setNombre] = useState(sugerido);
  const crear = useMutation({ mutationFn: () => educationApi.createSchool({ name: nombre.trim(), school_type: publica ? 'public' : 'private' }, slug ? { tenantSlug: slug } : undefined), onSuccess: onListo });
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (nombre.trim() && !crear.isPending) crear.mutate(); }} className="mx-auto grid max-w-xl gap-4 p-6 sm:p-10">
      <span aria-hidden="true" className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary"><School className="h-7 w-7" /></span>
      <div><h2 className="text-balance text-2xl font-bold text-foreground">Primero, el nombre de tu escuela</h2>
        <p className="mt-1 text-muted-foreground">Desde ese momento, lo que escriban las familias aparece acá.</p></div>
      <label className="grid gap-1.5 font-semibold text-foreground">Nombre
        <input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={200} autoComplete="organization" className="h-12 rounded-xl border border-input bg-background px-3 text-base font-normal focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" /></label>
      {crear.isError ? <p role="alert" className="text-sm font-medium text-destructive">{crear.error instanceof ApiError && crear.error.status === 403 ? 'Tu usuario no puede dar de alta la escuela. Pedíselo a quien la administra.' : getErrorMessage(crear.error, 'No se pudo guardar. Probá de nuevo.')}</p> : null}
      <Button type="submit" disabled={!nombre.trim() || crear.isPending} className="min-h-12 justify-self-start px-6 text-base font-semibold">{crear.isPending ? <Loader2 aria-hidden="true" className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" /> : null}Guardar y empezar</Button>
    </form>
  );
}
