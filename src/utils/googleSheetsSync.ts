import {
  MENU_CATEGORIES,
  type MenuCategory,
  type MenuItem,
  type OrderRecord,
  type TableReservation,
} from '../types/cafetina';
import { getAccessToken } from './googleWorkspaceAuth';

export interface GoogleSheetsLinkConfig {
  spreadsheetId: string;
  spreadsheetTitle: string;
  spreadsheetUrl: string;
  selectedTab: string;
  tabs: string[];
  autoLogOrders: boolean;
  autoLogReservations: boolean;
  autoLogChats: boolean;
  lastSyncedAt?: string;
}

const SHEETS_CONFIG_KEY = 'cafetina_google_sheets_link_v1';
export const SHEETS_CONFIG_EVENT = 'cafetina-sheets-config-changed';

const DEFAULT_SHEETS_CONFIG: GoogleSheetsLinkConfig = {
  spreadsheetId: '',
  spreadsheetTitle: '',
  spreadsheetUrl: '',
  selectedTab: '',
  tabs: [],
  autoLogOrders: false,
  autoLogReservations: false,
  autoLogChats: false,
};

export function readSheetsConfig(): GoogleSheetsLinkConfig {
  if (typeof window === 'undefined') return { ...DEFAULT_SHEETS_CONFIG };
  try {
    const raw = window.localStorage.getItem(SHEETS_CONFIG_KEY);
    if (!raw) return { ...DEFAULT_SHEETS_CONFIG };
    const parsed = JSON.parse(raw) as Partial<GoogleSheetsLinkConfig>;
    return {
      ...DEFAULT_SHEETS_CONFIG,
      ...parsed,
      tabs: Array.isArray(parsed.tabs) ? parsed.tabs : [],
    };
  } catch {
    return { ...DEFAULT_SHEETS_CONFIG };
  }
}

export function saveSheetsConfig(next: GoogleSheetsLinkConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SHEETS_CONFIG_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(SHEETS_CONFIG_EVENT, { detail: next }));
  } catch {
    // Ignore storage errors
  }
}

export function clearSheetsConfig(): void {
  saveSheetsConfig({ ...DEFAULT_SHEETS_CONFIG });
}

export function extractSpreadsheetId(input: string): string | null {
  const clean = input.trim();
  if (!clean) return null;
  const urlMatch = clean.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch?.[1]) return urlMatch[1];
  if (/^[a-zA-Z0-9-_]{20,80}$/.test(clean)) return clean;
  return null;
}

export function buildSpreadsheetUrl(spreadsheetId: string): string {
  return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/edit`;
}

function escapeSheetTitleForA1(tabName: string): string {
  return `'${tabName.replace(/'/g, "''")}'`;
}

async function sheetsApiFetch<T>(
  accessToken: string,
  pathAndQuery: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets${pathAndQuery}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: { message?: string; status?: string };
  };
  if (!res.ok) {
    throw new Error(data.error?.message || `Google Sheets API error (${res.status})`);
  }
  return data as T;
}

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  tabs: string[];
}

export async function fetchSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMetadata> {
  const data = await sheetsApiFetch<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: { properties?: { title?: string } }[];
  }>(accessToken, `/${encodeURIComponent(spreadsheetId)}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties.title`);

  const tabs = (data.sheets || [])
    .map((s) => s.properties?.title || '')
    .filter(Boolean);

  return {
    spreadsheetId: data.spreadsheetId || spreadsheetId,
    title: data.properties?.title || 'CAFETINA Spreadsheet',
    spreadsheetUrl: data.spreadsheetUrl || buildSpreadsheetUrl(spreadsheetId),
    tabs,
  };
}

export async function readSheetTabRows(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  maxRows = 50
): Promise<string[][]> {
  if (!tabName) return [];
  const range = `${escapeSheetTitleForA1(tabName)}!A1:M${maxRows}`;
  const data = await sheetsApiFetch<{ values?: string[][] }>(
    accessToken,
    `/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}`
  );
  return Array.isArray(data.values) ? data.values : [];
}

