import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Check, LocateFixed, Moon, Search, Sun } from 'lucide-react';
import { auth, authFetch } from './lib/firebase.ts';
import type { CartItem, OrderSummary, Product, UserProfile } from './types.ts';
import { useLocationAddress } from './hooks/useLocationAddress.ts';
import { CartDrawer } from './components/CartDrawer.tsx';
import { LocationAddressDrawer } from './components/LocationAddressDrawer.tsx';
import { MerchantDashboard } from './components/MerchantDashboard.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';
import { ProductCard } from './components/ProductCard.tsx';
import { ProductDetailView } from './components/ProductDetailView.tsx';
import { PWAInstallButton } from './components/PWAInstallButton.tsx';
import { SeoJsonLd } from './components/SeoJsonLd.tsx';

type ViewMode = 'store' | 'product' | 'merchant';

const CATEGORIES = ['All', 'Audio', 'Lighting', 'Deskware', 'Living'];

export default function App() {
  const [view, setView] = useState<ViewMode>('store');
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [category, setCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isLocationPanelOpen, setIsLocationPanelOpen] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('kano-theme') === 'dark';
  });

  const location = useLocationAddress({ user });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      localStorage.setItem('kano-theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('kano-theme', 'light');
    }
  }, [isDark]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.clearTimeout((window as unknown as { _kanoToast?: number })._kanoToast);
    (window as unknown as { _kanoToast?: number })._kanoToast = window.setTimeout(() => {
      setToast(null);
    }, 2800);
  }, []);

  const syncAccountAndCart = useCallback(async () => {
    await auth.authStateReady();
    if (!auth.currentUser) {
      setUser(null);
      return;
    }
    try {
      const [meRes, cartRes] = await Promise.all([
        authFetch('/api/auth/me'),
        authFetch('/api/cart'),
      ]);
      if (meRes.ok) {
        const meData = await meRes.json();
        setUser(meData.user as UserProfile);
      }
      if (cartRes.ok) {
        const cartData = await cartRes.json();
        setCartItems(cartData.items as CartItem[]);
      }
    } catch (err) {
      console.error('Account sync failed:', err);
    }
  }, []);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch('/api/products');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load products.');
      const list = data.products as Product[];
      setProducts(list);
      setSelectedProduct((prev) =>
        prev ? list.find((p) => p.id === prev.id) ?? prev : null,
      );
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load storefront.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchProducts();
    const unsub = onAuthStateChanged(auth, () => {
      void syncAccountAndCart();
    });
    return () => unsub();
  }, [fetchProducts, syncAccountAndCart]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const matchesCat = category === 'All' || p.category === category;
      const matchesQuery =
        q.length === 0 ||
        p.title.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [products, category, searchQuery]);

  const handleOpenProduct = (product: Product) => {
    setSelectedProduct(product);
    setView('product');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigateCategory = (cat: string) => {
    setCategory(cat);
    setView('store');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAddToCart = async (product: Product) => {
    if (user) {
      try {
        const res = await authFetch('/api/cart/items', {
          method: 'POST',
          body: JSON.stringify({ productId: product.id, quantity: 1 }),
        });
        const data = await res.json();
        if (res.ok) {
          setCartItems(data.items as CartItem[]);
          showToast(`Added ${product.title} to bag`);
          return;
        }
      } catch {
        // Fallback to local state if network hiccups
      }
    }

    setCartItems((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        return prev.map((i) =>
          i.productId === product.id ? { ...i, quantity: Math.min(20, i.quantity + 1) } : i,
        );
      }
      return [...prev, { productId: product.id, quantity: 1, product }];
    });
    showToast(`Added ${product.title} to bag`);
  };

  const handleUpdateQty = async (productId: number, nextQty: number) => {
    if (user) {
      try {
        const res = await authFetch(`/api/cart/items/${productId}`, {
          method: 'PATCH',
          body: JSON.stringify({ quantity: nextQty }),
        });
        const data = await res.json();
        if (res.ok) {
          setCartItems(data.items as CartItem[]);
          return;
        }
      } catch {
        // Fall through to client state update
      }
    }
    setCartItems((prev) =>
      nextQty <= 0
        ? prev.filter((i) => i.productId !== productId)
        : prev.map((i) => (i.productId === productId ? { ...i, quantity: nextQty } : i)),
    );
  };

  const handleOrderComplete = (order: OrderSummary) => {
    setCartItems([]);
    showToast(`Order ${order.orderNumber} confirmed`);
  };

  const totalBagCount = cartItems.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F6F5] text-[#141517] transition-colors duration-200 dark:bg-[#0D0E10] dark:text-[#F2F3F4]">
      <SeoJsonLd product={view === 'product' ? selectedProduct : null} />

      {/* Top Bar Contract: 3 clean zones separated by gap-8 */}
      <header className="sticky top-0 z-40 border-b border-[#E2E2E0] bg-[#F6F6F5]/90 backdrop-blur-md dark:border-[#22252A] dark:bg-[#0D0E10]/90">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-8 px-6">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => handleNavigateCategory('All')}
            className="font-display text-xl font-bold tracking-tight text-[#141517] whitespace-nowrap shrink-0 dark:text-[#F2F3F4]"
          >
            Kano
          </button>

          {/* Zone 2: 4–5 concise single-line nav links */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-7 text-sm font-medium text-[#5C5F66] md:flex dark:text-[#9BA0A8]"
          >
            <button
              type="button"
              onClick={() => handleNavigateCategory('All')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#141517] dark:hover:text-white ${
                view === 'store' && category === 'All'
                  ? 'text-[#141517] underline underline-offset-8 dark:text-white'
                  : ''
              }`}
            >
              Objects
            </button>
            <button
              type="button"
              onClick={() => handleNavigateCategory('Audio')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#141517] dark:hover:text-white ${
                view === 'store' && category === 'Audio'
                  ? 'text-[#141517] underline underline-offset-8 dark:text-white'
                  : ''
              }`}
            >
              Audio
            </button>
            <button
              type="button"
              onClick={() => handleNavigateCategory('Lighting')}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#141517] dark:hover:text-white ${
                view === 'store' && category === 'Lighting'
                  ? 'text-[#141517] underline underline-offset-8 dark:text-white'
                  : ''
              }`}
            >
              Lighting
            </button>
            <button
              type="button"
              onClick={() => {
                setView('merchant');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#141517] dark:hover:text-white ${
                view === 'merchant'
                  ? 'text-[#141517] underline underline-offset-8 dark:text-white'
                  : ''
              }`}
            >
              Merchant
            </button>
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="rounded-lg bg-[#141517] px-4 py-2 text-xs font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-[#2A2C30] tabular-nums dark:bg-[#F2F3F4] dark:text-[#0D0E10] dark:hover:bg-white"
            >
              Bag{totalBagCount > 0 ? ` (${totalBagCount})` : ''}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {view === 'product' && selectedProduct ? (
          <ProductDetailView
            product={selectedProduct}
            relatedProducts={products.filter((p) => p.id !== selectedProduct.id)}
            onBack={() => setView('store')}
            onAddToCart={handleAddToCart}
            onSelectProduct={handleOpenProduct}
          />
        ) : view === 'merchant' ? (
          <MerchantDashboard
            user={user}
            onAuthChange={syncAccountAndCart}
            onCatalogUpdated={fetchProducts}
            onToast={showToast}
          />
        ) : (
          <>
            {/* Section 1: Flagship Architectural Hero */}
            <section className="mx-auto max-w-[1280px] px-6 pb-12 pt-10 lg:pt-14">
              <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-12">
                <div className="flex flex-col justify-between py-2 lg:col-span-5">
                  <div>
                    <p className="text-xs font-medium text-[#5C5F66] dark:text-[#9BA0A8]">
                      Acoustic hardware · Architectural lighting
                    </p>
                    <h1 className="mt-4 font-display text-[clamp(2.25rem,4vw,3.5rem)] font-semibold leading-[1.08] tracking-tight text-[#141517] dark:text-[#F2F3F4]">
                      Objects built to be seen in motion
                    </h1>
                    <p className="mt-5 max-w-md text-base leading-relaxed text-[#5C5F66] dark:text-[#9BA0A8]">
                      Precision aluminum speakers, planar headphones, and deskware presented through responsive studio imagery and adaptive HLS film.
                    </p>
                  </div>

                  <div className="mt-8 flex flex-wrap items-center gap-4">
                    <button
                      type="button"
                      onClick={() => {
                        document
                          .getElementById('collection')
                          ?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#141517] px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-[#2A2C30] dark:bg-[#F2F3F4] dark:text-[#0D0E10] dark:hover:bg-white"
                    >
                      Explore collection
                      <ArrowRight className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setView('merchant');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="text-sm font-medium text-[#5C5F66] underline underline-offset-4 transition-colors hover:text-[#141517] dark:text-[#9BA0A8] dark:hover:text-white"
                    >
                      Open merchant studio
                    </button>
                  </div>
                </div>

                <div className="overflow-hidden rounded-2xl bg-[#ECECEB] lg:col-span-7 dark:bg-[#1A1D21]">
                  <picture className="block h-full w-full">
                    <source srcSet="/media/studio/hero/desktop.avif" type="image/avif" />
                    <source
                      srcSet="/media/studio/hero/mobile.webp 640w, /media/studio/hero/tablet.webp 1024w, /media/studio/hero/desktop.webp 1600w"
                      sizes="(max-width: 1024px) 100vw, 58vw"
                      type="image/webp"
                    />
                    <img
                      src="/media/studio/hero/desktop.webp"
                      alt="Kano M-04 Reference Monitor and K-01 Planar Headphones arranged on a limestone console"
                      loading="eager"
                      fetchPriority="high"
                      referrerPolicy="no-referrer"
                      className="h-full min-h-[300px] w-full object-cover lg:min-h-[420px]"
                    />
                  </picture>
                </div>
              </div>
            </section>

            {/* Section 2: Featured Collection Grid */}
            <section
              id="collection"
              className="mx-auto max-w-[1280px] border-t border-[#E2E2E0] px-6 py-16 dark:border-[#22252A]"
            >
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-[#ECECEB] p-1 dark:bg-[#1A1D21]">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                        category === cat
                          ? 'bg-white text-[#141517] shadow-sm dark:bg-[#2A2E35] dark:text-white'
                          : 'text-[#5C5F66] hover:text-[#141517] dark:text-[#9BA0A8] dark:hover:text-white'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-3">
                  <div className="relative flex-1 sm:w-64">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5C5F66] dark:text-[#9BA0A8]" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search objects or SKU"
                      aria-label="Search products"
                      className="w-full rounded-lg border border-[#E2E2E0] bg-white py-2 pl-9 pr-3 text-sm text-[#141517] placeholder:text-[#8A8E96] focus:border-[#1d4ed8] focus:outline-none dark:border-[#26292E] dark:bg-[#15171A] dark:text-white"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsLocationPanelOpen(true)}
                    aria-label="Open delivery location and address drawer"
                    className="inline-flex h-9 max-w-[180px] shrink-0 items-center gap-1.5 rounded-lg border border-[#E2E2E0] bg-white px-3 text-xs font-medium text-[#5C5F66] whitespace-nowrap transition-colors hover:text-[#141517] dark:border-[#26292E] dark:bg-[#15171A] dark:text-[#9BA0A8] dark:hover:text-white"
                  >
                    <LocateFixed className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      {location.address
                        ? location.address.city || location.address.postalCode
                        : 'Location'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsDark((prev) => !prev)}
                    aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E2E2E0] bg-white text-[#5C5F66] hover:text-[#141517] dark:border-[#26292E] dark:bg-[#15171A] dark:text-[#9BA0A8] dark:hover:text-white"
                  >
                    {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {loadError && (
                <div className="mt-8 rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                  {loadError}
                </div>
              )}

              {loading ? (
                <div className="mt-10 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">
                  {[0, 1, 2].map((n) => (
                    <div key={n} className="space-y-4">
                      <div className="aspect-[4/3] animate-pulse rounded-xl bg-[#E6E6E4] dark:bg-[#1A1D21]" />
                      <div className="h-4 w-1/3 animate-pulse rounded bg-[#E6E6E4] dark:bg-[#1A1D21]" />
                      <div className="h-5 w-2/3 animate-pulse rounded bg-[#E6E6E4] dark:bg-[#1A1D21]" />
                    </div>
                  ))}
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="mt-12 py-16 text-center">
                  <p className="text-sm font-medium text-[#141517] dark:text-[#F2F3F4]">
                    No objects match your filter
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setCategory('All');
                      setSearchQuery('');
                    }}
                    className="mt-3 text-sm text-[#5C5F66] underline underline-offset-4 hover:text-[#141517] dark:text-[#9BA0A8] dark:hover:text-white"
                  >
                    Reset filters
                  </button>
                </div>
              ) : (
                <div className="mt-10 grid grid-cols-1 gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredProducts.map((product, index) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      priority={index < 3}
                      onSelect={handleOpenProduct}
                      onAddToCart={handleAddToCart}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* Section 3: Media Craftsmanship Strip */}
            <section className="mx-auto max-w-[1280px] border-t border-[#E2E2E0] px-6 py-16 dark:border-[#22252A]">
              <div className="grid grid-cols-1 gap-10 md:grid-cols-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#141517] dark:text-[#F2F3F4]">
                    01. Responsive photography
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#5C5F66] dark:text-[#9BA0A8]">
                    Every uploaded JPG or PNG is automatically processed into AVIF, WebP, thumbnail, tablet, and desktop variants for sharp rendering at minimal byte weight.
                  </p>
                </div>
                <div>
                  <h2 className="font-display text-base font-semibold text-[#141517] dark:text-[#F2F3F4]">
                    02. Adaptive HLS video
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#5C5F66] dark:text-[#9BA0A8]">
                    Product videos transcode into segmented .m3u8 streams with auto-extracted cover frames so clips begin instantly and stream smoothly across mobile and desktop.
                  </p>
                </div>
                <div>
                  <h2 className="font-display text-base font-semibold text-[#141517] dark:text-[#F2F3F4]">
                    03. Structured product SEO
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[#5C5F66] dark:text-[#9BA0A8]">
                    Every product page publishes live Schema.org Product, ImageObject, and VideoObject metadata directly synced with PostgreSQL inventory and media alt text.
                  </p>
                </div>
              </div>
            </section>
          </>
        )}
      </main>

      {/* Clean Minimal Footer */}
      <footer className="border-t border-[#E2E2E0] px-6 py-10 dark:border-[#22252A]">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 text-xs text-[#5C5F66] dark:text-[#9BA0A8]">
          <span>Kano</span>
          <div className="flex flex-wrap items-center gap-6">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setIsLocationPanelOpen(true)}
              className="hover:text-[#141517] dark:hover:text-white"
            >
              Location
            </button>
            <button
              type="button"
              onClick={() => handleNavigateCategory('All')}
              className="hover:text-[#141517] dark:hover:text-white"
            >
              Collection
            </button>
            <button
              type="button"
              onClick={() => {
                setView('merchant');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="hover:text-[#141517] dark:hover:text-white"
            >
              Merchant Studio
            </button>
            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              className="hover:text-[#141517] dark:hover:text-white"
            >
              {isDark ? 'Light theme' : 'Dark theme'}
            </button>
          </div>
        </div>
      </footer>

      <CartDrawer
        isOpen={isCartOpen}
        items={cartItems}
        user={user}
        savedAddress={location.address}
        locationLoading={location.isLoading}
        locationError={location.error}
        onRequestLocation={async () => {
          const resolved = await location.requestLocation();
          if (resolved) showToast('Delivery address updated from GPS');
          return resolved;
        }}
        onClearLocation={async () => {
          await location.clearLocation();
          showToast('Saved location cleared');
        }}
        onClose={() => setIsCartOpen(false)}
        onUpdateQty={handleUpdateQty}
        onOrderComplete={handleOrderComplete}
      />

      <LocationAddressDrawer
        isOpen={isLocationPanelOpen}
        address={location.address}
        coords={location.coords}
        status={location.status}
        isLoading={location.isLoading}
        error={location.error}
        isSignedIn={Boolean(user)}
        onClose={() => setIsLocationPanelOpen(false)}
        onRequestLocation={async () => {
          const resolved = await location.requestLocation();
          if (resolved) showToast('Address resolved from your location');
          return resolved;
        }}
        onSaveManualAddress={async (input) => {
          const saved = await location.saveManualAddress(input);
          showToast('Delivery address saved');
          return saved;
        }}
        onClearLocation={async () => {
          await location.clearLocation();
          showToast('Saved location cleared');
        }}
      />

      <OfflineIndicator />

      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.18 }}
            role="status"
            aria-live="polite"
            className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-lg bg-[#141517] px-4 py-2.5 text-xs font-medium text-white shadow-lg dark:bg-[#F2F3F4] dark:text-[#0D0E10]"
          >
            <Check className="h-3.5 w-3.5" />
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
