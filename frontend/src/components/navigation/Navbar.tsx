import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Heart, LogOut, Search, ShoppingBag, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { NuveeLogo } from '@/components/common/NuveeLogo';
import { useCartStore } from '@/store/useCartStore';
import { useWishlistStore } from '@/store/useWishlistStore';
import { useAuthStore } from '@/store/useAuthStore';
import { useCatalogStore } from '@/store/useCatalogStore';
import { cn, formatCurrency, getColorImages, getDiscountedPrice, getPhotographedColors } from '@/lib/utils';
import { SafeImage } from '@/components/common/SafeImage';

const PRIMARY_NAV_LINKS = [
  { label: 'Home', to: '/' },
  { label: 'New Arrivals', to: '/shop?filter=new' },
  { label: 'Men', to: '/shop?segment=Men' },
  { label: 'Women', to: '/shop?segment=Women' },
  { label: 'Kids', to: '/shop?segment=Kids' },
  { label: 'Collections', to: '/shop?view=collections' },
  { label: 'Shop All', to: '/shop' },
];

/**
 * Minimalist editorial shoe silhouette icon used for the WANDER navigation trigger.
 */
function ShoeMenuIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M2.5 14.5C2.5 15.8 3.6 16.5 5 16.5H30.5C32.4 16.5 33.5 15.5 33.5 14.2C33.5 12.6 31.8 11.8 29.8 11.4L22.5 9.8C20.2 9.3 18.6 7.8 16.9 5.3L15.4 3.2C14.7 2.2 13.4 2.4 12.9 3.5L11.6 6.2C10.9 7.6 9.2 8.2 7.8 7.5L5.8 6.4C4.8 5.9 3.6 6.5 3.3 7.6L2.5 14.5Z" />
      <path d="M3 14.2H33" strokeOpacity="0.55" />
    </svg>
  );
}

