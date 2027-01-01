import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTenant } from '@/context/TenantContext';
import { apiClient } from '@/api/client';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import {
  Boxes,
  Check,
  CheckCircle2,
  Edit2,
  ExternalLink,
  ArrowRight,
  ListChecks,
  RefreshCw,
  Wallet,
  Gauge,
  ImageOff,
  Loader2,
  PackageCheck,
  PackageX,
  Percent,
  Search,
  Sparkles,
  Tags,
  UploadCloud,
  AlertTriangle,
  X,
  TicketCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { useUser } from '@/hooks/useUser';
import { CatalogPromotion, MarketplaceReadiness } from '@/types/catalog';
import { Progress } from '@/components/ui/progress';
import CatalogQualityCommandCenter from '@/components/admin/CatalogQualityCommandCenter';
import CatalogUploadWizard from '@/components/admin/catalog/CatalogUploadWizard';
import CatalogTemplatesDialog from '@/components/admin/catalog/CatalogTemplatesDialog';
import PaymentLinksDialog from '@/components/admin/catalog/PaymentLinksDialog';
import WhatsAppStoreSetupDialog from '@/components/admin/catalog/WhatsAppStoreSetupDialog';
import ProductImageManager from '@/components/admin/catalog/ProductImageManager';
import {
  getProductGalleryUrls,
  getProductImageAlt,
  getProductImageStatus,
  getProductPrimaryImage,
} from '@/utils/marketImages';
import Campo from '@/components/ui/campo';
import { contiene } from '@/utils/buscar';
import { SolapasPanel, idSolapa } from '@/components/ui/solapas-panel';

type CatalogManagementPageProps = {
  tenantSlugOverride?: string | null;
  embedded?: boolean;
};

const toRecord = (value: unknown): Record<string, any> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, any>) : {};

const firstDefined = (record: Record<string, any>, keys: string[]) => {
  for (const key of keys) {
    if (record[key] !== undefined && record[key] !== null) return record[key];
  }
  return undefined;
};

const toFiniteMetric = (value: unknown): number | null => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

const normalizeCatalogRow = (row: unknown) => {
  const record = toRecord(row);
  const cells = toRecord(record.cells);
  return { ...cells, ...record };
};

const normalizeAdminCatalogItems = (catalog: any): any[] => {
  const directItems = Array.isArray(catalog?.items) ? catalog.items : [];
  if (directItems.length > 0) return directItems.map(normalizeCatalogRow);
  const rows = Array.isArray(catalog?.rows) ? catalog.rows : [];
  return rows.map(normalizeCatalogRow);
};

const getCatalogItemId = (product: any) =>
  firstDefined(toRecord(product), ['catalogo_item_id', 'catalog_item_id', 'item_id', 'product_id', 'id']);

const getCatalogPrice = (product: any): number | null => {
  const record = toRecord(product);
  for (const key of ['price_numeric', 'price', 'precio', 'precio_unitario', 'amount']) {
    const price = toFiniteMetric(record[key]);
    if (price !== null) return price;
  }
  return null;
};

const getCatalogStock = (product: any) =>
  firstDefined(toRecord(product), [
    'stock_quantity',
    'stock',
    'stock_disponible',
    'cantidad',
    'inventory',
    'inventario',
    'available_quantity',
  ]);

const getCatalogStockStatus = (product: any) =>
  firstDefined(toRecord(product), ['stock_status', 'availability_status', 'available_to_sell']);

const getCatalogCategory = (product: any) =>
  firstDefined(toRecord(product), ['category', 'categoria']) || 'General';

const formatCurrency = (product: any) => {
  const record = toRecord(product);
  // Redemptions are priced in points and donations have no price: say so.
  const points = toFiniteMetric(record.precio_puntos ?? record.points_price ?? record.points);
  const modality = String(record.modalidad ?? record.modality ?? '').trim().toLowerCase();
  if (points !== null && points > 0) return `${points.toLocaleString('es-AR')} pts`;
  if (modality === 'donacion' || modality === 'donación') return 'Donación';
  const price = getCatalogPrice(product);
  if (price === null) {
    const text = String(record.precio_texto ?? record.price_text ?? '').trim();
    return text && !/^\d/.test(text) ? text : 'Sin precio informado';
  }

  const requestedCurrency = String(product.currency || product.moneda || 'ARS').trim().toUpperCase();
  const currency = /^[A-Z]{3}$/.test(requestedCurrency) ? requestedCurrency : 'ARS';
  try {
    return new Intl.NumberFormat('es-AR', { style: 'currency', currency, minimumFractionDigits: Number.isInteger(price) ? 0 : 2 }).format(price);
  } catch {
    return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(price);
  }
};

/** What still keeps a product from selling well. Each one is a filter the seller can tap. */
type Pendiente = 'sin_imagen' | 'sin_precio' | 'stock_bajo' | 'sin_validar';
const PENDIENTES: Record<Pendiente, string> = {
  sin_imagen: 'sin imagen', sin_precio: 'sin precio', stock_bajo: 'con stock bajo', sin_validar: 'con stock sin validar',
};
type Parte = 'productos' | 'promociones' | 'mejorar' | 'cobros';

/** Where each readiness notice is solved, so nobody has to look for it. */
const SALIDAS: Record<string, { texto: string; parte?: Parte; pendiente?: Pendiente }> = {
  checkout_not_configured: { texto: 'Conectar cobros', parte: 'cobros' },
  missing_images: { texto: 'Ver esos productos', pendiente: 'sin_imagen' },
  missing_prices: { texto: 'Ver esos productos', pendiente: 'sin_precio' },
  low_stock: { texto: 'Ver esos productos', pendiente: 'stock_bajo' },
  no_promotions: { texto: 'Crear una promoción', parte: 'promociones' },
};

const POR_TANDA = 10;

type PromotionScope = 'cart' | 'category' | 'product';

type PromotionDraft = {
  name: string;
  description: string;
  value: string;
  fixedAmount: string;
  minCart: string;
  scope: PromotionScope;
  category: string;
  productId: string;
};

const emptyPromotionDraft: PromotionDraft = {
  name: '',
  description: '',
  value: '10',
  fixedAmount: '',
  minCart: '',
  scope: 'cart',
  category: 'all',
  productId: 'none',
};

