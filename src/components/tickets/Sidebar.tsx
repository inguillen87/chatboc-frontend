import React from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  CheckCheck,
  FileDown,
  FolderOpen,
  List,
  Search,
  X,
} from 'lucide-react';
import { useDebounce } from '@/hooks/useDebounce';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import TicketListItem from './TicketListItem';
import TicketFilterPopover from './TicketFilterPopover';
import { useTenant } from '@/context/TenantContext';
import { useTickets } from '@/context/TicketContext';
import { apiClient } from '@/api/client';
import {
  exportToPdf,
  exportToExcel,
  exportAllToPdf,
} from '@/services/exportService';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import {
  formatTicketDisplayLabel,
  formatTicketStatusLabel,
  normalizeTicketStatus,
} from '@/utils/ticketStatus';
import { resolveTenantSlug } from '@/utils/api';
import {
  getQueueScore,
  getQueueTimestamp,
  isRiskQueueTicket,
  isUnreadQueueTicket,
  isUnassignedQueueTicket,
} from '@/utils/ticketOperationalQueue';
import { plano } from '@/utils/buscar';
import { AccionesEnLote } from './AccionesEnLote';

interface SidebarProps {
  className?: string;
  onTicketSelected?: () => void;
  compact?: boolean;
  showFilterControl?: boolean;
  showListSummaryBar?: boolean;
  showQueueMetrics?: boolean;
}

const ITEMS_PER_PAGE = 10;
const QUEUE_ITEMS_PER_PAGE = 25;
const defaultFilters = {
  search: '',
  channel: 'all',
  status: 'all',
  area: 'all',
  agent: 'all',
  priority: 'all',
  sla: 'all',
  unread: 'all',
};

