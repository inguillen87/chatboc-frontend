import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Check, Copy, Loader2, Plus, Scale, ShieldCheck, Trash2 } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  getSurveyInference,
  saveSurveyInferenceConfig,
  type SurveyInference,
  type SurveyInferenceConfig,
  type SurveyInferenceDesign,
  type SurveyInferenceQuestion,
} from '@/api/encuestas';
import type { apiFetch } from '@/utils/api';

type ApiFetchOptions = Parameters<typeof apiFetch>[1];
import { cn } from '@/lib/utils';

const LIVE_REFRESH_MS = 30_000;

const DESIGN_COPY: Record<SurveyInferenceDesign, { label: string; detail: string; tone: string }> = {
  probability: {
    label: 'Muestra probabilística',
    detail: 'Los resultados se publican con margen de error e intervalos.',
    tone: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200',
  },
  census: {
    label: 'Relevamiento censal',
    detail: 'Se consultó a todo el universo: no hay error de muestreo.',
    tone: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200',
  },
  nonprobability: {
    label: 'Participación abierta',
    detail: 'Describe a quienes respondieron. No corresponde publicar un margen de error.',
    tone: 'border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200',
  },
  unknown: {
    label: 'Diseño sin documentar',
    detail: 'Declará el diseño en la ficha metodológica para habilitar el margen de error.',
    tone: 'border-border bg-muted text-muted-foreground',
  },
};

const FIELDS: Array<{ value: string; label: string; example: string }> = [
  { value: 'genero', label: 'Sexo', example: 'Mujer' },
  { value: 'rango_etario', label: 'Edad', example: '16-29' },
  { value: 'barrio', label: 'Barrio', example: 'Centro' },
  { value: 'ciudad', label: 'Ciudad', example: 'Ushuaia' },
  { value: 'provincia', label: 'Provincia', example: 'Tierra del Fuego' },
];

const pct = (value: number | null | undefined, digits = 1) =>
  typeof value === 'number' ? `${(value * 100).toFixed(digits).replace('.', ',')} %` : '—';

const number = (value: number | null | undefined) =>
  typeof value === 'number' ? value.toLocaleString('es-AR', { maximumFractionDigits: 1 }) : '—';

type Row = { category: string; share: string };
type VariableDraft = { field: string; rows: Row[] };

const toDraft = (config?: SurveyInferenceConfig | null) => ({
  universe: config?.universe ? String(config.universe) : '',
  universeLabel: config?.universe_label ?? '',
  confidence: String(config?.confidence ?? 0.95),
  excludeFlagged: Boolean(config?.exclude_flagged),
  variables: (config?.variables ?? []).map<VariableDraft>((variable) => ({
    field: variable.field,
    rows: Object.entries(variable.targets).map(([category, share]) => ({ category, share: String(share) })),
  })),
});

type Draft = ReturnType<typeof toDraft>;

export const draftToConfig = (draft: Draft): SurveyInferenceConfig => ({
  universe: draft.universe.trim() ? Number(draft.universe.replace(/\D/g, '')) || null : null,
  universe_label: draft.universeLabel.trim() || null,
  confidence: Number(draft.confidence),
  exclude_flagged: draft.excludeFlagged,
  variables: draft.variables
    .map((variable) => ({
      field: variable.field,
      targets: Object.fromEntries(
        variable.rows
          .filter((row) => row.category.trim() && Number(row.share.replace(',', '.')) > 0)
          .map((row) => [row.category.trim(), Number(row.share.replace(',', '.'))]),
      ),
    }))
    .filter((variable) => Object.keys(variable.targets).length >= 2),
});

