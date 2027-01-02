import React, { useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTenant } from '@/context/TenantContext';
import { ApiError } from '@/utils/api';
import { Order } from '@/types/unified';
import { Badge } from '@/components/ui/badge';
import { ViewState } from '@/components/app-shell/ViewState';
import { Button } from '@/components/ui/button';
import { ArrowLeft, CheckCircle, Loader2, MessageCircle, Package, RefreshCw, Truck, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { OrderAmountBreakdown } from '@/components/orders/OrderAmountBreakdown';
import { numeroDePedido } from '@/pages/pyme/pedidos/numeroDePedido';
import { getCommercialStageLabel, normalizeChannelLabel } from '@/utils/orderCommercial';
import { AssistedRequestPanel } from '@/components/orders/AssistedRequestPanel';
import { OrderLifecycleSummary } from '@/components/orders/OrderLifecycleSummary';
import { colorDelEstado, momentoDe, nombreDelEstado } from '@/features/orders/momentoDelPedido';
import { useAdminOrderSession } from '@/features/orders/useAdminOrderSession';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter } from '@/components/ui/alert-dialog';

type BlockingReasonView = {
  code?: string | null;
  id?: string | null;
  label?: string | null;
  message?: string | null;
  description?: string | null;
  source_name?: string | null;
  line_id?: string | null;
};

const isRecord = (value: unknown): value is Record<string, any> =>
  Boolean(value && typeof value === 'object' && !Array.isArray(value));

const blockingReasonsFrom = (order: Order | null): BlockingReasonView[] => {
  if (!order) return [];
  const request = isRecord(order.assisted_request) ? (order.assisted_request as Record<string, any>) : {};
  const card = isRecord(order.crm_review_card) ? (order.crm_review_card as Record<string, any>) : {};
  const draft = isRecord(request.crm_order_draft)
    ? request.crm_order_draft
    : isRecord(request.crm_handoff?.draft_order)
      ? request.crm_handoff.draft_order
      : {};
  const confirmation = isRecord(draft.customer_confirmation) ? draft.customer_confirmation : {};
  const candidates = [
    card.blocking_reasons,
    request.blocking_reasons,
    confirmation.blocking_reasons,
    card.operator_actions?.find?.((action: any) => action?.id === 'confirm_order_draft')?.blocking_reasons,
  ];
  for (const value of candidates) {
    if (Array.isArray(value) && value.length) return value.filter(isRecord) as BlockingReasonView[];
  }
  return [];
};

const hasAssistedContract = (order: Order | null): boolean => Boolean(order?.assisted_request || order?.crm_review_card);

const assistedCanConfirm = (order: Order | null): boolean => {
  if (!order || !hasAssistedContract(order)) return true;
  const request = isRecord(order.assisted_request) ? (order.assisted_request as Record<string, any>) : {};
  const card = isRecord(order.crm_review_card) ? (order.crm_review_card as Record<string, any>) : {};
  const summary = isRecord(request.match_summary) ? request.match_summary : {};
  const draft = isRecord(request.crm_order_draft)
    ? request.crm_order_draft
    : isRecord(request.crm_handoff?.draft_order)
      ? request.crm_handoff.draft_order
      : {};
  const draftSummary = isRecord(draft.summary) ? draft.summary : {};
  const state = String(card.operational_state || card.status || request.crm_state || request.status || '').toLowerCase();
  const unmatched = Number(summary.unmatched ?? draftSummary.unmatched ?? 0);
  return (
    blockingReasonsFrom(order).length === 0 &&
    unmatched === 0 &&
    !card.needs_operator_review &&
    !request.operator_pack?.needs_human_review &&
    ['ready_for_order_creation', 'ready_for_confirmation', 'ready_to_reply'].includes(state)
  );
};

const assistedConfirmLabel = (order: Order | null): string => {
  if (!order?.assisted_request && !order?.crm_review_card) return 'Confirmar pedido';
  const action = Array.isArray(order.crm_review_card?.operator_actions)
    ? order.crm_review_card?.operator_actions?.find((item: any) => item?.id === 'confirm_order_draft')
    : null;
  return String(action?.label || 'Crear pedido operativo');
};

