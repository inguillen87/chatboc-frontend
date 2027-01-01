import React, { useId, useMemo, useRef, useState } from 'react';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CalendarClock, CircleDot, Clock3, Hourglass, Inbox, Layers, Loader2, MessageCircle, RefreshCw, SlidersHorizontal, UserRound, Wrench, type LucideIcon } from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';

import { ViewState } from '@/components/app-shell/ViewState';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SolapasPanel, idSolapa } from '@/components/ui/solapas-panel';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useTenant } from '@/context/TenantContext';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { getErrorMessage } from '@/utils/api';

import {
  OPERATIONAL_QUEUE_AGE_BUCKETS,
  OPERATIONAL_QUEUE_DEFAULT_LIMIT,
  OPERATIONAL_QUEUE_SLA_STATES,
  OPERATIONAL_QUEUE_SOURCE_MODELS,
  OperationalQueueContractError,
  assertOperationalQueuePageChain,
  buildOperationalQueueSearchParams,
  getOperationalQueuePage,
  operationalQueueQueryKey,
  parseOperationalQueueSearchParams,
  type OperationalQueueAgeBucket,
  type OperationalQueueFilters,
  type OperationalQueueItem,
  type OperationalQueuePage,
  type OperationalQueueSlaState,
  type OperationalQueueSourceModel,
} from './operationalQueueApi';

const SLA_LABELS: Record<OperationalQueueSlaState, string> = {
  breached: 'Vencido',
  at_risk: 'Por vencer',
  unknown: 'Sin plazo cargado',
  healthy: 'En plazo',
  not_eligible: 'No aplica',
};

const AGE_LABELS: Record<OperationalQueueAgeBucket, string> = {
  lt_1h: 'Menos de 1 hora',
  '1h_4h': '1 a 4 horas',
  '4h_24h': '4 a 24 horas',
  '1d_3d': '1 a 3 días',
  '3d_7d': '3 a 7 días',
  gte_7d: '7 días o más',
  unknown: 'Sin fecha',
};

const SOURCE_LABELS: Record<OperationalQueueSourceModel, string> = {
  TenantTicket: 'Caso general',
  MunicipioTicket: 'Reclamo municipal',
  PymeTicket: 'Caso de empresa',
};

const OPTIONAL_FILTER = '__all__';

const formatTimestamp = (value: string | null) => {
  if (!value) return 'Sin fecha verificable';
  return new Intl.DateTimeFormat('es-AR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(value));
};

const valueFromForm = (formData: FormData, key: string) => {
  const value = formData.get(key);
  return typeof value === 'string' ? value.trim() : '';
};

const buildFiltersFromForm = (form: HTMLFormElement): URLSearchParams => {
  const formData = new FormData(form);
  const search = new URLSearchParams({ queue: 'open' });
  ['sla', 'age', 'assignee', 'source_model', 'category'].forEach((key) => {
    const rawValue = valueFromForm(formData, key);
    const value = key === 'category' ? rawValue.toLowerCase() : rawValue;
    if (value && value !== OPTIONAL_FILTER) search.set(key, value);
  });
  const limit = valueFromForm(formData, 'limit');
  search.set('limit', limit || String(OPERATIONAL_QUEUE_DEFAULT_LIMIT));
  return search;
};

type Agrupar = 'estado' | 'antiguedad';
interface Columna { id: string; nombre: string; icono: LucideIcon; tono: string; items: OperationalQueueItem[] }

/** Each office words its states its own way; for whoever attends there are four situations. */
const situacionDe = (status: string): 'nuevos' | 'curso' | 'espera' | 'otros' => {
  const s = status.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, '_');
  if (/^(nuevo|open|abierto|new|pendiente|recibido|created)/.test(s)) return 'nuevos';
  if (/(esper|wait|pausa|hold|en_vivo|live)/.test(s)) return 'espera';
  if (/(proceso|progress|asignado|assigned|curso|derivado|visto|activo|active)/.test(s)) return 'curso';
  return 'otros';
};

