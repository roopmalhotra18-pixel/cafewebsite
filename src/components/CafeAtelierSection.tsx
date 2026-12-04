import { useMemo, useState } from 'react';
import { Calendar, Check, Gift, Plus, Sparkles, UtensilsCrossed } from 'lucide-react';
import type { CartItem, MenuItem, TableReservation } from '../types/cafetina';
import { formatINR } from '../utils/currency';
import { tryAppendReservationToConnectedSheet } from '../utils/googleSheetsSync';
import { createLocalReservation } from '../utils/offlineFallback';
import { notifyZapierReservationSubmitted } from '../utils/zapierWebhook';

interface CafeAtelierSectionProps {
  menu: MenuItem[];
  onAddTastingBox: (item: CartItem) => void;
}

const BENTO_GALLERY = [
  {
    id: 'salon',
    title: 'Il Salone Principale',
    subtitle: 'Carrara marble tables & sunlit Milanese windows',
    imageUrl: '/src/assets/images/cafetina_interior_salon_1796292663032.jpg',
    spanClass: 'lg:col-span-7 lg:row-span-2 min-h-[340px]',
  },
  {
    id: 'cucina',
    title: 'Il Forno Aperto',
    subtitle: 'Brass hearth oven & sourdough craft',
    imageUrl: '/src/assets/images/cafetina_cucina_kitchen_1796292996428.jpg',
    spanClass: 'lg:col-span-5 min-h-[200px]',
  },
  {
    id: 'barista',
    title: 'Il Banco Espresso',
    subtitle: 'Nine-bar velvety crema extraction',
    imageUrl: '/src/assets/images/cafetina_barista_pour_1796292664900.jpg',
    spanClass: 'lg:col-span-2 min-h-[200px]',
  },
  {
    id: 'evening-bar',
    title: 'La Sera al Bar',
    subtitle: 'Warm brass evening counter',
    imageUrl: '/src/assets/images/cafetina_evening_bar_1796292993920.jpg',
    spanClass: 'lg:col-span-3 min-h-[200px]',
  },
];

const SEATING_ZONES: TableReservation['zone'][] = [
  'Marble Salon',
  'Olive Courtyard Terrace',
  'Espresso Counter',
];

const TIME_SLOTS = [
  '10:00 AM · Morning Espresso',
  '01:30 PM · Lunch & Cucina',
  '04:30 PM · Pasticceria Hour',
  '08:00 PM · Evening Dolce',
];

const BOX_DISCOUNT_INR = 150;

