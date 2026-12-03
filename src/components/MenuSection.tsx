import { useMemo, useState } from 'react';
import { Box, Plus, Search } from 'lucide-react';
import { MENU_CATEGORIES, type MenuCategory, type MenuItem } from '../types/cafetina';
import { formatINR } from '../utils/currency';

interface MenuSectionProps {
  menu: MenuItem[];
  onInspectProduct: (item: MenuItem) => void;
  onQuickAdd: (item: MenuItem) => void;
}

export function MenuSection({ menu, onInspectProduct, onQuickAdd }: MenuSectionProps) {
  const [activeCategory, setActiveCategory] = useState<'All' | MenuCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [dietaryFilter, setDietaryFilter] = useState<'All' | 'Vegetarian' | 'Vegan' | 'Gluten-Free'>('All');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menu.filter((item) => {
      if (activeCategory !== 'All' && item.category !== activeCategory) return false;
      if (
        dietaryFilter !== 'All' &&
        !item.dietary.some((d) => d.toLowerCase().includes(dietaryFilter.toLowerCase()))
      ) {
        return false;
      }
      if (q) {
        const hay = `${item.name} ${item.description} ${item.ingredients.join(' ')} ${item.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [menu, activeCategory, searchQuery, dietaryFilter]);

  return (
    <section
      id="menu"
      className="py-20 md:py-28 bg-[#faf8f3] dark:bg-[#121510] border-t border-[#465a24]/10 dark:border-[#9cb36b]/15"
    >
      <div className="max-w-6xl mx-auto px-6 md:px-10">
        {/* Centered Header matching 00:37–00:53 in reference video */}
        <div className="text-center max-w-2xl mx-auto mb-10 space-y-3">
          <div className="text-xs font-medium tracking-[0.14em] text-[#465a24] dark:text-[#9cb36b]">
            La Carta della Pasticceria
          </div>
          <h2
            className="font-display text-3xl sm:text-5xl font-semibold text-[#1f2419] dark:text-[#f7f8f3]"
            style={{ textWrap: 'balance' }}
          >
            The Café Menu
          </h2>
          <p className="text-sm sm:text-base text-[#4a5343] dark:text-[#c5cbbd]">
            Hand-rolled Italian pasticceria, wood-fired cucina plates, small-batch gelato, and nine-bar espresso. Click any item to inspect in 3D.
          </p>
        </div>

        {/* Rounded Search & Dietary Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 mb-7">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-[#6f7866] dark:text-[#939b8a] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tiramisu, pistachio, espresso..."
              aria-label="Search menu items"
              className="w-full pl-11 pr-4 py-2.5 rounded-full text-sm bg-white dark:bg-[#191d16] border border-[#465a24]/18 dark:border-[#9cb36b]/25 text-[#1f2419] dark:text-[#f7f8f3] placeholder:text-[#6f7866] dark:placeholder:text-[#939b8a] focus:outline-none focus:border-[#465a24] dark:focus:border-[#9cb36b] shadow-xs"
            />
          </div>

          <div className="flex items-center gap-1 p-1 rounded-full bg-white dark:bg-[#191d16] border border-[#465a24]/15 dark:border-[#9cb36b]/20">
            {(['All', 'Vegetarian', 'Vegan', 'Gluten-Free'] as const).map((diet) => (
              <button
                key={diet}
                onClick={() => setDietaryFilter(diet)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  dietaryFilter === diet
                    ? 'bg-[#1f2419] dark:bg-[#9cb36b] text-white dark:text-[#121510]'
                    : 'text-[#4a5343] dark:text-[#c5cbbd] hover:text-[#1f2419] dark:hover:text-[#f7f8f3]'
                }`}
              >
                {diet}
              </button>
            ))}
          </div>
        </div>

        {/* Interactive Rounded Category Tabs */}
        <div className="flex items-center justify-start md:justify-center gap-2 overflow-x-auto pb-4 mb-10">
          <button
            onClick={() => setActiveCategory('All')}
            className={`px-4 py-2 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeCategory === 'All'
                ? 'bg-[#465a24] dark:bg-[#9cb36b] text-white dark:text-[#121510]'
                : 'bg-white/80 dark:bg-[#191d16] border border-[#465a24]/12 text-[#4a5343] dark:text-[#c5cbbd] hover:border-[#465a24]'
            }`}
          >
            All ({menu.length})
          </button>
          {MENU_CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`px-4 py-2 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeCategory === cat
                  ? 'bg-[#465a24] dark:bg-[#9cb36b] text-white dark:text-[#121510]'
                  : 'bg-white/80 dark:bg-[#191d16] border border-[#465a24]/12 text-[#4a5343] dark:text-[#c5cbbd] hover:border-[#465a24]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div className="py-16 rounded-2xl text-center border border-dashed border-[#465a24]/25 dark:border-[#9cb36b]/25 bg-white/70 dark:bg-[#161913]">
            <p className="font-display text-2xl text-[#1f2419] dark:text-[#f7f8f3]">
              No matching creations found
            </p>
            <p className="text-sm text-[#6f7866] dark:text-[#939b8a] mt-1">
              Try clearing your search or switching dietary filters.
            </p>
          </div>
        ) : (
          /* 2-Column Spacious Menu Cards matching reference video */
          <div className="grid grid-cols-1 md:grid-cols-2 gap-7">
            {filtered.map((item) => {
              const soldOut = !item.available || item.stock <= 0;
              return (
                <article
                  key={item.id}
                  className="group rounded-2xl bg-white dark:bg-[#191d16] border border-[#465a24]/12 dark:border-[#9cb36b]/18 overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg"
                >
                  <div
                    onClick={() => onInspectProduct(item)}
                    className="relative aspect-[4/3] overflow-hidden bg-[#eef1e6] dark:bg-[#20251c] cursor-pointer"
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

                      <div className="mt-2 text-xs text-[#6f7866] dark:text-[#939b8a] truncate">
                        Crafted with: {item.ingredients.join(', ')}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 pt-2">
                      <button
                        disabled={soldOut}
                        onClick={() => onQuickAdd(item)}
                        className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-full text-xs font-semibold bg-[#1f2419] dark:bg-[#9cb36b] text-white dark:text-[#121510] hover:bg-[#465a24] dark:hover:bg-[#b4ca83] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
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
        )}
      </div>
    </section>
  );
}
