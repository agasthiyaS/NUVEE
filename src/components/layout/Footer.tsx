import { Link } from 'react-router-dom';
import { NuveeLogo } from '@/components/common/NuveeLogo';

export function Footer() {
  return (
    <footer className="border-t border-cream/15 bg-cherry-900 text-cream">
      <div className="mx-auto max-w-[1400px] px-4 py-16 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 gap-12 md:grid-cols-12">
          <div className="md:col-span-4 space-y-5">
            <NuveeLogo size="lg" />
            <p className="max-w-xs text-sm leading-relaxed text-cream/70">
              Architectural silhouettes, Italian leather craftsmanship, and contemporary
              proportions. Designed for those who move with intention.
            </p>
            <p className="text-[11px] uppercase tracking-[0.24em] text-cream/50">
              Step Into Your Style.
            </p>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h4 className="text-[11px] font-sans font-medium uppercase tracking-[0.2em] text-cream/50">
              Collections
            </h4>
            <ul className="space-y-2.5 text-sm text-cream/80">
              <li>
                <Link to="/shop?segment=Men" className="hover:text-cream transition-colors">
                  Men&apos;s Footwear
                </Link>
              </li>
              <li>
                <Link to="/shop?segment=Women" className="hover:text-cream transition-colors">
                  Women&apos;s Footwear
                </Link>
              </li>
              <li>
                <Link to="/shop?segment=Kids" className="hover:text-cream transition-colors">
                  Kids&apos; Atelier
                </Link>
              </li>
              <li>
                <Link to="/shop?filter=new" className="hover:text-cream transition-colors">
                  New Arrivals
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h4 className="text-[11px] font-sans font-medium uppercase tracking-[0.2em] text-cream/50">
              Client Services
            </h4>
            <ul className="space-y-2.5 text-sm text-cream/80">
              <li>
                <Link to="/account" className="hover:text-cream transition-colors">
                  Order Tracking &amp; Account
                </Link>
              </li>
              <li>
                <Link to="/cart" className="hover:text-cream transition-colors">
                  Shopping Bag
                </Link>
              </li>
              <li>
                <Link to="/shop" className="hover:text-cream transition-colors">
                  Size &amp; Fit Guide
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-cream transition-colors">
                  Member Sign In
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h4 className="text-[11px] font-sans font-medium uppercase tracking-[0.2em] text-cream/50">
              Flagship Atelier
            </h4>
            <p className="text-sm leading-relaxed text-cream/75">
              142 Mercer Street, SoHo
              <br />
              New York, NY 10012
            </p>
            <p className="text-xs text-cream/55">concierge@nuvee.com</p>
            <div className="pt-2">
              <Link
                to="/admin/login"
                className="text-[11px] uppercase tracking-[0.2em] text-cream/45 underline-offset-4 hover:text-cream hover:underline"
              >
                Admin Portal
              </Link>
            </div>
          </div>
        </div>

        <div className="mt-14 flex flex-col items-start justify-between gap-4 border-t border-cream/10 pt-8 text-xs text-cream/50 sm:flex-row sm:items-center">
          <p>&copy; {new Date().getFullYear()} NUVEE Footwear. All rights reserved.</p>
          <p className="uppercase tracking-[0.18em]">Crafted for Modern Movement</p>
        </div>
      </div>
    </footer>
  );
}
