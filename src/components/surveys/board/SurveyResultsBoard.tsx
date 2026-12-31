import { useEffect, useMemo, useRef, useState } from 'react';
import { FileDown, Loader2, Maximize2, Minimize2, Pause, Play } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';

import { getSurveyInference, pulseSurveyShowcase, type SurveyInference, type SurveyInferenceQuestion } from '@/api/encuestas';
import type { apiFetch } from '@/utils/api';
import type { SurveyHeatmapPoint, SurveyTimeseriesPoint } from '@/types/encuestas';
import { cn } from '@/lib/utils';
import { SurveyHeatmapPro } from './SurveyHeatmapPro';
import { buildZones } from './zones';
import { summarize } from './summary';
import { SurveyWavesPanel } from './SurveyWavesPanel';
import { movimientoReducidoAhora } from '@/hooks/movimientoDelSitio';

type ApiFetchOptions = Parameters<typeof apiFetch>[1];

/** One palette for bars, map dots and cross-tabs: the same option keeps the same color everywhere. */
export const OPTION_COLORS = ['#3b82f6', '#f59e0b', '#10b981', '#ef4444', '#a855f7', '#06b6d4', '#ec4899', '#84cc16'];

const pct = (value: number | null | undefined, digits = 1) =>
  typeof value === 'number' ? `${(value * 100).toFixed(digits).replace('.', ',')}%` : '—';
const num = (value: number | null | undefined) =>
  typeof value === 'number' ? value.toLocaleString('es-AR') : '—';