function OptionBar({
  label,
  share,
  rawShare,
  low,
  high,
  leader,
  color,
}: {
  label: string;
  share: number;
  rawShare?: number | null;
  low: number | null;
  high: number | null;
  leader: boolean;
  color: string;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  const width = mounted ? share * 100 : 0;
  const hasInterval = typeof low === 'number' && typeof high === 'number';
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5">
      <span className={cn('truncate text-sm', leader ? 'font-semibold text-foreground' : 'text-foreground/80')}>
        {label}
      </span>
      <span className="text-right text-sm font-semibold tabular-nums text-foreground">
        {typeof rawShare === 'number' && Math.abs(rawShare - share) >= 0.001 ? (
          <span className="mr-2 font-normal text-muted-foreground line-through decoration-muted-foreground/50">
            {pct(rawShare)}
          </span>
        ) : null}
        {pct(share)}
        {hasInterval ? (
          <span className="ml-2 font-normal text-muted-foreground">
            {pct(low, 0)}–{pct(high, 0)}
          </span>
        ) : null}
      </span>
      <div
        className="relative col-span-2 h-2.5 overflow-hidden rounded-full bg-muted"
        role="img"
        aria-label={`${label}: ${pct(share)}${hasInterval ? `, entre ${pct(low)} y ${pct(high)}` : ''}`}
      >
        {hasInterval ? (
          <div
            className="absolute inset-y-0 rounded-full opacity-25 motion-safe:transition-all motion-safe:duration-700"
            style={{ left: `${(low as number) * 100}%`, width: `${((high as number) - (low as number)) * 100}%`, backgroundColor: color }}
          />
        ) : null}
        <div
          className="absolute inset-y-0 left-0 rounded-full motion-safe:transition-[width] motion-safe:duration-700 motion-safe:ease-out"
          style={{ width: `${width}%`, backgroundColor: color, opacity: hasInterval ? 0.9 : 1 }}
        />
      </div>
    </li>
  );
}

const PALETTE = ['#1d4ed8', '#0f766e', '#b45309', '#7c3aed', '#be123c', '#4d7c0f'];

