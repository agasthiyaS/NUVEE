import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useAuthStore } from '@/store/useAuthStore';
import {
  addWishlistApi,
  fetchWishlistApi,
  removeWishlistApi,
} from '@/services/orderService';

interface WishlistState {
  productIds: string[];
  syncWishlist: () => Promise<void>;
  toggleWishlist: (productId: string) => void;
  isWishlisted: (productId: string) => boolean;
  clearWishlist: () => void;
}

export const useWishlistStore = create<WishlistState>()(
  persist(
    (set, get) => ({
      productIds: [],

      syncWishlist: async () => {
        const { currentUser, authToken } = useAuthStore.getState();
        if (!authToken || currentUser?.role !== 'customer') return;
        try {
          const ids = await fetchWishlistApi(authToken);
          set({ productIds: ids });
        } catch {
          // ignore network errors
        }
      },

      toggleWishlist: (productId) => {
        const exists = get().productIds.includes(productId);
        set((state) => ({
          productIds: exists
            ? state.productIds.filter((id) => id !== productId)
            : [...state.productIds, productId],
        }));

        const { currentUser, authToken } = useAuthStore.getState();
        if (authToken && currentUser?.role === 'customer') {
          const req = exists
            ? removeWishlistApi(authToken, productId)
            : addWishlistApi(authToken, productId);
          req
            .then((ids) => set({ productIds: ids }))
            .catch(() => {});
        }
      },

      isWishlisted: (productId) => get().productIds.includes(productId),

      clearWishlist: () => set({ productIds: [] }),
    }),
    {
      name: 'nuvee_wishlist_v2',
    }
  )
);
