import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import NewTicketsPanel from './NewTicketsPanel';

const searchParamsState = vi.hoisted(() => ({
  value: new URLSearchParams(),
}));
const mobileState = vi.hoisted(() => ({ value: false }));
const sonnerMocks = vi.hoisted(() => ({
  Toaster: vi.fn(() => null),
}));
const territorialInboxMocks = vi.hoisted(() => ({
  render: vi.fn(),
}));

const useTicketsMock = vi.fn();

vi.mock('react-router-dom', () => ({
  useSearchParams: () => [searchParamsState.value],
}));

vi.mock('@/context/TicketContext', () => ({
  useTickets: () => ({
    ticketTargetResolution: {
      ticketId: null,
      status: 'idle',
      ticket: null,
      message: null,
    },
    resolveTicketTarget: vi.fn().mockResolvedValue(null),
    clearTicketTarget: vi.fn(),
    ...useTicketsMock(),
  }),
}));

vi.mock('@/hooks/use-mobile', () => ({
  useIsMobile: () => mobileState.value,
}));

vi.mock('@/context/TenantContext', () => ({
  useTenant: () => ({ currentSlug: 'junin', tenant: { slug: 'junin', tipo: 'municipio' } }),
}));

vi.mock('@/hooks/useUser', () => ({
  useUser: () => ({ user: { id: 77 } }),
}));

vi.mock('@/features/analytics/TerritorialPendingLocationsInbox', () => ({
  default: (props: { tenantSlug?: string; initialFacet?: string; initialZone?: string; embedded?: boolean }) => {
    territorialInboxMocks.render(props);
    return (
      <section
        data-testid="territorial-pending-locations-inbox"
        data-tenant={props.tenantSlug ?? ''}
        data-facet={props.initialFacet ?? ''}
        data-zone={props.initialZone ?? ''}
      >
        Ubicaciones pendientes
      </section>
    );
  },
}));

vi.mock('@/services/backofficeService', () => ({
  backofficeService: {
    getInboxSummary: vi.fn().mockResolvedValue(null),
  },
}));

vi.mock('./Sidebar', () => ({
  default: ({
    className,
    showFilterControl = true,
    showListSummaryBar = true,
    showQueueMetrics = true,
  }: {
    className?: string;
    showFilterControl?: boolean;
    showListSummaryBar?: boolean;
    showQueueMetrics?: boolean;
  }) => (
    <aside
      className={className}
      data-show-filter-control={showFilterControl ? 'true' : 'false'}
      data-show-list-summary-bar={showListSummaryBar ? 'true' : 'false'}
      data-show-queue-metrics={showQueueMetrics ? 'true' : 'false'}
      data-testid="tickets-sidebar"
    >
      Reclamos
    </aside>
  ),
}));

vi.mock('./ConversationPanel', () => ({
  default: ({
    operationalWorkspace,
    isSidebarVisible,
    isDetailsVisible,
    onToggleSidebar,
    onToggleDetails,
  }: {
    operationalWorkspace?: boolean;
    isSidebarVisible?: boolean;
    isDetailsVisible?: boolean;
    onToggleSidebar?: () => void;
    onToggleDetails?: () => void;
  }) => (
    <section data-testid="tickets-conversation" data-operational-workspace={operationalWorkspace ? 'true' : 'false'}>
      Conversacion
      {onToggleSidebar ? (
        <button type="button" onClick={onToggleSidebar}>
          {isSidebarVisible ? 'Ocultar lista de casos' : 'Mostrar lista de casos'}
        </button>
      ) : null}
      {onToggleDetails ? (
        <button type="button" onClick={onToggleDetails}>
          {isDetailsVisible ? 'Ocultar detalles del caso' : 'Ver detalles del caso'}
        </button>
      ) : null}
    </section>
  ),
}));

vi.mock('./DetailsPanel', () => ({
  default: ({ operationalWorkspace, onClose }: { operationalWorkspace?: boolean; onClose?: () => void }) => (
    <section data-testid="tickets-details" data-operational-workspace={operationalWorkspace ? 'true' : 'false'}>
      Detalle
      {onClose ? (
        <button type="button" aria-label="Cerrar detalles del caso" onClick={onClose}>
          Cerrar inspector
        </button>
      ) : null}
    </section>
  ),
}));

vi.mock('@/components/ui/sonner', () => ({
  Toaster: sonnerMocks.Toaster,
}));

