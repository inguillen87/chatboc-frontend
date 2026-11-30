import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowDownRight, ArrowUpRight, GitCompareArrows, Minus } from 'lucide-react';

import { getSurveyWaves } from '@/api/encuestas';
import type { apiFetch } from '@/utils/api';
import { cn } from '@/lib/utils';

type ApiFetchOptions = Parameters<typeof apiFetch>[1];

const pct = (value: number) => `${(value * 100).toFixed(1).replace('.', ',')}%`;
const pts = (value: number) => `${value > 0 ? '+' : ''}${(value * 100).toFixed(1).replace('.', ',')}`;

/** How opinion moved since an earlier wave: what a consultancy shows month after month. */
export function SurveyWavesPanel({
  surveyId,
  candidates,
  requestOptions,
  dataMode,
}: {
  surveyId: number;
  candidates: Array<{ id: number; titulo: string }>;
  requestOptions?: ApiFetchOptions;
  dataMode?: 'real' | 'synthetic';
}) {
  const options = candidates.filter((item) => item.id !== surveyId);
  const [previous, setPrevious] = useState<number | null>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => { setShown(false); const f = requestAnimationFrame(() => setShown(true)); return () => cancelAnimationFrame(f); }, [previous]);
  const query = useQuery({
    queryKey: ['survey-waves', surveyId, previous, requestOptions?.tenantSlug ?? null, dataMode ?? 'real'],
    queryFn: () => getSurveyWaves(surveyId, previous as number, requestOptions, dataMode ? { data_mode: dataMode } : undefined),
    enabled: previous !== null,
    staleTime: 30_000,
  });
  if (!options.length) return null;
  const data = query.data;
  return (
    <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5" data-testid="survey-waves">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
            <GitCompareArrows className="h-4 w-4 text-sky-300" aria-hidden /> Cómo cambió desde otra oleada
          </h3>
          <p className="text-xs text-slate-400">Elegí una medición anterior con las mismas preguntas.</p>
        </div>
        <label className="flex items-center gap-2 text-xs text-slate-300">
          <span className="sr-only">Oleada anterior</span>
          <select
            value={previous ?? ''}
            onChange={(event) => setPrevious(event.target.value ? Number(event.target.value) : null)}
            className="max-w-[18rem] rounded-lg border border-white/15 bg-slate-950 px-3 py-1.5 text-xs text-slate-100"
          >
            <option value="">Comparar con…</option>
            {options.map((item) => <option key={item.id} value={item.id}>{`#${item.id} · ${item.titulo}`}</option>)}
          </select>
        </label>
      </div>

      {query.isLoading ? <div className="mt-4 h-24 animate-pulse rounded-xl bg-white/5" /> : null}
      {query.isError ? <p className="mt-4 text-sm text-rose-300">No pudimos comparar esas oleadas.</p> : null}
      {data && !data.matched_questions ? (
        <p className="mt-4 text-sm text-slate-400">Esas encuestas no tienen preguntas en común para comparar.</p>
      ) : null}
      {data?.questions.map((question) => (
        <div key={question.question} className="mt-5">
          <p className="mb-3 text-sm font-medium text-white">
            {question.question}
            <span className="ml-2 text-xs font-normal text-slate-400">{question.previous_n} → {question.current_n} respuestas</span>
          </p>
          <ul className="space-y-2.5">
            {question.options.map((row) => {
              const up = row.change > 0.0005;
              const down = row.change < -0.0005;
              const Icon = up ? ArrowUpRight : down ? ArrowDownRight : Minus;
              const width = Math.min(50, Math.abs(row.change) * 100 * 2.5);
              return (
                <li key={row.label ?? 'opcion'} className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)_auto] items-center gap-3 text-sm">
                  <span className="truncate text-slate-200">{row.label}</span>
                  <div className="relative h-2.5 rounded-full bg-white/[0.06]">
                    <span className="absolute inset-y-0 left-1/2 w-px bg-white/25" />
                    <span
                      className={cn('absolute inset-y-0 rounded-full motion-safe:transition-all motion-safe:duration-700',
                        up ? 'left-1/2 bg-emerald-400' : 'right-1/2 bg-rose-400')}
                      style={{ width: `${shown ? width : 0}%` }}
                    />
                  </div>
                  <span className="flex items-center gap-2 tabular-nums">
                    <span className="text-xs text-slate-500">{pct(row.previous)} → </span>
                    <span className="font-semibold text-white">{pct(row.current)}</span>
                    <span className={cn('inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-xs font-semibold',
                      up ? 'bg-emerald-400/15 text-emerald-300' : down ? 'bg-rose-400/15 text-rose-300' : 'bg-white/10 text-slate-300')}>
                      <Icon className="h-3 w-3" aria-hidden /> {pts(row.change)} pts
                    </span>
                    {row.significant === true ? <span className="text-[11px] text-emerald-300">significativo</span> : null}
                    {row.significant === false ? <span className="text-[11px] text-slate-500">dentro del margen</span> : null}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {data && data.matched_questions && !data.certified ? (
        <p className="mt-4 text-[11px] text-slate-500">
          Cambio descriptivo: para afirmar si supera el margen de error, ambas oleadas deben declararse como muestras probabilísticas.
        </p>
      ) : null}
    </div>
  );
}

export default SurveyWavesPanel;
