import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { useCatalogStore } from '@/store/useCatalogStore';
import { ProductCard } from '@/components/products/ProductCard';
import { AudienceSegment } from '@/types';
import { getDiscountedPrice, getPhotographedColors } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

type SortOption = 'featured' | 'price-asc' | 'price-desc' | 'newest' | 'best';

export function ShopPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const products = useCatalogStore((s) => s.products);

  const [search, setSearch] = useState(searchParams.get('search') ?? '');
  const [segment, setSegment] = useState<AudienceSegment | 'All'>(
    (searchParams.get('segment') as AudienceSegment) || 'All'
  );
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedCollection, setSelectedCollection] = useState<string>(
    searchParams.get('collection') ?? 'All'
  );
  const [selectedSize, setSelectedSize] = useState<string>('All');
  const [selectedColor, setSelectedColor] = useState<string>('All');
  const [maxPrice, setMaxPrice] = useState<number>(500);
  const [inStockOnly, setInStockOnly] = useState<boolean>(false);
  const [newOnly, setNewOnly] = useState<boolean>(
    searchParams.get('filter') === 'new'
  );
  const [sortBy, setSortBy] = useState<SortOption>(
    (searchParams.get('sort') as SortOption) || 'featured'
  );
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  // Sync URL query changes when navigating from navbar links
  useEffect(() => {
    const urlSeg = (searchParams.get('segment') as AudienceSegment) || 'All';
    const urlSearch = searchParams.get('search') ?? '';
    const urlCol = searchParams.get('collection') ?? 'All';
    const urlNew = searchParams.get('filter') === 'new';
    const urlSort = (searchParams.get('sort') as SortOption) || 'featured';

    setSegment(urlSeg);
    setSearch(urlSearch);
    setSelectedCollection(urlCol);
    setNewOnly(urlNew);
    setSortBy(urlSort);
    setSelectedCategory('All');
  }, [searchParams]);

  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (segment === 'All' || p.segment === segment) {
        set.add(p.category);
      }
    });
    return ['All', ...Array.from(set)];
  }, [products, segment]);

  const allSizes = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (segment === 'All' || p.segment === segment) {
        p.sizes.forEach((s) => set.add(s));
      }
    });
    return ['All', ...Array.from(set)];
  }, [products, segment]);

  const allColors = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.isAvailable) {
        getPhotographedColors(p.colors).forEach((c) => set.add(c.name));
      }
    });
    return ['All', ...Array.from(set)];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const list = products.filter((product) => {
      const photographedColors = getPhotographedColors(product.colors);
      if (!product.isAvailable || photographedColors.length === 0) return false;
      if (segment !== 'All' && product.segment !== segment) return false;
      if (selectedCategory !== 'All' && product.category !== selectedCategory)
        return false;
      if (selectedCollection !== 'All' && product.collection !== selectedCollection)
        return false;
      if (newOnly && !product.isNewArrival) return false;

      const finalPrice = getDiscountedPrice(product.price, product.discountPercent);
      if (finalPrice > maxPrice) return false;

      const visibleColorNames = new Set(photographedColors.map((c) => c.name));

      if (
        selectedSize !== 'All' &&
        !product.variants.some(
          (v) =>
            visibleColorNames.has(v.colorName) &&
            v.size === selectedSize &&
            v.stock > 0
        )
      ) {
        return false;
      }

      if (
        selectedColor !== 'All' &&
        !photographedColors.some((c) => c.name === selectedColor)
      ) {
        return false;
      }

      if (inStockOnly) {
        const total = product.variants
          .filter((v) => visibleColorNames.has(v.colorName))
          .reduce((sum, v) => sum + v.stock, 0);
        if (total === 0) return false;
      }

      if (search.trim()) {
        const q = search.toLowerCase();
        const match =
          product.name.toLowerCase().includes(q) ||
          product.category.toLowerCase().includes(q) ||
          product.collection.toLowerCase().includes(q) ||
          product.description.toLowerCase().includes(q);
        if (!match) return false;
      }

      return true;
    });

    return [...list].sort((a, b) => {
      const priceA = getDiscountedPrice(a.price, a.discountPercent);
      const priceB = getDiscountedPrice(b.price, b.discountPercent);
      if (sortBy === 'price-asc') return priceA - priceB;
      if (sortBy === 'price-desc') return priceB - priceA;
      if (sortBy === 'newest') {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      if (sortBy === 'best') {
        return Number(Boolean(b.isBestSeller)) - Number(Boolean(a.isBestSeller));
      }
      return 0;
    });
  }, [
    products,
    segment,
    selectedCategory,
    selectedCollection,
    newOnly,
    maxPrice,
    selectedSize,
    selectedColor,
    inStockOnly,
    search,
    sortBy,
  ]);

  const clearFilters = () => {
    setSearch('');
    setSegment('All');
    setSelectedCategory('All');
    setSelectedCollection('All');
    setSelectedSize('All');
    setSelectedColor('All');
    setMaxPrice(500);
    setInStockOnly(false);
    setNewOnly(false);
    setSortBy('featured');
    setSearchParams({});
  };

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-12 sm:px-6 lg:px-10">
      {/* Header */}
      <div className="border-b border-cream/15 pb-8">
        <p className="text-[11px] uppercase tracking-[0.28em] text-cream/55">
          NUVEE Collection
        </p>
        <div className="mt-2 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <h1 className="font-serif text-4xl font-normal sm:text-5xl">
            {segment === 'All' ? 'All Footwear' : `${segment}'s Footwear`}
          </h1>
          <p className="text-xs uppercase tracking-[0.2em] text-cream/60">
            {filteredProducts.length} {filteredProducts.length === 1 ? 'Silhouette' : 'Silhouettes'}
          </p>
        </div>

        {/* Segment Tabs */}
        <div className="mt-8 flex flex-wrap items-center gap-3">
          {(['All', 'Men', 'Women', 'Kids'] as const).map((seg) => (
            <button
              key={seg}
              type="button"
              onClick={() => {
                setSegment(seg);
                setSelectedCategory('All');
              }}
              className={`border px-5 py-2 text-[11px] uppercase tracking-[0.2em] transition-colors ${
                segment === seg
                  ? 'border-cream bg-cream text-cherry font-medium'
                  : 'border-cream/25 text-cream/75 hover:border-cream'
              }`}
            >
              {seg}
            </button>
          ))}
        </div>
      </div>

      {/* Search & Sort Bar */}
      <div className="mt-6 flex flex-col gap-4 border-b border-cream/10 pb-6 md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-cream/45" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by silhouette, category..."
            className="pl-10"
          />
        </div>

        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setMobileFiltersOpen(!mobileFiltersOpen)}
            className="lg:hidden"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Filters
          </Button>

          <div className="w-52">
            <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortOption)}>
              <SelectTrigger>
                <SelectValue placeholder="Sort by" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="featured">Featured</SelectItem>
                <SelectItem value="newest">Newest Arrivals</SelectItem>
                <SelectItem value="best">Best Sellers</SelectItem>
                <SelectItem value="price-asc">Price: Low to High</SelectItem>
                <SelectItem value="price-desc">Price: High to Low</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* Main Content: Sidebar Filters + Product Grid */}
      <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-12">
        {/* Sidebar Filters */}
        <aside
          className={`space-y-8 lg:col-span-3 ${
            mobileFiltersOpen ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="flex items-center justify-between border-b border-cream/15 pb-3">
            <span className="text-xs uppercase tracking-[0.2em] text-cream">
              Refine Selection
            </span>
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.16em] text-cream/60 hover:text-cream"
            >
              <X className="h-3 w-3" />
              Clear All
            </button>
          </div>

          {/* Category */}
          <div className="space-y-3">
            <h3 className="text-[11px] font-sans uppercase tracking-[0.2em] text-cream/60">
              Category
            </h3>
            <div className="flex flex-wrap gap-2">
              {availableCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`border px-3 py-1.5 text-[11px] uppercase tracking-wider transition-colors ${
                    selectedCategory === cat
                      ? 'border-cream bg-cream text-cherry font-medium'
                      : 'border-cream/20 text-cream/75 hover:border-cream/60'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Size */}
          <div className="space-y-3">
            <h3 className="text-[11px] font-sans uppercase tracking-[0.2em] text-cream/60">
              Size (In Stock)
            </h3>
            <div className="flex flex-wrap gap-2">
              {allSizes.map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => setSelectedSize(size)}
                  className={`min-w-[40px] border px-2.5 py-1.5 text-xs transition-colors ${
                    selectedSize === size
                      ? 'border-cream bg-cream text-cherry font-medium'
                      : 'border-cream/20 text-cream/75 hover:border-cream/60'
                  }`}
                >
                  {size}
                </button>
              ))}
            </div>
          </div>

          {/* Colour */}
          <div className="space-y-3">
            <h3 className="text-[11px] font-sans uppercase tracking-[0.2em] text-cream/60">
              Colour
            </h3>
            <div className="flex flex-wrap gap-2">
              {allColors.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setSelectedColor(color)}
                  className={`border px-3 py-1.5 text-[11px] uppercase tracking-wider transition-colors ${
                    selectedColor === color
                      ? 'border-cream bg-cream text-cherry font-medium'
                      : 'border-cream/20 text-cream/75 hover:border-cream/60'
                  }`}
                >
                  {color}
                </button>
              ))}
            </div>
          </div>

          {/* Price */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-sans uppercase tracking-[0.2em] text-cream/60">
                Max Price
              </h3>
              <span className="text-xs text-cream">\${maxPrice}</span>
            </div>
            <input
              type="range"
              min={80}
              max={500}
              step={10}
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
              className="w-full accent-cream"
            />
          </div>

          {/* Toggles */}
          <div className="space-y-3 border-t border-cream/15 pt-5">
            <label className="flex cursor-pointer items-center gap-3 text-xs text-cream/80">
              <Checkbox
                checked={inStockOnly}
                onCheckedChange={(v) => setInStockOnly(Boolean(v))}
              />
              In-Stock Silhouettes Only
            </label>
            <label className="flex cursor-pointer items-center gap-3 text-xs text-cream/80">
              <Checkbox
                checked={newOnly}
                onCheckedChange={(v) => setNewOnly(Boolean(v))}
              />
              New Arrivals Only
            </label>
          </div>
        </aside>

        {/* Product Grid */}
        <div className="lg:col-span-9">
          {filteredProducts.length === 0 ? (
            <div className="flex flex-col items-center justify-center border border-cream/15 bg-chocolate/40 px-6 py-20 text-center">
              <p className="font-serif text-2xl text-cream">
                No silhouettes match your current filters.
              </p>
              <p className="mt-2 text-sm text-cream/65">
                Adjust your size, colour, or price criteria to explore the full
                collection.
              </p>
              <Button onClick={clearFilters} variant="outline" className="mt-6">
                Reset All Filters
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-x-6 gap-y-12 sm:grid-cols-2 xl:grid-cols-3">
              {filteredProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
