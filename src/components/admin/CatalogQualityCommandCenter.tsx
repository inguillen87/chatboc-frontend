import React, { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  ImageOff,
  Package,
  Pencil,
  RefreshCw,
  Save,
} from "lucide-react";

import {
  getCatalogQualityV2,
  patchCatalogItemV2,
  type CatalogItemPatchPayload,
  type CatalogQualityQueueItem,
  type CatalogQualityV2,
} from "@/api/v2/saas";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { displayMarketPrice } from '@/utils/currency';
import Campo from '@/components/ui/campo';
import { ListasCortas, useListaCorta } from '@/components/ui/lista-corta';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { useTenant } from '@/context/TenantContext';
import { useUser } from '@/hooks/useUser';
import { buildVerifiedSessionScopeKey } from '@/components/access/SessionAuthorityContext';
import { captureChatbocSessionRevision, isChatbocSessionRevisionCurrent, subscribeChatbocSessionRevision } from '@/utils/chatbocSessionRevision';

type AnyRecord = Record<string, unknown>;

const asRecord = (value: unknown): AnyRecord =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value) ? (value as AnyRecord) : {};

const asString = (value: unknown): string => {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
};

const asNumber = (value: unknown): number | null => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

const first = (record: AnyRecord | undefined, keys: string[]) => {
  if (!record) return undefined;
  for (const key of keys) {
    if (record[key] !== undefined && record[key] !== null) return record[key];
  }
  return undefined;
};

const formatNumber = (value: unknown) => {
  const numeric = asNumber(value);
  return numeric === null ? "--" : numeric.toLocaleString("es-AR");
};

const formatPercent = (value: unknown) => {
  const numeric = asNumber(value);
  return numeric === null ? "--" : `${Math.round(numeric)}%`;
};

const labelize = (value: string) => value.replace(/_/g, " ");

// The server names each queue with its internal key. These are the words a shop owner reads; an unknown key still
// shows, with its underscores as spaces, so a new queue is never hidden.
const QUEUE_LABELS: Record<string, string> = {
  missing_images: "Sin imagen",
  missing_price: "Sin precio",
  missing_stock: "Sin stock cargado",
  missing_description: "Sin descripción",
  unavailable: "No disponibles",
  stock_unknown: "Stock sin cargar",
  low_stock: "Poco stock",
  out_of_stock: "Agotados",
};
export const queueLabel = (queue: string) => QUEUE_LABELS[queue] ?? labelize(queue);

const parseLines = (value: string) =>
  value
    .split(/\n|,/)
    .map((item) => item.trim())
    .filter(Boolean);

const galleryToText = (value: unknown) => {
  if (Array.isArray(value)) return value.map(asString).filter(Boolean).join("\n");
  return asString(value);
};

const Metric = ({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: React.ReactNode;
  icon: React.ElementType;
}) => (
  <div className="flex items-center gap-3 rounded-xl border border-border/60 bg-background/80 p-3">
    <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary min-[420px]:inline-flex">
      <Icon className="h-4 w-4" aria-hidden="true" />
    </div>
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-lg font-semibold tabular-nums">{value}</p>
    </div>
  </div>
);

