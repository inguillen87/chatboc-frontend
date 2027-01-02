import { useId, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { enterpriseService } from '@/services/enterpriseService';
import { ApiError } from '@/utils/api';
import { getEnterpriseErrorMessage } from '@/utils/enterpriseErrors';
import { toast } from 'sonner';
import { resolveDraftCounts, validateOrderDraftFile, ORDER_DRAFT_ALLOWED_EXTENSIONS } from '@/utils/enterpriseAi';
import { ZonaDesplazable } from '@/components/ui/zona-desplazable';

interface Props {
  tenantId: number;
  tenantSlug?: string;
  scope: string;
}

interface DraftItem {
  name: string;
  match_status: string;
  quantity: number;
}

const ORDER_DRAFT_MANUAL_REVIEW_MESSAGE = 'No pudimos leer los productos de este archivo. Cargá el pedido a mano o probá con una foto más nítida.';
const ORDER_DRAFT_MANUAL_REVIEW_STATES = new Set(['manual_review', 'legacy', 'failed', 'ai_unavailable']);

const ESTADO: Record<string, string> = { matched: 'Está', exact: 'Está', found: 'Está', unmatched: 'No está', not_found: 'No está' };

const normalizeDraftSignal = (value: unknown) => String(value ?? '').trim().toLowerCase();

const hasDraftErrorValue = (value: unknown) => {
  if (Array.isArray(value)) return value.length > 0;
  return Boolean(value);
};

const resolveUsableDraftItems = (response: any): DraftItem[] => {
  if (!Array.isArray(response?.draft_items)) return [];

  return response.draft_items
    .map((row: any): DraftItem | null => {
      const rawName =
        row?.name ?? row?.nombre ?? row?.item ?? row?.descripcion ?? row?.description ?? row?.source_name ?? row?.product_name;
      const name = String(rawName ?? '').trim();
      if (!name) return null;

      const quantity = Number(row?.quantity ?? row?.qty ?? 1);
      return {
        name,
        match_status: String(row?.match_status ?? 'unknown'),
        quantity: Number.isFinite(quantity) ? quantity : 1,
      };
    })
    .filter((item): item is DraftItem => item !== null);
};

const responseRequiresManualReview = (response: any) => {
  const crmState = normalizeDraftSignal(response?.crm_state);
  const status = normalizeDraftSignal(response?.status);
  const providerStatus = normalizeDraftSignal(response?.provider_status ?? response?.source?.provider_status);

  return (
    ORDER_DRAFT_MANUAL_REVIEW_STATES.has(crmState) ||
    ORDER_DRAFT_MANUAL_REVIEW_STATES.has(status) ||
    providerStatus === 'failed' ||
    hasDraftErrorValue(response?.row_errors) ||
    hasDraftErrorValue(response?.error)
  );
};

const asManualReviewDraftResponse = (response: any) => ({
  ...(response ?? {}),
  crm_state: 'manual_review',
  status: 'manual_review',
  matched_count: 0,
  unmatched_count: 0,
  draft_items: [],
});

const EnterpriseAIPanel = ({ tenantId, tenantSlug, scope }: Props) => {
  const ids = useId();
  const [recommendations, setRecommendations] = useState<any[]>([]);
  const [loadingRecommendations, setLoadingRecommendations] = useState(false);
  const [recommendationsError, setRecommendationsError] = useState<string | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [draftResponse, setDraftResponse] = useState<any | null>(null);
  const [draftItems, setDraftItems] = useState<DraftItem[]>([]);
  const [draftError, setDraftError] = useState<string | null>(null);

  const { matched: resolvedMatchedCount, unmatched: resolvedUnmatchedCount } = useMemo(
    () => resolveDraftCounts(draftItems, draftResponse?.matched_count, draftResponse?.unmatched_count),
    [draftItems, draftResponse],
  );
  const draftRequiresManualReview = draftResponse?.crm_state === 'manual_review';

  const handleLoadRecommendations = async () => {
    if (!tenantId) return;
    setLoadingRecommendations(true);
    setRecommendationsError(null);
    try {
      const response = await enterpriseService.getProductRecommendations(
        { tenant_id: tenantId, limit: 8, scope },
        tenantSlug,
      );
      const rows = response?.items || response?.recommendations || [];
      const nextRows = Array.isArray(rows) ? rows : [];
      setRecommendations(nextRows);
      if (nextRows.length === 0) {
        toast.info('Todavía no hay movimiento suficiente para recomendar productos.');
      } else {
        toast.success('Lista armada.');
      }
    } catch (err) {
      const status = err instanceof ApiError ? err.status : undefined;
      setRecommendationsError(getEnterpriseErrorMessage(status, 'load_recommendations'));
    } finally {
      setLoadingRecommendations(false);
    }
  };

  const handleFileSelection = (selectedFile: File | null) => {
    setDraftError(null);
    setDraftResponse(null);
    setDraftItems([]);

    const validation = validateOrderDraftFile(selectedFile);
    if (!validation.valid) {
      setFile(null);
      if (validation.message) setDraftError(validation.message);
      return;
    }

    setFile(selectedFile);
  };

  const handleUpload = async () => {
    if (!tenantId || !file) return;
    setUploading(true);
    setDraftError(null);
    try {
      const response = await enterpriseService.uploadOrderDraftFromDocument(tenantId, file, tenantSlug);
      const rows = resolveUsableDraftItems(response);

      if (rows.length === 0 || responseRequiresManualReview(response)) {
        setDraftResponse(asManualReviewDraftResponse(response));
        setDraftItems([]);
        return;
      }

      setDraftResponse(response);
      setDraftItems(rows);
      toast.success('Listo: revisá los productos.');
    } catch (err) {
      const status = err instanceof ApiError ? err.status : undefined;
      setDraftError(getEnterpriseErrorMessage(status, 'upload_order_draft'));
    } finally {
      setUploading(false);
    }
  };

  const handleDraftItemChange = (index: number, field: keyof DraftItem, value: string) => {
    setDraftItems((current) =>
      current.map((item, currentIndex) => {
        if (currentIndex !== index) return item;
        if (field === 'quantity') {
          return { ...item, quantity: Number(value || 0) };
        }
        return { ...item, [field]: value };
      }),
    );
  };

  const downloadDraft = () => {
    const celda = (valor: string | number) => `"${String(valor).replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;
    const filas = [['Producto', 'Cantidad', 'En tu catálogo'], ...draftItems.map((item) => [item.name, item.quantity, ESTADO[item.match_status] ?? 'Revisar'])];
    const url = URL.createObjectURL(new Blob([`\uFEFF${filas.map((fila) => fila.map(celda).join(';')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pedido.csv';
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Planilla descargada.');
  };

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1.5fr)_minmax(17rem,1fr)]">
      <section aria-labelledby={`${ids}-doc`} className="rounded-2xl border border-border/70 bg-card p-4 shadow-[var(--sombra-plana)]">
        <h2 id={`${ids}-doc`} className="text-base font-semibold text-foreground">Pasar un pedido en papel o PDF a una lista</h2>
        <p className="mb-3 text-sm text-muted-foreground">Subí la foto o el archivo: la IA lee los productos y los busca en tu catálogo. Vos revisás antes de usarlo.</p>
        <div className="flex flex-wrap items-center gap-2">
          <Input type="file" aria-label="Archivo del pedido" accept={ORDER_DRAFT_ALLOWED_EXTENSIONS.join(',')} onChange={(event) => handleFileSelection(event.target.files?.[0] ?? null)} className="h-11 min-w-0 flex-1 basis-56 py-2" />
          <Button onClick={handleUpload} disabled={!file || uploading || !tenantId} className="min-h-11">{uploading ? 'Leyendo…' : 'Leer el pedido'}</Button>
        </div>
        {draftError ? <p role="alert" className="mt-3 text-sm text-destructive">{draftError} {file ? <Button variant="link" className="h-auto p-0" onClick={handleUpload} disabled={uploading}>Probar de nuevo</Button> : null}</p> : null}
        {draftRequiresManualReview ? <p role="status" className="mt-3 rounded-xl bg-muted/50 px-3 py-2 text-sm text-foreground">{ORDER_DRAFT_MANUAL_REVIEW_MESSAGE}</p> : null}
        {draftItems.length ? (
          <div className="mt-4">
            <p role="status" className="mb-2 text-sm text-foreground"><strong className="tabular-nums">{resolvedMatchedCount}</strong> en tu catálogo, <strong className="tabular-nums">{resolvedUnmatchedCount}</strong> para revisar.</p>
            <ZonaDesplazable nombre="Productos leídos" className="max-h-64 overflow-auto rounded-xl border border-border/70">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-muted text-xs"><tr><th scope="col" className="px-3 py-2 font-semibold">Producto</th><th scope="col" className="w-24 px-3 py-2 font-semibold">Cantidad</th><th scope="col" className="px-3 py-2 font-semibold">En tu catálogo</th></tr></thead>
                <tbody>{draftItems.map((row, idx) => (
                  <tr key={idx} className="border-t border-border/60">
                    <td className="px-2 py-1.5"><Input aria-label={`Producto del renglón ${idx + 1}`} value={row.name} onChange={(event) => handleDraftItemChange(idx, 'name', event.target.value)} className="h-9" /></td>
                    <td className="px-2 py-1.5"><Input aria-label={`Cantidad del renglón ${idx + 1}`} type="number" min={0} value={row.quantity} onChange={(event) => handleDraftItemChange(idx, 'quantity', event.target.value)} className="h-9 tabular-nums" /></td>
                    <td className="px-3 py-1.5 text-muted-foreground">{ESTADO[row.match_status] ?? 'Revisar'}</td>
                  </tr>
                ))}</tbody>
              </table>
            </ZonaDesplazable>
            <Button variant="outline" className="mt-3 min-h-11 sm:min-h-10" onClick={downloadDraft}>Descargar planilla</Button>
          </div>
        ) : null}
      </section>

      <section aria-labelledby={`${ids}-rec`} className="rounded-2xl border border-border/70 bg-card p-4 shadow-[var(--sombra-plana)]">
        <h2 id={`${ids}-rec`} className="text-base font-semibold text-foreground">Qué productos conviene mostrar</h2>
        <p className="mb-3 text-sm text-muted-foreground">Una lista corta armada con tu catálogo y lo que se viene pidiendo.</p>
        {recommendations.length ? <ol className="mb-3 space-y-1 text-sm">{recommendations.map((item, idx) => <li key={item.id ?? idx} className="rounded-lg bg-muted/40 px-3 py-2 text-foreground">{item.nombre ?? item.name ?? item.product_name ?? `Producto ${idx + 1}`}</li>)}</ol> : null}
        {recommendationsError ? <p role="alert" className="mb-3 text-sm text-destructive">{recommendationsError}</p> : null}
        <Button variant={recommendations.length ? 'outline' : 'default'} className="min-h-11" onClick={handleLoadRecommendations} disabled={loadingRecommendations || !tenantId}>{loadingRecommendations ? 'Buscando…' : recommendationsError ? 'Probar de nuevo' : recommendations.length ? 'Actualizar' : 'Armar la lista'}</Button>
      </section>
    </div>
  );
};

export default EnterpriseAIPanel;
