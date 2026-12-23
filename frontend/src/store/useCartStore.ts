import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { CartItem } from '@/types';

interface CartState {
  items: CartItem[];
  promoCode: string | null;
  addItem: (item: Omit<CartItem, 'id'>) => void;
  updateQuantity: (id: string, quantity: number, maxStock?: number) => void;
  removeItem: (id: string) => void;
  applyPromoCode: (code: string | null) => void;
  clearCart: () => void;
}

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      items: [],
      promoCode: null,

      addItem: (item) =>
        set((state) => {
          const itemId = `${item.productId}__${item.size}__${item.colorName}`;
          const existing = state.items.find((i) => i.id === itemId);
          if (existing) {
            return {
              items: state.items.map((i) =>
                i.id === itemId ? { ...i, quantity: i.quantity + item.quantity } : i
              ),
            };
          }
          return {
            items: [...state.items, { ...item, id: itemId }],
          };
        }),

      updateQuantity: (id, quantity, maxStock) =>
        set((state) => {
          if (quantity <= 0) {
            return { items: state.items.filter((i) => i.id !== id) };
          }
          const clamped = maxStock !== undefined ? Math.min(quantity, maxStock) : quantity;
          return {
            items: state.items.map((i) => (i.id === id ? { ...i, quantity: clamped } : i)),
          };
        }),

      removeItem: (id) =>
        set((state) => ({
          items: state.items.filter((i) => i.id !== id),
        })),

      applyPromoCode: (code) => set({ promoCode: code }),

      clearCart: () => set({ items: [], promoCode: null }),
    }),
    {
      name: 'nuvee_cart_v1',
    }
  )
);
