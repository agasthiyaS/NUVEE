import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Check } from 'lucide-react';
import { useCatalogStore } from '@/store/useCatalogStore';
import { ProductCard } from '@/components/products/ProductCard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SafeImage } from '@/components/common/SafeImage';
import { getPhotographedColors } from '@/lib/utils';

const FEATURED_COLLECTIONS = [
  {
    title: 'Noire Heritage',
    subtitle: 'Evening & Formal Craft',
    description: 'Hand-burnished box calfskin Oxfords and architectural stilettos.',
    image: '/images/collections/noire-heritage.jpg',
    to: '/shop?collection=Noire%20Heritage',
  },
  {
    title: 'Atelier Essentials',
    subtitle: 'Everyday Minimalism',
    description: 'Unlined Italian suede loafers, court sneakers, and nappa flats.',
    image: '/images/collections/atelier-essentials.jpg',
    to: '/shop?collection=Atelier%20Essentials',
  },
  {
    title: 'Kinetic Studio',
    subtitle: 'Sculpted Movement',
    description: 'Featherlight technical knit runners and tonal platform trainers.',
    image: '/images/collections/kinetic-studio.jpg',
    to: '/shop?collection=Kinetic%20Studio',
  },
];

const SEGMENT_CARDS = [
  {
    segment: 'Men',
    caption: 'Tailored & Modern',
    image: '/images/homepage/segment-men.jpg',
    to: '/shop?segment=Men',
  },
  {
    segment: 'Women',
    caption: 'Sculptural Poise',
    image: '/images/homepage/segment-women.jpg',
    to: '/shop?segment=Women',
  },
  {
    segment: 'Kids',
    caption: 'Junior Atelier',
    image: '/images/homepage/segment-kids.jpg',
    to: '/shop?segment=Kids',
  },
];

