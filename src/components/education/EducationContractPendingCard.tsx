import React from 'react';
import { Clock3 } from 'lucide-react';

interface EducationContractPendingCardProps {
  title: string;
  /** What to do today to get the same thing. */
  mientrasTanto: string;
  accion?: React.ReactNode;
}

/** A section that is not ready yet: says so plainly and offers the way that does work. Never sample data. */
export default function EducationContractPendingCard({ title, mientrasTanto, accion }: EducationContractPendingCardProps) {
  return (
    <section className="grid justify-items-start gap-3 rounded-2xl border border-border bg-card p-6 shadow-sm sm:grid-cols-[3.5rem_minmax(0,1fr)] sm:gap-5 sm:p-8">
      <span aria-hidden="true" className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Clock3 className="h-7 w-7" /></span>
      <div>
        <h2 className="text-balance text-xl font-bold text-foreground">{title}: todavía no está disponible acá</h2>
        <p className="mt-1.5 max-w-prose text-muted-foreground">{mientrasTanto}</p>
        {accion ? <div className="mt-4 flex flex-wrap gap-2">{accion}</div> : null}
      </div>
    </section>
  );
}
