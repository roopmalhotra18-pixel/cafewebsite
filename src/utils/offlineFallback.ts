import type {
  CartItem,
  Coupon,
  FulfillmentType,
  MenuItem,
  OrderRecord,
  TableReservation,
} from '../types/cafetina';
import { formatINR } from './currency';

const ORDERS_KEY = 'cafetina_local_orders_v1';
const RESERVATIONS_KEY = 'cafetina_local_reservations_v1';

export function readLocalOrders(): OrderRecord[] {
  try {
    const raw = window.localStorage.getItem(ORDERS_KEY);
    return raw ? (JSON.parse(raw) as OrderRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalOrder(order: OrderRecord): void {
  try {
    const existing = readLocalOrders().filter((o) => o.id !== order.id);
    window.localStorage.setItem(ORDERS_KEY, JSON.stringify([order, ...existing].slice(0, 20)));
  } catch {
    // Ignore storage errors
  }
}

export function findLocalOrder(orderId: string, verification: string): OrderRecord | null {
  const cleanId = orderId.trim().toUpperCase();
  const cleanVer = verification.trim();
  const match = readLocalOrders().find(
    (o) => o.id === cleanId && (o.phoneLast4 === cleanVer || o.verificationCode === cleanVer)
  );
  return match || null;
}

export function createLocalOrder(params: {
  customerName: string;
  phone: string;
  fulfillmentType: FulfillmentType;
  tableNumber?: string;
  pickupTime?: string;
  deliveryAddress?: string;
  appliedCoupon: Coupon | null;
  cart: CartItem[];
}): OrderRecord {
  const digits = params.phone.replace(/\D/g, '');
  const subtotal = Math.round(params.cart.reduce((s, i) => s + i.unitPrice * i.quantity, 0));
  let discount = 0;
  if (params.appliedCoupon && subtotal >= params.appliedCoupon.minOrder) {
    discount =
      params.appliedCoupon.type === 'percent'
        ? Math.round((subtotal * params.appliedCoupon.value) / 100)
        : Math.round(Math.min(subtotal, params.appliedCoupon.value));
  }
  const afterDiscount = Math.max(0, subtotal - discount);
  const tax = Math.round(afterDiscount * 0.05);
  const deliveryFee = params.fulfillmentType === 'delivery' && afterDiscount < 1500 && afterDiscount > 0 ? 60 : 0;
  const total = Math.round(afterDiscount + tax + deliveryFee);

  const id = `CAF-${Math.floor(100000 + Math.random() * 900000)}`;
  const verificationCode = String(Math.floor(1000 + Math.random() * 9000));
  const now = new Date().toISOString();

  const order: OrderRecord = {
    id,
    customerName: params.customerName.trim(),
    phone: digits,
    phoneLast4: digits.slice(-4),
    verificationCode,
    fulfillmentType: params.fulfillmentType,
    tableNumber: params.fulfillmentType === 'dine-in' ? params.tableNumber : undefined,
    pickupTime: params.fulfillmentType === 'pickup' ? params.pickupTime : undefined,
    deliveryAddress: params.fulfillmentType === 'delivery' ? params.deliveryAddress : undefined,
    items: params.cart.map((c) => ({
      menuItemId: c.menuItemId,
      name: c.name,
      quantity: c.quantity,
      unitPrice: c.unitPrice,
      selectedOptions: c.selectedOptions,
      specialInstructions: c.specialInstructions,
    })),
    subtotal,
    discount,
    couponCode: params.appliedCoupon?.code,
    tax,
    deliveryFee,
    total,
    stage: 'Order Confirmed',
    estimatedMinutes: params.fulfillmentType === 'delivery' ? 32 : 16,
    paymentStatus: 'paid_sandbox',
    paymentId: `local_${Date.now()}`,
    createdAt: now,
    updatedAt: now,
  };

  saveLocalOrder(order);
  return order;
}

export function createLocalReservation(params: {
  guestName: string;
  phone: string;
  guests: number;
  zone: TableReservation['zone'];
  date: string;
  timeSlot: string;
  notes?: string;
}): TableReservation {
  const reservation: TableReservation = {
    id: `RES-${Math.floor(1000 + Math.random() * 9000)}`,
    guestName: params.guestName.trim(),
    phone: params.phone.replace(/\D/g, ''),
    guests: params.guests,
    zone: params.zone,
    date: params.date,
    timeSlot: params.timeSlot,
    notes: params.notes?.trim() || '',
    status: 'Confirmed',
    createdAt: new Date().toISOString(),
  };
  try {
    const raw = window.localStorage.getItem(RESERVATIONS_KEY);
    const list = raw ? (JSON.parse(raw) as TableReservation[]) : [];
    window.localStorage.setItem(RESERVATIONS_KEY, JSON.stringify([reservation, ...list].slice(0, 20)));
  } catch {
    // Ignore storage errors
  }
  return reservation;
}

export function buildMenuAssistantFallback(
  query: string,
  menu: MenuItem[],
  noticePrefix: string,
  sheetContext?: string
): { reply: string; mentionedItemIds: string[] } {
  const q = query.trim().toLowerCase();

  if (sheetContext) {
    const words = q.split(/\s+/).filter((w) => w.length > 2);
    const sheetLines = sheetContext
      .split('\n')
      .slice(1)
      .filter((line) => words.some((w) => line.toLowerCase().includes(w)));
    if (sheetLines.length > 0 && (q.includes('sheet') || words.length > 0)) {
      const sheetSnippet = sheetLines.slice(0, 4).join('\n');
      const matchedMenuIds = menu
        .filter((m) => sheetSnippet.toLowerCase().includes(m.name.toLowerCase()))
        .slice(0, 3)
        .map((m) => m.id);
      if (q.includes('sheet') || matchedMenuIds.length === 0) {
        return {
          reply: `${noticePrefix}\n\nFrom your connected Google Sheet:\n${sheetSnippet}`,
          mentionedItemIds: matchedMenuIds,
        };
      }
    }
  }

  // Order lookup pattern (CAF-123456 + 4 digits)
  const idMatch = q.match(/caf-\d{4,8}/i);
  const codeMatch = q.match(/\b\d{4}\b/);
  if (idMatch) {
    if (!codeMatch) {
      return {
        reply: `${noticePrefix}\n\nTo inspect order ${idMatch[0].toUpperCase()}, please include your 4-digit verification code or the last 4 digits of your phone number.`,
        mentionedItemIds: [],
      };
    }
    const found = findLocalOrder(idMatch[0], codeMatch[0]);
    if (found) {
      return {
        reply: `${noticePrefix}\n\nOrder ${found.id} is currently **${found.stage}** (Est. ${found.estimatedMinutes} mins) · Total ${formatINR(found.total)}.`,
        mentionedItemIds: [],
      };
    }
  }

  if (q.includes('track') || q.includes('order status')) {
    return {
      reply: `${noticePrefix}\n\nTo check your live order status, share your Order ID (e.g. CAF-123456) and your 4-digit verification code, or use the Live Pasticceria Tracker section below.`,
      mentionedItemIds: [],
    };
  }

  if (q.includes('vegan') || q.includes('gluten') || q.includes('vegetarian') || q.includes('diet')) {
    const target = q.includes('vegan')
      ? 'vegan'
      : q.includes('gluten')
        ? 'gluten-free'
        : 'vegetarian';
    const matches = menu
      .filter((m) => m.available && m.dietary.some((d) => d.toLowerCase().includes(target)))
      .slice(0, 3);
    if (matches.length > 0) {
      const list = matches.map((m) => `• ${m.name} (${formatINR(m.price)})`).join('\n');
      return {
        reply: `${noticePrefix}\n\nOur ${target} selections include:\n${list}\n\nTap any item below to inspect it in 3D.`,
        mentionedItemIds: matches.map((m) => m.id),
      };
    }
  }

  if (q.includes('coupon') || q.includes('promo') || q.includes('discount') || q.includes('offer')) {
    return {
      reply: `${noticePrefix}\n\nYou can apply promo code **OLIVA15** for 15% off orders of ₹800+, or **DOLCE150** for ₹150 off orders of ₹1,200+ inside your Order Bag.`,
      mentionedItemIds: [],
    };
  }

  if (q.includes('hour') || q.includes('open') || q.includes('where') || q.includes('locat')) {
    return {
      reply: `${noticePrefix}\n\nCAFETINA serves daily from 08:00 AM – 11:30 PM. Scroll to the Visit section for street directions and table reservations.`,
      mentionedItemIds: [],
    };
  }

  // Keyword matching across live menu
  const words = q.split(/\s+/).filter((w) => w.length > 2);
  const scored = menu
    .filter((m) => m.available && m.stock > 0)
    .map((m) => {
      const hay = `${m.name} ${m.category} ${m.description} ${m.ingredients.join(' ')} ${m.dietary.join(' ')}`.toLowerCase();
      let score = 0;
      for (const w of words) {
        if (hay.includes(w)) score += 2;
      }
      if (m.featured) score += 1;
      return { item: m, score };
    })
    .sort((a, b) => b.score - a.score);

  const top = (scored[0]?.score > 1 ? scored.slice(0, 3) : scored.filter((s) => s.item.featured).slice(0, 3)).map(
    (s) => s.item
  );

  const list = top.map((m) => `• ${m.name} (${m.category}) — ${formatINR(m.price)}`).join('\n');
  return {
    reply: `${noticePrefix}\n\nHere are our fresh Italian recommendations from today's counter:\n${list}\n\nClick any dish below to view it in 360° 3D and add it to your bag.`,
    mentionedItemIds: top.map((m) => m.id),
  };
}
