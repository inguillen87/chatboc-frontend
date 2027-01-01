import React from 'react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { MarketProduct } from '@/types/market';
import ProductPlaceholder from './ProductPlaceholder';
import { displayMarketPrice } from '@/utils/currency';
import { getMarketCommercialValidation } from '@/utils/marketValidation';

import { Check, ExternalLink, MessageCircle, Share2, ShoppingBag, Sparkles, Star } from 'lucide-react';

const MODALITY_LABELS: Record<string, string> = {
  canje: 'Canje', puntos: 'Canje', donacion: 'Donación', 'donación': 'Donación', inscripcion: 'Inscripción',
};

/** Short badge for anything that is not a plain sale; unknown values are shown as sent. */
const marketModalityLabel = (modality: string | null | undefined): string | null => {
  const key = (modality ?? '').trim().toLowerCase();
  if (!key || ['venta', 'compra', 'sale'].includes(key)) return null;
  return MODALITY_LABELS[key] ?? modality ?? null;
};

interface ProductCardProps {
  product: MarketProduct;
  /** Where the photo and the name lead: the product page. */
  detailHref?: string;
  onAdd: (productId: string) => void;
  onConsult?: (product: MarketProduct, reason?: string | null) => void;
  isAdding?: boolean;
  /** Units of this product already in the cart. */
  inCart?: number;
  /** Lower drawing when nothing in the list has a photo. */
  short?: boolean;
}

