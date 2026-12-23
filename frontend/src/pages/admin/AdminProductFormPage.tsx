import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowUp, Plus, Star, Trash2, Upload, X } from 'lucide-react';
import { useAuthStore } from '@/store/useAuthStore';
import { useCatalogStore } from '@/store/useCatalogStore';
import {
  addProductColorApi,
  addSizeToColorApi,
  createAdminProduct,
  deleteColorImageApi,
  deleteProductColorApi,
  deleteVariantApi,
  fetchAdminProduct,
  reorderColorImagesApi,
  updateAdminProduct,
  updateProductColorApi,
  updateVariantStockApi,
  uploadColorImagesApi,
} from '@/services/catalogService';
import { AudienceSegment, Product } from '@/types';
import { getDiscountedPrice } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SafeImage } from '@/components/common/SafeImage';

const SEGMENT_DEFAULT_CATEGORIES: Record<AudienceSegment, string[]> = {
  Men: ['Sneakers', 'Running Shoes', 'Casual Shoes', 'Formal Shoes', 'Sandals'],
  Women: ['Heels', 'Flats', 'Sneakers', 'Casual Shoes', 'Sandals'],
  Kids: ['School Shoes', 'Casual Sneakers', 'Sandals'],
};

export function AdminProductFormPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const authToken = useAuthStore((s) => s.authToken);
  const { categories, fetchPublicCatalog } = useCatalogStore();

  const isEditing = Boolean(id);

  const [product, setProduct] = useState<Product | null>(null);
  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [sku, setSku] = useState(`NUV-${Math.floor(100 + Math.random() * 900)}`);
  const [segment, setSegment] = useState<AudienceSegment>('Men');
  const [category, setCategory] = useState('Sneakers');
  const [collection, setCollection] = useState('Atelier Essentials');
  const [price, setPrice] = useState('250');
  const [discountPrice, setDiscountPrice] = useState('');
  const [description, setDescription] = useState('');
  const [materials, setMaterials] = useState(
    '100% Italian Calfskin, Cushioned Leather Insole'
  );
  const [isAvailable, setIsAvailable] = useState(true);
  const [isNewArrival, setIsNewArrival] = useState(false);
  const [isTrending, setIsTrending] = useState(false);

  // Variant & Image Management states (for editing existing product)
  const [newColorName, setNewColorName] = useState('');
  const [newColorHex, setNewColorHex] = useState('#300008');
  const [newColorSizes, setNewColorSizes] = useState('7, 8, 9, 10, 11');
  const [newColorStock, setNewColorStock] = useState('5');
  const [pendingFiles, setPendingFiles] = useState<Record<string, File[]>>({});
  const [pendingPreviews, setPendingPreviews] = useState<Record<string, string[]>>({});
  const [newSizeInputs, setNewSizeInputs] = useState<Record<string, string>>({});
  const [editingColorId, setEditingColorId] = useState<string | null>(null);
  const [editColorName, setEditColorName] = useState('');
  const [editColorHex, setEditColorHex] = useState('#300008');

  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [variantBusy, setVariantBusy] = useState(false);
  const [error, setError] = useState('');
  const [variantFeedback, setVariantFeedback] = useState('');

  const syncFromProduct = (p: Product) => {
    setProduct(p);
    setName(p.name);
    setSubtitle(p.subtitle);
    setSku(p.sku);
    setSegment(p.segment);
    setCategory(p.category);
    setCollection(p.collection);
    setPrice(String(p.price));
    if (p.discountPercent && p.discountPercent > 0) {
      setDiscountPrice(String(getDiscountedPrice(p.price, p.discountPercent)));
    } else {
      setDiscountPrice('');
    }
    setDescription(p.description);
    setMaterials(p.materials);
    setIsAvailable(p.isAvailable);
    setIsNewArrival(Boolean(p.isNewArrival));
    setIsTrending(Boolean(p.isTrending));
  };

  useEffect(() => {
    if (!isEditing || !id || !authToken) return;
    let active = true;
    setLoading(true);
    fetchAdminProduct(authToken, id)
      .then((p) => {
        if (active) syncFromProduct(p);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Failed to load product.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isEditing, id, authToken]);

  const segmentCategories = categories
    .filter((c) => c.segment === segment)
    .map((c) => c.name);
  const categoryOptions =
    segmentCategories.length > 0
      ? segmentCategories
      : SEGMENT_DEFAULT_CATEGORIES[segment];

  useEffect(() => {
    if (!categoryOptions.includes(category)) {
      setCategory(categoryOptions[0]);
    }
  }, [segment, categoryOptions.join(',')]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken) return;
    setError('');

    const parsedPrice = Number(price);
    const parsedDiscount =
      discountPrice.trim() !== '' ? Number(discountPrice) : null;

    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setError('Regular price must be greater than 0.');
      return;
    }
    if (
      parsedDiscount !== null &&
      (!Number.isFinite(parsedDiscount) ||
        parsedDiscount < 0 ||
        parsedDiscount >= parsedPrice)
    ) {
      setError('Discount price must be non-negative and less than regular price.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        subtitle: subtitle.trim(),
        sku: sku.trim().toUpperCase(),
        segment,
        category,
        collection: collection.trim() || 'Atelier Essentials',
        description: description.trim(),
        materials: materials.trim(),
        price: parsedPrice,
        discount_price: parsedDiscount,
        is_available: isAvailable,
        is_new_arrival: isNewArrival,
        is_trending: isTrending,
      };

      if (isEditing && id) {
        const updated = await updateAdminProduct(authToken, id, payload);
        syncFromProduct(updated);
        setVariantFeedback('Product details saved.');
        void fetchPublicCatalog();
      } else {
        const created = await createAdminProduct(authToken, payload);
        void fetchPublicCatalog();
        navigate(`/admin/products/${created.id}/edit`, { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      setSaving(false);
    }
  };

  // ---------------- Variant & Image Handlers ----------------

  const handleAddColor = async () => {
    if (!authToken || !product || !newColorName.trim()) return;
    setVariantBusy(true);
    setError('');
    setVariantFeedback('');
    try {
      const sizes = newColorSizes
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const updated = await addProductColorApi(authToken, product.id, {
        name: newColorName.trim(),
        hex: newColorHex,
        sizes,
        default_stock: Math.max(0, Number(newColorStock) || 0),
      });
      syncFromProduct(updated);
      setNewColorName('');
      setVariantFeedback('Colour variant added.');
      void fetchPublicCatalog();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add colour.');
    } finally {
      setVariantBusy(false);
    }
  };

  const handleSaveColorEdit = async (colorId: string) => {
    if (!authToken) return;
    setVariantBusy(true);
    setError('');
    try {
      const updated = await updateProductColorApi(authToken, colorId, {
        name: editColorName.trim(),
        hex: editColorHex,
      });
      syncFromProduct(updated);
      setEditingColorId(null);
      setVariantFeedback('Colour updated.');
      void fetchPublicCatalog();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update colour.');
    } finally {
      setVariantBusy(false);
    }
  };

  const handleDeleteColor = async (colorId: string) => {
    if (!authToken) return;
    setVariantBusy(true);
    setError('');
    try {
      const updated = await deleteProductColorApi(authToken, colorId);
      syncFromProduct(updated);
      setVariantFeedback('Colour variant removed.');
      void fetchPublicCatalog();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete colour.');
    } finally {
      setVariantBusy(false);
    }
  };

  const handleSelectFiles = (colorId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files ?? []);
    if (fileList.length === 0) return;
    setPendingFiles((prev) => ({
      ...prev,
      [colorId]: [...(prev[colorId] ?? []), ...fileList],
    }));
    const urls = fileList.map((f) => URL.createObjectURL(f));
    setPendingPreviews((prev) => ({
      ...prev,
      [colorId]: [...(prev[colorId] ?? []), ...urls],
    }));
    e.target.value = '';
  };

  const handleUploadPending = async (colorId: string) => {
    const files = pendingFiles[colorId] ?? [];
    if (!authToken || files.length === 0) return;
    setVariantBusy(true);
    setError('');
    try {
      const updated = await uploadColorImagesApi(authToken, colorId, files);
      syncFromProduct(updated);
      setPendingFiles((prev) => ({ ...prev, [colorId]: [] }));
      setPendingPreviews((prev) => ({ ...prev, [colorId]: [] }));
      setVariantFeedback('Images uploaded and assigned to colour.');
      void fetchPublicCatalog();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setVariantBusy(false);
    }
  };

  const handleSetMainImage = async (colorId: string, imageId: string, allIds: string[]) => {
    if (!authToken) return;
    const reordered = [imageId, ...allIds.filter((i) => i !== imageId)];
    setVariantBusy(true);
    try {
      const updated = await reorderColorImagesApi(authToken, colorId, reordered);
      syncFromProduct(updated);
      setVariantFeedback('Main display image updated.');
      void fetchPublicCatalog();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reorder failed.');
    } finally {
      setVariantBusy(false);
    }
  };

  const handleMoveImageLeft = async (colorId: string, idx: number, allIds: string[]) => {
    if (!authToken || idx <= 0) return;
    const next = [...allIds];
    [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
    setVariantBusy(true);
    try {
      const updated = await reorderColorImagesApi(authToken, colorId, next);
      syncFromProduct(updated);
      void fetchPublicCatalog();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reorder failed.');
    } finally {
      setVariantBusy(false);
    }
  };

  const handleDeleteImage = async (imageId: string) => {
    if (!authToken) return;
    setVariantBusy(true);
    try {
      const updated = await deleteColorImageApi(authToken, imageId);
      syncFromProduct(updated);
      setVariantFeedback('Image deleted.');
      void fetchPublicCatalog();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setVariantBusy(false);
    }
  };

  const handleAddSize = async (colorId: string) => {
    const size = (newSizeInputs[colorId] ?? '').trim();
    if (!authToken || !size) return;
    setVariantBusy(true);
    setError('');
    try {
      const updated = await addSizeToColorApi(authToken, colorId, {
        size,
        stock: 5,
      });
      syncFromProduct(updated);
      setNewSizeInputs((prev) => ({ ...prev, [colorId]: '' }));
      void fetchPublicCatalog();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add size.');
    } finally {
      setVariantBusy(false);
    }
  };

  const handleStockChange = async (variantId: string, stock: number) => {
    if (!authToken) return;
    try {
      const updated = await updateVariantStockApi(authToken, variantId, Math.max(0, stock));
      syncFromProduct(updated);
      void fetchPublicCatalog();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Stock update failed.');
    }
  };

  const handleDeleteVariant = async (variantId: string) => {
    if (!authToken) return;
    setVariantBusy(true);
    try {
      const updated = await deleteVariantApi(authToken, variantId);
      syncFromProduct(updated);
      void fetchPublicCatalog();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove size.');
    } finally {
      setVariantBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="p-10 text-xs uppercase tracking-[0.2em] text-cream/65">
        Loading silhouette details...
      </div>
    );
  }

  return (
    <div className="max-w-4xl space-y-10">
      <div>
        <Link
          to="/admin/products"
          className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-cream/65 hover:text-cream"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Products
        </Link>
        <h1 className="mt-3 font-serif text-3xl font-normal text-cream">
          {isEditing ? `Edit ${name || 'Product'}` : 'Add New Footwear Silhouette'}
        </h1>
        {!isEditing && (
          <p className="mt-1 text-xs text-cream/60">
            Save the product first, then add colour variants, upload studio photos,
            and set size-level stock.
          </p>
        )}
      </div>

      {error && (
        <div className="border border-red-400/40 bg-red-950/60 p-3 text-xs text-red-200">
          {error}
        </div>
      )}
      {variantFeedback && (
        <div className="border border-cream/30 bg-chocolate px-4 py-3 text-xs text-cream">
          {variantFeedback}
        </div>
      )}

      {/* Core Product Form */}
      <form
        onSubmit={handleSubmit}
        className="space-y-7 border border-cream/20 bg-chocolate/50 p-6 sm:p-8"
      >
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="prod-name">Product Name *</Label>
            <Input
              id="prod-name"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Valence Court Low"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="prod-sku">Product SKU *</Label>
            <Input
              id="prod-sku"
              required
              minLength={2}
              value={sku}
              onChange={(e) => setSku(e.target.value)}
            />
          </div>

          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="prod-subtitle">Subtitle</Label>
            <Input
              id="prod-subtitle"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="e.g. Full-Grain Italian Calfskin Sneaker"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="prod-segment">Audience Segment *</Label>
            <select
              id="prod-segment"
              value={segment}
              onChange={(e) => setSegment(e.target.value as AudienceSegment)}
              className="flex h-11 w-full border border-cream/25 bg-cherry-800/60 px-3 text-xs uppercase tracking-wider text-cream"
            >
              <option value="Men">Men</option>
              <option value="Women">Women</option>
              <option value="Kids">Kids</option>
            </select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="prod-category">Category *</Label>
            <select
              id="prod-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="flex h-11 w-full border border-cream/25 bg-cherry-800/60 px-3 text-xs uppercase tracking-wider text-cream"
            >
              {categoryOptions.map((catName) => (
                <option key={catName} value={catName}>
                  {catName}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="prod-price">Regular Price (USD) *</Label>
            <Input
              id="prod-price"
              type="number"
              min={1}
              step="0.01"
              required
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="prod-discount">Discount Price (USD, optional)</Label>
            <Input
              id="prod-discount"
              type="number"
              min={0}
              step="0.01"
              value={discountPrice}
              onChange={(e) => setDiscountPrice(e.target.value)}
              placeholder="Leave blank for no discount"
            />
          </div>

          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="prod-collection">Collection</Label>
            <Input
              id="prod-collection"
              value={collection}
              onChange={(e) => setCollection(e.target.value)}
            />
          </div>

          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="prod-desc">Product Description *</Label>
            <textarea
              id="prod-desc"
              rows={4}
              required
              minLength={5}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full border border-cream/25 bg-cherry-800/60 p-3 text-sm text-cream focus:border-cream focus:outline-none"
            />
          </div>

          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="prod-materials">Materials</Label>
            <Input
              id="prod-materials"
              value={materials}
              onChange={(e) => setMaterials(e.target.value)}
            />
          </div>
        </div>

        {/* Status & Visibility Flags */}
        <div className="grid grid-cols-1 gap-4 border-t border-cream/15 pt-6 sm:grid-cols-3 text-xs">
          <div className="space-y-2">
            <Label htmlFor="prod-status">Status</Label>
            <select
              id="prod-status"
              value={isAvailable ? 'published' : 'draft'}
              onChange={(e) => setIsAvailable(e.target.value === 'published')}
              className="flex h-11 w-full border border-cream/25 bg-cherry-800/60 px-3 text-xs uppercase tracking-wider text-cream"
            >
              <option value="published">Published</option>
              <option value="draft">Draft</option>
            </select>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 pt-6">
            <input
              type="checkbox"
              checked={isNewArrival}
              onChange={(e) => setIsNewArrival(e.target.checked)}
              className="accent-cream"
            />
            New Arrival (Yes/No)
          </label>

          <label className="flex cursor-pointer items-center gap-2.5 pt-6">
            <input
              type="checkbox"
              checked={isTrending}
              onChange={(e) => setIsTrending(e.target.checked)}
              className="accent-cream"
            />
            Featured Product (Yes/No)
          </label>
        </div>

        <div className="flex justify-end gap-4 border-t border-cream/15 pt-6">
          <Button type="button" variant="outline" asChild>
            <Link to="/admin/products">Back to List</Link>
          </Button>
          <Button type="submit" size="lg" disabled={saving}>
            {saving
              ? 'Saving...'
              : isEditing
              ? 'Save Product Details'
              : 'Create & Continue to Variants'}
          </Button>
        </div>
      </form>

      {/* Colour Variants, Images & Sizes Management */}
      {isEditing && product && (
        <section className="space-y-6 border border-cream/20 bg-chocolate/40 p-6 sm:p-8">
          <div className="border-b border-cream/15 pb-4">
            <p className="text-[10px] uppercase tracking-[0.24em] text-cream/55">
              Phases 1 &amp; 2 — Variants &amp; Studio Photography
            </p>
            <h2 className="mt-1 font-serif text-2xl text-cream">
              Colour Variants, Images &amp; Size Stock
            </h2>
            <p className="mt-1 text-xs text-cream/65">
              A colour only becomes visible on the customer storefront once at least
              one valid photograph is uploaded for that colour.
            </p>
          </div>

          {/* Add New Colour Variant */}
          <div className="grid grid-cols-1 gap-3 border border-cream/15 bg-cherry-900/50 p-4 sm:grid-cols-12 sm:items-end">
            <div className="space-y-1.5 sm:col-span-3">
              <Label>Colour Name</Label>
              <Input
                value={newColorName}
                onChange={(e) => setNewColorName(e.target.value)}
                placeholder="e.g. Espresso"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Hex Code</Label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={newColorHex}
                  onChange={(e) => setNewColorHex(e.target.value)}
                  className="h-11 w-12 cursor-pointer border border-cream/25 bg-transparent p-1"
                />
                <span className="text-[11px] text-cream/70">{newColorHex}</span>
              </div>
            </div>
            <div className="space-y-1.5 sm:col-span-4">
              <Label>Initial Sizes (comma-separated)</Label>
              <Input
                value={newColorSizes}
                onChange={(e) => setNewColorSizes(e.target.value)}
                placeholder="7, 8, 9, 10"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-1">
              <Label>Stock</Label>
              <Input
                type="number"
                min={0}
                value={newColorStock}
                onChange={(e) => setNewColorStock(e.target.value)}
              />
            </div>
            <div className="sm:col-span-2">
              <Button
                type="button"
                disabled={variantBusy || !newColorName.trim()}
                onClick={handleAddColor}
                className="w-full"
              >
                <Plus className="h-4 w-4" />
                Add
              </Button>
            </div>
          </div>

          {/* Existing Colours */}
          <div className="space-y-6">
            {product.colors.map((color) => {
              const colorId = color.id ?? color.name;
              const imageItems = color.imageItems ?? [];
              const allImageIds = imageItems.map((i) => i.id);
              const colorVariants = product.variants.filter(
                (v) => v.colorName === color.name
              );
              const previews = pendingPreviews[colorId] ?? [];

              return (
                <div
                  key={colorId}
                  className="border border-cream/20 bg-cherry-900/60 p-5 space-y-5"
                >
                  {/* Colour Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cream/15 pb-3">
                    {editingColorId === colorId ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <Input
                          value={editColorName}
                          onChange={(e) => setEditColorName(e.target.value)}
                          className="h-9 w-40"
                        />
                        <input
                          type="color"
                          value={editColorHex}
                          onChange={(e) => setEditColorHex(e.target.value)}
                          className="h-9 w-10 border border-cream/25 bg-transparent p-0.5"
                        />
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => handleSaveColorEdit(colorId)}
                        >
                          Save
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setEditingColorId(null)}
                        >
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-3">
                        <span
                          className="h-4 w-4 rounded-full border border-cream/40"
                          style={{ backgroundColor: color.hex }}
                        />
                        <span className="font-display text-base uppercase tracking-[0.18em] text-cream">
                          {color.name}
                        </span>
                        <span className="text-[11px] text-cream/55">
                          ({imageItems.length}{' '}
                          {imageItems.length === 1 ? 'photo' : 'photos'})
                        </span>
                        {imageItems.length === 0 && (
                          <span className="border border-amber-400/30 bg-amber-950/60 px-2 py-0.5 text-[10px] uppercase tracking-wider text-amber-200">
                            Hidden until photo uploaded
                          </span>
                        )}
                      </div>
                    )}

                    <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider">
                      {color.id && editingColorId !== colorId && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingColorId(colorId);
                            setEditColorName(color.name);
                            setEditColorHex(color.hex);
                          }}
                          className="text-cream/70 hover:text-cream"
                        >
                          Edit Colour
                        </button>
                      )}
                      {color.id && (
                        <button
                          type="button"
                          disabled={variantBusy}
                          onClick={() => handleDeleteColor(colorId)}
                          className="inline-flex items-center gap-1 text-cream/55 hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Remove
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Image Gallery & Upload */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-3">
                      {imageItems.map((img, idx) => (
                        <div
                          key={img.id}
                          className="relative w-24 border border-cream/25 bg-cherry-900 p-1 space-y-1.5"
                        >
                          <SafeImage
                            src={img.url}
                            alt={`${color.name} view ${idx + 1}`}
                            className="h-24 w-full object-cover"
                          />
                          <div className="flex items-center justify-between px-0.5">
                            {idx === 0 ? (
                              <span className="text-[9px] uppercase tracking-wider text-cream">
                                Main
                              </span>
                            ) : (
                              <button
                                type="button"
                                title="Set as main image"
                                onClick={() =>
                                  handleSetMainImage(colorId, img.id, allImageIds)
                                }
                                className="text-cream/65 hover:text-cream"
                              >
                                <Star className="h-3 w-3" />
                              </button>
                            )}
                            {idx > 0 && (
                              <button
                                type="button"
                                title="Move left"
                                onClick={() =>
                                  handleMoveImageLeft(colorId, idx, allImageIds)
                                }
                                className="text-cream/65 hover:text-cream"
                              >
                                <ArrowUp className="h-3 w-3 -rotate-90" />
                              </button>
                            )}
                            <button
                              type="button"
                              title="Delete image"
                              onClick={() => handleDeleteImage(img.id)}
                              className="text-cream/55 hover:text-red-300"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Preview Before Saving */}
                    {previews.length > 0 && (
                      <div className="border border-dashed border-cream/30 bg-chocolate/40 p-3 space-y-3">
                        <p className="text-[10px] uppercase tracking-[0.18em] text-cream/75">
                          Ready to Upload ({previews.length} selected)
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {previews.map((src, i) => (
                            <img
                              key={i}
                              src={src}
                              alt="Preview"
                              className="h-16 w-16 object-cover border border-cream/25"
                            />
                          ))}
                        </div>
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            size="sm"
                            disabled={variantBusy}
                            onClick={() => handleUploadPending(colorId)}
                          >
                            Upload &amp; Save Photos
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setPendingFiles((p) => ({ ...p, [colorId]: [] }));
                              setPendingPreviews((p) => ({ ...p, [colorId]: [] }));
                            }}
                          >
                            Clear
                          </Button>
                        </div>
                      </div>
                    )}

                    {color.id && (
                      <label className="inline-flex cursor-pointer items-center gap-2 border border-cream/30 px-4 py-2 text-[11px] uppercase tracking-[0.16em] text-cream/85 hover:bg-cream hover:text-cherry">
                        <Upload className="h-3.5 w-3.5" />
                        Select Images (JPEG, PNG, WEBP · Max 5MB)
                        <input
                          type="file"
                          multiple
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(e) => handleSelectFiles(colorId, e)}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>

                  {/* Sizes & Stock for this Colour */}
                  <div className="space-y-3 border-t border-cream/10 pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-[10px] uppercase tracking-[0.2em] text-cream/60">
                        Sizes &amp; Independent Stock
                      </span>
                      {color.id && (
                        <div className="flex items-center gap-2">
                          <Input
                            value={newSizeInputs[colorId] ?? ''}
                            onChange={(e) =>
                              setNewSizeInputs((prev) => ({
                                ...prev,
                                [colorId]: e.target.value,
                              }))
                            }
                            placeholder="Add size (e.g. 12)"
                            className="h-8 w-36 text-xs"
                          />
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={variantBusy}
                            onClick={() => handleAddSize(colorId)}
                            className="h-8"
                          >
                            Add Size
                          </Button>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                      {colorVariants.map((v) => (
                        <div
                          key={v.id}
                          className="flex items-center justify-between gap-1.5 border border-cream/20 bg-cherry-800/60 px-2.5 py-2"
                        >
                          <span className="text-xs font-medium text-cream">
                            {v.size}
                          </span>
                          <input
                            type="number"
                            min={0}
                            value={v.stock}
                            onChange={(e) =>
                              handleStockChange(v.id, Number(e.target.value))
                            }
                            aria-label={`Stock for ${color.name} size ${v.size}`}
                            className="w-14 border border-cream/20 bg-cherry-900 px-1.5 py-1 text-right text-xs text-cream"
                          />
                          <button
                            type="button"
                            onClick={() => handleDeleteVariant(v.id)}
                            title="Remove size"
                            className="text-cream/45 hover:text-red-300"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
