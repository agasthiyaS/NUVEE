import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { useCartStore } from '@/store/useCartStore';
import { useCatalogStore } from '@/store/useCatalogStore';
import { useAuthStore } from '@/store/useAuthStore';
import { validateCartApi, validateOfferApi } from '@/services/orderService';
import { Offer } from '@/types';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SafeImage } from '@/components/common/SafeImage';

export function CartPage() {
  const navigate = useNavigate();
  const { items, promoCode, updateQuantity, removeItem, applyPromoCode } = useCartStore();
  const products = useCatalogStore((s) => s.products);
  const currentUser = useAuthStore((s) => s.currentUser);

  const [promoInput, setPromoInput] = useState(promoCode ?? '');
  const [promoError, setPromoError] = useState('');
  const [activeOffer, setActiveOffer] = useState<Offer | null>(null);
  const [stockMap, setStockMap] = useState<Record<string, { stock: number; unitPrice: number }>>({});

  // Validate cart items against backend prices and live stock
  useEffect(() => {
    if (items.length === 0) return;
    validateCartApi(
      items.map((i) => ({
        product_id: i.productId,
        size: i.size,
        color_name: i.colorName,
        quantity: i.quantity,
      }))
    )
      .then((validated) => {
        const map: Record<string, { stock: number; unitPrice: number }> = {};
        validated.forEach((v) => {
          const key = `${v.product_id}__${v.size}__${v.color_name}`;
          map[key] = { stock: v.available_stock, unitPrice: v.unit_price };
          if (v.available_stock > 0 && v.requested_quantity < items.find((x) => x.id === key)?.quantity!) {
            updateQuantity(key, v.requested_quantity, v.available_stock);
          }
        });
        setStockMap(map);
      })
      .catch(() => {});
  }, [items.length]);

  const subtotal = items.reduce((sum, item) => {
    const live = stockMap[item.id];
    const price = live ? live.unitPrice : item.unitPrice;
    return sum + price * item.quantity;
  }, 0);

  useEffect(() => {
    if (!promoCode || subtotal <= 0) {
      setActiveOffer(null);
      return;
    }
    validateOfferApi(promoCode, subtotal)
      .then((offer) => {
        setActiveOffer(offer);
        setPromoError('');
      })
      .catch(() => {
        setActiveOffer(null);
      });
  }, [promoCode, subtotal]);

  const discountAmount = activeOffer
    ? Math.round((subtotal * activeOffer.discountPercent) / 100)
    : 0;

  const shippingFee = subtotal >= 250 || subtotal === 0 ? 0 : 15;
  const total = Math.max(0, subtotal - discountAmount + shippingFee);

  const hasOutOfStockItem = items.some((item) => {
    const live = stockMap[item.id];
    return live !== undefined && live.stock <= 0;
  });

  const handleApplyPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    setPromoError('');
    const code = promoInput.trim().toUpperCase();
    if (!code) {
      applyPromoCode(null);
      setActiveOffer(null);
      return;
    }
    try {
      const offer = await validateOfferApi(code, subtotal);
      applyPromoCode(offer.code);
      setActiveOffer(offer);
    } catch (err) {
      setActiveOffer(null);
      setPromoError(err instanceof Error ? err.message : 'Invalid privilege code.');
    }
  };

  const handleProceedToCheckout = () => {
    if (!currentUser || currentUser.role !== 'customer') {
      navigate('/login?redirect=/checkout');
      return;
    }
    navigate('/checkout');
  };

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-[1400px] px-4 py-24 text-center sm:px-6 lg:px-10">
        <ShoppingBag className="mx-auto h-10 w-10 text-cream/40" />
        <h1 className="mt-5 font-serif text-4xl text-cream">
          Your Shopping Bag is Empty
        </h1>
        <p className="mt-3 text-sm text-cream/65">
          Explore our latest footwear silhouettes across Men&apos;s, Women&apos;s, and
          Kids&apos; collections.
        </p>
        <Button asChild size="lg" className="mt-8">
          <Link to="/shop">Explore Collection</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-12 sm:px-6 lg:px-10">
      <div className="border-b border-cream/15 pb-6">
        <p className="text-[11px] uppercase tracking-[0.28em] text-cream/55">
          NUVEE Atelier
        </p>
        <h1 className="mt-2 font-serif text-4xl font-normal text-cream">
          Shopping Bag
        </h1>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-12 lg:grid-cols-12">
        {/* Cart Items */}
        <div className="divide-y divide-cream/15 lg:col-span-8">
          {items.map((item) => {
            const product = products.find((p) => p.id === item.productId);
            const variant = product?.variants.find(
              (v) => v.size === item.size && v.colorName === item.colorName
            );
            const live = stockMap[item.id];
            const maxStock = live ? live.stock : variant?.stock ?? 10;
            const unitPrice = live ? live.unitPrice : item.unitPrice;

            return (
              <div
                key={item.id}
                className="flex flex-col gap-6 py-6 sm:flex-row sm:items-center"
              >
                <Link
                  to={`/product/${item.productId}`}
                  className="aspect-[4/3] w-full shrink-0 overflow-hidden bg-chocolate sm:aspect-auto sm:h-28 sm:w-32"
                >
                  <SafeImage
                    src={item.image}
                    alt={item.name}
                    className="h-full w-full object-contain p-1.5"
                  />
                </Link>

                <div className="flex flex-1 flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div className="space-y-1.5">
                    <Link
                      to={`/product/${item.productId}`}
                      className="font-serif text-xl text-cream hover:underline"
                    >
                      {item.name}
                    </Link>
                    <div className="flex items-center gap-3 text-xs text-cream/70">
                      <span>Size: {item.size}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="h-2.5 w-2.5 rounded-full border border-cream/30"
                          style={{ backgroundColor: item.colorHex }}
                        />
                        {item.colorName}
                      </span>
                    </div>
                    <p className="text-xs text-cream/60">
                      Unit Price: {formatCurrency(unitPrice)}
                    </p>
                    {maxStock === 0 && (
                      <p className="text-xs text-red-300">
                        Currently out of stock — remove to proceed.
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-6">
                    <div className="inline-flex items-center border border-cream/25">
                      <button
                        type="button"
                        onClick={() =>
                          updateQuantity(item.id, item.quantity - 1, maxStock)
                        }
                        className="p-2 text-cream/75 hover:text-cream"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="min-w-[32px] text-center text-xs font-medium">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={item.quantity >= maxStock}
                        onClick={() =>
                          updateQuantity(item.id, item.quantity + 1, maxStock)
                        }
                        className="p-2 text-cream/75 hover:text-cream disabled:opacity-30"
                        aria-label="Increase quantity"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="w-20 text-right font-medium text-cream">
                      {formatCurrency(unitPrice * item.quantity)}
                    </div>

                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      aria-label="Remove item"
                      className="text-cream/45 transition-colors hover:text-cream"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Summary */}
        <div className="lg:col-span-4">
          <div className="border border-cream/20 bg-chocolate/70 p-6 space-y-6">
            <h2 className="font-serif text-2xl font-normal text-cream">
              Order Summary
            </h2>

            <form onSubmit={handleApplyPromo} className="space-y-2">
              <div className="flex gap-2">
                <Input
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value)}
                  placeholder="Privilege code (e.g. NUVEE10)"
                />
                <Button type="submit" variant="outline" size="sm" className="h-11">
                  Apply
                </Button>
              </div>
              {promoError && <p className="text-xs text-red-300">{promoError}</p>}
              {activeOffer && (
                <p className="text-xs text-emerald-300">
                  Applied {activeOffer.code} ({activeOffer.discountPercent}% off)
                </p>
              )}
            </form>

            <div className="space-y-3 border-t border-cream/15 pt-4 text-sm">
              <div className="flex justify-between text-cream/75">
                <span>Subtotal</span>
                <span>{formatCurrency(subtotal)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-emerald-300">
                  <span>Privilege Discount</span>
                  <span>-{formatCurrency(discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-cream/75">
                <span>Express Shipping</span>
                <span>
                  {shippingFee === 0 ? 'Complimentary' : formatCurrency(shippingFee)}
                </span>
              </div>
              <div className="flex justify-between border-t border-cream/15 pt-3 text-base font-medium text-cream">
                <span>Total</span>
                <span>{formatCurrency(total)}</span>
              </div>
            </div>

            <Button
              onClick={handleProceedToCheckout}
              disabled={hasOutOfStockItem}
              size="lg"
              className="w-full"
            >
              {currentUser?.role === 'customer'
                ? 'Proceed to Checkout'
                : 'Sign In to Checkout'}
              <ArrowRight className="h-4 w-4" />
            </Button>

            {!currentUser && (
              <p className="text-center text-[11px] text-cream/60">
                Your guest bag will be preserved when you sign in.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