function QuestionResult({ question, weighted }: { question: SurveyInferenceQuestion; weighted: boolean }) {
  const ordered = [...question.options].sort((a, b) => b.share - a.share);
  const leaderId = ordered[0]?.option_id;
  return (
    <article className="space-y-3 rounded-xl border border-border/70 bg-card p-4" data-testid="inference-question">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <h4 className="text-sm font-semibold leading-snug text-foreground">{question.question}</h4>
        {question.leader_is_clear === false ? (
          <Badge variant="outline" className="border-amber-500/50 text-amber-800 dark:text-amber-200">
            Empate técnico
          </Badge>
        ) : null}
      </header>
      <ul className="space-y-3">
        {question.options.map((option, index) => (
          <OptionBar
            key={option.option_id}
            label={option.label ?? 'Opción'}
            share={option.share}
            rawShare={weighted ? option.raw_share : null}
            low={option.low}
            high={option.high}
            leader={option.option_id === leaderId && option.share > 0}
            color={PALETTE[index % PALETTE.length]}
          />
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        {number(question.answered)} respuestas
        {question.effective_n !== question.answered ? ` · equivalen a ${number(question.effective_n)} tras ponderar` : ''}
      </p>
    </article>
  );
}

const COMPOSITION_TITLES: Record<string, string> = { genero: 'Por sexo', rango_etario: 'Por edad', barrio: 'Por barrio' };

/** Plain words: what correcting by population is, with who actually answered this survey. */
function WhyCorrect({
  data,
  canConfigure,
  onCorrect,
}: {
  data: SurveyInference;
  canConfigure: boolean;
  onCorrect: () => void;
}) {
  const groups = Object.entries(data.composition ?? {}).filter(([field]) => field !== 'barrio').slice(0, 2);
  const women = data.composition?.genero?.find((item) => item.key === 'femenino');
  return (
    <section className="space-y-4 rounded-xl border border-border/70 p-4" aria-label="Quiénes respondieron" data-testid="inference-why">
      <div className="space-y-1">
        <h3 className="text-sm font-semibold">
          {data.weighting.applied ? 'Resultado corregido por población' : '¿Las respuestas representan a tu población?'}
        </h3>
        <p className="max-w-[72ch] text-sm text-muted-foreground">
          {data.weighting.applied
            ? 'Cada grupo cuenta según lo que pesa en tu población, no según cuántos respondieron. El porcentaje tachado es lo que dijeron las respuestas; el de al lado, el resultado corregido.'
            : 'En una consulta abierta responde quien quiere, y algunos grupos participan más que otros. '
              + (women && women.share >= 0.55
                ? `Acá ${pct(women.share, 0)} de quienes respondieron son mujeres: sin corregir, el resultado refleja sobre todo su opinión. `
                : '')
              + 'Corregir por población hace que cada grupo cuente lo que pesa en la realidad, como hacen las consultoras.'}
        </p>
      </div>
      {groups.length ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {groups.map(([field, items]) => (
            <div key={field} className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">{COMPOSITION_TITLES[field] ?? field}, quiénes respondieron</p>
              <div className="flex h-3 overflow-hidden rounded-full bg-muted" role="img"
                aria-label={items.map((item) => `${item.category} ${pct(item.share, 0)}`).join(', ')}>
                {items.map((item, index) => (
                  <div key={item.key} style={{ width: `${item.share * 100}%`, backgroundColor: PALETTE[index % PALETTE.length] }} />
                ))}
              </div>
              <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                {items.map((item, index) => (
                  <li key={item.key} className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: PALETTE[index % PALETTE.length] }} />
                    {item.category} {pct(item.share, 0)}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : null}
      {!data.weighting.applied && canConfigure ? (
        <Button size="sm" onClick={onCorrect}>Corregir por población</Button>
      ) : null}
    </section>
  );
}

function WeightingConfig({
  surveyId,
  config,
  composition,
  requestOptions,
  onClose,
}: {
  surveyId: number;
  config: SurveyInferenceConfig;
  composition?: SurveyInference['composition'];
  requestOptions?: ApiFetchOptions;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Draft>(() => {
    const initial = toDraft(config);
    // First time: offer sex with the categories people actually answered, so only the % is missing.
    if (!initial.variables.length && composition?.genero?.length) {
      initial.variables = [{
        field: 'genero',
        rows: composition.genero.filter((item) => item.key !== 'no_binario').map((item) => ({ category: item.category, share: '' })),
      }];
    }
    return initial;
  });
  const mutation = useMutation({
    mutationFn: () => saveSurveyInferenceConfig(surveyId, draftToConfig(draft), requestOptions),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['survey-inference', surveyId] });
      onClose();
    },
  });
  const used = new Set(draft.variables.map((variable) => variable.field));
  const nextField = FIELDS.find((field) => !used.has(field.value));
  const update = (index: number, change: (variable: VariableDraft) => VariableDraft) =>
    setDraft((current) => ({
      ...current,
      variables: current.variables.map((variable, i) => (i === index ? change(variable) : variable)),
    }));

  return (
    <form
      className="space-y-5 rounded-xl border border-primary/30 bg-primary/[0.03] p-4"
      onSubmit={(event) => {
        event.preventDefault();
        mutation.mutate();
      }}
      data-testid="inference-config"
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="inference-universe-label">A quién representa</Label>
          <Input
            id="inference-universe-label"
            placeholder="Personas mayores de 16 que viven en la ciudad"
            value={draft.universeLabel}
            onChange={(event) => setDraft({ ...draft, universeLabel: event.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="inference-universe">Cuántas son (opcional)</Label>
          <Input
            id="inference-universe"
            inputMode="numeric"
            placeholder="40000"
            value={draft.universe}
            onChange={(event) => setDraft({ ...draft, universe: event.target.value })}
          />
        </div>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Nivel de confianza</legend>
        <div className="flex flex-wrap gap-2">
          {['0.9', '0.95', '0.99'].map((value) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={draft.confidence === value ? 'default' : 'outline'}
              aria-pressed={draft.confidence === value}
              onClick={() => setDraft({ ...draft, confidence: value })}
            >
              {Number(value) * 100} %
            </Button>
          ))}
        </div>
      </fieldset>

      <div className="space-y-3">
        <div>
          <p className="text-sm font-medium">¿Cómo es tu población en realidad?</p>
          <p className="text-xs text-muted-foreground">
            Al lado de cada grupo escribí qué porcentaje de tu población representa (lo sacás del censo o de un
            padrón). Ejemplo: Mujeres 52, Varones 48. Con eso, cada grupo pasa a pesar lo que pesa en tu ciudad.
          </p>
        </div>
        {draft.variables.map((variable, index) => {
          const meta = FIELDS.find((field) => field.value === variable.field);
          return (
            <div key={variable.field} className="space-y-2 rounded-lg border border-border bg-background p-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">{meta?.label ?? variable.field}</span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label={`Quitar ${meta?.label ?? variable.field}`}
                  onClick={() =>
                    setDraft({ ...draft, variables: draft.variables.filter((_, i) => i !== index) })
                  }
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
              {variable.rows.map((row, rowIndex) => (
                <div key={rowIndex} className="grid grid-cols-[minmax(0,1fr)_6rem] gap-2">
                  <Input
                    aria-label="Categoría"
                    placeholder={meta?.example ?? 'Categoría'}
                    value={row.category}
                    onChange={(event) =>
                      update(index, (current) => ({
                        ...current,
                        rows: current.rows.map((r, i) => (i === rowIndex ? { ...r, category: event.target.value } : r)),
                      }))
                    }
                  />
                  <Input
                    aria-label="Porcentaje en la población"
                    inputMode="decimal"
                    placeholder="% real"
                    value={row.share}
                    onChange={(event) =>
                      update(index, (current) => ({
                        ...current,
                        rows: current.rows.map((r, i) => (i === rowIndex ? { ...r, share: event.target.value } : r)),
                      }))
                    }
                  />
                </div>
              ))}
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  update(index, (current) => ({ ...current, rows: [...current.rows, { category: '', share: '' }] }))
                }
              >
                <Plus className="mr-1 h-4 w-4" /> Agregar categoría
              </Button>
            </div>
          );
        })}
        {nextField && draft.variables.length < 5 ? (
          <div className="flex flex-wrap gap-2">
            {FIELDS.filter((field) => !used.has(field.value)).map((field) => (
              <Button
                key={field.value}
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setDraft({
                    ...draft,
                    variables: [
                      ...draft.variables,
                      {
                        field: field.value,
                        rows: composition?.[field.value]?.length
                          ? composition[field.value].map((item) => ({ category: item.category, share: '' }))
                          : [{ category: '', share: '' }, { category: '', share: '' }],
                      },
                    ],
                  })
                }
              >
                <Plus className="mr-1 h-4 w-4" /> {field.label}
              </Button>
            ))}
          </div>
        ) : null}
      </div>

      <label className="flex items-center justify-between gap-4 rounded-lg border border-border bg-background p-3">
        <span>
          <span className="block text-sm font-medium">Excluir respuestas sospechosas</span>
          <span className="block text-xs text-muted-foreground">Quedan guardadas, pero no cuentan en los resultados.</span>
        </span>
        <Switch
          checked={draft.excludeFlagged}
          onCheckedChange={(checked) => setDraft({ ...draft, excludeFlagged: checked })}
          aria-label="Excluir respuestas sospechosas"
        />
      </label>

      {mutation.isError ? (
        <p className="text-sm text-destructive" role="alert">
          No se pudo guardar. Revisá que cada variable tenga al menos dos categorías con su peso.
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Guardar y recalcular
        </Button>
      </div>
    </form>
  );
}

export function SurveyInferencePanel({
  surveyId,
  requestOptions,
  canConfigure = true,
  dataMode,
}: {
  surveyId: number;
  requestOptions?: ApiFetchOptions;
  canConfigure?: boolean;
  dataMode?: 'real' | 'synthetic';
}) {
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const query = useQuery<SurveyInference>({
    queryKey: ['survey-inference', surveyId, requestOptions?.tenantSlug ?? null, dataMode ?? 'real'],
    queryFn: () => getSurveyInference(surveyId, requestOptions, dataMode ? { data_mode: dataMode } : undefined),
    refetchInterval: editing ? false : LIVE_REFRESH_MS,
    refetchIntervalInBackground: false,
    staleTime: 15_000,
  });
  const data = query.data;
  const design = DESIGN_COPY[data?.design ?? 'unknown'];
  const sheetText = useMemo(
    () =>
      data
        ? [...data.technical_sheet.lines.map((line) => `${line.label}: ${line.value}`), '', data.technical_sheet.note].join('\n')
        : '',
    [data],
  );
  const updatedAt = query.dataUpdatedAt ? new Date(query.dataUpdatedAt) : null;

  return (
    <Card data-testid="survey-inference-panel">
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2">
              <Scale className="h-5 w-5 text-primary" aria-hidden /> Resultados con rigor
            </CardTitle>
            <CardDescription>
              Ponderados por la población real, con control de calidad y ficha técnica lista para publicar.
            </CardDescription>
          </div>
          <div className="flex items-center gap-3">
            {updatedAt ? (
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground" aria-live="polite">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-60 motion-safe:animate-ping" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                </span>
                En vivo · {updatedAt.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}
              </span>
            ) : null}
            {canConfigure && data && !editing ? (
              <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
                Corregir por población
              </Button>
            ) : null}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {query.isLoading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Calculando resultados…
          </div>
        ) : null}
        {query.isError && !data ? (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/40 p-3 text-sm">
            <span>No pudimos calcular los resultados. Revisá tu conexión y reintentá.</span>
            <Button size="sm" variant="outline" onClick={() => query.refetch()}>
              Reintentar
            </Button>
          </div>
        ) : null}

        {data ? (
          <>
            <section className={cn('flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4', design.tone)}>
              <div>
                <p className="text-sm font-semibold">{design.label}</p>
                <p className="text-sm opacity-90">{design.detail}</p>
              </div>
              {data.sample.margin_of_error !== null ? (
                <p className="text-right">
                  <span className="block text-2xl font-semibold tabular-nums">±{pct(data.sample.margin_of_error)}</span>
                  <span className="text-xs opacity-80">margen con {Math.round(data.sample.confidence * 100)} % de confianza</span>
                </p>
              ) : null}
            </section>

            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: 'Respuestas', value: number(data.sample.responses) },
                { label: 'Usadas en el cálculo', value: number(data.sample.used) },
                {
                  label: 'Equivalen a',
                  value: data.weighting.applied ? number(data.sample.effective_n) : '—',
                  hint: data.weighting.applied ? 'casos tras ponderar' : 'sin ponderar',
                },
                {
                  label: 'Calidad',
                  value: data.quality.score !== null ? pct(data.quality.score, 0) : '—',
                  hint: data.quality.flagged ? `${data.quality.flagged} sospechosas` : 'sin alertas',
                },
              ].map((item) => (
                <div key={item.label} className="rounded-xl border border-border/70 p-3">
                  <dt className="text-xs text-muted-foreground">{item.label}</dt>
                  <dd className="text-xl font-semibold tabular-nums text-foreground">{item.value}</dd>
                  {item.hint ? <dd className="text-xs text-muted-foreground">{item.hint}</dd> : null}
                </div>
              ))}
            </dl>

            {!editing && data.sample.used > 0 ? (
              <WhyCorrect data={data} canConfigure={canConfigure} onCorrect={() => setEditing(true)} />
            ) : null}

            {editing && canConfigure ? (
              <WeightingConfig
                surveyId={surveyId}
                config={data.config}
                composition={data.composition}
                requestOptions={requestOptions}
                onClose={() => setEditing(false)}
              />
            ) : null}

            {data.results.length ? (
              <section className="grid gap-4 lg:grid-cols-2" aria-label="Resultados por pregunta">
                {data.results.map((question) => (
                  <QuestionResult key={question.question_id} question={question} weighted={data.weighting.applied} />
                ))}
              </section>
            ) : (
              <p className="text-sm text-muted-foreground">
                Esta encuesta todavía no tiene preguntas de opciones para calcular.
              </p>
            )}

            {data.weighting.applied ? (
              <section className="space-y-3" aria-label="Cómo se corrigió la muestra">
                <h3 className="text-sm font-semibold">Cómo se corrigió la muestra</h3>
                {!data.weighting.converged ? (
                  <p className="flex items-center gap-2 text-sm text-amber-800 dark:text-amber-200">
                    <AlertTriangle className="h-4 w-4" /> La muestra está muy lejos de la población: la corrección es
                    parcial.
                  </p>
                ) : null}
                <div className="grid gap-3 md:grid-cols-2">
                  {data.weighting.variables.map((variable) => (
                    <div key={variable.field} className="space-y-2 rounded-xl border border-border/70 p-3">
                      <p className="text-sm font-medium">
                        {FIELDS.find((field) => field.value === variable.field)?.label ?? variable.field}
                      </p>
                      <ul className="space-y-1.5 text-sm">
                        {variable.categories.map((category) => (
                          <li key={category.category} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                            <span className="truncate">{category.category}</span>
                            <span className="tabular-nums text-muted-foreground">
                              respondió {pct(category.sample, 0)} · población {pct(category.target, 0)}
                            </span>
                          </li>
                        ))}
                      </ul>
                      {variable.empty_categories.length ? (
                        <p className="text-xs text-amber-800 dark:text-amber-200">
                          Nadie respondió en: {variable.empty_categories.join(', ')}.
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            {data.quality.flagged ? (
              <section className="space-y-2 rounded-xl border border-border/70 p-4" aria-label="Control de calidad">
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  <ShieldCheck className="h-4 w-4 text-primary" /> Control de calidad
                </h3>
                <ul className="space-y-1 text-sm">
                  {Object.entries(data.quality.reasons).map(([reason, count]) => (
                    <li key={reason} className="flex justify-between gap-3">
                      <span>{data.quality.reason_labels[reason] ?? reason}</span>
                      <span className="tabular-nums text-muted-foreground">{count}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-muted-foreground">
                  {data.config.exclude_flagged
                    ? `Se excluyeron ${data.sample.excluded} respuestas del cálculo.`
                    : 'Están incluidas en el cálculo. Podés excluirlas en “Ajustar ponderación”.'}
                </p>
              </section>
            ) : null}

            <section className="space-y-3 rounded-xl border border-border bg-muted/30 p-4" aria-label="Ficha técnica">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold">Ficha técnica</h3>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(sheetText);
                      setCopied(true);
                      window.setTimeout(() => setCopied(false), 2000);
                    } catch {
                      setCopied(false);
                    }
                  }}
                >
                  {copied ? <Check className="mr-1 h-4 w-4" /> : <Copy className="mr-1 h-4 w-4" />}
                  {copied ? 'Copiada' : 'Copiar ficha'}
                </Button>
              </div>
              <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                {data.technical_sheet.lines.map((line) => (
                  <div key={line.label} className="grid grid-cols-[9rem_minmax(0,1fr)] gap-2">
                    <dt className="text-muted-foreground">{line.label}</dt>
                    <dd className="text-foreground">{line.value}</dd>
                  </div>
                ))}
              </dl>
              <p className="text-xs text-muted-foreground">{data.technical_sheet.note}</p>
            </section>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}

export default SurveyInferencePanel;
