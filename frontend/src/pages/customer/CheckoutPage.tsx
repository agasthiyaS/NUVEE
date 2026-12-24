import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2, CreditCard, MapPin } from 'lucide-react';
import { useCartStore } from '@/store/useCartStore';
import { useAuthStore } from '@/store/useAuthStore';
import { useCatalogStore } from '@/store/useCatalogStore';
import {
  fetchAddressesApi,
  placeOrderApi,
  validateOfferApi,
} from '@/services/orderService';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Address, Offer, Order } from '@/types';

const checkoutSchema = z.object({
  fullName: z.string().min(2, 'Full name is required'),
  phone: z.string().min(6, 'Phone number is required'),
  street: z.string().min(4, 'Street address is required'),
  city: z.string().min(2, 'City is required'),
  state: z.string().min(2, 'State / Region is required'),
  postalCode: z.string().min(3, 'Postal code is required'),
  country: z.string().min(2, 'Country is required'),
});

type CheckoutFormValues = z.infer<typeof checkoutSchema>;

const PAYMENT_METHODS = ['Cash on Delivery'];

export function CheckoutPage() {
  const { items, promoCode, clearCart } = useCartStore();
  const { currentUser, authToken } = useAuthStore();
  const fetchPublicCatalog = useCatalogStore((s) => s.fetchPublicCatalog);

  const [savedAddresses, setSavedAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('new');
  const [paymentMethod, setPaymentMethod] = useState(PAYMENT_METHODS[0]);
  const [activeOffer, setActiveOffer] = useState<Offer | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [submitError, setSubmitError] = useState('');

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      fullName: currentUser?.name ?? '',
      phone: currentUser?.phone ?? '',
      street: '',
      city: '',
      state: '',
      postalCode: '',
      country: 'United States',
    },
  });

  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);

  useEffect(() => {
    if (!authToken) return;
    fetchAddressesApi(authToken)
      .then((addrs) => {
        setSavedAddresses(addrs);
        const def = addrs.find((a) => a.isDefault) ?? addrs[0];
        if (def) {
          setSelectedAddressId(def.id);
          setValue('fullName', def.fullName);
          setValue('phone', def.phone);
          setValue('street', def.street);
          setValue('city', def.city);
          setValue('state', def.state);
          setValue('postalCode', def.postalCode);
          setValue('country', def.country);
        }
      })
      .catch(() => {});
  }, [authToken]);

  useEffect(() => {
    if (!promoCode || subtotal <= 0) return;
    validateOfferApi(promoCode, subtotal)
      .then(setActiveOffer)
      .catch(() => setActiveOffer(null));
  }, [promoCode, subtotal]);

  const handleSelectSavedAddress = (addr: Address) => {
    setSelectedAddressId(addr.id);
    setValue('fullName', addr.fullName);
    setValue('phone', addr.phone);
    setValue('street', addr.street);
    setValue('city', addr.city);
    setValue('state', addr.state);
    setValue('postalCode', addr.postalCode);
    setValue('country', addr.country);
  };

  const discountAmount = activeOffer
    ? Math.round((subtotal * activeOffer.discountPercent) / 100)
    : 0;
  const shippingFee = subtotal >= 250 || subtotal === 0 ? 0 : 15;
  const total = Math.max(0, subtotal - discountAmount + shippingFee);

  const onSubmit = async (values: CheckoutFormValues) => {
    if (!authToken || items.length === 0) return;
    setSubmitError('');

    try {
      const order = await placeOrderApi(authToken, {
        items: items.map((i) => ({
          product_id: i.productId,
          size: i.size,
          color_name: i.colorName,
          quantity: i.quantity,
        })),
        shipping_address: {
          full_name: values.fullName,
          phone: values.phone,
          street: values.street,
          city: values.city,
          state: values.state,
          postal_code: values.postalCode,
          country: values.country,
        },
        payment_method: paymentMethod,
        promo_code: activeOffer?.code ?? null,
      });

      clearCart();
      setConfirmedOrder(order);
      void fetchPublicCatalog();
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to place order.'
      );
    }
  };

  if (confirmedOrder) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center sm:px-6">
        <CheckCircle2 className="mx-auto h-12 w-12 text-cream" />
        <p className="mt-4 text-[11px] uppercase tracking-[0.28em] text-cream/60">
          Order Confirmed
        </p>
        <h1 className="mt-2 font-serif text-4xl text-cream">
          Thank You, {confirmedOrder.customerName}
        </h1>
        <p className="mt-3 text-sm text-cream/75">
          Order confirmation successful. Your order{' '}
          <span className="font-medium text-cream">
            {confirmedOrder.orderNumber}
          </span>{' '}
          has been saved and is being prepared at our atelier. You can track its
          status anytime from My Orders.
        </p>

        <div className="mt-8 border border-cream/20 bg-chocolate/70 p-6 text-left text-sm space-y-3">
          <div className="flex justify-between">
            <span className="text-cream/65">Tracking Reference</span>
            <span className="font-medium text-cream">
              {confirmedOrder.trackingCode}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-cream/65">Payment Method</span>
            <span className="text-cream">{confirmedOrder.paymentMethod}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-cream/65">Payment Status</span>
            <span className="text-cream">{confirmedOrder.paymentStatus}</span>
          </div>
          <div className="flex justify-between border-t border-cream/15 pt-3 font-medium">
            <span>Total Payable</span>
            <span>{formatCurrency(confirmedOrder.total)}</span>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap justify-center gap-4">
          <Button asChild>
            <Link to="/account">View My Orders</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/shop">Continue Exploring</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="font-serif text-3xl text-cream">No Items to Checkout</h1>
        <Button asChild className="mt-6">
          <Link to="/shop">Return to Shop</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-12 sm:px-6 lg:px-10">
      <div className="border-b border-cream/15 pb-6">
        <p className="text-[11px] uppercase tracking-[0.28em] text-cream/55">
          NUVEE Private Checkout
        </p>
        <h1 className="mt-2 font-serif text-4xl font-normal text-cream">
          Delivery &amp; Payment
        </h1>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        className="mt-10 grid grid-cols-1 gap-12 lg:grid-cols-12"
      >
        {/* Left: Shipping & Payment */}
        <div className="space-y-10 lg:col-span-7">
          {submitError && (
            <div className="border border-red-400/40 bg-red-950/60 p-4 text-xs text-red-200">
              {submitError}
            </div>
          )}

          {savedAddresses.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-serif text-xl text-cream">Saved Addresses</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {savedAddresses.map((addr) => (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => handleSelectSavedAddress(addr)}
                    className={`border p-4 text-left text-xs transition-colors ${
                      selectedAddressId === addr.id
                        ? 'border-cream bg-chocolate text-cream'
                        : 'border-cream/20 text-cream/75 hover:border-cream/50'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-medium uppercase tracking-wider">
                      <MapPin className="h-3.5 w-3.5" />
                      {addr.label}
                    </div>
                    <p className="mt-1">{addr.street}</p>
                    <p className="text-cream/60">
                      {addr.city}, {addr.state} {addr.postalCode}
                    </p>
                  </button>
                ))}
              </div>
            </section>
          )}

          <section className="space-y-5">
            <h2 className="font-serif text-2xl text-cream">Delivery Address</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="fullName">Full Name</Label>
                <Input id="fullName" {...register('fullName')} />
                {errors.fullName && (
                  <p className="text-xs text-red-300">{errors.fullName.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone">Phone</Label>
                <Input id="phone" {...register('phone')} />
                {errors.phone && (
                  <p className="text-xs text-red-300">{errors.phone.message}</p>
                )}
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="street">Street Address</Label>
                <Input id="street" {...register('street')} />
                {errors.street && (
                  <p className="text-xs text-red-300">{errors.street.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="city">City</Label>
                <Input id="city" {...register('city')} />
                {errors.city && (
                  <p className="text-xs text-red-300">{errors.city.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="state">State / Province</Label>
                <Input id="state" {...register('state')} />
                {errors.state && (
                  <p className="text-xs text-red-300">{errors.state.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="postalCode">Postal Code</Label>
                <Input id="postalCode" {...register('postalCode')} />
                {errors.postalCode && (
                  <p className="text-xs text-red-300">{errors.postalCode.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="country">Country</Label>
                <Input id="country" {...register('country')} />
                {errors.country && (
                  <p className="text-xs text-red-300">{errors.country.message}</p>
                )}
              </div>
            </div>
          </section>

          <section className="space-y-4 border-t border-cream/15 pt-8">
            <h2 className="font-serif text-2xl text-cream">Payment Method</h2>
            <div className="space-y-3">
              {PAYMENT_METHODS.map((method) => (
                <label
                  key={method}
                  className="flex cursor-pointer items-center justify-between border border-cream bg-chocolate p-4 text-sm text-cream"
                >
                  <span className="flex items-center gap-3">
                    <CreditCard className="h-4 w-4 text-cream/70" />
                    {method}
                  </span>
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === method}
                    onChange={() => setPaymentMethod(method)}
                    className="accent-cream"
                  />
                </label>
              ))}
            </div>
          </section>
        </div>

        {/* Right: Order Summary */}
        <div className="lg:col-span-5">
          <div className="border border-cream/20 bg-chocolate/70 p-6 space-y-6">
            <h2 className="font-serif text-2xl text-cream">In Your Bag</h2>

            <div className="divide-y divide-cream/10">
              {items.map((item) => (
                <div key={item.id} className="flex justify-between py-3 text-sm">
                  <div>
                    <p className="font-medium text-cream">{item.name}</p>
                    <p className="text-xs text-cream/65">
                      Size {item.size} · {item.colorName} × {item.quantity}
                    </p>
                  </div>
                  <span className="text-cream">
                    {formatCurrency(item.unitPrice * item.quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-2.5 border-t border-cream/15 pt-4 text-sm">
              <div className="flex justify-between text-cream/75">
                <span>Subtotal</span>
                <span>{formatCurrency(subtotal)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-emerald-300">
                  <span>Privilege Discount ({activeOffer?.code})</span>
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
                <span>Total Payable</span>
                <span>{formatCurrency(total)}</span>
              </div>
            </div>

            <Button type="submit" size="lg" disabled={isSubmitting} className="w-full">
              {isSubmitting ? 'Confirming Order...' : 'Place Order'}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
