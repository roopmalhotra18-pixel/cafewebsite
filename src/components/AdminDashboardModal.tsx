import { useEffect, useState } from 'react';
import { APIProvider, AdvancedMarker, Map as GoogleMap, Pin } from '@vis.gl/react-google-maps';
import { Lock, MapPin, Plus, Save, Trash2, Upload, X } from 'lucide-react';
import {
  MENU_CATEGORIES,
  ORDER_STAGES,
  type CafeLocationConfig,
  type ChatbotConfig,
  type Coupon,
  type MenuCategory,
  type MenuItem,
  type OrderRecord,
  type OrderStage,
  type ProceduralModelType,
  type ProductViewerTheme,
  type SectionThemeConfig,
  type TableReservation,
} from '../types/cafetina';
import { formatINR } from '../utils/currency';
import { GoogleSheetsPanel } from './GoogleSheetsPanel';

interface AdminDashboardModalProps {
  open: boolean;
  initialTab?: 'orders' | 'menu' | 'location' | 'sheets' | 'settings';
  onClose: () => void;
  onDataUpdated: () => void;
}

interface AdminAnalytics {
  totalRevenue: number;
  totalOrders: number;
  activeOrdersCount: number;
  averageOrderValue: number;
  lowStockCount: number;
}

const PROCEDURAL_TYPES: ProceduralModelType[] = [
  'espresso_cup',
  'iced_glass',
  'signature_coupe',
  'mocktail_coupe',
  'burger',
  'pizza',
  'sandwich',
  'pasta_bowl',
  'snacks_platter',
  'chocolate_cake',
  'pastry_dome',
  'gelato_bowl',
];