const Cola = ({ items, clave, elegido, bloqueado, onEditar }: {
  items: CatalogQualityQueueItem[]; clave: string; elegido?: CatalogQualityQueueItem['id']; bloqueado: boolean; onEditar: (item: CatalogQualityQueueItem) => void;
}) => {
  const [visibles, boton] = useListaCorta(items, 6, 'productos');
  return (
    <>
      <ul className="divide-y">
        {visibles.map((item) => (
          <li key={`${clave}_${item.id}`} className={`flex items-center gap-3 px-3 py-2.5 text-sm transition-colors sm:px-4 ${item.id === elegido ? 'bg-primary/5' : 'hover:bg-muted/40'}`}>
            <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-muted/30">
              {item.image_url ? (
                <img src={item.image_url} alt={item.name} loading="lazy" className="h-full w-full object-cover" />
              ) : (
                <ImageOff className="h-4 w-4 text-muted-foreground" aria-label="Sin imagen" role="img" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 font-semibold leading-snug">{item.name}</p>
              <p className="truncate text-xs text-muted-foreground">
                {[displayMarketPrice(asString(item.price), null) ?? 'Sin precio', item.category, item.sku, item.status].filter(Boolean).join(', ')}
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" className="min-h-11 shrink-0 sm:min-h-9" disabled={bloqueado} onClick={() => onEditar(item)}>
              <Pencil className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Editar
            </Button>
          </li>
        ))}
      </ul>
      {boton ? <div className="px-3 pb-3 sm:px-4">{boton}</div> : null}
    </>
  );
};

const Pill = ({
  children,
  tone = "outline",
}: {
  children: React.ReactNode;
  tone?: "outline" | "secondary";
}) => (
  <span
    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
      tone === "secondary" ? "border-transparent bg-secondary text-secondary-foreground" : "border-border bg-background"
    }`}
  >
    {children}
  </span>
);

interface CatalogQualityCommandCenterProps {
  tenantSlug?: string | null;
  marketplace?: AnyRecord;
}

// Draft ownership follows normalized token membership, as CapabilitiesContext
// does. This does not grant capabilities or expand aliases for authorization.
const catalogAccessMembership = (...sources: unknown[]): string[] => Array.from(new Set(
  sources.flatMap(source => Array.isArray(source) ? source.flatMap(value => {
    const token = typeof value === 'string' ? value.trim().toLowerCase() : '';
    return token ? [token] : [];
  }) : []),
)).sort();

export default function CatalogQualityCommandCenter({
  tenantSlug,
  marketplace,
}: CatalogQualityCommandCenterProps) {
  const { user, loading, hasVerifiedSession, organizationProfileVerified } = useUser();
  const { currentSlug, tenant, isLoadingTenant, tenantError } = useTenant();
  const revision = useSyncExternalStore(subscribeChatbocSessionRevision, captureChatbocSessionRevision, captureChatbocSessionRevision);
  const slug = tenantSlug?.trim() || '';
  const publicIdentity = tenant?.slug === slug && tenant.publishedIdentity?.tenantSlug === slug ? tenant.publishedIdentity : null;
  const expectedTenantId = publicIdentity?.tenantId;
  const publicScopePending = currentSlug === slug && (isLoadingTenant || Boolean(tenantError) || tenant?.slug !== slug);
  const verifiedScope = !loading && organizationProfileVerified && !publicScopePending
    ? buildVerifiedSessionScopeKey({ hasVerifiedSession, tenantSlug: slug, user }) : null;
  const scopeKey = verifiedScope ? JSON.stringify([verifiedScope, revision, expectedTenantId,
    user?.rol, user?.role, catalogAccessMembership(user?.permissions, user?.capabilities, user?.scopes)]) : null;
  if (!scopeKey) return <Card className="border-border/60"><CardContent className="p-4 text-sm text-muted-foreground">
    Esperando la sesión y la organización verificadas para consultar el catálogo.
  </CardContent></Card>;
  // Remounting retires the entire editor, including A→B→A and same-slug
  // identity changes. A draft must never be adopted by another authority.
  return <ScopedCatalogQualityCommandCenter key={scopeKey} tenantSlug={slug} marketplace={marketplace}
    revision={revision} expectedTenantId={expectedTenantId} />;
}

function ScopedCatalogQualityCommandCenter({ tenantSlug, marketplace, revision, expectedTenantId }:
  CatalogQualityCommandCenterProps & { tenantSlug: string; revision: number; expectedTenantId?: number }) {
  const lifecycle = useRef(0);
  const mounted = useRef(false);
  const readVersion = useRef(0);
  const confirmedTenantId = useRef(expectedTenantId);
  const saveInFlight = useRef(false);
  const editor = useRef<HTMLDivElement>(null);
  const quieto = useMovimientoReducido();
  useLayoutEffect(() => {
    mounted.current = true;
    lifecycle.current += 1;
    return () => { mounted.current = false; lifecycle.current += 1; readVersion.current += 1; saveInFlight.current = false; };
  }, []);
  const isOwned = (generation: number) => mounted.current && lifecycle.current === generation && isChatbocSessionRevisionCurrent(revision);
  const [quality, setQuality] = useState<CatalogQualityV2 | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeQueue, setActiveQueue] = useState("");
  const [selectedItem, setSelectedItem] = useState<CatalogQualityQueueItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [form, setForm] = useState({
    imagen_url: "",
    gallery_urls: "",
    precio: "",
    cantidad: "",
    descripcion_corta: "",
    promocion_info: "",
    external_url: "",
    checkout_type: "",
  });

  const loadQuality = async () => {
    if (!mounted.current || saveInFlight.current || !isChatbocSessionRevisionCurrent(revision)) return;
    const generation = lifecycle.current, request = ++readVersion.current;
    const isCurrent = () => isOwned(generation) && readVersion.current === request;
    setLoading(true);
    setError(null);
    try {
      const response = await getCatalogQualityV2(tenantSlug, { isCurrent, expectedTenantId: confirmedTenantId.current });
      if (!isCurrent()) return;
      confirmedTenantId.current = response.tenant!.id;
      setQuality(response);
    } catch {
      if (!isCurrent()) return;
      setError('No pudimos confirmar el catálogo de esta organización. Usá Actualizar para volver a consultar.');
      setQuality(null);
    } finally {
      if (isCurrent()) setLoading(false);
    }
  };

  useEffect(() => {
    loadQuality();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantSlug]);

  const summary = quality?.summary ?? {};
  const queueTabs = useMemo(() => {
    const contractTabs = Array.isArray(quality?.frontend_contract.queue_tabs)
      ? quality?.frontend_contract.queue_tabs.map(asString).filter(Boolean)
      : [];
    const queueKeys = Object.keys(quality?.queues ?? {});
    return contractTabs.length ? contractTabs : queueKeys;
  }, [quality]);

  useEffect(() => {
    if (!activeQueue && queueTabs.length) setActiveQueue(queueTabs[0]);
  }, [activeQueue, queueTabs]);

  useEffect(() => {
    if (!selectedItem) return;
    const raw = selectedItem.raw;
    setSaveMessage(null);
    setForm({
      imagen_url: selectedItem.image_url || "",
      gallery_urls: galleryToText(first(raw, ["gallery_urls", "imagenes", "images", "image_urls"])),
      precio: asString(first(raw, ["precio", "price"])),
      cantidad: asString(first(raw, ["cantidad", "stock", "available_stock"])),
      descripcion_corta: asString(first(raw, ["descripcion_corta", "short_description", "description"])),
      promocion_info: asString(first(raw, ["promocion_info", "promotion", "promo"])),
      external_url: asString(first(raw, ["external_url", "url", "link"])),
      checkout_type: asString(first(raw, ["checkout_type"])),
    });
  }, [selectedItem]);

  // On a phone the editor sits under the list: bring it into view, or «Editar» seems to do nothing.
  const irAlEditor = () => window.setTimeout(() => {
    editor.current?.focus({ preventScroll: true });
    editor.current?.scrollIntoView?.({ block: 'nearest', behavior: quieto ? 'auto' : 'smooth' });
  }, 0);
  const activeItems = quality?.queues[activeQueue] ?? [];
  const imports = quality?.imports;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedItem || !quality?.tenant || loading || saveInFlight.current || !isOwned(lifecycle.current)) return;
    const generation = lifecycle.current;
    const isCurrent = () => isOwned(generation);
    const payload: CatalogItemPatchPayload = {
      imagen_url: form.imagen_url.trim() || undefined,
      gallery_urls: parseLines(form.gallery_urls),
      precio: form.precio.trim() || undefined,
      cantidad: form.cantidad.trim() || undefined,
      descripcion_corta: form.descripcion_corta.trim() || undefined,
      promocion_info: form.promocion_info.trim() || undefined,
      external_url: form.external_url.trim() || undefined,
      checkout_type: form.checkout_type.trim() || undefined,
    };
    if (!payload.gallery_urls?.length) delete payload.gallery_urls;
    saveInFlight.current = true;
    setSaving(true);
    setSaveMessage(null);
    try {
      await patchCatalogItemV2(tenantSlug, selectedItem.item_id ?? selectedItem.id, payload,
        { isCurrent, expectedTenantId: quality.tenant.id });
      if (!isCurrent()) return;
      setSaveMessage("Cambio aplicado. Refrescando cola...");
      saveInFlight.current = false;
      await loadQuality();
    } catch (err) {
      if (!isCurrent()) return;
      setSaveMessage('No pudimos confirmar el guardado. Conservamos el borrador; revisá el catálogo o reintentá explícitamente.');
    } finally {
      if (isCurrent()) { saveInFlight.current = false; setSaving(false); }
    }
  };

  return (
    <Card className="border-border/60">
      <CardHeader className="gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <CardTitle className="text-base">Catálogo listo para vender</CardTitle>
          <CardDescription>
            Revisá los productos importados, completá imágenes, precios y stock, y publicá fichas completas.
          </CardDescription>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={loadQuality} disabled={loading || saving}>
          <RefreshCw className="mr-2 h-4 w-4" />
          Actualizar
        </Button>
      </CardHeader>
      <CardContent className="space-y-5">
        {error ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:bg-amber-500/10 dark:border-amber-400/30 dark:text-amber-200">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4" />
              {error}
            </div>
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
          <Metric label="Listos" value={formatPercent(first(summary, ["ready_rate"]))} icon={CheckCircle2} />
          <Metric label="Productos" value={formatNumber(first(summary, ["products", "total"]))} icon={Package} />
          <Metric label="Sin imagen" value={formatNumber(first(summary, ["missing_images", "products_without_image"]))} icon={ImageOff} />
          <Metric label="Importación" value={asString(first(summary, ["bulk_import_status"])) || "--"} icon={Database} />
        </div>

        <div className="flex flex-wrap gap-2">
          {queueTabs.map((queue) => {
            const selected = activeQueue === queue;
            const count = quality?.queues[queue]?.length ?? 0;
            return (
              <button
                key={queue}
                type="button"
                onClick={() => {
                  setActiveQueue(queue);
                  setSelectedItem(null);
                }}
                aria-pressed={selected}
                className={`min-h-9 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                  selected ? "border-primary bg-primary text-primary-foreground" : "border-border/70 hover:bg-muted"
                }`}
              >
                {queueLabel(queue)} · {count}
              </button>
            );
          })}
          {!queueTabs.length && !loading ? (
            <Pill>Sin colas publicadas</Pill>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="rounded-2xl border border-border/60">
            <ListasCortas value>
              <Cola
                items={activeItems}
                clave={activeQueue}
                elegido={selectedItem?.id}
                bloqueado={loading || saving}
                onEditar={(item) => {
                  if (!isOwned(lifecycle.current) || saveInFlight.current) return;
                  setSelectedItem(item);
                  irAlEditor();
                }}
              />
            </ListasCortas>
            <div>
              {!activeItems.length ? (
                <div className="px-4 py-8 text-sm text-muted-foreground">
                  {loading ? "Cargando cola..." : "No hay productos en esta cola."}
                </div>
              ) : null}
            </div>
          </div>

          <div ref={editor} tabIndex={-1} className="scroll-mt-36 rounded-2xl border border-border/60 p-4">
            <h3 className="font-semibold">Editor del producto</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Completá imagen principal, galería, precio, stock, descripción, promoción y enlaces de compra.
            </p>
            {selectedItem ? (
              <form className="mt-4 space-y-3" onSubmit={handleSubmit}>
                <fieldset disabled={saving || loading || !quality} className="space-y-3">
                <Campo etiqueta="Dirección de la foto principal"><Input
                  value={form.imagen_url}
                  onChange={(event) => setForm((prev) => ({ ...prev, imagen_url: event.target.value }))}
                  placeholder="URL de imagen principal"
                /></Campo>
                <Campo etiqueta="Más fotos (una dirección por línea)"><Textarea
                  value={form.gallery_urls}
                  onChange={(event) => setForm((prev) => ({ ...prev, gallery_urls: event.target.value }))}
                  placeholder="Una imagen de galería por línea"
                  className="min-h-[92px]"
                /></Campo>
                <div className="grid grid-cols-2 gap-2">
                  <Campo etiqueta="Precio"><Input
                    value={form.precio}
                    onChange={(event) => setForm((prev) => ({ ...prev, precio: event.target.value }))}
                    placeholder="Precio"
                  /></Campo>
                  <Campo etiqueta="Stock"><Input
                    value={form.cantidad}
                    onChange={(event) => setForm((prev) => ({ ...prev, cantidad: event.target.value }))}
                    placeholder="Stock"
                  /></Campo>
                </div>
                <Campo etiqueta="Descripción corta"><Input
                  value={form.descripcion_corta}
                  onChange={(event) => setForm((prev) => ({ ...prev, descripcion_corta: event.target.value }))}
                  placeholder="Descripción corta"
                /></Campo>
                <Campo etiqueta="Promoción"><Input
                  value={form.promocion_info}
                  onChange={(event) => setForm((prev) => ({ ...prev, promocion_info: event.target.value }))}
                  placeholder="Promoción"
                /></Campo>
                <Campo etiqueta="Enlace de compra externo"><Input
                  value={form.external_url}
                  onChange={(event) => setForm((prev) => ({ ...prev, external_url: event.target.value }))}
                  placeholder="Link externo"
                /></Campo>
                <Campo etiqueta="Forma de compra"><Input
                  value={form.checkout_type}
                  onChange={(event) => setForm((prev) => ({ ...prev, checkout_type: event.target.value }))}
                  placeholder="Tipo de checkout"
                /></Campo>
                <Button type="submit" className="w-full" disabled={saving || loading || !quality}>
                  <Save className="mr-2 h-4 w-4" />
                  {saving ? "Guardando..." : saveMessage?.startsWith('No pudimos confirmar') ? 'Reintentar guardado' : "Guardar"}
                </Button>
                </fieldset>
                {saveMessage ? <p className="text-xs text-muted-foreground">{saveMessage}</p> : null}
              </form>
            ) : (
              <div className="mt-4 rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
                Seleccioná un producto de la cola para editarlo.
              </div>
            )}
          </div>
        </div>

        <details>
          <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold">Qué archivos se pueden importar</summary>
        <div className="mt-2 grid grid-cols-1 gap-3 lg:grid-cols-2">
          <div className="rounded-2xl border border-border/60 p-4">
            <div className="font-semibold">Importador de catálogo</div>
            <p className="mt-1 text-xs text-muted-foreground">
              Archivos aceptados por la organización para convertir listas y documentos en productos editables.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {(imports?.accepted_file_types ?? []).map((item) => (
                <Pill key={item}>
                  {item}
                </Pill>
              ))}
            </div>
          </div>
          <div className="rounded-2xl border border-border/60 p-4">
            <div className="font-semibold">Columnas de imagen</div>
            <div className="mt-3 flex flex-wrap gap-2">
              {(imports?.image_columns ?? []).map((item) => (
                <Pill key={item} tone="secondary">
                  {item}
                </Pill>
              ))}
              {!imports?.image_columns?.length ? (
                <span className="text-sm text-muted-foreground">Aún no se publicaron columnas de imagen para este catálogo.</span>
              ) : null}
            </div>
          </div>
        </div>
        </details>
      </CardContent>
    </Card>
  );
}
