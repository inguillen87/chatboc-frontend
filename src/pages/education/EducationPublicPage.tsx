import React from 'react';
import { ArrowRight, MessageCircle, School } from 'lucide-react';
import { Link } from 'react-router-dom';

import EducationShell from '@/components/education/EducationShell';
import { Button } from '@/components/ui/button';
import { useEducationShellData } from '@/hooks/useEducationShellData';

const tarjeta = 'group flex h-full flex-col items-start gap-3 rounded-2xl border border-border bg-card p-6 shadow-sm transition-[transform,border-color,box-shadow] hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md motion-reduce:transform-none';

/** The door for families. Each school publishes its own options; without a school, it says where to go. */
export default function EducationPublicPage() {
  const { data } = useEducationShellData('public');
  const acciones = Array.isArray(data?.quick_actions) ? data.quick_actions : [];

  return (
    <EducationShell persona="public">
      {acciones.length ? (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {acciones.map((a) => <li key={a.id}><Link to={a.path} className={`${tarjeta} min-h-20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary`}>
            <span className="flex w-full items-center justify-between gap-3 text-lg font-semibold text-foreground">{a.label}<ArrowRight aria-hidden="true" className="h-5 w-5 shrink-0 text-primary transition-transform group-hover:translate-x-1 motion-reduce:transform-none" /></span></Link></li>)}
        </ul>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <section className={tarjeta}>
            <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary"><MessageCircle className="h-6 w-6" /></span>
            <h2 className="text-xl font-bold text-foreground">Soy una familia</h2>
            <p className="text-muted-foreground">Escribile a tu colegio por WhatsApp o por el chat de su página. Avisás una falta, pedís un certificado o hacés una consulta en la misma conversación, sin crear una cuenta.</p>
          </section>
          <section className={tarjeta}>
            <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary"><School className="h-6 w-6" /></span>
            <h2 className="text-xl font-bold text-foreground">Trabajo en un colegio</h2>
            <p className="text-muted-foreground">Poné el nombre de tu colegio y mirá cómo llegan los pedidos y cómo se responden. Con datos de ejemplo.</p>
            <div className="mt-auto flex flex-wrap gap-2 pt-1"><Button asChild className="min-h-11"><Link to="/colegios/probar">Verlo funcionando</Link></Button><Button asChild variant="outline" className="min-h-11"><Link to="/login">Entrar a la secretaría</Link></Button></div>
          </section>
        </div>
      )}
    </EducationShell>
  );
}
