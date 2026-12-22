import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { useAuthStore } from '@/store/useAuthStore';
import {
  AdminCustomerDetail,
  AdminCustomerRecord,
  fetchAdminCustomerDetailApi,
  fetchAdminCustomersApi,
  toggleAdminCustomerStatusApi,
} from '@/services/orderService';
import { formatCurrency } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export function AdminCustomersPage() {
  const authToken = useAuthStore((s) => s.authToken);
  const [customers, setCustomers] = useState<AdminCustomerRecord[]>([]);
  const [search, setSearch] = useState('');
  const [selectedDetail, setSelectedDetail] = useState<AdminCustomerDetail | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!authToken) return;
    const timer = setTimeout(() => {
      setLoading(true);
      fetchAdminCustomersApi(authToken, search)
        .then(setCustomers)
        .catch((err) =>
          setError(err instanceof Error ? err.message : 'Failed to load customers.')
        )
        .finally(() => setLoading(false));
    }, 180);
    return () => clearTimeout(timer);
  }, [authToken, search]);

  const handleInspect = async (customerId: string) => {
    if (!authToken) return;
    try {
      const detail = await fetchAdminCustomerDetailApi(authToken, customerId);
      setSelectedDetail(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load customer details.');
    }
  };

  const handleToggleActive = async (customer: AdminCustomerRecord) => {
    if (!authToken) return;
    try {
      const updated = await toggleAdminCustomerStatusApi(
        authToken,
        customer.id,
        !customer.is_active
      );
      setCustomers((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c))
      );
      if (selectedDetail?.id === updated.id) {
        setSelectedDetail({ ...selectedDetail, is_active: updated.is_active });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update account status.');
    }
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-cream/15 pb-6">
        <p className="text-[11px] uppercase tracking-[0.26em] text-cream/55">
          Clientele Directory
        </p>
        <h1 className="mt-1 font-serif text-3xl font-normal text-cream">
          Customer Management
        </h1>
      </div>

      {error && (
        <div className="border border-red-400/40 bg-red-950/60 p-3 text-xs text-red-200">
          {error}
        </div>
      )}

      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-cream/45" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name or email..."
          className="pl-10"
        />
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="overflow-x-auto border border-cream/20 bg-chocolate/40 lg:col-span-7">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-cream/15 bg-chocolate/80 text-[10px] uppercase tracking-[0.18em] text-cream/60">
                <th className="p-4">Client</th>
                <th className="p-4">Status</th>
                <th className="p-4">Orders</th>
                <th className="p-4 text-right">Lifetime Spend</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cream/10">
              {loading ? (
                <tr>
                  <td colSpan={4} className="p-8 text-center text-cream/60">
                    Loading customers...
                  </td>
                </tr>
              ) : customers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-8 text-center text-cream/60">
                    No registered customers found.
                  </td>
                </tr>
              ) : (
                customers.map((customer) => (
                  <tr
                    key={customer.id}
                    onClick={() => handleInspect(customer.id)}
                    className={`cursor-pointer transition-colors ${
                      selectedDetail?.id === customer.id
                        ? 'bg-cream/10'
                        : 'hover:bg-cream/5'
                    }`}
                  >
                    <td className="p-4">
                      <p className="font-serif text-base text-cream">
                        {customer.name}
                      </p>
                      <p className="text-[11px] text-cream/65">{customer.email}</p>
                    </td>
                    <td className="p-4">
                      <Badge
                        variant={customer.is_active ? 'success' : 'destructive'}
                      >
                        {customer.is_active ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    <td className="p-4 text-cream/85">{customer.order_count}</td>
                    <td className="p-4 text-right font-medium text-cream">
                      {formatCurrency(customer.total_spend)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="lg:col-span-5">
          {selectedDetail ? (
            <div className="border border-cream/20 bg-chocolate/60 p-6 space-y-6">
              <div className="flex items-start justify-between gap-3 border-b border-cream/15 pb-4">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.2em] text-cream/55">
                    Client Profile
                  </p>
                  <h2 className="mt-1 font-serif text-2xl text-cream">
                    {selectedDetail.name}
                  </h2>
                  <p className="text-xs text-cream/70">{selectedDetail.email}</p>
                  {selectedDetail.phone && (
                    <p className="text-xs text-cream/55">{selectedDetail.phone}</p>
                  )}
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant={selectedDetail.is_active ? 'destructive' : 'default'}
                  onClick={() => handleToggleActive(selectedDetail)}
                >
                  {selectedDetail.is_active ? 'Deactivate' : 'Activate'}
                </Button>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="uppercase tracking-wider text-cream/55">Joined</p>
                  <p className="mt-1 text-cream">
                    {new Date(selectedDetail.joined_at).toLocaleDateString()}
                  </p>
                </div>
                <div>
                  <p className="uppercase tracking-wider text-cream/55">
                    Total Spend
                  </p>
                  <p className="mt-1 text-cream font-medium">
                    {formatCurrency(selectedDetail.total_spend)}
                  </p>
                </div>
              </div>

              <div className="space-y-3 border-t border-cream/15 pt-4 text-xs">
                <p className="uppercase tracking-[0.18em] text-cream/55">
                  Order History ({selectedDetail.orders.length})
                </p>
                {selectedDetail.orders.length === 0 ? (
                  <p className="text-cream/60">No orders placed yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {selectedDetail.orders.map((ord) => (
                      <div
                        key={ord.id}
                        className="flex items-center justify-between border border-cream/15 bg-cherry-900/50 p-3"
                      >
                        <div>
                          <p className="font-medium text-cream">
                            {ord.orderNumber}
                          </p>
                          <p className="text-[10px] text-cream/55">
                            {new Date(ord.createdAt).toLocaleDateString()} ·{' '}
                            {ord.status}
                          </p>
                        </div>
                        <span className="font-medium text-cream">
                          {formatCurrency(ord.total)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="border border-cream/15 p-10 text-center text-xs text-cream/60">
              Select a customer to view profile details and order history.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