describe('NewTicketsPanel CRM layout', () => {
  beforeEach(() => {
    window.localStorage.clear();
    searchParamsState.value = new URLSearchParams();
    mobileState.value = false;
    sonnerMocks.Toaster.mockClear();
    territorialInboxMocks.render.mockClear();
    useTicketsMock.mockReset();
    useTicketsMock.mockReturnValue({
      loading: true,
      error: null,
      tickets: [],
      filteredTickets: [],
      selectedTicket: null,
      selectTicket: vi.fn(),
      filters: {},
      setFilters: vi.fn(),
      refreshTickets: vi.fn(),
      realtimeActivity: { pending: 0, lastLabel: null },
      clearRealtimeActivity: vi.fn(),
    });
  });

  it('uses the single application-level notification region', () => {
    render(<NewTicketsPanel />);

    expect(sonnerMocks.Toaster).not.toHaveBeenCalled();
  });

  it('shows an operational loading status instead of an empty CRM shell', () => {
    render(<NewTicketsPanel />);

    const loadingState = screen.getByRole('status', { name: /preparando el centro de reclamos/i });
    expect(loadingState).toBeInTheDocument();
    expect(loadingState).not.toHaveClass('min-h-[520px]');
    expect(screen.getByText(/ordenando los casos y recuperando las conversaciones disponibles/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /reintentar/i })).toBeInTheDocument();
  });

  it('surfaces an actionable retry state after a short CRM loading grace period', async () => {
    vi.useFakeTimers();
    try {
      render(<NewTicketsPanel />);

      expect(screen.queryByText(/la bandeja tarda más de lo esperado/i)).not.toBeInTheDocument();

      await act(async () => {
        vi.advanceTimersByTime(12000);
        await Promise.resolve();
      });

      expect(screen.getByText(/la bandeja tarda más de lo esperado/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /reintentar carga/i })).toBeInTheDocument();
      expect(screen.getByTestId('tickets-loading-timeout-state')).not.toHaveClass('min-h-[520px]');
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not mount a composer for another ticket while the deep-link target is resolving', () => {
    const otherTicket = {
      id: 1,
      nro_ticket: 'REC-1',
      asunto: 'Otro reclamo',
      estado: 'abierto',
      fecha: '2026-07-11T09:00:00.000Z',
      tipo: 'municipio',
    };
    const resolveTicketTarget = vi.fn().mockReturnValue(new Promise(() => {}));
    searchParamsState.value = new URLSearchParams('tab=tickets&ticket_id=99');
    useTicketsMock.mockReturnValue({
      loading: false,
      error: null,
      tickets: [otherTicket],
      filteredTickets: [otherTicket],
      selectedTicket: otherTicket,
      selectTicket: vi.fn(),
      ticketTargetResolution: {
        ticketId: '99',
        status: 'resolving',
        ticket: null,
        message: null,
      },
      resolveTicketTarget,
      filters: {},
      setFilters: vi.fn(),
      refreshTickets: vi.fn(),
      realtimeActivity: { pending: 0, lastLabel: null },
      clearRealtimeActivity: vi.fn(),
    });

    render(<NewTicketsPanel />);

    expect(screen.getByTestId('tickets-target-resolution')).toHaveTextContent('Abriendo reclamo #99');
    expect(screen.queryByTestId('tickets-conversation')).not.toBeInTheDocument();
    expect(resolveTicketTarget).toHaveBeenCalledWith('99');
  });

  it('opens the linked case itself on a phone, even when the phone is recognised after the first render', async () => {
    const ticket = { id: 99, nro_ticket: 'M-99', asunto: 'Caso del enlace', estado: 'nuevo', fecha: '2026-07-11T09:00:00.000Z', tipo: 'municipio' };
    let llega: (value: unknown) => void = () => undefined;
    const resolveTicketTarget = vi.fn().mockReturnValue(new Promise((resolve) => { llega = resolve; }));
    searchParamsState.value = new URLSearchParams('ticket_id=99');
    useTicketsMock.mockReturnValue({
      loading: false, error: null, tickets: [ticket], filteredTickets: [ticket], selectedTicket: ticket, selectTicket: vi.fn(),
      ticketTargetResolution: { ticketId: '99', status: 'resolved', ticket, message: null },
      resolveTicketTarget, filters: {}, setFilters: vi.fn(), refreshTickets: vi.fn(),
      realtimeActivity: { pending: 0, lastLabel: null }, clearRealtimeActivity: vi.fn(),
    });
    const antes = mobileState.value;
    try {
      mobileState.value = false;
      const view = render(<NewTicketsPanel />);
      mobileState.value = true;
      view.rerender(<NewTicketsPanel />);
      expect(screen.getByRole('tab', { name: /Casos/ })).toHaveAttribute('aria-selected', 'true');
      await act(async () => { llega(ticket); });
      await waitFor(() => expect(screen.getByRole('tab', { name: /Conversación/ })).toHaveAttribute('aria-selected', 'true'));
      view.unmount();
    } finally {
      mobileState.value = antes;
    }
  });

  it('propaga source_model al resolver un deep link con ID potencialmente colisionado', () => {
    const resolveTicketTarget = vi.fn().mockReturnValue(new Promise(() => {}));
    searchParamsState.value = new URLSearchParams(
      'ticket_id=99&source_model=PymeTicket&focus=operational_queue',
    );
    useTicketsMock.mockReturnValue({
      loading: false,
      error: null,
      tickets: [],
      filteredTickets: [],
      selectedTicket: null,
      selectTicket: vi.fn(),
      ticketTargetResolution: {
        ticketId: '99',
        sourceModel: 'PymeTicket',
        status: 'resolving',
        ticket: null,
        message: null,
      },
      resolveTicketTarget,
      filters: {},
      setFilters: vi.fn(),
      refreshTickets: vi.fn(),
      realtimeActivity: { pending: 0, lastLabel: null },
      clearRealtimeActivity: vi.fn(),
    });

    render(<NewTicketsPanel />);

    expect(screen.getByTestId('tickets-target-resolution')).toHaveTextContent('Abriendo reclamo #99');
    expect(resolveTicketTarget).toHaveBeenCalledWith('99', 'PymeTicket');
  });

  it.each([
    ['0000419', 'TenantTicket'],
    ['9007199254740993123', 'MunicipioTicket'],
    ['case:2026/08/30-A', 'PymeTicket'],
  ] as const)(
    'preserva el ID opaco %s y su source_model desde el deep link territorial',
    (ticketId, sourceModel) => {
      const resolveTicketTarget = vi.fn().mockReturnValue(new Promise(() => {}));
      searchParamsState.value = new URLSearchParams({
        tab: 'tickets',
        ticket_id: ticketId,
        source_model: sourceModel,
        tenant_slug: 'junin',
        tenant: 'junin',
      });
      useTicketsMock.mockReturnValue({
        loading: false,
        error: null,
        tickets: [],
        filteredTickets: [],
        selectedTicket: null,
        selectTicket: vi.fn(),
        ticketTargetResolution: {
          ticketId,
          sourceModel,
          status: 'resolving',
          ticket: null,
          message: null,
        },
        resolveTicketTarget,
        filters: {},
        setFilters: vi.fn(),
        refreshTickets: vi.fn(),
        realtimeActivity: { pending: 0, lastLabel: null },
        clearRealtimeActivity: vi.fn(),
      });

      render(<NewTicketsPanel />);

      expect(screen.getByTestId('tickets-target-resolution')).toHaveTextContent(
        `Abriendo reclamo #${ticketId}`,
      );
      expect(resolveTicketTarget).toHaveBeenCalledWith(ticketId, sourceModel);
    },
  );

  it('aplica q como búsqueda segura sin seleccionar un ticket por aproximación', () => {
    const setFilters = vi.fn();
    const resolveTicketTarget = vi.fn().mockResolvedValue(null);
    searchParamsState.value = new URLSearchParams(
      'tab=tickets&q=%2B541155550101&contact=qa-contact-134',
    );
    useTicketsMock.mockReturnValue({
      loading: false,
      error: null,
      tickets: [],
      filteredTickets: [],
      selectedTicket: null,
      selectTicket: vi.fn(),
      resolveTicketTarget,
      filters: { search: '', channel: 'all', status: 'all', area: 'all', agent: 'all', priority: 'all', sla: 'all', unread: 'all' },
      setFilters,
      refreshTickets: vi.fn(),
      realtimeActivity: { pending: 0, lastLabel: null },
      clearRealtimeActivity: vi.fn(),
    });

    render(<NewTicketsPanel />);

    expect(setFilters).toHaveBeenCalledTimes(1);
    const updater = setFilters.mock.calls[0][0] as (current: Record<string, string>) => Record<string, string>;
    expect(updater({ search: '', channel: 'all' })).toMatchObject({ search: '+541155550101' });
    expect(resolveTicketTarget).not.toHaveBeenCalled();
  });

  it('rechaza source_model desconocido sin caer en una busqueda ambigua por ID', () => {
    const resolveTicketTarget = vi.fn().mockResolvedValue(null);
    searchParamsState.value = new URLSearchParams('ticket_id=99&source_model=Order');
    useTicketsMock.mockReturnValue({
      loading: false,
      error: null,
      tickets: [],
      filteredTickets: [],
      selectedTicket: null,
      selectTicket: vi.fn(),
      ticketTargetResolution: {
        ticketId: null,
        sourceModel: null,
        status: 'idle',
        ticket: null,
        message: null,
      },
      resolveTicketTarget,
      filters: {},
      setFilters: vi.fn(),
      refreshTickets: vi.fn(),
      realtimeActivity: { pending: 0, lastLabel: null },
      clearRealtimeActivity: vi.fn(),
    });

    render(<NewTicketsPanel />);

    expect(screen.getByRole('alert')).toHaveTextContent('El enlace del caso no es válido');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'El origen indicado no corresponde a esta mesa. Volvé a abrir el caso desde la bandeja.',
    );
    expect(resolveTicketTarget).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /reintentar apertura/i })).not.toBeInTheDocument();
  });

  it.each([
    ['forbidden', 'Tu usuario no tiene permisos para abrir el reclamo solicitado.', 'No tenés acceso a este reclamo'],
    ['not_found', 'El reclamo solicitado no existe o no está disponible para este tenant.', 'No encontramos el reclamo solicitado'],
  ])('shows an explicit %s target state without exposing another conversation', (status, message, title) => {
    const otherTicket = {
      id: 1,
      nro_ticket: 'REC-1',
      asunto: 'Otro reclamo',
      estado: 'abierto',
      fecha: '2026-07-11T09:00:00.000Z',
      tipo: 'municipio',
    };
    searchParamsState.value = new URLSearchParams('tab=tickets&ticket_id=99');
    useTicketsMock.mockReturnValue({
      loading: false,
      error: null,
      tickets: [otherTicket],
      filteredTickets: [otherTicket],
      selectedTicket: otherTicket,
      selectTicket: vi.fn(),
      ticketTargetResolution: {
        ticketId: '99',
        status,
        ticket: null,
        message,
      },
      resolveTicketTarget: vi.fn().mockResolvedValue(null),
      filters: {},
      setFilters: vi.fn(),
      refreshTickets: vi.fn(),
      realtimeActivity: { pending: 0, lastLabel: null },
      clearRealtimeActivity: vi.fn(),
    });

    render(<NewTicketsPanel />);

    expect(screen.getByRole('alert')).toHaveTextContent(title);
    expect(screen.getByRole('alert')).toHaveTextContent(message);
    expect(screen.queryByTestId('tickets-conversation')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /reintentar apertura/i })).toBeInTheDocument();
  });

  it('renders a repair contract when ticket access fails because tenant scope is incomplete', () => {
    useTicketsMock.mockReturnValue({
      loading: false,
      error: 'El usuario municipal no tiene municipio_id valido para operar la bandeja de reclamos.',
      errorDetails: {
        reasonCode: 'missing_municipal_scope',
        actionHint: 'repair_ticket_scope',
        requestId: 'req_scope_123',
        requiredCapabilities: ['tickets.read', 'reclamos.read'],
        currentScope: {
          tenant_slug: 'junin',
          tenant_tipo: 'municipio',
          role: 'admin',
          canonical_role: 'admin',
        },
      },
      tickets: [],
      filteredTickets: [],
      selectedTicket: null,
      selectTicket: vi.fn(),
      filters: {},
      setFilters: vi.fn(),
      refreshTickets: vi.fn(),
      realtimeActivity: { pending: 0, lastLabel: null },
      clearRealtimeActivity: vi.fn(),
    });

    render(<NewTicketsPanel embedded />);

    expect(screen.getByTestId('tickets-error-state')).not.toHaveClass('min-h-[520px]');
    const contract = screen.getByTestId('tickets-access-contract');
    expect(contract).toHaveTextContent('Reparar acceso');
    expect(contract).toHaveTextContent('Copiar identificador de soporte');
    expect(contract).toHaveTextContent('junin');
    expect(contract).toHaveTextContent('Este perfil necesita acceso a la mesa de reclamos.');
    expect(contract).not.toHaveTextContent('missing_municipal_scope');
    expect(contract).not.toHaveTextContent('tickets.read');
  });

  it('reserves enough desktop width for the ticket list before the chat column', () => {
    useTicketsMock.mockReturnValue({
      loading: false,
      error: null,
      tickets: [],
      filteredTickets: [],
      selectedTicket: null,
      selectTicket: vi.fn(),
      filters: {},
      setFilters: vi.fn(),
      refreshTickets: vi.fn(),
      realtimeActivity: { pending: 0, lastLabel: null },
      clearRealtimeActivity: vi.fn(),
    });

    render(<NewTicketsPanel />);

    expect(screen.getByTestId('tickets-sidebar')).toBeInTheDocument();
    expect(screen.getByTestId('tickets-sidebar')).toHaveAttribute('data-show-filter-control', 'false');
    expect(screen.getByTestId('tickets-sidebar')).toHaveAttribute('data-show-list-summary-bar', 'false');
    expect(screen.getByTestId('tickets-sidebar')).toHaveAttribute('data-show-queue-metrics', 'false');
    expect(screen.queryByTestId('tickets-desk-filter-button')).not.toBeInTheDocument();
    expect(screen.queryByTestId('ticket-ops-stat-strip')).not.toBeInTheDocument();
    expect(screen.getByTestId('tickets-desktop-grid')).toHaveStyle({
      gridTemplateColumns: 'minmax(300px, 320px) minmax(0, 1fr)',
    });
    expect(screen.getByRole('heading', { name: 'Casos por atender' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Caso y conversación' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Casos por atender' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Caso y conversación' })).toBeInTheDocument();
    expect(screen.queryByTestId('tickets-operational-continuity')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Más opciones' }));
    expect(screen.getByTestId('tickets-desk-filter-button')).toBeInTheDocument();
  });

  it('uses a compact operational header when embedded inside the profile CRM', () => {
    useTicketsMock.mockReturnValue({
      loading: false,
      error: null,
      tickets: [],
      filteredTickets: [],
      selectedTicket: null,
      selectTicket: vi.fn(),
      filters: {},
      setFilters: vi.fn(),
      refreshTickets: vi.fn(),
      realtimeActivity: { pending: 0, lastLabel: null },
      clearRealtimeActivity: vi.fn(),
    });

    render(<NewTicketsPanel embedded />);

    expect(screen.getByTestId('tickets-embedded-ops-header')).toBeInTheDocument();
    expect(screen.getByTestId('tickets-embedded-ops-header')).toHaveClass('shrink-0');
    expect(screen.getByTestId('tickets-embedded-ops-header')).toHaveTextContent('Centro de reclamos');
    expect(screen.getByTestId('tickets-embedded-ops-header').firstElementChild).toHaveClass('min-h-12');
    expect(screen.queryByTestId('tickets-header-filter-button')).not.toBeInTheDocument();
    expect(screen.getByTestId('tickets-sidebar')).toHaveAttribute('data-show-filter-control', 'false');
    expect(screen.getByTestId('tickets-sidebar')).toHaveAttribute('data-show-list-summary-bar', 'false');
    expect(screen.getByTestId('tickets-sidebar')).toHaveAttribute('data-show-queue-metrics', 'false');
    expect(screen.queryByTestId('ticket-ops-stat-strip')).not.toBeInTheDocument();
    expect(screen.queryByTestId('tickets-embedded-kpi-summary')).not.toBeInTheDocument();
    expect(screen.getByTestId('tickets-desktop-grid')).toHaveStyle({
      gridTemplateColumns: 'minmax(300px, 320px) minmax(0, 1fr)',
    });
    expect(screen.getByTestId('tickets-list-region')).toHaveClass('min-h-0', 'overflow-hidden');
    expect(screen.getByTestId('tickets-conversation-region')).toHaveClass('min-h-0', 'overflow-hidden');
    expect(screen.queryByTestId('tickets-operational-continuity')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /realtime/i })).not.toBeInTheDocument();
    expect(screen.getByTestId('tickets-conversation')).toHaveAttribute('data-operational-workspace', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Más opciones' }));
    expect(screen.getByTestId('tickets-header-filter-button')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /operación de cuadrillas/i })).toBeInTheDocument();
  });

  it('keeps embedded active filters collapsed in the header without showing the heavy sidebar filters', () => {
    const resetFilters = vi.fn();
    useTicketsMock.mockReturnValue({
      loading: false,
      error: null,
      tickets: [],
      filteredTickets: [],
      selectedTicket: null,
      selectTicket: vi.fn(),
      filters: {
        channel: 'whatsapp',
        status: 'all',
        area: 'obras',
        agent: 'unassigned',
        priority: 'all',
        sla: 'risk',
        unread: 'all',
      },
      setFilters: resetFilters,
      refreshTickets: vi.fn(),
      realtimeActivity: { pending: 0, lastLabel: null },
      clearRealtimeActivity: vi.fn(),
    });

    render(<NewTicketsPanel embedded />);

    expect(screen.getByTestId('tickets-sidebar')).toHaveAttribute('data-show-filter-control', 'false');
    expect(screen.getByTestId('tickets-sidebar')).toHaveAttribute('data-show-list-summary-bar', 'false');
    fireEvent.click(screen.getByRole('button', { name: /más opciones/i }));
    expect(screen.getByTestId('tickets-embedded-active-filters')).toHaveTextContent('Canal: WhatsApp +3');
    expect(screen.getByTestId('tickets-embedded-active-filters')).toHaveAttribute(
      'title',
      'Canal: WhatsApp | Área: obras | Responsable: Sin responsable | Plazo: En riesgo',
    );
    expect(screen.queryByText('Canal: WhatsApp')).not.toBeInTheDocument();
    expect(screen.queryByText('Área: obras')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /limpiar/i }));
    expect(resetFilters).toHaveBeenCalledWith(expect.any(Function));
    const resetUpdater = resetFilters.mock.calls[0][0] as (current: Record<string, string>) => Record<string, string>;
    expect(resetUpdater({
      channel: 'whatsapp',
      status: 'all',
      area: 'obras',
      agent: 'unassigned',
      priority: 'all',
      sla: 'risk',
      unread: 'all',
    })).toEqual({
      channel: 'all',
      status: 'all',
      area: 'all',
      agent: 'all',
      priority: 'all',
      sla: 'all',
      unread: 'all',
    });
  });

  it('prioritizes the conversation and adapts the inspector across desktop widths', async () => {
    const originalInnerWidth = window.innerWidth;
    const ticket = {
      id: 1,
      nro_ticket: 'M-1',
      asunto: 'Consulta general',
      estado: 'nuevo',
      fecha: '2026-06-01T10:00:00.000Z',
      tipo: 'municipio',
    };
    useTicketsMock.mockReturnValue({
      loading: false,
      error: null,
      tickets: [ticket],
      filteredTickets: [ticket],
      selectedTicket: ticket,
      selectTicket: vi.fn(),
      filters: {},
      setFilters: vi.fn(),
      refreshTickets: vi.fn(),
      realtimeActivity: { pending: 0, lastLabel: null },
      clearRealtimeActivity: vi.fn(),
    });

    try {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
      const narrow = render(<NewTicketsPanel embedded />);
      expect(screen.getByTestId('tickets-desktop-grid')).toHaveStyle({
        gridTemplateColumns: 'minmax(300px, 320px) minmax(0, 1fr)',
      });
      expect(screen.getByTestId('tickets-desktop-grid')).toHaveAttribute('data-detail-presentation', 'collapsed');
      narrow.unmount();
      window.localStorage.clear();

      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1180 });
      const commonDesktop = render(<NewTicketsPanel embedded />);
      await waitFor(() => {
        expect(screen.getByTestId('tickets-desktop-grid')).toHaveStyle({
          gridTemplateColumns: 'minmax(300px, 320px) minmax(0, 1fr)',
        });
      });
      // On a laptop the waiting list stays in view; the inspector opens on request.
      expect(screen.getByTestId('tickets-list-region')).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Cómo resolverlo' })).not.toBeInTheDocument();
      commonDesktop.unmount();
      window.localStorage.clear();

      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1366 });
      const mediumDesktop = render(<NewTicketsPanel embedded />);
      await waitFor(() => {
        expect(screen.getByTestId('tickets-desktop-grid')).toHaveStyle({
          gridTemplateColumns: 'minmax(300px, 320px) minmax(0, 1fr)',
        });
      });
      expect(screen.getByTestId('tickets-list-region')).toBeInTheDocument();
      mediumDesktop.unmount();
      window.localStorage.clear();

      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1600 });
      const wideDesktop = render(<NewTicketsPanel embedded />);
      expect(screen.getByTestId('tickets-desktop-grid')).toHaveStyle({
        gridTemplateColumns: 'minmax(300px, 320px) minmax(560px, 1fr) 420px',
      });
      expect(screen.getByTestId('tickets-list-region')).toBeInTheDocument();
      wideDesktop.unmount();
      window.localStorage.clear();

      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1920 });
      render(<NewTicketsPanel embedded />);
      expect(screen.getByTestId('tickets-desktop-grid')).toHaveStyle({
        gridTemplateColumns: 'minmax(300px, 320px) minmax(560px, 1fr) 420px',
      });
      expect(screen.getByRole('separator', { name: /ajustar ancho del inspector/i })).toHaveAttribute(
        'aria-valuenow',
        '420',
      );
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalInnerWidth });
    }
  });

  it('keeps the resolution guide docked and keyboard-accessible at 1745px when the inspector is persisted closed', async () => {
    const originalInnerWidth = window.innerWidth;
    const ticket = {
      id: 1,
      nro_ticket: 'M-1',
      asunto: 'Consulta general',
      estado: 'nuevo',
      fecha: '2026-06-01T10:00:00.000Z',
      tipo: 'municipio',
    };
    useTicketsMock.mockReturnValue({
      loading: false,
      error: null,
      tickets: [ticket],
      filteredTickets: [ticket],
      selectedTicket: ticket,
      selectTicket: vi.fn(),
      filters: {},
      setFilters: vi.fn(),
      refreshTickets: vi.fn(),
      realtimeActivity: { pending: 0, lastLabel: null },
      clearRealtimeActivity: vi.fn(),
    });

    try {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1745 });
      window.localStorage.setItem(
        'chatboc:tickets:inspector-layout-v2:junin:77',
        JSON.stringify({ open: false, width: 420 }),
      );
      render(<NewTicketsPanel embedded />);

      const grid = screen.getByTestId('tickets-desktop-grid');
      await waitFor(() => expect(grid).toHaveAttribute('data-detail-presentation', 'dock'));
      expect(grid).toHaveStyle({
        gridTemplateColumns: 'minmax(300px, 320px) minmax(560px, 1fr) 52px',
      });
      expect(screen.getByTestId('tickets-list-region')).toBeInTheDocument();
      expect(screen.getByTestId('tickets-conversation-region')).toBeInTheDocument();
      expect(screen.queryByTestId('tickets-detail-region')).not.toBeInTheDocument();

      const dock = screen.getByTestId('tickets-detail-dock');
      expect(dock).toHaveAccessibleName('Cómo resolverlo contraído');
      const openInspector = screen.getByRole('button', { name: 'Abrir cómo resolverlo' });
      expect(openInspector).toHaveAttribute('aria-controls', 'tickets-resolution-panel');
      expect(openInspector).toHaveAttribute('aria-expanded', 'false');
      openInspector.focus();
      fireEvent.click(openInspector);

      await waitFor(() => expect(screen.getByTestId('tickets-detail-region')).toBeInTheDocument());
      expect(screen.queryByTestId('tickets-detail-dock')).not.toBeInTheDocument();
      expect(grid).toHaveAttribute('data-detail-presentation', 'column');
      expect(screen.getByTestId('tickets-detail-region')).toHaveAttribute('id', 'tickets-resolution-panel');
      expect(grid).toHaveStyle({
        gridTemplateColumns: 'minmax(300px, 320px) minmax(560px, 1fr) 420px',
      });

      fireEvent.click(screen.getByRole('button', { name: /cerrar detalles del caso/i }));

      await waitFor(() => expect(screen.getByRole('button', { name: 'Abrir cómo resolverlo' })).toHaveFocus());
      expect(grid).toHaveAttribute('data-detail-presentation', 'dock');
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalInnerWidth });
    }
  });

  it('opens the inspector as a drawer at 1024px and restores the ticket list when it closes', async () => {
    const originalInnerWidth = window.innerWidth;
    const ticket = {
      id: 1,
      nro_ticket: 'M-1',
      asunto: 'Consulta general',
      estado: 'nuevo',
      fecha: '2026-06-01T10:00:00.000Z',
      tipo: 'municipio',
    };
    useTicketsMock.mockReturnValue({
      loading: false,
      error: null,
      tickets: [ticket],
      filteredTickets: [ticket],
      selectedTicket: ticket,
      selectTicket: vi.fn(),
      filters: {},
      setFilters: vi.fn(),
      refreshTickets: vi.fn(),
      realtimeActivity: { pending: 0, lastLabel: null },
      clearRealtimeActivity: vi.fn(),
    });

    try {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
      render(<NewTicketsPanel embedded />);

      expect(screen.getByTestId('tickets-list-region')).toBeInTheDocument();
      const detailsTrigger = screen.getByRole('button', { name: /ver detalles del caso/i });
      detailsTrigger.focus();
      fireEvent.click(detailsTrigger);

      await waitFor(() => expect(screen.getByTestId('tickets-detail-drawer')).toBeInTheDocument());
      expect(screen.getByTestId('tickets-detail-drawer')).toHaveAttribute('role', 'dialog');
      expect(screen.getByTestId('tickets-detail-drawer')).toHaveAttribute('aria-modal', 'false');
      expect(screen.queryByTestId('tickets-list-region')).not.toBeInTheDocument();
      expect(screen.getByTestId('tickets-desktop-grid')).toHaveStyle({
        gridTemplateColumns: 'minmax(0, 1fr)',
      });
      await waitFor(() => expect(screen.getByRole('button', { name: /cerrar detalles del caso/i })).toHaveFocus());

      fireEvent.keyDown(document, { key: 'Escape' });

      await waitFor(() => expect(screen.queryByTestId('tickets-detail-drawer')).not.toBeInTheDocument());
      expect(screen.getByTestId('tickets-list-region')).toBeInTheDocument();
      await waitFor(() => expect(detailsTrigger).toHaveFocus());
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalInnerWidth });
    }
  });

  it('amplía la conversación sin remontarla y restaura la bandeja con Escape', async () => {
    const originalInnerWidth = window.innerWidth;
    const ticket = {
      id: 1,
      nro_ticket: 'M-1',
      asunto: 'Consulta general',
      estado: 'nuevo',
      fecha: '2026-06-01T10:00:00.000Z',
      tipo: 'municipio',
    };
    useTicketsMock.mockReturnValue({
      loading: false,
      error: null,
      tickets: [ticket],
      filteredTickets: [ticket],
      selectedTicket: ticket,
      selectTicket: vi.fn(),
      filters: {},
      setFilters: vi.fn(),
      refreshTickets: vi.fn(),
      realtimeActivity: { pending: 0, lastLabel: null },
      clearRealtimeActivity: vi.fn(),
    });

    try {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1600 });
      render(<NewTicketsPanel embedded />);

      const originalConversation = screen.getByTestId('tickets-conversation');
      expect(screen.getByTestId('tickets-list-region')).toBeInTheDocument();
      expect(screen.getByTestId('tickets-detail-region')).toBeInTheDocument();

      const expand = screen.getByRole('button', { name: 'Ampliar conversación' });
      fireEvent.click(expand);

      expect(screen.getByTestId('tickets-workspace-card')).toHaveAttribute('data-viewport-mode', 'focus');
      expect(screen.getByTestId('tickets-workspace-card')).toHaveClass('fixed', 'inset-3', 'z-50');
      expect(screen.getByRole('dialog', { name: /conversación ampliada/i })).toHaveAttribute('aria-modal', 'true');
      expect(screen.getByTestId('tickets-focus-backdrop')).toHaveAttribute('aria-hidden', 'true');
      expect(screen.getByTestId('tickets-desktop-grid')).toHaveAttribute('data-conversation-focus', 'true');
      expect(screen.queryByTestId('tickets-list-region')).not.toBeInTheDocument();
      expect(screen.queryByTestId('tickets-detail-region')).not.toBeInTheDocument();
      expect(screen.getByTestId('tickets-conversation')).toBe(originalConversation);
      expect(screen.getByTestId('tickets-desktop-grid')).toHaveStyle({ gridTemplateColumns: 'minmax(0, 1fr)' });
      expect(screen.queryByText('Caso y conversación')).not.toBeInTheDocument();
      expect(document.body).toHaveStyle({ overflow: 'hidden' });
      await waitFor(() => expect(screen.getByRole('button', { name: 'Salir de vista ampliada' })).toHaveFocus());

      const detailsToggle = screen.getByRole('button', { name: 'Ver detalles del caso' });
      detailsToggle.focus();
      fireEvent.click(detailsToggle);
      expect(screen.getByTestId('tickets-detail-region')).toBeInTheDocument();
      expect(screen.getByTestId('tickets-conversation')).toBe(originalConversation);

      fireEvent.keyDown(document, { key: 'Escape' });

      await waitFor(() => expect(screen.queryByTestId('tickets-detail-region')).not.toBeInTheDocument());
      expect(screen.getByTestId('tickets-desktop-grid')).toHaveAttribute('data-conversation-focus', 'true');
      await waitFor(() => expect(screen.getByRole('button', { name: 'Ver detalles del caso' })).toHaveFocus());

      const focusDialog = screen.getByRole('dialog', { name: /conversación ampliada/i });
      const focusableControls = Array.from(focusDialog.querySelectorAll<HTMLElement>('button:not([disabled])'));
      const firstFocusable = focusableControls[0];
      const lastFocusable = focusableControls.at(-1);
      if (!firstFocusable || !lastFocusable) throw new Error('La vista ampliada debe conservar controles enfocados.');
      firstFocusable.focus();
      fireEvent.keyDown(firstFocusable, { key: 'Tab', shiftKey: true });
      expect(lastFocusable).toHaveFocus();

      fireEvent.keyDown(document, { key: 'Escape' });

      await waitFor(() => expect(screen.getByTestId('tickets-desktop-grid')).toHaveAttribute('data-conversation-focus', 'false'));
      expect(screen.getByTestId('tickets-list-region')).toBeInTheDocument();
      expect(screen.getByTestId('tickets-detail-region')).toBeInTheDocument();
      expect(screen.getByTestId('tickets-conversation')).toBe(originalConversation);
      expect(screen.getByTestId('tickets-workspace-card')).toHaveAttribute('data-viewport-mode', 'standard');
      expect(document.body.style.overflow).toBe('');
      await waitFor(() => expect(screen.getByRole('button', { name: 'Ampliar conversación' })).toHaveFocus());
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalInnerWidth });
    }
  });

  it('caps a persisted 520px drawer so 560px of conversation remain available at 1024px', async () => {
    const originalInnerWidth = window.innerWidth;
    const ticket = {
      id: 1,
      nro_ticket: 'M-1',
      asunto: 'Consulta general',
      estado: 'nuevo',
      fecha: '2026-06-01T10:00:00.000Z',
      tipo: 'municipio',
    };
    useTicketsMock.mockReturnValue({
      loading: false,
      error: null,
      tickets: [ticket],
      filteredTickets: [ticket],
      selectedTicket: ticket,
      selectTicket: vi.fn(),
      filters: {},
      setFilters: vi.fn(),
      refreshTickets: vi.fn(),
      realtimeActivity: { pending: 0, lastLabel: null },
      clearRealtimeActivity: vi.fn(),
    });

    try {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
      window.localStorage.setItem(
        'chatboc:tickets:inspector-layout-v2:junin:77',
        JSON.stringify({ open: true, width: 520 }),
      );
      render(<NewTicketsPanel embedded />);

      const drawer = await screen.findByTestId('tickets-detail-drawer');
      const separator = screen.getByRole('separator', { name: /ajustar ancho del inspector/i });
      expect(drawer).toHaveAttribute('data-inspector-width', '464');
      expect(drawer).toHaveStyle({ width: '464px' });
      expect(separator).toHaveAttribute('aria-valuemax', '464');
      expect(separator).toHaveAttribute('aria-valuenow', '464');

      await new Promise((resolve) => window.setTimeout(resolve, 220));
      expect(JSON.parse(window.localStorage.getItem('chatboc:tickets:inspector-layout-v2:junin:77') || '{}')).toEqual({
        open: true,
        width: 520,
      });
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalInnerWidth });
    }
  });

  it('swaps the inspector for the queue below 1440px instead of reopening three columns', async () => {
    const originalInnerWidth = window.innerWidth;
    const ticket = {
      id: 1,
      nro_ticket: 'M-1',
      asunto: 'Consulta general',
      estado: 'nuevo',
      fecha: '2026-06-01T10:00:00.000Z',
      tipo: 'municipio',
    };
    useTicketsMock.mockReturnValue({
      loading: false,
      error: null,
      tickets: [ticket],
      filteredTickets: [ticket],
      selectedTicket: ticket,
      selectTicket: vi.fn(),
      filters: {},
      setFilters: vi.fn(),
      refreshTickets: vi.fn(),
      realtimeActivity: { pending: 0, lastLabel: null },
      clearRealtimeActivity: vi.fn(),
    });

    try {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1366 });
      render(<NewTicketsPanel embedded />);
      expect(await screen.findByTestId('tickets-list-region')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Ver detalles del caso' }));
      await waitFor(() => expect(screen.getByTestId('tickets-detail-region')).toBeInTheDocument());
      expect(screen.queryByTestId('tickets-list-region')).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /mostrar lista de casos/i }));

      await waitFor(() => expect(screen.queryByTestId('tickets-detail-region')).not.toBeInTheDocument());
      expect(screen.getByTestId('tickets-list-region')).toBeInTheDocument();
      expect(screen.getByTestId('tickets-desktop-grid')).toHaveStyle({
        gridTemplateColumns: 'minmax(300px, 320px) minmax(0, 1fr)',
      });
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalInnerWidth });
    }
  });

  it('resizes the inspector with keyboard controls and persists the preference per tenant and user', async () => {
    const originalInnerWidth = window.innerWidth;
    const ticket = {
      id: 1,
      nro_ticket: 'M-1',
      asunto: 'Consulta general',
      estado: 'nuevo',
      fecha: '2026-06-01T10:00:00.000Z',
      tipo: 'municipio',
    };
    useTicketsMock.mockReturnValue({
      loading: false,
      error: null,
      tickets: [ticket],
      filteredTickets: [ticket],
      selectedTicket: ticket,
      selectTicket: vi.fn(),
      filters: {},
      setFilters: vi.fn(),
      refreshTickets: vi.fn(),
      realtimeActivity: { pending: 0, lastLabel: null },
      clearRealtimeActivity: vi.fn(),
    });

    try {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1920 });
      render(<NewTicketsPanel embedded />);
      const separator = screen.getByRole('separator', { name: /ajustar ancho del inspector/i });

      fireEvent.keyDown(separator, { key: 'ArrowLeft' });
      expect(separator).toHaveAttribute('aria-valuenow', '440');
      expect(screen.getByTestId('tickets-desktop-grid')).toHaveStyle({
        gridTemplateColumns: 'minmax(300px, 320px) minmax(560px, 1fr) 440px',
      });

      fireEvent.keyDown(separator, { key: 'End' });
      expect(separator).toHaveAttribute('aria-valuenow', '520');

      await waitFor(() => {
        expect(JSON.parse(window.localStorage.getItem('chatboc:tickets:inspector-layout-v2:junin:77') || '{}')).toEqual({
          open: true,
          width: 520,
        });
      });
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalInnerWidth });
    }
  });

  it('keeps the 390 px mobile tabs and active panel inside a clipped full-height viewport', () => {
    const originalInnerWidth = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });

    try {
      mobileState.value = true;
    const ticket = {
      id: 1,
      nro_ticket: 'M-1',
      asunto: 'Consulta general',
      estado: 'nuevo',
      fecha: '2026-06-01T10:00:00.000Z',
      tipo: 'municipio',
    };
    useTicketsMock.mockReturnValue({
      loading: false,
      error: null,
      tickets: [ticket],
      filteredTickets: [ticket],
      selectedTicket: ticket,
      selectTicket: vi.fn(),
      filters: {},
      setFilters: vi.fn(),
      refreshTickets: vi.fn(),
      realtimeActivity: { pending: 0, lastLabel: null },
      clearRealtimeActivity: vi.fn(),
    });

    render(<NewTicketsPanel embedded />);

    expect(screen.getByTestId('tickets-mobile-layout')).toHaveClass('min-h-0', 'w-full', 'max-w-full', 'overflow-hidden');
    expect(screen.getByTestId('tickets-mobile-viewport')).toHaveClass('min-h-0', 'overflow-hidden');
    expect(screen.getByRole('tablist', { name: 'Vistas del centro de casos' })).toBeInTheDocument();

    const ticketsTab = screen.getByRole('tab', { name: 'Casos' });
    const chatTab = screen.getByRole('tab', { name: 'Conversación' });
    const detailsTab = screen.getByRole('tab', { name: 'Resolver' });

    expect(ticketsTab).toHaveAttribute('aria-selected', 'true');
    expect(ticketsTab).toHaveAttribute('aria-controls', 'tickets-mobile-panel-tickets');
    expect(screen.getByRole('tabpanel', { name: 'Casos' })).toHaveAttribute(
      'id',
      'tickets-mobile-panel-tickets',
    );

    fireEvent.click(chatTab);

    expect(screen.getByTestId('tickets-conversation')).toBeInTheDocument();
    expect(chatTab).toHaveAttribute('aria-selected', 'true');
    expect(chatTab).toHaveAttribute('tabindex', '0');
    expect(ticketsTab).toHaveAttribute('tabindex', '-1');
    expect(screen.getByRole('tabpanel', { name: 'Conversación' })).toHaveAttribute(
      'aria-labelledby',
      'tickets-mobile-tab-chat',
    );

    fireEvent.keyDown(chatTab, { key: 'ArrowRight' });

    expect(detailsTab).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByRole('tabpanel', { name: 'Resolver' })).toContainElement(
        screen.getByTestId('tickets-details'),
      );
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalInnerWidth });
    }
  });

  it('offers a compact action for the next operational priority in embedded mode', () => {
    const selectTicket = vi.fn();
    const selectedTicket = {
      id: 1,
      nro_ticket: 'M-1',
      asunto: 'Consulta general',
      estado: 'nuevo',
      fecha: '2026-06-01T10:00:00.000Z',
      tipo: 'municipio',
    };
    const priorityTicket = {
      id: 2,
      nro_ticket: 'M-2',
      asunto: 'Luminaria apagada',
      estado: 'nuevo',
      fecha: '2026-06-01T09:00:00.000Z',
      tipo: 'municipio',
      collaboration_state: { has_unread: true },
      crm_queue: {
        contract_version: 'tickets.crm_queue.v1',
        state: 'customer_waiting',
        score: 135,
        label: 'Responder ahora',
        reason: 'Hay actividad del vecino sin lectura completa del equipo.',
        next_team_action: 'reply_from_crm',
        badges: [
          { id: 'unread', label: 'Mensaje sin leer', tone: 'live' },
          { id: 'unassigned', label: 'Sin responsable', tone: 'warning' },
        ],
      },
    };
    useTicketsMock.mockReturnValue({
      loading: false,
      error: null,
      tickets: [selectedTicket, priorityTicket],
      filteredTickets: [selectedTicket, priorityTicket],
      selectedTicket,
      selectTicket,
      filters: {},
      setFilters: vi.fn(),
      refreshTickets: vi.fn(),
      realtimeActivity: { pending: 0, lastLabel: null },
      clearRealtimeActivity: vi.fn(),
    });

    render(<NewTicketsPanel embedded />);

    expect(screen.queryByTestId('tickets-next-priority-strip')).not.toBeInTheDocument();
    expect(screen.queryByText('Score 135')).not.toBeInTheDocument();
    expect(screen.queryByText('Hay actividad del vecino')).not.toBeInTheDocument();
    expect(screen.queryByTestId('tickets-queue-command-card')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /atender prioridad/i }));

    expect(selectTicket).toHaveBeenCalledWith(2);
  });

  it('keeps channel, area and agent filters available in a compact desk summary', () => {
    useTicketsMock.mockReturnValue({
      loading: false,
      error: null,
      tickets: [],
      filteredTickets: [],
      selectedTicket: null,
      selectTicket: vi.fn(),
      filters: {
        channel: 'whatsapp',
        status: 'all',
        area: 'obras',
        agent: 'unassigned',
        priority: 'all',
        sla: 'all',
        unread: 'all',
      },
      setFilters: vi.fn(),
      refreshTickets: vi.fn(),
      realtimeActivity: { pending: 0, lastLabel: null },
      clearRealtimeActivity: vi.fn(),
    });

    render(<NewTicketsPanel />);

    fireEvent.click(screen.getByRole('button', { name: /más opciones/i }));
    const summary = screen.getByTestId('tickets-desk-active-filters');
    expect(summary).toHaveTextContent('Canal: WhatsApp +2');
    expect(summary).toHaveAttribute(
      'title',
      'Canal: WhatsApp | Área: obras | Responsable: Sin responsable',
    );
    expect(summary).toHaveAccessibleName(
      'Filtros activos: Canal: WhatsApp, Área: obras, Responsable: Sin responsable',
    );
    expect(screen.queryByText('Canal: WhatsApp')).not.toBeInTheDocument();
    expect(screen.queryByText('Área: obras')).not.toBeInTheDocument();
    expect(screen.queryByText('Responsable: Sin responsable')).not.toBeInTheDocument();
  });

  it('opens the dedicated territorial queue without disguising it as an SLA filter', async () => {
    const setFilters = vi.fn();
    const targetTicket = {
      id: 378430,
      nro_ticket: 'M-378430',
      asunto: 'Arreglo de calle',
      categoria: 'Arreglo De Calle',
      estado: 'nuevo',
      fecha: '2026-06-01T10:00:00.000Z',
      tipo: 'municipio',
      channel: 'whatsapp',
    };
    const resolveTicketTarget = vi.fn().mockResolvedValue(targetTicket);
    searchParamsState.value = new URLSearchParams(
      'tab=tickets&focus=open_geocoding_queue&ticket_id=378430&categoria=Arreglo_De_Calle&zona=Centro&canal=whatsapp',
    );
    useTicketsMock.mockReturnValue({
      loading: false,
      error: null,
      tickets: [targetTicket],
      filteredTickets: [targetTicket],
      selectedTicket: targetTicket,
      selectTicket: vi.fn(),
      ticketTargetResolution: {
        ticketId: '378430',
        status: 'resolved',
        ticket: targetTicket,
        message: null,
      },
      resolveTicketTarget,
      filters: {
        channel: 'all',
        status: 'all',
        area: 'all',
        agent: 'all',
        priority: 'all',
        sla: 'all',
        unread: 'all',
      },
      setFilters,
      refreshTickets: vi.fn(),
      realtimeActivity: { pending: 0, lastLabel: null },
      clearRealtimeActivity: vi.fn(),
    });

    render(<NewTicketsPanel />);

    expect(screen.getByTestId('territorial-pending-locations-inbox')).toHaveAttribute('data-tenant', 'junin');
    expect(screen.getByTestId('territorial-pending-locations-inbox')).toHaveAttribute('data-facet', 'Arreglo_De_Calle');
    expect(screen.getByTestId('territorial-pending-locations-inbox')).toHaveAttribute('data-zone', 'Centro');
    expect(screen.queryByTestId('tickets-sidebar')).not.toBeInTheDocument();
    expect(setFilters).not.toHaveBeenCalled();
    expect(resolveTicketTarget).not.toHaveBeenCalled();
  });

  it('does not count high priority without SLA evidence as SLA risk', () => {
    const highPriorityTicket = {
      id: 91,
      nro_ticket: 'M-91',
      asunto: 'Árbol caído',
      estado: 'nuevo',
      fecha: '2026-08-30T09:00:00.000Z',
      tipo: 'municipio',
      priority: 'alta',
      sla_status: 'active',
    };
    useTicketsMock.mockReturnValue({
      loading: false,
      error: null,
      tickets: [highPriorityTicket],
      filteredTickets: [highPriorityTicket],
      selectedTicket: highPriorityTicket,
      selectTicket: vi.fn(),
      filters: {
        channel: 'all',
        status: 'all',
        area: 'all',
        agent: 'all',
        priority: 'all',
        sla: 'all',
        unread: 'all',
      },
      setFilters: vi.fn(),
      refreshTickets: vi.fn(),
      realtimeActivity: { pending: 0, lastLabel: null },
      clearRealtimeActivity: vi.fn(),
    });

    render(<NewTicketsPanel embedded />);
    fireEvent.click(screen.getByRole('button', { name: /más opciones/i }));

    expect(screen.getByRole('button', { name: /0 riesgo plazo vencido/i })).toBeInTheDocument();
    expect(screen.queryByText('SLA o prioridad alta')).not.toBeInTheDocument();
  });
});
