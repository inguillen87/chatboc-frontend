import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { ClipboardList, Landmark, Loader2, Vote, type LucideIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { createSurveyShowcase, getSurveyShowcases } from '@/api/encuestas';

const ICONS: Record<string, LucideIcon> = { encuesta: ClipboardList, votacion: Vote, sondeo: Landmark };

/**
 * One click: a ready survey, vote or poll with simulated participants, to show the
 * product working without asking anyone to answer. The backend offers it only to demo
 * organizations; real ones never see this panel.
 */
export function SurveyShowcasePanel({ tenantSlug }: { tenantSlug?: string | null }) {
  const navigate = useNavigate();
  const [chosen, setChosen] = useState<string | null>(null);
  const options = { tenantSlug: tenantSlug ?? undefined, sendAnonId: true };
  const catalog = useQuery({
    queryKey: ['survey-showcases', tenantSlug ?? null],
    queryFn: () => getSurveyShowcases(options),
    enabled: Boolean(tenantSlug),
    staleTime: 5 * 60_000,
    retry: false,
  });
  const create = useMutation({
    mutationFn: (kind: string) => createSurveyShowcase(kind, options),
    onSuccess: (made) => navigate(
      `/admin/encuestas/${made.survey_id}/analytics?datos=demo${tenantSlug ? `&tenant_slug=${encodeURIComponent(tenantSlug)}` : ''}`,
    ),
    onSettled: () => setChosen(null),
  });

  if (!catalog.data?.available) return null;
  return (
    <section
      aria-labelledby="survey-showcase-title"
      className="rounded-2xl border border-primary/25 bg-gradient-to-br from-primary/[0.06] via-background to-background p-5"
      data-testid="survey-showcase-panel"
    >
      <div className="mb-4 space-y-1">
        <h2 id="survey-showcase-title" className="text-lg font-semibold">
          Mostralo funcionando en un clic
        </h2>
        <p className="text-sm text-muted-foreground">
          Creamos una consulta lista con {catalog.data.count} participantes simulados: resultados, mapa de calor,
          filtros y ficha técnica, sin que nadie tenga que responder. Los datos de demostración nunca se mezclan con
          respuestas reales.
        </p>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {catalog.data.kinds.map((item) => {
          const Icon = ICONS[item.kind] ?? ClipboardList;
          const busy = create.isPending && chosen === item.kind;
          return (
            <div key={item.kind} className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4">
              <div className="space-y-1">
                <p className="flex items-center gap-2 font-semibold">
                  <Icon className="h-4 w-4 text-primary" aria-hidden /> {item.label}
                </p>
                <p className="text-sm text-muted-foreground">{item.summary}</p>
              </div>
              <Button
                variant="outline"
                disabled={create.isPending}
                onClick={() => {
                  setChosen(item.kind);
                  create.mutate(item.kind);
                }}
              >
                {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                {busy ? 'Generando participantes…' : `Crear ${item.label.toLowerCase()}`}
              </Button>
            </div>
          );
        })}
      </div>
      {create.isError ? (
        <p role="alert" className="mt-3 text-sm text-destructive">
          No pudimos crear la demostración. Probá de nuevo en un minuto.
        </p>
      ) : null}
    </section>
  );
}

export default SurveyShowcasePanel;
