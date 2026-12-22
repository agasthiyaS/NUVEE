import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Edit, Plus, Search, Trash2 } from 'lucide-react';
import { useAuthStore } from '@/store/useAuthStore';
import { useCatalogStore } from '@/store/useCatalogStore';
import {
  deleteAdminProduct,
  fetchAdminProducts,
  updateAdminProduct,
} from '@/services/catalogService';
import { Product } from '@/types';
import { formatCurrency, getDiscountedPrice } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { SafeImage } from '@/components/common/SafeImage';
import { FootwearPlaceholder } from '@/components/common/FootwearPlaceholder';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const PAGE_SIZE = 10;

export function AdminProductsPage() {
  const authToken = useAuthStore((s) => s.authToken);
  const fetchPublicCatalog = useCatalogStore((s) => s.fetchPublicCatalog);

  const [items, setItems] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [segmentFilter, setSegmentFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadProducts = async (targetPage = page) => {
    if (!authToken) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetchAdminProducts(authToken, {
        search,
        segment: segmentFilter,
        statusFilter,
        page: targetPage,
        pageSize: PAGE_SIZE,
      });
      setItems(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load products.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadProducts(page);
    }, 180);
    return () => clearTimeout(timer);
  }, [authToken, search, segmentFilter, statusFilter, page]);

  const handleToggleStatus = async (product: Product) => {
    if (!authToken) return;
    try {
      const updated = await updateAdminProduct(authToken, product.id, {
        is_available: !product.isAvailable,
      });
      setItems((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      void fetchPublicCatalog();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!authToken || !deleteTarget) return;
    setDeleting(true);
    setFeedback('');
    setError('');
    try {
      const res = await deleteAdminProduct(authToken, deleteTarget.id);
      setFeedback(res.detail);
      setDeleteTarget(null);
      await loadProducts(page);
      void fetchPublicCatalog();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setDeleting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 border-b border-cream/15 pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-[11px] uppercase tracking-[0.26em] text-cream/55">
            Catalog Control
          </p>
          <h1 className="mt-1 font-serif text-3xl font-normal text-cream">
            Product Management
          </h1>
        </div>
        <Button asChild>
          <Link to="/admin/products/new">
            <Plus className="h-4 w-4" />
            Add Product
          </Link>
        </Button>
      </div>

      {feedback && (
        <div className="border border-cream/30 bg-chocolate px-4 py-3 text-xs text-cream">
          {feedback}
        </div>
      )}
      {error && (
        <div className="border border-red-400/40 bg-red-950/60 px-4 py-3 text-xs text-red-200">
          {error}
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-cream/45" />
          <Input
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search SKU, name, category..."
            className="pl-10"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={segmentFilter}
            onChange={(e) => {
              setPage(1);
              setSegmentFilter(e.target.value);
            }}
            aria-label="Filter by category segment"
            className="h-11 border border-cream/25 bg-cherry-800/60 px-3 text-xs uppercase tracking-wider text-cream"
          >
            <option value="All">All Segments</option>
            <option value="Men">Men</option>
            <option value="Women">Women</option>
            <option value="Kids">Kids</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              setStatusFilter(e.target.value);
            }}
            aria-label="Filter by publication status"
            className="h-11 border border-cream/25 bg-cherry-800/60 px-3 text-xs uppercase tracking-wider text-cream"
          >
            <option value="all">All Statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
          </select>
        </div>
      </div>

      {/* Product Table */}
      <div className="overflow-x-auto border border-cream/20 bg-chocolate/40">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-cream/15 bg-chocolate/80 text-[10px] uppercase tracking-[0.18em] text-cream/60">
              <th className="p-4">Product</th>
              <th className="p-4">Category</th>
              <th className="p-4">Price</th>
              <th className="p-4">Stock</th>
              <th className="p-4">Status</th>
              <th className="p-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-cream/10">
            {loading ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-cream/60">
                  Loading catalog...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-8 text-center text-cream/60">
                  No products match your search or filters.
                </td>
              </tr>
            ) : (
              items.map((product) => {
                const totalStock = product.variants.reduce(
                  (sum, v) => sum + v.stock,
                  0
                );
                const finalPrice = getDiscountedPrice(
                  product.price,
                  product.discountPercent
                );
                const thumb = product.images[0];

                return (
                  <tr key={product.id} className="hover:bg-cream/5">
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-10 shrink-0 overflow-hidden bg-cherry-900">
                          {thumb ? (
                            <SafeImage
                              src={thumb}
                              alt={product.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <FootwearPlaceholder
                              category={product.category}
                              compact
                            />
                          )}
                        </div>
                        <div>
                          <p className="font-serif text-base text-cream">
                            {product.name}
                          </p>
                          <p className="text-[10px] uppercase tracking-wider text-cream/50">
                            {product.sku}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="p-4 text-cream/80">
                      {product.segment} · {product.category}
                    </td>
                    <td className="p-4 text-cream">
                      {formatCurrency(finalPrice)}
                      {(product.discountPercent ?? 0) > 0 && (
                        <span className="ml-2 text-[10px] text-cream/50 line-through">
                          {formatCurrency(product.price)}
                        </span>
                      )}
                    </td>
                    <td className="p-4">
                      <span
                        className={
                          totalStock === 0 ? 'text-red-300' : 'text-cream/85'
                        }
                      >
                        {totalStock === 0 ? 'Out of stock' : `${totalStock} pairs`}
                      </span>
                    </td>
                    <td className="p-4">
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(product)}
                        title="Click to toggle Published / Draft"
                      >
                        <Badge
                          variant={product.isAvailable ? 'success' : 'secondary'}
                        >
                          {product.isAvailable ? 'Published' : 'Draft'}
                        </Badge>
                      </button>
                    </td>
                    <td className="p-4 text-right">
                      <div className="inline-flex items-center gap-3">
                        <Link
                          to={`/admin/products/${product.id}/edit`}
                          className="text-cream/75 hover:text-cream"
                          aria-label={`Edit ${product.name}`}
                        >
                          <Edit className="h-4 w-4" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(product)}
                          className="text-cream/55 hover:text-red-300"
                          aria-label={`Delete ${product.name}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-cream/70">
          <span>
            Showing page {page} of {totalPages} ({total} products)
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Silhouette</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete{' '}
              <span className="text-cream font-medium">
                {deleteTarget?.name}
              </span>{' '}
              ({deleteTarget?.sku})? If this product has existing orders, it will
              be safely unpublished instead of permanently removed.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 flex justify-end gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleting}
              onClick={handleConfirmDelete}
            >
              {deleting ? 'Processing...' : 'Confirm Delete'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
