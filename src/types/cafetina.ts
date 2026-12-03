export type MenuCategory =
  | 'Hot Coffee'
  | 'Cold Coffee'
  | 'Signature Drinks'
  | 'Mocktails'
  | 'Burgers'
  | 'Pizza'
  | 'Sandwiches'
  | 'Pasta'
  | 'Snacks'
  | 'Cakes'
  | 'Desserts'
  | 'Ice Cream';

export const MENU_CATEGORIES: MenuCategory[] = [
  'Hot Coffee',
  'Cold Coffee',
  'Signature Drinks',
  'Mocktails',
  'Burgers',
  'Pizza',
  'Sandwiches',
  'Pasta',
  'Snacks',
  'Cakes',
  'Desserts',
  'Ice Cream',
];

export type ProceduralModelType =
  | 'espresso_cup'
  | 'iced_glass'
  | 'signature_coupe'
  | 'mocktail_coupe'
  | 'burger'
  | 'pizza'
  | 'sandwich'
  | 'pasta_bowl'
  | 'snacks_platter'
  | 'chocolate_cake'
  | 'pastry_dome'
  | 'gelato_bowl';

export type ProductViewerTheme =
  | 'espresso-amber'
  | 'frosted-caramel'
  | 'botanical-gold'
  | 'molten-cocoa'
  | 'bistro-hearth'
  | 'pistachio-cream';

export interface CustomizationGroup {
  name: string;
  options: { label: string; priceDelta: number }[];
}

export interface MenuItem {
  id: string;
  name: string;
  category: MenuCategory;
  price: number;
  description: string;
  ingredients: string[];
  dietary: string[];
  allergens: string[];
  imageUrl: string;
  modelType: ProceduralModelType;
  customModelUrl?: string;
  viewerTheme: ProductViewerTheme;
  customizations?: CustomizationGroup[];
  stock: number;
  available: boolean;
  featured?: boolean;
  calories?: number;
}

export type OrderStage =
  | 'Order Received'
  | 'Order Confirmed'
  | 'Preparing'
  | 'Ready / Out for Delivery'
  | 'Completed';

export const ORDER_STAGES: OrderStage[] = [
  'Order Received',
  'Order Confirmed',
  'Preparing',
  'Ready / Out for Delivery',
  'Completed',
];

export type FulfillmentType = 'dine-in' | 'pickup' | 'delivery';

export interface CartItem {
  cartKey: string;
  menuItemId: string;
  name: string;
  basePrice: number;
  unitPrice: number;
  quantity: number;
  selectedOptions: Record<string, string>;
  specialInstructions: string;
  imageUrl: string;
  category: MenuCategory;
}

export interface OrderRecord {
  id: string;
  customerName: string;
  phone: string;
  phoneLast4: string;
  verificationCode: string;
  fulfillmentType: FulfillmentType;
  tableNumber?: string;
  pickupTime?: string;
  deliveryAddress?: string;
  items: {
    menuItemId: string;
    name: string;
    quantity: number;
    unitPrice: number;
    selectedOptions: Record<string, string>;
    specialInstructions: string;
  }[];
  subtotal: number;
  discount: number;
  couponCode?: string;
  tax: number;
  deliveryFee: number;
  total: number;
  stage: OrderStage;
  estimatedMinutes: number;
  paymentStatus: 'pending' | 'paid_razorpay' | 'paid_sandbox';
  paymentId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Coupon {
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  minOrder: number;
  active: boolean;
  description: string;
}

export interface CafeLocationConfig {
  configured: boolean;
  name: string;
  address: string;
  lat: number | null;
  lng: number | null;
  phone: string;
  openingHours: string;
  placeId?: string;
  notes?: string;
}

export interface SectionThemeConfig {
  heroGlow: string;
  coffeeWorldBg: string;
  dessertWorldBg: string;
  foodWorldBg: string;
  signatureWorldBg: string;
  particleDensity: 'minimal' | 'balanced' | 'rich';
}

export interface ChatbotConfig {
  name: string;
  greeting: string;
  storeNotes: string;
  suggestions: string[];
}

export interface TableReservation {
  id: string;
  guestName: string;
  phone: string;
  guests: number;
  zone: 'Marble Salon' | 'Olive Courtyard Terrace' | 'Espresso Counter';
  date: string;
  timeSlot: string;
  notes?: string;
  status: 'Confirmed' | 'Seated' | 'Cancelled';
  createdAt: string;
}

export interface BootstrapPayload {
  menu: MenuItem[];
  coupons: Coupon[];
  location: CafeLocationConfig;
  sectionThemes: SectionThemeConfig;
  chatbotConfig: ChatbotConfig;
  razorpayEnabled: boolean;
  razorpayKeyId: string | null;
}
