import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { CategoryItem, Offer, Product } from '@/types';
import { INITIAL_CATEGORIES, INITIAL_PRODUCTS } from '@/data/mockProducts';
import { INITIAL_OFFERS } from '@/data/mockOrders';
import { fetchPublicCategories, fetchPublicProducts } from '@/services/catalogService';

interface CatalogState {
  products: Product[];
  categories: CategoryItem[];
  offers: Offer[];
  catalogLoaded: boolean;
  fetchPublicCatalog: () => Promise<void>;
  addProduct: (product: Product) => void;
  updateProduct: (id: string, updates: Partial<Product>) => void;
  deleteProduct: (id: string) => void;
  updateVariantStock: (productId: string, variantId: string, stock: number) => void;
  toggleProductAvailability: (productId: string) => void;
  decrementStockForOrder: (
    items: Array<{ productId: string; size: string; colorName: string; quantity: number }>
  ) => void;
  addCategory: (category: CategoryItem) => void;
  updateCategory: (id: string, updates: Partial<CategoryItem>) => void;
  deleteCategory: (id: string) => void;
  addOffer: (offer: Offer) => void;
  toggleOffer: (id: string) => void;
  deleteOffer: (id: string) => void;
  resetCatalog: () => void;
}

export const useCatalogStore = create<CatalogState>()(
  persist(
    (set) => ({
      products: INITIAL_PRODUCTS,
      categories: INITIAL_CATEGORIES,
      offers: INITIAL_OFFERS,
      catalogLoaded: false,

      fetchPublicCatalog: async () => {
        try {
          const [products, categories] = await Promise.all([
            fetchPublicProducts(),
            fetchPublicCategories(),
          ]);
          set({ products, categories, catalogLoaded: true });
        } catch {
          // Keep current state if backend is unreachable
        }
      },

      addProduct: (product) =>
        set((state) => ({
          products: [product, ...state.products],
        })),

      updateProduct: (id, updates) =>
        set((state) => ({
          products: state.products.map((p) => (p.id === id ? { ...p, ...updates } : p)),
        })),

      deleteProduct: (id) =>
        set((state) => ({
          products: state.products.filter((p) => p.id !== id),
        })),

      updateVariantStock: (productId, variantId, stock) =>
        set((state) => ({
          products: state.products.map((product) => {
            if (product.id !== productId) return product;
            const nextVariants = product.variants.map((v) =>
              v.id === variantId ? { ...v, stock: Math.max(0, stock) } : v
            );
            return { ...product, variants: nextVariants };
          }),
        })),

      toggleProductAvailability: (productId) =>
        set((state) => ({
          products: state.products.map((p) =>
            p.id === productId ? { ...p, isAvailable: !p.isAvailable } : p
          ),
        })),

      decrementStockForOrder: (items) =>
        set((state) => ({
          products: state.products.map((product) => {
            const matchingItems = items.filter((item) => item.productId === product.id);
            if (matchingItems.length === 0) return product;
            const nextVariants = product.variants.map((variant) => {
              const ordered = matchingItems.find(
                (i) => i.size === variant.size && i.colorName === variant.colorName
              );
              if (!ordered) return variant;
              return {
                ...variant,
                stock: Math.max(0, variant.stock - ordered.quantity),
              };
            });
            return { ...product, variants: nextVariants };
          }),
        })),

      addCategory: (category) =>
        set((state) => ({
          categories: [...state.categories, category],
        })),

      updateCategory: (id, updates) =>
        set((state) => ({
          categories: state.categories.map((c) => (c.id === id ? { ...c, ...updates } : c)),
        })),

      deleteCategory: (id) =>
        set((state) => ({
          categories: state.categories.filter((c) => c.id !== id),
        })),

      addOffer: (offer) =>
        set((state) => ({
          offers: [offer, ...state.offers],
        })),

      toggleOffer: (id) =>
        set((state) => ({
          offers: state.offers.map((o) =>
            o.id === id ? { ...o, isActive: !o.isActive } : o
          ),
        })),

      deleteOffer: (id) =>
        set((state) => ({
          offers: state.offers.filter((o) => o.id !== id),
        })),

      resetCatalog: () =>
        set({
          products: INITIAL_PRODUCTS,
          categories: INITIAL_CATEGORIES,
          offers: INITIAL_OFFERS,
        }),
    }),
    {
      name: 'nuvee_catalog_v9',
    }
  )
);