const POR_ESTADO = [
  { id: 'nuevos', nombre: 'Nuevos', icono: CircleDot, tono: 'text-sky-700 dark:text-sky-300' },
  { id: 'curso', nombre: 'En curso', icono: Wrench, tono: 'text-violet-700 dark:text-violet-300' },
  { id: 'espera', nombre: 'Esperando', icono: Hourglass, tono: 'text-amber-800 dark:text-amber-300' },
  { id: 'otros', nombre: 'Otros', icono: Layers, tono: 'text-muted-foreground' },
] as const;

const POR_ANTIGUEDAD = [
  { id: 'hoy', nombre: 'Hoy', icono: CircleDot, tono: 'text-emerald-700 dark:text-emerald-300', tramos: ['lt_1h', '1h_4h', '4h_24h'] },
  { id: 'dias', nombre: '1 a 3 días', icono: Clock3, tono: 'text-sky-700 dark:text-sky-300', tramos: ['1d_3d'] },
  { id: 'semana', nombre: '3 a 7 días', icono: Hourglass, tono: 'text-amber-800 dark:text-amber-300', tramos: ['3d_7d'] },
  { id: 'viejos', nombre: 'Más de 7 días', icono: CalendarClock, tono: 'text-red-700 dark:text-red-300', tramos: ['gte_7d', 'unknown'] },
] as const;

const armarColumnas = (items: OperationalQueueItem[], agrupar: Agrupar): Columna[] => {
  const columnas: Columna[] = agrupar === 'estado'
    ? POR_ESTADO.map((c) => ({ ...c, items: items.filter((item) => situacionDe(item.status) === c.id) }))
    : POR_ANTIGUEDAD.map(({ tramos, ...c }) => ({ ...c, items: items.filter((item) => (tramos as readonly string[]).includes(item.age_bucket)) }));
  // «Otros» only takes room when something really falls there.
  return columnas.filter((c) => c.id !== 'otros' || c.items.length > 0);
};

const comoTexto = (value: string) => {
  const texto = value.replaceAll('_', ' ').trim();
  return texto.charAt(0).toUpperCase() + texto.slice(1);
};
const CANALES: Record<string, string> = { whatsapp: 'WhatsApp', web: 'Web', email: 'Correo', phone: 'Teléfono', telefono: 'Teléfono' };

/** Filters one tap away: what someone in charge asks first thing in the morning. */
const ATAJOS: Array<{ id: string; nombre: string; icono: LucideIcon; filtro: Partial<OperationalQueueFilters> }> = [
  { id: 'todos', nombre: 'Todos', icono: Inbox, filtro: {} },
  { id: 'vencidos', nombre: 'Vencidos', icono: AlertTriangle, filtro: { sla: 'breached' } },
  { id: 'riesgo', nombre: 'Por vencer', icono: Hourglass, filtro: { sla: 'at_risk' } },
  { id: 'libres', nombre: 'Sin responsable', icono: UserRound, filtro: { assignee: 'unassigned' } },
  { id: 'viejos', nombre: 'Más de 7 días', icono: CalendarClock, filtro: { age: 'gte_7d' } },
];
const claveDe = (filters: Partial<OperationalQueueFilters>) =>
  ['sla', 'age', 'assignee', 'source_model', 'category'].map((k) => (filters as Record<string, unknown>)[k] ?? '').join('|');

/** On a phone the column starts with these; the rest is one tap away. */
const EN_EL_TELEFONO = 8;

