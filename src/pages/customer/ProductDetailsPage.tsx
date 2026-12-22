import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Heart, Minus, Plus, ShieldCheck, Truck } from 'lucide-react';
import { useCatalogStore } from '@/store/useCatalogStore';
import { useCartStore } from '@/store/useCartStore';
import { useWishlistStore } from '@/store/useWishlistStore';
import { cn, formatCurrency, getColorImages, getDiscountedPrice, getPhotographedColors } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { SafeImage } from '@/components/common/SafeImage';
import { ProductCard } from '@/components/products/ProductCard';

export function ProductDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const products = useCatalogStore((s) => s.products);
  const addItem = useCartStore((s) => s.addItem);
  const { isWishlisted, toggleWishlist } = useWishlistStore();

  const product = products.find((p) => p.id === id);

  const availableColors = useMemo(
    () => (product ? getPhotographedColors(product.colors) : []),
    [product]
  );

  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [selectedColor, setSelectedColor] = useState(
    availableColors[0]?.name ?? ''
  );
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [quantity, setQuantity] = useState(1);
  const [addedFeedback, setAddedFeedback] = useState(false);

  useEffect(() => {
    if (!product) return;
    setSelectedImageIdx(0);
    const defaultColor = availableColors[0]?.name ?? '';
    setSelectedColor(defaultColor);

    // Pick first in-stock size for default photographed colour
    const firstAvailable = product.variants.find(
      (v) => v.colorName === defaultColor && v.stock > 0
    );
    setSelectedSize(firstAvailable?.size ?? '');
    setQuantity(1);
  }, [product?.id, availableColors.length]);

  // Whenever color changes, ensure selectedSize is valid or pick first available
  useEffect(() => {
    if (!product || !selectedColor) return;
    const currentVariant = product.variants.find(
      (v) => v.colorName === selectedColor && v.size === selectedSize
    );
    if (!currentVariant || currentVariant.stock === 0) {
      const firstAvailable = product.variants.find(
        (v) => v.colorName === selectedColor && v.stock > 0
      );
      setSelectedSize(firstAvailable?.size ?? '');
    }
    setQuantity(1);
  }, [selectedColor, product]);

  const activeVariant = useMemo(() => {
    if (!product) return undefined;
    return product.variants.find(
      (v) => v.colorName === selectedColor && v.size === selectedSize
    );
  }, [product, selectedColor, selectedSize]);

  const relatedProducts = useMemo(() => {
    if (!product) return [];
    return products
      .filter(
        (p) =>
          p.id !== product.id &&
          p.isAvailable &&
          getPhotographedColors(p.colors).length > 0 &&
          (p.segment === product.segment || p.category === product.category)
      )
      .slice(0, 4);
  }, [products, product]);

  if (!product || availableColors.length === 0) {
    return (
      <div className="mx-auto max-w-[1400px] px-4 py-24 text-center sm:px-6 lg:px-10">
        <h1 className="font-serif text-4xl text-cream">Silhouette Not Found</h1>
        <p className="mt-3 text-sm text-cream/70">
          This piece may have been archived or removed from the current collection.
        </p>
        <Button asChild variant="outline" className="mt-8">
          <Link to="/shop">Return to Shop</Link>
        </Button>
      </div>
    );
  }

  const finalPrice = getDiscountedPrice(product.price, product.discountPercent);
  const hasDiscount = (product.discountPercent ?? 0) > 0;
  const wishlisted = isWishlisted(product.id);
  const activeColorObj =
    availableColors.find((c) => c.name === selectedColor) ?? availableColors[0];

  const colorImages = getColorImages(activeColorObj);
  const colorHasAnyStock = product.variants.some(
    (v) => v.colorName === activeColorObj?.name && v.stock > 0
  );

  const handleSelectColor = (colorName: string) => {
    setSelectedColor(colorName);
    setSelectedImageIdx(0);
  };

  const handleAddToCart = () => {
    if (!activeVariant || activeVariant.stock <= 0 || !product.isAvailable) return;
    addItem({
      productId: product.id,
      name: product.name,
      image: colorImages[0] ?? '',
      size: activeVariant.size,
      colorName: activeVariant.colorName,
      colorHex: activeVariant.colorHex,
      unitPrice: finalPrice,
      quantity,
    });
    setAddedFeedback(true);
    setTimeout(() => setAddedFeedback(false), 2200);
  };

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-10 sm:px-6 lg:px-10">
      {/* Breadcrumb */}
      <Link
        to="/shop"
        className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-cream/65 hover:text-cream"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Collection
      </Link>

      <div className="mt-8 grid grid-cols-1 gap-12 lg:grid-cols-12">
        {/* Left: Colour-Specific Image Gallery */}
        <div className="lg:col-span-7 space-y-4">
          <div className="aspect-[4/3] w-full overflow-hidden bg-chocolate md:aspect-[4/5]">
            <SafeImage
              key={`${product.id}-${selectedColor}-${selectedImageIdx}`}
              src={colorImages[selectedImageIdx] ?? colorImages[0]}
              alt={`${product.name} in ${selectedColor}`}
              loading="eager"
              className="h-full w-full object-contain p-2 transition-opacity duration-300 md:p-3"
            />
          </div>

          {colorImages.length > 1 && (
            <div className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-2 md:grid md:grid-cols-4 md:overflow-visible md:pb-0">
              {colorImages.map((img, idx) => (
                <button
                  key={`${selectedColor}-${img}-${idx}`}
                  type="button"
                  onClick={() => setSelectedImageIdx(idx)}
                  className={cn(
                    'h-20 w-24 shrink-0 snap-start overflow-hidden border bg-chocolate transition-opacity md:h-auto md:w-auto md:aspect-square',
                    selectedImageIdx === idx
                      ? 'border-cream opacity-100'
                      : 'border-cream/15 opacity-60 hover:opacity-90'
                  )}
                >
                  <SafeImage
                    src={img}
                    alt={`${product.name} ${selectedColor} view ${idx + 1}`}
                    className="h-full w-full object-contain p-1"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Product Details & Variant Selection */}
        <div className="lg:col-span-5 space-y-8">
          <div className="border-b border-cream/15 pb-6">
            <p className="text-[11px] uppercase tracking-[0.24em] text-cream/60">
              {product.segment} · {product.category} · {product.collection}
            </p>
            <h1 className="mt-2 font-serif text-4xl font-normal text-cream sm:text-5xl">
              {product.name}
            </h1>
            <p className="mt-1.5 text-sm text-cream/70">{product.subtitle}</p>

            <div className="mt-5 flex items-baseline gap-3">
              <span className="text-2xl font-medium text-cream">
                {formatCurrency(finalPrice)}
              </span>
              {hasDiscount && (
                <>
                  <span className="text-base text-cream/45 line-through">
                    {formatCurrency(product.price)}
                  </span>
                  <span className="border border-cream/30 px-2 py-0.5 text-[10px] uppercase tracking-[0.18em] text-cream">
                    Save {product.discountPercent}%
                  </span>
                </>
              )}
            </div>
          </div>

          <p className="text-sm leading-relaxed text-cream/80">{product.description}</p>

          {/* Colour Selector (only photographed colours are shown) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] uppercase tracking-[0.2em] text-cream/65">
                Colour
              </span>
              <span className="text-xs text-cream">
                {selectedColor}
                {!colorHasAnyStock && ' — Out of Stock'}
              </span>
            </div>
            <div className="flex flex-wrap gap-3">
              {availableColors.map((color) => {
                const isSelected = color.name === selectedColor;
                const hasStock = product.variants.some(
                  (v) => v.colorName === color.name && v.stock > 0
                );
                return (
                  <button
                    key={color.name}
                    type="button"
                    onClick={() => handleSelectColor(color.name)}
                    className={cn(
                      'flex items-center gap-2.5 border px-4 py-2 text-xs transition-colors',
                      isSelected
                        ? 'border-cream bg-chocolate text-cream'
                        : 'border-cream/20 text-cream/70 hover:border-cream/60',
                      !hasStock && 'opacity-70'
                    )}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-cream/40"
                      style={{ backgroundColor: color.hex }}
                    />
                    <span>{color.name}</span>
                    {!hasStock && (
                      <span className="text-[10px] uppercase tracking-wider text-cream/50">
                        (Sold Out)
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Variant-based Size Selector */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] uppercase tracking-[0.2em] text-cream/65">
                Select Size (US)
              </span>
              {activeVariant ? (
                <span className="text-xs text-cream/75">
                  {activeVariant.stock > 0
                    ? `${activeVariant.stock} ${
                        activeVariant.stock === 1 ? 'pair' : 'pairs'
                      } available`
                    : 'Out of stock'}
                </span>
              ) : (
                <span className="text-xs text-red-300">
                  Unavailable in {activeColorObj?.name}
                </span>
              )}
            </div>

            <div className="grid grid-cols-5 gap-2.5">
              {product.sizes.map((size) => {
                const variant = product.variants.find(
                  (v) => v.colorName === selectedColor && v.size === size
                );
                const stock = variant?.stock ?? 0;
                const isUnavailable = stock === 0;
                const isSelected = selectedSize === size && !isUnavailable;

                return (
                  <button
                    key={size}
                    type="button"
                    disabled={isUnavailable}
                    onClick={() => {
                      setSelectedSize(size);
                      setQuantity(1);
                    }}
                    className={cn(
                      'relative border py-3 text-xs font-medium transition-all',
                      isUnavailable
                        ? 'cursor-not-allowed border-cream/10 bg-cherry-900/40 text-cream/25 line-through'
                        : isSelected
                        ? 'border-cream bg-cream text-cherry'
                        : 'border-cream/25 text-cream hover:border-cream'
                    )}
                  >
                    {size}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quantity & Actions */}
          <div className="space-y-4 pt-2">
            <div className="flex items-center gap-4">
              <span className="text-[11px] uppercase tracking-[0.2em] text-cream/65">
                Quantity
              </span>
              <div className="inline-flex items-center border border-cream/25">
                <button
                  type="button"
                  disabled={!activeVariant || quantity <= 1}
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="p-2.5 text-cream/80 hover:text-cream disabled:opacity-30"
                  aria-label="Decrease quantity"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-[40px] text-center text-xs font-medium">
                  {quantity}
                </span>
                <button
                  type="button"
                  disabled={!activeVariant || quantity >= activeVariant.stock}
                  onClick={() =>
                    setQuantity((q) =>
                      activeVariant ? Math.min(activeVariant.stock, q + 1) : q
                    )
                  }
                  className="p-2.5 text-cream/80 hover:text-cream disabled:opacity-30"
                  aria-label="Increase quantity"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="flex gap-3">
              <Button
                type="button"
                size="lg"
                disabled={!product.isAvailable || !activeVariant || activeVariant.stock === 0}
                onClick={handleAddToCart}
                className="flex-1"
              >
                {addedFeedback ? (
                  <>
                    <Check className="h-4 w-4" />
                    Added to Bag
                  </>
                ) : !product.isAvailable ? (
                  'Currently Unavailable'
                ) : !activeVariant || activeVariant.stock === 0 ? (
                  'Select Available Size'
                ) : (
                  'Add to Shopping Bag'
                )}
              </Button>

              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => toggleWishlist(product.id)}
                aria-label="Toggle Wishlist"
                className="px-4"
              >
                <Heart className={cn('h-4 w-4', wishlisted && 'fill-current')} />
              </Button>
            </div>

            {addedFeedback && (
              <div className="flex items-center justify-between border border-cream/25 bg-chocolate px-4 py-3 text-xs">
                <span>Added to your shopping bag.</span>
                <Link
                  to="/cart"
                  className="uppercase tracking-[0.18em] underline underline-offset-4"
                >
                  View Bag
                </Link>
              </div>
            )}
          </div>

          {/* Materials & Assurance */}
          <div className="space-y-4 border-t border-cream/15 pt-6 text-xs text-cream/75">
            <div>
              <p className="text-[10px] uppercase tracking-[0.2em] text-cream/50">
                Materials &amp; Construction
              </p>
              <p className="mt-1 leading-relaxed">{product.materials}</p>
            </div>

            <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2">
              <div className="flex items-center gap-2.5">
                <Truck className="h-4 w-4 text-cream/60" />
                <span>Complimentary express shipping &gt; \$250</span>
              </div>
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-4 w-4 text-cream/60" />
                <span>30-day unworn exchange privilege</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <section className="mt-24 border-t border-cream/15 pt-16">
          <p className="text-[11px] uppercase tracking-[0.28em] text-cream/55">
            Complete the Edit
          </p>
          <h2 className="mt-2 font-serif text-3xl font-normal text-cream">
            Related Silhouettes
          </h2>
          <div className="mt-10 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {relatedProducts.map((rel) => (
              <ProductCard key={rel.id} product={rel} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
