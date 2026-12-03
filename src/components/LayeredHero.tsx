import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ArrowRight } from 'lucide-react';

interface LayeredHeroProps {
  isDark: boolean;
  heroGlow: string;
  menuCount: number;
  onExploreMenu: () => void;
  onOrderNow: () => void;
}

const HERO_CAFE_PHOTOS = [
  {
    src: '/src/assets/images/cafetina_hero_lounge_1796292994758.jpg',
    title: 'Carrara Marble Salon',
    subtitle: 'Sunlit morning cappuccino & tiramisu tables',
  },
  {
    src: '/src/assets/images/cafetina_pastry_vitrine_1796292663647.jpg',
    title: 'La Vetrina Pasticceria',
    subtitle: 'Chilled glass counter of tortes & cannoli',
  },
  {
    src: '/src/assets/images/cafetina_olive_terrace_1796292664708.jpg',
    title: 'Il Giardino d’Ulivo',
    subtitle: 'Quiet olive-tree courtyard seating',
  },
];

export function LayeredHero({
  isDark,
  heroGlow,
  menuCount,
  onExploreMenu,
  onOrderNow,
}: LayeredHeroProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [pointer, setPointer] = useState({ x: 0, y: 0 });
  const [scrollProgress, setScrollProgress] = useState(0);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      const vh = window.innerHeight || 900;
      setScrollProgress(Math.min(1.2, y / vh));
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.hero-stagger', {
        y: 22,
        opacity: 0,
        duration: 0.75,
        stagger: 0.09,
        ease: 'power3.out',
      });
    }, sectionRef);
    return () => ctx.revert();
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    setPointer({ x: nx, y: ny });
  };

  return (
    <section
      ref={sectionRef}
      onPointerMove={handlePointerMove}
      className="relative w-full overflow-hidden pt-16 pb-20 md:pt-20 md:pb-24"
    >
      {/* LAYER 1 — Warm Linen-White & Subtle Tuscan Olive Halo */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background: isDark
            ? `radial-gradient(circle at 50% 24%, ${heroGlow}28 0%, #191d16 42%, #121510 85%)`
            : 'radial-gradient(circle at 50% 22%, #f1f3e9 0%, #faf8f3 58%, #faf8f3 100%)',
        }}
      />

      {/* LAYER 2 — Subtle Botanical Accent Depth */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none layer-3d"
        style={{
          transform: `translate3d(${pointer.x * -10}px, ${pointer.y * -10 - scrollProgress * 30}px, 0)`,
        }}
      >
        <div
          className="absolute left-[10%] top-[18%] w-56 h-56 rounded-full blur-3xl opacity-35"
          style={{ background: isDark ? '#465a24' : '#e6ebd9' }}
        />
        <div
          className="absolute right-[10%] top-[24%] w-64 h-64 rounded-full blur-3xl opacity-30"
          style={{ background: isDark ? '#5e7732' : '#ebe4d5' }}
        />
      </div>

      {/* LAYER 3 & 4 — Editorial Centered Typography + 3-Metric Strip + Framed Café Gallery */}
      <div className="relative z-10 max-w-6xl mx-auto px-6 md:px-10 text-center">
        <div className="hero-stagger text-xs sm:text-sm font-medium tracking-[0.14em] text-[#465a24] dark:text-[#9cb36b] mb-5">
          Artisanal Italian Café &amp; 3D Pasticceria
        </div>

        <h1
          className="hero-stagger font-display text-5xl sm:text-6xl lg:text-[4.85rem] leading-[1.04] font-semibold text-[#1f2419] dark:text-[#f7f8f3] max-w-3xl mx-auto"
          style={{ textWrap: 'balance' }}
        >
          A Little Taste{' '}
          <span className="italic font-medium text-[#465a24] dark:text-[#9cb36b]">
            of Happiness.
          </span>
        </h1>

        <p className="hero-stagger mt-6 text-base sm:text-lg text-[#4a5343] dark:text-[#c5cbbd] max-w-xl mx-auto leading-relaxed">
          Freshly baked Italian pastries, Lombard mascarpone tiramisu, and nine-bar Milanese espresso. Crafted with love every morning.
        </p>

        <div className="hero-stagger mt-9 flex flex-wrap items-center justify-center gap-4">
          <button
            onClick={onExploreMenu}
            className="group inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full text-sm font-semibold bg-[#1f2419] dark:bg-[#9cb36b] text-white dark:text-[#121510] hover:bg-[#465a24] dark:hover:bg-[#b4ca83] transition-all cursor-pointer shadow-sm whitespace-nowrap shrink-0"
          >
            <span>Explore Our Menu</span>
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
          </button>

          <button
            onClick={onOrderNow}
            className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full text-sm font-semibold bg-white/85 dark:bg-[#191d16] border border-[#1f2419]/18 dark:border-[#9cb36b]/35 text-[#1f2419] dark:text-[#f7f8f3] hover:border-[#465a24] dark:hover:border-[#9cb36b] transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>Order Now</span>
          </button>
        </div>

        {/* 3-Metric Editorial Strip mirroring reference boutique hero */}
        <div className="hero-stagger mt-14 max-w-2xl mx-auto pt-8 border-t border-[#465a24]/12 dark:border-[#9cb36b]/16 grid grid-cols-3 gap-4 text-center">
          <div>
            <div className="font-display text-2xl sm:text-3xl font-semibold text-[#1f2419] dark:text-[#f7f8f3] font-mono-tabular">
              {menuCount > 0 ? `${menuCount}+` : '12+'}
            </div>
            <div className="text-xs text-[#6f7866] dark:text-[#939b8a] mt-1">
              Artisanal Dishes
            </div>
          </div>
          <div>
            <div className="font-display text-2xl sm:text-3xl font-semibold text-[#1f2419] dark:text-[#f7f8f3] font-mono-tabular">
              08:00 AM
            </div>
            <div className="text-xs text-[#6f7866] dark:text-[#939b8a] mt-1">
              First Oven Bake
            </div>
          </div>
          <div>
            <div className="font-display text-2xl sm:text-3xl font-semibold text-[#1f2419] dark:text-[#f7f8f3] font-mono-tabular">
              360°
            </div>
            <div className="text-xs text-[#6f7866] dark:text-[#939b8a] mt-1">
              Interactive Dish View
            </div>
          </div>
        </div>

        {/* Warm Framed Café Photography Strip (Zero 3D Clutter on Page) */}
        <div
          className="hero-stagger mt-14 grid grid-cols-1 md:grid-cols-3 gap-5 layer-3d"
          style={{
            transform: `translate3d(${pointer.x * 6}px, ${pointer.y * 5}px, 0)`,
          }}
        >
          {HERO_CAFE_PHOTOS.map((photo) => (
            <div
              key={photo.src}
              className="group relative aspect-[4/3] rounded-2xl overflow-hidden bg-white dark:bg-[#191d16] border border-[#465a24]/12 dark:border-[#9cb36b]/18 shadow-sm"
            >
              <img
                src={photo.src}
                alt={photo.title}
                referrerPolicy="no-referrer"
                decoding="async"
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/72 via-black/15 to-transparent flex flex-col justify-end p-5 text-left">
                <div className="font-display text-xl font-semibold text-white">
                  {photo.title}
                </div>
                <div className="text-xs text-white/80 mt-0.5">{photo.subtitle}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
