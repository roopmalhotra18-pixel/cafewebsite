/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, FileSpreadsheet, Moon, ShieldCheck, ShoppingBag, Sun, X } from 'lucide-react';
import type { BootstrapPayload, CartItem, MenuItem, OrderRecord } from './types/cafetina';
import { DEFAULT_BOOTSTRAP_DATA } from './data/defaultCatalog';
import { LayeredHero } from './components/LayeredHero';
import { WorldSections } from './components/WorldSections';
import { CafeMusicPlayer } from './components/CafeMusicPlayer';

const MenuSection = lazy(() =>
  import('./components/MenuSection').then((m) => ({ default: m.MenuSection }))
);
const CafeAtelierSection = lazy(() =>
  import('./components/CafeAtelierSection').then((m) => ({ default: m.CafeAtelierSection }))
);
const OrderTrackerSection = lazy(() =>
  import('./components/OrderTrackerSection').then((m) => ({ default: m.OrderTrackerSection }))
);
const FindCafetinaSection = lazy(() =>
  import('./components/FindCafetinaSection').then((m) => ({ default: m.FindCafetinaSection }))
);
const Product3DViewerModal = lazy(() =>
  import('./components/Product3DViewerModal').then((m) => ({ default: m.Product3DViewerModal }))
);
const CartCheckoutDrawer = lazy(() =>
  import('./components/CartCheckoutDrawer').then((m) => ({ default: m.CartCheckoutDrawer }))
);
const CafieChatbot = lazy(() =>
  import('./components/CafieChatbot').then((m) => ({ default: m.CafieChatbot }))
);
const AdminDashboardModal = lazy(() =>
  import('./components/AdminDashboardModal').then((m) => ({ default: m.AdminDashboardModal }))
);

