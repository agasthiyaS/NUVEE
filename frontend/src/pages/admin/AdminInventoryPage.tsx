import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { useAuthStore } from '@/store/useAuthStore';
import { useCatalogStore } from '@/store/useCatalogStore';
import {
  fetchAdminProducts,
  updateVariantStockApi,
} from '@/services/catalogService';
import { Product } from '@/types';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

export function AdminInventoryPage() {
  const authToken = useAuthStore((s) => s.authToken);
  const fetchPublicCatalog = useCatalogStore((s) => s.fetchPublicCatalog);

  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!authToken) return;
    setLoading(true);
    fetchAdminProducts(authToken, { pageSize: 100 })
      .then((res) => {
        setProducts(res.items);
        if (res.items.length > 0 && !selectedProductId) {
          setSelectedProductId(res.items[0].id);
        }
      })
      .finally(() => setLoading(false));
  }, [authToken]);

  const filteredProducts = products.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.sku.toLowerCase().includes(search.toLowerCase())
  );

  const activeProduct =
    products.find((p) => p.id === selectedProductId) ?? filteredProducts[0];

  const handleStockUpdate = async (variantId: string, stock: number) => {
    if (!authToken) return;
    const clamped = Math.max(0, stock);
    try {
      const updated = await updateVariantStockApi(authToken, variantId, clamped);
      setProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      void fetchPublicCatalog();
    } catch {
      // ignore transient error
    }
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-cream/15 pb-6">
        <p className="text-[11px] uppercase tracking-[0.26em] text-cream/55">
          Variant Stock Matrix
        </p>
        <h1 className="mt-1 font-serif text-3xl font-normal text-cream">
          Inventory Management
        </h1>
        <p className="mt-2 text-xs text-cream/65">
          Adjust stock per size and colour combination in PostgreSQL. Changes
          reflect immediately on the customer storefront.
        </p>
      </div>

      {loading ? (
        <div className="p-10 text-xs uppercase tracking-[0.2em] text-cream/60">
          Loading inventory...
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left: Product selector */}
          <div className="space-y-4 lg:col-span-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-cream/45" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter products..."
                className="pl-10"
              />
            </div>

            <div className="max-h-[540px] divide-y divide-cream/10 overflow-y-auto border border-cream/20 bg-chocolate/40">
              {filteredProducts.map((p) => {
                const total = p.variants.reduce((sum, v) => sum + v.stock, 0);
                const isSelected = activeProduct?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedProductId(p.id)}
                    className={`flex w-full items-center justify-between p-4 text-left transition-colors ${
                      isSelected ? 'bg-cream text-cherry' : 'hover:bg-cream/5'
                    }`}
                  >
                    <div>
                      <p className="font-serif text-base">{p.name}</p>
                      <p
                        className={`text-[10px] uppercase tracking-wider ${
                          isSelected ? 'text-cherry/70' : 'text-cream/50'
                        }`}
                      >
                        {p.segment} · {p.sku}
                      </p>
                    </div>
                    <span className="text-xs font-medium">{total} pairs</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Variant Table */}
          <div className="lg:col-span-8">
            {activeProduct ? (
              <div className="border border-cream/20 bg-chocolate/50 p-6 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-cream/15 pb-4">
                  <div>
                    <h2 className="font-serif text-2xl text-cream">
                      {activeProduct.name}
                    </h2>
                    <p className="text-xs text-cream/60">
                      {activeProduct.segment} · {activeProduct.category} ·{' '}
                      {activeProduct.sku}
                    </p>
                  </div>
                  <Badge variant={activeProduct.isAvailable ? 'success' : 'secondary'}>
                    {activeProduct.isAvailable ? 'Published' : 'Draft'}
                  </Badge>
                </div>

                {activeProduct.variants.length === 0 ? (
                  <p className="text-xs text-cream/65">
                    No size/colour variants configured yet. Add colours and sizes on
                    the Edit Product page.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-cream/15 text-[10px] uppercase tracking-[0.18em] text-cream/55">
                          <th className="pb-3">Size</th>
                          <th className="pb-3">Colour</th>
                          <th className="pb-3">Status</th>
                          <th className="pb-3 text-right">Stock Quantity</th>
                          <th className="pb-3 text-right">Quick Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-cream/10">
                        {activeProduct.variants.map((variant) => (
                          <tr key={variant.id}>
                            <td className="py-3 font-medium text-cream">
                              {variant.size}
                            </td>
                            <td className="py-3">
                              <span className="inline-flex items-center gap-2 text-cream/85">
                                <span
                                  className="h-3 w-3 rounded-full border border-cream/30"
                                  style={{ backgroundColor: variant.colorHex }}
                                />
                                {variant.colorName}
                              </span>
                            </td>
                            <td className="py-3">
                              {variant.stock === 0 ? (
                                <Badge variant="destructive">Out of Stock</Badge>
                              ) : variant.stock <= 3 ? (
                                <Badge variant="warning">Low Stock</Badge>
                              ) : (
                                <Badge variant="success">In Stock</Badge>
                              )}
                            </td>
                            <td className="py-3 text-right">
                              <input
                                type="number"
                                min={0}
                                value={variant.stock}
                                onChange={(e) =>
                                  handleStockUpdate(
                                    variant.id,
                                    Number(e.target.value)
                                  )
                                }
                                className="w-24 border border-cream/25 bg-cherry-900 px-3 py-1.5 text-right text-xs text-cream focus:border-cream focus:outline-none"
                              />
                            </td>
                            <td className="py-3 text-right">
                              {variant.stock > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => handleStockUpdate(variant.id, 0)}
                                  className="text-[10px] uppercase tracking-wider text-cream/60 hover:text-red-300"
                                >
                                  Mark Out
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleStockUpdate(variant.id, 5)}
                                  className="text-[10px] uppercase tracking-wider text-cream/75 hover:text-cream"
                                >
                                  Restore (5)
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ) : (
              <div className="border border-cream/15 p-10 text-center text-sm text-cream/60">
                Select a product to manage its variant inventory.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