async function ensureTabsExist(
  accessToken: string,
  spreadsheetId: string,
  desiredTabs: string[]
): Promise<string[]> {
  const meta = await fetchSpreadsheetMetadata(accessToken, spreadsheetId);
  const missing = desiredTabs.filter((t) => !meta.tabs.includes(t));
  if (missing.length > 0) {
    await sheetsApiFetch(accessToken, `/${encodeURIComponent(spreadsheetId)}:batchUpdate`, {
      method: 'POST',
      body: JSON.stringify({
        requests: missing.map((title) => ({
          addSheet: { properties: { title } },
        })),
      }),
    });
  }
  return [...meta.tabs, ...missing];
}

function menuToSheetRows(menu: MenuItem[]): (string | number)[][] {
  const headers = [
    'ID',
    'Dish Name',
    'Category',
    'Price (INR)',
    'Available',
    'Stock',
    'Dietary',
    'Allergens',
    'Description',
    'Image URL',
  ];
  const rows = menu.map((item) => [
    item.id,
    item.name,
    item.category,
    item.price,
    item.available ? 'TRUE' : 'FALSE',
    item.stock,
    item.dietary.join(', '),
    item.allergens.join(', '),
    item.description,
    item.imageUrl,
  ]);
  return [headers, ...rows];
}

function ordersToSheetRows(orders: OrderRecord[]): (string | number)[][] {
  const headers = [
    'Order ID',
    'Created At',
    'Customer Name',
    'Phone Last 4',
    'Verification Code',
    'Fulfillment',
    'Items',
    'Total (INR)',
    'Stage',
    'Payment Status',
  ];
  const rows = orders.map((o) => [
    o.id,
    o.createdAt,
    o.customerName,
    o.phoneLast4,
    o.verificationCode,
    o.fulfillmentType,
    o.items.map((i) => `${i.quantity}x ${i.name}`).join('; '),
    o.total,
    o.stage,
    o.paymentStatus,
  ]);
  return [headers, ...rows];
}

function reservationsToSheetRows(reservations: TableReservation[]): (string | number)[][] {
  const headers = [
    'Reservation ID',
    'Date',
    'Time Slot',
    'Guest Name',
    'Phone',
    'Party Size',
    'Seating Zone',
    'Status',
    'Notes',
  ];
  const rows = reservations.map((r) => [
    r.id,
    r.date,
    r.timeSlot,
    r.guestName,
    r.phone,
    r.guests,
    r.zone,
    r.status,
    r.notes || '',
  ]);
  return [headers, ...rows];
}

const CHATBOT_HEADERS = [
  'Timestamp',
  'Customer Question',
  'CAFIE Reply',
  'Referenced Dishes',
  'Mode',
];

export async function createCafetinaSpreadsheet(
  accessToken: string,
  payload: {
    title?: string;
    menu: MenuItem[];
    orders: OrderRecord[];
    reservations: TableReservation[];
  }
): Promise<SpreadsheetMetadata> {
  const created = await sheetsApiFetch<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: { properties?: { title?: string } }[];
  }>(accessToken, '', {
    method: 'POST',
    body: JSON.stringify({
      properties: {
        title: payload.title || 'CAFETINA Pasticceria & CAFIE Live Sync',
      },
      sheets: [
        { properties: { title: 'Menu', gridProperties: { frozenRowCount: 1 } } },
        { properties: { title: 'Orders', gridProperties: { frozenRowCount: 1 } } },
        { properties: { title: 'Reservations', gridProperties: { frozenRowCount: 1 } } },
        { properties: { title: 'Chatbot_Logs', gridProperties: { frozenRowCount: 1 } } },
      ],
    }),
  });

  const spreadsheetId = created.spreadsheetId;
  await sheetsApiFetch(accessToken, `/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`, {
    method: 'POST',
    body: JSON.stringify({
      valueInputOption: 'USER_ENTERED',
      data: [
        { range: `'Menu'!A1`, values: menuToSheetRows(payload.menu) },
        { range: `'Orders'!A1`, values: ordersToSheetRows(payload.orders) },
        { range: `'Reservations'!A1`, values: reservationsToSheetRows(payload.reservations) },
        { range: `'Chatbot_Logs'!A1`, values: [CHATBOT_HEADERS] },
      ],
    }),
  });

  return {
    spreadsheetId,
    title: created.properties?.title || 'CAFETINA Pasticceria & CAFIE Live Sync',
    spreadsheetUrl: created.spreadsheetUrl || buildSpreadsheetUrl(spreadsheetId),
    tabs: ['Menu', 'Orders', 'Reservations', 'Chatbot_Logs'],
  };
}