const VIEWER_THEMES: ProductViewerTheme[] = [
  'espresso-amber',
  'frosted-caramel',
  'botanical-gold',
  'molten-cocoa',
  'bistro-hearth',
  'pistachio-cream',
];

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function AdminDashboardModal({
  open,
  initialTab = 'orders',
  onClose,
  onDataUpdated,
}: AdminDashboardModalProps) {
  const [token, setToken] = useState<string | null>(null);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [tab, setTab] = useState<'orders' | 'menu' | 'location' | 'sheets' | 'settings'>(initialTab);

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [reservations, setReservations] = useState<TableReservation[]>([]);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [location, setLocation] = useState<CafeLocationConfig>({
    configured: false,
    name: 'CAFETINA Pasticceria & Caffè',
    address: '',
    lat: null,
    lng: null,
    phone: '',
    openingHours: '08:00 AM – 11:30 PM Daily',
  });
  const [sectionThemes, setSectionThemes] = useState<SectionThemeConfig>({
    heroGlow: '#556b2f',
    coffeeWorldBg: '#f6f7f2',
    dessertWorldBg: '#ffffff',
    foodWorldBg: '#f2f4ec',
    signatureWorldBg: '#fafbf7',
    particleDensity: 'balanced',
  });
  const [chatbotConfig, setChatbotConfig] = useState<ChatbotConfig>({
    name: 'CAFIE',
    greeting: '',
    storeNotes: '',
    suggestions: [],
  });
  const [analytics, setAnalytics] = useState<AdminAnalytics>({
    totalRevenue: 0,
    totalOrders: 0,
    activeOrdersCount: 0,
    averageOrderValue: 0,
    lowStockCount: 0,
  });

  const [statusBanner, setStatusBanner] = useState('');

  // New / Edit menu item state
  const [newItemName, setNewItemName] = useState('');
  const [newItemCategory, setNewItemCategory] = useState<MenuCategory>('Desserts');
  const [newItemPrice, setNewItemPrice] = useState('450');
  const [newItemStock, setNewItemStock] = useState('25');
  const [newItemDesc, setNewItemDesc] = useState('');
  const [newItemIngredients, setNewItemIngredients] = useState('');
  const [newItemModelType, setNewItemModelType] = useState<ProceduralModelType>('pastry_dome');
  const [newItemViewerTheme, setNewItemViewerTheme] = useState<ProductViewerTheme>('molten-cocoa');
  const [newItemImageUrl, setNewItemImageUrl] = useState('/src/assets/images/italian_tiramisu_classico_1796292070484.jpg');
  const [newItemCustomModelUrl, setNewItemCustomModelUrl] = useState('');

  // New coupon state
  const [couponCode, setCouponCode] = useState('');
  const [couponType, setCouponType] = useState<'percent' | 'fixed'>('percent');
  const [couponValue, setCouponValue] = useState('15');
  const [couponMinOrder, setCouponMinOrder] = useState('800');

  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (!open) return;
    fetch('/api/admin/status')
      .then((r) => r.json())
      .then((d) => setNeedsSetup(Boolean(d.needsSetup)))
      .catch(() => {});
  }, [open]);

  const loadOverview = async (bearer: string) => {
    const res = await fetch('/api/admin/overview', {
      headers: { Authorization: `Bearer ${bearer}` },
    });
    if (res.status === 401) {
      setToken(null);
      return;
    }
    const data = await res.json();
    setOrders(data.orders || []);
    setReservations(data.reservations || []);
    setMenu(data.menu || []);
    setCoupons(data.coupons || []);
    if (data.location) setLocation(data.location);
    if (data.sectionThemes) setSectionThemes(data.sectionThemes);
    if (data.chatbotConfig) setChatbotConfig(data.chatbotConfig);
    if (data.analytics) setAnalytics(data.analytics);
  };

  useEffect(() => {
    if (open && token) {
      loadOverview(token);
    }
  }, [open, token]);

  if (!open) return null;

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const endpoint = needsSetup ? '/api/admin/bootstrap' : '/api/admin/login';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: passcodeInput }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAuthError(data.error || 'Authentication failed.');
      return;
    }
    setToken(data.token);
    setPasscodeInput('');
    setNeedsSetup(false);
  };

  const flashBanner = (msg: string) => {
    setStatusBanner(msg);
    window.setTimeout(() => setStatusBanner(''), 3500);
  };

  const handleUploadAsset = async (
    file: File,
    kind: 'image' | 'model',
    onSuccess: (url: string) => void
  ) => {
    if (!token) return;
    try {
      const dataBase64 = await fileToBase64(file);
      const res = await fetch('/api/admin/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ filename: file.name, dataBase64, kind }),
      });
      const data = await res.json();
      if (!res.ok) {
        flashBanner(data.error || 'Upload failed.');
        return;
      }
      onSuccess(data.url);
      flashBanner(`${kind === 'image' ? 'Photo' : '3D model'} uploaded.`);
    } catch {
      flashBanner('Upload error.');
    }
  };

  const handleOrderStageChange = async (orderId: string, stage: OrderStage) => {
    if (!token) return;
    const res = await fetch(`/api/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ stage }),
    });
    if (res.ok) {
      await loadOverview(token);
      onDataUpdated();
      flashBanner(`Order ${orderId} updated to "${stage}".`);
    }
  };

  const handleReservationStatusChange = async (
    reservationId: string,
    status: TableReservation['status']
  ) => {
    if (!token) return;
    const res = await fetch(`/api/admin/reservations/${reservationId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      await loadOverview(token);
      flashBanner(`Reservation ${reservationId} marked as ${status}.`);
    }
  };

  const handleAddMenuItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const res = await fetch('/api/admin/menu', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        name: newItemName,
        category: newItemCategory,
        price: Number(newItemPrice),
        stock: Number(newItemStock),
        description: newItemDesc,
        ingredients: newItemIngredients
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        dietary: ['House Craft'],
        allergens: ['See Kitchen'],
        imageUrl: newItemImageUrl,
        modelType: newItemModelType,
        customModelUrl: newItemCustomModelUrl || undefined,
        viewerTheme: newItemViewerTheme,
      }),
    });
    if (res.ok) {
      setNewItemName('');
      setNewItemDesc('');
      setNewItemIngredients('');
      setNewItemCustomModelUrl('');
      await loadOverview(token);
      onDataUpdated();
      flashBanner('Menu item published.');
    }
  };

  const handleUpdateMenuItem = async (item: MenuItem, patch: Partial<MenuItem>) => {
    if (!token) return;
    const res = await fetch(`/api/admin/menu/${item.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      await loadOverview(token);
      onDataUpdated();
      flashBanner(`Updated ${item.name}.`);
    }
  };

  const handleDeleteMenuItem = async (id: string) => {
    if (!token) return;
    const res = await fetch(`/api/admin/menu/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      await loadOverview(token);
      onDataUpdated();
      flashBanner('Item removed.');
    }
  };

  const handleImportMenuFromSheet = async (items: MenuItem[]) => {
    if (!token) return;
    const res = await fetch('/api/admin/menu/bulk', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ items }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error((err as { error?: string }).error || 'Failed to save imported menu.');
    }
    await loadOverview(token);
    onDataUpdated();
    flashBanner(`Imported ${items.length} dishes from Google Sheets.`);
  };

  const handleSaveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const res = await fetch('/api/admin/location', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(location),
    });
    if (res.ok) {
      await loadOverview(token);
      onDataUpdated();
      flashBanner('Café location & map configuration saved.');
    }
  };

  const handleSaveSettings = async () => {
    if (!token) return;
    await fetch('/api/admin/themes', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(sectionThemes),
    });
    await fetch('/api/admin/chatbot', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(chatbotConfig),
    });
    onDataUpdated();
    flashBanner('Section 3D themes & CAFIE settings saved.');
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const res = await fetch('/api/admin/coupons', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        code: couponCode,
        type: couponType,
        value: Number(couponValue),
        minOrder: Number(couponMinOrder),
      }),
    });
    if (res.ok) {
      setCouponCode('');
      await loadOverview(token);
      onDataUpdated();
      flashBanner('Coupon added.');
    }
  };

  const handleDeleteCoupon = async (code: string) => {
    if (!token) return;
    const res = await fetch(`/api/admin/coupons/${code}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      await loadOverview(token);
      onDataUpdated();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="CAFETINA Owner Console"
    >
      <div className="w-full max-w-6xl max-h-[92vh] bg-white dark:bg-[#121510] border border-[#465a24]/25 flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#465a24]/15 dark:border-[#9cb36b]/20 flex items-center justify-between bg-[#f6f7f2] dark:bg-[#191d16]">
          <div>
            <div className="text-[11px] uppercase tracking-[0.22em] font-semibold text-[#465a24] dark:text-[#9cb36b]">
              CAFETINA Management
            </div>
            <h2 className="font-display text-2xl font-semibold text-[#1c2218] dark:text-[#f7f8f3]">
              Owner Console &amp; Operations
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close Owner Console"
            className="w-9 h-9 flex items-center justify-center text-[#4a5343] dark:text-[#c5cbbd] hover:text-[#1c2218] dark:hover:text-[#f7f8f3] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!token ? (
          <div className="p-8 sm:p-12 flex items-center justify-center">
            <form onSubmit={handleAuthSubmit} className="w-full max-w-md space-y-5">
              <div className="flex items-center gap-3">
                <Lock className="w-6 h-6 text-[#465a24] dark:text-[#9cb36b]" />
                <h3 className="font-display text-3xl text-[#1c2218] dark:text-[#f7f8f3]">
                  {needsSetup ? 'Claim Owner Passcode' : 'Owner Sign In'}
                </h3>
              </div>
              <p className="text-sm text-[#4a5343] dark:text-[#c5cbbd]">
                {needsSetup
                  ? 'Set a secure owner passcode (min 6 characters) to protect menu, order, and location controls. You can also configure ADMIN_PASSCODE in Secrets.'
                  : 'Enter your owner passcode to manage orders, menu items, 3D models, and Google Maps settings.'}
              </p>
              <input
                type="password"
                required
                minLength={6}
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                placeholder={needsSetup ? 'Create passcode (6+ chars)' : 'Enter owner passcode'}
                className="w-full px-4 py-3 text-sm bg-[#f6f7f2] dark:bg-[#191d16] border border-[#465a24]/25 dark:border-[#9cb36b]/30 focus:outline-none focus:border-[#465a24]"
              />
              {authError && (
                <div className="p-3 text-xs bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300">
                  {authError}
                </div>
              )}
              <button
                type="submit"
                className="w-full py-3 text-xs uppercase tracking-wider font-semibold bg-[#465a24] dark:bg-[#9cb36b] text-white dark:text-[#121510] cursor-pointer"
              >
                {needsSetup ? 'Save Passcode & Enter Console' : 'Sign In'}
              </button>
            </form>
          </div>
        ) : (
          <>
            {/* Navigation Tabs */}
            <div className="px-6 py-3 border-b border-[#465a24]/12 dark:border-[#9cb36b]/15 flex items-center justify-between gap-4 overflow-x-auto">
              <div className="flex items-center gap-2">
                {(
                  [
                    { id: 'orders', label: 'Orders & Revenue' },
                    { id: 'menu', label: 'Menu & 3D Assets' },
                    { id: 'location', label: 'Location & Maps' },
                    { id: 'sheets', label: 'Google Sheets' },
                    { id: 'settings', label: 'Coupons, Worlds & CAFIE' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setTab(t.id)}
                    className={`px-4 py-2 text-xs uppercase tracking-wider font-semibold whitespace-nowrap cursor-pointer ${
                      tab === t.id
                        ? 'bg-[#465a24] dark:bg-[#9cb36b] text-white dark:text-[#121510]'
                        : 'text-[#4a5343] dark:text-[#c5cbbd] hover:text-[#1c2218] dark:hover:text-[#f7f8f3]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              {statusBanner && (
                <span className="text-xs font-medium text-[#465a24] dark:text-[#9cb36b] whitespace-nowrap">
                  {statusBanner}
                </span>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {tab === 'orders' && (
                <div className="space-y-6">
                  {/* KPI Strip */}
                  <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                    {[
                      { label: 'Total Revenue', val: formatINR(analytics.totalRevenue) },
                      { label: 'Total Orders', val: String(analytics.totalOrders) },
                      { label: 'Active Orders', val: String(analytics.activeOrdersCount) },
                      { label: 'Average Ticket', val: formatINR(analytics.averageOrderValue) },
                      { label: 'Low Stock Items', val: String(analytics.lowStockCount) },
                    ].map((kpi) => (
                      <div
                        key={kpi.label}
                        className="p-4 bg-[#f6f7f2] dark:bg-[#191d16] border border-[#465a24]/14 dark:border-[#9cb36b]/20"
                      >
                        <div className="text-xs text-[#6f7866] dark:text-[#939b8a]">{kpi.label}</div>
                        <div className="font-mono-tabular text-2xl font-semibold text-[#1c2218] dark:text-[#f7f8f3] mt-1">
                          {kpi.val}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Orders Table */}
                  {orders.length === 0 ? (
                    <div className="p-10 text-center border border-dashed border-[#465a24]/25 dark:border-[#9cb36b]/25 text-sm text-[#6f7866]">
                      No customer orders placed yet.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {orders.map((ord) => (
                        <div
                          key={ord.id}
                          className="p-4 bg-[#f6f7f2] dark:bg-[#191d16] border border-[#465a24]/14 dark:border-[#9cb36b]/20 flex flex-col md:flex-row md:items-center justify-between gap-4"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-3">
                              <span className="font-mono-tabular font-semibold text-[#465a24] dark:text-[#9cb36b]">
                                {ord.id}
                              </span>
                              <span className="text-xs text-[#4a5343] dark:text-[#c5cbbd]">
                                {ord.customerName} · {ord.fulfillmentType}
                              </span>
                              <span className="font-mono-tabular text-xs font-semibold">
                                {formatINR(ord.total)}
                              </span>
                            </div>
                            <div className="text-xs text-[#6f7866] dark:text-[#98a18e]">
                              {ord.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <select
                              value={ord.stage}
                              onChange={(e) =>
                                handleOrderStageChange(ord.id, e.target.value as OrderStage)
                              }
                              className="px-3 py-2 text-xs bg-[#f6f7f2] dark:bg-[#121510] border border-[#465a24]/20 dark:border-[#9cb36b]/30"
                            >
                              {ORDER_STAGES.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Table Reservations */}
                  <div className="pt-4 space-y-3">
                    <h3 className="font-display text-2xl font-semibold text-[#1c2218] dark:text-[#f7f8f3]">
                      Table Reservations ({reservations.length})
                    </h3>
                    {reservations.length === 0 ? (
                      <div className="p-6 text-center border border-dashed border-[#465a24]/20 text-xs text-[#6f7866]">
                        No marble table bookings yet.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {reservations.map((r) => (
                          <div
                            key={r.id}
                            className="p-4 bg-[#f6f7f2] dark:bg-[#191d16] border border-[#465a24]/14 dark:border-[#9cb36b]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="space-y-0.5">
                              <div className="text-sm font-semibold text-[#1c2218] dark:text-[#f7f8f3]">
                                <span className="font-mono-tabular text-[#465a24] dark:text-[#9cb36b] mr-2">
                                  {r.id}
                                </span>
                                {r.guestName} · {r.guests} Guests
                              </div>
                              <div className="text-xs text-[#6f7866] dark:text-[#98a18e]">
                                {r.zone} · <span className="font-mono-tabular">{r.date}</span> · {r.timeSlot}
                              </div>
                            </div>
                            <select
                              value={r.status}
                              onChange={(e) =>
                                handleReservationStatusChange(
                                  r.id,
                                  e.target.value as TableReservation['status']
                                )
                              }
                              className="px-3 py-1.5 text-xs bg-white dark:bg-[#121510] border border-[#465a24]/20 dark:border-[#9cb36b]/30"
                            >
                              <option value="Confirmed">Confirmed</option>
                              <option value="Seated">Seated</option>
                              <option value="Cancelled">Cancelled</option>
                            </select>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {tab === 'menu' && (
                <div className="space-y-8">
                  <form
                    onSubmit={handleAddMenuItem}
                    className="p-5 bg-[#f6f7f2] dark:bg-[#191d16] border border-[#465a24]/15 dark:border-[#9cb36b]/20 space-y-4"
                  >
                    <h3 className="font-display text-2xl font-semibold text-[#1c2218] dark:text-[#f7f8f3]">
                      Add New Pasticceria Creation
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <input
                        required
                        value={newItemName}
                        onChange={(e) => setNewItemName(e.target.value)}
                        placeholder="Product Name"
                        className="px-3 py-2 text-sm bg-white dark:bg-[#121510] border border-[#465a24]/20 dark:border-[#9cb36b]/25"
                      />
                      <select
                        value={newItemCategory}
                        onChange={(e) => setNewItemCategory(e.target.value as MenuCategory)}
                        className="px-3 py-2 text-sm bg-white dark:bg-[#121510] border border-[#465a24]/20 dark:border-[#9cb36b]/25"
                      >
                        {MENU_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      <input
                        required
                        type="number"
                        step="1"
                        value={newItemPrice}
                        onChange={(e) => setNewItemPrice(e.target.value)}
                        placeholder="Price (₹)"
                        className="px-3 py-2 text-sm font-mono-tabular bg-white dark:bg-[#121510] border border-[#465a24]/20 dark:border-[#9cb36b]/25"
                      />
                      <input
                        required
                        type="number"
                        value={newItemStock}
                        onChange={(e) => setNewItemStock(e.target.value)}
                        placeholder="Stock"
                        className="px-3 py-2 text-sm font-mono-tabular bg-white dark:bg-[#121510] border border-[#465a24]/20 dark:border-[#9cb36b]/25"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        value={newItemDesc}
                        onChange={(e) => setNewItemDesc(e.target.value)}
                        placeholder="Short sensory description"
                        className="px-3 py-2 text-sm bg-white dark:bg-[#121510] border border-[#465a24]/20 dark:border-[#9cb36b]/25"
                      />
                      <input
                        value={newItemIngredients}
                        onChange={(e) => setNewItemIngredients(e.target.value)}
                        placeholder="Ingredients (comma-separated)"
                        className="px-3 py-2 text-sm bg-white dark:bg-[#121510] border border-[#465a24]/20 dark:border-[#9cb36b]/25"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-center">
                      <select
                        value={newItemModelType}
                        onChange={(e) => setNewItemModelType(e.target.value as ProceduralModelType)}
                        className="px-3 py-2 text-xs bg-white dark:bg-[#121510] border border-[#465a24]/20 dark:border-[#9cb36b]/25"
                      >
                        {PROCEDURAL_TYPES.map((m) => (
                          <option key={m} value={m}>
                            3D Model: {m}
                          </option>
                        ))}
                      </select>
                      <select
                        value={newItemViewerTheme}
                        onChange={(e) => setNewItemViewerTheme(e.target.value as ProductViewerTheme)}
                        className="px-3 py-2 text-xs bg-white dark:bg-[#121510] border border-[#465a24]/20 dark:border-[#9cb36b]/25"
                      >
                        {VIEWER_THEMES.map((v) => (
                          <option key={v} value={v}>
                            Backdrop: {v}
                          </option>
                        ))}
                      </select>
                      <label className="px-3 py-2 text-xs border border-dashed border-[#465a24]/40 dark:border-[#9cb36b]/40 flex items-center gap-2 cursor-pointer bg-white dark:bg-[#121510]">
                        <Upload className="w-3.5 h-3.5 text-[#465a24] dark:text-[#9cb36b]" />
                        <span className="truncate">Upload Photo</span>
                        <input
                          type="file"
                          accept=".jpg,.jpeg,.png,.webp"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleUploadAsset(f, 'image', setNewItemImageUrl);
                          }}
                        />
                      </label>
                      <label className="px-3 py-2 text-xs border border-dashed border-[#465a24]/40 dark:border-[#9cb36b]/40 flex items-center gap-2 cursor-pointer bg-white dark:bg-[#121510]">
                        <Upload className="w-3.5 h-3.5 text-[#465a24] dark:text-[#9cb36b]" />
                        <span className="truncate">
                          {newItemCustomModelUrl ? 'GLB Uploaded' : 'Upload .GLB/.GLTF'}
                        </span>
                        <input
                          type="file"
                          accept=".glb,.gltf"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleUploadAsset(f, 'model', setNewItemCustomModelUrl);
                          }}
                        />
                      </label>
                    </div>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-xs uppercase tracking-wider font-semibold bg-[#465a24] dark:bg-[#9cb36b] text-white dark:text-[#121510] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add to Menu</span>
                    </button>
                  </form>

                  {/* Existing Menu List */}
                  <div className="space-y-3">
                    {menu.map((item) => (
                      <div
                        key={item.id}
                        className="p-4 bg-white dark:bg-[#191d16] border border-[#465a24]/15 dark:border-[#9cb36b]/20 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            referrerPolicy="no-referrer"
                            className="w-12 h-12 object-cover shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-[#1c2218] dark:text-[#f7f8f3] truncate">
                              {item.name}
                            </div>
                            <div className="text-xs text-[#6f7866] dark:text-[#98a18e]">
                              {item.category} · {item.customModelUrl ? 'Custom GLB' : item.modelType}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 text-xs">
                          <label className="flex items-center gap-1">
                            <span>₹</span>
                            <input
                              type="number"
                              step="1"
                              defaultValue={item.price}
                              onBlur={(e) => {
                                const val = Number(e.target.value);
                                if (val > 0 && val !== item.price) {
                                  handleUpdateMenuItem(item, { price: val });
                                }
                              }}
                              className="w-16 px-2 py-1 font-mono-tabular bg-transparent border border-[#465a24]/20 dark:border-[#9cb36b]/25"
                            />
                          </label>
                          <label className="flex items-center gap-1">
                            <span>Stock</span>
                            <input
                              type="number"
                              defaultValue={item.stock}
                              onBlur={(e) => {
                                const val = Number(e.target.value);
                                if (val >= 0 && val !== item.stock) {
                                  handleUpdateMenuItem(item, { stock: val });
                                }
                              }}
                              className="w-14 px-2 py-1 font-mono-tabular bg-transparent border border-[#465a24]/20 dark:border-[#9cb36b]/25"
                            />
                          </label>
                          <label className="px-2.5 py-1 border border-[#465a24]/20 dark:border-[#9cb36b]/25 cursor-pointer">
                            <span>Photo</span>
                            <input
                              type="file"
                              accept=".jpg,.jpeg,.png,.webp"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) {
                                  handleUploadAsset(f, 'image', (url) =>
                                    handleUpdateMenuItem(item, { imageUrl: url })
                                  );
                                }
                              }}
                            />
                          </label>
                          <label className="px-2.5 py-1 border border-[#465a24]/20 dark:border-[#9cb36b]/25 cursor-pointer">
                            <span>.GLB</span>
                            <input
                              type="file"
                              accept=".glb,.gltf"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) {
                                  handleUploadAsset(f, 'model', (url) =>
                                    handleUpdateMenuItem(item, { customModelUrl: url })
                                  );
                                }
                              }}
                            />
                          </label>
                          <button
                            onClick={() =>
                              handleUpdateMenuItem(item, { available: !item.available })
                            }
                            className={`px-2.5 py-1 font-semibold cursor-pointer ${
                              item.available
                                ? 'bg-[#465a24]/12 text-[#465a24] dark:bg-[#9cb36b]/15 dark:text-[#9cb36b]'
                                : 'bg-red-500/15 text-red-700 dark:text-red-300'
                            }`}
                          >
                            {item.available ? 'Active' : 'Hidden'}
                          </button>
                          <button
                            onClick={() => handleDeleteMenuItem(item.id)}
                            aria-label={`Delete ${item.name}`}
                            className="p-1.5 text-[#6f7866] hover:text-red-500 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {tab === 'location' && (
                <form onSubmit={handleSaveLocation} className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs uppercase tracking-wider mb-1">Café Name</label>
                      <input
                        value={location.name}
                        onChange={(e) => setLocation({ ...location, name: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#191d16] border border-[#465a24]/20 dark:border-[#9cb36b]/25"
                      />
                    </div>
                    <div>
                      <label className="block text-xs uppercase tracking-wider mb-1">Opening Hours</label>
                      <input
                        value={location.openingHours}
                        onChange={(e) => setLocation({ ...location, openingHours: e.target.value })}
                        className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#191d16] border border-[#465a24]/20 dark:border-[#9cb36b]/25"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs uppercase tracking-wider mb-1">
                        Verified Street Address
                      </label>
                      <input
                        value={location.address}
                        onChange={(e) => setLocation({ ...location, address: e.target.value })}
                        placeholder="Enter exact café street address..."
                        className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#191d16] border border-[#465a24]/20 dark:border-[#9cb36b]/25"
                      />
                    </div>
                    <div>
                      <label className="block text-xs uppercase tracking-wider mb-1">Latitude</label>
                      <input
                        type="number"
                        step="any"
                        value={location.lat ?? ''}
                        onChange={(e) =>
                          setLocation({
                            ...location,
                            lat: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        placeholder="e.g. 19.0760"
                        className="w-full px-3.5 py-2.5 text-sm font-mono-tabular bg-white dark:bg-[#191d16] border border-[#465a24]/20 dark:border-[#9cb36b]/25"
                      />
                    </div>
                    <div>
                      <label className="block text-xs uppercase tracking-wider mb-1">Longitude</label>
                      <input
                        type="number"
                        step="any"
                        value={location.lng ?? ''}
                        onChange={(e) =>
                          setLocation({
                            ...location,
                            lng: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        placeholder="e.g. 72.8777"
                        className="w-full px-3.5 py-2.5 text-sm font-mono-tabular bg-white dark:bg-[#191d16] border border-[#465a24]/20 dark:border-[#9cb36b]/25"
                      />
                    </div>
                    <div>
                      <label className="block text-xs uppercase tracking-wider mb-1">Contact Phone</label>
                      <input
                        value={location.phone}
                        onChange={(e) => setLocation({ ...location, phone: e.target.value })}
                        placeholder="+91 98XXX XXXXX"
                        className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#191d16] border border-[#465a24]/20 dark:border-[#9cb36b]/25"
                      />
                    </div>
                  </div>

                  {mapsApiKey && (
                    <div className="space-y-2">
                      <div className="text-xs text-[#6f7866] dark:text-[#c5cbbd] flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#465a24] dark:text-[#9cb36b]" />
                        <span>Click anywhere on the map below to set CAFETINA&apos;s exact coordinates.</span>
                      </div>
                      <div className="h-[260px] w-full border border-[#465a24]/20 dark:border-[#9cb36b]/25 overflow-hidden">
                        <APIProvider apiKey={mapsApiKey} libraries={['marker']}>
                          <GoogleMap
                            defaultCenter={{
                              lat: location.lat ?? 28.6139,
                              lng: location.lng ?? 77.209,
                            }}
                            defaultZoom={location.lat !== null ? 15 : 4}
                            mapId="DEMO_MAP_ID"
                            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                            onClick={(ev) => {
                              const latLng = ev.detail.latLng;
                              if (latLng) {
                                setLocation((prev) => ({
                                  ...prev,
                                  lat: Number(latLng.lat.toFixed(6)),
                                  lng: Number(latLng.lng.toFixed(6)),
                                }));
                              }
                            }}
                            style={{ width: '100%', height: '100%' }}
                          >
                            {location.lat !== null && location.lng !== null && (
                              <AdvancedMarker position={{ lat: location.lat, lng: location.lng }}>
                                <Pin background="#465a24" borderColor="#1c2218" glyphColor="#ffffff" />
                              </AdvancedMarker>
                            )}
                          </GoogleMap>
                        </APIProvider>
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 px-6 py-3 text-xs uppercase tracking-wider font-semibold bg-[#465a24] dark:bg-[#9cb36b] text-white dark:text-[#121510] cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    <span>Save Location Configuration</span>
                  </button>
                </form>
              )}

              {tab === 'sheets' && (
                <div className="space-y-4">
                  <div>
                    <h3 className="font-display text-2xl font-semibold text-[#1c2218] dark:text-[#f7f8f3]">
                      Google Sheets Website &amp; Chatbot Sync
                    </h3>
                    <p className="text-xs text-[#4a5343] dark:text-[#c5cbbd] mt-1">
                      Create or connect a Google Sheet to sync your menu, customer orders, marble table reservations, and CAFIE AI concierge logs.
                    </p>
                  </div>
                  <GoogleSheetsPanel
                    menu={menu}
                    orders={orders}
                    reservations={reservations}
                    onImportMenuToWebsite={handleImportMenuFromSheet}
                  />
                </div>
              )}

              {tab === 'settings' && (
                <div className="space-y-8">
                  {/* Coupons */}
                  <div className="p-5 bg-[#f6f7f2] dark:bg-[#191d16] border border-[#465a24]/15 dark:border-[#9cb36b]/20 space-y-4">
                    <h3 className="font-display text-2xl font-semibold text-[#1c2218] dark:text-[#f7f8f3]">
                      Discount Coupons
                    </h3>
                    <form onSubmit={handleCreateCoupon} className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                      <input
                        required
                        value={couponCode}
                        onChange={(e) => setCouponCode(e.target.value)}
                        placeholder="CODE"
                        className="px-3 py-2 text-xs uppercase font-mono-tabular bg-white dark:bg-[#121510] border border-[#465a24]/20 dark:border-[#9cb36b]/25"
                      />
                      <select
                        value={couponType}
                        onChange={(e) => setCouponType(e.target.value as 'percent' | 'fixed')}
                        className="px-3 py-2 text-xs bg-white dark:bg-[#121510] border border-[#465a24]/20 dark:border-[#9cb36b]/25"
                      >
                        <option value="percent">Percent (%)</option>
                        <option value="fixed">Fixed (₹)</option>
                      </select>
                      <input
                        required
                        type="number"
                        value={couponValue}
                        onChange={(e) => setCouponValue(e.target.value)}
                        placeholder="Value"
                        className="px-3 py-2 text-xs font-mono-tabular bg-white dark:bg-[#121510] border border-[#465a24]/20 dark:border-[#9cb36b]/25"
                      />
                      <input
                        required
                        type="number"
                        value={couponMinOrder}
                        onChange={(e) => setCouponMinOrder(e.target.value)}
                        placeholder="Min Order (₹)"
                        className="px-3 py-2 text-xs font-mono-tabular bg-white dark:bg-[#121510] border border-[#465a24]/20 dark:border-[#9cb36b]/25"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 text-xs uppercase tracking-wider font-semibold bg-[#465a24] dark:bg-[#9cb36b] text-white dark:text-[#121510] cursor-pointer"
                      >
                        Add Coupon
                      </button>
                    </form>
                    <div className="space-y-2">
                      {coupons.map((c) => (
                        <div
                          key={c.code}
                          className="flex items-center justify-between text-xs py-2 border-b border-[#465a24]/12 dark:border-[#9cb36b]/12"
                        >
                          <div>
                            <strong className="font-mono-tabular text-[#465a24] dark:text-[#9cb36b]">
                              {c.code}
                            </strong>{' '}
                            — {c.description}
                          </div>
                          <button
                            onClick={() => handleDeleteCoupon(c.code)}
                            className="text-[#846a56] hover:text-red-500 cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Section 3D Backgrounds & CAFIE */}
                  <div className="p-5 bg-[#f6f7f2] dark:bg-[#191d16] border border-[#465a24]/15 dark:border-[#9cb36b]/20 space-y-4">
                    <h3 className="font-display text-2xl font-semibold text-[#1c2218] dark:text-[#f7f8f3]">
                      3D Section Atmospheres &amp; CAFIE Knowledge
                    </h3>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                      {(
                        [
                          ['heroGlow', 'Hero Accent Glow'],
                          ['coffeeWorldBg', 'Coffee World'],
                          ['dessertWorldBg', 'Dessert World'],
                          ['foodWorldBg', 'Food World'],
                          ['signatureWorldBg', 'Signature World'],
                        ] as const
                      ).map(([key, label]) => (
                        <label key={key} className="space-y-1">
                          <span className="block">{label}</span>
                          <input
                            type="color"
                            value={sectionThemes[key]}
                            onChange={(e) =>
                              setSectionThemes({ ...sectionThemes, [key]: e.target.value })
                            }
                            className="w-full h-9 cursor-pointer bg-white dark:bg-[#121510] border border-[#465a24]/20"
                          />
                        </label>
                      ))}
                    </div>

                    <div className="space-y-3 pt-2">
                      <div>
                        <label className="block text-xs uppercase tracking-wider mb-1">
                          CAFIE Greeting
                        </label>
                        <input
                          value={chatbotConfig.greeting}
                          onChange={(e) =>
                            setChatbotConfig({ ...chatbotConfig, greeting: e.target.value })
                          }
                          className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#121510] border border-[#465a24]/20 dark:border-[#9cb36b]/25"
                        />
                      </div>
                      <div>
                        <label className="block text-xs uppercase tracking-wider mb-1">
                          CAFIE Kitchen &amp; Store Notes
                        </label>
                        <textarea
                          rows={2}
                          value={chatbotConfig.storeNotes}
                          onChange={(e) =>
                            setChatbotConfig({ ...chatbotConfig, storeNotes: e.target.value })
                          }
                          className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#121510] border border-[#465a24]/20 dark:border-[#9cb36b]/25"
                        />
                      </div>
                    </div>

                    <button
                      onClick={handleSaveSettings}
                      className="inline-flex items-center gap-2 px-6 py-3 text-xs uppercase tracking-wider font-semibold bg-[#465a24] dark:bg-[#9cb36b] text-white dark:text-[#121510] cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      <span>Save Themes &amp; CAFIE Settings</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
