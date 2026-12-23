import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useAuthStore } from '@/store/useAuthStore';
import {
  createAdminOfferApi,
  deleteAdminOfferApi,
  fetchAdminOffersApi,
  toggleAdminOfferApi,
} from '@/services/catalogService';
import { Offer } from '@/types';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';

export function AdminOffersPage() {
  const authToken = useAuthStore((s) => s.authToken);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [discountPercent, setDiscountPercent] = useState('15');
  const [minOrderAmount, setMinOrderAmount] = useState('200');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!authToken) return;
    fetchAdminOffersApi(authToken)
      .then(setOffers)
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load offers.')
      );
  }, [authToken]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken || !code.trim() || !title.trim()) return;
    setError('');
    try {
      const created = await createAdminOfferApi(authToken, {
        code: code.trim().toUpperCase(),
        title: title.trim(),
        description: `${discountPercent}% privilege on orders over ${formatCurrency(
          Number(minOrderAmount)
        )}.`,
        discount_percent: Number(discountPercent) || 10,
        min_order_amount: Number(minOrderAmount) || 0,
        expires_at: '2027-06-30',
      });
      setOffers((prev) => [created, ...prev]);
      setCode('');
      setTitle('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create offer.');
    }
  };

  const handleToggle = async (id: string) => {
    if (!authToken) return;
    const updated = await toggleAdminOfferApi(authToken, id);
    setOffers((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
  };

  const handleDelete = async (id: string) => {
    if (!authToken) return;
    await deleteAdminOfferApi(authToken, id);
    setOffers((prev) => prev.filter((o) => o.id !== id));
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-cream/15 pb-6">
        <p className="text-[11px] uppercase tracking-[0.26em] text-cream/55">
          Promotions &amp; Privileges
        </p>
        <h1 className="mt-1 font-serif text-3xl font-normal text-cream">
          Offers &amp; Discounts
        </h1>
      </div>

      {error && (
        <div className="border border-red-400/40 bg-red-950/60 p-3 text-xs text-red-200">
          {error}
        </div>
      )}

      <form
        onSubmit={handleAdd}
        className="grid grid-cols-1 gap-4 border border-cream/20 bg-chocolate/50 p-6 md:grid-cols-5 md:items-end"
      >
        <div className="space-y-2">
          <Label>Promo Code</Label>
          <Input
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="WINTER15"
          />
        </div>
        <div className="space-y-2">
          <Label>Campaign Title</Label>
          <Input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Winter Edit"
          />
        </div>
        <div className="space-y-2">
          <Label>Discount (%)</Label>
          <Input
            type="number"
            min={1}
            max={80}
            value={discountPercent}
            onChange={(e) => setDiscountPercent(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label>Min Order (\$)</Label>
          <Input
            type="number"
            min={0}
            value={minOrderAmount}
            onChange={(e) => setMinOrderAmount(e.target.value)}
          />
        </div>
        <Button type="submit">
          <Plus className="h-4 w-4" />
          Create Offer
        </Button>
      </form>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {offers.map((offer) => (
          <div
            key={offer.id}
            className="flex flex-col justify-between border border-cream/20 bg-chocolate/40 p-6 space-y-4"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="font-mono text-sm font-semibold tracking-widest text-cream">
                  {offer.code}
                </p>
                <h3 className="mt-1 font-serif text-2xl text-cream">
                  {offer.title}
                </h3>
                <p className="mt-1 text-xs text-cream/70">{offer.description}</p>
              </div>
              <button type="button" onClick={() => handleToggle(offer.id)}>
                <Badge variant={offer.isActive ? 'success' : 'secondary'}>
                  {offer.isActive ? 'Active' : 'Paused'}
                </Badge>
              </button>
            </div>

            <div className="flex items-center justify-between border-t border-cream/10 pt-3 text-xs text-cream/60">
              <span>Expires {offer.expiresAt}</span>
              <button
                type="button"
                onClick={() => handleDelete(offer.id)}
                className="inline-flex items-center gap-1 hover:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