function TarjetaCaso({ item, href, className = '' }: { item: OperationalQueueItem; href: string; className?: string }) {
  const vencido = item.sla.state === 'breached';
  const porVencer = item.sla.state === 'at_risk';
  const canal = item.channel ? CANALES[item.channel.toLowerCase()] ?? comoTexto(item.channel) : null;
  return (
    <li className={`w-full max-w-none ${className}`}>
      <Link to={href} aria-label={`Abrir caso: ${item.title}`}
        className={`group block rounded-xl border border-l-4 bg-card p-3 shadow-sm transition-[transform,box-shadow,border-color] hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-md motion-reduce:transform-none ${
          vencido ? 'border-l-red-600' : porVencer ? 'border-l-amber-500' : 'border-l-primary/50'}`}>
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug">{item.title}</h3>
        <p className="mt-1 truncate text-xs text-muted-foreground">
          {[item.category ? comoTexto(item.category) : null, canal].filter(Boolean).join(', ') || SOURCE_LABELS[item.source_model]}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
          {vencido || porVencer ? (
            <Badge variant={vencido ? 'destructive' : 'outline'} className={porVencer ? 'border-amber-400 text-amber-800 dark:text-amber-300' : undefined}>{SLA_LABELS[item.sla.state]}</Badge>
          ) : null}
          <span className="inline-flex items-center gap-1 text-muted-foreground" title={`Creado: ${formatTimestamp(item.created_at)}`}>
            <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />{AGE_LABELS[item.age_bucket]}
          </span>
          <span className={`ml-auto inline-flex items-center gap-1 ${item.assignee_id ? 'text-muted-foreground' : 'font-semibold text-foreground'}`}>
            <UserRound className="h-3.5 w-3.5" aria-hidden="true" />{item.assignee_id ? 'Con responsable' : 'Sin responsable'}
          </span>
        </div>
      </Link>
    </li>
  );
}

function Tablero({ items, agrupar, hrefDe }: { items: OperationalQueueItem[]; agrupar: Agrupar; hrefDe: (item: OperationalQueueItem) => string }) {
  const columnas = useMemo(() => armarColumnas(items, agrupar), [items, agrupar]);
  const panelId = `${useId()}-columna`;
  const [elegida, setElegida] = useState<string | null>(null);
  const [completa, setCompleta] = useState(false);
  // On a phone one column at a time, starting with the first one that has something to do.
  const activa = columnas.find((c) => c.id === elegida)?.id ?? columnas.find((c) => c.items.length > 0)?.id ?? columnas[0].id;
  return (
    <section aria-label="Lista de casos abiertos">
      <SolapasPanel nombre="Columnas del tablero" panelId={panelId} activa={activa} onCambiar={(id) => { setElegida(id); setCompleta(false); }} className="mb-3 md:hidden"
        solapas={columnas.map((c) => ({ id: c.id, label: c.nombre, icon: c.icono, aviso: String(c.items.length) }))} />
      <div id={panelId} className={`grid grid-cols-1 gap-3 ${columnas.length >= 4 ? 'md:grid-cols-2 xl:grid-cols-4' : 'md:grid-cols-3'}`}>
        {columnas.map((c) => {
          const Icono = c.icono;
          return (
            <section key={c.id} aria-labelledby={`${idSolapa(panelId, c.id)}-titulo`}
              className={`${c.id === activa ? 'flex' : 'hidden md:flex'} min-h-0 min-w-0 flex-col rounded-2xl border bg-muted/40 p-2`}>
              <h2 id={`${idSolapa(panelId, c.id)}-titulo`} className="hidden items-center gap-2 px-2 pb-2 pt-1 text-sm font-semibold md:flex">
                <Icono className={`h-4 w-4 ${c.tono}`} aria-hidden="true" />
                {c.nombre}
                <span className="ml-auto rounded-full bg-background px-2 py-0.5 text-xs tabular-nums text-foreground">{c.items.length}</span>
              </h2>
              {c.items.length ? (
                <ul className="space-y-2 overflow-y-auto p-1 md:max-h-[calc(100dvh-26rem)] md:min-h-[12rem]">
                  {c.items.map((item, i) => (
                    <TarjetaCaso key={item.queue_id} item={item} href={hrefDe(item)} className={!completa && i >= EN_EL_TELEFONO ? 'hidden md:block' : ''} />
                  ))}
                  {!completa && c.items.length > EN_EL_TELEFONO ? (
                    <li className="w-full max-w-none md:hidden">
                      <Button type="button" variant="outline" className="min-h-11 w-full" onClick={() => setCompleta(true)}>
                        Ver {c.items.length - EN_EL_TELEFONO} casos más
                      </Button>
                    </li>
                  ) : null}
                </ul>
              ) : (
                <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Nada por acá</p>
              )}
            </section>
          );
        })}
      </div>
    </section>
  );
}

