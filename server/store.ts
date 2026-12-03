import fs from 'fs';
import path from 'path';
import type {
  CafeLocationConfig,
  ChatbotConfig,
  Coupon,
  MenuItem,
  OrderRecord,
  SectionThemeConfig,
  TableReservation,
} from '../src/types/cafetina.ts';

import { DEFAULT_COUPONS, INITIAL_MENU } from '../src/data/defaultCatalog.ts';

export interface AdminAuthRecord {
  passcodeHash: string;
  salt: string;
  claimedAt: string;
}

export interface StoreSchema {
  version?: number;
  menu: MenuItem[];
  orders: OrderRecord[];
  reservations: TableReservation[];
  coupons: Coupon[];
  location: CafeLocationConfig;
  sectionThemes: SectionThemeConfig;
  chatbotConfig: ChatbotConfig;
  adminAuth: AdminAuthRecord | null;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'cafetina-store.json');
const CURRENT_STORE_VERSION = 2;

const DEFAULT_STORE: StoreSchema = {
  version: CURRENT_STORE_VERSION,
  menu: INITIAL_MENU,
  orders: [],
  coupons: DEFAULT_COUPONS,
  location: {
    configured: false,
    name: 'CAFETINA Pasticceria & Caffè',
    address: '',
    lat: null,
    lng: null,
    phone: '',
    openingHours: '08:00 AM – 11:30 PM Daily',
    placeId: '',
    notes: 'Configure the official café coordinates and street address in the Owner Console.',
  },
  sectionThemes: {
    heroGlow: '#556b2f',
    coffeeWorldBg: '#f6f7f2',
    dessertWorldBg: '#ffffff',
    foodWorldBg: '#f2f4ec',
    signatureWorldBg: '#fafbf7',
    particleDensity: 'balanced',
  },
  chatbotConfig: {
    name: 'CAFIE',
    greeting:
      'Benvenuti to CAFETINA. I am CAFIE, your Italian pasticceria concierge. Ask about today’s tiramisu, gelato affogato, dietary options, or track your order.',
    storeNotes:
      'Every pastry, tiramisu, and gelato batch is crafted fresh each morning using Piedmont hazelnuts, Bronte pistachios, and pure Lombard mascarpone.',
    suggestions: [
      'Recommend your signature Italian desserts',
      'What vegetarian or vegan options do you serve?',
      'Track my order status',
      'Where is CAFETINA located & opening hours?',
    ],
  },
  reservations: [],
  adminAuth: null,
};

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadStore(): StoreSchema {
  ensureDataDir();
  if (!fs.existsSync(STORE_PATH)) {
    saveStore(DEFAULT_STORE);
    return structuredClone(DEFAULT_STORE);
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StoreSchema>;
    // Upgrade legacy v1 USD/black-gold seed automatically while preserving adminAuth, location, and orders
    if (parsed.version !== CURRENT_STORE_VERSION) {
      const upgraded: StoreSchema = {
        version: CURRENT_STORE_VERSION,
        menu: structuredClone(DEFAULT_STORE.menu),
        orders: Array.isArray(parsed.orders) ? parsed.orders : [],
        reservations: Array.isArray(parsed.reservations) ? parsed.reservations : [],
        coupons: structuredClone(DEFAULT_STORE.coupons),
        location: parsed.location
          ? { ...DEFAULT_STORE.location, ...parsed.location }
          : structuredClone(DEFAULT_STORE.location),
        sectionThemes: structuredClone(DEFAULT_STORE.sectionThemes),
        chatbotConfig: structuredClone(DEFAULT_STORE.chatbotConfig),
        adminAuth: parsed.adminAuth ?? null,
      };
      saveStore(upgraded);
      return upgraded;
    }

    return {
      version: CURRENT_STORE_VERSION,
      menu:
        Array.isArray(parsed.menu) && parsed.menu.length > 0
          ? parsed.menu
          : structuredClone(DEFAULT_STORE.menu),
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      reservations: Array.isArray(parsed.reservations) ? parsed.reservations : [],
      coupons: Array.isArray(parsed.coupons)
        ? parsed.coupons
        : structuredClone(DEFAULT_STORE.coupons),
      location: parsed.location
        ? { ...DEFAULT_STORE.location, ...parsed.location }
        : structuredClone(DEFAULT_STORE.location),
      sectionThemes: parsed.sectionThemes
        ? { ...DEFAULT_STORE.sectionThemes, ...parsed.sectionThemes }
        : structuredClone(DEFAULT_STORE.sectionThemes),
      chatbotConfig: parsed.chatbotConfig
        ? { ...DEFAULT_STORE.chatbotConfig, ...parsed.chatbotConfig }
        : structuredClone(DEFAULT_STORE.chatbotConfig),
      adminAuth: parsed.adminAuth ?? null,
    };
  } catch {
    return structuredClone(DEFAULT_STORE);
  }
}

export function saveStore(data: StoreSchema): void {
  ensureDataDir();
  const tmp = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ ...data, version: CURRENT_STORE_VERSION }, null, 2), 'utf-8');
  fs.renameSync(tmp, STORE_PATH);
}