const CatalogManagementPage = ({ tenantSlugOverride, embedded = false }: CatalogManagementPageProps) => {
  const { currentSlug, tenant } = useTenant();
  const { user } = useUser();
  const [products, setProducts] = useState<any[]>([]);
  const [catalogContract, setCatalogContract] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [catalogSnapshotLoaded, setCatalogSnapshotLoaded] = useState(false);
  const [catalogSnapshotTenant, setCatalogSnapshotTenant] = useState<string | null>(null);
  const [catalogDetailsLoaded, setCatalogDetailsLoaded] = useState(false);
  const [catalogDetailUnavailable, setCatalogDetailUnavailable] = useState(false);
  const [catalogLoadError, setCatalogLoadError] = useState<string | null>(null);
  const [catalogStale, setCatalogStale] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState('all');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | number | null>(null);
  const [editPrice, setEditPrice] = useState('');
  const [editStock, setEditStock] = useState('');
  const [updatingId, setUpdatingId] = useState<string | number | null>(null);
  const [varietalFilter, setVarietalFilter] = useState('all');
  const [pendiente, setPendiente] = useState<Pendiente | null>(null);
  const [parte, setParte] = useState<Parte>('productos');
  const [cuantos, setCuantos] = useState(POR_TANDA);
  const panelId = `${useId()}-catalogo`;
  const [promotions, setPromotions] = useState<CatalogPromotion[]>([]);
  const [promotionDraft, setPromotionDraft] = useState<PromotionDraft>(emptyPromotionDraft);
  const [creatingPromotion, setCreatingPromotion] = useState(false);
  const [togglingPromotionId, setTogglingPromotionId] = useState<string | null>(null);
  const catalogRequestSequence = useRef(0);

  const effectiveTenantSlug = tenantSlugOverride || currentSlug;

  const isWinery = useMemo(
    () => tenant?.rubro_slug === 'bodega' || user?.rubro === 'bodega' || effectiveTenantSlug?.includes('bodega'),
    [tenant, user, effectiveTenantSlug],
  );

  const loadProducts = async () => {
    const requestSequence = ++catalogRequestSequence.current;
    const hadConfirmedSnapshot =
      catalogSnapshotLoaded && Boolean(effectiveTenantSlug) && catalogSnapshotTenant === effectiveTenantSlug;
    setLoading(true);
    setCatalogLoadError(null);
    if (!hadConfirmedSnapshot) {
      setCatalogContract(null);
      setProducts([]);
      setPromotions([]);
      setCatalogSnapshotLoaded(false);
      setCatalogSnapshotTenant(null);
      setCatalogDetailsLoaded(false);
      setCatalogDetailUnavailable(false);
      setCatalogStale(false);
    }
    try {
      if (!effectiveTenantSlug) {
        setCatalogContract(null);
        setProducts([]);
        setPromotions([]);
        setCatalogSnapshotLoaded(false);
        setCatalogSnapshotTenant(null);
        setCatalogDetailsLoaded(false);
        setCatalogDetailUnavailable(false);
        setCatalogStale(false);
        setCatalogLoadError('No hay una organización seleccionada para consultar el catálogo.');
        return;
      }

      const catalog = await apiClient.adminGetCatalog(effectiveTenantSlug);
      if (requestSequence !== catalogRequestSequence.current) return;
      let catalogItems: any[] | null = null;
      try {
        const detail = await apiClient.adminListProducts(effectiveTenantSlug);
        catalogItems = Array.isArray(detail) ? detail.map(normalizeCatalogRow) : [];
      } catch (detailError) {
        console.warn('Catalog summary loaded without item detail:', detailError);
      }

      if (requestSequence !== catalogRequestSequence.current) return;

      setCatalogContract(catalog);
      setProducts(catalogItems ?? normalizeAdminCatalogItems(catalog));
      setCatalogDetailsLoaded(catalogItems !== null || Array.isArray(catalog?.items) || Array.isArray(catalog?.rows));
      setCatalogDetailUnavailable(catalogItems === null && !Array.isArray(catalog?.items) && !Array.isArray(catalog?.rows));
      setCatalogSnapshotLoaded(true);
      setCatalogSnapshotTenant(effectiveTenantSlug);
      setCatalogStale(false);
      setPromotions(Array.isArray(catalog?.promotions?.items) ? catalog.promotions.items : []);
    } catch (error) {
      if (requestSequence !== catalogRequestSequence.current) return;
      console.error('Error loading catalog:', error);
      if (!hadConfirmedSnapshot) {
        setCatalogContract(null);
        setProducts([]);
        setPromotions([]);
        setCatalogSnapshotLoaded(false);
        setCatalogSnapshotTenant(null);
        setCatalogDetailsLoaded(false);
        setCatalogDetailUnavailable(false);
      }
      setCatalogStale(hadConfirmedSnapshot);
      setCatalogLoadError(
        hadConfirmedSnapshot
          ? 'No se pudo actualizar el catálogo. Se conserva la última lectura confirmada y se marca como desactualizada.'
          : 'No se pudo confirmar el catálogo de esta organización. Reintentá la consulta.',
      );
      toast.error('No se pudo confirmar el catálogo.');
    } finally {
      if (requestSequence === catalogRequestSequence.current) setLoading(false);
    }
  };

  useEffect(() => {
    void loadProducts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveTenantSlug]);

  const startEditing = (product: any) => {
    const itemId = getCatalogItemId(product);
    setEditingId(itemId ?? product.id);
    setEditPrice(String(getCatalogPrice(product) ?? ''));
    setEditStock(String(getCatalogStock(product) ?? ''));
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditPrice('');
    setEditStock('');
  };

  const handleItemUpdate = async (product: any) => {
    if (!effectiveTenantSlug) return;
    const itemId = getCatalogItemId(product);
    if (!itemId) {
      toast.error('El item no tiene identificador de catálogo.');
      return;
    }

    const newPrice = editPrice.trim() ? Number(editPrice) : null;
    const newStock = editStock.trim() ? Number(editStock) : null;
    if (editPrice.trim() && !Number.isFinite(newPrice)) {
      toast.error('Precio inválido');
      return;
    }
    if (editStock.trim() && !Number.isFinite(newStock)) {
      toast.error('Stock inválido');
      return;
    }

    const payload: Record<string, unknown> = { inventory_source: 'tenant_admin_inline_edit' };
    if (newPrice !== null) {
      payload.price = newPrice;
      payload.precio = String(newPrice);
    }
    if (newStock !== null) {
      payload.stock_quantity = newStock;
      payload.stock = newStock;
    }

    setUpdatingId(itemId);
    try {
      const response = await apiClient.adminUpdateCatalogItem(effectiveTenantSlug, itemId, payload);
      const updatedItem = response?.item || response?.data?.item || response;
      setProducts((prev) =>
        prev.map((productItem) =>
          String(getCatalogItemId(productItem)) === String(itemId) ? { ...productItem, ...toRecord(updatedItem) } : productItem,
        ),
      );
      if (response?.catalog_version) {
        setCatalogContract((prev: any) => ({ ...(prev || {}), catalog_version: response.catalog_version }));
      }
      toast.success('Precio y stock guardados');
      cancelEditing();
    } catch (error) {
      console.error('Update failed', error);
      toast.error('No se pudo actualizar el item');
    } finally {
      setUpdatingId(null);
    }
  };

  const categories = Array.from(new Set(products.map((product) => getCatalogCategory(product)).filter(Boolean)));
  const varietals = isWinery
    ? Array.from(new Set(products.map((product) => product.extra_metadata?.varietal || product.varietal).filter(Boolean)))
    : [];

  const filteredProducts = products.filter((product) => {
    const name = product.name || product.nombre || '';
    const desc = product.description || product.descripcion || '';
    const cat = product.category || product.categoria;
    const stock = getCatalogStock(product);
    const stockStatus = getCatalogStockStatus(product);
    const varietal = product.extra_metadata?.varietal || product.varietal;
    const price = getCatalogPrice(product);

    const matchesSearch =
      contiene(name, searchTerm) ||
      contiene(desc, searchTerm);
    const matchesCategory = categoryFilter === 'all' || cat === categoryFilter;
    const matchesStock =
      stockFilter === 'all' ||
      (stockFilter === 'in_stock' ? Number(stock) > 0 || stock === 'Consultar' : Number(stock) === 0 || stockStatus === 'out_of_stock');
    const hasPriceFilter = Boolean(minPrice || maxPrice);
    const matchesPrice =
      !hasPriceFilter ||
      (price !== null && (!minPrice || price >= Number(minPrice)) && (!maxPrice || price <= Number(maxPrice)));
    const umbral = toFiniteMetric(toRecord(product.inventory).low_stock_threshold) ?? 5;
    const unidades = toFiniteMetric(stock);
    const matchesPendiente =
      pendiente === null ||
      (pendiente === 'sin_imagen' && getProductImageStatus(product) === 'missing') ||
      (pendiente === 'sin_precio' && price === null) ||
      (pendiente === 'stock_bajo' && unidades !== null && unidades <= umbral) ||
      (pendiente === 'sin_validar' && stockStatus === 'stock_unknown');
    const matchesVarietal = !isWinery || varietalFilter === 'all' || varietal === varietalFilter;

    return matchesSearch && matchesCategory && matchesStock && matchesVarietal && matchesPrice && matchesPendiente;
  });
  const filtros = [searchTerm, categoryFilter, stockFilter, minPrice, maxPrice, varietalFilter, pendiente].join('|');
  useEffect(() => setCuantos(POR_TANDA), [filtros]);
  const visibles = filteredProducts.slice(0, cuantos);
  const hayFiltros = Boolean(searchTerm || minPrice || maxPrice || pendiente) || categoryFilter !== 'all' || stockFilter !== 'all' || varietalFilter !== 'all';
  const limpiarFiltros = () => {
    setSearchTerm(''); setCategoryFilter('all'); setStockFilter('all'); setMinPrice(''); setMaxPrice(''); setVarietalFilter('all'); setPendiente(null);
  };
  const verProductos = (cual: Pendiente | null, stock = 'all') => {
    limpiarFiltros(); setPendiente(cual); setStockFilter(stock); setParte('productos');
  };
  const resolver = (id?: string) => {
    const salida = id ? SALIDAS[id] : undefined;
    if (!salida) return null;
    return { texto: salida.texto, ir: () => (salida.pendiente ? verProductos(salida.pendiente) : setParte(salida.parte ?? 'productos')) };
  };

  const imageStats = useMemo(() => {
    const missingImages = products.filter((product) => getProductImageStatus(product) === 'missing').length;
    const withGallery = products.filter((product) => getProductGalleryUrls(product).length > 1).length;
    return { missingImages, withGallery };
  }, [products]);
  const marketplaceReadiness = catalogContract?.marketplace_readiness as MarketplaceReadiness | null | undefined;

  const inventoryStats = useMemo(() => {
    const summary = toRecord(catalogContract?.summary);
    const inventory = toRecord(catalogContract?.inventory);
    const readinessMetrics = toRecord(marketplaceReadiness?.metrics);
    const hasItemDetail =
      catalogDetailsLoaded ||
      Array.isArray(catalogContract?.items) ||
      Array.isArray(catalogContract?.rows);
    const derivedAvailable = hasItemDetail
      ? products.filter((product) => {
          const stockStatus = getCatalogStockStatus(product);
          const available = firstDefined(toRecord(product), ['available_to_sell', 'disponible', 'available']);
          const stock = toFiniteMetric(getCatalogStock(product));
          if (available === false) return false;
          return (
            available === true ||
            stockStatus === 'in_stock' ||
            stockStatus === 'available' ||
            (stock !== null && stock > 0)
          );
        }).length
      : null;
    const total =
      toFiniteMetric(firstDefined(summary, ['items_total', 'products'])) ??
      toFiniteMetric(readinessMetrics.products_total) ??
      (hasItemDetail ? products.length : null);
    const available =
      toFiniteMetric(firstDefined(summary, ['items_available', 'products_available'])) ??
      toFiniteMetric(readinessMetrics.products_available) ??
      derivedAvailable;
    const stockUnknown =
      toFiniteMetric(summary.stock_unknown) ??
      (hasItemDetail
        ? products.filter((product) => getCatalogStockStatus(product) === 'stock_unknown').length
        : null);
    const missingImages =
      toFiniteMetric(firstDefined(summary, ['missing_images', 'products_without_image'])) ??
      (total !== null && toFiniteMetric(readinessMetrics.products_with_images) !== null
        ? Math.max(total - Number(readinessMetrics.products_with_images), 0)
        : hasItemDetail
          ? imageStats.missingImages
          : null);
    return {
      total,
      available,
      stockUnknown,
      missingImages,
      hasItemDetail,
      catalogVersion: catalogContract?.catalog_version || inventory?.rules?.catalog_version,
      requestId: catalogContract?.request_id,
    };
  }, [catalogContract, catalogDetailsLoaded, imageStats.missingImages, marketplaceReadiness?.metrics, products]);

  const handleImageUpdated = (updatedProduct: Record<string, any>) => {
    setProducts((prev) =>
      prev.map((product) => (String(product.id) === String(updatedProduct.id) ? { ...product, ...updatedProduct } : product)),
    );
  };

  const activePromotions = promotions.filter((promotion) => promotion.is_active !== false);
  const promotionEndpoint =
    catalogContract?.promotions?.create_endpoint || catalogContract?.promotions?.endpoint || null;
  const promotionOwnerId = useMemo(() => {
    if (typeof promotionEndpoint !== 'string') return null;
    const match = /^\/api\/pymes\/(\d+)\/promociones\/?$/.exec(promotionEndpoint);
    if (!match) return null;
    const parsed = Number(match[1]);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
  }, [promotionEndpoint]);

  const handleCreatePromotion = async () => {
    if (!promotionOwnerId) {
      toast.error('El contrato del tenant no habilitó la administración de promociones.');
      return;
    }

    const value = Number(promotionDraft.value);
    const fixedAmount = Number(promotionDraft.fixedAmount);
    const minCart = Number(promotionDraft.minCart);
    if (!promotionDraft.name.trim()) {
      toast.error('La promoción necesita un nombre.');
      return;
    }
    if (promotionDraft.scope !== 'cart' && (!Number.isFinite(value) || value <= 0)) {
      toast.error('El porcentaje debe ser mayor a 0.');
      return;
    }

    const payload: Record<string, unknown> = {
      nombre_promocion: promotionDraft.name.trim(),
      descripcion_publica: promotionDraft.description.trim() || undefined,
      is_active: true,
    };

    if (promotionDraft.scope === 'cart') {
      const usesFixedAmount = Number.isFinite(fixedAmount) && fixedAmount > 0;
      payload.tipo_promocion = usesFixedAmount ? 'TOTAL_CARRITO_DESCUENTO_FIJO' : 'TOTAL_CARRITO_DESCUENTO_PORCENTAJE';
      payload.valor_descuento = usesFixedAmount ? fixedAmount : value;
      if (Number.isFinite(minCart) && minCart > 0) payload.monto_minimo_carrito = minCart;
    }

    if (promotionDraft.scope === 'category') {
      if (!promotionDraft.category || promotionDraft.category === 'all') {
        toast.error('Elegí una categoría para aplicar el descuento.');
        return;
      }
      payload.tipo_promocion = 'PORCENTAJE_CATEGORIA';
      payload.valor_descuento = value;
      payload.alcances = [{ tipo_alcance: 'CATEGORIA', nombre_categoria: promotionDraft.category }];
    }

    if (promotionDraft.scope === 'product') {
      if (!promotionDraft.productId || promotionDraft.productId === 'none') {
        toast.error('Elegí un producto para aplicar el descuento.');
        return;
      }
      payload.tipo_promocion = 'PORCENTAJE_PRODUCTO';
      payload.valor_descuento = value;
      payload.alcances = [{ tipo_alcance: 'PRODUCTO', catalogo_item_id: promotionDraft.productId }];
    }

    setCreatingPromotion(true);
    try {
      const created = await apiClient.adminCreatePromotion(promotionOwnerId, payload, effectiveTenantSlug || undefined);
      setPromotions((prev) => [created, ...prev.filter((promotion) => promotion.id !== created.id)]);
      setPromotionDraft(emptyPromotionDraft);
      toast.success('Promoción creada y lista para el marketplace.');
    } catch (error) {
      console.error('Error creating promotion:', error);
      toast.error('No se pudo crear la promoción.');
    } finally {
      setCreatingPromotion(false);
    }
  };

  const handleTogglePromotion = async (promotion: CatalogPromotion) => {
    if (!promotionOwnerId || !promotion.id) return;
    const nextActive = promotion.is_active === false;
    setTogglingPromotionId(promotion.id);
    try {
      const updated = await apiClient.adminTogglePromotion(
        promotionOwnerId,
        promotion.id,
        nextActive,
        effectiveTenantSlug || undefined,
      );
      setPromotions((prev) => prev.map((item) => (item.id === promotion.id ? { ...item, ...updated } : item)));
      toast.success(nextActive ? 'Promoción activada.' : 'Promoción pausada.');
    } catch (error) {
      console.error('Error toggling promotion:', error);
      toast.error('No se pudo actualizar la promoción.');
    } finally {
      setTogglingPromotionId(null);
    }
  };

  const porMejorar = (marketplaceReadiness?.blockers?.length ?? 0) + (marketplaceReadiness?.warnings?.length ?? 0);
  const panel = (id: Parte) => ({ hidden: parte !== id });

  return (
    <div className={embedded ? 'space-y-4' : 'container mx-auto space-y-4 p-4 sm:p-6'}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Catálogo e inventario</h1>
          <p className="text-sm text-muted-foreground sm:text-base">Tocá un precio o un stock para cambiarlo.</p>
        </div>
        <div className="flex gap-2">
          <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
            <DialogTrigger asChild>
              <Button disabled={!effectiveTenantSlug} className="group min-h-11 px-3 sm:min-h-10 sm:px-4">
                <UploadCloud className="mr-2 h-4 w-4 transition-transform group-hover:-translate-y-0.5 motion-reduce:transform-none" aria-hidden="true" /> Importar
              </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto sm:max-w-[800px]">
              <DialogHeader className="sr-only">
                <DialogTitle>Importar catálogo</DialogTitle>
                <DialogDescription>Subí un archivo para analizarlo y actualizar el catálogo de la organización.</DialogDescription>
              </DialogHeader>
              <CatalogUploadWizard tenantSlug={effectiveTenantSlug || ''} onFinish={() => { setUploadOpen(false); void loadProducts(); }} />
            </DialogContent>
          </Dialog>
          {effectiveTenantSlug ? (
            <Button variant="outline" asChild className="min-h-11 px-3 sm:min-h-10 sm:px-4">
              <Link to={`/t/${encodeURIComponent(effectiveTenantSlug)}/admin/vouchers`}>
                <TicketCheck className="mr-2 h-4 w-4" aria-hidden="true" /> Validar código
              </Link>
            </Button>
          ) : null}
          <Button onClick={() => void loadProducts()} variant="outline" size="icon" className="group h-11 w-11 sm:h-10 sm:w-10" aria-label="Recargar" title="Recargar" disabled={!effectiveTenantSlug || loading}>
            <RefreshCw aria-hidden="true" className={`h-4 w-4 ${loading ? 'animate-spin' : 'transition-transform duration-300 group-hover:rotate-90 motion-reduce:transform-none'}`} />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-4">
        <MetricCard icon={Boxes} label="Ítems registrados" value={inventoryStats.total} onVer={() => verProductos(null)} />
        <MetricCard icon={PackageCheck} label="Disponibilidad informada" value={inventoryStats.available} onVer={() => verProductos(null, 'in_stock')} activo={parte === 'productos' && stockFilter === 'in_stock'} />
        <MetricCard icon={PackageX} label="Stock sin validar" value={inventoryStats.stockUnknown} onVer={() => verProductos('sin_validar')} activo={parte === 'productos' && pendiente === 'sin_validar'} atencion />
        <MetricCard icon={ImageOff} label="Sin imagen" value={inventoryStats.missingImages} onVer={() => verProductos('sin_imagen')} activo={parte === 'productos' && pendiente === 'sin_imagen'} atencion />
      </div>

      {catalogLoadError ? (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            catalogStale
              ? 'border-amber-200 bg-amber-50 text-amber-950 dark:bg-amber-500/10 dark:border-amber-400/30 dark:text-amber-200'
              : 'border-destructive/25 bg-destructive/5 text-destructive'
          }`}
          data-testid="catalog-load-error"
        >
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            {catalogStale ? 'Lectura desactualizada' : 'Catálogo sin confirmar'}
          </div>
          <p className="mt-1">{catalogLoadError}</p>
        </div>
      ) : null}

      {!loading && catalogSnapshotLoaded && !inventoryStats.hasItemDetail ? (
        <div
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:border-amber-400/30 dark:text-amber-200"
          data-testid="catalog-summary-without-item-detail"
        >
          El resumen informa {inventoryStats.total ?? 'una cantidad no verificada'} registros de catálogo.{' '}
          {catalogDetailUnavailable
            ? 'El servicio de fichas no respondió en esta lectura.'
            : 'Las fichas no forman parte del contrato recibido.'}{' '}
          Se conservan los indicadores sin inventar detalle. Su origen aún no está informado: no se consideran publicados
          ni validados.
        </div>
      ) : null}

      <SolapasPanel
        nombre="Partes del catálogo"
        panelId={panelId}
        activa={parte}
        onCambiar={(id) => setParte(id as Parte)}
        className={embedded ? undefined : 'sticky top-[4.5rem] z-30'}
        solapas={[
          { id: 'productos', label: 'Productos', icon: Boxes },
          { id: 'promociones', label: 'Promociones', icon: Percent, aviso: activePromotions.length ? String(activePromotions.length) : null },
          { id: 'mejorar', label: 'Para mejorar', icon: ListChecks, aviso: porMejorar ? String(porMejorar) : null },
          { id: 'cobros', label: 'Cobros y WhatsApp', icon: Wallet },
        ]}
      />

      <div id={panelId} role="tabpanel" aria-labelledby={idSolapa(panelId, parte)}>
      <div {...panel('promociones')}>
      <Card className="overflow-hidden border-primary/10">
        <CardHeader className="border-b bg-muted/30 pb-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-xl">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Tags className="h-4 w-4" />
                </span>
                Marketplace y promociones
              </CardTitle>
              <p className="mt-1 text-sm text-muted-foreground">
                Creá descuentos por carrito, categoría o producto sin salir del catálogo operativo.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-sm">
              <Badge variant="outline">{activePromotions.length} activas</Badge>
              <Badge variant="secondary">{promotions.length} totales</Badge>
              {promotionEndpoint ? <Badge variant="outline">Canal de promociones vinculado</Badge> : null}
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-5 p-5 xl:grid-cols-[minmax(0,1fr)_420px]">
          <div className="space-y-3">
            {promotions.length === 0 ? (
              <div className="rounded-lg border border-dashed p-5 text-sm text-muted-foreground">
                Todavía no hay promociones configuradas. Creá una primera regla para mostrar descuentos en la tienda, WhatsApp y el pago.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {promotions.map((promotion) => (
                  <div key={promotion.id} className="rounded-lg border bg-background p-4 shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{promotion.nombre_promocion || 'Promoción sin nombre'}</p>
                        <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                          {promotion.descripcion_publica || promotion.tipo_promocion || 'Regla comercial activa'}
                        </p>
                      </div>
                      <Badge variant={promotion.is_active === false ? 'secondary' : 'default'}>
                        {promotion.is_active === false ? 'Pausada' : 'Activa'}
                      </Badge>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-1">
                        <Percent className="h-3 w-3" />
                        {promotion.valor_descuento ?? 0}
                        {String(promotion.tipo_promocion || '').includes('FIJO') ? ' fijo' : '%'}
                      </span>
                      {promotion.monto_minimo_carrito ? (
                        <span className="rounded-full bg-muted px-2 py-1">Mín. ${promotion.monto_minimo_carrito}</span>
                      ) : null}
                      {promotion.alcances?.[0]?.nombre_categoria ? (
                        <span className="rounded-full bg-muted px-2 py-1">{promotion.alcances[0].nombre_categoria}</span>
                      ) : null}
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="mt-4 w-full"
                      onClick={() => void handleTogglePromotion(promotion)}
                      disabled={togglingPromotionId === promotion.id}
                    >
                      {togglingPromotionId === promotion.id ? <Loader2 className="mr-2 h-3 w-3 animate-spin" /> : <Sparkles className="mr-2 h-3 w-3" />}
                      {promotion.is_active === false ? 'Activar' : 'Pausar'}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border bg-card p-4 shadow-sm">
            <div className="mb-4">
              <p className="font-semibold">Nueva promoción rápida</p>
              <p className="text-sm text-muted-foreground">Publicá reglas simples que el carrito ya puede evaluar.</p>
            </div>
            <div className="space-y-3">
              <Campo etiqueta="Nombre de la promoción (lo ve el cliente)"><Input
                value={promotionDraft.name}
                onChange={(event) => setPromotionDraft((prev) => ({ ...prev, name: event.target.value }))}
                placeholder="Ej.: 15 % en uniformes"
              /></Campo>
              <Campo etiqueta="Detalle corto (se ve en WhatsApp y en la tienda)"><Input
                value={promotionDraft.description}
                onChange={(event) => setPromotionDraft((prev) => ({ ...prev, description: event.target.value }))}
              /></Campo>
              <Campo etiqueta="A qué se aplica"><Select
                value={promotionDraft.scope}
                onValueChange={(value) => setPromotionDraft((prev) => ({ ...prev, scope: value as PromotionScope }))}
              >
                <SelectTrigger><SelectValue placeholder="Elegí" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="cart">Compra mínima</SelectItem>
                  <SelectItem value="category">Categoría</SelectItem>
                  <SelectItem value="product">Producto</SelectItem>
                </SelectContent>
              </Select></Campo>

              {promotionDraft.scope === 'category' ? (
                <Campo etiqueta="Categoría"><Select
                  value={promotionDraft.category}
                  onValueChange={(value) => setPromotionDraft((prev) => ({ ...prev, category: value }))}
                >
                  <SelectTrigger><SelectValue placeholder="Categoría" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Elegir categoría</SelectItem>
                    {categories.map((category: any) => <SelectItem key={category} value={category}>{category}</SelectItem>)}
                  </SelectContent>
                </Select></Campo>
              ) : null}

              {promotionDraft.scope === 'product' ? (
                <Campo etiqueta="Producto"><Select
                  value={promotionDraft.productId}
                  onValueChange={(value) => setPromotionDraft((prev) => ({ ...prev, productId: value }))}
                >
                  <SelectTrigger><SelectValue placeholder="Producto" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Elegir producto</SelectItem>
                    {products.slice(0, 80).map((product) => {
                      const itemId = getCatalogItemId(product);
                      if (!itemId) return null;
                      return (
                        <SelectItem key={String(itemId)} value={String(itemId)}>
                          {product.name || product.nombre || itemId}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select></Campo>
              ) : null}

              <div className="grid grid-cols-2 gap-3">
                <Campo etiqueta="Descuento (%)"><Input
                  type="number"
                  min={0}
                  value={promotionDraft.value}
                  onChange={(event) => setPromotionDraft((prev) => ({ ...prev, value: event.target.value }))}
                /></Campo>
                <Campo etiqueta="Compra mínima ($)"><Input
                  type="number"
                  min={0}
                  value={promotionDraft.minCart}
                  onChange={(event) => setPromotionDraft((prev) => ({ ...prev, minCart: event.target.value }))}
                  disabled={promotionDraft.scope !== 'cart'}
                /></Campo>
              </div>
              {promotionDraft.scope === 'cart' ? (
                <Campo etiqueta="Monto fijo de descuento ($, opcional)"><Input
                  type="number"
                  min={0}
                  value={promotionDraft.fixedAmount}
                  onChange={(event) => setPromotionDraft((prev) => ({ ...prev, fixedAmount: event.target.value }))}
                /></Campo>
              ) : null}
              <Button className="w-full" onClick={() => void handleCreatePromotion()} disabled={creatingPromotion || !promotionOwnerId}>
                {creatingPromotion ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
                Crear promoción
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
      </div>

      <div {...panel('productos')}>
      <Card>
        <CardHeader className="p-3 pb-3 sm:p-5 sm:pb-3">
          <div className="grid grid-cols-2 gap-2 lg:flex lg:flex-wrap">
            <div className="relative col-span-2 lg:min-w-[220px] lg:flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input aria-label="Buscar producto por nombre" placeholder="Buscar por nombre…" className="h-11 pl-9 sm:h-10" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} />
            </div>
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger aria-label="Filtrar por categoría" className="h-11 sm:h-10 lg:w-[170px]"><SelectValue placeholder="Categoría" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                {categories.map((category: any) => <SelectItem key={category} value={category}>{category}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={stockFilter} onValueChange={setStockFilter}>
              <SelectTrigger aria-label="Filtrar por stock" className="h-11 sm:h-10 lg:w-[140px]"><SelectValue placeholder="Stock" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todo el stock</SelectItem>
                <SelectItem value="in_stock">Con stock</SelectItem>
                <SelectItem value="no_stock">Sin stock</SelectItem>
              </SelectContent>
            </Select>
            <Input aria-label="Precio mínimo" placeholder="Mín. $" className="h-11 sm:h-10 lg:w-[90px]" type="number" inputMode="numeric" value={minPrice} onChange={(event) => setMinPrice(event.target.value)} />
            <Input aria-label="Precio máximo" placeholder="Máx. $" className="h-11 sm:h-10 lg:w-[90px]" type="number" inputMode="numeric" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} />
            {isWinery ? (
              <Select value={varietalFilter} onValueChange={setVarietalFilter}>
                <SelectTrigger aria-label="Filtrar por varietal" className="h-11 sm:h-10 lg:w-[150px]"><SelectValue placeholder="Varietal" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  {varietals.map((varietal: any) => <SelectItem key={varietal} value={varietal}>{varietal}</SelectItem>)}
                </SelectContent>
              </Select>
            ) : null}
          </div>
          {inventoryStats.hasItemDetail && !(catalogLoadError && !catalogStale) ? (
            <div className="flex min-h-9 flex-wrap items-center justify-between gap-2 pt-1 text-sm text-muted-foreground">
              <p role="status">
                {filteredProducts.length === 1 ? '1 producto' : `${filteredProducts.length} productos`}{pendiente ? ` ${PENDIENTES[pendiente]}` : ''}
              </p>
              {hayFiltros ? (
                <Button type="button" variant="ghost" size="sm" className="min-h-11 sm:min-h-9" onClick={limpiarFiltros}>
                  <X className="mr-1.5 h-4 w-4" aria-hidden="true" /> Quitar filtros
                </Button>
              ) : null}
            </div>
          ) : null}
        </CardHeader>
        <CardContent className="p-3 pt-0 sm:p-5 sm:pt-0">
          {loading && !catalogSnapshotLoaded ? (
            <div className="flex justify-center p-8" role="status"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-hidden="true" /><span className="sr-only">Cargando productos…</span></div>
          ) : catalogLoadError && !catalogStale ? (
            <p className="rounded-xl border border-dashed p-6 text-center text-muted-foreground">
              No se pudo confirmar el catálogo. Reintentá la consulta para habilitar sus fichas.
            </p>
          ) : !inventoryStats.hasItemDetail ? (
            <p className="rounded-xl border border-dashed p-6 text-center text-muted-foreground">
              Las fichas no están disponibles en esta lectura. Los indicadores superiores provienen únicamente del resumen
              confirmado para la organización.
            </p>
          ) : filteredProducts.length === 0 ? (
            <p className="rounded-xl border border-dashed p-6 text-center text-muted-foreground">
              {products.length ? 'No hay ítems disponibles con estos filtros.' : 'Todavía no cargaste productos. Empezá con «Importar» o con una plantilla en «Cobros y WhatsApp».'}
            </p>
          ) : (
            <>
              <ul aria-label="Productos" className="divide-y rounded-xl border">
                {visibles.map((product) => {
                  const itemId = getCatalogItemId(product) ?? product.id;
                  const isEditing = String(editingId) === String(itemId);
                  const nombre = String(product.name || product.nombre || product.title || itemId);
                  const guardando = String(updatingId) === String(itemId);
                  return (
                    <li key={String(itemId)} className={`flex w-full max-w-none flex-wrap items-center gap-x-3 gap-y-2 p-3 transition-colors ${isEditing ? 'bg-primary/5' : 'hover:bg-muted/40'}`}>
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
                        {getProductPrimaryImage(product) ? (
                          <img src={getProductPrimaryImage(product) || ''} alt={getProductImageAlt(product)} loading="lazy" className="h-full w-full object-cover" />
                        ) : (
                          <ImageOff className="h-5 w-5 text-muted-foreground" aria-label="Sin imagen" role="img" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 basis-40">
                        <div className="line-clamp-2 font-medium leading-snug">{nombre}</div>
                        <div className="truncate text-xs text-muted-foreground">{product.description || product.descripcion || getCatalogCategory(product)}</div>
                      </div>
                      {isEditing ? (
                        <form
                          className="flex w-full flex-wrap items-end gap-2 sm:w-auto"
                          aria-label={`Editar ${nombre}`}
                          onSubmit={(event) => { event.preventDefault(); void handleItemUpdate(product); }}
                          onKeyDown={(event) => { if (event.key === 'Escape') cancelEditing(); }}
                        >
                          <Campo etiqueta="Precio"><Input type="number" inputMode="decimal" step="any" value={editPrice} onChange={(event) => setEditPrice(event.target.value)} className="h-11 w-28 sm:h-10" autoFocus /></Campo>
                          <Campo etiqueta="Stock"><Input type="number" inputMode="numeric" value={editStock} onChange={(event) => setEditStock(event.target.value)} className="h-11 w-20 sm:h-10" min={0} /></Campo>
                          <Button type="submit" className="min-h-11 sm:min-h-10" disabled={guardando}>
                            {guardando ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" aria-hidden="true" /> : <Check className="mr-1.5 h-4 w-4" aria-hidden="true" />} Guardar
                          </Button>
                          <Button type="button" size="icon" variant="ghost" className="h-11 w-11 sm:h-10 sm:w-10" onClick={cancelEditing} aria-label="Cancelar">
                            <X className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        </form>
                      ) : (
                        <div className="flex w-full items-center justify-between gap-1 sm:w-auto sm:gap-2">
                          <button type="button" onClick={() => startEditing(product)} aria-label={`Cambiar precio y stock de ${nombre}: ${formatCurrency(product)}`}
                            className="group flex min-h-11 items-center gap-2 whitespace-nowrap rounded-lg px-2 text-right transition-colors hover:bg-primary/10 sm:min-h-10">
                            <span className="font-semibold tabular-nums">{formatCurrency(product)}</span>
                            <StockBadge product={product} />
                            <Edit2 className="h-3.5 w-3.5 text-muted-foreground transition-colors group-hover:text-primary" aria-hidden="true" />
                          </button>
                          {effectiveTenantSlug ? <ProductImageManager tenantSlug={effectiveTenantSlug} product={product} onUpdated={handleImageUpdated} /> : null}
                          {product.external_url ? (
                            <a href={product.external_url} target="_blank" rel="noopener noreferrer" aria-label={`Ver ${nombre} en su tienda externa`} className="flex h-10 w-10 items-center justify-center rounded-lg hover:bg-muted">
                              <ExternalLink className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                            </a>
                          ) : null}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
              {filteredProducts.length > visibles.length ? (
                <Button type="button" variant="outline" className="mt-3 min-h-11 w-full" onClick={() => setCuantos((n) => n + POR_TANDA * 2)}>
                  Ver más productos ({visibles.length} de {filteredProducts.length})
                </Button>
              ) : null}
            </>
          )}
        </CardContent>
      </Card>
      </div>

      <div {...panel('mejorar')}>
        <div className="space-y-4">
          {marketplaceReadiness ? <MarketplaceReadinessPanel readiness={marketplaceReadiness} resolver={resolver} /> : null}
          <CatalogQualityCommandCenter tenantSlug={effectiveTenantSlug} marketplace={catalogContract || undefined} />
          {inventoryStats.catalogVersion || inventoryStats.requestId ? (
            <details className="text-xs text-muted-foreground">
              <summary className="inline-flex min-h-9 cursor-pointer items-center">Datos para soporte</summary>
              <div className="flex flex-wrap gap-2 pt-1">
                {inventoryStats.catalogVersion ? <Badge variant="outline">catalog_version: {String(inventoryStats.catalogVersion)}</Badge> : null}
                {inventoryStats.requestId ? <Badge variant="secondary" className="break-all">request_id: {String(inventoryStats.requestId)}</Badge> : null}
              </div>
            </details>
          ) : null}
        </div>
      </div>

      <div {...panel('cobros')}>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <Opcion icon={Sparkles} titulo="Tienda en WhatsApp" detalle="Que te compren por chat. Acá también conectás tu cuenta de Mercado Pago.">
            <WhatsAppStoreSetupDialog tenantSlug={effectiveTenantSlug || ''} />
          </Opcion>
          <Opcion icon={Wallet} titulo="Cobrar con un link" detalle="Una seña, una cuota o un pedido: creás el link y lo mandás.">
            <PaymentLinksDialog tenantSlug={effectiveTenantSlug || ''} />
          </Opcion>
          <Opcion icon={Boxes} titulo="Empezar con una plantilla" detalle="Una lista de productos de tu rubro lista para editar.">
            <CatalogTemplatesDialog tenantSlug={effectiveTenantSlug || ''} onApplied={() => void loadProducts()} />
          </Opcion>
        </div>
      </div>
      </div>
    </div>
  );
};

const MetricCard = ({ icon: Icon, label, value, onVer, activo = false, atencion = false }: {
  icon: React.ElementType; label: string; value: number | null; onVer: () => void; activo?: boolean; /** Amber while it is above zero. */ atencion?: boolean;
}) => {
  const avisa = atencion && Number(value) > 0;
  return (
    <button
      type="button"
      onClick={onVer}
      aria-pressed={activo}
      disabled={!value}
      className={`group flex items-center gap-3 rounded-xl border bg-card p-3 text-left shadow-sm transition-[transform,border-color,box-shadow] enabled:hover:-translate-y-0.5 enabled:hover:border-primary/60 enabled:hover:shadow-md motion-reduce:transform-none ${activo ? 'border-primary ring-1 ring-primary' : ''}`}
    >
      <span className={`hidden h-10 w-10 shrink-0 items-center justify-center rounded-lg min-[420px]:flex ${avisa ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200' : 'bg-primary/10 text-primary'}`}>
        <Icon className="h-5 w-5 transition-transform group-enabled:group-hover:scale-110 motion-reduce:transform-none" aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block text-xs leading-tight text-muted-foreground sm:text-sm">{label}</span>
        <span className="block text-xl font-semibold tabular-nums sm:text-2xl">{String(value ?? '--')}</span>
      </span>
    </button>
  );
};

const Opcion = ({ icon: Icon, titulo, detalle, children }: { icon: React.ElementType; titulo: string; detalle: string; children: React.ReactNode }) => (
  <Card className="flex flex-col">
    <CardContent className="flex flex-1 flex-col gap-3 p-5">
      <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon className="h-5 w-5" aria-hidden="true" /></span>
      <div className="flex-1">
        <h2 className="font-semibold">{titulo}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{detalle}</p>
      </div>
      <div>{children}</div>
    </CardContent>
  </Card>
);

type Resolver = (id?: string) => { texto: string; ir: () => void } | null;

const MarketplaceReadinessPanel = ({ readiness, resolver }: { readiness: MarketplaceReadiness; resolver: Resolver }) => {
  const rawScore = toFiniteMetric(readiness.score);
  const score = rawScore === null ? null : Math.max(0, Math.min(100, rawScore));
  const blockers = readiness.blockers ?? [];
  const warnings = readiness.warnings ?? [];
  const metrics = readiness.metrics ?? {};
  const ready = readiness.ready === true;
  const readinessKnown = typeof readiness.ready === 'boolean';
  const totalProducts = toFiniteMetric(metrics.products_total);
  const availableProducts = toFiniteMetric(metrics.products_available);
  const metricValue = (value: unknown) => {
    const parsed = toFiniteMetric(value);
    return parsed === null ? '--' : String(parsed);
  };
  const availabilityValue =
    totalProducts === null || availableProducts === null ? '--' : `${availableProducts}/${totalProducts}`;
  const checkoutValue =
    metrics.checkout_configured === true
      ? 'Configurado'
      : metrics.checkout_configured === false
        ? 'Pendiente'
        : 'Sin verificar';

  return (
    <Card className="overflow-hidden border-primary/10">
      <CardContent className="p-0">
        <div className="grid grid-cols-1 gap-0 lg:grid-cols-[340px_minmax(0,1fr)]">
          <div className="border-b bg-muted/30 p-5 lg:border-b-0 lg:border-r">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                  <Gauge className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Preparación del marketplace
                </h2>
                <p className="mt-2 text-2xl font-bold">{score === null ? '--' : `${score}%`}</p>
              </div>
              <Badge variant={ready ? 'default' : blockers.length ? 'destructive' : 'secondary'}>
                {ready ? 'Sin bloqueos' : blockers.length ? 'Bloqueado' : readinessKnown ? 'Revisar' : 'Sin verificar'}
              </Badge>
            </div>
            <Progress aria-label="Preparación del marketplace" value={score ?? 0} className="mt-4 h-2" />
            <p className="mt-3 text-sm text-muted-foreground">
              Se calcula con tus productos, fotos, precios, stock, promociones y cobros.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 p-5 xl:grid-cols-[minmax(0,1fr)_300px]">
            <div className="space-y-3">
              {blockers.length ? (
                <div className="rounded-lg border border-destructive/25 bg-destructive/5 p-4">
                  <h3 className="mb-3 flex items-center gap-2 font-semibold text-destructive">
                    <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                    Bloqueos para vender
                  </h3>
                  <div className="space-y-3">
                    {blockers.map((item) => (
                      <ReadinessIssue key={item.id || item.label || item.next_action} item={item} salida={resolver(item.id)} />
                    ))}
                  </div>
                </div>
              ) : ready ? (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-emerald-900 dark:bg-emerald-500/10 dark:border-emerald-400/30 dark:text-emerald-200">
                  <h3 className="flex items-center gap-2 font-semibold">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    Sin bloqueos técnicos reportados
                  </h3>
                  <p className="mt-1 text-sm text-emerald-800 dark:text-emerald-200">
                    La verificación técnica no detectó bloqueos. La publicación y el origen de los registros requieren
                    validación aparte.
                  </p>
                </div>
              ) : (
                <div className="rounded-lg border bg-muted/30 p-4 text-foreground">
                  <h3 className="flex items-center gap-2 font-semibold">
                    <AlertTriangle className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                    Validación técnica incompleta
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    El contrato no confirmó si existen bloqueos. Revisá el estado antes de publicar o habilitar checkout.
                  </p>
                </div>
              )}

              {warnings.length ? (
                <div className="rounded-lg border p-4">
                  <p className="mb-3 font-semibold">Mejoras recomendadas</p>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {warnings.slice(0, 4).map((item) => (
                      <ReadinessIssue key={item.id || item.label || item.next_action} item={item} salida={resolver(item.id)} compact />
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="grid grid-cols-3 gap-2 text-sm xl:grid-cols-2 xl:content-start">
              <ReadinessMetric label="Disponibles" value={availabilityValue} />
              <ReadinessMetric label="Con imagen" value={metricValue(metrics.products_with_images)} />
              <ReadinessMetric label="Con precio" value={metricValue(metrics.products_with_prices)} />
              <ReadinessMetric label="Con promo" value={metricValue(metrics.products_with_promotions)} />
              <ReadinessMetric label="Stock bajo" value={metricValue(metrics.low_stock)} />
              <ReadinessMetric label="Cobros" value={checkoutValue} />
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

const ReadinessIssue = ({
  item,
  compact = false,
  salida = null,
}: {
  salida?: ReturnType<Resolver>;
  item: NonNullable<MarketplaceReadiness['warnings']>[number];
  compact?: boolean;
}) => (
  <div className={compact ? 'rounded-lg bg-muted/40 p-3' : ''}>
    <p className="font-medium">{item.label || item.id || 'Acción pendiente'}</p>
    {/* Some notices carry an internal address instead of a sentence: the button says it better. */}
    {item.next_action && !item.next_action.includes('/api/') ? <p className="mt-1 text-sm text-muted-foreground">{item.next_action}</p> : null}
    {salida ? (
      <Button type="button" variant="outline" size="sm" className="group mt-2 min-h-11 sm:min-h-9" onClick={salida.ir}>
        {salida.texto}
        <ArrowRight className="ml-1.5 h-4 w-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none" aria-hidden="true" />
      </Button>
    ) : null}
  </div>
);

const ReadinessMetric = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-lg border bg-background p-2.5">
    <p className="text-xs leading-tight text-muted-foreground">{label}</p>
    <p className="mt-1 font-semibold">{value}</p>
  </div>
);

const StockBadge = ({ product }: { product: any }) => {
  const stock = getCatalogStock(product);
  const stockStatus = getCatalogStockStatus(product);
  if (stockStatus === 'stock_unknown') return <Badge variant="secondary">Sin validar</Badge>;
  if (stock === 'Consultar') return <Badge variant="outline">Consultar</Badge>;
  return (
    <Badge variant={Number(stock) > 0 ? 'outline' : 'destructive'} className="whitespace-nowrap">
      {Number(stock) > 0 ? `${stock} un.` : 'Agotado'}
    </Badge>
  );
};

export default CatalogManagementPage;
