import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Boxes,
  ExternalLink,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  ShoppingCart,
  Tag,
  Users,
  X,
} from 'lucide-react';
import { NuveeLogo } from '@/components/common/NuveeLogo';
import { useAuthStore } from '@/store/useAuthStore';
import { cn } from '@/lib/utils';

const ADMIN_NAV = [
  { label: 'Overview', to: '/admin', icon: LayoutDashboard, end: true },
  { label: 'Products', to: '/admin/products', icon: Package },
  { label: 'Inventory', to: '/admin/inventory', icon: Boxes },
  { label: 'Categories', to: '/admin/categories', icon: FolderTree },
  { label: 'Orders', to: '/admin/orders', icon: ShoppingCart },
  { label: 'Customers', to: '/admin/customers', icon: Users },
  { label: 'Offers & Discounts', to: '/admin/offers', icon: Tag },
  { label: 'Sales Analytics', to: '/admin/analytics', icon: BarChart3 },
];

export function AdminLayout() {
  const navigate = useNavigate();
  const { currentUser, logout } = useAuthStore();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/admin/login');
  };

  return (
    <div className="flex min-h-screen bg-cherry-900 text-cream">
      {/* Sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-cream/15 bg-cherry-900 transition-transform duration-300 lg:static lg:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-cream/15 px-6">
          <Link to="/admin" className="flex items-center gap-2">
            <NuveeLogo size="sm" />
            <span className="text-[9px] uppercase tracking-[0.22em] text-cream/50">
              Admin
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-cream/70"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-4">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 px-3.5 py-2.5 text-xs uppercase tracking-[0.16em] transition-colors',
                    isActive
                      ? 'bg-cream text-cherry font-medium'
                      : 'text-cream/70 hover:bg-cream/10 hover:text-cream'
                  )
                }
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-cream/15 p-4 space-y-2">
          <Link
            to="/"
            className="flex items-center gap-2.5 px-3 py-2 text-xs uppercase tracking-[0.16em] text-cream/70 hover:text-cream"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            View Storefront
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-2.5 px-3 py-2 text-xs uppercase tracking-[0.16em] text-cream/70 hover:text-cream"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="flex h-16 items-center justify-between border-b border-cream/15 bg-cherry-800/60 px-6">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="lg:hidden text-cream"
            aria-label="Open sidebar"
          >
            <Menu className="h-5 w-5" />
          </button>
          <p className="text-[11px] uppercase tracking-[0.22em] text-cream/60">
            NUVEE Atelier Administration Suite
          </p>
          <div className="text-xs text-cream/80">{currentUser?.name}</div>
        </header>

        <main className="flex-1 p-6 lg:p-10">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
