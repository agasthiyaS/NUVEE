import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { useAuthStore } from '@/store/useAuthStore';
import { useCatalogStore } from '@/store/useCatalogStore';
import {
  fetchAdminOrdersApi,
  updateAdminOrderStatusApi,
} from '@/services/orderService';
import { Order, OrderStatus } from '@/types';
import { formatCurrency } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';

const ORDER_STATUSES: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Processing',
  'Shipped',
  'Delivered',
  'Cancelled',
];

export function AdminOrdersPage() {
  const authToken = useAuthStore((s) => s.authToken);
  const fetchPublicCatalog = useCatalogStore((s) => s.fetchPublicCatalog);

  const [orders, setOrders] = useState<Order[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!authToken) return;
    const timer = setTimeout(() => {
      setLoading(true);
      fetchAdminOrdersApi(authToken, { statusFilter, search })
        .then((data) => {
          setOrders(data);
          setSelectedOrder((prev) =>
            prev ? data.find((o) => o.id === prev.id) ?? data[0] ?? null : data[0] ?? null
          );
        })
        .catch((err) =>
          setError(err instanceof Error ? err.message : 'Failed to load orders.')
        )
        .finally(() => setLoading(false));
    }, 180);
    return () => clearTimeout(timer);
  }, [authToken, statusFilter, search]);

  const handleStatusChange = async (orderId: string, nextStatus: OrderStatus) => {
    if (!authToken) return;
    setError('');
    try {
      const updated = await updateAdminOrderStatusApi(authToken, orderId, nextStatus);
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      setSelectedOrder(updated);
      void fetchPublicCatalog();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update order status.');
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 border-b border-cream/15 pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] uppercase tracking-[0.26em] text-cream/55">
            Fulfillment &amp; Dispatch
          </p>
          <h1 className="mt-1 font-serif text-3xl font-normal text-cream">
            Order Management
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          {['All', ...ORDER_STATUSES].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`border px-3 py-1.5 text-[10px] uppercase tracking-[0.18em] ${
                statusFilter === st
                  ? 'border-cream bg-cream text-cherry font-medium'
                  : 'border-cream/25 text-cream/70 hover:border-cream'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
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
          placeholder="Search order #, customer name or email..."
          className="pl-10"
        />
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Orders List */}
        <div className="overflow-x-auto border border-cream/20 bg-chocolate/40 lg:col-span-7">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-cream/15 bg-chocolate/80 text-[10px] uppercase tracking-[0.18em] text-cream/60">
                <th className="p-4">Order</th>
                <th className="p-4">Customer</th>
                <th className="p-4">Total</th>
                <th className="p-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-cream/10">
              {loading ? (
                <tr>
                  <td colSpan={4} className="p-8 text-center text-cream/60">
                    Loading orders...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-8 text-center text-cream/60">
                    No orders found.
                  </td>
                </tr>
              ) : (
                orders.map((order) => {
                  const isSelected = selectedOrder?.id === order.id;
                  return (
                    <tr
                      key={order.id}
                      onClick={() => setSelectedOrder(order)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-cream/10' : 'hover:bg-cream/5'
                      }`}
                    >
                      <td className="p-4 font-medium text-cream">
                        {order.orderNumber}
                        <span className="block text-[10px] text-cream/50">
                          {new Date(order.createdAt).toLocaleDateString()}
                        </span>
                      </td>
                      <td className="p-4 text-cream/85">{order.customerName}</td>
                      <td className="p-4 text-cream">{formatCurrency(order.total)}</td>
                      <td className="p-4">
                        <Badge
                          variant={
                            order.status === 'Delivered'
                              ? 'success'
                              : order.status === 'Cancelled'
                              ? 'destructive'
                              : 'secondary'
                          }
                        >
                          {order.status}
                        </Badge>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Order Details Inspector */}
        <div className="lg:col-span-5">
          {selectedOrder ? (
            <div className="border border-cream/20 bg-chocolate/60 p-6 space-y-6">
              <div className="border-b border-cream/15 pb-4">
                <p className="text-[10px] uppercase tracking-[0.2em] text-cream/55">
                  Order Details
                </p>
                <h2 className="mt-1 font-serif text-2xl text-cream">
                  {selectedOrder.orderNumber}
                </h2>
                <p className="mt-1 text-xs text-cream/65">
                  Payment: {selectedOrder.paymentStatus} ({selectedOrder.paymentMethod})
                </p>
              </div>

              <div className="space-y-2 text-xs">
                <p className="uppercase tracking-[0.18em] text-cream/55">
                  Update Order Status
                </p>
                <select
                  value={selectedOrder.status}
                  onChange={(e) =>
                    handleStatusChange(
                      selectedOrder.id,
                      e.target.value as OrderStatus
                    )
                  }
                  className="flex h-10 w-full border border-cream/25 bg-cherry-900 px-3 text-xs uppercase tracking-wider text-cream"
                >
                  {ORDER_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2 text-xs">
                <p className="uppercase tracking-[0.18em] text-cream/55">
                  Client &amp; Delivery
                </p>
                <p className="text-cream font-medium">{selectedOrder.customerName}</p>
                <p className="text-cream/75">{selectedOrder.customerEmail}</p>
                <p className="text-cream/70">
                  {selectedOrder.shippingAddress.street},{' '}
                  {selectedOrder.shippingAddress.city},{' '}
                  {selectedOrder.shippingAddress.state}{' '}
                  {selectedOrder.shippingAddress.postalCode}
                </p>
                <p className="text-cream/60">
                  Phone: {selectedOrder.shippingAddress.phone}
                </p>
              </div>

              <div className="space-y-3 border-t border-cream/15 pt-4 text-xs">
                <p className="uppercase tracking-[0.18em] text-cream/55">
                  Ordered Silhouettes
                </p>
                {selectedOrder.items.map((item, idx) => (
                  <div key={idx} className="flex justify-between">
                    <span className="text-cream/85">
                      {item.productName} ({item.size}, {item.colorName}) ×{' '}
                      {item.quantity}
                    </span>
                    <span className="text-cream">
                      {formatCurrency(item.unitPrice * item.quantity)}
                    </span>
                  </div>
                ))}
                <div className="flex justify-between border-t border-cream/15 pt-3 text-sm font-medium text-cream">
                  <span>Total</span>
                  <span>{formatCurrency(selectedOrder.total)}</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="border border-cream/15 p-10 text-center text-xs text-cream/60">
              Select an order to inspect details.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