export function CafeAtelierSection({ menu, onAddTastingBox }: CafeAtelierSectionProps) {
  const [experienceTab, setExperienceTab] = useState<'box' | 'reserve'>('box');

  const boxEligibleItems = useMemo(() => {
    const dessertsFirst = menu.filter((m) =>
      ['Desserts', 'Cakes', 'Ice Cream', 'Hot Coffee', 'Signature Drinks'].includes(m.category)
    );
    return dessertsFirst.length >= 3 ? dessertsFirst : menu;
  }, [menu]);

  const [selectedIds, setSelectedIds] = useState<string[]>([
    'tiramisu-classico-mascarpone',
    'torta-cioccolato-fondente',
    'bronte-pistachio-affogato',
  ]);
  const [boxGiftNote, setBoxGiftNote] = useState('');

  const resolvedSelection = useMemo(() => {
    if (boxEligibleItems.length === 0) return [];
    return selectedIds
      .map((id, idx) => boxEligibleItems.find((m) => m.id === id) || boxEligibleItems[idx % boxEligibleItems.length])
      .slice(0, 3);
  }, [boxEligibleItems, selectedIds]);

  const rawBoxTotal = resolvedSelection.reduce((sum, item) => sum + item.price, 0);
  const finalBoxPrice = Math.max(450, rawBoxTotal - BOX_DISCOUNT_INR);

  const [guestName, setGuestName] = useState('');
  const [phone, setPhone] = useState('');
  const [guests, setGuests] = useState(2);
  const [zone, setZone] = useState<TableReservation['zone']>('Olive Courtyard Terrace');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [timeSlot, setTimeSlot] = useState(TIME_SLOTS[2]);
  const [notes, setNotes] = useState('');
  const [bookingLoading, setBookingLoading] = useState(false);
  const [bookingError, setBookingError] = useState('');
  const [confirmedReservation, setConfirmedReservation] = useState<TableReservation | null>(null);

  const handleToggleBoxSlot = (itemId: string) => {
    setSelectedIds((prev) => {
      const updated = [...prev];
      if (updated.length < 3) {
        return [...updated, itemId];
      }
      return [updated[1], updated[2], itemId];
    });
  };

  const handleAddBoxToCart = () => {
    if (resolvedSelection.length < 3) return;
    const names = resolvedSelection.map((m) => m.name);
    const ids = resolvedSelection.map((m) => m.id);
    const noteClean = boxGiftNote.trim();
    const cartKey = `dolce-tasting-box::${ids.join('+')}::${noteClean}`;

    onAddTastingBox({
      cartKey,
      menuItemId: 'dolce-tasting-box',
      name: 'La Scatola Dolce (3-Piece Pasticceria Flight)',
      basePrice: finalBoxPrice,
      unitPrice: finalBoxPrice,
      quantity: 1,
      selectedOptions: {
        Selection: names.join(' · '),
        Items: ids.join(','),
      },
      specialInstructions: noteClean ? `Gift Note: ${noteClean}` : 'Wrapped in Olive Ribbon Box',
      imageUrl: '/src/assets/images/cafetina_pastry_vitrine_1796292663647.jpg',
      category: 'Desserts',
    });
    setBoxGiftNote('');
  };

  const handleReserveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBookingError('');
    if (guestName.trim().length < 2) {
      setBookingError('Please enter guest full name.');
      return;
    }
    if (phone.replace(/\D/g, '').length < 6) {
      setBookingError('Please enter a valid contact phone number.');
      return;
    }

    const completeLocalReservation = () => {
      const localRes = createLocalReservation({
        guestName,
        phone,
        guests,
        zone,
        date,
        timeSlot,
        notes,
      });
      setConfirmedReservation(localRes);
      void tryAppendReservationToConnectedSheet(localRes);
      notifyZapierReservationSubmitted(localRes);
      setGuestName('');
      setPhone('');
      setNotes('');
    };

    setBookingLoading(true);
    try {
      const res = await fetch('/api/reservations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guestName,
          phone,
          guests,
          zone,
          date,
          timeSlot,
          notes,
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json') || res.status === 404 || res.status >= 500) {
        completeLocalReservation();
        return;
      }
      const json = await res.json();
      if (!res.ok) {
        setBookingError(json.error || 'Could not confirm your table reservation.');
        return;
      }
      const confirmed = json.reservation as TableReservation;
      setConfirmedReservation(confirmed);
      void tryAppendReservationToConnectedSheet(confirmed);
      notifyZapierReservationSubmitted(confirmed);
      setGuestName('');
      setPhone('');
      setNotes('');
    } catch {
      completeLocalReservation();
    } finally {
      setBookingLoading(false);
    }
  };

  return (
    <section
      id="atelier"
      className="py-20 md:py-28 bg-white dark:bg-[#161913] border-t border-[#465a24]/10 dark:border-[#9cb36b]/15"
    >
      <div className="max-w-6xl mx-auto px-6 md:px-10 space-y-20">
        {/* PART 1: CAFÉ BENTO PHOTO COLLAGE (MATCHING 01:26–01:36 IN VIDEO) */}
        <div className="space-y-10">
          <div className="text-center max-w-2xl mx-auto space-y-3">
            <div className="text-xs font-medium tracking-[0.14em] text-[#465a24] dark:text-[#9cb36b]">
              Atmosphere &amp; Craft
            </div>
            <h2
              className="font-display text-3xl sm:text-5xl font-semibold text-[#1f2419] dark:text-[#f7f8f3]"
              style={{ textWrap: 'balance' }}
            >
              Inside the CAFETINA Café
            </h2>
            <p className="text-sm sm:text-base text-[#4a5343] dark:text-[#c5cbbd]">
              Sun-washed olive wainscoting, warm Carrara marble tables, nine-bar Milanese espresso craft, and our open sourdough oven.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-5">
            {BENTO_GALLERY.map((card) => (
              <div
                key={card.id}
                className={`${card.spanClass} group relative rounded-2xl overflow-hidden bg-[#f3f1e8] dark:bg-[#1f241b] border border-[#465a24]/12 dark:border-[#9cb36b]/18 shadow-sm`}
              >
                <img
                  src={card.imageUrl}
                  alt={`${card.title} — ${card.subtitle}`}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent flex flex-col justify-end p-5">
                  <div className="font-display text-xl sm:text-2xl font-semibold text-white">
                    {card.title}
                  </div>
                  <div className="text-xs text-white/80 mt-0.5">{card.subtitle}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* PART 2: DOLCE TASTING BOX & LIVE TABLE RESERVATION */}
        <div className="rounded-3xl bg-[#faf8f3] dark:bg-[#191d16] border border-[#465a24]/14 dark:border-[#9cb36b]/20 p-6 sm:p-10 space-y-8 shadow-sm">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-[#465a24]/12 dark:border-[#9cb36b]/15">
            <div>
              <div className="text-xs font-medium tracking-[0.14em] text-[#465a24] dark:text-[#9cb36b] mb-1.5">
                Experiences &amp; Hospitality
              </div>
              <h3 className="font-display text-2xl sm:text-4xl font-semibold text-[#1f2419] dark:text-[#f7f8f3]">
                {experienceTab === 'box'
                  ? 'Curate Your 3-Piece Dolce Tasting Box'
                  : 'Reserve a Marble Table'}
              </h3>
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-full bg-white dark:bg-[#121510] border border-[#465a24]/15 dark:border-[#9cb36b]/20 self-start">
              <button
                type="button"
                onClick={() => setExperienceTab('box')}
                className={`px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                  experienceTab === 'box'
                    ? 'bg-[#1f2419] dark:bg-[#9cb36b] text-white dark:text-[#121510]'
                    : 'text-[#4a5343] dark:text-[#c5cbbd] hover:text-[#1f2419] dark:hover:text-[#f7f8f3]'
                }`}
              >
                <Gift className="w-3.5 h-3.5" />
                <span>Dolce Tasting Box</span>
              </button>
              <button
                type="button"
                onClick={() => setExperienceTab('reserve')}
                className={`px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                  experienceTab === 'reserve'
                    ? 'bg-[#1f2419] dark:bg-[#9cb36b] text-white dark:text-[#121510]'
                    : 'text-[#4a5343] dark:text-[#c5cbbd] hover:text-[#1f2419] dark:hover:text-[#f7f8f3]'
                }`}
              >
                <UtensilsCrossed className="w-3.5 h-3.5" />
                <span>Reserve a Table</span>
              </button>
            </div>
          </div>

          {experienceTab === 'box' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-7 space-y-4">
                <div className="text-xs text-[#6f7866] dark:text-[#939b8a]">
                  Tap any creation below to add it to your 3-slot olive gift box. Save{' '}
                  <span className="font-mono-tabular font-semibold text-[#465a24] dark:text-[#9cb36b]">
                    {formatINR(BOX_DISCOUNT_INR)}
                  </span>{' '}
                  automatically.
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {boxEligibleItems.slice(0, 6).map((item) => {
                    const countInBox = resolvedSelection.filter((s) => s.id === item.id).length;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleToggleBoxSlot(item.id)}
                        className={`p-3.5 rounded-2xl text-left border flex items-center gap-3.5 transition-colors cursor-pointer ${
                          countInBox > 0
                            ? 'bg-white dark:bg-[#20251c] border-[#465a24] dark:border-[#9cb36b] shadow-xs'
                            : 'bg-white/80 dark:bg-[#161913] border-[#465a24]/14 dark:border-[#9cb36b]/18 hover:border-[#465a24]/45'
                        }`}
                      >
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          decoding="async"
                          className="w-14 h-14 rounded-xl object-cover shrink-0 bg-[#eef1e6]"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-[#1f2419] dark:text-[#f7f8f3] truncate">
                            {item.name}
                          </div>
                          <div className="text-xs text-[#6f7866] dark:text-[#939b8a]">
                            {item.category} ·{' '}
                            <span className="font-mono-tabular">{formatINR(item.price)}</span>
                          </div>
                        </div>
                        <span className="text-xs font-mono-tabular font-semibold text-[#465a24] dark:text-[#9cb36b] shrink-0">
                          {countInBox > 0 ? `×${countInBox}` : '+ Pick'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#121510] border border-[#465a24]/15 dark:border-[#9cb36b]/20 p-6 space-y-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#465a24] dark:text-[#9cb36b]">
                    Your 3-Piece Olive Ribbon Box
                  </span>
                  <span className="text-xs font-mono-tabular text-[#6f7866] dark:text-[#939b8a]">
                    3 / 3 Selected
                  </span>
                </div>

                <div className="space-y-2.5">
                  {resolvedSelection.map((item, idx) => (
                    <div
                      key={`${item.id}-${idx}`}
                      className="flex items-center justify-between gap-3 py-2 border-b border-[#465a24]/12 dark:border-[#9cb36b]/15 text-sm"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono-tabular text-xs text-[#6f7866] dark:text-[#939b8a]">
                          0{idx + 1}.
                        </span>
                        <span className="truncate font-medium text-[#1f2419] dark:text-[#f7f8f3]">
                          {item.name}
                        </span>
                      </div>
                      <span className="font-mono-tabular text-xs text-[#4a5343] dark:text-[#c5cbbd] shrink-0">
                        {formatINR(item.price)}
                      </span>
                    </div>
                  ))}
                </div>

                <input
                  type="text"
                  value={boxGiftNote}
                  onChange={(e) => setBoxGiftNote(e.target.value)}
                  placeholder="Optional handwritten Italian gift card message..."
                  className="w-full px-4 py-2.5 rounded-xl text-sm bg-[#faf8f3] dark:bg-[#191d16] border border-[#465a24]/20 dark:border-[#9cb36b]/25 focus:outline-none focus:border-[#465a24]"
                />

                <div className="space-y-1.5 text-sm pt-1">
                  <div className="flex justify-between text-xs text-[#6f7866] dark:text-[#939b8a]">
                    <span>Individual Value</span>
                    <span className="font-mono-tabular line-through">{formatINR(rawBoxTotal)}</span>
                  </div>
                  <div className="flex justify-between text-xs text-[#465a24] dark:text-[#9cb36b]">
                    <span>Tasting Box Privilege</span>
                    <span className="font-mono-tabular">-{formatINR(BOX_DISCOUNT_INR)}</span>
                  </div>
                  <div className="flex justify-between items-baseline pt-2 border-t border-[#465a24]/15">
                    <span className="font-semibold">Box Total</span>
                    <span className="font-display text-2xl font-semibold text-[#465a24] dark:text-[#9cb36b] font-mono-tabular">
                      {formatINR(finalBoxPrice)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleAddBoxToCart}
                  disabled={resolvedSelection.length < 3}
                  className="w-full py-3.5 rounded-full text-xs font-semibold bg-[#1f2419] dark:bg-[#9cb36b] text-white dark:text-[#121510] hover:bg-[#465a24] dark:hover:bg-[#b4ca83] disabled:opacity-40 flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Tasting Box · {formatINR(finalBoxPrice)}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <form onSubmit={handleReserveSubmit} className="lg:col-span-7 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-[#4a5343] dark:text-[#c5cbbd] mb-1.5">
                      Guest Full Name
                    </label>
                    <input
                      required
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="e.g. Ananya Sharma"
                      className="w-full px-4 py-2.5 rounded-xl text-sm bg-white dark:bg-[#121510] border border-[#465a24]/20 dark:border-[#9cb36b]/25"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#4a5343] dark:text-[#c5cbbd] mb-1.5">
                      Mobile Number
                    </label>
                    <input
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98XXX XXXXX"
                      className="w-full px-4 py-2.5 rounded-xl text-sm bg-white dark:bg-[#121510] border border-[#465a24]/20 dark:border-[#9cb36b]/25"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs text-[#4a5343] dark:text-[#c5cbbd] mb-1.5">
                      Preferred Zone
                    </label>
                    <select
                      value={zone}
                      onChange={(e) => setZone(e.target.value as TableReservation['zone'])}
                      className="w-full px-3.5 py-2.5 rounded-xl text-sm bg-white dark:bg-[#121510] border border-[#465a24]/20 dark:border-[#9cb36b]/25"
                    >
                      {SEATING_ZONES.map((z) => (
                        <option key={z} value={z}>
                          {z}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-[#4a5343] dark:text-[#c5cbbd] mb-1.5">
                      Date
                    </label>
                    <input
                      type="date"
                      required
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl text-sm font-mono-tabular bg-white dark:bg-[#121510] border border-[#465a24]/20 dark:border-[#9cb36b]/25"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#4a5343] dark:text-[#c5cbbd] mb-1.5">
                      Guests
                    </label>
                    <select
                      value={guests}
                      onChange={(e) => setGuests(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 rounded-xl text-sm font-mono-tabular bg-white dark:bg-[#121510] border border-[#465a24]/20 dark:border-[#9cb36b]/25"
                    >
                      {[1, 2, 3, 4, 5, 6].map((n) => (
                        <option key={n} value={n}>
                          {n} {n === 1 ? 'Guest' : 'Guests'}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-[#4a5343] dark:text-[#c5cbbd] mb-1.5">
                    Seating Time
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {TIME_SLOTS.map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => setTimeSlot(slot)}
                        className={`px-3 py-2 rounded-full text-xs border transition-colors cursor-pointer text-center ${
                          timeSlot === slot
                            ? 'bg-[#1f2419] dark:bg-[#9cb36b] text-white dark:text-[#121510] border-transparent font-semibold'
                            : 'bg-white dark:bg-[#121510] border-[#465a24]/18 dark:border-[#9cb36b]/22 text-[#4a5343] dark:text-[#c5cbbd]'
                        }`}
                      >
                        {slot.split(' · ')[0]}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-[#4a5343] dark:text-[#c5cbbd] mb-1.5">
                    Special Request (Optional)
                  </label>
                  <input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Window booth, tiramisu celebration candle, high chair..."
                    className="w-full px-4 py-2.5 rounded-xl text-sm bg-white dark:bg-[#121510] border border-[#465a24]/20 dark:border-[#9cb36b]/25"
                  />
                </div>

                {bookingError && (
                  <p className="text-xs text-red-600 dark:text-red-400">{bookingError}</p>
                )}

                <button
                  type="submit"
                  disabled={bookingLoading}
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full text-xs font-semibold bg-[#1f2419] dark:bg-[#9cb36b] text-white dark:text-[#121510] hover:bg-[#465a24] dark:hover:bg-[#b4ca83] disabled:opacity-45 cursor-pointer transition-colors"
                >
                  <Calendar className="w-4 h-4" />
                  <span>{bookingLoading ? 'Confirming Table...' : 'Confirm Table Reservation'}</span>
                </button>
              </form>

              <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#121510] border border-[#465a24]/15 dark:border-[#9cb36b]/20 p-6 space-y-4">
                {confirmedReservation ? (
                  <div className="space-y-4">
                    <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#465a24] dark:text-[#9cb36b]">
                      <Check className="w-4 h-4" />
                      <span>Table Confirmed</span>
                    </div>
                    <div className="font-display text-2xl font-semibold text-[#1f2419] dark:text-[#f7f8f3]">
                      {confirmedReservation.zone}
                    </div>
                    <div className="text-sm text-[#4a5343] dark:text-[#c5cbbd] space-y-1">
                      <div>
                        Reference:{' '}
                        <span className="font-mono-tabular font-semibold text-[#1f2419] dark:text-[#f7f8f3]">
                          {confirmedReservation.id}
                        </span>
                      </div>
                      <div>
                        Guest: {confirmedReservation.guestName} ({confirmedReservation.guests}{' '}
                        {confirmedReservation.guests === 1 ? 'Guest' : 'Guests'})
                      </div>
                      <div>
                        When: <span className="font-mono-tabular">{confirmedReservation.date}</span> ·{' '}
                        {confirmedReservation.timeSlot}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfirmedReservation(null)}
                      className="text-xs underline underline-offset-4 text-[#465a24] dark:text-[#9cb36b] cursor-pointer"
                    >
                      Book another table
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="aspect-[4/3] rounded-xl overflow-hidden border border-[#465a24]/15">
                      <img
                        src={
                          zone === 'Olive Courtyard Terrace'
                            ? '/src/assets/images/cafetina_evening_bar_1796292993920.jpg'
                            : zone === 'Espresso Counter'
                            ? '/src/assets/images/cafetina_barista_pour_1796292664900.jpg'
                            : '/src/assets/images/cafetina_interior_salon_1796292663032.jpg'
                        }
                        alt={zone}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#465a24] dark:text-[#9cb36b]">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Preview: {zone}</span>
                    </div>
                    <p className="text-xs leading-relaxed text-[#4a5343] dark:text-[#c5cbbd]">
                      Walk-ins are always welcome at Il Banco Espresso. Reservations hold your marble table for 15 minutes and include complimentary lemon-olive amuse-bouche upon arrival.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