const Sidebar: React.FC<SidebarProps> = ({
  className,
  onTicketSelected,
  compact = false,
  showFilterControl = true,
  showListSummaryBar = true,
  showQueueMetrics = true,
}) => {
  const { currentSlug, tenant } = useTenant();
  const {
    tickets,
    filteredTickets,
    ticketsByCategory,
    selectedTicket,
    selectTicket,
    filters,
    setFilters,
    filterOptions,
    pagination,
    hasMoreTickets,
    loadingMoreTickets,
    loadMoreTickets,
    updateTicket,
  } = useTickets();
  // Choosing several cases to act on all of them. `null` while the list works as always.
  const [elegidos, setElegidos] = React.useState<string[] | null>(null);
  const [huboCambios, setHuboCambios] = React.useState(false);
  React.useEffect(() => { if (!elegidos) setHuboCambios(false); }, [elegidos]);
  const [searchTerm, setSearchTerm] = React.useState('');
  const debouncedSearchTerm = useDebounce(searchTerm, 300);
  const [visibleCounts, setVisibleCounts] = React.useState<{
    [key: string]: number;
  }>({});
  const [openCategories, setOpenCategories] = React.useState<string[]>([]);
  const [backendCategories, setBackendCategories] = React.useState<string[]>(
    [],
  );
  const [showEmptyCategories, setShowEmptyCategories] = React.useState(false);
  const [listMode, setListMode] = React.useState<'queue' | 'categories'>('queue');
  const [queueVisibleCount, setQueueVisibleCount] = React.useState(
    QUEUE_ITEMS_PER_PAGE,
  );
  const delegatedHeader = !showFilterControl;
  const previousOpenCategoriesRef = React.useRef<string[] | null>(null);
  const searchInputId = React.useId();
  const contextSearchTerm = typeof (filters as any).search === 'string' ? (filters as any).search : '';
  const previousContextSearchRef = React.useRef(contextSearchTerm);
  const categoryTenantSlug = React.useMemo(
    () => resolveTenantSlug(currentSlug || tenant?.slug, undefined, { persist: false }),
    [currentSlug, tenant?.slug],
  );

  React.useEffect(() => {
    if (previousContextSearchRef.current !== contextSearchTerm && contextSearchTerm !== searchTerm) {
      setSearchTerm(contextSearchTerm);
    }
    previousContextSearchRef.current = contextSearchTerm;
  }, [contextSearchTerm, searchTerm]);

  React.useEffect(() => {
    const nextSearch = debouncedSearchTerm.trim();
    if (contextSearchTerm === nextSearch) {
      return;
    }
    setFilters((current) => ({
      ...defaultFilters,
      ...current,
      search: nextSearch,
    }));
  }, [contextSearchTerm, debouncedSearchTerm, setFilters]);

  React.useEffect(() => {
    if (compact) {
      setListMode('queue');
    }
  }, [compact]);

  React.useEffect(() => {
    const fetchCategories = async () => {
      if (categoryTenantSlug) {
        try {
          const cats = await apiClient.adminGetTicketCategories(categoryTenantSlug);
          setBackendCategories(cats.map((c: any) => c.nombre));
        } catch (e) {
          console.error('Failed to load ticket categories', e);
        }
      }
    };
    fetchCategories();
  }, [categoryTenantSlug]);

  const selectedCategory = React.useMemo(() => {
    if (!selectedTicket) {
      return null;
    }

    const status = normalizeTicketStatus(selectedTicket.estado);

    if (status === 'resuelto') {
      return 'Resueltos';
    }

    return selectedTicket.categoria || 'General';
  }, [selectedTicket]);

  const filteredTicketsByCategory = React.useMemo(() => {
    const baseCategories = { ...ticketsByCategory };
    // Ensure all backend categories exist even if empty
    backendCategories.forEach((cat) => {
      if (!baseCategories[cat]) {
        baseCategories[cat] = [];
      }
    });
    // Keep call requests grouped so operators can answer them without scanning every category.
    const callRequestTerms = [
      'solicitud de llamada',
      'solicito llamada',
      'pedir llamada',
      'llamarme',
    ];
    const callRequests: any[] = [];
    if (baseCategories['Solicitudes de Llamada']) {
      callRequests.push(...baseCategories['Solicitudes de Llamada']);
      delete baseCategories['Solicitudes de Llamada'];
    }
    Object.keys(baseCategories).forEach((cat) => {
      const remainingTickets: any[] = [];
      baseCategories[cat].forEach((ticket) => {
        const subject = (ticket.asunto || '').toLowerCase();
        const content = (ticket.mensaje || '').toLowerCase();

        if (
          callRequestTerms.some(
            (term) => subject.includes(term) || content.includes(term),
          )
        ) {
          callRequests.push(ticket);
        } else {
          remainingTickets.push(ticket);
        }
      });
      baseCategories[cat] = remainingTickets;
    });
    if (callRequests.length > 0) {
      baseCategories['Solicitudes de Llamada'] = callRequests;
    }

    if (!debouncedSearchTerm) {
      return baseCategories;
    }
    const filtered: { [key: string]: any[] } = {};
    // The same rule as the server: every word has to appear somewhere in the case; a phone, by its digits.
    const words = plano(debouncedSearchTerm).split(/\s+/).filter(Boolean);
    const digits = /^[\d\s()+.-]+$/.test(debouncedSearchTerm) ? debouncedSearchTerm.replace(/\D/g, '') : '';

    // Iterate over merged categories
    for (const category in baseCategories) {
      const tickets = baseCategories[category].filter((ticket) => {
        const fields = [
          ticket.asunto,
          ticket.display_name,
          ticket.nombre_usuario,
          ticket.nro_ticket,
          ticket.telefono,
          ticket.email,
          ticket.dni,
          ticket.informacion_personal_vecino?.nombre,
          ticket.informacion_personal_vecino?.telefono,
          ticket.informacion_personal_vecino?.email,
          ticket.informacion_personal_vecino?.dni,
          ticket.direccion,
          ticket.distrito,
          ticket.categoria,
          ticket.estado,
        ];
        const text = plano(fields.filter(Boolean).join(' '));
        if (words.every((word) => text.includes(word))) return true;
        return digits.length >= 6 && [ticket.telefono, ticket.informacion_personal_vecino?.telefono]
          .some((phone) => String(phone ?? '').replace(/\D/g, '').includes(digits));
      });
      if (tickets.length > 0) {
        filtered[category] = tickets;
      }
    }
    return filtered;
  }, [ticketsByCategory, backendCategories, debouncedSearchTerm]);

  React.useEffect(() => {
    const newVisibleCounts: { [key: string]: number } = {};
    for (const category in filteredTicketsByCategory) {
      newVisibleCounts[category] = ITEMS_PER_PAGE;
    }
    setVisibleCounts(newVisibleCounts);
    setQueueVisibleCount(QUEUE_ITEMS_PER_PAGE);
  }, [filteredTicketsByCategory]);

  React.useEffect(() => {
    setOpenCategories((prev) =>
      prev.filter((category) => Boolean(filteredTicketsByCategory[category])),
    );
  }, [filteredTicketsByCategory]);

  React.useEffect(() => {
    if (!selectedCategory) {
      return;
    }

    if (!filteredTicketsByCategory[selectedCategory]) {
      return;
    }

    setOpenCategories((prev) =>
      prev.includes(selectedCategory) ? prev : [...prev, selectedCategory],
    );
  }, [filteredTicketsByCategory, selectedCategory]);

  React.useEffect(() => {
    if (!debouncedSearchTerm) {
      return;
    }

    if (previousOpenCategoriesRef.current === null) {
      previousOpenCategoriesRef.current = openCategories.length
        ? openCategories
        : selectedCategory
          ? [selectedCategory]
          : [];
    }

    const categories = Object.keys(filteredTicketsByCategory);

    if (categories.length === 0) {
      if (openCategories.length > 0) {
        setOpenCategories([]);
      }
      return;
    }

    const sameOrder =
      categories.length === openCategories.length &&
      categories.every((category, index) => category === openCategories[index]);

    if (sameOrder) {
      return;
    }

    setOpenCategories(categories);
  }, [
    debouncedSearchTerm,
    filteredTicketsByCategory,
    openCategories,
    selectedCategory,
  ]);

  React.useEffect(() => {
    if (debouncedSearchTerm) {
      return;
    }

    if (previousOpenCategoriesRef.current === null) {
      return;
    }

    const restored = previousOpenCategoriesRef.current;
    previousOpenCategoriesRef.current = null;

    if (restored.length > 0) {
      setOpenCategories(restored);
      return;
    }

    if (selectedCategory) {
      setOpenCategories([selectedCategory]);
    } else {
      setOpenCategories([]);
    }
  }, [debouncedSearchTerm, selectedCategory]);

  const handleLoadMore = (category: string) => {
    setVisibleCounts((prev) => ({
      ...prev,
      [category]: (prev[category] || ITEMS_PER_PAGE) + ITEMS_PER_PAGE,
    }));
  };

  const secondaryFilterLabels = React.useMemo(
    () =>
      [
        filters.channel !== 'all' ? `Canal: ${formatTicketDisplayLabel(filters.channel, 'Otro canal')}` : null,
        filters.status !== 'all' ? `Estado: ${formatTicketStatusLabel(filters.status)}` : null,
        filters.area !== 'all' ? `Área: ${formatTicketDisplayLabel(filters.area, 'Área seleccionada')}` : null,
        filters.agent !== 'all' ? `Responsable: ${formatTicketDisplayLabel(filters.agent, 'Selección activa')}` : null,
        filters.priority !== 'all' ? `Prioridad: ${formatTicketDisplayLabel(filters.priority, 'Prioridad seleccionada')}` : null,
        filters.sla !== 'all' ? `Plazo: ${formatTicketDisplayLabel(filters.sla, 'Vista seleccionada')}` : null,
        filters.unread !== 'all' ? `Lectura: ${formatTicketDisplayLabel(filters.unread, 'Vista seleccionada')}` : null,
      ].filter(Boolean) as string[],
    [filters],
  );
  const secondaryFilterCount = secondaryFilterLabels.length;
  const hasSecondaryFilters = secondaryFilterCount > 0;
  const secondaryFilterCountLabel =
    secondaryFilterCount === 1
      ? '1 activo'
      : `${secondaryFilterCount} activos`;
  const hasActiveFilters = Boolean(debouncedSearchTerm) || hasSecondaryFilters;

  const resetFilters = () => {
    setSearchTerm('');
    setFilters(defaultFilters);
  };

  const categoryEntries = Object.entries(filteredTicketsByCategory) as [
    string,
    any[],
  ][];
  const sortedCategoryEntries = [...categoryEntries].sort(
    ([, leftTickets], [, rightTickets]) =>
      Number(rightTickets.length > 0) - Number(leftTickets.length > 0),
  );
  const visibleCategoryEntries = sortedCategoryEntries.filter(
    ([, categoryTickets]) => showEmptyCategories || categoryTickets.length > 0,
  );
  const emptyCategoryCount = categoryEntries.filter(
    ([, categoryTickets]) => categoryTickets.length === 0,
  ).length;
  const totalBackendTickets = pagination?.total_items ?? tickets.length;
  const queueEntries = visibleCategoryEntries
    .flatMap(([category, categoryTickets]) =>
      categoryTickets.map((ticket) => ({ category, ticket })),
    )
    .sort((left, right) => {
      const scoreDelta = getQueueScore(right.ticket) - getQueueScore(left.ticket);
      if (scoreDelta !== 0) return scoreDelta;
      return getQueueTimestamp(right.ticket) - getQueueTimestamp(left.ticket);
    });
  const queueUnreadCount = queueEntries.filter(({ ticket }) => isUnreadQueueTicket(ticket)).length;
  const queueRiskCount = queueEntries.filter(({ ticket }) => isRiskQueueTicket(ticket)).length;
  const queueUnassignedCount = queueEntries.filter(({ ticket }) => isUnassignedQueueTicket(ticket)).length;
  const visibleQueueEntries = queueEntries.slice(0, queueVisibleCount);
  const hasMoreQueueItems = visibleQueueEntries.length < queueEntries.length;
  const selectedQueueIndex = visibleQueueEntries.findIndex(
    ({ ticket }) => String(ticket.id) === String(selectedTicket?.id ?? ''),
  );
  const queueTabStopIndex = selectedQueueIndex >= 0 ? selectedQueueIndex : 0;
  const handleQueueItemKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;

    let nextIndex: number | null = null;
    if (event.key === 'ArrowDown') nextIndex = Math.min(currentIndex + 1, visibleQueueEntries.length - 1);
    if (event.key === 'ArrowUp') nextIndex = Math.max(currentIndex - 1, 0);
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = visibleQueueEntries.length - 1;
    if (nextIndex === null) return;

    event.preventDefault();
    if (nextIndex === currentIndex) return;

    const nextTicket = visibleQueueEntries[nextIndex]?.ticket;
    if (!nextTicket) return;

    const queueRoot = event.currentTarget.closest<HTMLElement>('[data-testid="sidebar-ticket-queue"]');
    selectTicket(nextTicket.id);
    window.requestAnimationFrame(() => {
      const nextButton = queueRoot?.querySelector<HTMLButtonElement>(
        `[data-ticket-queue-index="${nextIndex}"]`,
      );
      nextButton?.focus();
    });
  };
  const queueCaseCountLabel =
    queueEntries.length === 1
      ? '1 caso'
      : `${queueEntries.length.toLocaleString('es-AR')} casos`;
  const visibleRubrosCountLabel =
    visibleCategoryEntries.length === 1
      ? '1 visible'
      : `${visibleCategoryEntries.length.toLocaleString('es-AR')} visibles`;
  const visibleTicketCountLabel =
    filteredTickets.length === 1
      ? '1 visible'
      : `${filteredTickets.length.toLocaleString('es-AR')} visibles`;
  const listSummaryLabel =
    listMode === 'queue'
      ? `Casos por atender: ${queueCaseCountLabel}`
      : `Rubros: ${visibleRubrosCountLabel}`;
  const filterSummaryLabel = hasSecondaryFilters
    ? secondaryFilterCountLabel
    : debouncedSearchTerm
      ? 'Búsqueda activa'
      : 'Sin filtros';
  const activeFilterSummary = [
    debouncedSearchTerm ? `Búsqueda: ${debouncedSearchTerm}` : null,
    ...secondaryFilterLabels,
  ].filter(Boolean) as string[];
  const showVisibleSummaryBar = showListSummaryBar && !compact;
  const toolbarDensity = compact || delegatedHeader;
  const listSummaryTitle = activeFilterSummary.length
    ? activeFilterSummary.join(' | ')
    : 'Sin filtros activos';
  const casosElegidos = elegidos ? tickets.filter((ticket) => elegidos.includes(String(ticket.id))) : [];
  const alternar = (id: string | number) => setElegidos((antes) => {
    const clave = String(id);
    return antes?.includes(clave) ? antes.filter((x) => x !== clave) : [...(antes ?? []), clave];
  });
  const visiblesElegidos = Boolean(elegidos) && visibleQueueEntries.length > 0 && visibleQueueEntries.every(({ ticket }) => elegidos?.includes(String(ticket.id)));
  const botonVarios = listMode === 'queue' && queueEntries.length > 1 ? (
    <Button type="button" variant={elegidos ? 'secondary' : 'outline'} size="icon" className="h-11 w-11 shrink-0"
      aria-pressed={Boolean(elegidos)} aria-label={elegidos ? 'Dejar de elegir varios' : 'Elegir varios casos'} title={elegidos ? 'Dejar de elegir (X)' : 'Elegir varios (X)'}
      data-atajo="x" aria-keyshortcuts="x" onClick={() => setElegidos((antes) => (antes ? null : []))}>
      <CheckCheck className="h-4 w-4" aria-hidden="true" />
    </Button>
  ) : null;
  const listModeToggle = (
    <div
      className={cn(
        'grid grid-cols-2 gap-1 rounded-lg border border-border/70 bg-muted/60 p-1',
        toolbarDensity && 'shrink-0 bg-background/75 p-0.5',
      )}
      data-testid="sidebar-list-mode-toggle"
      data-layout={toolbarDensity ? 'toolbar' : 'inline'}
    >
      <Button
        type="button"
        variant={listMode === 'queue' ? 'secondary' : 'ghost'}
        size="sm"
        className={cn('min-h-11 gap-1.5 rounded-md px-3 text-xs', toolbarDensity && 'w-11 px-0')}
        aria-pressed={listMode === 'queue'}
        title="Ver casos por atender"
        onClick={() => setListMode('queue')}
      >
        <List className="h-3.5 w-3.5" />
        <span className={toolbarDensity ? 'sr-only' : undefined}>Casos</span>
      </Button>
      <Button
        type="button"
        variant={listMode === 'categories' ? 'secondary' : 'ghost'}
        size="sm"
        className={cn('min-h-11 gap-1.5 rounded-md px-3 text-xs', toolbarDensity && 'w-11 px-0')}
        aria-pressed={listMode === 'categories'}
        title="Ver rubros"
        onClick={() => setListMode('categories')}
      >
        <FolderOpen className="h-3.5 w-3.5" />
        <span className={toolbarDensity ? 'sr-only' : undefined}>Rubros</span>
      </Button>
    </div>
  );
  const filterControl = showFilterControl ? (
    <TicketFilterPopover
      compact={compact}
      hasSearchTerm={Boolean(debouncedSearchTerm)}
      onReset={resetFilters}
    />
  ) : null;

  return (
    <aside
      className={cn(
        'flex h-full min-h-0 min-w-0 shrink-0 flex-col border-r border-border bg-muted/20',
        className,
      )}
    >
      <div className={cn(
        'shrink-0 border-b border-border/70 bg-background/80',
        delegatedHeader ? 'space-y-1 p-1.5' : compact ? 'space-y-1.5 p-2' : 'space-y-2 p-2.5',
      )}>
        {compact ? (
          <div
            className={cn('flex min-w-0 items-center gap-1.5', delegatedHeader && 'gap-1')}
            data-testid="sidebar-search-controls"
            data-density={delegatedHeader ? 'delegated' : 'compact'}
          >
            <h1 className="sr-only">
              {tenant?.tipo === 'municipio' ? 'Reclamos' : 'Casos'}
            </h1>
            <div className="relative min-w-0 flex-1" role="search">
              <label className="sr-only" htmlFor={searchInputId}>
                Buscar reclamos por número, asunto, nombre, DNI o teléfono
              </label>
              <Search className="absolute left-2.5 top-3.5 h-4 w-4 text-muted-foreground" />
              <Input
                id={searchInputId}
                data-atajo="/"
                data-atajo-nombre="Buscar en la lista de casos"
                aria-keyshortcuts="/"
                placeholder="Buscar reclamo..."
                className="h-11 pl-8 text-xs"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <div
              className="flex shrink-0 items-center gap-1"
              data-testid="sidebar-compact-toolbar"
            >
              {showQueueMetrics ? (
                <span
                  data-testid="sidebar-compact-summary"
                  className={cn(
                    'inline-flex shrink-0 rounded-full border border-border/70 bg-muted/70 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-slate-700 dark:text-slate-300',
                    delegatedHeader && 'max-[330px]:hidden',
                  )}
                >
                  {filteredTickets.length.toLocaleString('es-AR')}/{totalBackendTickets.toLocaleString('es-AR')}
                </span>
              ) : null}
              {listModeToggle}
              {botonVarios}
              {filterControl}
              {hasActiveFilters ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-11 w-11 shrink-0 px-0"
                  aria-label="Limpiar filtros activos"
                  title="Limpiar filtros"
                  onClick={resetFilters}
                >
                  <X className="h-4 w-4" />
                </Button>
              ) : null}
              {!delegatedHeader ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-11 w-11 px-0"
                      title="Exportar"
                    >
                      <FileDown className="h-4 w-4" />
                      <span className="sr-only">Exportar</span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => exportToExcel(tickets)}>
                      Exportar todos (Excel)
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => exportAllToPdf(tickets)}>
                      Exportar todos (PDF)
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() =>
                        exportToPdf(selectedTicket, selectedTicket?.messages || [])
                      }
                      disabled={!selectedTicket}
                    >
                      Exportar caso actual (PDF)
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : null}
            </div>
            <p data-testid="sidebar-ticket-summary" className="sr-only">
              {filteredTickets.length.toLocaleString('es-AR')} filtrados -{' '}
              {tickets.length.toLocaleString('es-AR')} de{' '}
              {totalBackendTickets.toLocaleString('es-AR')} cargados
            </p>
          </div>
        ) : delegatedHeader ? (
          <>
            <h1 className="sr-only">
              {tenant?.tipo === 'municipio' ? 'Reclamos' : 'Casos'}
            </h1>
            <div
              className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-1.5"
              data-testid="sidebar-search-controls"
              data-density="delegated"
            >
              <div className="relative min-w-0" role="search">
                <label className="sr-only" htmlFor={searchInputId}>
                  Buscar reclamos por número, asunto, nombre, DNI o teléfono
                </label>
                <Search className="absolute left-2.5 top-3.5 h-4 w-4 text-muted-foreground" />
                <Input
                  id={searchInputId}
                  placeholder="Buscar por nro, asunto o vecino..."
                  className="h-11 pl-8 text-sm"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
              {listModeToggle}
              {botonVarios}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-11 w-11 px-0"
                    title="Exportar"
                  >
                    <FileDown className="h-4 w-4" />
                    <span className="sr-only">Exportar</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => exportToExcel(tickets)}>
                    Exportar todos (Excel)
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => exportAllToPdf(tickets)}>
                    Exportar todos (PDF)
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() =>
                      exportToPdf(selectedTicket, selectedTicket?.messages || [])
                    }
                    disabled={!selectedTicket}
                  >
                    Exportar caso actual (PDF)
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <p data-testid="sidebar-ticket-summary" className="sr-only">
              {filteredTickets.length.toLocaleString('es-AR')} filtrados -{' '}
              {tickets.length.toLocaleString('es-AR')} de{' '}
              {totalBackendTickets.toLocaleString('es-AR')} cargados
            </p>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h1 className="truncate text-lg font-bold tracking-tight">
                  {tenant?.tipo === 'municipio' ? 'Reclamos' : 'Casos'}
                </h1>
                <p
                  data-testid="sidebar-ticket-summary"
                  className="truncate text-xs text-muted-foreground"
                >
                  {filteredTickets.length.toLocaleString('es-AR')} filtrados -{' '}
                  {tickets.length.toLocaleString('es-AR')} de{' '}
                  {totalBackendTickets.toLocaleString('es-AR')} cargados
                </p>
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="min-h-11 px-3"
                    title="Exportar"
                  >
                    <FileDown className="h-4 w-4 sm:mr-2" />
                    <span className="hidden sm:inline">Exportar</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => exportToExcel(tickets)}>
                    Exportar todos (Excel)
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => exportAllToPdf(tickets)}>
                    Exportar todos (PDF)
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() =>
                      exportToPdf(selectedTicket, selectedTicket?.messages || [])
                    }
                    disabled={!selectedTicket}
                  >
                    Exportar caso actual (PDF)
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <div
              className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-1.5"
              data-testid="sidebar-search-controls"
            >
              <div className="relative min-w-0" role="search">
                <label className="sr-only" htmlFor={searchInputId}>
                  Buscar reclamos por número, asunto, nombre, DNI o teléfono
                </label>
                <Search className="absolute left-2.5 top-3.5 h-4 w-4 text-muted-foreground" />
                <Input
                  id={searchInputId}
                  placeholder="Buscar por nro, asunto o vecino..."
                  className="h-11 pl-8 text-sm"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
              {filterControl}
              {listModeToggle}
              {botonVarios}
            </div>
          </>
        )}
      </div>
      <div
        className={cn(
          'flex shrink-0 items-center justify-between gap-2 border-b border-border/60 bg-background/70 px-2.5 py-1.5',
          compact && 'px-2 py-1',
          !showVisibleSummaryBar && 'sr-only',
        )}
        data-testid="sidebar-list-summary-bar"
        title={listSummaryTitle}
      >
        <p
          className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden text-[11px] leading-5 text-slate-700 dark:text-slate-300"
        >
          <span
            className={cn(
              'max-w-[48%] truncate rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 font-semibold text-foreground',
              compact && 'sr-only',
            )}
          >
            {listSummaryLabel}
          </span>
          <span
            className={cn(
              'max-w-[32%] truncate rounded-full border px-2 py-0.5 font-semibold',
              hasActiveFilters
                ? 'border-amber-300/60 bg-amber-500/10 text-amber-800 dark:text-amber-200'
                : 'border-border/70 bg-muted/60 text-slate-700 dark:text-slate-300',
            )}
          >
            {filterSummaryLabel}
          </span>
          <span className="shrink-0 rounded-full border border-border/70 bg-muted/60 px-2 py-0.5 font-semibold text-slate-700 dark:text-slate-300">
            {visibleTicketCountLabel}
          </span>
        </p>
        {hasActiveFilters ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="min-h-11 shrink-0 gap-1 rounded-md px-3 text-[11px] font-semibold"
            aria-label="Limpiar filtros de la vista"
            title="Limpiar filtros"
            onClick={resetFilters}
          >
            <X className="h-3.5 w-3.5" />
            <span className={cn(compact && 'sr-only')}>Limpiar</span>
          </Button>
        ) : null}
      </div>
      <ScrollArea className="min-h-0 flex-1 overflow-hidden bg-background/30">
        {visibleCategoryEntries.length === 0 ? (
          <div className="mx-3 mt-3 rounded-[8px] border border-dashed border-border bg-background/70 p-4 text-center">
            <p className="text-sm font-semibold text-foreground">
              No hay casos para esta vista
            </p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Ajustá la búsqueda o los filtros para volver a ver conversaciones.
            </p>
            {hasActiveFilters ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-3 min-h-11"
                onClick={resetFilters}
              >
                Limpiar filtros
              </Button>
            ) : null}
          </div>
        ) : null}
        {listMode === 'queue' && queueEntries.length > 0 ? (
          <div
            className={cn(compact ? 'px-2 py-1.5' : 'px-2 py-2')}
            data-testid="sidebar-ticket-queue"
            aria-describedby="sidebar-queue-keyboard-help"
          >
            <p data-testid="sidebar-queue-summary" className="sr-only">
              Casos por atender: {queueEntries.length.toLocaleString('es-AR')} casos;
              {queueUnreadCount.toLocaleString('es-AR')} no leídos;
              {queueRiskCount.toLocaleString('es-AR')} en riesgo;
              {queueUnassignedCount.toLocaleString('es-AR')} sin responsable.
            </p>
            <p id="sidebar-queue-keyboard-help" className="sr-only">
              Usá flecha arriba y flecha abajo para recorrer casos. Inicio y Fin llevan al primer o último caso visible.
            </p>
            {showQueueMetrics ? (
              <div
                data-testid="sidebar-queue-metrics"
                className={cn(
                  'mb-1.5 flex min-w-0 flex-wrap items-center gap-1 pb-0.5 text-[10px] font-semibold',
                  compact && 'mb-1',
                )}
                role="group"
                aria-label={`Casos por atender, ${queueCaseCountLabel}, ${queueUnreadCount} no leídos, ${queueRiskCount} en riesgo, ${queueUnassignedCount} sin responsable`}
              >
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-foreground">
                Casos
                <strong className="tabular-nums">{queueEntries.length.toLocaleString('es-AR')}</strong>
              </span>
              <span
                className={cn(
                  'inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5',
                  queueUnreadCount > 0
                    ? 'border-primary/35 bg-primary/10 text-foreground'
                    : 'border-border/70 bg-muted/40 text-foreground/85',
                )}
                style={
                  queueUnreadCount > 0
                    ? {
                        borderColor: 'color-mix(in srgb, var(--brand-accent-2, #8b5cf6) 40%, transparent)',
                        backgroundColor: 'color-mix(in srgb, var(--brand-accent-2, #8b5cf6) 11%, transparent)',
                      }
                    : undefined
                }
              >
                No leídos
                <strong className="tabular-nums">{queueUnreadCount.toLocaleString('es-AR')}</strong>
              </span>
              <span
                className={cn(
                  'inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5',
                  queueRiskCount > 0
                    ? 'border-amber-400/40 bg-amber-500/10 text-amber-800 dark:text-amber-200'
                    : 'border-border/70 bg-muted/40 text-foreground/85',
                )}
              >
                Riesgo
                <strong className="tabular-nums">{queueRiskCount.toLocaleString('es-AR')}</strong>
              </span>
              <span
                className={cn(
                  'inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5',
                  queueUnassignedCount > 0
                    ? 'border-primary/30 bg-primary/10 text-foreground'
                    : 'border-border/70 bg-muted/40 text-foreground/85',
                )}
                style={
                  queueUnassignedCount > 0
                    ? {
                        borderColor: 'color-mix(in srgb, var(--brand-accent-3, #0ea5e9) 42%, transparent)',
                        backgroundColor: 'color-mix(in srgb, var(--brand-accent-3, #0ea5e9) 11%, transparent)',
                      }
                    : undefined
                }
              >
                Sin responsable
                <strong className="tabular-nums">{queueUnassignedCount.toLocaleString('es-AR')}</strong>
              </span>
              </div>
            ) : null}
            <div className="overflow-hidden rounded-[8px] border border-border/80 bg-background shadow-sm">
              {visibleQueueEntries.map(({ ticket, category }, index) => (
                <div key={`${category}-${ticket.id}`} className="min-w-0 border-b border-border/60 last:border-b-0">
                  <TicketListItem
                    ticket={ticket}
                    isSelected={selectedTicket?.id === ticket.id}
                    compact
                    queueIndex={index}
                    tabIndex={index === queueTabStopIndex ? 0 : -1}
                    ariaDescribedBy="sidebar-queue-keyboard-help"
                    onKeyDown={(event) => handleQueueItemKeyDown(event, index)}
                    elegido={elegidos ? elegidos.includes(String(ticket.id)) : undefined}
                    onClick={() => {
                      if (elegidos) { alternar(ticket.id); return; }
                      selectTicket(ticket.id);
                      onTicketSelected?.();
                    }}
                  />
                </div>
              ))}
            </div>
            {hasMoreQueueItems ? (
              <div className="px-1 pb-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                className="min-h-11 w-full rounded-[8px] text-xs font-semibold"
                  onClick={() =>
                    setQueueVisibleCount((current) => current + QUEUE_ITEMS_PER_PAGE)
                  }
                >
                  Ver más en esta vista
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
        {listMode === 'categories' ? (
          <>
            <p data-testid="sidebar-category-summary" className="sr-only">
              Vista por rubro: {visibleCategoryEntries.length.toLocaleString('es-AR')} rubros visibles; vacíos ocultos por defecto.
            </p>
            <Accordion
              type="multiple"
              className="w-full"
              value={openCategories}
              onValueChange={setOpenCategories}
            >
              {visibleCategoryEntries.map(([category, tickets]) => (
                <AccordionItem value={category} key={category}>
                  <AccordionTrigger className={cn('px-3 font-semibold', compact ? 'py-2 text-sm' : 'py-2.5')}>
                    {formatTicketDisplayLabel(category, 'Rubro sin nombre')} ({tickets.length})
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className={cn(compact ? 'space-y-1.5 px-2 pb-1.5' : 'space-y-2 px-2 pb-2')}>
                      {tickets.length === 0 ? (
                        <p className="px-3 py-2 text-xs text-muted-foreground">
                          Sin casos abiertos en este rubro.
                        </p>
                      ) : (
                        tickets
                          .slice(0, visibleCounts[category] || ITEMS_PER_PAGE)
                          .map((ticket) => (
                            <TicketListItem
                              key={ticket.id}
                              ticket={ticket}
                              isSelected={selectedTicket?.id === ticket.id}
                              compact={compact}
                              onClick={() => {
                                selectTicket(ticket.id);
                                onTicketSelected?.();
                              }}
                            />
                          ))
                      )}
                      {(visibleCounts[category] || ITEMS_PER_PAGE) <
                        tickets.length && (
                        <div className="p-2">
                          <Button
                            variant="outline"
                            className="min-h-11 w-full"
                            onClick={() => handleLoadMore(category)}
                          >
                            Cargar más
                          </Button>
                        </div>
                      )}
                    </div>
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
            {emptyCategoryCount > 0 ? (
              <div className="border-t border-border/60 px-3 py-2">
                <button
                  type="button"
                  onClick={() => setShowEmptyCategories((current) => !current)}
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-lg border border-border/70 bg-background/75 px-3 py-2 text-xs font-semibold text-muted-foreground transition hover:border-primary/40 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {showEmptyCategories
                    ? 'Ocultar rubros vacíos'
                    : `Mostrar ${emptyCategoryCount.toLocaleString('es-AR')} rubros vacíos`}
                </button>
              </div>
            ) : null}
          </>
        ) : null}
      </ScrollArea>
      {elegidos ? (
        <div className="shrink-0 space-y-2 border-t border-primary/30 bg-card p-2.5 shadow-[0_-8px_24px_-16px_hsl(222_40%_20%/0.35)]" role="region" aria-label="Acciones para los casos elegidos">
          <div className="flex items-center justify-between gap-2">
            <p role="status" className="text-sm font-semibold tabular-nums text-foreground">{casosElegidos.length === 1 ? '1 elegido' : `${casosElegidos.length} elegidos`}</p>
            <div className="flex items-center">
              <Button type="button" variant="ghost" size="sm" className="min-h-11 px-2.5 text-xs"
                onClick={() => setElegidos(visiblesElegidos ? [] : visibleQueueEntries.map(({ ticket }) => String(ticket.id)))}>
                {visiblesElegidos ? 'Ninguno' : `Los ${visibleQueueEntries.length} de la lista`}
              </Button>
              <Button type="button" variant="ghost" size="icon" className="h-11 w-11" aria-label="Terminar" title="Terminar" onClick={() => setElegidos(null)}><X className="h-4 w-4" aria-hidden="true" /></Button>
            </div>
          </div>
          {casosElegidos.length || huboCambios ? (
            <AccionesEnLote casos={casosElegidos} onCambio={updateTicket}
              onListo={({ mal }) => { setHuboCambios(true); setElegidos(mal.map(({ caso }) => String(caso.id))); }} />
          ) : <p className="pb-1 text-xs text-muted-foreground">Tocá los casos que quieras cambiar juntos.</p>}
        </div>
      ) : hasMoreTickets ? (
        <div className="shrink-0 border-t border-border/70 bg-background/90 p-2">
          <Button
            type="button"
            variant="outline"
            className="min-h-11 w-full rounded-[8px] text-xs font-semibold"
            onClick={loadMoreTickets}
            disabled={loadingMoreTickets}
          >
            {loadingMoreTickets ? 'Cargando más reclamos...' : 'Cargar más reclamos'}
          </Button>
          <p className="mt-1 text-center text-[11px] leading-4 text-muted-foreground">
            {tickets.length.toLocaleString('es-AR')} de {totalBackendTickets.toLocaleString('es-AR')} cargados desde el servidor.
          </p>
        </div>
      ) : null}
    </aside>
  );
};

export default Sidebar;