export function Navbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const cartItems = useCartStore((s) => s.items);
  const wishlistIds = useWishlistStore((s) => s.productIds);
  const { currentUser, logout } = useAuthStore();
  const products = useCatalogStore((s) => s.products);

  const totalBagCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);

  // Close drawer on route change
  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname, location.search]);

  // Close drawer on Escape key & lock body scroll when open
  useEffect(() => {
    if (!drawerOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [drawerOpen]);

  const liveResults =
    searchQuery.trim().length > 1
      ? products
          .filter(
            (p) =>
              p.isAvailable &&
              getPhotographedColors(p.colors).length > 0 &&
              (p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                p.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
                p.segment.toLowerCase().includes(searchQuery.toLowerCase()))
          )
          .slice(0, 4)
      : [];

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearchOpen(false);
    navigate(`/shop?search=${encodeURIComponent(searchQuery.trim())}`);
    setSearchQuery('');
  };

  const handleSignOut = () => {
    logout();
    setDrawerOpen(false);
    navigate('/');
  };

  return (
    <>
      <header className="sticky top-0 z-40 w-full border-b border-cream/15 bg-cherry/95 backdrop-blur-md">
        <div className="relative mx-auto grid h-20 max-w-[1400px] grid-cols-3 items-center px-4 sm:px-6 lg:h-24 lg:px-10">
          {/* Left: Shoe Icon + WANDER Trigger */}
          <div className="flex items-center justify-start">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open WANDER navigation menu"
              aria-expanded={drawerOpen}
              className="group inline-flex items-center gap-2 py-2 pr-2 text-cream/85 transition-colors hover:text-cream sm:gap-3"
            >
              <ShoeMenuIcon className="h-5 w-8 shrink-0 transition-transform duration-300 group-hover:translate-x-0.5 sm:h-5 sm:w-9" />
              <span className="font-sans text-[10px] uppercase tracking-[0.22em] text-cream/80 transition-colors group-hover:text-cream sm:text-[11px] sm:tracking-[0.26em]">
                Wander
              </span>
            </button>
          </div>

          {/* Centre: Prominent NUVEE Wordmark */}
          <div className="flex items-center justify-center">
            <Link
              to="/"
              className="inline-flex items-center justify-center transition-opacity hover:opacity-85"
              aria-label="NUVEE Home"
            >
              <NuveeLogo
                size="lg"
                className="text-[1.45rem] tracking-[0.28em] sm:text-4xl sm:tracking-[0.34em] lg:text-[2.85rem] lg:tracking-[0.36em]"
              />
            </Link>
          </div>

          {/* Right: Search, Wishlist, Shopping Bag ONLY */}
          <div className="flex items-center justify-end gap-3 sm:gap-5">
            <button
              type="button"
              onClick={() => setSearchOpen((prev) => !prev)}
              aria-label="Search Footwear"
              className="flex items-center text-cream/80 transition-colors hover:text-cream"
            >
              <Search className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
            </button>

            <Link
              to="/account?tab=wishlist"
              aria-label="Wishlist"
              className="relative flex items-center text-cream/80 transition-colors hover:text-cream"
            >
              <Heart className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
              {wishlistIds.length > 0 && (
                <span className="ml-1 text-[10px] font-normal text-cream">
                  ({wishlistIds.length})
                </span>
              )}
            </Link>

            <Link
              to="/cart"
              aria-label="Shopping Bag"
              className="relative flex items-center gap-1.5 text-cream transition-opacity hover:opacity-80"
            >
              <ShoppingBag className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
              <span className="inline-flex h-5 min-w-[20px] items-center justify-center bg-cream px-1 text-[10px] font-normal text-cherry">
                {totalBagCount}
              </span>
            </Link>
          </div>
        </div>

        {/* Expandable Search Panel */}
        <AnimatePresence>
          {searchOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="overflow-hidden border-t border-cream/15 bg-cherry-800"
            >
              <div className="mx-auto max-w-3xl px-6 py-6">
                <form onSubmit={handleSearchSubmit} className="flex items-center gap-3">
                  <Search className="h-4 w-4 text-cream/50" />
                  <input
                    type="text"
                    autoFocus
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search sneakers, heels, loafers, or collections..."
                    className="w-full bg-transparent py-2 text-sm text-cream placeholder:text-cream/40 focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="text-xs uppercase tracking-widest text-cream/60 hover:text-cream"
                    >
                      Clear
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSearchOpen(false)}
                    aria-label="Close search"
                    className="p-1 text-cream/60 hover:text-cream"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </form>

                {liveResults.length > 0 && (
                  <div className="mt-4 grid grid-cols-1 gap-3 border-t border-cream/10 pt-4 sm:grid-cols-2">
                    {liveResults.map((item) => {
                      const firstColor = getPhotographedColors(item.colors)[0];
                      const thumb = getColorImages(firstColor)[0] ?? item.images[0];
                      return (
                      <Link
                        key={item.id}
                        to={`/product/${item.id}`}
                        onClick={() => {
                          setSearchOpen(false);
                          setSearchQuery('');
                        }}
                        className="flex items-center gap-3 p-2 transition-colors hover:bg-cream/5"
                      >
                        <SafeImage
                          src={thumb}
                          alt={item.name}
                          className="h-14 w-16 bg-chocolate object-contain p-1"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-display text-sm text-cream">
                            {item.name}
                          </p>
                          <p className="text-[11px] uppercase tracking-wider text-cream/60">
                            {item.segment} · {item.category} ·{' '}
                            {formatCurrency(
                              getDiscountedPrice(item.price, item.discountPercent)
                            )}
                          </p>
                        </div>
                      </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Slide-In WANDER Side Navigation Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <div className="fixed inset-0 z-50 flex">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              onClick={() => setDrawerOpen(false)}
              className="fixed inset-0 bg-obsidian/75 backdrop-blur-sm"
              aria-hidden="true"
            />

            {/* Drawer Panel */}
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              role="dialog"
              aria-modal="true"
              aria-label="WANDER navigation menu"
              className="relative z-10 flex h-full w-full max-w-sm flex-col justify-between overflow-y-auto border-r border-cream/15 bg-cherry px-7 py-8 font-display text-cream shadow-2xl sm:max-w-[26rem] sm:px-10 sm:py-10"
            >
              {/* Drawer Header */}
              <div className="flex items-center justify-between border-b border-cream/15 pb-6">
                <div className="flex items-center gap-3">
                  <ShoeMenuIcon className="h-4 w-7 text-cream/80" />
                  <h2 className="font-display text-2xl font-normal uppercase tracking-[0.24em] text-cream sm:text-[1.75rem]">
                    Wander
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close WANDER menu"
                  className="flex h-9 w-9 items-center justify-center border border-cream/25 text-cream/80 transition-colors duration-200 hover:border-cream hover:bg-cream hover:text-cherry"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Primary Navigation Links */}
              <nav
                className="my-12 flex flex-col gap-5 sm:gap-6"
                aria-label="Collections navigation"
              >
                {PRIMARY_NAV_LINKS.map((link, idx) => {
                  const isActive =
                    link.to === '/'
                      ? location.pathname === '/'
                      : location.pathname + location.search === link.to;

                  return (
                    <motion.div
                      key={link.label}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.25, delay: 0.04 + idx * 0.03 }}
                    >
                      <Link
                        to={link.to}
                        onClick={() => setDrawerOpen(false)}
                        className={cn(
                          'group flex items-baseline gap-4 font-display text-base font-normal uppercase tracking-[0.22em] transition-colors duration-200 sm:text-lg',
                          isActive
                            ? 'text-cream'
                            : 'text-cream/75 hover:text-cream'
                        )}
                      >
                        <span className="w-6 shrink-0 font-display text-[11px] tracking-[0.16em] text-cream/45">
                          0{idx + 1}
                        </span>
                        <span className="transition-transform duration-300 group-hover:translate-x-1.5">
                          {link.label}
                        </span>
                      </Link>
                    </motion.div>
                  );
                })}
              </nav>

              {/* Drawer Footer: Account Actions */}
              <div className="space-y-5 border-t border-cream/15 pt-8 font-display">
                <p className="font-display text-xs uppercase tracking-[0.28em] text-cream/60">
                  Clientele
                </p>

                {currentUser ? (
                  <div className="space-y-3">
                    <p className="font-display text-xs tracking-[0.08em] text-cream/70">
                      Signed in as{' '}
                      <span className="text-cream">{currentUser.name}</span>
                    </p>
                    <div className="flex flex-col gap-3">
                      {currentUser.role === 'admin' ? (
                        <Link
                          to="/admin"
                          onClick={() => setDrawerOpen(false)}
                          className="flex h-12 w-full items-center justify-center border border-cream/35 bg-chocolate px-4 text-center font-display text-[11px] uppercase leading-tight tracking-[0.2em] text-cream transition-colors duration-200 hover:bg-cream hover:text-cherry"
                        >
                          Admin Suite
                        </Link>
                      ) : (
                        <>
                          <Link
                            to="/account"
                            onClick={() => setDrawerOpen(false)}
                            className="flex h-12 w-full items-center justify-center border border-cream/35 bg-chocolate px-4 text-center font-display text-[11px] uppercase leading-tight tracking-[0.2em] text-cream transition-colors duration-200 hover:bg-cream hover:text-cherry"
                          >
                            My Account
                          </Link>
                          <Link
                            to="/account?tab=orders"
                            onClick={() => setDrawerOpen(false)}
                            className="flex h-12 w-full items-center justify-center border border-cream/25 bg-transparent px-4 text-center font-display text-[11px] uppercase leading-tight tracking-[0.2em] text-cream/85 transition-colors duration-200 hover:border-cream hover:text-cream"
                          >
                            My Orders
                          </Link>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={handleSignOut}
                        className="flex h-12 w-full items-center justify-center gap-2 border border-cream/20 bg-transparent px-4 text-center font-display text-[11px] uppercase leading-tight tracking-[0.2em] text-cream/75 transition-colors duration-200 hover:border-cream/50 hover:text-cream"
                      >
                        <LogOut className="h-3.5 w-3.5 shrink-0" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    <div className="grid grid-cols-2 items-stretch gap-3">
                      <Link
                        to="/login"
                        onClick={() => setDrawerOpen(false)}
                        className="flex h-[54px] items-center justify-center bg-cream px-3 py-2 text-center font-display text-[11px] uppercase leading-snug tracking-[0.2em] text-cherry transition-colors duration-200 hover:bg-cream-300"
                      >
                        <span>Sign In</span>
                      </Link>
                      <Link
                        to="/register"
                        onClick={() => setDrawerOpen(false)}
                        className="flex h-[54px] items-center justify-center border border-cream/40 bg-transparent px-3 py-2 text-center font-display text-[11px] uppercase leading-snug tracking-[0.18em] text-cream transition-colors duration-200 hover:bg-cream hover:text-cherry"
                      >
                        <span>
                          Create
                          <br />
                          Account
                        </span>
                      </Link>
                    </div>
                    <Link
                      to="/account?tab=orders"
                      onClick={() => setDrawerOpen(false)}
                      className="flex h-12 w-full items-center justify-center border border-cream/30 bg-transparent px-4 py-2 text-center font-display text-[11px] uppercase leading-tight tracking-[0.2em] text-cream/85 transition-colors duration-200 hover:border-cream hover:bg-cream/5 hover:text-cream"
                    >
                      <span>My Orders</span>
                    </Link>
                  </div>
                )}

                <p className="pt-3 font-display text-[10px] uppercase tracking-[0.26em] text-cream/45">
                  Step Into Your Style.
                </p>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