const buildTicketWorkspaceHref = (tenantSlug: string, item: OperationalQueueItem) => {
  const search = new URLSearchParams({
    ticket_id: item.source_id,
    source_model: item.source_model,
    focus: 'operational_queue',
  });
  return `/t/${encodeURIComponent(tenantSlug)}/tickets?${search.toString()}`;
};

function QueueFilters({
  filters,
  limit,
  formKey,
  categorias,
  onApply,
  onReset,
  onAtajo,
}: {
  /** Categories already on screen, offered while typing. */
  categorias: string[];
  onAtajo: (filtro: Partial<OperationalQueueFilters>) => void;
  filters: OperationalQueueFilters;
  limit: number;
  formKey: string;
  onApply: (form: HTMLFormElement) => void;
  onReset: () => void;
}) {
  const activo = claveDe(filters);
  const conOtros = !ATAJOS.some((a) => claveDe(a.filtro) === activo);
  return (
    <div className="space-y-2">
      <div role="group" aria-label="Filtros rápidos" className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-1 [&::-webkit-scrollbar]:hidden">
        {ATAJOS.map(({ id, nombre, icono: Icono, filtro }) => {
          const elegido = claveDe(filtro) === activo;
          return (
            <button key={id} type="button" aria-pressed={elegido} onClick={() => onAtajo(filtro)}
              className={`group flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:[outline-offset:-3px] sm:min-h-10 ${elegido ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:border-primary/60 hover:bg-primary/5'}`}>
              <Icono aria-hidden="true" className="h-4 w-4 transition-transform group-hover:scale-110 motion-reduce:transform-none" />
              {nombre}
            </button>
          );
        })}
      </div>
      <details className="rounded-xl border bg-card px-4" open={conOtros || undefined}>
        <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold">
          <SlidersHorizontal className="h-4 w-4 text-primary" aria-hidden="true" />
          Más filtros
        </summary>
        <form
          key={formKey}
          className="grid grid-cols-2 gap-3 pb-4 pt-1 lg:grid-cols-6"
          onSubmit={(event) => {
            event.preventDefault();
            onApply(event.currentTarget);
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="queue-sla">Plazo</Label>
            <select
              id="queue-sla"
              name="sla"
              defaultValue={filters.sla ?? OPTIONAL_FILTER}
              className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
            >
              <option value={OPTIONAL_FILTER}>Todos</option>
              {OPERATIONAL_QUEUE_SLA_STATES.map((state) => (
                <option key={state} value={state}>{SLA_LABELS[state]}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="queue-age">Antigüedad</Label>
            <select
              id="queue-age"
              name="age"
              defaultValue={filters.age ?? OPTIONAL_FILTER}
              className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
            >
              <option value={OPTIONAL_FILTER}>Todas</option>
              {OPERATIONAL_QUEUE_AGE_BUCKETS.map((bucket) => (
                <option key={bucket} value={bucket}>{AGE_LABELS[bucket]}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="queue-source">Origen</Label>
            <select
              id="queue-source"
              name="source_model"
              defaultValue={filters.source_model ?? OPTIONAL_FILTER}
              className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
            >
              <option value={OPTIONAL_FILTER}>Todos</option>
              {OPERATIONAL_QUEUE_SOURCE_MODELS.map((source) => (
                <option key={source} value={source}>{SOURCE_LABELS[source]}</option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="queue-assignee">Responsable</Label>
            <select
              id="queue-assignee"
              name="assignee"
              defaultValue={filters.assignee ?? OPTIONAL_FILTER}
              className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
            >
              <option value={OPTIONAL_FILTER}>Todos</option>
              <option value="unassigned">Sin responsable</option>
              {filters.assignee && filters.assignee !== 'unassigned' ? <option value={filters.assignee}>Persona n.º {filters.assignee}</option> : null}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="queue-category">Categoría</Label>
            <Input
              id="queue-category"
              name="category"
              defaultValue={filters.category ?? ''}
              placeholder="Todas"
              list="queue-category-opciones"
              maxLength={100}
              autoComplete="off"
            />
            <datalist id="queue-category-opciones">{categorias.map((c) => <option key={c} value={c} />)}</datalist>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="queue-limit">Por página</Label>
            <select
              id="queue-limit"
              name="limit"
              defaultValue={String(limit)}
              className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm"
            >
              {![10, 25, 50, 100].includes(limit) ? <option value={limit}>{limit}</option> : null}
              {[10, 25, 50, 100].map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </div>

          <div className="col-span-2 flex flex-wrap gap-2 lg:col-span-6">
            <Button type="submit">Aplicar filtros</Button>
            <Button type="button" variant="outline" onClick={onReset}>Limpiar</Button>
          </div>
        </form>
      </details>
    </div>
  );
}

export default function TicketsBoardPage() {
  const queryClient = useQueryClient();
  const [agrupar, setAgrupar] = useState<Agrupar>('estado');
  const { currentSlug } = useTenant();
  const { tenant: routeTenant } = useParams<{ tenant?: string }>();
  const { isOnline } = useNetworkStatus();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawSearch = searchParams.toString();
  const searchState = useMemo(
    () => parseOperationalQueueSearchParams(new URLSearchParams(rawSearch)),
    [rawSearch],
  );
  const tenantSlug = routeTenant?.trim() || currentSlug?.trim() || '';
  const filterKey = buildOperationalQueueSearchParams(searchState.filters, searchState.limit).toString();
  const queryEnabled = Boolean(tenantSlug) && searchState.errors.length === 0;
  const queueKey = operationalQueueQueryKey(tenantSlug || '__missing_tenant__', searchState.filters, searchState.limit);
  const queueIdentity = JSON.stringify(queueKey);
  const acceptedChainsRef = useRef(new Map<string, readonly OperationalQueuePage[]>());

  const queueQuery = useInfiniteQuery({
    queryKey: queueKey,
    queryFn: async ({ pageParam, client }) => {
      const page = await getOperationalQueuePage({
        tenantSlug,
        filters: searchState.filters,
        cursor: pageParam,
        limit: searchState.limit,
      });
      const cached = client.getQueryData<{ pages: OperationalQueuePage[] }>(queueKey);
      const previousPages = pageParam === null
        ? []
        : acceptedChainsRef.current.get(queueIdentity) ?? cached?.pages ?? [];
      if (pageParam !== null) {
        const expectedCursor = previousPages[previousPages.length - 1]?.page.next_cursor;
        if (!expectedCursor || expectedCursor !== pageParam) {
          throw new OperationalQueueContractError('cursor de pagina no coincide con la pagina aceptada anterior');
        }
      }
      const nextChain = [...previousPages, page];
      assertOperationalQueuePageChain(nextChain);
      acceptedChainsRef.current.set(queueIdentity, nextChain);
      return page;
    },
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.page.has_more ? lastPage.page.next_cursor ?? undefined : undefined,
    enabled: queryEnabled,
    retry: 0,
    staleTime: 30_000,
    refetchInterval: (query) => {
      const pageCount = query.state.data?.pages.length ?? 0;
      return isOnline && pageCount === 1 ? 30_000 : false;
    },
  });

  const pages = queueQuery.data?.pages ?? [];
  const items = pages.flatMap((page) => page.items);
  const firstPage = pages[0];
  const autoRefreshEnabled = queryEnabled && isOnline && pages.length === 1;
  const refreshFromFirstPage = () => {
    acceptedChainsRef.current.delete(queueIdentity);
    return queryClient.resetQueries({ queryKey: queueKey, exact: true });
  };

  const categorias = Array.from(new Set(items.map((item) => item.category).filter((c): c is string => Boolean(c)))).sort();

  const filtersCard = (
    <QueueFilters
      categorias={categorias}
      onAtajo={(filtro) => setSearchParams(
        buildOperationalQueueSearchParams({ queue: 'open', ...filtro } as OperationalQueueFilters, searchState.limit),
        { replace: true },
      )}
      filters={searchState.filters}
      limit={searchState.limit}
      formKey={filterKey}
      onApply={(form) => setSearchParams(buildFiltersFromForm(form), { replace: true })}
      onReset={() => setSearchParams(
        buildOperationalQueueSearchParams({ queue: 'open' }, OPERATIONAL_QUEUE_DEFAULT_LIMIT),
        { replace: true },
      )}
    />
  );

  const header = (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Tablero de casos</h1>
        <p className="text-sm text-muted-foreground">Todo lo que está abierto, de un vistazo. Tocá un caso para atenderlo.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {!isOnline ? <Badge variant="destructive">Sin conexión</Badge> : null}
        {queryEnabled && pages.length > 0 ? (
          <Badge variant="outline" className="hidden sm:inline-flex">
            {!isOnline
              ? 'Actualización pausada sin conexión'
              : autoRefreshEnabled
                ? 'Se actualiza solo'
                : 'Actualizá a mano'}
          </Badge>
        ) : null}
        <Button
          type="button"
          variant="outline"
          className="group min-h-11 sm:min-h-10"
          disabled={!queryEnabled || !isOnline || queueQuery.isFetching}
          onClick={() => void refreshFromFirstPage()}
        >
          <RefreshCw className={`mr-2 h-4 w-4 ${queueQuery.isFetching ? 'animate-spin motion-reduce:animate-none' : 'transition-transform duration-300 group-hover:rotate-90 motion-reduce:transform-none'}`} aria-hidden="true" />
          Actualizar
        </Button>
        {tenantSlug ? (
          <Button asChild className="group min-h-11 sm:min-h-10">
            <Link to={`/t/${encodeURIComponent(tenantSlug)}/tickets`}>
              <MessageCircle className="mr-2 h-4 w-4 transition-transform group-hover:-translate-y-0.5 motion-reduce:transform-none" aria-hidden="true" />
              Ir a la bandeja
            </Link>
          </Button>
        ) : null}
      </div>
    </header>
  );

  if (!tenantSlug) {
    return (
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 sm:p-2">
        {header}
        {filtersCard}
        <ViewState status="error" title="Falta elegir la organización" description="Elegí una organización para ver sus casos." />
      </div>
    );
  }

  if (searchState.errors.length > 0) {
    return (
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 sm:p-2">
        {header}
        {filtersCard}
        <ViewState
          status="error"
          title="Filtros no válidos"
          description={searchState.errors.join(' ')}
          action={
            <Button
              type="button"
              variant="outline"
              onClick={() => setSearchParams(
                buildOperationalQueueSearchParams({ queue: 'open' }, OPERATIONAL_QUEUE_DEFAULT_LIMIT),
                { replace: true },
              )}
            >
              Quitar filtros
            </Button>
          }
        />
      </div>
    );
  }

  if (!isOnline && !queueQuery.data) {
    return (
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 sm:p-2">
        {header}
        {filtersCard}
        <ViewState status="offline" description="El tablero se actualiza cuando vuelva la conexión." />
      </div>
    );
  }

  if (queueQuery.isPending) {
    return (
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 sm:p-2">
        {header}
        {filtersCard}
        <ViewState status="loading" description="Buscando los casos abiertos…" />
      </div>
    );
  }

  if (queueQuery.isError && !queueQuery.data) {
    return (
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 sm:p-2">
        {header}
        {filtersCard}
        <ViewState
          status="error"
          description={getErrorMessage(queueQuery.error, 'No se pudo cargar el tablero.')}
          action={
            <Button type="button" variant="outline" onClick={() => void refreshFromFirstPage()}>
              <RefreshCw className="h-4 w-4" />
              Reintentar
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 sm:p-2">
      {header}
      {filtersCard}

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        <p role="status">
          <span className="font-semibold text-foreground" data-testid="casos-a-la-vista">{items.length}</span>{' '}
          {items.length === 1 ? 'caso a la vista' : 'casos a la vista'}
          {queueQuery.hasNextPage ? ', hay más para cargar' : ''}
          {firstPage?.access_scope.mode === 'employee_categories'
            ? `. Ves ${firstPage.access_scope.category_count === 1 ? 'la categoría que tenés asignada' : `las ${firstPage.access_scope.category_count} categorías que tenés asignadas`}`
            : ''}
        </p>
        <div role="group" aria-label="Agrupar por" className="flex rounded-full border bg-card p-0.5">
          {([['estado', 'Por estado'], ['antiguedad', 'Por antigüedad']] as const).map(([id, nombre]) => (
            <button key={id} type="button" aria-pressed={agrupar === id} onClick={() => setAgrupar(id)}
              className={`min-h-10 rounded-full px-4 text-xs font-semibold transition-colors focus-visible:[outline-offset:-3px] sm:min-h-8 ${agrupar === id ? 'bg-primary text-primary-foreground' : 'text-foreground hover:bg-muted'}`}>
              {nombre}
            </button>
          ))}
        </div>
      </div>

      {items.length === 0 ? (
        <ViewState status="empty" description="No hay casos abiertos para los filtros actuales." />
      ) : (
        <Tablero items={items} agrupar={agrupar} hrefDe={(item) => buildTicketWorkspaceHref(tenantSlug, item)} />
      )}

      {queueQuery.isRefetchError ? (
        <div className="flex flex-col gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between dark:bg-amber-500/10 dark:border-amber-400/30" role="status">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-800 dark:text-amber-200" />
            <p className="text-sm text-amber-950 dark:text-amber-200">
              No se pudo actualizar. Se conservan los {items.length} casos que ya estaban.
            </p>
          </div>
          <Button type="button" variant="outline" onClick={() => void refreshFromFirstPage()}>
            <RefreshCw className="h-4 w-4" />
            Reintentar
          </Button>
        </div>
      ) : null}

      {queueQuery.isFetchNextPageError ? (
        <div className="flex flex-col gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-4 sm:flex-row sm:items-center sm:justify-between" role="alert">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
            <p className="text-sm">No se pudieron cargar más casos. Los {items.length} que ya ves se conservan.</p>
          </div>
          <Button type="button" variant="outline" onClick={() => void queueQuery.fetchNextPage()}>
            <RefreshCw className="h-4 w-4" />
            Reintentar
          </Button>
        </div>
      ) : null}

      {queueQuery.hasNextPage && !queueQuery.isFetchNextPageError ? (
        <div className="flex justify-center">
          <Button
            type="button"
            variant="outline"
            disabled={queueQuery.isFetching}
            onClick={() => void queueQuery.fetchNextPage()}
          >
            {queueQuery.isFetchingNextPage ? <Loader2 className="h-4 w-4 animate-spin" /> : <Inbox className="h-4 w-4" />}
            {queueQuery.isFetchingNextPage ? 'Cargando página' : 'Cargar más'}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
