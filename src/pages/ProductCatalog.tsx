import React, { useEffect, useMemo, useState } from 'react';
import { ApiError, apiFetch, getErrorMessage } from '@/utils/api';
import { Button } from '@/components/ui/button';
import { Link, useNavigate } from 'react-router-dom';
import ProductCard, { AddToCartOptions, ProductDetails } from '@/components/product/ProductCard';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { Loader2, ShoppingCart, AlertTriangle, Search } from 'lucide-react';
import BarraCarrito from '@/components/market/BarraCarrito';
import CategoriasTienda from '@/components/market/CategoriasTienda';
import { useTenant } from '@/context/TenantContext';
import { enhanceProductDetails, normalizeProductsPayload } from '@/utils/cartPayload';
import useCartCount from '@/hooks/useCartCount';
import usePointsBalance from '@/hooks/usePointsBalance';
import UploadOrderFromFile from '@/components/cart/UploadOrderFromFile';
import { useUser } from '@/hooks/useUser';
import { buildTenantPath } from '@/utils/tenantPaths';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { addMarketItem } from '@/api/market';
import { apiClient } from '@/api/client';
import { UploadCloud } from 'lucide-react';
import type { TenantPublicInfo } from '@/types/tenant';
import { plano } from '@/utils/buscar';

interface ProductCatalogProps {
  tenantSlug?: string;
}

const generatedIdPattern = /^(product|producto)-/i;

const normalizeSlugSignal = (value: unknown): string | null => {
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    return normalized || null;
  }
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return null;
};

const toProductIdString = (value: unknown): string | null => {
  if (typeof value === 'string') {
    const normalized = value.trim();
    return normalized || null;
  }
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return null;
};

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

const getNestedSlug = (record: Record<string, unknown> | null, key: string): string | null => {
  const nested = asRecord(record?.[key]);
  return normalizeSlugSignal(nested?.slug ?? nested?.tenant_slug ?? nested?.tenantSlug);
};

const getProductTenantSignals = (product: ProductDetails): string[] => {
  const raw = asRecord(product.source_payload);
  const values = [
    product.tenant_slug,
    product.tenant,
    product.owner_slug,
    product.tenant_id,
    raw?.tenant_slug,
    raw?.tenantSlug,
    raw?.tenant,
    raw?.owner_slug,
    raw?.ownerSlug,
    raw?.tenant_id,
    raw?.tenantId,
    getNestedSlug(raw, 'tenant'),
    getNestedSlug(raw, 'owner'),
  ];
  return values
    .map(normalizeSlugSignal)
    .filter((value): value is string => Boolean(value));
};

const normalizeVerticalSignal = (value: unknown): string | null => {
  const signal = normalizeSlugSignal(value);
  if (!signal) return null;

  if (/municip|gobierno|government|public|ciudad|comuna/.test(signal)) return 'public_sector';
  if (/pyme|empresa|commerce|comerc|market|tienda|bodega|retail/.test(signal)) return 'business';
  if (/educ|coleg|school|campus|familia/.test(signal)) return 'education';
  return null;
};

const getVerticalSignalsFromRecord = (record: Record<string, unknown> | null): string[] => {
  if (!record) return [];
  return [
    record.vertical,
    record.sector,
    record.tipo,
    record.tipo_chat,
    record.tipoChat,
    record.subvertical,
    record.rubro,
    asRecord(record.tenant)?.tipo,
    asRecord(record.tenant)?.vertical,
    asRecord(record.tenant)?.sector,
  ]
    .map(normalizeVerticalSignal)
    .filter((value): value is string => Boolean(value));
};

const getProductVerticalSignals = (product: ProductDetails): string[] => {
  const raw = asRecord(product.source_payload);
  return Array.from(
    new Set([
      ...getVerticalSignalsFromRecord(product as unknown as Record<string, unknown>),
      ...getVerticalSignalsFromRecord(raw),
    ]),
  );
};

const getTenantVerticalSignals = (
  tenantInfo: TenantPublicInfo | null | undefined,
  userInfo: unknown,
): string[] => {
  const userRecord = asRecord(userInfo);
  return Array.from(
    new Set([
      ...getVerticalSignalsFromRecord(tenantInfo as unknown as Record<string, unknown> | null),
      ...getVerticalSignalsFromRecord(userRecord),
    ]),
  );
};

