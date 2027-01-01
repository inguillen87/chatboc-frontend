import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

import EducationShell from '@/components/education/EducationShell';
import { estadoFamilia } from '@/components/education/estadoFamilia';
import { Button } from '@/components/ui/button';
import { useEducationShellData } from '@/hooks/useEducationShellData';

export default function EducationFamilyVerificationPage() {
  const { data } = useEducationShellData('family');
  const { titulo, detalle } = estadoFamilia(data?.family_context?.verification_state);
  const acciones = data?.quick_actions ?? [];

  return (
    <EducationShell persona="family">
      <section className="grid justify-items-start gap-3 rounded-2xl border border-border bg-card p-6 shadow-sm sm:grid-cols-[3.5rem_minmax(0,1fr)] sm:gap-5 sm:p-8">
        <span aria-hidden="true" className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary"><ShieldCheck className="h-7 w-7" /></span>
        <div>
          <h2 className="text-balance text-xl font-bold text-foreground">{titulo}</h2>
          <p className="mt-1.5 max-w-prose text-muted-foreground">{detalle}</p>
          {acciones.length ? <div className="mt-4 flex flex-wrap gap-2">{acciones.map((a) => <Button asChild key={a.id} variant="outline" className="min-h-11"><Link to={a.path}>{a.label}</Link></Button>)}</div>
            : <p className="mt-3 max-w-prose text-muted-foreground">Mientras tanto podés avisar una falta, pedir un certificado o hacer una consulta por el chat o por WhatsApp de tu colegio.</p>}
        </div>
      </section>
    </EducationShell>
  );
}