const blockerLabel = (reason: BlockingReasonView): string =>
  String(
    reason.label ||
      reason.message ||
      reason.description ||
      reason.code ||
      reason.id ||
      'Pendiente de revisión',
  );

export default function AdminOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { currentSlug } = useTenant();
  if (!currentSlug || !id) return <p role="alert" className="p-8">No se pudo identificar la organización y el pedido.</p>;
  return <AdminOrderDetailSession key={JSON.stringify([currentSlug, id])} tenantSlug={currentSlug} id={id} />;
}

function AdminOrderDetailSession({ tenantSlug, id }: { tenantSlug: string; id: string }) {
  const navigate = useNavigate();
  const { order, loading, busy, error, requiresRefresh, dispatchInfo, refresh, mutate } = useAdminOrderSession(tenantSlug, id);
  const [pendingStatus, setPendingStatus] = useState<string | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState<string | null>(null);
  const [statusBlockers, setStatusBlockers] = useState<BlockingReasonView[]>([]);
  const [resolvingCatalogCandidateKey, setResolvingCatalogCandidateKey] = useState<string | null>(null);
  const actionLock = useRef(false);
  const writesBlocked = busy || requiresRefresh;
  const refreshOrder = () => { if (actionLock.current) return; setPendingStatus(null); setStatusBlockers([]); void refresh(); };
  const handleStatusChange = (status: string) => { if (!writesBlocked) setPendingStatus(status); };
  const confirmStatusChange = async () => {
    if (!pendingStatus || writesBlocked || actionLock.current) return;
    actionLock.current = true;
    const target = pendingStatus;
    setUpdatingStatus(target); setStatusBlockers([]);
    try {
      const updated = await mutate({ status: target });
      if (updated) toast.success('Estado confirmado por el servidor');
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 409 && failure.body?.error === 'assisted_order_needs_review') {
        setStatusBlockers(Array.isArray(failure.body.blocking_reasons) ? failure.body.blocking_reasons.filter(isRecord) : []);
        toast.error('Faltan resolver datos antes de confirmar.');
      } else { toast.error('No se pudo confirmar el cambio. Revisá el estado antes de reintentar.'); }
    } finally { actionLock.current = false; setUpdatingStatus(null); setPendingStatus(null); }
  };
  const handleResolveCatalogCandidate = async (payload: { lineId?: string | null; sourceName: string; catalogItemId: string | number; candidateName: string }) => {
    if (writesBlocked || actionLock.current) return;
    actionLock.current = true;
    setResolvingCatalogCandidateKey(`${payload.lineId || payload.sourceName}:${payload.catalogItemId}`); setStatusBlockers([]);
    try {
      const updated = await mutate({ catalog_resolutions: [{ line_id: payload.lineId, source_name: payload.sourceName, catalog_item_id: payload.catalogItemId }] });
      if (updated) toast.success('Pedido actualizado. Revisá la asociación en el borrador.');
    } catch { toast.error('No se pudo confirmar la asociación. Actualizá el pedido antes de reintentar.'); }
    finally { actionLock.current = false; setResolvingCatalogCandidateKey(null); }
  };

  if (loading) {
      return <div role="status" className="flex min-h-64 items-center justify-center gap-3"><Loader2 aria-hidden="true" className="h-8 w-8 motion-safe:animate-spin text-primary"/>Verificando pedido…</div>;
  }

  if (!order) {
      return <div className="p-4"><ViewState announce headingLevel={1} status="error" title="No pudimos abrir este pedido" description={error || 'Pedido no encontrado.'}
        action={<div className="flex flex-wrap justify-center gap-2"><Button className="min-h-11" onClick={refreshOrder}>Actualizar pedido</Button><Button className="min-h-11" variant="outline" onClick={() => navigate(-1)}>Volver</Button></div>} /></div>;
  }

  const perfil = (order as any).customer_profile || {};
  const cliente = {
    nombre: String(perfil.name || (order as any).contact_name || (order as any).customerName || 'Cliente sin nombre'),
    telefono: String(perfil.phone || (order as any).contact_phone || (order as any).customerPhone || ''),
    correo: String(perfil.email || (order as any).contact_email || (order as any).customerEmail || ''),
  };
  const etapa = getCommercialStageLabel((order as any).commercial_stage || (order as any).commercial_state?.stage);
  const momento = momentoDe(order.status);
  const avisos = momento === 'nuevos' ? [...statusBlockers, ...blockingReasonsFrom(order)].slice(0, 4) : statusBlockers.slice(0, 4);
  const puedeConfirmar = assistedCanConfirm(order);
  const siguiente = momento === 'nuevos' ? { a: 'confirmed', nombre: puedeConfirmar ? assistedConfirmLabel(order) : 'Resolver pendientes para confirmar', trabado: !puedeConfirmar, Icono: CheckCircle }
    : momento === 'despachar' ? { a: 'shipped', nombre: 'Marcar enviado', trabado: false, Icono: Truck }
      : momento === 'camino' ? { a: 'delivered', nombre: 'Marcar entregado', trabado: false, Icono: CheckCircle } : null;
  const puedeCancelar = ['nuevos', 'despachar', 'camino'].includes(momento);

  return (
    <div className="order-workspace mx-auto w-full max-w-5xl space-y-4 p-3 md:p-6">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Button variant="ghost" size="icon" className="-ml-2 w-11" aria-label="Volver" disabled={busy} onClick={() => navigate(-1)}><ArrowLeft aria-hidden="true" /></Button>
        <div className="min-w-0 flex-1">
          <h1 className="flex flex-wrap items-center gap-2 text-xl font-semibold tracking-tight sm:text-2xl">Pedido #{numeroDePedido(order.id)}<Badge className={colorDelEstado(order.status)}>{nombreDelEstado(order.status)}</Badge></h1>
          <p className="text-sm text-muted-foreground">{order.created_at && Number.isFinite(Date.parse(order.created_at)) ? `Entró el ${new Date(order.created_at).toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' })}` : 'Fecha de creación no informada'} · {normalizeChannelLabel((order as any).commercial_state?.channel || order.channel || null)}</p>
        </div>
        <Button variant="outline" aria-label="Actualizar pedido" onClick={refreshOrder} disabled={busy}><RefreshCw aria-hidden="true" /><span className="hidden sm:inline">Actualizar</span></Button>
      </header>
      {error && <div role="alert" className="order-workspace-notice">{error}</div>}

      {siguiente || puedeCancelar || avisos.length ? (
        <section aria-label="Qué sigue" className="rounded-xl border border-border/70 bg-card p-3">
          <div className="flex flex-wrap items-center gap-2">
            {siguiente ? (
              <Button className="flex-1 sm:flex-none" data-atajo="e" data-atajo-nombre={siguiente.nombre} aria-keyshortcuts="e" disabled={siguiente.trabado || writesBlocked} onClick={() => handleStatusChange(siguiente.a)}>
                {updatingStatus === siguiente.a ? <Loader2 className="animate-spin" aria-hidden="true" /> : <siguiente.Icono aria-hidden="true" />}{siguiente.nombre}
              </Button>
            ) : null}
            {puedeCancelar ? <Button variant="ghost" className="text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => handleStatusChange('cancelled')} disabled={writesBlocked}>Cancelar pedido</Button> : null}
          </div>
          {avisos.length ? (
            <div className="mt-3 rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-200">
              <p className="font-semibold">Antes de confirmar</p>
              <ul className="mt-1 space-y-1">{avisos.map((reason, index) => <li key={`${reason.code || reason.id || index}-${reason.line_id || reason.source_name || index}`}>{blockerLabel(reason)}{reason.source_name ? `: ${reason.source_name}` : ''}</li>)}</ul>
            </div>
          ) : null}
        </section>
      ) : null}

      <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-4 md:col-span-2">
              <AssistedRequestPanel
                order={order}
                onResolveCatalogCandidate={writesBlocked ? undefined : handleResolveCatalogCandidate}
                resolvingCatalogCandidateKey={resolvingCatalogCandidateKey}
              />

              <section aria-label="Productos" className="rounded-xl border border-border/70 bg-card p-3 sm:p-4"><OrderAmountBreakdown order={order} /></section>
              {(order as any).notes ? <section className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-3 text-sm"><h2 className="font-semibold">Notas</h2><p className="mt-1 whitespace-pre-line text-muted-foreground">{(order as any).notes}</p></section> : null}
          </div>

          <div className="space-y-4">
              <section className="rounded-xl border border-border/70 bg-card p-3 text-sm">
                <h2 className="text-xs font-semibold text-muted-foreground">Cliente</h2>
                <div className="mt-1.5 flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5"><p className="font-semibold">{cliente.nombre}</p><p className="tabular-nums text-muted-foreground">{cliente.telefono || 'No dejó teléfono'}</p>{cliente.correo ? <p className="text-muted-foreground">{cliente.correo}</p> : null}</div>
                  {cliente.telefono && cliente.telefono.replace(/\D/g, '').length >= 8 ? <Button asChild variant="outline" size="icon" className="w-11 shrink-0"><a href={`https://wa.me/${cliente.telefono.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" aria-label={`Escribirle a ${cliente.nombre} por WhatsApp`}><MessageCircle aria-hidden="true" /></a></Button> : null}
                </div>
              </section>
              <OrderLifecycleSummary order={order} compact />

              {(dispatchInfo.email || dispatchInfo.phone) && (
                <section className="rounded-xl border border-border/70 bg-card p-3 text-sm">
                  <h2 className="flex items-center gap-2 font-semibold"><Truck className="h-4 w-4 text-primary" aria-hidden="true" />Datos de despacho</h2>
                  {dispatchInfo.email && <p className="mt-1">{dispatchInfo.email}</p>}
                  {dispatchInfo.phone && <p className="tabular-nums">{dispatchInfo.phone}</p>}
                  <p className="mt-1 text-xs text-muted-foreground">Son los contactos cargados. Esta pantalla no confirma que hayan recibido el aviso.</p>
                </section>
              )}
              <details className="rounded-xl border border-border/70 px-3 text-sm">
                <summary className="flex min-h-11 cursor-pointer items-center text-muted-foreground">Detalle para soporte</summary>
                <dl className="space-y-1 pb-3 text-xs text-muted-foreground">
                  <div>Organización: {tenantSlug}</div><div>Referencia: {id}</div>
                  {(order as any).market_order_id ? <div>Pedido en la tienda: #{(order as any).market_order_id}</div> : null}
                  {(order as any).source_model ? <div>Origen: {(order as any).source_model}</div> : null}
                  {etapa ? <div>Etapa: {etapa}</div> : null}
                </dl>
              </details>
          </div>
      </div>
      <AlertDialog open={Boolean(pendingStatus)} onOpenChange={(open) => { if (!open && !busy && !actionLock.current) setPendingStatus(null); }}>
        <AlertDialogContent className="order-workspace-confirm">
          <AlertDialogHeader><AlertDialogTitle>Revisar cambio de estado</AlertDialogTitle>
            <AlertDialogDescription className="order-workspace-confirm-description">Organización {tenantSlug}, pedido {id}. Estado actual: {nombreDelEstado(order.status)}. Nuevo estado: {pendingStatus ? nombreDelEstado(pendingStatus) : ''}.</AlertDialogDescription>
          </AlertDialogHeader>
          <p className="text-sm">{pendingStatus === 'cancelled' ? 'Cancelar este pedido no confirma una devolución del pago.' : pendingStatus === 'delivered' ? 'Marcá entregado sólo si la entrega ocurrió. Esto no confirma ni cobra el pago.' : 'El cambio modifica el estado operativo. Esta confirmación no acredita un pago ni la entrega de notificaciones.'}</p>
          <AlertDialogFooter><Button variant="outline" onClick={() => setPendingStatus(null)} disabled={busy}>Volver sin cambiar</Button><Button onClick={() => void confirmStatusChange()} disabled={writesBlocked}>{busy ? 'Confirmando…' : 'Confirmar cambio de estado'}</Button></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