export default function ProductCard({ product, onAdd, onConsult, isAdding, detailHref, inCart = 0, short = false }: ProductCardProps) {
  const [justAdded, setJustAdded] = React.useState(false);
  const addedTimer = React.useRef<number | undefined>(undefined);
  React.useEffect(() => () => window.clearTimeout(addedTimer.current), []);
  const [shareNote, setShareNote] = React.useState<string | null>(null);
  // Share the store's own product page when the catalog has no share link:
  // the phone's share sheet when there is one, otherwise copy the link.
  const shareProduct = async () => {
    if (product.whatsappShareUrl) { window.open(product.whatsappShareUrl, '_blank', 'noopener,noreferrer'); return; }
    if (product.publicUrl) { window.open(product.publicUrl, '_blank', 'noopener,noreferrer'); return; }
    if (!detailHref) return;
    const url = new URL(detailHref, window.location.origin).toString();
    try {
      if (typeof navigator.share === 'function') { await navigator.share({ title: product.name, url }); return; }
      await navigator.clipboard.writeText(url);
      setShareNote('Link copiado');
      window.setTimeout(() => setShareNote(null), 2500);
    } catch {
      /* The person closed the share sheet or the clipboard is unavailable. */
    }
  };
  const currency = (product.currency ?? 'ARS').toUpperCase();
  // A redemption shows its points once («6.000 pts»), not also as «PTS 6.000».
  const displayPrice = product.points && (currency === 'PTS' || !product.price)
    ? ''
    : displayMarketPrice(product.priceText, product.price, currency) ?? '';
  const [imageFailed, setImageFailed] = React.useState(false);
  const modalityLabel = marketModalityLabel(product.modality);
  const hasRating = typeof product.rating === 'number' && typeof product.ratingCount === 'number';
  const validation = getMarketCommercialValidation(product, product.inventory);
  const canAddToCart = validation.canStartCheckout && product.disponible !== false;

  return (
    <Card className="relative flex h-full flex-col overflow-hidden shadow-sm transition hover:shadow-md">
      {product.imageUrl && !imageFailed ? (
        <div className="group relative aspect-square w-full overflow-hidden bg-muted">
          {detailHref ? <Link to={detailHref} tabIndex={-1} aria-hidden="true" className="absolute inset-0 z-[1]" /> : null}
          <img
            src={product.imageUrl}
            alt={product.imageAlt || product.name}
            className="h-full w-full object-cover transition duration-500 ease-out group-hover:scale-[1.03]"
            loading="lazy"
            onError={() => setImageFailed(true)}
          />
          {product.galleryUrls?.length ? (
            <span className="absolute bottom-3 right-3 rounded-full bg-black/65 px-2 py-1 text-xs font-medium text-white">
              {product.galleryUrls.length} fotos
            </span>
          ) : null}
          {product.promoInfo ? (
            <span className="absolute left-3 top-3 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-amber-700 shadow-sm">
              <Sparkles className="mr-1 inline h-3.5 w-3.5" /> {product.promoInfo}
            </span>
          ) : null}
        </div>
      ) : (
        <div className={`${short ? 'aspect-[5/3]' : 'aspect-square'} w-full`} role="img" aria-label={product.category ? `${product.name}, ${product.category}` : product.name}>
          <ProductPlaceholder category={product.category} />
        </div>
      )}

      {inCart > 0 ? (
        <span className="absolute right-2 top-2 z-[2] inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground shadow">
          <Check className="h-3.5 w-3.5" aria-hidden="true" /> {inCart} en el carrito
        </span>
      ) : null}

      <CardHeader className="space-y-1 p-3 pb-1 sm:p-4 sm:pb-1">
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="line-clamp-2 text-sm font-semibold leading-snug sm:text-base">
            {detailHref ? (
              <Link to={detailHref} className="hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm">
                {product.name}
              </Link>
            ) : product.name}
          </CardTitle>
          {modalityLabel ? (
            <Badge variant="outline" className="whitespace-nowrap text-xs">
              {modalityLabel}
            </Badge>
          ) : null}
        </div>
        {hasRating ? (
          <div className="flex items-center gap-1 text-sm text-amber-600">
            <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
            <span className="font-semibold">{product.rating?.toFixed(1)}</span>
            <span className="text-xs text-muted-foreground">({product.ratingCount})</span>
          </div>
        ) : null}
      </CardHeader>

      <CardContent className="flex flex-wrap items-center gap-2 px-3 pb-3 pt-0 sm:px-4">
        {displayPrice ? <div className="text-lg font-bold text-primary sm:text-xl">{displayPrice}</div> : null}
        {product.points ? (
          <Badge variant="secondary" className="text-sm font-medium">
            {product.points.toLocaleString('es-AR')} pts
          </Badge>
        ) : null}
      </CardContent>

      <CardFooter className="mt-auto flex flex-col gap-2 p-3 pt-0 sm:p-4 sm:pt-0">
        <div className="flex w-full gap-2">
          {product.checkout_type === 'mercadolibre' && product.external_url && canAddToCart ? (
            <Button
              className="w-full bg-[#FFE600] font-semibold text-[#2D3277] transition-all hover:scale-105 hover:bg-[#FDD835] hover:shadow-md"
              asChild
            >
              <a href={product.external_url} target="_blank" rel="noopener noreferrer">
                Ver en ML
                <ExternalLink className="ml-2 h-4 w-4" />
              </a>
            </Button>
          ) : product.checkout_type === 'tiendanube' && product.external_url && canAddToCart ? (
            <Button
              className="w-full bg-[#2D3277] font-semibold text-white transition-all hover:scale-105 hover:bg-[#1E2150] hover:shadow-md"
              asChild
            >
              <a href={product.external_url} target="_blank" rel="noopener noreferrer">
                Ver en Tienda
                <ExternalLink className="ml-2 h-4 w-4" />
              </a>
            </Button>
          ) : (
            <Button
              className="min-h-11 min-w-0 flex-1 px-2 sm:min-h-10 sm:px-4 [&_svg]:mr-1.5"
              onClick={() => {
                if (canAddToCart) {
                  onAdd(product.id);
                  setJustAdded(true);
                  window.clearTimeout(addedTimer.current);
                  addedTimer.current = window.setTimeout(() => setJustAdded(false), 2000);
                  return;
                }
                onConsult?.(product, validation.reason);
              }}
              disabled={isAdding || (!canAddToCart && !onConsult)}
              title={!canAddToCart && validation.reason ? validation.reason : undefined}
            >
              {justAdded && !isAdding ? <Check aria-hidden="true" className="hidden h-4 w-4 min-[440px]:block" /> : canAddToCart ? <ShoppingBag aria-hidden="true" className="hidden h-4 w-4 min-[440px]:block" /> : <MessageCircle aria-hidden="true" className="hidden h-4 w-4 min-[440px]:block" />}
              <span aria-live="polite">
                {isAdding ? 'Agregando…' : justAdded ? 'Agregado' : canAddToCart ? 'Agregar' : 'Consultar'}
              </span>
            </Button>
          )}
          <Button
            className="h-11 w-10 shrink-0 sm:h-10"
            variant="outline"
            size="icon"
            onClick={() => { void shareProduct(); }}
            disabled={!product.publicUrl && !product.whatsappShareUrl && !detailHref}
            aria-label={shareNote ?? `Compartir ${product.name}`}
            title={shareNote ?? 'Compartir'}
          >
            {shareNote ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />}
          </Button>
        </div>
        {!canAddToCart && validation.reason ? (
          <p className="text-xs text-muted-foreground">{validation.reason}</p>
        ) : null}
      </CardFooter>
    </Card>
  );
}
