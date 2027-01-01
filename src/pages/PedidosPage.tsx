import { OrderAmountBreakdown } from '@/components/orders/OrderAmountBreakdown';
import { OrderAmountCoverage } from '@/components/orders/OrderAmountCoverage';
import { summarizeOrderAmounts } from '@/features/orders/orderAmounts';
import React, { useEffect, useState, useCallback, useRef, FC } from 'react';
import { useNavigate, useLocation, useParams } from 'react-router-dom';
import { getErrorMessage } from '@/utils/api';
import { apiClient } from '@/api/client';
import { logoutChatbocSession } from '@/utils/sessionLogout';
import { useUser } from '@/hooks/useUser';
import { buildVerifiedSessionScopeKey, isSessionAuthorityPending, useSessionAuthority } from '@/components/access/SessionAuthorityContext';
import { hasRequiredRole } from '@/utils/roles';
import { ViewState } from '@/components/app-shell/ViewState';
import { Order } from '@/types/unified';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertCircle, CheckCircle2, ChevronDown, ChevronLeft, ChevronUp, Clock, Inbox, LogOut, Search, ShoppingCart, Ticket as TicketIcon, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';
import { fmtAR } from '@/utils/date';
import { useDateSettings } from '@/hooks/useDateSettings';
import { LOCALE_OPTIONS } from '@/utils/localeOptions';
import { TICKET_DESK_PATH } from '@/utils/backofficeRoutes';
import { readVerifiedOrganizationIdentity } from '@/utils/verifiedOrganizationIdentity';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { plano } from '@/utils/buscar';

// ---------- Tipos ----------
// Using Order from unified types

type CategorizedPedidos = { [status: string]: Order[] };

