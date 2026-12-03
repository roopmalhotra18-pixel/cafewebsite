import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight, Box, Plus } from 'lucide-react';
import type { MenuItem, SectionThemeConfig } from '../types/cafetina';
import { formatINR } from '../utils/currency';

gsap.registerPlugin(ScrollTrigger);

interface WorldSectionsProps {
  isDark: boolean;
  menu: MenuItem[];
  sectionThemes: SectionThemeConfig;
  onInspectProduct: (item: MenuItem) => void;
  onQuickAdd: (item: MenuItem) => void;
}

export function WorldSections({
  isDark,
  menu,
  onInspectProduct,
  onQuickAdd,
}: WorldSectionsProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const ctx = gsap.context(() => {
      gsap.utils.toArray<HTMLElement>('.bestseller-reveal').forEach((el) => {
        gsap.from(el, {
          y: 26,
          opacity: 0,
          duration: 0.7,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: el,
            start: 'top 86%',
            once: true,
          },
        });
      });
    }, containerRef);
    return () => ctx.revert();
  }, []);

  // 4 signature items with 4 distinct photos matching the 2-column grid from the reference video
  const bestsellers = [
    menu.find((m) => m.id === 'tiramisu-classico-mascarpone'),
    menu.find((m) => m.id === 'caffe-latte-velluto'),
    menu.find((m) => m.id === 'bronte-pistachio-affogato'),
    menu.find((m) => m.id === 'burrata-fichi-pizza'),
  ].filter((item): item is MenuItem => Boolean(item));

  // Spotlight band features Torta al Cioccolato Fondente (distinct photo not used in the 4 cards above)
  const spotlightItem =
    menu.find((m) => m.id === 'torta-cioccolato-fondente') ||
    menu.find((m) => m.id === 'zafferano-rosa-marocchino') ||
    menu[0];

  const scrollToMenu = () => {
    document.getElementById('menu')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div id="bestsellers" ref={containerRef} className="relative">
      {/* SECTION 1 — SIGNATURE BESTSELLERS (2-COLUMN ROUNDED CARDS MATCHING REFERENCE VIDEO) */}
      <section className="py-20 md:py-24 bg-white dark:bg-[#161913] border-t border-[#465a24]/10 dark:border-[#9cb36b]/15">
        <div className="max-w-6xl mx-auto px-6 md:px-10">
          <div className="bestseller-reveal flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-12">
            <div>
              <div className="text-xs font-medium tracking-[0.12em] text-[#465a24] dark:text-[#9cb36b] mb-2">
                Chef&apos;s Recommendations &amp; Customer Favourites
              </div>
              <h2
                className="font-display text-3xl sm:text-5xl font-semibold text-[#1f2419] dark:text-[#f7f8f3]"
                style={{ textWrap: 'balance' }}
              >
                Signature Bestsellers
              </h2>
            </div>

            <button
              onClick={scrollToMenu}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#465a24] dark:text-[#9cb36b] hover:underline underline-offset-4 cursor-pointer self-start sm:self-auto"
            >
              <span>View Full Menu</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-7">
            {bestsellers.map((item) => {
              const soldOut = !item.available || item.stock <= 0;
              return (
                <article
                  key={item.id}
                  className="bestseller-reveal group rounded-2xl bg-[#faf8f3] dark:bg-[#1e231a] border border-[#465a24]/12 dark:border-[#9cb36b]/18 overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg"
                >
                  <div
                    onClick={() => onInspectProduct(item)}
                    className="relative aspect-[4/3] overflow-hidden bg-[#eef1e6] dark:bg-[#252b20] cursor-pointer"
                  >
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onInspectProduct(item);
                      }}
                      className="absolute top-3.5 right-3.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 dark:bg-[#161913]/95 text-[#1f2419] dark:text-[#f7f8f3] text-xs font-semibold shadow-sm hover:bg-[#465a24] hover:text-white transition-colors cursor-pointer"
                    >
                      <Box className="w-3.5 h-3.5" />
                      <span>3D View</span>
                    </button>
                  </div>

                  <div className="p-6 flex-1 flex flex-col justify-between space-y-5">
                    <div>
                      <div className="flex items-start justify-between gap-4">
                        <h3
                          onClick={() => onInspectProduct(item)}
                          className="font-display text-2xl font-semibold text-[#1f2419] dark:text-[#f7f8f3] cursor-pointer hover:text-[#465a24] dark:hover:text-[#9cb36b] transition-colors"
                        >
                          {item.name}
                        </h3>
                        <span className="font-mono-tabular text-lg font-semibold text-[#465a24] dark:text-[#9cb36b] shrink-0">
                          {formatINR(item.price)}
                        </span>
                      </div>

                      <p className="text-sm text-[#4a5343] dark:text-[#c5cbbd] mt-2 leading-relaxed line-clamp-2">
                        {item.description}
                      </p>

                      {/* Clean unboxed single metadata line */}
                      <div className="mt-3 text-xs text-[#6f7866] dark:text-[#939b8a] flex flex-wrap items-center gap-x-2">
                        <span>{item.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.dietary.slice(0, 2).join(', ') || 'House Recipe'}</span>
                        {item.calories && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular">{item.calories} kcal</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 pt-2">
                      <button
                        disabled={soldOut}
                        onClick={() => onQuickAdd(item)}
                        className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-full text-xs font-semibold bg-[#1f2419] dark:bg-[#9cb36b] text-white dark:text-[#121510] hover:bg-[#465a24] dark:hover:bg-[#b4ca83] disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{soldOut ? 'Unavailable' : 'Add to Cart'}</span>
                      </button>

                      <button
                        onClick={() => onInspectProduct(item)}
                        className="px-4 py-3 rounded-full text-xs font-semibold border border-[#465a24]/25 dark:border-[#9cb36b]/30 text-[#1f2419] dark:text-[#f7f8f3] hover:border-[#465a24] dark:hover:border-[#9cb36b] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        3D
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* SECTION 2 — DARK EDITORIAL FEATURE SPOTLIGHT BAND (MATCHING 00:30–00:36 IN VIDEO) */}
      {spotlightItem && (
        <section
          className="py-20 md:py-28 text-white"
          style={{
            background: isDark
              ? 'linear-gradient(180deg, #121510 0%, #191d15 100%)'
              : 'linear-gradient(135deg, #1b2016 0%, #242b1d 55%, #171b13 100%)',
          }}
        >
          <div className="max-w-6xl mx-auto px-6 md:px-10 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-6 bestseller-reveal">
              <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-[#121510] border border-white/12 shadow-2xl">
                <img
                  src={spotlightItem.imageUrl}
                  alt={spotlightItem.name}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
                <button
                  onClick={() => onInspectProduct(spotlightItem)}
                  className="absolute bottom-5 left-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#c9df8a] text-[#171b13] text-xs font-semibold hover:bg-[#d8eb9f] transition-colors cursor-pointer shadow-lg"
                >
                  <Box className="w-3.5 h-3.5" />
                  <span>Inspect in 3D</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 space-y-6 bestseller-reveal">
              <div className="text-xs font-medium tracking-[0.14em] text-[#b4ca83]">
                Pasticceria Craft Spotlight
              </div>

              <h2
                className="font-display text-3xl sm:text-5xl font-semibold text-white leading-tight"
                style={{ textWrap: 'balance' }}
              >
                {spotlightItem.name}
              </h2>

              <p className="text-base leading-relaxed text-[#d7ded0]">
                {spotlightItem.description}
              </p>

              <div className="p-5 rounded-2xl bg-white/6 border border-white/10 space-y-2">
                <div className="text-xs font-semibold text-[#c9df8a]">
                  Tasting Notes &amp; Craft
                </div>
                <p className="text-sm text-[#e7ece1] leading-relaxed">
                  Prepared with {spotlightItem.ingredients.slice(0, 4).join(', ').toLowerCase()} for balanced sweetness and clean Italian texture.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-white/12">
                <div className="flex items-center gap-4">
                  <span className="font-mono-tabular text-2xl font-semibold text-[#c9df8a]">
                    {formatINR(spotlightItem.price)}
                  </span>
                  {spotlightItem.calories && (
                    <span className="text-xs text-[#aeb8a3] font-mono-tabular">
                      {spotlightItem.calories} kcal · Fresh Daily
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <button
                    onClick={() => onQuickAdd(spotlightItem)}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-xs font-semibold bg-white text-[#1f2419] hover:bg-[#f1f3e9] transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add to Bag</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
