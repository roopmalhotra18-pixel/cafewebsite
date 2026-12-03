import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Box,
  Camera,
  ChevronDown,
  ChevronUp,
  Layers,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { CartItem, MenuItem } from '../types/cafetina';
import { ThreeCanvasStage, type LightingPreset } from './ThreeCanvasStage';
import { formatINR } from '../utils/currency';

interface Product3DViewerModalProps {
  item: MenuItem | null;
  isDark: boolean;
  onClose: () => void;
  onAddToCart: (cartItem: CartItem) => void;
}

type ViewerTab = '3d' | 'photo' | 'customize';

const STUDIO_BACKGROUNDS: Record<LightingPreset, string> = {
  cafe: 'radial-gradient(circle at 50% 44%, #312c22 0%, #1d1b16 55%, #131210 100%)',
  golden: 'radial-gradient(circle at 50% 44%, #3c2b18 0%, #211912 55%, #14110e 100%)',
  studio: 'radial-gradient(circle at 50% 44%, #252930 0%, #17191d 55%, #101214 100%)',
};

export function Product3DViewerModal({
  item,
  onClose,
  onAddToCart,
}: Product3DViewerModalProps) {
  const [activeTab, setActiveTab] = useState<ViewerTab>('3d');
  const [explodeAmount, setExplodeAmount] = useState(0);
  const [lightingPreset, setLightingPreset] = useState<LightingPreset>('cafe');
  const [autoRotate, setAutoRotate] = useState(true);
  const [zoomSignal, setZoomSignal] = useState<{ seq: number; delta: number }>({ seq: 0, delta: 0 });
  const [resetSignal, setResetSignal] = useState(0);
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const [quantity, setQuantity] = useState(1);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});
  const [specialInstructions, setSpecialInstructions] = useState('');

  useEffect(() => {
    if (!item) return;
    setActiveTab('3d');
    setExplodeAmount(0);
    setLightingPreset('cafe');
    setAutoRotate(true);
    setQuantity(1);
    setSpecialInstructions('');
    const defaults: Record<string, string> = {};
    item.customizations?.forEach((group) => {
      if (group.options[0]) defaults[group.name] = group.options[0].label;
    });
    setSelectedOptions(defaults);
  }, [item]);

  if (!item) return null;

  let unitPrice = item.price;
  item.customizations?.forEach((group) => {
    const picked = selectedOptions[group.name];
    const opt = group.options.find((o) => o.label === picked);
    if (opt) unitPrice += opt.priceDelta;
  });
  unitPrice = Math.max(10, Math.round(unitPrice));
  const soldOut = !item.available || item.stock <= 0;

  const handleAdd = () => {
    const optKey = Object.entries(selectedOptions)
      .map(([k, v]) => `${k}:${v}`)
      .join('|');
    onAddToCart({
      cartKey: `${item.id}__${optKey}__${specialInstructions.trim()}`,
      menuItemId: item.id,
      name: item.name,
      basePrice: item.price,
      unitPrice,
      quantity,
      selectedOptions,
      specialInstructions: specialInstructions.trim(),
      imageUrl: item.imageUrl,
      category: item.category,
    });
    onClose();
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-6"
        role="dialog"
        aria-modal="true"
        aria-label={`${item.name} 3D Product Viewer`}
      >
        <motion.div
          initial={{ scale: 0.95, opacity: 0, y: 16 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.96, opacity: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full max-w-5xl max-h-[92vh] rounded-3xl overflow-hidden bg-[#151412] text-white border border-white/12 flex flex-col shadow-2xl"
        >
          {/* Top Studio Header Bar matching 00:55–01:25 in reference video */}
          <div className="px-5 sm:px-7 py-4 border-b border-white/10 bg-[#181714] flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-[11px] text-[#c9df8a] font-medium">
                {item.category}
                {item.customModelUrl ? ' · Custom GLB' : ''}
              </div>
              <div className="flex items-baseline gap-3">
                <h2 className="font-display text-xl sm:text-2xl font-semibold text-white truncate">
                  {item.name}
                </h2>
                <span className="font-mono-tabular text-base font-semibold text-[#c9df8a] shrink-0">
                  {formatINR(unitPrice)}
                </span>
              </div>
            </div>

            {/* Segmented Mode Tabs: 3D Model | Real Photo | Customize */}
            <div className="inline-flex items-center gap-1 p-1 rounded-full bg-white/8 border border-white/10">
              <button
                type="button"
                onClick={() => setActiveTab('3d')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  activeTab === '3d'
                    ? 'bg-white text-[#151412]'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                <Box className="w-3.5 h-3.5" />
                <span>3D Model</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('photo')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  activeTab === 'photo'
                    ? 'bg-white text-[#151412]'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Real Photo</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('customize')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  activeTab === 'customize'
                    ? 'bg-white text-[#151412]'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Customize</span>
              </button>
            </div>

            {/* Top-right Quick Add & Close */}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={soldOut}
                onClick={handleAdd}
                className="px-4 py-2 rounded-full text-xs font-semibold bg-[#c9df8a] text-[#171b13] hover:bg-[#d8eb9f] disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
              >
                {soldOut ? 'Sold Out' : `Add to Cart · ${formatINR(unitPrice * quantity)}`}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close 3D product viewer"
                className="w-9 h-9 rounded-full flex items-center justify-center bg-white/10 text-white hover:bg-white/20 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Main Studio Viewport */}
          <div className="relative flex-1 overflow-y-auto">
            {activeTab === '3d' && (
              <div
                className="relative h-[430px] sm:h-[510px] w-full overflow-hidden"
                style={{ background: STUDIO_BACKGROUNDS[lightingPreset] }}
              >
                {/* Warm Circular Floor Halo Spotlight */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute left-1/2 bottom-16 -translate-x-1/2 w-[340px] h-[110px] rounded-full blur-2xl opacity-45"
                  style={{
                    background:
                      lightingPreset === 'golden'
                        ? 'radial-gradient(circle, rgba(255,196,105,0.55) 0%, transparent 70%)'
                        : lightingPreset === 'studio'
                        ? 'radial-gradient(circle, rgba(210,225,255,0.45) 0%, transparent 70%)'
                        : 'radial-gradient(circle, rgba(201,223,138,0.42) 0%, transparent 70%)',
                  }}
                />

                <div className="absolute top-4 left-5 z-20 pointer-events-none text-xs text-white/75 flex items-center gap-1.5">
                  <RotateCw className="w-3.5 h-3.5 text-[#c9df8a]" />
                  <span>Drag 360° · Scroll to zoom</span>
                </div>

                <ThreeCanvasStage
                  modelType={item.modelType}
                  customModelUrl={item.customModelUrl}
                  isDark={true}
                  interactive={true}
                  withBeans={item.category.includes('Coffee')}
                  explodeAmount={explodeAmount}
                  lightingPreset={lightingPreset}
                  autoRotate={autoRotate}
                  zoomSignal={zoomSignal}
                  resetSignal={resetSignal}
                />

                {/* Bottom Studio Control Dock */}
                <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center w-[min(740px,94%)]">
                  <button
                    type="button"
                    onClick={() => setDockCollapsed((c) => !c)}
                    className="mb-1.5 px-3.5 py-1 rounded-full text-[11px] font-medium bg-[#1f1e1a]/95 text-[#c9df8a] border border-white/15 flex items-center gap-1 cursor-pointer"
                  >
                    {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    <span>{dockCollapsed ? 'Show Controls' : 'Hide Controls'}</span>
                  </button>

                  {!dockCollapsed && (
                    <div className="w-full px-4 py-3 rounded-2xl bg-[#1a1916]/95 backdrop-blur-md border border-white/14 flex flex-wrap items-center justify-between gap-3 text-xs">
                      {/* Layers Explode Slider */}
                      <div className="flex items-center gap-2.5 flex-1 min-w-[190px]">
                        <Layers className="w-4 h-4 text-[#c9df8a] shrink-0" />
                        <span className="text-white/80 whitespace-nowrap">Layers</span>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.01}
                          value={explodeAmount}
                          onChange={(e) => setExplodeAmount(Number(e.target.value))}
                          aria-label="Inspect 3D layer separation"
                          className="flex-1 accent-[#c9df8a] cursor-pointer"
                        />
                        <span className="font-mono-tabular w-9 text-right text-[#c9df8a]">
                          {Math.round(explodeAmount * 100)}%
                        </span>
                      </div>

                      {/* Lighting Presets: Cafe | Golden | Studio */}
                      <div className="flex items-center gap-1 p-1 rounded-full bg-white/8 border border-white/10">
                        <Sun className="w-3.5 h-3.5 text-[#c9df8a] ml-1.5 mr-1 shrink-0" />
                        {(['cafe', 'golden', 'studio'] as const).map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setLightingPreset(preset)}
                            className={`px-2.5 py-1 rounded-full capitalize text-[11px] font-medium transition-colors cursor-pointer ${
                              lightingPreset === preset
                                ? 'bg-[#c9df8a] text-[#171b13] font-semibold'
                                : 'text-white/75 hover:text-white'
                            }`}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>

                      {/* Spin | + | - | Reset */}
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setAutoRotate((r) => !r)}
                          className={`px-2.5 py-1.5 rounded-full text-[11px] font-medium border flex items-center gap-1 cursor-pointer ${
                            autoRotate
                              ? 'bg-white/15 border-white/30 text-white'
                              : 'border-white/12 text-white/65 hover:text-white'
                          }`}
                        >
                          <RotateCw className="w-3 h-3" />
                          <span>Spin</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setZoomSignal((z) => ({ seq: z.seq + 1, delta: -0.55 }))}
                          aria-label="Zoom in"
                          className="w-7 h-7 rounded-full border border-white/15 flex items-center justify-center hover:bg-white/10 cursor-pointer"
                        >
                          <ZoomIn className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setZoomSignal((z) => ({ seq: z.seq + 1, delta: 0.55 }))}
                          aria-label="Zoom out"
                          className="w-7 h-7 rounded-full border border-white/15 flex items-center justify-center hover:bg-white/10 cursor-pointer"
                        >
                          <ZoomOut className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setExplodeAmount(0);
                            setLightingPreset('cafe');
                            setResetSignal((r) => r + 1);
                          }}
                          className="px-2.5 py-1.5 rounded-full text-[11px] font-medium border border-white/15 hover:bg-white/10 flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Reset</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'photo' && (
              <div className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-8 items-center bg-[#181714] min-h-[430px]">
                <div className="md:col-span-7 aspect-[4/3] rounded-2xl overflow-hidden border border-white/12 bg-black">
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="md:col-span-5 space-y-5">
                  <div className="text-xs text-[#c9df8a] font-medium">
                    Pasticceria Photograph
                  </div>
                  <h3 className="font-display text-3xl font-semibold text-white">
                    {item.name}
                  </h3>
                  <p className="text-sm text-white/80 leading-relaxed">
                    {item.description}
                  </p>
                  <div className="space-y-2 text-xs text-white/75 pt-3 border-t border-white/12">
                    <div>
                      <span className="font-semibold text-white">Dietary: </span>
                      {item.dietary.join(' · ')}
                    </div>
                    <div>
                      <span className="font-semibold text-white">Allergens: </span>
                      {item.allergens.join(', ')}
                    </div>
                    {item.calories && (
                      <div>
                        <span className="font-semibold text-white">Energy: </span>
                        <span className="font-mono-tabular">{item.calories} kcal</span>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('customize')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold bg-white text-[#151412] hover:bg-[#f1f3e9] cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Customize Order</span>
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'customize' && (
              <div className="p-6 sm:p-8 bg-[#181714] min-h-[430px] max-w-3xl mx-auto space-y-6">
                <div className="space-y-2">
                  <h3 className="font-display text-2xl font-semibold text-white">
                    Tailor Your {item.name}
                  </h3>
                  <p className="text-sm text-white/75">{item.description}</p>
                </div>

                {item.customizations && item.customizations.length > 0 && (
                  <div className="space-y-5">
                    {item.customizations.map((group) => (
                      <div key={group.name} className="space-y-2.5">
                        <div className="text-xs font-semibold text-[#c9df8a]">
                          {group.name}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {group.options.map((opt) => {
                            const active = selectedOptions[group.name] === opt.label;
                            return (
                              <button
                                key={opt.label}
                                type="button"
                                onClick={() =>
                                  setSelectedOptions((prev) => ({ ...prev, [group.name]: opt.label }))
                                }
                                className={`px-4 py-2 rounded-full text-xs border transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-[#c9df8a] text-[#171b13] border-transparent font-semibold'
                                    : 'border-white/20 text-white/80 hover:border-white/50'
                                }`}
                              >
                                {opt.label}
                                {opt.priceDelta !== 0 &&
                                  ` (${opt.priceDelta > 0 ? '+' : '-'}${formatINR(Math.abs(opt.priceDelta))})`}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-[#c9df8a] mb-2">
                    Special Instructions
                  </label>
                  <input
                    type="text"
                    value={specialInstructions}
                    onChange={(e) => setSpecialInstructions(e.target.value)}
                    placeholder="Extra espresso shot, less sweet, allergy note..."
                    className="w-full px-4 py-3 rounded-xl text-sm bg-white/8 border border-white/15 text-white placeholder:text-white/45 focus:outline-none focus:border-[#c9df8a]"
                  />
                </div>

                <div className="pt-4 border-t border-white/12 flex flex-wrap items-center gap-4">
                  <div className="flex items-center rounded-full border border-white/20 bg-white/5">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      aria-label="Decrease quantity"
                      className="w-10 h-11 flex items-center justify-center text-white hover:text-[#c9df8a] cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="font-mono-tabular w-10 text-center text-sm font-semibold">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.min(item.stock, q + 1))}
                      aria-label="Increase quantity"
                      className="w-10 h-11 flex items-center justify-center text-white hover:text-[#c9df8a] cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={soldOut}
                    onClick={handleAdd}
                    className="flex-1 py-3.5 px-6 rounded-full text-xs font-semibold bg-[#c9df8a] text-[#171b13] hover:bg-[#d8eb9f] disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {soldOut ? 'Sold Out' : `Add to Cart · ${formatINR(unitPrice * quantity)}`}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Crafted-With Strip matching 00:55 in reference video */}
          <div className="px-5 sm:px-7 py-3 bg-[#11100e] border-t border-white/10 text-xs text-white/70 flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="font-semibold text-[#c9df8a]">Crafted with: </span>
              <span>{item.ingredients.join(' · ')}</span>
            </div>
            <div className="text-white/55">
              {item.dietary.slice(0, 2).join(' · ')}
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
