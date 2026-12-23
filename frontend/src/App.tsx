import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAdaptiveScroll } from '@/hooks/useAdaptiveScroll';
import { useCatalogStore } from '@/store/useCatalogStore';
import { useAuthStore } from '@/store/useAuthStore';
import { useWishlistStore } from '@/store/useWishlistStore';
import { CustomerLayout } from '@/layouts/CustomerLayout';
import { AdminLayout } from '@/layouts/AdminLayout';
import {
  AdminProtectedRoute,
  CustomerProtectedRoute,
} from '@/routes/ProtectedRoute';

import { HomePage } from '@/pages/customer/HomePage';
import { ShopPage } from '@/pages/customer/ShopPage';
import { ProductDetailsPage } from '@/pages/customer/ProductDetailsPage';
import { CartPage } from '@/pages/customer/CartPage';
import { CheckoutPage } from '@/pages/customer/CheckoutPage';
import { AccountPage } from '@/pages/customer/AccountPage';

import { CustomerLoginPage } from '@/pages/auth/CustomerLoginPage';
import { RegisterPage } from '@/pages/auth/RegisterPage';
import { ForgotPasswordPage } from '@/pages/auth/ForgotPasswordPage';
import { AdminLoginPage } from '@/pages/auth/AdminLoginPage';

import { AdminOverviewPage } from '@/pages/admin/AdminOverviewPage';
import { AdminProductsPage } from '@/pages/admin/AdminProductsPage';
import { AdminProductFormPage } from '@/pages/admin/AdminProductFormPage';
import { AdminInventoryPage } from '@/pages/admin/AdminInventoryPage';
import { AdminCategoriesPage } from '@/pages/admin/AdminCategoriesPage';
import { AdminOrdersPage } from '@/pages/admin/AdminOrdersPage';
import { AdminCustomersPage } from '@/pages/admin/AdminCustomersPage';
import { AdminOffersPage } from '@/pages/admin/AdminOffersPage';
import { AdminAnalyticsPage } from '@/pages/admin/AdminAnalyticsPage';

const queryClient = new QueryClient();

export function App() {
  useAdaptiveScroll();
  const fetchPublicCatalog = useCatalogStore((s) => s.fetchPublicCatalog);
  const { currentUser, authToken } = useAuthStore();
  const syncWishlist = useWishlistStore((s) => s.syncWishlist);

  useEffect(() => {
    void fetchPublicCatalog();
  }, [fetchPublicCatalog]);

  useEffect(() => {
    if (authToken && currentUser?.role === 'customer') {
      void syncWishlist();
    }
  }, [authToken, currentUser?.role, syncWishlist]);

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          {/* Customer Storefront */}
          <Route element={<CustomerLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/shop" element={<ShopPage />} />
            <Route path="/product/:id" element={<ProductDetailsPage />} />
            <Route path="/cart" element={<CartPage />} />
            <Route path="/login" element={<CustomerLoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/account" element={<AccountPage />} />

            {/* Checkout requires Customer Authentication */}
            <Route element={<CustomerProtectedRoute />}>
              <Route path="/checkout" element={<CheckoutPage />} />
            </Route>
          </Route>

          {/* Separate Admin Authentication */}
          <Route path="/admin/login" element={<AdminLoginPage />} />

          {/* Protected Admin Dashboard */}
          <Route element={<AdminProtectedRoute />}>
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<AdminOverviewPage />} />
              <Route path="products" element={<AdminProductsPage />} />
              <Route path="products/new" element={<AdminProductFormPage />} />
              <Route path="products/:id/edit" element={<AdminProductFormPage />} />
              <Route path="inventory" element={<AdminInventoryPage />} />
              <Route path="categories" element={<AdminCategoriesPage />} />
              <Route path="orders" element={<AdminOrdersPage />} />
              <Route path="customers" element={<AdminCustomersPage />} />
              <Route path="offers" element={<AdminOffersPage />} />
              <Route path="analytics" element={<AdminAnalyticsPage />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
