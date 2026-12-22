import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useAuthStore } from '@/store/useAuthStore';
import { useCatalogStore } from '@/store/useCatalogStore';
import {
  createAdminCategoryApi,
  deleteAdminCategoryApi,
  fetchAdminCategoriesApi,
  updateAdminCategoryApi,
} from '@/services/catalogService';
import { AudienceSegment, CategoryItem } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';

export function AdminCategoriesPage() {
  const authToken = useAuthStore((s) => s.authToken);
  const fetchPublicCatalog = useCatalogStore((s) => s.fetchPublicCatalog);

  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [name, setName] = useState('');
  const [segment, setSegment] = useState<AudienceSegment>('Men');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!authToken) return;
    fetchAdminCategoriesApi(authToken)
      .then(setCategories)
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load categories.')
      );
  }, [authToken]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken || !name.trim()) return;
    setError('');
    try {
      const created = await createAdminCategoryApi(authToken, {
        name: name.trim(),
        segment,
        description: description.trim() || `${segment}'s ${name.trim()} collection.`,
      });
      setCategories((prev) => [...prev, created]);
      setName('');
      setDescription('');
      void fetchPublicCatalog();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create category.');
    }
  };

  const handleToggle = async (cat: CategoryItem) => {
    if (!authToken) return;
    try {
      const updated = await updateAdminCategoryApi(authToken, cat.id, {
        is_active: !cat.isActive,
      });
      setCategories((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      void fetchPublicCatalog();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update category.');
    }
  };

  const handleDelete = async (id: string) => {
    if (!authToken) return;
    try {
      await deleteAdminCategoryApi(authToken, id);
      setCategories((prev) => prev.filter((c) => c.id !== id));
      void fetchPublicCatalog();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Cannot delete category while products are assigned to it.'
      );
    }
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-cream/15 pb-6">
        <p className="text-[11px] uppercase tracking-[0.26em] text-cream/55">
          Store Taxonomy
        </p>
        <h1 className="mt-1 font-serif text-3xl font-normal text-cream">
          Category Management
        </h1>
      </div>

      {error && (
        <div className="border border-red-400/40 bg-red-950/60 p-3 text-xs text-red-200">
          {error}
        </div>
      )}

      <form
        onSubmit={handleAdd}
        className="grid grid-cols-1 gap-4 border border-cream/20 bg-chocolate/50 p-6 md:grid-cols-4 md:items-end"
      >
        <div className="space-y-2">
          <Label>Category Name</Label>
          <Input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Boots"
          />
        </div>
        <div className="space-y-2">
          <Label>Segment</Label>
          <select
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
          <Label>Description</Label>
          <Input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short editorial note"
          />
        </div>
        <Button type="submit">
          <Plus className="h-4 w-4" />
          Add Category
        </Button>
      </form>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {categories.map((cat) => (
          <div
            key={cat.id}
            className="flex flex-col justify-between border border-cream/20 bg-chocolate/40 p-5 space-y-4"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-[0.2em] text-cream/55">
                  {cat.segment}
                </span>
                <button type="button" onClick={() => handleToggle(cat)}>
                  <Badge variant={cat.isActive ? 'success' : 'secondary'}>
                    {cat.isActive ? 'Active' : 'Inactive'}
                  </Badge>
                </button>
              </div>
              <h3 className="mt-2 font-serif text-xl text-cream">{cat.name}</h3>
              <p className="mt-1 text-xs text-cream/65">{cat.description}</p>
            </div>

            <div className="flex justify-end border-t border-cream/10 pt-3">
              <button
                type="button"
                onClick={() => handleDelete(cat.id)}
                className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-cream/55 hover:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