export async function syncWebsiteDataToSheet(
  accessToken: string,
  spreadsheetId: string,
  payload: {
    menu: MenuItem[];
    orders: OrderRecord[];
    reservations: TableReservation[];
  }
): Promise<SpreadsheetMetadata> {
  const tabs = await ensureTabsExist(accessToken, spreadsheetId, [
    'Menu',
    'Orders',
    'Reservations',
    'Chatbot_Logs',
  ]);

  await sheetsApiFetch(accessToken, `/${encodeURIComponent(spreadsheetId)}/values:batchClear`, {
    method: 'POST',
    body: JSON.stringify({
      ranges: [`'Menu'!A:J`, `'Orders'!A:J`, `'Reservations'!A:I`],
    }),
  });

  await sheetsApiFetch(accessToken, `/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`, {
    method: 'POST',
    body: JSON.stringify({
      valueInputOption: 'USER_ENTERED',
      data: [
        { range: `'Menu'!A1`, values: menuToSheetRows(payload.menu) },
        { range: `'Orders'!A1`, values: ordersToSheetRows(payload.orders) },
        { range: `'Reservations'!A1`, values: reservationsToSheetRows(payload.reservations) },
      ],
    }),
  });

  const existingChatRows = await readSheetTabRows(accessToken, spreadsheetId, 'Chatbot_Logs', 2);
  if (existingChatRows.length === 0) {
    await sheetsApiFetch(accessToken, `/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`, {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [{ range: `'Chatbot_Logs'!A1`, values: [CHATBOT_HEADERS] }],
      }),
    });
  }

  const meta = await fetchSpreadsheetMetadata(accessToken, spreadsheetId);
  return { ...meta, tabs };
}

function isSafeImagePath(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('/src/assets/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export async function importMenuFromSheetTab(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  existingMenu: MenuItem[]
): Promise<MenuItem[]> {
  const rows = await readSheetTabRows(accessToken, spreadsheetId, tabName, 100);
  if (rows.length < 2) {
    throw new Error(`No menu rows found in tab "${tabName}".`);
  }
  const imported: MenuItem[] = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const [idRaw, nameRaw, catRaw, priceRaw, availRaw, stockRaw, dietRaw, allergenRaw, descRaw, imgRaw] = row;
    const name = (nameRaw || '').trim();
    if (!name) continue;

    const id = (idRaw || name.toLowerCase().replace(/[^a-z0-9]+/g, '-')).trim();
    const existing = existingMenu.find((m) => m.id === id || m.name.toLowerCase() === name.toLowerCase());
    const matchedCat = MENU_CATEGORIES.find(
      (c) => c.toLowerCase() === (catRaw || '').trim().toLowerCase()
    ) as MenuCategory | undefined;
    const priceNum = Number(String(priceRaw || '').replace(/[^\d.]/g, ''));
    const stockNum = Number(String(stockRaw || '').replace(/[^\d]/g, ''));
    const available = availRaw ? !['false', '0', 'no', 'sold out'].includes(availRaw.trim().toLowerCase()) : true;

    imported.push({
      id,
      name,
      category: matchedCat || existing?.category || 'Desserts',
      price: Number.isFinite(priceNum) && priceNum >= 10 ? Math.round(priceNum) : existing?.price || 390,
      description: (descRaw || existing?.description || 'Freshly prepared at CAFETINA Pasticceria.').trim(),
      ingredients: existing?.ingredients || ['Artisanal Italian Ingredients'],
      dietary: dietRaw
        ? dietRaw.split(',').map((s) => s.trim()).filter(Boolean)
        : existing?.dietary || ['Vegetarian'],
      allergens: allergenRaw
        ? allergenRaw.split(',').map((s) => s.trim()).filter(Boolean)
        : existing?.allergens || ['See Kitchen'],
      imageUrl: isSafeImagePath((imgRaw || '').trim())
        ? imgRaw.trim()
        : existing?.imageUrl || '/src/assets/images/italian_tiramisu_classico_1796292070484.jpg',
      modelType: existing?.modelType || 'pastry_dome',
      viewerTheme: existing?.viewerTheme || 'espresso-amber',
      customizations: existing?.customizations,
      featured: existing?.featured,
      calories: existing?.calories,
      stock: Number.isFinite(stockNum) ? Math.max(0, stockNum) : existing?.stock ?? 20,
      available,
    });
  }
  if (imported.length === 0) {
    throw new Error(`No valid menu items could be parsed from "${tabName}".`);
  }
  return imported;
}

