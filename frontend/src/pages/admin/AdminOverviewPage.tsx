import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Boxes, DollarSign, Package, Users } from 'lucide-react';
import { useCatalogStore } from '@/store/useCatalogStore';
import { useAuthStore } from '@/store/useAuthStore';
import { AdminStats, fetchAdminStats } from '@/services/catalogService';
import { fetchAdminOrdersApi } from '@/services/orderService';
import { Order } from '@/types';
import { formatCurrency } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

export function AdminOverviewPage() {
  const products = useCatalogStore((s) => s.products);
  const authToken = useAuthStore((s) => s.authToken);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!authToken) return;
    let active = true;
    setLoading(true);
    Promise.all([fetchAdminStats(authToken), fetchAdminOrdersApi(authToken)])
      .then(([s, o]) => {
        if (!active) return;
        setStats(s);
        setOrders(o);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authToken]);

  const totalProducts = stats?.total_products ?? 0;
  const publishedProducts = stats?.published_products ?? 0;
  const draftProducts = stats?.draft_products ?? 0;
  const outOfStockProducts = stats?.out_of_stock_products ?? 0;
  const totalCustomers = stats?.total_customers ?? 0;
  const totalOrders = stats?.total_orders ?? 0;
  const pendingOrders = stats?.pending_orders ?? 0;
  const completedOrders = stats?.completed_orders ?? 0;
  const totalRevenue = stats?.total_revenue ?? 0;

  // Revenue by segment from real DB orders
  const segmentRevenue: Record<string, number> = { Men: 0, Women: 0, Kids: 0 };
  orders.forEach((order) => {
    if (order.status === 'Cancelled') return;
    order.items.forEach((item) => {
      const prod = products.find((p) => p.id === item.productId);
      const seg = prod?.segment ?? 'Men';
      segmentRevenue[seg] = (segmentRevenue[seg] ?? 0) + item.unitPrice * item.quantity;
    });
  });

  const maxSegRev = Math.max(1, ...Object.values(segmentRevenue));

  const KPI_CARDS = [
    {
      label: 'Total Products',
      value: loading ? '—' : String(totalProducts),
      sub: `${publishedProducts} published · ${draftProducts} draft · ${outOfStockProducts} out of stock`,
      icon: Package,
    },
    {
      label: 'Registered Customers',
      value: loading ? '—' : String(totalCustomers),
      sub: 'Active client directory',
      icon: Users,
    },
    {
      label: 'Orders',
      value: loading ? '—' : String(totalOrders),
      sub: `${pendingOrders} pending · ${completedOrders} completed`,
      icon: Boxes,
    },
    {
      label: 'Total Revenue',
      value: loading ? '—' : formatCurrency(totalRevenue),
      sub: 'Excludes cancelled orders',
      icon: DollarSign,
    },
  ];

  return (
    <div className="space-y-10">
      <div className="flex flex-col justify-between gap-4 border-b border-cream/15 pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] uppercase tracking-[0.26em] text-cream/55">
            Executive Summary
          </p>
          <h1 className="mt-1 font-serif text-3xl font-normal text-cream sm:text-4xl">
            Dashboard Overview
          </h1>
        </div>
        <Link
          to="/admin/products/new"
          className="inline-flex items-center gap-2 border border-cream bg-cream px-5 py-2.5 text-xs uppercase tracking-[0.18em] text-cherry font-medium hover:bg-cream-300"
        >
          Add New Silhouette
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {KPI_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="border border-cream/20 bg-chocolate/60 p-6 space-y-3"
            >
              <div className="flex items-center justify-between text-cream/60">
                <span className="text-[10px] uppercase tracking-[0.2em]">
                  {card.label}
                </span>
                <Icon className="h-4 w-4" />
              </div>
              <p className="font-serif text-3xl text-cream">{card.value}</p>
              <p className="text-xs text-cream/60">{card.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Analytics Row */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Segment Revenue Chart */}
        <div className="border border-cream/20 bg-chocolate/50 p-6 lg:col-span-5 space-y-6">
          <div>
            <p className="text-[10px] uppercase tracking-[0.22em] text-cream/55">
              Performance
            </p>
            <h2 className="mt-1 font-serif text-2xl text-cream">
              Revenue by Segment
            </h2>
          </div>

          <div className="space-y-5">
            {Object.entries(segmentRevenue).map(([seg, amount]) => {
              const pct = Math.round((amount / maxSegRev) * 100);
              return (
                <div key={seg} className="space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="uppercase tracking-[0.18em] text-cream/85">
                      {seg}
                    </span>
                    <span className="font-medium text-cream">
                      {formatCurrency(amount)}
                    </span>
                  </div>
                  <div className="h-2 w-full bg-cherry-900">
                    <div
                      className="h-full bg-cream transition-all duration-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recent Orders */}
        <div className="border border-cream/20 bg-chocolate/50 p-6 lg:col-span-7 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] uppercase tracking-[0.22em] text-cream/55">
                Latest Activity
              </p>
              <h2 className="mt-1 font-serif text-2xl text-cream">
                Recent Orders
              </h2>
            </div>
            <Link
              to="/admin/orders"
              className="text-xs uppercase tracking-[0.18em] text-cream/75 hover:text-cream underline underline-offset-4"
            >
              Manage All
            </Link>
          </div>

          {orders.length === 0 ? (
            <p className="py-8 text-center text-xs text-cream/60">
              No orders placed yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-cream/15 text-[10px] uppercase tracking-[0.18em] text-cream/55">
                    <th className="pb-3">Order</th>
                    <th className="pb-3">Client</th>
                    <th className="pb-3">Total</th>
                    <th className="pb-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cream/10">
                  {orders.slice(0, 5).map((order) => (
                    <tr key={order.id}>
                      <td className="py-3.5 font-medium text-cream">
                        {order.orderNumber}
                      </td>
                      <td className="py-3.5 text-cream/80">{order.customerName}</td>
                      <td className="py-3.5 text-cream">
                        {formatCurrency(order.total)}
                      </td>
                      <td className="py-3.5">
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
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
