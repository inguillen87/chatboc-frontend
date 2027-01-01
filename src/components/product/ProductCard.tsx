import React, { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardFooter, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { displayMarketPrice, formatCurrency } from '@/utils/currency';
import { getMarketCommercialValidation } from '@/utils/marketValidation';
import { ShoppingCart, ExternalLink, Minus, Plus } from 'lucide-react';
import ProductPlaceholder from '@/components/market/ProductPlaceholder';
import { useMovimientoReducido } from '@/hooks/useMovimientoReducido';
import { motion, AnimatePresence } from 'framer-motion';

// Interfaz detallada del producto
export interface ProductDetails {
  id: number | string;
  catalogo_item_id?: number | string | null;
  catalog_item_id?: number | string | null;
  product_id?: number | string | null;
  item_id?: number | string | null;
  tenant_slug?: string | null;
  tenant?: string | null;
  owner_slug?: string | null;
  tenant_id?: number | string | null;
  nombre: string;
  descripcion?: string | null;
  precio_unitario: number;
  precio_puntos?: number | null;
  precio_anterior?: number | null;
  imagen_url?: string | null;
  presentacion?: string | null;
  categoria?: string | null;
  badge?: string | null;
  badge_variant?: 'default' | 'secondary' | 'destructive' | 'outline' | 'success' | 'warning';
  stock_disponible?: number | null;
  stock_quantity?: number | null;
  stock_status?: string | null;
  available_to_sell?: boolean | null;
  amount_validated?: boolean | null;
  inventory?: Record<string, unknown> | null;
  unidad_medida?: string | null;
  sku?: string | null;
  marca?: string | null;
  precio_por_caja?: number | null;
  unidades_por_caja?: number | null;
  promocion_activa?: string | null;
  promocion_info?: string | null;
  precio_texto?: string | null;
  moneda?: string | null;
  talles?: string[] | null;
  colores?: string[] | null;
  precio_mayorista?: number | null;
  cantidad_minima_mayorista?: number | null;
  modalidad?: 'venta' | 'puntos' | 'donacion' | string | null;
  instrucciones_entrega?: string | null;
  origen?: 'api' | 'demo';
  disponible?: boolean;
  // Mirror Catalog fields
  checkout_type?: 'mercadolibre' | 'tiendanube' | 'chatboc' | null;
  external_url?: string | null;
  source_payload?: Record<string, unknown>;
}

export interface AddToCartOptions {
  quantity: number;
  mode: 'unit' | 'case';
}

interface ProductCardProps {
  product: ProductDetails;
  onAddToCart: (product: ProductDetails, options: AddToCartOptions) => void; // Callback para añadir al carrito
  /** Lower drawing when nothing in the list has a photo. */
  short?: boolean;
}

const MotionButton = motion(Button);

const ProductCard: React.FC<ProductCardProps> = ({ product, onAddToCart, short = false }) => {
  const quieto = useMovimientoReducido();
  const {
    nombre,
    descripcion,
    precio_unitario,
    precio_puntos,
    precio_anterior,
    imagen_url,
    presentacion,
    badge,
    badge_variant = 'secondary', // default badge variant
    stock_disponible,
    unidad_medida,
    marca,
    precio_por_caja,
    unidades_por_caja,
    promocion_activa,
    promocion_info,
    precio_texto,
    moneda,
    precio_mayorista,
    cantidad_minima_mayorista,
    modalidad: modalidadRaw,
    checkout_type,
    external_url,
  } = product;

  const modalidad = typeof modalidadRaw === 'string' ? modalidadRaw.toLowerCase() : 'venta';
  const isDonation = modalidad === 'donacion';
  const isPoints = modalidad === 'puntos';
  const modalityBadgeLabel = isDonation ? 'Donación' : isPoints ? 'Canje' : '';
  const pointsValue = isPoints
    ? Number.isFinite(Number(precio_puntos)) && precio_puntos !== null
      ? Number(precio_puntos)
      : Math.max(Math.round(precio_unitario || 0), 0)
    : null;

  const hasStock = typeof stock_disponible === 'number' && stock_disponible > 0;
  const validation = getMarketCommercialValidation(product, product.source_payload, product.inventory);
  const canAddToCart = validation.canStartCheckout && product.disponible !== false && stock_disponible !== 0;
  const stockText = typeof stock_disponible === 'number'
    ? `${stock_disponible} ${unidad_medida || 'disponible(s)'}`
    : (stock_disponible === null || stock_disponible === undefined) ? null : 'No disponible';
  const currency = moneda || 'ARS';
  // «1680» is shown as «$ 1.680»; a written price («Consultar») stays as the shop wrote it.
  const unitPriceLabel = displayMarketPrice(precio_texto, precio_unitario, currency) ?? formatCurrency(precio_unitario, currency);

  const [mode, setMode] = useState<'unit' | 'case'>(
    precio_por_caja && unidades_por_caja ? 'case' : 'unit'
  );
  const [quantity, setQuantity] = useState<number>(1);
  const [lastAddedQty, setLastAddedQty] = useState<number>(1);
  const [addedFeedback, setAddedFeedback] = useState(false);

  const casePriceLabel = useMemo(() => {
    if (!precio_por_caja || !unidades_por_caja) return null;
    return `${formatCurrency(precio_por_caja, currency)} por ${unidades_por_caja} unidades`;
  }, [precio_por_caja, unidades_por_caja]);

  const wholesaleLabel = useMemo(() => {
    if (!precio_mayorista || !cantidad_minima_mayorista) return null;
    return `Mayorista: ${formatCurrency(precio_mayorista, currency)} (mín. ${cantidad_minima_mayorista} ${cantidad_minima_mayorista === 1 ? 'caja' : 'cajas'})`;
  }, [cantidad_minima_mayorista, currency, precio_mayorista]);

  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [product.imagen_url]);

  const handleAddToCartClick = () => {
    if (quantity <= 0) return;
    const added = quantity;
    onAddToCart(product, { quantity: added, mode });
    setLastAddedQty(added);
    setQuantity(1);
    setAddedFeedback(true);
    setTimeout(() => setAddedFeedback(false), 900);
  };

  const isExternalCheckout = (checkout_type === 'mercadolibre' || checkout_type === 'tiendanube') && external_url && canAddToCart;

  return (
    <Card className="relative flex h-full w-full flex-col overflow-hidden bg-card shadow-sm transition-shadow duration-300 hover:shadow-md">
      <CardHeader className="p-0 relative">
        {imagen_url && !imageFailed ? (
          <img
            src={imagen_url}
            alt={nombre}
            loading="lazy"
            onError={() => setImageFailed(true)}
            className="aspect-square w-full object-cover"
          />
        ) : (
          <div className={`${short ? 'aspect-[5/3]' : 'aspect-square'} w-full`}>
            <ProductPlaceholder category={product.categoria} />
          </div>
        )}
        {badge && (
          <Badge variant={badge_variant} className="absolute top-2 right-2">
            {badge}
          </Badge>
        )}
        {/* A plain sale needs no sign: only what is different gets one. */}
        {isDonation || isPoints ? (
          <Badge variant={isDonation ? 'success' : 'secondary'} className="absolute left-2 top-2">{modalityBadgeLabel}</Badge>
        ) : null}
        <AnimatePresence>
          {addedFeedback && (
            <motion.div
              initial={{ opacity: 0, scale: 0.8, y: -6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.8, y: -6 }}
              transition={{ duration: 0.18 }}
              className="absolute top-3 left-3 rounded-full bg-primary text-primary-foreground text-xs px-3 py-1 shadow"
            >
              +{lastAddedQty} agregado
            </motion.div>
          )}
        </AnimatePresence>
      </CardHeader>

      <CardContent className="flex-grow p-3 sm:p-4">
        <CardTitle className="mb-1 line-clamp-2 text-sm font-semibold leading-snug text-foreground sm:text-base" title={nombre}>
          {nombre}
        </CardTitle>

        {presentacion && presentacion !== 'NaN' && presentacion.trim().length > 2 && (
          <p className="text-xs text-muted-foreground mb-1">{presentacion}</p>
        )}

        {descripcion && (
          <CardDescription className="text-sm text-muted-foreground mb-2 line-clamp-2">
            {descripcion}
          </CardDescription>
        )}

        {marca && (
          <p className="text-xs text-muted-foreground mb-2">Marca: {marca}</p>
        )}

        {stockText && (
           <p className={`text-xs mb-2 ${hasStock ? 'text-green-700 dark:text-green-300' : 'text-red-700 dark:text-red-300'}`}>
             Stock: {stockText}
           </p>
        )}

        {casePriceLabel && (
          <p className="text-xs text-muted-foreground mb-1">{casePriceLabel}</p>
        )}

        {wholesaleLabel && (
          <p className="text-xs text-muted-foreground mb-1">{wholesaleLabel}</p>
        )}

        {promocion_activa && (
          <Badge variant="success" className="mt-2">{promocion_activa}</Badge>
        )}
        {promocion_info && !promocion_activa && (
          <Badge
            variant={promocion_info.includes('%') ? 'destructive' : 'secondary'}
            className="mt-2"
          >
            {promocion_info}
          </Badge>
        )}

        <div className="mt-2">
          {isDonation ? (
            <p className="text-lg font-semibold text-green-700 dark:text-green-300">Donación</p>
          ) : isPoints ? (
            <p className="text-xl font-bold text-primary">{pointsValue ?? 0} pts</p>
          ) : (
            <>
              <p className="text-xl font-bold text-primary">
                {unitPriceLabel}
              </p>
              {precio_anterior && precio_anterior > precio_unitario && (
                <span className="text-xs text-muted-foreground line-through">
                  {formatCurrency(precio_anterior, currency)}
                </span>
              )}
            </>
          )}
        </div>
      </CardContent>

      <CardFooter className="flex flex-col gap-2 p-3 pt-0 sm:p-4 sm:pt-0">
        {/* Unit or box: only when the product is sold both ways. */}
        {!isDonation && !isExternalCheckout && precio_por_caja && unidades_por_caja ? (
          <div className="flex flex-wrap gap-2">
            <Button
              variant={mode === 'unit' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setMode('unit')}
              disabled={!precio_unitario && !isPoints}
            >
              {isPoints ? `${pointsValue ?? 0} pts` : `${unitPriceLabel} c/u`}
            </Button>
            {precio_por_caja && unidades_por_caja && (
              <Button
                variant={mode === 'case' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setMode('case')}
              >
                {isPoints && pointsValue
                  ? `${pointsValue * (unidades_por_caja || 1)} pts caja`
                  : `${formatCurrency(precio_por_caja, currency)} caja`}
              </Button>
            )}
          </div>
        ) : null}

        {isExternalCheckout ? (
           <Button
             className="w-full"
             variant={checkout_type === 'mercadolibre' ? 'secondary' : 'default'}
             asChild
           >
             <a href={external_url || '#'} target="_blank" rel="noopener noreferrer">
                {checkout_type === 'mercadolibre' ? 'Comprar en Mercado Libre' : 'Comprar en Tienda Online'}
                <ExternalLink className="ml-2 h-4 w-4" />
             </a>
           </Button>
        ) : (
          <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center">
            {canAddToCart ? (
              <div role="group" aria-label={`Cantidad de ${nombre}`} className="flex items-center justify-between rounded-md border">
                <button type="button" aria-label="Uno menos" disabled={quantity <= 1} onClick={() => setQuantity((n) => Math.max(1, n - 1))}
                  className="flex h-11 w-11 items-center justify-center rounded-l-md hover:bg-muted disabled:opacity-40 sm:h-10 sm:w-8">
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </button>
                <span aria-live="polite" className="min-w-6 text-center text-sm font-semibold tabular-nums">{quantity}</span>
                <button type="button" aria-label="Uno más" onClick={() => setQuantity((n) => n + 1)}
                  className="flex h-11 w-11 items-center justify-center rounded-r-md hover:bg-muted sm:h-10 sm:w-8">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ) : null}
            <MotionButton
              onClick={handleAddToCartClick}
              disabled={!canAddToCart}
              title={!canAddToCart && validation.reason ? validation.reason : undefined}
              className="min-h-11 flex-1 px-3 sm:min-h-10"
              whileTap={quieto ? undefined : { scale: 0.96 }}
              animate={addedFeedback && !quieto ? { scale: [1, 1.05, 1], transition: { duration: 0.3 } } : undefined}
            >
              <ShoppingCart className="mr-2 h-4 w-4" />
              {isDonation
                ? 'Donar este ítem'
                : isPoints
                  ? `Canjear${pointsValue ? ` (${pointsValue} pts)` : ''}`
                  : mode === 'case'
                    ? 'Agregar cajas'
                    : canAddToCart ? 'Agregar' : 'Consultar'}
            </MotionButton>
          </div>
        )}
        {!canAddToCart && validation.reason ? (
          <p className="text-xs text-muted-foreground">{validation.reason}</p>
        ) : null}
      </CardFooter>
    </Card>
  );
};

export default ProductCard;