async function ensureHeadersAndAppend(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  headers: (string | number)[],
  row: (string | number)[]
): Promise<void> {
  await ensureTabsExist(accessToken, spreadsheetId, [tabName]);
  const existing = await readSheetTabRows(accessToken, spreadsheetId, tabName, 2);
  if (existing.length === 0) {
    await sheetsApiFetch(
      accessToken,
      `/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`${escapeSheetTitleForA1(tabName)}!A1`)}?valueInputOption=USER_ENTERED`,
      {
        method: 'PUT',
        body: JSON.stringify({ values: [headers] }),
      }
    );
  }
  await sheetsApiFetch(
    accessToken,
    `/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`${escapeSheetTitleForA1(tabName)}!A1`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      body: JSON.stringify({ values: [row] }),
    }
  );
}

export async function tryAppendOrderToConnectedSheet(order: OrderRecord): Promise<boolean> {
  const cfg = readSheetsConfig();
  if (!cfg.spreadsheetId || !cfg.autoLogOrders) return false;
  const token = await getAccessToken();
  if (!token) return false;
  try {
    const [, row] = ordersToSheetRows([order]);
    await ensureHeadersAndAppend(token, cfg.spreadsheetId, 'Orders', ordersToSheetRows([])[0], row);
    return true;
  } catch {
    return false;
  }
}

export async function tryAppendReservationToConnectedSheet(
  reservation: TableReservation
): Promise<boolean> {
  const cfg = readSheetsConfig();
  if (!cfg.spreadsheetId || !cfg.autoLogReservations) return false;
  const token = await getAccessToken();
  if (!token) return false;
  try {
    const [, row] = reservationsToSheetRows([reservation]);
    await ensureHeadersAndAppend(
      token,
      cfg.spreadsheetId,
      'Reservations',
      reservationsToSheetRows([])[0],
      row
    );
    return true;
  } catch {
    return false;
  }
}

export async function tryAppendChatLogToConnectedSheet(entry: {
  userMessage: string;
  assistantReply: string;
  itemsText: string;
  mode: string;
}): Promise<boolean> {
  const cfg = readSheetsConfig();
  if (!cfg.spreadsheetId || !cfg.autoLogChats) return false;
  const token = await getAccessToken();
  if (!token) return false;
  try {
    await ensureHeadersAndAppend(token, cfg.spreadsheetId, 'Chatbot_Logs', CHATBOT_HEADERS, [
      new Date().toISOString(),
      entry.userMessage.slice(0, 500),
      entry.assistantReply.slice(0, 1200),
      entry.itemsText,
      entry.mode,
    ]);
    return true;
  } catch {
    return false;
  }
}

export async function readConnectedSheetContextForChatbot(): Promise<string> {
  const cfg = readSheetsConfig();
  if (!cfg.spreadsheetId) return '';
  const token = await getAccessToken();
  if (!token) return '';
  try {
    const targetTab = cfg.selectedTab || cfg.tabs[0];
    if (!targetTab) return '';
    const rows = await readSheetTabRows(token, cfg.spreadsheetId, targetTab, 35);
    if (rows.length === 0) return '';
    const formatted = rows
      .map((r) => r.map((cell) => String(cell || '').trim()).join(' | '))
      .filter((line) => line.replace(/\|/g, '').trim().length > 0)
      .join('\n')
      .slice(0, 3500);
    return `Connected Google Sheet "${cfg.spreadsheetTitle}" (Tab: ${targetTab}):\n${formatted}`;
  } catch {
    return '';
  }
}