// ---------- Constantes de estado ----------
const PEDIDO_ESTADOS_INFO: Record<string, { label: string; style: string }> = {
  nuevo: { label: 'Nuevo', style: 'bg-blue-100 text-blue-800' },
  confirmed: { label: 'Confirmado', style: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-500/10 dark:text-indigo-200' },
  paid: { label: 'Pagado', style: 'bg-green-100 text-green-800 dark:bg-green-500/10 dark:text-green-200' },
  shipped: { label: 'Enviado', style: 'bg-purple-100 text-purple-800 dark:bg-purple-500/10 dark:text-purple-200' },
  delivered: { label: 'Entregado', style: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-200' },
  cancelled: { label: 'Cancelado', style: 'bg-red-100 text-red-800 dark:bg-red-500/10 dark:text-red-200' },
  pending: { label: 'Pendiente', style: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-500/10 dark:text-yellow-200' },
  // Legacy mappings fallback
  pendiente_confirmacion: { label: 'Pend. Confirmación', style: 'bg-orange-500/20 text-orange-600 border-orange-400 dark:text-orange-300' },
  en_proceso: { label: 'En Proceso', style: 'bg-blue-500/20 text-blue-600 border-blue-400 dark:text-blue-300' },
};

const ESTADOS_ORDEN_PRIORIDAD = ['nuevo', 'confirmed', 'paid', 'pending', 'shipped', 'delivered', 'cancelled'];
const isFinalOrderStatus = (status: string) =>
  ['delivered', 'cancelled', 'satisfecho', 'cancelado'].includes(status);

// ---------- Componentes utilitarios ----------
const SkeletonCard = () => (
  <Card className="bg-card shadow-lg rounded-xl border border-border">
    <CardHeader className="pb-4">
      <Skeleton className="h-7 w-3/4 rounded-md" />
      <Skeleton className="h-4 w-1/2 mt-2 rounded-md" />
    </CardHeader>
    <CardContent className="space-y-3">
      <Skeleton className="h-4 w-full rounded-md" />
      <Skeleton className="h-4 w-5/6 rounded-md" />
      <Skeleton className="h-10 w-full mt-4 rounded-md" />
    </CardContent>
  </Card>
);

const PedidoCard: FC<{ pedido: Order; onSelect: (p: Order) => void; selected: boolean; timezone: string; locale: string }> = ({ pedido, onSelect, selected, timezone, locale }) => {
  const title = pedido.notes || `Pedido de ${(pedido as any).customerName || 'Cliente'}`;
  return (
    <div
      onClick={() => onSelect(pedido)}
      className={cn(
        'bg-background p-3 rounded-lg border cursor-pointer transition-all shadow-sm',
        'hover:border-primary hover:shadow-lg hover:-translate-y-1',
        selected ? 'border-primary ring-2 ring-primary/50 -translate-y-1' : 'border-border'
      )}
    >
      <div className="flex justify-between items-center mb-1">
        <span className="font-semibold text-primary text-sm">#{pedido.id}</span>
        <Badge className={cn('text-xs border', PEDIDO_ESTADOS_INFO[pedido.status]?.style)}>
          {PEDIDO_ESTADOS_INFO[pedido.status]?.label || pedido.status}
        </Badge>
      </div>
      <p className="font-medium text-foreground truncate" title={title}>{title}</p>
      <p className="text-xs text-muted-foreground truncate">
        {fmtAR(pedido.created_at)}
      </p>
    </div>
  );
};

const PedidoDetail: FC<{ pedido: Order; onClose: () => void; onStatusChange: (newStatus: string) => void; timezone: string; locale: string }> = ({ pedido, onClose, onStatusChange, timezone, locale }) => {
  return (
    <div className="bg-card rounded-lg p-4 border border-border shadow-md mt-2">
      <div className="flex justify-between items-center mb-3">
        <h3 className="text-lg font-bold text-foreground">Detalle #{pedido.id}</h3>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Cerrar detalle">
          <X className="h-5 w-5" />
        </Button>
      </div>
      <div className="text-sm space-y-1 mb-4">
        <p><strong>Cliente:</strong> {pedido.customerName || (pedido as any).contact_name || 'N/A'}</p>
        <p><strong>Email:</strong> {pedido.customerEmail || 'N/A'}</p>
        <p><strong>Teléfono:</strong> {pedido.customerPhone || 'N/A'}</p>
        <p><strong>Fecha:</strong> {fmtAR(pedido.created_at)}</p>
        {/* <p><strong>Rubro:</strong> <span className="capitalize">{pedido.rubro}</span></p> */}
      </div>
      <div className="mt-4">
        <Select
          defaultValue={pedido.status}
          onValueChange={(value) => onStatusChange(value)}
        >
          <SelectTrigger aria-label="Cambiar estado del pedido">
            <SelectValue placeholder="Cambiar estado" />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(PEDIDO_ESTADOS_INFO).map(([status, { label }]) => (
              <SelectItem key={status} value={status}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <OrderAmountBreakdown order={pedido} />
    </div>
  );
};

const PedidoCategoryAccordion: FC<{
  estado: string;
  pedidos: Order[];
  isOpen: boolean;
  onToggle: () => void;
  onSelect: (p: Order) => void;
  onStatusChange: (pedidoId: number | string, newStatus: string) => void;
  selectedPedidoId: number | string | null;
  timezone: string;
  locale: string;
}> = ({ estado, pedidos, isOpen, onToggle, onSelect, onStatusChange, selectedPedidoId, timezone, locale }) => (
  <motion.div layout className="bg-card border border-border rounded-xl shadow-md overflow-hidden" initial={{ borderRadius: 12 }}>
    <motion.header
      layout
      initial={false}
      onClick={onToggle}
      className="p-4 flex justify-between items-center cursor-pointer hover:bg-muted/50 transition-colors"
    >
      <div className="flex items-center gap-3">
        <h2 className="font-semibold text-lg capitalize">{PEDIDO_ESTADOS_INFO[estado]?.label || estado}</h2>
        <Badge variant="secondary">{pedidos.length}</Badge>
      </div>
      {isOpen ? <ChevronUp className="text-muted-foreground" /> : <ChevronDown className="text-muted-foreground" />}
    </motion.header>
    <AnimatePresence>
      {isOpen && (
        <motion.section
          key="content"
          initial="collapsed"
          animate="open"
          exit="collapsed"
          variants={{ open: { opacity: 1, height: 'auto' }, collapsed: { opacity: 0, height: 0 } }}
          transition={{ duration: 0.3, ease: 'easeInOut' }}
          className="overflow-hidden"
        >
          <div className="p-2 sm:p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 border-t border-border">
            {pedidos.map((pedido) => (
              <React.Fragment key={pedido.id}>
                <PedidoCard
                  pedido={pedido}
                  onSelect={onSelect}
                  selected={selectedPedidoId === pedido.id}
                  timezone={timezone}
                  locale={locale}
                />
                <AnimatePresence>
                  {selectedPedidoId === pedido.id && (
                    <motion.div
                      key={`detail-${pedido.id}`}
                      initial="collapsed"
                      animate="open"
                      exit="collapsed"
                      variants={{ open: { opacity: 1, height: 'auto' }, collapsed: { opacity: 0, height: 0 } }}
                      transition={{ duration: 0.3, ease: 'easeInOut' }}
                      className="col-span-full"
                    >
                      <PedidoDetail
                        pedido={pedido}
                        onClose={() => onSelect(pedido)}
                        onStatusChange={(newStatus) => onStatusChange(pedido.id, newStatus)}
                        timezone={timezone}
                        locale={locale}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </React.Fragment>
            ))}
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  </motion.div>
);

const PedidoMetricCard = ({
  label,
  value,
  helper,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  helper: string;
  icon: React.ElementType;
}) => (
  <Card className="border-border/70 bg-background/80 shadow-sm">
    <CardContent className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">{label}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight">{value}</p>
          <p className="mt-1 text-xs text-muted-foreground">{helper}</p>
        </div>
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-primary/15 bg-primary/10 text-primary">
          <Icon className="h-4 w-4" />
        </span>
      </div>
    </CardContent>
  </Card>
);

const PageHeader: FC<{ onLogout: () => void; title: string }> = ({ onLogout, title }) => {
  const navigate = useNavigate();
  const { locale, updateSettings } = useDateSettings();
  return (
    <div className="w-full max-w-7xl mx-auto mb-8 flex items-center justify-between">
      <Button variant="ghost" onClick={() => navigate('/perfil')} className="text-muted-foreground hover:text-foreground">
        <ChevronLeft className="w-5 h-5 mr-2" /> Volver al perfil
      </Button>
      <h1 className="text-3xl sm:text-4xl font-extrabold text-primary leading-tight text-center flex-1 hidden sm:block">
        {title}
      </h1>
      <Button
        variant="ghost"
        onClick={() => navigate(TICKET_DESK_PATH)}
        className="hidden sm:inline-flex text-muted-foreground hover:text-foreground mr-4"
        aria-label="Ver tickets"
      >
        <TicketIcon className="w-5 h-5 mr-1" /> Tickets
      </Button>
      <div className="max-w-xs mr-4">
        <Select
          value={locale}
          onValueChange={(val) => {
            const opt = LOCALE_OPTIONS.find((o) => o.locale === val);
            if (opt) updateSettings(opt.timezone, opt.locale);
          }}
        >
          <SelectTrigger aria-label="Idioma">
            <SelectValue placeholder="Idioma" />
          </SelectTrigger>
          <SelectContent>
            {LOCALE_OPTIONS.map((opt) => (
              <SelectItem key={opt.locale} value={opt.locale}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Button
        variant="outline"
        className="h-10 px-5 text-sm border-destructive text-destructive hover:bg-destructive/10"
        onClick={onLogout}
      >
        <LogOut className="w-4 h-4 mr-2" /> Salir
      </Button>
    </div>
  );
};

// ---------- Página Principal ----------
export default function PedidosPage({ tenantSlug: scopedTenant, embedded = false }: { tenantSlug?: string; embedded?: boolean } = {}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { tenant: routeTenant } = useParams();
  const { user, loading: profileLoading, hasVerifiedSession, organizationProfileVerified, refreshUser } = useUser();
  const authority = useSessionAuthority();
  const sessionPending = profileLoading || isSessionAuthorityPending(authority);
  const canReadOrders = hasVerifiedSession && organizationProfileVerified &&
    hasRequiredRole(user?.rol, ['tenant_admin', 'employee', 'superadmin']);
  const candidateTenant = scopedTenant || routeTenant || new URLSearchParams(location.search).get('tenant_slug') ||
    user?.tenant_slug || user?.tenantSlug;
  const tenantSlug = typeof candidateTenant === 'string' && /^[a-z0-9][a-z0-9_-]{0,127}$/i.test(candidateTenant.trim())
    ? candidateTenant.trim().toLowerCase() : null;
  const organization = readVerifiedOrganizationIdentity(user, {
    hasVerifiedSession, profileVerified: organizationProfileVerified, loading: Boolean(profileLoading),
  });
  const isMunicipal = organization?.tenantSlug === tenantSlug && organization.isMunicipal;
  const pageTitle = isMunicipal ? 'Tareas y gestión' : 'Operación de pedidos';
  const pageDescription = isMunicipal
    ? 'Consultá y gestioná los pedidos institucionales de esta organización.'
    : 'Estados, detalle y seguimiento comercial en una vista simple para el equipo.';
  const requestScopeKey = canReadOrders ? buildVerifiedSessionScopeKey({ hasVerifiedSession, tenantSlug, user }) : null;
  const currentScopeRef = useRef(requestScopeKey);
  currentScopeRef.current = requestScopeKey;
  const { timezone, locale, updateSettings } = useDateSettings();
  const [categorizedPedidos, setCategorizedPedidos] = useState<CategorizedPedidos>({});
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openCategories, setOpenCategories] = useState<Set<string>>(new Set());
  const [selectedPedidoId, setSelectedPedidoId] = useState<number | string | null>(null);
  const [search, setSearch] = useState('');

  const handleLogout = useCallback(() => {
    void logoutChatbocSession();
    navigate('/login', { replace: true });
  }, [navigate]);

  const fetchPedidos = useCallback(async () => {
    if (!canReadOrders || !requestScopeKey) return;
    if (!tenantSlug) {
      setError('No se pudo identificar al tenant para cargar los pedidos.');
      setIsLoading(false);
      return;
    }

    setError(null);
    try {
      // Pass { status: 'all' } to get everything, similar to Pyme page
      const data = await apiClient.adminListOrders(tenantSlug, { status: 'all' });
      if (currentScopeRef.current !== requestScopeKey) return;
      if (Array.isArray(data)) {
        const categorized = data.reduce<CategorizedPedidos>((acc, p) => {
          acc[p.status] = acc[p.status] ? [...acc[p.status], p] : [p];
          return acc;
        }, {});
        setCategorizedPedidos(categorized);
        setOpenCategories(new Set(Object.keys(categorized).filter((e) => !isFinalOrderStatus(e))));
      } else {
        console.error('Error: La respuesta de la API de pedidos no es un array', data);
        setCategorizedPedidos({});
        setOpenCategories(new Set());
      }
    } catch (err) {
      if (currentScopeRef.current !== requestScopeKey) return;
      console.error('Error fetching pedidos:', err);
      setError(getErrorMessage(err, 'No pudimos cargar los pedidos. Revisá tu conexión e intentá de nuevo.'));
    } finally {
      if (currentScopeRef.current === requestScopeKey) setIsLoading(false);
    }
  }, [canReadOrders, requestScopeKey, tenantSlug]);

  useEffect(() => {
    setCategorizedPedidos({});
    setSelectedPedidoId(null);
    setError(null);
    setIsLoading(true);
    if (sessionPending) return;
    if (!hasVerifiedSession) {
      navigate(`/login?next=${encodeURIComponent(location.pathname + location.search)}`, { replace: true });
      return;
    }
    if (canReadOrders) void fetchPedidos();
  }, [canReadOrders, fetchPedidos, hasVerifiedSession, location.pathname, location.search, navigate, requestScopeKey, sessionPending]);

  const sortedCategories = (Object.entries(categorizedPedidos) as [string, Order[]][]).sort(([a], [b]) => {
    const indexA = ESTADOS_ORDEN_PRIORIDAD.indexOf(a);
    const indexB = ESTADOS_ORDEN_PRIORIDAD.indexOf(b);
    return indexA - indexB;
  });

  const allPedidos = React.useMemo(
    () => Object.values(categorizedPedidos).flat(),
    [categorizedPedidos],
  );

  const filteredCategories = React.useMemo(() => {
    const term = plano(search).trim();
    if (!term) return sortedCategories;

    return sortedCategories
      .map(([estado, pedidos]) => [
        estado,
        pedidos.filter((pedido) => {
          const fields = [
            pedido.id,
            pedido.notes,
            pedido.customerName,
            pedido.customerEmail,
            pedido.customerPhone,
            (pedido as any).contact_name,
            ...(pedido.items || []).flatMap((item) => [item.name, item.quantity]),
          ];
          return fields.some((field) => plano(field).includes(term));
        }),
      ] as [string, Order[]])
      .filter(([, pedidos]) => pedidos.length > 0);
  }, [search, sortedCategories]);

  const activePedidosCount = allPedidos.filter((pedido) => !isFinalOrderStatus(pedido.status)).length;
  const finalPedidosCount = allPedidos.length - activePedidosCount;
  const amountCoverage = summarizeOrderAmounts(allPedidos);

  const toggleCategory = (estado: string) => {
    setOpenCategories((prev) => {
      const newSet = new Set(prev);
      newSet.has(estado) ? newSet.delete(estado) : newSet.add(estado);
      return newSet;
    });
  };

  const handleSelectPedido = (pedido: Order) => {
    setSelectedPedidoId((id) => (id === pedido.id ? null : pedido.id));
  };

  const handleStatusChange = async (pedidoId: number | string, newStatus: string) => {
    if (!canReadOrders || !tenantSlug || !requestScopeKey) {
      setError('No se pudo identificar al tenant.');
      return;
    }

    try {
      await apiClient.adminUpdateOrder(tenantSlug, pedidoId, { status: newStatus });
      if (currentScopeRef.current !== requestScopeKey) return;
      fetchPedidos(); // Re-fetch all pedidos to reflect the change
    } catch (err) {
      if (currentScopeRef.current !== requestScopeKey) return;
      setError(getErrorMessage(err, 'No pudimos actualizar el estado del pedido. Intentá otra vez.'));
    }
  };

  if (sessionPending || !hasVerifiedSession) {
    return <ViewState status="loading" title="Validando acceso" />;
  }
  if (!organizationProfileVerified || !user) {
    return <ViewState status="error" title="No pudimos validar el acceso"
      action={<Button onClick={() => void refreshUser()}>Reintentar</Button>} />;
  }
  if (!canReadOrders) {
    return <ViewState status="error" title="No tenés acceso a los pedidos"
      action={<Button onClick={() => navigate('/perfil')}>Volver a mi perfil</Button>} />;
  }
  if (!tenantSlug) {
    return <ViewState status="error" title="No pudimos identificar la organización"
      action={<Button onClick={() => void refreshUser()}>Reintentar</Button>} />;
  }
  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background text-foreground p-4">
        <AlertCircle className="w-16 h-16 text-destructive mb-4" />
        <h2 className="text-2xl font-semibold mb-2">No pudimos cargar los pedidos</h2>
        <p role="alert" className="text-red-700 dark:text-red-400 mb-6 text-center">{error}</p>
        <Button onClick={() => navigate('/login')} className="bg-primary hover:bg-primary/90">
          <ChevronLeft className="w-4 h-4 mr-2" /> Volver a iniciar sesión
        </Button>
      </div>
    );
  }

  return (
    <div className={cn('flex flex-col text-foreground', embedded ? 'min-h-0' : 'min-h-screen bg-muted/40 dark:bg-gradient-to-tr dark:from-slate-950 dark:to-slate-900 py-8 px-4 md:px-6 lg:px-8')}>
      {!embedded && <PageHeader onLogout={handleLogout} title={isMunicipal ? pageTitle : 'Panel de pedidos'} />}
      <section aria-label={pageTitle} className="w-full max-w-7xl mx-auto space-y-4">
        <section className="rounded-[28px] border border-border/70 bg-card/85 p-4 shadow-sm md:p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h2 className="text-2xl font-bold tracking-tight">{pageTitle}</h2>
              <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                {pageDescription}
              </p>
            </div>
            <div className="relative w-full lg:max-w-sm">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input aria-label={isMunicipal ? 'Buscar pedido o contacto' : 'Buscar cliente, pedido o producto'}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={isMunicipal ? 'Buscar pedido o contacto' : 'Buscar cliente, pedido o producto'}
                className="h-10 pl-9"
              />
            </div>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <PedidoMetricCard label="Pedidos" value={allPedidos.length.toLocaleString('es-AR')} helper="Total recibido" icon={ShoppingCart} />
            <PedidoMetricCard label="Activos" value={activePedidosCount.toLocaleString('es-AR')} helper="Requieren seguimiento" icon={Clock} />
            <PedidoMetricCard label="Finalizados" value={finalPedidosCount.toLocaleString('es-AR')} helper="Entregados o cerrados" icon={CheckCircle2} />
            <PedidoMetricCard label="Importes completos" value={amountCoverage.includedCount.toLocaleString('es-AR')} helper="Con total y moneda informados" icon={Inbox} />
          </div>
          <OrderAmountCoverage orders={allPedidos} />
        </section>
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, index) => (
              <SkeletonCard key={index} />
            ))}
          </div>
        ) : filteredCategories.length === 0 ? (
          <div className="text-center text-muted-foreground text-lg mt-16">
            <Inbox className="w-20 h-20 mx-auto text-gray-400 mb-4" />
            <h3 className="text-2xl font-semibold text-foreground">{isMunicipal ? 'No hay pedidos institucionales' : 'No hay pedidos'}</h3>
            <p>{isMunicipal ? 'Los pedidos institucionales registrados aparecerán aquí.' : 'Aún no se han registrado pedidos. Los nuevos pedidos aparecerán aquí.'}</p>
          </div>
        ) : (
          filteredCategories.map(([estado, pedidos]) => (
            <PedidoCategoryAccordion
              key={estado}
              estado={estado}
              pedidos={pedidos}
              isOpen={openCategories.has(estado)}
              onToggle={() => toggleCategory(estado)}
              onSelect={handleSelectPedido}
              onStatusChange={handleStatusChange}
              selectedPedidoId={selectedPedidoId}
              timezone={timezone}
              locale={locale}
            />
          ))
        )}
      </section>
    </div>
  );
}
