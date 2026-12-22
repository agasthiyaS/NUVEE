import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { Address, Order, OrderStatus, User } from '@/types';
import { INITIAL_CUSTOMERS, INITIAL_ORDERS } from '@/data/mockOrders';
import { logoutSession } from '@/services/authService';

interface AuthAndOrderState {
  currentUser: User | null;
  authToken: string | null;
  customers: User[];
  orders: Order[];
  loginSuccess: (user: User, token: string) => void;
  logout: () => void;
  registerCustomer: (user: User, token: string) => void;
  updateProfile: (updates: Partial<Pick<User, 'name' | 'phone'>>) => void;
  addAddress: (address: Address) => void;
  removeAddress: (addressId: string) => void;
  createOrder: (order: Order) => void;
  updateOrderStatus: (orderId: string, status: OrderStatus) => void;
}

export const useAuthStore = create<AuthAndOrderState>()(
  persist(
    (set) => ({
      currentUser: null,
      authToken: null,
      customers: INITIAL_CUSTOMERS,
      orders: INITIAL_ORDERS,

      loginSuccess: (user, token) =>
        set((state) => {
          const existing = state.customers.find((c) => c.email === user.email);
          return {
            currentUser: existing ? { ...existing, ...user } : user,
            authToken: token,
          };
        }),

      logout: () => {
        const token = useAuthStore.getState().authToken;
        void logoutSession(token);
        set({ currentUser: null, authToken: null });
      },

      registerCustomer: (user, token) =>
        set((state) => ({
          customers: [user, ...state.customers],
          currentUser: user,
          authToken: token,
        })),

      updateProfile: (updates) =>
        set((state) => {
          if (!state.currentUser) return state;
          const updatedUser = { ...state.currentUser, ...updates };
          return {
            currentUser: updatedUser,
            customers: state.customers.map((c) =>
              c.id === updatedUser.id ? updatedUser : c
            ),
          };
        }),

      addAddress: (address) =>
        set((state) => {
          if (!state.currentUser) return state;
          const existingAddresses = state.currentUser.addresses ?? [];
          const nextAddresses = address.isDefault
            ? [
                ...existingAddresses.map((a) => ({ ...a, isDefault: false })),
                address,
              ]
            : [...existingAddresses, address];
          const updatedUser = { ...state.currentUser, addresses: nextAddresses };
          return {
            currentUser: updatedUser,
            customers: state.customers.map((c) =>
              c.id === updatedUser.id ? updatedUser : c
            ),
          };
        }),

      removeAddress: (addressId) =>
        set((state) => {
          if (!state.currentUser) return state;
          const nextAddresses = (state.currentUser.addresses ?? []).filter(
            (a) => a.id !== addressId
          );
          const updatedUser = { ...state.currentUser, addresses: nextAddresses };
          return {
            currentUser: updatedUser,
            customers: state.customers.map((c) =>
              c.id === updatedUser.id ? updatedUser : c
            ),
          };
        }),

      createOrder: (order) =>
        set((state) => ({
          orders: [order, ...state.orders],
        })),

      updateOrderStatus: (orderId, status) =>
        set((state) => ({
          orders: state.orders.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  status,
                  updatedAt: new Date().toISOString(),
                }
              : o
          ),
        })),
    }),
    {
      name: 'nuvee_auth_orders_v1',
    }
  )
);