export default function App() {
  const [data, setData] = useState<BootstrapPayload>(DEFAULT_BOOTSTRAP_DATA);
  const [loaded, setLoaded] = useState(false);
  const [preloaderDone, setPreloaderDone] = useState(false);

  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const saved = window.localStorage.getItem('cafetina_theme_v2');
    return saved === 'dark';
  });

  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [inspectedItem, setInspectedItem] = useState<MenuItem | null>(null);
  const [viewerMounted, setViewerMounted] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartMounted, setCartMounted] = useState(false);
  const [activeOrder, setActiveOrder] = useState<OrderRecord | null>(null);
  const [toastMsg, setToastMsg] = useState('');

  const [adminOpen, setAdminOpen] = useState(false);
  const [adminMounted, setAdminMounted] = useState(false);
  const [adminInitialTab, setAdminInitialTab] = useState<'orders' | 'menu' | 'location' | 'sheets' | 'settings'>('orders');

  useEffect(() => {
    if (inspectedItem) setViewerMounted(true);
  }, [inspectedItem]);

  useEffect(() => {
    if (cartOpen) setCartMounted(true);
  }, [cartOpen]);

  useEffect(() => {
    if (adminOpen) setAdminMounted(true);
  }, [adminOpen]);

  const fetchBootstrap = useCallback(async () => {
    try {
      const res = await fetch('/api/bootstrap');
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/json')) return;
      const json = (await res.json()) as Partial<BootstrapPayload>;
      setData((prev) => ({
        ...prev,
        ...json,
        menu: Array.isArray(json.menu) && json.menu.length > 0 ? json.menu : prev.menu,
        coupons: Array.isArray(json.coupons) && json.coupons.length > 0 ? json.coupons : prev.coupons,
        location: json.location ? { ...prev.location, ...json.location } : prev.location,
        sectionThemes: json.sectionThemes
          ? { ...prev.sectionThemes, ...json.sectionThemes }
          : prev.sectionThemes,
        chatbotConfig: json.chatbotConfig
          ? { ...prev.chatbotConfig, ...json.chatbotConfig }
          : prev.chatbotConfig,
      }));
    } catch {
      // Keep bundled default catalog when deployed as a static site or during server startup
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    fetchBootstrap();
  }, [fetchBootstrap]);

  useEffect(() => {
    if (!loaded) return;
    const timer = window.setTimeout(() => setPreloaderDone(true), 550);
    return () => window.clearTimeout(timer);
  }, [loaded]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      window.localStorage.setItem('cafetina_theme_v2', isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [isDark]);

  useEffect(() => {
    const onQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(''), 2800);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  const handleQuickAdd = (item: MenuItem) => {
    if (!item.available || item.stock <= 0) {
      setToastMsg(`${item.name} is currently unavailable.`);
      return;
    }
    const defaultOptions: Record<string, string> = {};
    let delta = 0;
    item.customizations?.forEach((group) => {
      if (group.options[0]) {
        defaultOptions[group.name] = group.options[0].label;
        delta += group.options[0].priceDelta;
      }
    });
    const cartKey = `${item.id}::${JSON.stringify(defaultOptions)}::`;
    const unitPrice = Math.max(10, Math.round(item.price + delta));

    setCart((prev) => {
      const existing = prev.find((c) => c.cartKey === cartKey);
      if (existing) {
        return prev.map((c) => (c.cartKey === cartKey ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [
        ...prev,
        {
          cartKey,
          menuItemId: item.id,
          name: item.name,
          basePrice: item.price,
          unitPrice,
          quantity: 1,
          selectedOptions: defaultOptions,
          specialInstructions: '',
          imageUrl: item.imageUrl,
          category: item.category,
        },
      ];
    });
    setToastMsg(`Added ${item.name} to your bag.`);
  };

  const handleAddConfiguredCartItem = (cartItem: CartItem) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.cartKey === cartItem.cartKey);
      if (existing) {
        return prev.map((c) =>
          c.cartKey === cartItem.cartKey ? { ...c, quantity: c.quantity + cartItem.quantity } : c
        );
      }
      return [...prev, cartItem];
    });
    setToastMsg(`Added ${cartItem.name} to your bag.`);
  };

  const handleUpdateQty = (cartKey: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.cartKey === cartKey ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0)
    );
  };

  const handleRemoveItem = (cartKey: string) => {
    setCart((prev) => prev.filter((c) => c.cartKey !== cartKey));
  };

  const handleOrderComplete = (order: OrderRecord) => {
    setActiveOrder(order);
    setCart([]);
    setCartOpen(false);
    setToastMsg(`Order ${order.id} placed. Verification code: ${order.verificationCode}`);
    window.setTimeout(() => {
      document.getElementById('track')?.scrollIntoView({ behavior: 'smooth' });
    }, 200);
  };

  const scrollToId = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  const totalBagCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div id="top" className="min-h-screen bg-[#faf8f3] dark:bg-[#121510] text-[#1f2419] dark:text-[#f7f8f3]">
      {/* Opening Curtain in Warm Linen White & Olive */}
      <AnimatePresence>
        {!preloaderDone && (
          <motion.div
            initial={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.45, ease: [0.16, 1, 0.3, 1] } }}
            className="fixed inset-0 z-[100] bg-[#faf8f3] text-[#1f2419] flex flex-col items-center justify-center pointer-events-none"
          >
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="text-center space-y-2"
            >
              <div className="font-display text-4xl sm:text-5xl tracking-[0.26em] font-semibold text-[#465a24]">
                CAFETINA
              </div>
              <div className="text-[11px] uppercase tracking-[0.28em] text-[#6f7866]">
                Pasticceria &amp; Caffè Italiano
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Google Maps Case A Quota Exceeded Warning Banner */}
      {mapsQuotaExceeded && (
        <div
          role="alert"
          className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs flex items-center justify-between gap-4 sticky top-0 z-50"
        >
          <div className="flex items-center gap-2.5 max-w-6xl mx-auto">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              The demo Google Maps API key has reached its preview quota. Interactive map tiles may be restricted until you switch to your own Google Cloud project key.{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold hover:text-amber-950"
              >
                Learn how to resolve quota errors
              </a>
            </span>
          </div>
          <button
            onClick={() => setMapsQuotaExceeded(false)}
            aria-label="Dismiss quota banner"
            className="p-1 text-amber-800 hover:text-amber-950 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top Bar Contract: Single 3-zone header matching reference boutique styling */}
      <header className="sticky top-0 z-40 h-18 backdrop-blur-md bg-[#faf8f3]/92 dark:bg-[#121510]/92 border-b border-[#465a24]/10 dark:border-[#9cb36b]/18">
        <div className="max-w-7xl mx-auto h-full px-6 md:px-10 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-2xl tracking-[0.18em] font-semibold text-[#1f2419] dark:text-[#f7f8f3] whitespace-nowrap shrink-0"
          >
            CAFETINA
          </a>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-[#4a5343] dark:text-[#c5cbbd]">
            <a href="#top" className="whitespace-nowrap shrink-0 hover:text-[#1f2419] dark:hover:text-[#9cb36b] transition-colors">
              Home
            </a>
            <a href="#menu" className="whitespace-nowrap shrink-0 hover:text-[#1f2419] dark:hover:text-[#9cb36b] transition-colors">
              Menu
            </a>
            <a href="#bestsellers" className="whitespace-nowrap shrink-0 hover:text-[#1f2419] dark:hover:text-[#9cb36b] transition-colors">
              Boutique
            </a>
            <a href="#atelier" className="whitespace-nowrap shrink-0 hover:text-[#1f2419] dark:hover:text-[#9cb36b] transition-colors">
              Gallery
            </a>
            <a href="#visit" className="whitespace-nowrap shrink-0 hover:text-[#1f2419] dark:hover:text-[#9cb36b] transition-colors">
              Visit
            </a>
          </nav>

          <button
            onClick={() => setCartOpen(true)}
            className="whitespace-nowrap shrink-0 px-5 py-2.5 rounded-full text-xs font-semibold bg-[#1f2419] dark:bg-[#9cb36b] text-white dark:text-[#121510] hover:bg-[#465a24] dark:hover:bg-[#b4ca83] transition-colors flex items-center gap-2 cursor-pointer shadow-sm"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Order Bag ({totalBagCount})</span>
          </button>
        </div>
      </header>

      {/* Slim Atmosphere & Joyful Music Controls Strip */}
      <div className="max-w-7xl mx-auto px-6 md:px-10 pt-4 flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#6f7866] dark:text-[#939b8a]">
        <CafeMusicPlayer />

        <button
          onClick={() => setIsDark((d) => !d)}
          aria-label={isDark ? 'Switch to light linen and olive theme' : 'Switch to evening olive theme'}
          className="px-3.5 py-1.5 rounded-full border border-[#465a24]/18 dark:border-[#9cb36b]/22 bg-white/75 dark:bg-[#191d16] hover:border-[#465a24] dark:hover:border-[#9cb36b] font-medium flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
        >
          {isDark ? (
            <>
              <Sun className="w-3.5 h-3.5 text-[#9cb36b]" />
              <span>Daylight Linen</span>
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5 text-[#465a24]" />
              <span>Evening Olive</span>
            </>
          )}
        </button>
      </div>

      {/* Main Content */}
      <main>
        <LayeredHero
          isDark={isDark}
          heroGlow={data.sectionThemes.heroGlow}
          menuCount={data.menu.length}
          onExploreMenu={() => scrollToId('menu')}
          onOrderNow={() => {
            if (cart.length > 0) {
              setCartOpen(true);
            } else {
              scrollToId('bestsellers');
            }
          }}
        />

        <WorldSections
          isDark={isDark}
          menu={data.menu}
          sectionThemes={data.sectionThemes}
          onInspectProduct={(item) => setInspectedItem(item)}
          onQuickAdd={handleQuickAdd}
        />

        <Suspense fallback={<section id="menu" className="py-20 bg-[#faf8f3] dark:bg-[#121510]" />}>
          <MenuSection
            menu={data.menu}
            onInspectProduct={(item) => setInspectedItem(item)}
            onQuickAdd={handleQuickAdd}
          />
        </Suspense>

        <Suspense fallback={<section id="atelier" className="py-20 bg-white dark:bg-[#161913]" />}>
          <CafeAtelierSection
            menu={data.menu}
            onAddTastingBox={handleAddConfiguredCartItem}
          />
        </Suspense>

        <Suspense fallback={<section id="track" className="py-20 bg-[#f3f1e8] dark:bg-[#161913]" />}>
          <OrderTrackerSection
            activeOrder={activeOrder}
            onOrderLoaded={(order) => setActiveOrder(order)}
          />
        </Suspense>

        <Suspense fallback={<section id="visit" className="py-20 bg-[#faf8f3] dark:bg-[#121510]" />}>
          <FindCafetinaSection
            location={data.location}
            onOpenAdminLocation={() => {
              setAdminInitialTab('location');
              setAdminOpen(true);
            }}
          />
        </Suspense>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#465a24]/10 dark:border-[#9cb36b]/18 bg-[#f3f1e8] dark:bg-[#161913] py-14">
        <div className="max-w-7xl mx-auto px-6 md:px-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
          <div className="space-y-2">
            <div className="font-display text-2xl tracking-[0.2em] font-semibold text-[#1f2419] dark:text-[#9cb36b]">
              CAFETINA
            </div>
            <p className="text-xs text-[#4a5343] dark:text-[#939b8a] max-w-md leading-relaxed">
              Italian pasticceria, small-batch Bronte pistachio gelato, handcrafted tiramisu, and espresso crafted fresh every morning.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-[#4a5343] dark:text-[#c5cbbd]">
            <a href="#bestsellers" className="hover:text-[#465a24] dark:hover:text-[#9cb36b] transition-colors">
              Boutique
            </a>
            <a href="#menu" className="hover:text-[#465a24] dark:hover:text-[#9cb36b] transition-colors">
              Menu
            </a>
            <a href="#atelier" className="hover:text-[#465a24] dark:hover:text-[#9cb36b] transition-colors">
              Gallery
            </a>
            <a href="#track" className="hover:text-[#465a24] dark:hover:text-[#9cb36b] transition-colors">
              Track Order
            </a>
            <a href="#visit" className="hover:text-[#465a24] dark:hover:text-[#9cb36b] transition-colors">
              Visit
            </a>
            <button
              onClick={() => {
                setAdminInitialTab('sheets');
                setAdminOpen(true);
              }}
              className="px-4 py-2 rounded-full border border-[#465a24]/25 dark:border-[#9cb36b]/30 hover:border-[#465a24] text-[#465a24] dark:text-[#9cb36b] bg-white/80 dark:bg-[#191d16] flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Google Sheets</span>
            </button>
            <button
              onClick={() => {
                setAdminInitialTab('orders');
                setAdminOpen(true);
              }}
              className="px-4 py-2 rounded-full border border-[#465a24]/25 dark:border-[#9cb36b]/30 hover:border-[#465a24] text-[#465a24] dark:text-[#9cb36b] bg-white/80 dark:bg-[#191d16] flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Owner Console</span>
            </button>
          </div>
        </div>
      </footer>

      {/* Toast Notification */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-full bg-[#1f2419] dark:bg-[#9cb36b] text-white dark:text-[#121510] text-xs font-medium tracking-wide shadow-2xl border border-[#465a24]/30"
          >
            {toastMsg}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Lazy-Loaded Modals, Drawers & Concierge */}
      {viewerMounted && (
        <Suspense fallback={null}>
          <Product3DViewerModal
            item={inspectedItem}
            isDark={isDark}
            onClose={() => setInspectedItem(null)}
            onAddToCart={handleAddConfiguredCartItem}
          />
        </Suspense>
      )}

      {cartMounted && (
        <Suspense fallback={null}>
          <CartCheckoutDrawer
            open={cartOpen}
            cart={cart}
            coupons={data.coupons}
            razorpayEnabled={data.razorpayEnabled}
            razorpayKeyId={data.razorpayKeyId}
            onClose={() => setCartOpen(false)}
            onUpdateQty={handleUpdateQty}
            onRemoveItem={handleRemoveItem}
            onOrderComplete={handleOrderComplete}
          />
        </Suspense>
      )}

      <Suspense fallback={null}>
        <CafieChatbot
          config={data.chatbotConfig}
          menu={data.menu}
          onInspectProduct={(item) => setInspectedItem(item)}
        />
      </Suspense>

      {adminMounted && (
        <Suspense fallback={null}>
          <AdminDashboardModal
            open={adminOpen}
            initialTab={adminInitialTab}
            onClose={() => setAdminOpen(false)}
            onDataUpdated={fetchBootstrap}
          />
        </Suspense>
      )}
    </div>
  );
}