/** Numbers count up once when the board appears (skipped when the person prefers less motion). */
function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (typeof window === 'undefined' || movimientoReducidoAhora()) {
      setShown(value);
      return undefined;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 900);
      setShown(value * (1 - Math.pow(1 - t, 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{format(shown)}</>;
}

function Kpi({ label, value, detail, tone = 'default', children }: {
  label: string; value: React.ReactNode; detail?: string; tone?: 'default' | 'good' | 'warn'; children?: React.ReactNode;
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <p className="text-xs font-medium text-slate-400">{label}</p>
      <p className={cn('mt-1 truncate text-2xl font-semibold tabular-nums tracking-tight sm:text-3xl',
        tone === 'good' ? 'text-emerald-300' : tone === 'warn' ? 'text-amber-300' : 'text-white')}>{value}</p>
      {detail ? <p className="mt-0.5 truncate text-xs text-slate-400">{detail}</p> : null}
      {children ? <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 opacity-80">{children}</div> : null}
    </div>
  );
}

function ResultBars({ question, weighted }: { question: SurveyInferenceQuestion; weighted: boolean }) {
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    setGrown(false);
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => setGrown(true)));
    return () => cancelAnimationFrame(frame);
  }, [question.question_id]);
  const colorOf = new Map(question.options.map((o, i) => [o.option_id, OPTION_COLORS[i % OPTION_COLORS.length]]));
  const ordered = [...question.options].sort((a, b) => b.share - a.share);
  return (
    <ol className="space-y-4">
      {ordered.map((option, index) => {
        const color = colorOf.get(option.option_id) ?? OPTION_COLORS[0];
        const hasInterval = typeof option.low === 'number' && typeof option.high === 'number';
        return (
          <li key={option.option_id}>
            <div className="mb-1.5 flex items-baseline justify-between gap-3">
              <span className={cn('flex min-w-0 items-center gap-2 text-sm', index === 0 ? 'font-semibold text-white' : 'text-slate-300')}>
                <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: color }} />
                <span className="truncate">{option.label ?? 'Opción'}</span>
              </span>
              <span className="shrink-0 tabular-nums">
                {weighted && typeof option.raw_share === 'number' && Math.abs(option.raw_share - option.share) >= 0.001 ? (
                  <span className="mr-2 text-xs text-slate-500 line-through">{pct(option.raw_share)}</span>
                ) : null}
                <span className={cn('font-semibold', index === 0 ? 'text-xl text-white' : 'text-base text-slate-200')}>{pct(option.share)}</span>
              </span>
            </div>
            <div className="relative h-3 overflow-hidden rounded-full bg-white/[0.06]">
              {hasInterval ? (
                <div className="absolute inset-y-0 rounded-full opacity-30" style={{
                  left: `${(option.low as number) * 100}%`, width: `${((option.high as number) - (option.low as number)) * 100}%`, backgroundColor: color,
                }} />
              ) : null}
              <div
                className="absolute inset-y-0 left-0 rounded-full motion-safe:transition-[width] motion-safe:duration-1000 motion-safe:ease-out"
                style={{ width: `${grown ? option.share * 100 : 0}%`, background: `linear-gradient(90deg, ${color}cc, ${color})`,
                  boxShadow: index === 0 ? `0 0 18px ${color}66` : undefined }}
              />
            </div>
            {hasInterval ? (
              <p className="mt-1 text-[11px] text-slate-500">Entre {pct(option.low, 0)} y {pct(option.high, 0)}</p>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

function CrossTab({ question }: { question: SurveyInferenceQuestion & { crosstabs?: Record<string, CrossRow[]> } }) {
  const fields = Object.keys(question.crosstabs ?? {});
  const [field, setField] = useState(fields[0] ?? 'genero');
  useEffect(() => { if (fields.length && !fields.includes(field)) setField(fields[0]); }, [fields, field]);
  const rows = (question.crosstabs?.[field] ?? []);
  const readable = rows.filter((row) => !row.too_few);
  const tooFew = rows.filter((row) => row.too_few);
  const data = readable.map((row) => ({
    category: `${row.category} (${row.n})`,
    ...Object.fromEntries(row.options.map((o) => [String(o.option_id), o.share])),
  }));
  if (!fields.length) {
    return <p className="text-sm text-slate-400">Cuando las respuestas traigan sexo o edad, acá vas a ver cómo votó cada grupo.</p>;
  }
  return (
    <div className="space-y-3">
      <div className="inline-flex rounded-lg border border-white/10 bg-white/[0.03] p-0.5" role="tablist" aria-label="Cruzar por">
        {fields.map((key) => (
          <button key={key} type="button" role="tab" aria-selected={field === key} onClick={() => setField(key)}
            className={cn('rounded-md px-3 py-1 text-xs font-medium', field === key ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-slate-200')}>
            {key === 'genero' ? 'Por sexo' : key === 'rango_etario' ? 'Por edad' : key}
          </button>
        ))}
      </div>
      <div style={{ height: Math.max(140, readable.length * 44 + 30) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" stackOffset="expand" margin={{ left: 8, right: 8, top: 0, bottom: 0 }} barCategoryGap={10}>
            <XAxis type="number" hide domain={[0, 1]} />
            <YAxis type="category" dataKey="category" width={118} tickLine={false} axisLine={false}
              tick={{ fill: '#cbd5e1', fontSize: 12 }} />
            <Tooltip cursor={{ fill: 'rgba(255,255,255,0.04)' }}
              contentStyle={{ background: '#0f172a', border: '1px solid rgba(255,255,255,.12)', borderRadius: 10, color: '#e2e8f0', fontSize: 12 }}
              formatter={(value: number, key: string) => [pct(value), question.options.find((o) => String(o.option_id) === key)?.label ?? key]} />
            {question.options.map((option, index) => (
              <Bar key={option.option_id} dataKey={String(option.option_id)} stackId="share" fill={OPTION_COLORS[index % OPTION_COLORS.length]}
                radius={index === question.options.length - 1 ? [0, 6, 6, 0] : index === 0 ? [6, 0, 0, 6] : 0}
                isAnimationActive animationDuration={900} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      {tooFew.length ? (
        <p className="text-[11px] text-slate-500">
          Sin porcentaje por ser muy pocos para leerlos: {tooFew.map((row) => `${row.category} (${row.n})`).join(', ')}.
        </p>
      ) : null}
    </div>
  );
}

type CrossRow = { category: string; n: number; too_few: boolean; options: Array<{ option_id: number; label: string | null; share: number }> };

/**
 * The board a mayor, a consultant or a client looks at: who is winning, by how much, where,
 * how it evolved and how each group voted. Dark, dense and live.
 */
export function SurveyResultsBoard({
  surveyId,
  title,
  requestOptions,
  dataMode,
  points,
  timeseries,
  onRefresh,
  waveCandidates = [],
}: {
  onRefresh?: () => void;
  waveCandidates?: Array<{ id: number; titulo: string }>;
  surveyId: number;
  title?: string;
  requestOptions?: ApiFetchOptions;
  dataMode?: 'real' | 'synthetic';
  points: SurveyHeatmapPoint[];
  timeseries: SurveyTimeseriesPoint[];
}) {
  const query = useQuery<SurveyInference>({
    queryKey: ['survey-inference', surveyId, requestOptions?.tenantSlug ?? null, dataMode ?? 'real'],
    queryFn: () => getSurveyInference(surveyId, requestOptions, dataMode ? { data_mode: dataMode } : undefined),
    refetchInterval: 30_000,
    staleTime: 15_000,
  });
  const data = query.data;
  const queryClient = useQueryClient();
  // Demo only: simulated votes arrive every few seconds so the board moves during a presentation.
  const [live, setLive] = useState(false);
  const [events, setEvents] = useState<Array<{ id: number; added: number }>>([]);
  // Parents re-create these on every render: keep the latest in refs so the timer is not restarted.
  const optionsRef = useRef(requestOptions);
  const refreshRef = useRef(onRefresh);
  optionsRef.current = requestOptions;
  refreshRef.current = onRefresh;
  useEffect(() => {
    if (!live || dataMode !== 'synthetic') return undefined;
    let stopped = false;
    let busy = false;
    let failures = 0;
    const startedAt = Date.now();
    const tick = async () => {
      if (stopped || busy) return;
      if (Date.now() - startedAt > 120_000) { setLive(false); return; }
      busy = true;
      try {
        const made = await pulseSurveyShowcase(surveyId, 1 + Math.floor(Math.random() * 3), optionsRef.current);
        failures = 0;
        if (stopped) return;
        setEvents((current) => [{ id: Date.now(), added: made.added }, ...current].slice(0, 4));
        await queryClient.invalidateQueries({ queryKey: ['survey-inference', surveyId] });
        try { refreshRef.current?.(); } catch { /* the board keeps going */ }
      } catch {
        failures += 1;
        if (failures >= 3) setLive(false);
      } finally {
        busy = false;
      }
    };
    void tick();
    const timer = window.setInterval(() => void tick(), 3000);
    return () => { stopped = true; window.clearInterval(timer); };
  }, [live, dataMode, surveyId, queryClient]);
  const [exporting, setExporting] = useState(false);
  const exportReport = async () => {
    if (!data) return;
    setExporting(true);
    try {
      const { downloadSurveyReport } = await import('./surveyReportPdf');
      const labels = (data.results[0]?.options ?? []).map((o) => o.label ?? 'Opción');
      await downloadSurveyReport({ title: title ?? 'Encuesta', data, synthetic: dataMode === 'synthetic',
        organization: data.technical_sheet.lines.find((line) => line.label === 'Realizada por')?.value,
        zones: buildZones(points, labels) });
    } finally {
      setExporting(false);
    }
  };
  const boardRef = useRef<HTMLElement | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    const sync = () => setFullscreen(document.fullscreenElement === boardRef.current);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);
  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen?.();
    else void boardRef.current?.requestFullscreen?.();
  };
  const questions = (data?.results ?? []) as Array<SurveyInferenceQuestion & { crosstabs?: Record<string, CrossRow[]> }>;
  const [selected, setSelected] = useState(0);
  const question = questions[Math.min(selected, Math.max(questions.length - 1, 0))];
  const ordered = question ? [...question.options].sort((a, b) => b.share - a.share) : [];
  const leader = ordered[0];
  const runnerUp = ordered[1];
  const lead = leader && runnerUp ? leader.share - runnerUp.share : null;
  const tie = question?.leader_is_clear === false;

  const cumulative = useMemo(() => {
    let total = 0;
    return [...timeseries]
      .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)))
      .map((point) => {
        // The server sends {fecha, total}; older payloads used respuestas.
        const count = Number((point as { total?: number }).total ?? point.respuestas) || 0;
        total += count;
        const date = new Date(point.fecha);
        return {
          fecha: Number.isNaN(date.getTime()) ? point.fecha : date.toLocaleDateString('es-AR', { day: '2-digit', month: 'short' }),
          diarias: count,
          acumuladas: total,
        };
      });
  }, [timeseries]);

  const mapOptions = useMemo(() => {
    const first = questions[0];
    return (first?.options ?? []).map((option, index) => ({
      label: option.label ?? 'Opción', color: OPTION_COLORS[index % OPTION_COLORS.length],
    }));
  }, [questions]);

  if (query.isLoading) {
    return <div className="h-[520px] animate-pulse rounded-3xl bg-slate-900/60" aria-label="Cargando tablero" />;
  }
  if (!data || !question) return null;

  return (
    <section ref={boardRef} className="overflow-y-auto rounded-3xl border border-white/10 bg-[radial-gradient(1200px_500px_at_10%_-10%,rgba(59,130,246,.18),transparent),#0a1020] p-4 text-slate-100 shadow-2xl sm:p-6"
      aria-label="Tablero de resultados" data-testid="survey-results-board">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-xs font-medium text-slate-400">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-70 motion-safe:animate-ping" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
            </span>
            Resultados en vivo{dataMode === 'synthetic' ? ' · demostración con participantes simulados' : ''}
          </p>
          <h2 className="mt-1 text-xl font-semibold tracking-tight text-white sm:text-2xl">{title ?? 'Tablero de resultados'}</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
        {questions.length > 1 ? (
          <div className="flex max-w-full gap-1 overflow-x-auto rounded-xl border border-white/10 bg-white/[0.03] p-1" role="tablist" aria-label="Pregunta">
            {questions.map((q, index) => (
              <button key={q.question_id} type="button" role="tab" aria-selected={index === selected} onClick={() => setSelected(index)}
                className={cn('whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium',
                  index === selected ? 'bg-white text-slate-900' : 'text-slate-300 hover:bg-white/10')}>
                Pregunta {index + 1}
              </button>
            ))}
          </div>
        ) : null}
          {dataMode === 'synthetic' ? (
            <button type="button" onClick={() => setLive((on) => !on)} aria-pressed={live}
              className={cn('inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-semibold transition',
                live ? 'bg-emerald-400 text-slate-950 shadow-[0_0_24px_rgba(52,211,153,.45)]' : 'border border-emerald-400/40 bg-emerald-400/10 text-emerald-200 hover:bg-emerald-400/20')}>
              {live ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
              {live ? 'Pausar votación' : 'Simular votación en vivo'}
            </button>
          ) : null}
          <button type="button" onClick={() => void exportReport()} disabled={exporting}
            className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/15 disabled:opacity-60">
            {exporting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <FileDown className="h-4 w-4" aria-hidden />}
            Informe PDF
          </button>
          {typeof document !== 'undefined' && document.fullscreenEnabled ? (
            <button type="button" onClick={toggleFullscreen}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/15">
              {fullscreen ? <Minimize2 className="h-4 w-4" aria-hidden /> : <Maximize2 className="h-4 w-4" aria-hidden />}
              {fullscreen ? 'Salir de pantalla completa' : 'Presentar'}
            </button>
          ) : null}
        </div>
      </header>

      {summarize(data, Math.min(selected, Math.max(questions.length - 1, 0))).length ? (
        <p className="mb-4 max-w-[90ch] rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm leading-relaxed text-slate-200"
          data-testid="survey-board-summary">
          <span className="mr-2 font-semibold text-white">Lectura rápida.</span>
          {summarize(data, Math.min(selected, Math.max(questions.length - 1, 0))).join(' ')}
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Participación" value={<CountUp value={data.sample.responses} format={(n) => num(Math.round(n))} />} detail={`${num(data.sample.used)} en el cálculo`}>
          {cumulative.length > 1 ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={cumulative} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
                <defs>
                  <linearGradient id="kpiSpark" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.5} /><stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <Area type="monotone" dataKey="acumuladas" stroke="#60a5fa" strokeWidth={1.5} fill="url(#kpiSpark)" isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          ) : null}
        </Kpi>
        <Kpi label="Va ganando" value={leader?.label ?? '—'} detail={leader ? `${pct(leader.share)} de las respuestas` : undefined} tone="good" />
        <Kpi label="Ventaja" value={lead !== null ? <CountUp value={lead * 100} format={(n) => `${n.toFixed(1).replace('.', ',')} pts`} /> : '—'}
          detail={tie ? 'Empate técnico: la diferencia entra en el margen' : runnerUp ? `sobre ${runnerUp.label}` : undefined}
          tone={tie ? 'warn' : 'default'} />
        <Kpi label="Calidad de los datos" value={data.quality.score !== null ? <CountUp value={data.quality.score} format={(n) => pct(n, 0)} /> : '—'}
          detail={data.quality.flagged ? `${data.quality.flagged} respuestas para revisar` : 'Sin alertas'}
          tone={(data.quality.score ?? 1) >= 0.9 ? 'good' : 'warn'} />
      </div>

      {events.length ? (
        <div className="mt-3 flex flex-wrap items-center gap-2" aria-live="polite">
          {events.map((event, index) => (
            <span key={event.id}
              className={cn('inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs text-emerald-100 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-left-2',
                index > 0 && 'opacity-60')}>
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              +{event.added} {event.added === 1 ? 'voto' : 'votos'} recién llegados
            </span>
          ))}
        </div>
      ) : null}

      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <SurveyHeatmapPro points={points} options={mapOptions} className="h-[420px]" />
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 lg:col-span-5">
          <p className="text-xs font-medium text-slate-400">
            {data.weighting.applied ? 'Corregido por población · tachado: lo que dijeron las respuestas' : `${num(question.answered)} respuestas`}
          </p>
          <h3 className="mb-5 mt-1 text-base font-semibold leading-snug text-white">{question.question}</h3>
          <ResultBars question={question} weighted={data.weighting.applied} />
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 lg:col-span-7">
          <h3 className="text-sm font-semibold text-white">Cómo creció la participación</h3>
          <p className="mb-3 text-xs text-slate-400">Respuestas acumuladas por día</p>
          <div className="h-[220px]">
            {cumulative.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={cumulative} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                  <defs>
                    <linearGradient id="boardArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.45} /><stop offset="100%" stopColor="#3b82f6" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(255,255,255,.06)" vertical={false} />
                  <XAxis dataKey="fecha" tick={{ fill: '#94a3b8', fontSize: 11 }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={{ background: '#0f172a', border: '1px solid rgba(255,255,255,.12)', borderRadius: 10, color: '#e2e8f0', fontSize: 12 }}
                    formatter={(value: number, key: string) => [num(value), key === 'acumuladas' ? 'Acumuladas' : 'Ese día']} />
                  <Area type="monotone" dataKey="acumuladas" stroke="#60a5fa" strokeWidth={2.5} fill="url(#boardArea)" animationDuration={1100} />
                  <Area type="monotone" dataKey="diarias" stroke="#f59e0b" strokeWidth={1.5} fill="transparent" strokeDasharray="4 4" animationDuration={1100} />
                </AreaChart>
              </ResponsiveContainer>
            ) : <p className="text-sm text-slate-400">Todavía no hay respuestas con fecha.</p>}
          </div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 lg:col-span-5">
          <h3 className="text-sm font-semibold text-white">Cómo respondió cada grupo</h3>
          <p className="mb-3 text-xs text-slate-400">{question.question}</p>
          <CrossTab question={question} />
        </div>
      </div>
      <SurveyWavesPanel surveyId={surveyId} candidates={waveCandidates} requestOptions={requestOptions} dataMode={dataMode} />
    </section>
  );
}

export default SurveyResultsBoard;
