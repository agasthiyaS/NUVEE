import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { Product } from '@/types';
import { cn, formatCurrency, getColorImages, getDiscountedPrice, getPhotographedColors } from '@/lib/utils';
import { useWishlistStore } from '@/store/useWishlistStore';
import { SafeImage } from '@/components/common/SafeImage';

interface ProductCardProps {
  product: Product;
}

export function ProductCard({ product }: ProductCardProps) {
  const { isWishlisted, toggleWishlist } = useWishlistStore();
  const wishlisted = isWishlisted(product.id);
  const availableColors = getPhotographedColors(product.colors);

  const [activeColorName, setActiveColorName] = useState(
    availableColors[0]?.name ?? ''
  );

  const activeColor =
    availableColors.find((c) => c.name === activeColorName) ?? availableColors[0];
  const activeColorImages = getColorImages(activeColor);
  const displayImage = activeColorImages[0] ?? '';

  // Calculate stock only across photographed, customer-visible colours
  const visibleColorNames = new Set(availableColors.map((c) => c.name));
  const totalStock = product.variants
    .filter((v) => visibleColorNames.has(v.colorName))
    .reduce((sum, v) => sum + v.stock, 0);
  const finalPrice = getDiscountedPrice(product.price, product.discountPercent);
  const hasDiscount = (product.discountPercent ?? 0) > 0;

  if (availableColors.length === 0 || !displayImage) {
    return null;
  }

  return (
    <article className="group relative flex flex-col">
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-chocolate md:aspect-[4/5]">
        <Link to={`/product/${product.id}`} className="block h-full w-full">
          <SafeImage
            src={displayImage}
            alt={`${product.name} in ${activeColor?.name ?? 'default'}`}
            className="h-full w-full object-contain p-2 transition-transform duration-700 ease-out group-hover:scale-105 md:object-cover md:p-0"
          />
        </Link>

        {/* Top Badges */}
        <div className="pointer-events-none absolute left-3 top-3 flex flex-col gap-1.5">
          {product.isNewArrival && (
            <span className="bg-cream px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.18em] text-cherry">
              New
            </span>
          )}
          {hasDiscount && (
            <span className="bg-cherry px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.18em] text-cream border border-cream/25">
              -{product.discountPercent}%
            </span>
          )}
          {totalStock === 0 && (
            <span className="bg-obsidian/85 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.18em] text-cream/80">
              Sold Out
            </span>
          )}
        </div>

        {/* Wishlist Button */}
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            toggleWishlist(product.id);
          }}
          aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
          className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center bg-cherry/80 text-cream backdrop-blur-sm transition-colors hover:bg-cream hover:text-cherry"
        >
          <Heart className={cn('h-4 w-4', wishlisted && 'fill-current')} />
        </button>

        {/* Quick View Bar */}
        <Link
          to={`/product/${product.id}`}
          className="absolute inset-x-0 bottom-0 translate-y-full bg-cherry/95 py-3 text-center text-[11px] uppercase tracking-[0.22em] text-cream transition-transform duration-300 group-hover:translate-y-0"
        >
          Select Size &amp; View
        </Link>
      </div>

      {/* Product Info */}
      <div className="mt-4 flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-[0.2em] text-cream/55">
            {product.segment} · {product.category}
          </p>
          <Link to={`/product/${product.id}`}>
            <h3 className="mt-1 font-serif text-lg font-medium tracking-wide text-cream transition-opacity group-hover:opacity-80">
              {product.name}
            </h3>
          </Link>
          <div className="mt-2 flex items-center gap-2">
            {availableColors.map((c) => {
              const isSelected = c.name === activeColor?.name;
              return (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => setActiveColorName(c.name)}
                  title={c.name}
                  aria-label={`Preview ${product.name} in ${c.name}`}
                  className={cn(
                    'h-3.5 w-3.5 rounded-full border transition-transform',
                    isSelected
                      ? 'scale-110 border-cream ring-1 ring-cream/60 ring-offset-1 ring-offset-cherry'
                      : 'border-cream/35 hover:scale-105'
                  )}
                  style={{ backgroundColor: c.hex }}
                />
              );
            })}
          </div>
        </div>

        <div className="text-right">
          <span className="text-sm font-medium text-cream">
            {formatCurrency(finalPrice)}
          </span>
          {hasDiscount && (
            <span className="block text-xs text-cream/45 line-through">
              {formatCurrency(product.price)}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