const matchesTenantVertical = (
  product: ProductDetails,
  tenantInfo: TenantPublicInfo | null | undefined,
  userInfo: unknown,
): boolean => {
  const productSignals = getProductVerticalSignals(product);
  const tenantSignals = getTenantVerticalSignals(tenantInfo, userInfo);
  if (!productSignals.length || !tenantSignals.length) return true;
  return productSignals.some((signal) => tenantSignals.includes(signal));
};

const belongsToTenant = (product: ProductDetails, tenantSlug: string): boolean => {
  const expected = normalizeSlugSignal(tenantSlug);
  if (!expected) return false;

  const signals = getProductTenantSignals(product);
  return signals.some((signal) => signal === expected);
};

const getProductCartId = (product: ProductDetails): string | null => {
  const raw = asRecord(product.source_payload);
  return toProductIdString(
    product.catalogo_item_id ??
      product.catalog_item_id ??
      raw?.catalogo_item_id ??
      raw?.catalog_item_id ??
      raw?.catalogItemId ??
      raw?.catalog_id ??
      raw?.catalogId ??
      product.item_id ??
      raw?.item_id,
  );
};

const hasRealCartId = (product: ProductDetails): boolean => {
  const id = getProductCartId(product);
  return Boolean(id && !generatedIdPattern.test(id));
};

const isMarkedAsNonRealProduct = (product: ProductDetails): boolean => {
  const raw = asRecord(product.source_payload);
  const source = normalizeSlugSignal(raw?.source ?? raw?.origin ?? raw?.origen ?? raw?.reason_code);
  const type = normalizeSlugSignal(raw?.type ?? raw?.kind ?? raw?.source_type);
  const booleanSignals = [
    raw?.is_demo,
    raw?.isDemo,
    raw?.demo,
    raw?.mock,
    raw?.is_mock,
    raw?.sample,
    raw?.placeholder,
  ];

  return (
    product.origen === 'demo' ||
    booleanSignals.some((value) => value === true || value === 'true') ||
    Boolean(source && /demo|mock|sample|placeholder/.test(source)) ||
    Boolean(type && /demo|mock|sample|placeholder/.test(type))
  );
};

const canRenderTenantCatalogProduct = (
  product: ProductDetails,
  tenantSlug: string,
  isAdmin: boolean,
  tenantInfo?: TenantPublicInfo | null,
  userInfo?: unknown,
): boolean => {
  if (!belongsToTenant(product, tenantSlug)) return false;
  if (!matchesTenantVertical(product, tenantInfo, userInfo)) return false;
  if (isMarkedAsNonRealProduct(product)) return false;
  if (!isAdmin && product.disponible === false) return false;
  return hasRealCartId(product) || Boolean(product.external_url);
};

const productMatchesSearch = (product: ProductDetails, searchTerm: string): boolean => {
  const query = plano(searchTerm).trim();
  if (!query) return true;

  return [
    product.nombre,
    product.descripcion,
    product.categoria,
    product.sku,
    product.marca,
    product.presentacion,
  ].some((value) => typeof value === 'string' && plano(value).includes(query));
};

/** The backend says «compra» for a plain sale and older rows say «venta»: the same thing for the shopper. */
const modalidadDe = (product: ProductDetails) => {
  const m = (product.modalidad ?? 'venta').toLowerCase();
  if (m === 'compra' || m === '') return 'venta';
  if (m === 'canje') return 'puntos';
  return m === 'donación' ? 'donacion' : m;
};

const POR_TANDA = 12;

