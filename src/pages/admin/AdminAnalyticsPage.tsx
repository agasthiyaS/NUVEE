import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/useAuthStore';
import { fetchAdminProducts } from '@/services/catalogService';
import { fetchAdminOrdersApi } from '@/services/orderService';
import { Order, Product } from '@/types';
import { formatCurrency } from '@/lib/utils';

export function AdminAnalyticsPage() {
  const authToken = useAuthStore((s) => s.authToken);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);

  useEffect(() => {
    if (!authToken) return;
    Promise.all([
      fetchAdminProducts(authToken, { pageSize: 100 }),
      fetchAdminOrdersApi(authToken),
    ])
      .then(([pRes, oRes]) => {
        setProducts(pRes.items);
        setOrders(oRes);
      })
      .catch(() => {});
  }, [authToken]);

  const validOrders = orders.filter((o) => o.status !== 'Cancelled');
  const totalRevenue = validOrders.reduce((sum, o) => sum + o.total, 0);
  const avgOrderValue =
    validOrders.length > 0 ? Math.round(totalRevenue / validOrders.length) : 0;

  const productUnits: Record<string, { name: string; units: number; revenue: number }> =
    {};
  validOrders.forEach((order) => {
    order.items.forEach((item) => {
      if (!productUnits[item.productId]) {
        productUnits[item.productId] = {
          name: item.productName,
          units: 0,
          revenue: 0,
        };
      }
      productUnits[item.productId].units += item.quantity;
      productUnits[item.productId].revenue += item.unitPrice * item.quantity;
    });
  });

  const topSilhouettes = Object.values(productUnits)
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);

  const lowStockVariants = products.flatMap((p) =>
    p.variants
      .filter((v) => v.stock <= 2)
      .map((v) => ({
        productName: p.name,
        size: v.size,
        color: v.colorName,
        stock: v.stock,
      }))
  );

  return (
    <div className="space-y-8">
      <div className="border-b border-cream/15 pb-6">
        <p className="text-[11px] uppercase tracking-[0.26em] text-cream/55">
          Atelier Intelligence
        </p>
        <h1 className="mt-1 font-serif text-3xl font-normal text-cream">
          Sales Analytics
        </h1>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <div className="border border-cream/20 bg-chocolate/60 p-6">
          <p className="text-[10px] uppercase tracking-[0.2em] text-cream/55">
            Gross Revenue
          </p>
          <p className="mt-2 font-serif text-3xl text-cream">
            {formatCurrency(totalRevenue)}
          </p>
        </div>
        <div className="border border-cream/20 bg-chocolate/60 p-6">
          <p className="text-[10px] uppercase tracking-[0.2em] text-cream/55">
            Average Order Value
          </p>
          <p className="mt-2 font-serif text-3xl text-cream">
            {formatCurrency(avgOrderValue)}
          </p>
        </div>
        <div className="border border-cream/20 bg-chocolate/60 p-6">
          <p className="text-[10px] uppercase tracking-[0.2em] text-cream/55">
            Low / Zero Stock Variants
          </p>
          <p className="mt-2 font-serif text-3xl text-cream">
            {lowStockVariants.length}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <div className="border border-cream/20 bg-chocolate/50 p-6 space-y-5">
          <h2 className="font-serif text-2xl text-cream">
            Top Performing Silhouettes
          </h2>
          {topSilhouettes.length === 0 ? (
            <p className="text-xs text-cream/60">No order data recorded yet.</p>
          ) : (
            <div className="space-y-4">
              {topSilhouettes.map((item) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between border-b border-cream/10 pb-3 text-xs"
                >
                  <div>
                    <p className="font-serif text-base text-cream">{item.name}</p>
                    <p className="text-cream/60">{item.units} units sold</p>
                  </div>
                  <span className="font-medium text-cream">
                    {formatCurrency(item.revenue)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="border border-cream/20 bg-chocolate/50 p-6 space-y-5">
          <h2 className="font-serif text-2xl text-cream">
            Restock Alerts (≤ 2 Pairs)
          </h2>
          <div className="max-h-72 space-y-2.5 overflow-y-auto pr-2 text-xs">
            {lowStockVariants.slice(0, 12).map((alert, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between border-b border-cream/10 pb-2"
              >
                <span className="text-cream/85">
                  {alert.productName} · Size {alert.size} ({alert.color})
                </span>
                <span
                  className={
                    alert.stock === 0 ? 'text-red-300 font-medium' : 'text-amber-300'
                  }
                >
                  {alert.stock === 0 ? 'Out of Stock' : `${alert.stock} left`}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
