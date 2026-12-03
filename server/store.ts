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

const INITIAL_MENU: MenuItem[] = [
  {
    id: 'tiramisu-classico-mascarpone',
    name: 'Tiramisu Classico al Mascarpone',
    category: 'Desserts',
    price: 490,
    description:
      'Delicate savoiardi biscuits steeped in single-origin Italian espresso, layered with whipped Lombard mascarpone cream and bittersweet cocoa.',
    ingredients: ['Italian Mascarpone', 'Espresso-Soaked Savoiardi', 'Pasteurized Egg Yolk', '22/24 Dutch Cocoa'],
    dietary: ['Vegetarian', 'Signature Dolce'],
    allergens: ['Dairy', 'Wheat/Gluten', 'Eggs'],
    imageUrl: '/src/assets/images/italian_tiramisu_classico_1796292070484.jpg',
    modelType: 'pastry_dome',
    viewerTheme: 'molten-cocoa',
    featured: true,
    calories: 380,
    stock: 24,
    available: true,
    customizations: [
      {
        name: 'Dusting & Pour',
        options: [
          { label: 'Classic Cocoa Dusting', priceDelta: 0 },
          { label: 'Warm Espresso Tableside Pour', priceDelta: 60 },
        ],
      },
    ],
  },
  {
    id: 'torta-cioccolato-fondente',
    name: 'Torta al Cioccolato Fondente 70%',
    category: 'Cakes',
    price: 540,
    description:
      'Five silky layers of Piedmont hazelnut praline sponge, 70% dark chocolate ganache, and mirror glaze crowned with delicate leaf garnish.',
    ingredients: ['70% Dark Chocolate', 'Piedmont Hazelnut Praline', 'Espresso Sponge', 'Mirror Cocoa Glaze'],
    dietary: ['Vegetarian'],
    allergens: ['Wheat/Gluten', 'Dairy', 'Eggs', 'Tree Nuts (Hazelnut)'],
    imageUrl: '/src/assets/images/cafetina_chocolate_torte_1796290879451.jpg',
    modelType: 'chocolate_cake',
    viewerTheme: 'molten-cocoa',
    featured: true,
    calories: 460,
    stock: 18,
    available: true,
    customizations: [
      {
        name: 'Serving Style',
        options: [
          { label: 'Chilled Mirror Glaze', priceDelta: 0 },
          { label: 'With Vanilla Mascarpone Cream', priceDelta: 80 },
        ],
      },
    ],
  },
  {
    id: 'bronte-pistachio-affogato',
    name: 'Affogato al Pistacchio di Bronte',
    category: 'Ice Cream',
    price: 460,
    description:
      'Small-batch roasted Sicilian Bronte pistachio gelato drowned tableside in a hot double espresso with toasted pistachio crumble and crisp tuile.',
    ingredients: ['Sicilian Bronte Pistachio Gelato', 'Hot Double Espresso', 'Roasted Pistachio Crumble', 'Almond Tuile'],
    dietary: ['Vegetarian'],
    allergens: ['Dairy', 'Tree Nuts (Pistachio, Almond)', 'Wheat/Gluten'],
    imageUrl: '/src/assets/images/cafetina_pistachio_affogato_1796290880607.jpg',
    modelType: 'gelato_bowl',
    viewerTheme: 'pistachio-cream',
    featured: true,
    calories: 350,
    stock: 26,
    available: true,
    customizations: [
      {
        name: 'Espresso Shot',
        options: [
          { label: 'Classic Double Ristretto', priceDelta: 0 },
          { label: 'Decaf Swiss Water Espresso', priceDelta: 0 },
        ],
      },
    ],
  },
  {
    id: 'caffe-latte-velluto',
    name: 'Caffè Latte Velluto',
    category: 'Hot Coffee',
    price: 340,
    description:
      'Double-ristretto Northern Italian roast crowned with micro-textured organic milk and delicate rosetta crema.',
    ingredients: ['Single-Origin Arabica Espresso', 'Steamed Organic Milk', 'Raw Demerara Touch'],
    dietary: ['Vegetarian', 'Gluten-Free', 'Oat Milk Available'],
    allergens: ['Dairy (unless Oat selected)'],
    imageUrl: '/src/assets/images/cafetina_espresso_latte_1796290877020.jpg',
    modelType: 'espresso_cup',
    viewerTheme: 'espresso-amber',
    featured: true,
    calories: 145,
    stock: 48,
    available: true,
    customizations: [
      {
        name: 'Milk',
        options: [
          { label: 'Organic Whole Milk', priceDelta: 0 },
          { label: 'Barista Oat Milk', priceDelta: 60 },
          { label: 'Roasted Almond Milk', priceDelta: 60 },
        ],
      },
      {
        name: 'Intensity',
        options: [
          { label: 'Double Ristretto', priceDelta: 0 },
          { label: 'Triple Ristretto', priceDelta: 90 },
        ],
      },
    ],
  },
  {
    id: 'caffe-shakerato-ambra',
    name: 'Caffè Shakerato Ambra',
    category: 'Cold Coffee',
    price: 360,
    description:
      'Eighteen-hour chilled espresso cold brew layered with Madagascar vanilla sweet cream and slow-caramelized cane syrup over crystal ice.',
    ingredients: ['Slow-Steeped Espresso Blend', 'Madagascar Vanilla Cream', 'Caramelized Cane Reduction', 'Crystal Ice'],
    dietary: ['Vegetarian', 'Gluten-Free'],
    allergens: ['Dairy'],
    imageUrl: '/src/assets/images/cafetina_iced_coldbrew_1796290878655.jpg',
    modelType: 'iced_glass',
    viewerTheme: 'frosted-caramel',
    calories: 190,
    stock: 42,
    available: true,
    customizations: [
      {
        name: 'Sweetness',
        options: [
          { label: 'Dolce Balanced', priceDelta: 0 },
          { label: 'Lightly Sweet', priceDelta: 0 },
          { label: 'Unsweetened', priceDelta: 0 },
        ],
      },
    ],
  },
  {
    id: 'zafferano-rosa-marocchino',
    name: 'Zafferano & Rosa Marocchino',
    category: 'Signature Drinks',
    price: 420,
    description:
      'House signature Italian marocchino infused with Kashmiri saffron strands, Damascus rose essence, velvety crema, and spun sugar.',
    ingredients: ['Saffron Threads', 'Single-Origin Espresso', 'Damascus Rose Water', 'Pistachio Cream'],
    dietary: ['Vegetarian', 'Gluten-Free'],
    allergens: ['Dairy', 'Tree Nuts (Pistachio)'],
    imageUrl: '/src/assets/images/cafetina_saffron_elixir_1796290881392.jpg',
    modelType: 'signature_coupe',
    viewerTheme: 'botanical-gold',
    featured: true,
    calories: 215,
    stock: 28,
    available: true,
  },
  {
    id: 'amalfi-arancia-spritz',
    name: 'Amalfi Arancia Rossa Spritz',
    category: 'Mocktails',
    price: 350,
    description:
      'Zero-proof Italian terrace aperitivo crafted with Sicilian blood orange reduction, garden rosemary, and crisp sparkling botanical tonic.',
    ingredients: ['Sicilian Blood Orange', 'Fresh Garden Rosemary', 'Dehydrated Citrus', 'Sparkling Mineral Water'],
    dietary: ['Vegan', 'Gluten-Free', 'Zero-Proof'],
    allergens: ['None'],
    imageUrl: '/src/assets/images/italian_amalfi_spritz_1796292069805.jpg',
    modelType: 'mocktail_coupe',
    viewerTheme: 'botanical-gold',
    calories: 85,
    stock: 40,
    available: true,
  },
  {
    id: 'burrata-fichi-pizza',
    name: 'Pizza Sourdough Burrata & Fichi',
    category: 'Pizza',
    price: 780,
    description:
      '48-hour fermented Neapolitan sourdough crust topped with whole creamy Pugliese burrata, roasted figs, olive oil, and sweet basil.',
    ingredients: ['48h Fermented Sourdough', 'Pugliese Burrata', 'Roasted Black Figs', 'Extra-Virgin Olive Oil', 'Fresh Basil'],
    dietary: ['Vegetarian'],
    allergens: ['Wheat/Gluten', 'Dairy'],
    imageUrl: '/src/assets/images/italian_burrata_pizza_1796292069422.jpg',
    modelType: 'pizza',
    viewerTheme: 'bistro-hearth',
    calories: 690,
    stock: 20,
    available: true,
  },
  {
    id: 'focaccia-rosmarino-panino',
    name: 'Panino Focaccia al Rosmarino',
    category: 'Sandwiches',
    price: 540,
    description:
      'Warm extra-virgin olive oil rosemary focaccia pressed with fresh Genovese basil pesto, buffalo mozzarella, and char-roasted peppers.',
    ingredients: ['Rosemary Olive Focaccia', 'Buffalo Mozzarella', 'Basil Pesto', 'Roasted Heirloom Peppers'],
    dietary: ['Vegetarian'],
    allergens: ['Wheat/Gluten', 'Dairy', 'Tree Nuts (Pine Nuts)'],
    imageUrl: '/src/assets/images/italian_focaccia_panini_1796292071336.jpg',
    modelType: 'sandwich',
    viewerTheme: 'bistro-hearth',
    calories: 540,
    stock: 24,
    available: true,
  },
  {
    id: 'tajarin-tartufo-nero',
    name: 'Tajarin al Tartufo Nero',
    category: 'Pasta',
    price: 740,
    description:
      'Hand-rolled golden Piedmont egg tagliatelle tossed in 24-month aged Parmigiano-Reggiano emulsion with shaved black truffle.',
    ingredients: ['Hand-Rolled Egg Tagliatelle', '24-Month Parmigiano-Reggiano', 'Black Truffle Shavings', 'Cracked Tellicherry Pepper'],
    dietary: ['Vegetarian'],
    allergens: ['Wheat/Gluten', 'Dairy', 'Eggs'],
    imageUrl: '/src/assets/images/italian_truffle_pasta_1796292070835.jpg',
    modelType: 'pasta_bowl',
    viewerTheme: 'bistro-hearth',
    calories: 640,
    stock: 22,
    available: true,
  },
  {
    id: 'brioche-tartufo-burger',
    name: 'Brioche Tartufo Gourmet Burger',
    category: 'Burgers',
    price: 690,
    description:
      'Artisanal seared herb patty layered with aged Gruyère, caramelized shallots, black truffle aioli, and crispy rosemary potatoes.',
    ingredients: ['Toasted Sesame Brioche', 'Herb-Seared Patty', 'Aged Gruyère', 'Black Truffle Aioli', 'Wild Arugula'],
    dietary: ['Chef Signature'],
    allergens: ['Wheat/Gluten', 'Dairy', 'Eggs'],
    imageUrl: '/src/assets/images/cafetina_truffle_burger_1796290878750.jpg',
    modelType: 'burger',
    viewerTheme: 'bistro-hearth',
    calories: 780,
    stock: 25,
    available: true,
    customizations: [
      {
        name: 'Patty Preference',
        options: [
          { label: 'Classic Herb-Seared', priceDelta: 0 },
          { label: 'Crispy Portobello & Scamorza (Veg)', priceDelta: -60 },
        ],
      },
      {
        name: 'Extra Topping',
        options: [
          { label: 'Standard', priceDelta: 0 },
          { label: 'Shaved Black Truffle', priceDelta: 180 },
          { label: 'Extra Aged Cheese', priceDelta: 90 },
        ],
      },
    ],
  },
  {
    id: 'arancini-zafferano-olive',
    name: 'Arancini allo Zafferano & Olive',
    category: 'Snacks',
    price: 390,
    description:
      'Crisp golden Sicilian saffron risotto spheres filled with molten mozzarella, served alongside marinated green Castelvetrano olives.',
    ingredients: ['Arborio Saffron Risotto', 'Fior di Latte Mozzarella', 'Castelvetrano Green Olives', 'Fresh Rosemary'],
    dietary: ['Vegetarian'],
    allergens: ['Dairy', 'Wheat/Gluten'],
    imageUrl: '/src/assets/images/italian_risotto_arancini_1796292071345.jpg',
    modelType: 'snacks_platter',
    viewerTheme: 'bistro-hearth',
    calories: 410,
    stock: 36,
    available: true,
  },
];

const DEFAULT_STORE: StoreSchema = {
  version: CURRENT_STORE_VERSION,
  menu: INITIAL_MENU,
  orders: [],
  coupons: [
    {
      code: 'OLIVA15',
      type: 'percent',
      value: 15,
      minOrder: 800,
      active: true,
      description: '15% off artisan pasticceria orders of ₹800 or more',
    },
    {
      code: 'DOLCE150',
      type: 'fixed',
      value: 150,
      minOrder: 1200,
      active: true,
      description: '₹150 off orders of ₹1,200 or more',
    },
  ],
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