export default function ProductCatalog({ tenantSlug: propTenantSlug }: ProductCatalogProps) {
  const [allProducts, setAllProducts] = useState<ProductDetails[]>([]);
  const [filteredProducts, setFilteredProducts] = useState<ProductDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('todos');
  const [selectedModality, setSelectedModality] = useState<'todos' | 'venta' | 'puntos' | 'donacion'>('todos');
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importLoading, setImportLoading] = useState(false);
  const { currentSlug, tenant } = useTenant();
  const { user } = useUser();
  const navigate = useNavigate();
  const cartCount = useCartCount();
  const effectiveTenantSlug = useMemo(
    () => propTenantSlug ?? currentSlug ?? user?.tenantSlug ?? null,
    [propTenantSlug, currentSlug, user?.tenantSlug],
  );
  const { points: pointsBalance, requiresAuth: pointsRequireAuth, error: pointsError } = usePointsBalance({
    enabled: !!user,
    tenantSlug: effectiveTenantSlug,
  });
  const [showPointsAuthPrompt, setShowPointsAuthPrompt] = useState(false);
  const [pointsAuthMessage, setPointsAuthMessage] = useState<string>('Para usar tus puntos tenés que iniciar sesión o registrarte.');

  const catalogPath = buildTenantPath('/productos', effectiveTenantSlug);
  const cartPath = buildTenantPath('/cart', effectiveTenantSlug);
  const loginPath = buildTenantPath('/login', effectiveTenantSlug);
  const registerPath = buildTenantPath('/register', effectiveTenantSlug);
  const numberFormatter = useMemo(() => new Intl.NumberFormat('es-AR'), []);
  const productsApiPath = useMemo(
    () => effectiveTenantSlug
      ? `/api/public/tenants/${encodeURIComponent(effectiveTenantSlug)}/catalog`
      : '',
    [effectiveTenantSlug],
  );

  const shouldShowLiveLoyalty = !!user;
  const isAdmin = useMemo(() => {
    const r = user?.rol?.toLowerCase();
    return r === 'admin' || r === 'super_admin' || r === 'empleado';
  }, [user?.rol]);

  const sharedRequestOptions = useMemo(
    () => ({
      suppressPanel401Redirect: true,
      tenantSlug: effectiveTenantSlug ?? undefined,
      sendAnonId: true,
    }) as const,
    [effectiveTenantSlug],
  );

  useEffect(() => {
    setLoading(true);
    setError(null);

    if (!effectiveTenantSlug) {
      setAllProducts([]);
      setFilteredProducts([]);
      setError('No se pudo resolver el comercio para cargar el catálogo real.');
      setLoading(false);
      return;
    }

    apiFetch<unknown>(productsApiPath, sharedRequestOptions)
      .then((data) => {
          let normalized = normalizeProductsPayload(data, 'ProductCatalog')
            .map((item) => enhanceProductDetails({ ...item, origen: 'api' as const }));

          normalized = normalized.filter((item) =>
            canRenderTenantCatalogProduct(item, effectiveTenantSlug, isAdmin, tenant, user),
          );

        setAllProducts(normalized);
        setFilteredProducts(normalized);
      })
      .catch((err: any) => {
        setError(getErrorMessage(err, 'No pudimos cargar los productos. Intentá de nuevo más tarde.'));
      })
      .finally(() => setLoading(false));
  }, [effectiveTenantSlug, productsApiPath, sharedRequestOptions, isAdmin, tenant, user]);

  useEffect(() => {
    const normalizedCategory = selectedCategory.trim().toLowerCase();

    const filtered = allProducts.filter(product => {
      const matchesCategory =
        normalizedCategory === 'todos' ||
        (!!product.categoria && product.categoria.trim().toLowerCase() === normalizedCategory);

      const modality = modalidadDe(product);
      const matchesModality =
        selectedModality === 'todos' ||
        modality === selectedModality;

      return productMatchesSearch(product, searchTerm) && matchesCategory && matchesModality;
    });
    setFilteredProducts(filtered);
  }, [allProducts, searchTerm, selectedCategory, selectedModality]);

  const [cuantos, setCuantos] = useState(POR_TANDA);
  useEffect(() => setCuantos(POR_TANDA), [searchTerm, selectedCategory, selectedModality]);
  const conFotos = allProducts.some((product) => Boolean(product.imagen_url));
  const modalidades = useMemo(() => new Set(allProducts.map(modalidadDe)), [allProducts]);

  const categories = useMemo(() => {
    const unique = new Map<string, string>();
    allProducts.forEach((product) => {
      if (product.categoria) {
        const normalized = product.categoria.trim().toLowerCase();
        if (normalized && !unique.has(normalized)) {
          unique.set(normalized, product.categoria.trim());
        }
      }
    });
    return Array.from(unique.entries()).map(([value, label]) => ({ value, label }));
  }, [allProducts]);

  const handleToggleAvailability = async (product: ProductDetails) => {
    if (!effectiveTenantSlug || !product.id) return;
    const newStatus = !product.disponible;
    const originalProducts = [...allProducts];

    // Optimistic update
    setAllProducts(prev => prev.map(p => p.id === product.id ? { ...p, disponible: newStatus } : p));

    try {
        // Use PUT to update the product. Assuming generic product update endpoint.
        await apiFetch(`/api/${effectiveTenantSlug}/productos/${product.id}`, {
            method: 'PUT',
            body: { disponible: newStatus },
            tenantSlug: effectiveTenantSlug
        });
        toast.success("Producto actualizado", { description: `Disponibilidad cambiada a: ${newStatus ? 'Disponible' : 'No disponible'}` });
    } catch (err) {
        // Revert on error
        setAllProducts(originalProducts);
        toast.error("Error", { description: "No se pudo actualizar el producto." });
        console.error("Failed to toggle availability", err);
    }
  };

  const handleImportCatalog = async () => {
    if (!effectiveTenantSlug || !importFile) return;
    setImportLoading(true);
    const toastId = toast.loading("Subiendo catálogo...", { description: "Por favor espere." });

    try {
      const formData = new FormData();
      formData.append('archivo', importFile);

      await apiClient.adminImportCatalog(effectiveTenantSlug, formData);

      toast.loading("Procesando y actualizando IA...", { id: toastId, description: "Esto puede tomar unos momentos." });
      setIsImportOpen(false);
      setImportFile(null);

      // Poll for completion
      const pollInterval = setInterval(async () => {
          try {
              const statusData = await apiClient.adminGetCatalogSyncStatus(effectiveTenantSlug);
              const pct = Math.round(statusData.progress * 100);

              if (statusData.status === 'completed') {
                  clearInterval(pollInterval);
                  setImportLoading(false);
                  toast.success("Catálogo actualizado", { id: toastId, description: "La búsqueda en el catálogo ya está lista." });
                  setTimeout(() => window.location.reload(), 1500);
              } else if (statusData.status === 'failed' || statusData.status === 'error') {
                  clearInterval(pollInterval);
                  setImportLoading(false);
                  toast.error("No pudimos procesar el archivo", { id: toastId, description: statusData.message || "Revisá el formato del archivo e intentá de nuevo." });
              } else {
                  toast.loading(`Actualizando IA (${pct}%)...`, { id: toastId });
              }
          } catch (e) {
              console.warn("Poll error", e);
          }
      }, 2000);

      // Safety timeout (5 minutes)
      setTimeout(() => {
          clearInterval(pollInterval);
          if (importLoading) {
             setImportLoading(false);
             toast.dismiss(toastId);
          }
      }, 300000);

    } catch (error) {
      console.error('Import failed', error);
      toast.error("Error de subida", { id: toastId, description: "No se pudo subir el archivo." });
      setImportLoading(false);
    }
  };

  const handleAddToCart = async (product: ProductDetails, options: AddToCartOptions) => {
    const isPointsProduct = (product.modalidad ?? '').toString().toLowerCase() === 'puntos';

    if (isPointsProduct && !user) {
      setPointsAuthMessage('Para usar tus puntos tenés que iniciar sesión o registrarte.');
      setShowPointsAuthPrompt(true);
      return;
    }

    const unitsPerCase = product.unidades_por_caja && product.unidades_por_caja > 0
        ? product.unidades_por_caja
        : 1;

    const quantity = Math.max(1, Math.floor(options.quantity));
    const mode = options.mode === 'case' && product.precio_por_caja && product.unidades_por_caja
        ? 'case'
        : 'unit';

    const totalUnits = mode === 'case' ? quantity * unitsPerCase : quantity;
    const quantityLabel = `${quantity} ${mode === 'case' ? 'caja(s)' : 'unidad(es)'}`;

    try {
      const shouldUseLocalCart = !effectiveTenantSlug;

      if (shouldUseLocalCart) {
        toast.error('No se pudo resolver el comercio', { description: 'Necesitamos el comercio real para guardar el carrito.' });
        return;
      }

      // Use the backend cart only; no local cart is created here.
      if (effectiveTenantSlug) {
          const catalogItemId = getProductCartId(product);
          if (!catalogItemId || !hasRealCartId(product)) {
            toast.error('Producto no disponible', { description: 'Este ítem no tiene un identificador de catálogo válido para comprar.' });
            return;
          }

          await addMarketItem(effectiveTenantSlug, {
              catalogo_item_id: catalogItemId,
              catalog_item_id: catalogItemId,
              productId: catalogItemId,
              quantity: totalUnits,
              cantidad: totalUnits,
          });
          toast.success('Producto agregado', {
            description: `${product.nombre} ya está en tu carrito.`,
            position: 'top-center', // the cart bar lives at the bottom
            action: { label: 'Ver carrito', onClick: () => navigate(cartPath) },
          });
      }

    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        const code = err.body?.code || err.body?.error_code || err.body?.errorCode;
        if (code === 'REQUIERE_LOGIN_PUNTOS') {
          setPointsAuthMessage('Para usar tus puntos tenés que iniciar sesión o registrarte.');
          setShowPointsAuthPrompt(true);
          return;
        }
      }
      toast.error("Error", { description: `No se pudo agregar ${product.nombre} al carrito.` });
      console.error("Error agregando al carrito:", err);
    }
  };

  useEffect(() => {
    if (pointsRequireAuth) {
      setShowPointsAuthPrompt(true);
    }
  }, [pointsRequireAuth]);

  if (loading) {
    return (
      <div role="status" className="flex flex-col items-center justify-center min-h-[calc(100vh-200px)] p-4 text-muted-foreground">
        <Loader2 aria-hidden="true" className="h-12 w-12 animate-spin motion-reduce:animate-none text-primary mb-4" />
        <p className="text-lg">Cargando productos...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="flex flex-col items-center justify-center min-h-[calc(100vh-200px)] p-4 text-center text-destructive">
        <AlertTriangle aria-hidden="true" className="h-12 w-12 mb-4" />
        <h1 className="text-lg font-semibold">No pudimos cargar el catálogo</h1>
        <p className="max-w-md text-muted-foreground">{error}</p>
        <Button onClick={() => window.location.reload()} className="mt-4">Reintentar</Button>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4 md:p-6">
      <header className="mb-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold text-foreground sm:text-3xl">Nuestro catálogo</h1>
          <div className="flex gap-2">
            {isAdmin && (
              <Dialog open={isImportOpen} onOpenChange={setIsImportOpen}>
                <Button variant="outline" onClick={() => setIsImportOpen(true)}>
                  <UploadCloud className="mr-2 h-4 w-4" /> Importar
                </Button>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Importar catálogo</DialogTitle>
                    <DialogDescription>Subí un archivo CSV o Excel para actualizar tus productos de una sola vez.</DialogDescription>
                  </DialogHeader>
                  <div className="grid w-full items-center gap-4 py-4">
                    <div
                      className={`
                        border-2 border-dashed rounded-xl p-8 text-center transition-colors cursor-pointer
                        ${importFile ? 'border-primary bg-primary/5' : 'border-muted-foreground/25 hover:border-primary/50 hover:bg-muted/30'}
                      `}
                      onClick={() => document.getElementById('catalog-file')?.click()}
                    >
                      <div className="flex flex-col items-center gap-3">
                        <div className="p-3 bg-background rounded-full shadow-sm border">
                          <UploadCloud className={`h-6 w-6 ${importFile ? 'text-primary' : 'text-muted-foreground'}`} />
                        </div>
                        <div className="space-y-1">
                          <p className="text-sm font-medium text-foreground">
                            {importFile ? importFile.name : "Hacé clic para seleccionar un archivo"}
                          </p>
                          {!importFile && (
                            <p className="text-xs text-muted-foreground">
                              Soporta CSV, Excel (.xlsx, .xls)
                            </p>
                          )}
                        </div>
                      </div>
                      <Input
                        id="catalog-file"
                        type="file"
                        className="hidden"
                        accept=".csv, .xlsx, .xls"
                        onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                      />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setIsImportOpen(false)}>Cancelar</Button>
                    <Button onClick={handleImportCatalog} disabled={!importFile || importLoading}>
                      {importLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                      Importar
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            )}
            <Button asChild variant="outline" className="relative min-h-11 sm:min-h-10">
              <Link to={cartPath} className="inline-flex items-center">
                <ShoppingCart className="mr-2 h-4 w-4" />
                Ver carrito
                {cartCount > 0 && (
                  <span className="ml-2 inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-full bg-primary text-primary-foreground text-xs px-2">
                    {cartCount}
                  </span>
                )}
              </Link>
            </Button>
          </div>
        </div>
        {shouldShowLiveLoyalty && (
          <div className="w-full mb-4 rounded-lg border border-border bg-card p-4 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <p className="text-sm text-muted-foreground">Saldo de puntos</p>
              <p className="text-xl font-bold text-primary">{numberFormatter.format(pointsBalance)} pts</p>
            </div>
            <div className="md:col-span-2">
              <p className="text-sm text-muted-foreground mb-2">Subí una nota de pedido para armar el carrito automáticamente.</p>
              <UploadOrderFromFile onCartUpdated={() => toast.success('Carrito actualizado', { description: 'Revisá tu carrito para confirmar los items detectados.' })} />
            </div>
          </div>
        )}
        {!user && modalidades.has('puntos') && (
          <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-dashed border-primary/30 bg-card px-4 py-2 text-sm">
            <p className="flex-1 basis-60 text-muted-foreground">Iniciá sesión para ver tu saldo de puntos y canjear productos.</p>
            <div className="flex gap-2">
              <Button asChild variant="default" size="sm" className="min-h-11 sm:min-h-9">
                <Link to={loginPath}>Iniciar sesión</Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="min-h-11 sm:min-h-9">
                <Link to={registerPath}>Crear cuenta</Link>
              </Button>
            </div>
          </div>
        )}
        {pointsError && shouldShowLiveLoyalty && (
          <div className="w-full mb-4 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-destructive text-sm shadow-sm">
            {pointsError}
          </div>
        )}
        <div className="relative">
          <Search aria-hidden="true" className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Buscar productos"
            placeholder="Buscar productos"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="h-11 w-full pl-10 text-base"
          />
        </div>
        {categories.length > 1 ? (
          <div className="mt-2">
            <CategoriasTienda categorias={categories} elegida={selectedCategory} onElegir={setSelectedCategory} todas="todos" />
          </div>
        ) : null}
        {/* Only when there is really more than one way to get things. */}
        {modalidades.size > 1 ? (
          <div role="group" aria-label="Cómo conseguirlo" className="mt-2 flex flex-wrap gap-2">
            {[
              { value: 'todos', label: 'Todas las modalidades' },
              { value: 'venta', label: 'Compra' },
              { value: 'puntos', label: 'Canje con puntos' },
              { value: 'donacion', label: 'Donación' },
            ].filter((option) => option.value === 'todos' || modalidades.has(option.value)).map((option) => (
              <Button
                key={option.value}
                variant={selectedModality === option.value ? 'default' : 'outline'}
                size="sm"
                className="min-h-11 sm:min-h-9"
                aria-pressed={selectedModality === option.value}
                onClick={() => setSelectedModality(option.value as typeof selectedModality)}
              >
                {option.label}
              </Button>
            ))}
          </div>
        ) : null}
      </header>

      {filteredProducts.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
          {filteredProducts.slice(0, cuantos).map((product) => (
            <div key={product.id} className="relative min-w-0">
                {isAdmin && (
                    <div className="absolute top-2 right-2 z-10 bg-background/90 p-1.5 rounded-full border shadow-sm flex items-center gap-2">
                        <Label htmlFor={`avail-${product.id}`} className="sr-only">Disponible</Label>
                        <Switch
                            id={`avail-${product.id}`}
                            checked={product.disponible !== false}
                            onCheckedChange={() => handleToggleAvailability(product)}
                            className="scale-75"
                        />
                        <span className="text-xs font-semibold text-muted-foreground">{product.disponible === false ? 'Oculto' : 'Visible'}</span>
                    </div>
                )}
                <div className={product.disponible === false ? 'h-full opacity-60 grayscale' : 'h-full'}>
                    <ProductCard
                    product={product}
                    onAddToCart={handleAddToCart}
                    short={!conFotos}
                    />
                </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-12">
          <Search className="mx-auto h-16 w-16 text-muted-foreground mb-4" />
          <p className="text-xl text-muted-foreground">
            {allProducts.length > 0 ? "No se encontraron productos para tu búsqueda." : "Aún no hay productos en el catálogo."}
          </p>
          {allProducts.length > 0 && searchTerm && (
             <p className="text-sm text-muted-foreground mt-2">Intentá con otros términos de búsqueda.</p>
          )}
        </div>
      )}

      {filteredProducts.length > cuantos ? (
        <div className="mt-4 flex justify-center">
          <Button type="button" variant="outline" className="min-h-11 w-full sm:w-auto sm:px-8" onClick={() => setCuantos((n) => n + POR_TANDA * 2)}>
            Ver más productos ({cuantos} de {filteredProducts.length})
          </Button>
        </div>
      ) : null}
      <BarraCarrito cantidad={cartCount} href={cartPath} />

      <Dialog open={showPointsAuthPrompt} onOpenChange={setShowPointsAuthPrompt}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Iniciá sesión para usar tus puntos</DialogTitle>
            <DialogDescription>{pointsAuthMessage}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex flex-col sm:flex-row sm:justify-end gap-2">
            <Button asChild variant="default">
              <Link to={loginPath}>Iniciar sesión</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to={registerPath}>Crear cuenta</Link>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