export function HomePage() {
  const products = useCatalogStore((s) => s.products);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [subscribed, setSubscribed] = useState(false);

  const activeProducts = products.filter(
    (p) => p.isAvailable && getPhotographedColors(p.colors).length > 0
  );
  const trendingProducts = activeProducts.filter((p) => p.isTrending).slice(0, 4);
  const newArrivals = activeProducts.filter((p) => p.isNewArrival).slice(0, 4);

  const handleNewsletter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    setSubscribed(true);
    setNewsletterEmail('');
  };

  return (
    <div className="bg-cherry text-cream">
      {/* 1. Large Editorial Hero Section */}
      <section className="relative min-h-[75vh] w-full overflow-hidden border-b border-cream/15 sm:min-h-[82vh] lg:min-h-[86vh]">
        <div className="absolute inset-0">
          <SafeImage
            src="/images/homepage/hero-main.jpg"
            alt="NUVEE Editorial Footwear"
            loading="eager"
            className="h-full w-full object-cover object-center opacity-45"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-cherry via-cherry/80 to-cherry/30" />
        </div>

        <div className="relative mx-auto flex min-h-[75vh] max-w-[1400px] flex-col justify-end px-4 pb-14 pt-24 sm:min-h-[82vh] sm:px-6 sm:pb-16 sm:pt-28 lg:min-h-[86vh] lg:px-10 lg:pb-24">
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-2xl space-y-6"
          >
            <p className="text-[11px] uppercase tracking-[0.32em] text-cream/75">
              Autumn / Winter Editorial — Volume IV
            </p>
            <h1 className="font-serif text-5xl font-normal leading-[1.02] tracking-tight text-cream sm:text-7xl lg:text-[5.5rem]">
              Step Into
              <br />
              <span className="italic font-light">Your Style.</span>
            </h1>
            <p className="max-w-md text-sm leading-relaxed text-cream/80 sm:text-base">
              Architectural footwear crafted in small batches from supple Italian
              calfskin, velvet suede, and sculpted technical soles.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Button asChild size="lg">
                <Link to="/shop">
                  Explore Collection
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link to="/shop?filter=new">New Arrivals</Link>
              </Button>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 2. Featured Footwear Collections */}
      <section className="mx-auto max-w-[1400px] px-4 py-20 sm:px-6 lg:px-10 lg:py-28">
        <div className="mb-12 flex flex-col justify-between gap-4 border-b border-cream/15 pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="text-[11px] uppercase tracking-[0.28em] text-cream/55">
              Curated Edits
            </p>
            <h2 className="mt-2 font-serif text-3xl font-normal sm:text-5xl">
              Featured Collections
            </h2>
          </div>
          <Link
            to="/shop?view=collections"
            className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-cream/80 hover:text-cream"
          >
            View All Editions <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {FEATURED_COLLECTIONS.map((col, idx) => (
            <motion.div
              key={col.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: idx * 0.1 }}
            >
              <Link
                to={col.to}
                className="group relative block aspect-[4/3] overflow-hidden bg-chocolate sm:aspect-[4/5]"
              >
                <SafeImage
                  src={col.image}
                  alt={col.title}
                  className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105 opacity-75"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-cherry via-cherry/25 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-7">
                  <p className="text-[10px] uppercase tracking-[0.26em] text-cream/70">
                    {col.subtitle}
                  </p>
                  <h3 className="mt-1.5 font-serif text-3xl text-cream">
                    {col.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-cream/80">
                    {col.description}
                  </p>
                </div>
              </Link>
            </motion.div>
          ))}
        </div>
      </section>

      {/* 3. Trending Products */}
      <section className="border-t border-cream/10 bg-cherry-800/50">
        <div className="mx-auto max-w-[1400px] px-4 py-20 sm:px-6 lg:px-10 lg:py-24">
          <div className="mb-12 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-[11px] uppercase tracking-[0.28em] text-cream/55">
                Most Sought-After
              </p>
              <h2 className="mt-2 font-serif text-3xl font-normal sm:text-5xl">
                Trending Silhouettes
              </h2>
            </div>
            <Link
              to="/shop?sort=best"
              className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-cream/80 hover:text-cream"
            >
              Shop Trending <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {trendingProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </div>
      </section>

      {/* 4. Shop by Category (Men / Women / Kids) */}
      <section className="mx-auto max-w-[1400px] px-4 py-20 sm:px-6 lg:px-10 lg:py-28">
        <div className="mb-12 text-center">
          <p className="text-[11px] uppercase tracking-[0.28em] text-cream/55">
            The House of NUVEE
          </p>
          <h2 className="mt-2 font-serif text-3xl font-normal sm:text-5xl">
            Shop by Category
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {SEGMENT_CARDS.map((item) => (
            <Link
              key={item.segment}
              to={item.to}
              className="group relative aspect-[4/3] overflow-hidden border border-cream/15 bg-chocolate md:aspect-[3/4]"
            >
              <SafeImage
                src={item.image}
                alt={item.segment}
                className="h-full w-full object-cover opacity-70 transition-transform duration-700 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-cherry via-cherry/20 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 flex items-end justify-between p-7">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.24em] text-cream/70">
                    {item.caption}
                  </p>
                  <h3 className="mt-1 font-serif text-3xl text-cream">
                    {item.segment}
                  </h3>
                </div>
                <span className="flex h-10 w-10 items-center justify-center border border-cream/40 text-cream transition-colors group-hover:bg-cream group-hover:text-cherry">
                  <ArrowRight className="h-4 w-4" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 5. Promotional Editorial Banner */}
      <section className="border-y border-cream/15 bg-chocolate">
        <div className="mx-auto grid max-w-[1400px] grid-cols-1 items-center gap-10 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:px-10 lg:py-20">
          <div className="lg:col-span-7 space-y-4">
            <p className="text-[11px] uppercase tracking-[0.28em] text-cream/65">
              Private Archive Privilege
            </p>
            <h2 className="font-serif text-3xl font-normal leading-tight sm:text-5xl">
              Enjoy 20% Off Orders Above \$400 With Code{' '}
              <span className="italic underline decoration-cream/40 underline-offset-8">
                CHERRY20
              </span>
            </h2>
            <p className="max-w-xl text-sm leading-relaxed text-cream/75">
              Valid across our Men&apos;s, Women&apos;s, and Kids&apos; collections.
              Applied seamlessly at checkout.
            </p>
          </div>
          <div className="flex lg:col-span-5 lg:justify-end">
            <Button asChild size="lg">
              <Link to="/shop">
                Shop the Archive
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* 6. New Arrivals */}
      <section className="mx-auto max-w-[1400px] px-4 py-20 sm:px-6 lg:px-10 lg:py-24">
        <div className="mb-12 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-[11px] uppercase tracking-[0.28em] text-cream/55">
              Just Landed
            </p>
            <h2 className="mt-2 font-serif text-3xl font-normal sm:text-5xl">
              New Arrivals
            </h2>
          </div>
          <Link
            to="/shop?filter=new"
            className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-cream/80 hover:text-cream"
          >
            View All New <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {newArrivals.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      {/* 7. Brand Story Section */}
      <section className="border-t border-cream/15 bg-cherry-900">
        <div className="mx-auto grid max-w-[1400px] grid-cols-1 items-center gap-12 px-4 py-20 sm:px-6 lg:grid-cols-12 lg:px-10 lg:py-28">
          <div className="lg:col-span-6">
            <div className="aspect-[5/4] overflow-hidden bg-chocolate">
              <SafeImage
                src="/images/homepage/brand-story.jpg"
                alt="NUVEE Craftsmanship"
                className="h-full w-full object-cover opacity-85"
              />
            </div>
          </div>
          <div className="lg:col-span-6 space-y-6 lg:pl-8">
            <p className="text-[11px] uppercase tracking-[0.3em] text-cream/55">
              Our Philosophy
            </p>
            <h2 className="font-serif text-3xl font-normal leading-tight sm:text-5xl">
              Form, Proportion, and Quiet Confidence.
            </h2>
            <p className="text-sm leading-relaxed text-cream/75 sm:text-base">
              Founded on the belief that footwear anchors every silhouette, NUVEE
              pairs traditional European shoemaking with contemporary architectural
              lines. Every pair is lasted for all-day poise—from morning studio
              walks to late evening rooms.
            </p>
            <div className="grid grid-cols-3 gap-6 border-t border-cream/15 pt-6">
              <div>
                <p className="font-serif text-2xl text-cream">100%</p>
                <p className="mt-1 text-[10px] uppercase tracking-[0.18em] text-cream/55">
                  Full-Grain Leather
                </p>
              </div>
              <div>
                <p className="font-serif text-2xl text-cream">38+</p>
                <p className="mt-1 text-[10px] uppercase tracking-[0.18em] text-cream/55">
                  Hand-Finished Steps
                </p>
              </div>
              <div>
                <p className="font-serif text-2xl text-cream">Small</p>
                <p className="mt-1 text-[10px] uppercase tracking-[0.18em] text-cream/55">
                  Batch Production
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 8. Newsletter Subscription */}
      <section className="border-t border-cream/15 bg-cherry py-20">
        <div className="mx-auto max-w-xl px-4 text-center">
          <p className="text-[11px] uppercase tracking-[0.28em] text-cream/55">
            The NUVEE Dispatch
          </p>
          <h2 className="mt-2 font-serif text-3xl font-normal sm:text-4xl">
            Private Access to New Releases
          </h2>
          <p className="mt-3 text-sm text-cream/70">
            Receive invitations to seasonal previews, limited colorways, and
            atelier notes.
          </p>

          {subscribed ? (
            <div className="mt-8 inline-flex items-center gap-2 border border-cream/30 bg-chocolate px-6 py-3 text-xs uppercase tracking-[0.18em] text-cream">
              <Check className="h-4 w-4" />
              Welcome to the NUVEE Dispatch
            </div>
          ) : (
            <form
              onSubmit={handleNewsletter}
              className="mt-8 flex flex-col gap-3 sm:flex-row"
            >
              <Input
                type="email"
                required
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder="Enter your email address"
                className="flex-1"
              />
              <Button type="submit" className="sm:w-auto">
                Subscribe
              </Button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
