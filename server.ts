import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { GoogleGenAI, Type, type FunctionDeclaration } from '@google/genai';
import { loadStore, saveStore } from './server/store.ts';
import {
  MENU_CATEGORIES,
  ORDER_STAGES,
  type CafeLocationConfig,
  type CartItem,
  type FulfillmentType,
  type MenuItem,
  type OrderRecord,
  type OrderStage,
  type SectionThemeConfig,
  type TableReservation,
} from './src/types/cafetina.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
const DEFAULT_ZAPIER_WEBHOOK_URL = 'https://hooks.zapier.com/hooks/catch/29677095/4r5h113/';

function getZapierWebhookUrl(): string {
  const raw = process.env.ZAPIER_WEBHOOK_URL?.trim();
  if (raw && raw.startsWith('https://hooks.zapier.com/')) {
    return raw;
  }
  return DEFAULT_ZAPIER_WEBHOOK_URL;
}

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sha256Buffer(input: string): Buffer {
  return crypto.createHash('sha256').update(input, 'utf8').digest();
}

function hashPasscode(passcode: string, salt: string): string {
  return crypto.scryptSync(passcode, salt, 64).toString('hex');
}

function signAdminToken(): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'admin',
      exp: Date.now() + 12 * 60 * 60 * 1000,
      nonce: crypto.randomBytes(8).toString('hex'),
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    return decoded.role === 'admin' && typeof decoded.exp === 'number' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!verifyAdminToken(token)) {
    res.status(401).json({ error: 'Invalid or expired admin session.' });
    return;
  }
  next();
}

function isRazorpayConfigured(): boolean {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  return Boolean(keyId && keySecret);
}

function sanitizeOrderForClient(order: OrderRecord) {
  return {
    id: order.id,
    customerName: order.customerName,
    phoneLast4: order.phoneLast4,
    verificationCode: order.verificationCode,
    fulfillmentType: order.fulfillmentType,
    tableNumber: order.tableNumber,
    pickupTime: order.pickupTime,
    deliveryAddress: order.deliveryAddress,
    items: order.items,
    subtotal: order.subtotal,
    discount: order.discount,
    couponCode: order.couponCode,
    tax: order.tax,
    deliveryFee: order.deliveryFee,
    total: order.total,
    stage: order.stage,
    estimatedMinutes: order.estimatedMinutes,
    paymentStatus: order.paymentStatus,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '20mb' }));
  app.use('/uploads', express.static(UPLOADS_DIR));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'cafetina' });
  });

  app.get('/api/bootstrap', (_req, res) => {
    const store = loadStore();
    res.json({
      menu: store.menu,
      coupons: store.coupons.filter((c) => c.active),
      location: store.location,
      sectionThemes: store.sectionThemes,
      chatbotConfig: store.chatbotConfig,
      razorpayEnabled: isRazorpayConfigured(),
      razorpayKeyId: isRazorpayConfigured() ? process.env.RAZORPAY_KEY_ID : null,
    });
  });

  // Order Creation & Authoritative Pricing
  app.post('/api/orders', async (req, res) => {
    try {
      const {
        customerName,
        phone,
        fulfillmentType,
        tableNumber,
        pickupTime,
        deliveryAddress,
        couponCode,
        items,
      } = req.body as {
        customerName?: string;
        phone?: string;
        fulfillmentType?: FulfillmentType;
        tableNumber?: string;
        pickupTime?: string;
        deliveryAddress?: string;
        couponCode?: string;
        items?: Pick<CartItem, 'menuItemId' | 'quantity' | 'selectedOptions' | 'specialInstructions'>[];
      };

      if (!customerName || typeof customerName !== 'string' || customerName.trim().length < 2) {
        res.status(400).json({ error: 'Please provide your name.' });
        return;
      }
      const digits = (phone || '').replace(/\D/g, '');
      if (digits.length < 4) {
        res.status(400).json({ error: 'Please provide a valid phone number (at least 4 digits).' });
        return;
      }
      if (!fulfillmentType || !['dine-in', 'pickup', 'delivery'].includes(fulfillmentType)) {
        res.status(400).json({ error: 'Invalid fulfillment type.' });
        return;
      }
      if (fulfillmentType === 'dine-in' && (!tableNumber || !tableNumber.trim())) {
        res.status(400).json({ error: 'Table number is required for dine-in orders.' });
        return;
      }
      if (fulfillmentType === 'delivery' && (!deliveryAddress || deliveryAddress.trim().length < 5)) {
        res.status(400).json({ error: 'Delivery address is required for home delivery.' });
        return;
      }
      if (!Array.isArray(items) || items.length === 0) {
        res.status(400).json({ error: 'Your cart is empty.' });
        return;
      }

      const store = loadStore();
      const computedItems: OrderRecord['items'] = [];
      let subtotal = 0;

      for (const reqItem of items) {
        const qty = Number(reqItem.quantity);
        if (!Number.isInteger(qty) || qty < 1 || qty > 50) {
          res.status(400).json({ error: 'Invalid item quantity.' });
          return;
        }

        if (reqItem.menuItemId === 'dolce-tasting-box') {
          const itemIds = String(reqItem.selectedOptions?.Items || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 3);
          if (itemIds.length !== 3) {
            res.status(400).json({ error: 'Select 3 creations for your Dolce Tasting Box.' });
            return;
          }
          let boxRaw = 0;
          const resolvedNames: string[] = [];
          for (const id of itemIds) {
            const boxEntry = store.menu.find((m) => m.id === id);
            if (!boxEntry || !boxEntry.available || boxEntry.stock < qty) {
              res.status(400).json({ error: `Tasting box item "${id}" is currently unavailable.` });
              return;
            }
            boxRaw += boxEntry.price;
            resolvedNames.push(boxEntry.name);
          }
          const unitPrice = Math.max(450, Math.round(boxRaw - 150));
          subtotal += unitPrice * qty;
          computedItems.push({
            menuItemId: 'dolce-tasting-box',
            name: 'La Scatola Dolce (3-Piece Pasticceria Flight)',
            quantity: qty,
            unitPrice,
            selectedOptions: {
              Selection: resolvedNames.join(' · '),
              Items: itemIds.join(','),
            },
            specialInstructions: String(reqItem.specialInstructions || '').slice(0, 240),
          });
          continue;
        }

        const menuEntry = store.menu.find((m) => m.id === reqItem.menuItemId);
        if (!menuEntry || !menuEntry.available) {
          res.status(400).json({ error: `Item "${reqItem.menuItemId}" is currently unavailable.` });
          return;
        }
        if (menuEntry.stock < qty) {
          res.status(400).json({ error: `Only ${menuEntry.stock} left in stock for ${menuEntry.name}.` });
          return;
        }

        let unitPrice = menuEntry.price;
        const safeOptions: Record<string, string> = {};
        if (menuEntry.customizations && reqItem.selectedOptions) {
          for (const group of menuEntry.customizations) {
            const chosen = reqItem.selectedOptions[group.name];
            const foundOpt = group.options.find((o) => o.label === chosen) || group.options[0];
            if (foundOpt) {
              safeOptions[group.name] = foundOpt.label;
              unitPrice += foundOpt.priceDelta;
            }
          }
        }
        unitPrice = Math.max(10, Math.round(unitPrice));
        subtotal += unitPrice * qty;
        computedItems.push({
          menuItemId: menuEntry.id,
          name: menuEntry.name,
          quantity: qty,
          unitPrice,
          selectedOptions: safeOptions,
          specialInstructions: String(reqItem.specialInstructions || '').slice(0, 240),
        });
      }

      subtotal = Math.round(subtotal);
      let discount = 0;
      let appliedCoupon: string | undefined;

      if (couponCode && typeof couponCode === 'string' && couponCode.trim()) {
        const cleanCode = couponCode.trim().toUpperCase();
        const coupon = store.coupons.find((c) => c.code === cleanCode && c.active);
        if (!coupon) {
          res.status(400).json({ error: `Coupon "${cleanCode}" is invalid or inactive.` });
          return;
        }
        if (subtotal < coupon.minOrder) {
          res.status(400).json({
            error: `Coupon "${cleanCode}" requires a minimum order of ₹${coupon.minOrder.toLocaleString('en-IN')}.`,
          });
          return;
        }
        discount =
          coupon.type === 'percent'
            ? Math.round((subtotal * coupon.value) / 100)
            : Math.round(Math.min(subtotal, coupon.value));
        appliedCoupon = coupon.code;
      }

      const discountedSubtotal = Math.max(0, subtotal - discount);
      const tax = Math.round(discountedSubtotal * 0.05);
      const deliveryFee = fulfillmentType === 'delivery' && discountedSubtotal < 1500 ? 60 : 0;
      const total = Math.round(discountedSubtotal + tax + deliveryFee);

      // Decrement inventory
      for (const ci of computedItems) {
        if (ci.menuItemId === 'dolce-tasting-box') {
          const boxIds = String(ci.selectedOptions.Items || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
          for (const bid of boxIds) {
            const boxEntry = store.menu.find((m) => m.id === bid);
            if (boxEntry) {
              boxEntry.stock = Math.max(0, boxEntry.stock - ci.quantity);
            }
          }
          continue;
        }
        const entry = store.menu.find((m) => m.id === ci.menuItemId);
        if (entry) {
          entry.stock = Math.max(0, entry.stock - ci.quantity);
        }
      }

      const orderId = `CAF-${crypto.randomInt(100000, 999999)}`;
      const verificationCode = String(crypto.randomInt(1000, 9999));
      const now = new Date().toISOString();

      const newOrder: OrderRecord = {
        id: orderId,
        customerName: customerName.trim().slice(0, 80),
        phone: digits,
        phoneLast4: digits.slice(-4),
        verificationCode,
        fulfillmentType,
        tableNumber: fulfillmentType === 'dine-in' ? String(tableNumber).trim().slice(0, 20) : undefined,
        pickupTime: fulfillmentType === 'pickup' ? String(pickupTime || 'ASAP (15-20 min)').slice(0, 40) : undefined,
        deliveryAddress: fulfillmentType === 'delivery' ? String(deliveryAddress).trim().slice(0, 240) : undefined,
        items: computedItems,
        subtotal,
        discount,
        couponCode: appliedCoupon,
        tax,
        deliveryFee,
        total,
        stage: 'Order Received',
        estimatedMinutes: fulfillmentType === 'delivery' ? 32 : 16,
        paymentStatus: 'pending',
        createdAt: now,
        updatedAt: now,
      };

      store.orders.unshift(newOrder);
      saveStore(store);

      // Optional real Razorpay Order creation
      let razorpayOrder: { id: string; amount: number; currency: string } | null = null;
      if (isRazorpayConfigured()) {
        const keyId = process.env.RAZORPAY_KEY_ID!;
        const keySecret = process.env.RAZORPAY_KEY_SECRET!;
        const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
        const rpRes = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: Math.round(total * 100),
            currency: 'INR',
            receipt: orderId,
          }),
        });
        if (rpRes.ok) {
          razorpayOrder = (await rpRes.json()) as { id: string; amount: number; currency: string };
        }
      }

      res.status(201).json({
        order: sanitizeOrderForClient(newOrder),
        razorpayOrder,
        razorpayEnabled: isRazorpayConfigured(),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Unable to create order.' });
    }
  });

  app.post('/api/payments/razorpay/verify', (req, res) => {
    const { orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body as {
      orderId?: string;
      razorpay_order_id?: string;
      razorpay_payment_id?: string;
      razorpay_signature?: string;
    };

    if (!isRazorpayConfigured()) {
      res.status(400).json({ error: 'Razorpay is not configured on the server.' });
      return;
    }
    if (!orderId || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      res.status(400).json({ error: 'Missing payment verification parameters.' });
      return;
    }

    const expectedSig = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET!)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    const a = Buffer.from(expectedSig, 'utf8');
    const b = Buffer.from(razorpay_signature, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(400).json({ error: 'Payment signature verification failed.' });
      return;
    }

    const store = loadStore();
    const order = store.orders.find((o) => o.id === orderId);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    order.paymentStatus = 'paid_razorpay';
    order.paymentId = razorpay_payment_id;
    order.stage = 'Order Confirmed';
    order.updatedAt = new Date().toISOString();
    saveStore(store);

    res.json({ order: sanitizeOrderForClient(order) });
  });

  app.post('/api/payments/sandbox/confirm', (req, res) => {
    const { orderId, verificationCode } = req.body as { orderId?: string; verificationCode?: string };
    const store = loadStore();
    const order = store.orders.find((o) => o.id === orderId);
    if (!order || order.verificationCode !== verificationCode) {
      res.status(404).json({ error: 'Order verification failed.' });
      return;
    }
    order.paymentStatus = 'paid_sandbox';
    order.paymentId = `sandbox_${crypto.randomBytes(4).toString('hex')}`;
    order.stage = 'Order Confirmed';
    order.updatedAt = new Date().toISOString();
    saveStore(store);

    res.json({ order: sanitizeOrderForClient(order) });
  });

  // Live Order Tracking (Verified by Order ID + phoneLast4 or verificationCode)
  app.post('/api/orders/track', (req, res) => {
    const { orderId, verification } = req.body as { orderId?: string; verification?: string };
    if (!orderId || !verification) {
      res.status(400).json({ error: 'Order ID and phone last 4 digits (or verification code) are required.' });
      return;
    }
    const cleanId = orderId.trim().toUpperCase();
    const cleanVer = verification.trim();
    const store = loadStore();
    const order = store.orders.find((o) => o.id === cleanId);
    if (!order || (order.phoneLast4 !== cleanVer && order.verificationCode !== cleanVer)) {
      res.status(404).json({ error: 'No matching order found with that verification code or phone digits.' });
      return;
    }
    res.json({ order: sanitizeOrderForClient(order) });
  });

  // CAFIE AI Chatbot via @google/genai (Server-side only)
  app.post('/api/chat', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'Gemini API key is not configured. Please check Settings > Secrets.',
        });
        return;
      }

      const { messages, sheetContext } = req.body as {
        messages?: { role: 'user' | 'assistant'; text: string }[];
        sheetContext?: string;
      };

      if (!Array.isArray(messages) || messages.length === 0) {
        res.status(400).json({ error: 'Chat message is required.' });
        return;
      }

      const cleanSheetContext =
        typeof sheetContext === 'string' ? sheetContext.trim().slice(0, 3500) : '';

      const store = loadStore();
      const menuSummary = store.menu.map((item) => ({
        id: item.id,
        name: item.name,
        category: item.category,
        price: item.price,
        available: item.available && item.stock > 0,
        stock: item.stock,
        description: item.description,
        ingredients: item.ingredients,
        dietary: item.dietary,
        allergens: item.allergens,
      }));

      const locationSummary = store.location.configured
        ? {
            configured: true,
            name: store.location.name,
            address: store.location.address,
            lat: store.location.lat,
            lng: store.location.lng,
            phone: store.location.phone,
            openingHours: store.location.openingHours,
            googleMapsUrl:
              store.location.lat !== null && store.location.lng !== null
                ? `https://www.google.com/maps/search/?api=1&query=${store.location.lat},${store.location.lng}`
                : undefined,
          }
        : {
            configured: false,
            openingHours: store.location.openingHours,
            note: 'The café street address and map coordinates have not been published by the owner yet.',
          };

      const orderLookupTool: FunctionDeclaration = {
        name: 'verify_and_get_order_status',
        description:
          'Verify a customer order using their Order ID (e.g. CAF-123456) and their 4-digit phone suffix or 4-digit verification code, and return live order status.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            orderId: {
              type: Type.STRING,
              description: 'The CAFETINA order ID, e.g. CAF-123456.',
            },
            verificationCodeOrPhoneLast4: {
              type: Type.STRING,
              description: 'Either the 4-digit verification code or the last 4 digits of the phone number used at checkout.',
            },
          },
          required: ['orderId', 'verificationCodeOrPhoneLast4'],
        },
      };

      const systemInstruction = `You are ${store.chatbotConfig.name}, the Italian pasticceria and caffè concierge for CAFETINA.
Tone: Warm, refined, attentive, concise (2-4 crisp sentences unless a full menu comparison is requested).
Strict Grounding Rules:
1. ONLY reference menu items, prices, availability, stock, ingredients, dietary labels, and allergens from the LIVE MENU DATA below. NEVER invent prices, dishes, or allergen claims.
2. If an item has available: false, clearly state it is currently sold out and suggest an available alternative from the menu.
3. For location or opening hours, use ONLY the LOCATION DATA below. If configured is false, tell the customer the address is currently being updated by the café owner and share the opening hours.
4. To look up an order status, ALWAYS ask for BOTH the Order ID and either the last 4 digits of their phone number or 4-digit verification code, then call verify_and_get_order_status. Never reveal order details without verification.
5. ALL prices are in Indian Rupees (INR / ₹). When recommending specific pastries, desserts, dishes, or drinks, include their exact name and exact price in ₹ (e.g. ₹490).
6. Store notes from owner: ${store.chatbotConfig.storeNotes}

LIVE MENU DATA:
${JSON.stringify(menuSummary)}

LOCATION DATA:
${JSON.stringify(locationSummary)}

ACTIVE PROMO CODES:
${JSON.stringify(store.coupons.filter((c) => c.active).map((c) => ({ code: c.code, description: c.description })))}
${cleanSheetContext ? `\nCONNECTED GOOGLE SHEET DATA (use this live spreadsheet context when helpful):\n${cleanSheetContext}` : ''}`;

      const historyContents = messages.slice(-12).map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.text }],
      }));

      const geminiModel = process.env.GEMINI_MODEL || 'gemini-4-hydrogen';

      let response = await ai.models.generateContent({
        model: geminiModel,
        contents: historyContents,
        config: {
          systemInstruction,
          tools: [{ functionDeclarations: [orderLookupTool] }],
        },
      });

      // Handle tool call if CAFIE invoked verify_and_get_order_status
      if (response.functionCalls && response.functionCalls.length > 0) {
        const call = response.functionCalls[0];
        if (call.name === 'verify_and_get_order_status') {
          const args = (call.args || {}) as {
            orderId?: string;
            verificationCodeOrPhoneLast4?: string;
          };
          const cleanId = String(args.orderId || '').trim().toUpperCase();
          const cleanVer = String(args.verificationCodeOrPhoneLast4 || '').trim();
          const matchedOrder = store.orders.find((o) => o.id === cleanId);
          let toolResult: Record<string, unknown>;
          if (
            matchedOrder &&
            (matchedOrder.phoneLast4 === cleanVer || matchedOrder.verificationCode === cleanVer)
          ) {
            toolResult = {
              verified: true,
              order: sanitizeOrderForClient(matchedOrder),
            };
          } else {
            toolResult = {
              verified: false,
              error: 'Verification failed or order not found. Please double-check the Order ID and last 4 digits of your phone number.',
            };
          }

          response = await ai.models.generateContent({
            model: geminiModel,
            contents: [
              ...historyContents,
              {
                role: 'model',
                parts: [{ functionCall: call }],
              },
              {
                role: 'user',
                parts: [
                  {
                    functionResponse: {
                      name: call.name,
                      response: toolResult,
                    },
                  },
                ],
              },
            ],
            config: {
              systemInstruction,
            },
          });
        }
      }

      const replyText = (response.text || '').trim();
      if (!replyText) {
        res.status(502).json({ error: 'CAFIE did not return a response. Please try again.' });
        return;
      }

      // Identify mentioned menu items so UI can render quick "View 3D" / "Add" shortcuts
      const mentionedItemIds = store.menu
        .filter((item) => replyText.toLowerCase().includes(item.name.toLowerCase()))
        .slice(0, 3)
        .map((item) => item.id);

      res.json({
        reply: replyText,
        mentionedItemIds,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Chat service error.';
      res.status(500).json({ error: msg });
    }
  });

  // Admin Authentication
  app.get('/api/admin/status', (_req, res) => {
    const store = loadStore();
    const envConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    res.json({
      envConfigured,
      needsSetup: !envConfigured && !store.adminAuth,
    });
  });

  app.post('/api/admin/bootstrap', (req, res) => {
    const envPass = process.env.ADMIN_PASSCODE?.trim();
    if (envPass) {
      res.status(409).json({ error: 'Admin passcode is already managed via environment configuration.' });
      return;
    }
    const store = loadStore();
    if (store.adminAuth) {
      res.status(409).json({ error: 'Admin passcode has already been claimed. Please sign in.' });
      return;
    }
    const { passcode } = req.body as { passcode?: string };
    if (!passcode || typeof passcode !== 'string' || passcode.trim().length < 6) {
      res.status(400).json({ error: 'Choose an admin passcode of at least 6 characters.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const passcodeHash = hashPasscode(passcode.trim(), salt);
    store.adminAuth = {
      passcodeHash,
      salt,
      claimedAt: new Date().toISOString(),
    };
    saveStore(store);
    res.json({ token: signAdminToken() });
  });

  app.post('/api/admin/login', (req, res) => {
    const { passcode } = req.body as { passcode?: string };
    if (!passcode || typeof passcode !== 'string') {
      res.status(400).json({ error: 'Passcode is required.' });
      return;
    }
    const envPass = process.env.ADMIN_PASSCODE?.trim();
    if (envPass) {
      const a = sha256Buffer(passcode.trim());
      const b = sha256Buffer(envPass);
      if (!crypto.timingSafeEqual(a, b)) {
        res.status(401).json({ error: 'Incorrect admin passcode.' });
        return;
      }
      res.json({ token: signAdminToken() });
      return;
    }

    const store = loadStore();
    if (!store.adminAuth) {
      res.status(400).json({ error: 'Admin passcode has not been set up yet.' });
      return;
    }
    const candidateHash = hashPasscode(passcode.trim(), store.adminAuth.salt);
    const a = Buffer.from(candidateHash, 'hex');
    const b = Buffer.from(store.adminAuth.passcodeHash, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(401).json({ error: 'Incorrect admin passcode.' });
      return;
    }
    res.json({ token: signAdminToken() });
  });

  // Public Table Reservation Endpoint
  app.post('/api/reservations', (req, res) => {
    const { guestName, phone, guests, zone, date, timeSlot, notes } = req.body as Partial<TableReservation>;
    if (!guestName || guestName.trim().length < 2) {
      res.status(400).json({ error: 'Please enter guest full name.' });
      return;
    }
    const digits = String(phone || '').replace(/\D/g, '');
    if (digits.length < 6) {
      res.status(400).json({ error: 'Please enter a valid contact phone number.' });
      return;
    }
    const validZones: TableReservation['zone'][] = [
      'Marble Salon',
      'Olive Courtyard Terrace',
      'Espresso Counter',
    ];
    const safeZone = zone && validZones.includes(zone) ? zone : 'Marble Salon';
    const partySize = Math.min(10, Math.max(1, Number(guests) || 2));
    if (!date || !timeSlot) {
      res.status(400).json({ error: 'Please select date and seating time.' });
      return;
    }

    const store = loadStore();
    const reservation: TableReservation = {
      id: `RES-${crypto.randomInt(1000, 9999)}`,
      guestName: guestName.trim().slice(0, 80),
      phone: digits.slice(0, 16),
      guests: partySize,
      zone: safeZone,
      date: String(date).slice(0, 20),
      timeSlot: String(timeSlot).slice(0, 50),
      notes: notes ? String(notes).trim().slice(0, 200) : '',
      status: 'Confirmed',
      createdAt: new Date().toISOString(),
    };
    store.reservations.unshift(reservation);
    saveStore(store);
    res.status(201).json({ reservation });
  });

  // Non-blocking Zapier Webhook Proxy (prevents browser CORS issues & never slows checkout)
  app.post('/api/integrations/zapier', (req, res) => {
    const body = req.body as Record<string, unknown> | null;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      res.status(400).json({ error: 'Invalid webhook payload.' });
      return;
    }

    const eventType = String(body.event_type || '');
    if (!['order_completed', 'reservation_submitted', 'concierge_message'].includes(eventType)) {
      res.status(400).json({ error: 'Unsupported webhook event_type.' });
      return;
    }

    const flatPayload: Record<string, string | number | boolean> = {};
    for (const [key, val] of Object.entries(body).slice(0, 40)) {
      if (typeof val === 'string') {
        flatPayload[key] = val.slice(0, 1500);
      } else if (typeof val === 'number' && Number.isFinite(val)) {
        flatPayload[key] = val;
      } else if (typeof val === 'boolean') {
        flatPayload[key] = val;
      } else if (val !== null && val !== undefined) {
        flatPayload[key] = String(val).slice(0, 1500);
      }
    }

    // Respond immediately so checkout/booking/chat never blocks on external webhook latency
    res.status(202).json({ ok: true, forwarded: true });

    const webhookUrl = getZapierWebhookUrl();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);

    fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(flatPayload),
      signal: controller.signal,
    })
      .catch(() => {
        // Swallow transient Zapier network/timeout errors silently
      })
      .finally(() => clearTimeout(timer));
  });

  // Protected Admin Endpoints
  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    const store = loadStore();
    const totalRevenue = Number(
      store.orders.reduce((sum, o) => sum + o.total, 0).toFixed(2)
    );
    const activeOrdersCount = store.orders.filter((o) => o.stage !== 'Completed').length;
    const lowStockItems = store.menu.filter((m) => m.stock <= 10);

    res.json({
      orders: store.orders.map(sanitizeOrderForClient),
      reservations: store.reservations || [],
      menu: store.menu,
      coupons: store.coupons,
      location: store.location,
      sectionThemes: store.sectionThemes,
      chatbotConfig: store.chatbotConfig,
      analytics: {
        totalRevenue,
        totalOrders: store.orders.length,
        activeOrdersCount,
        averageOrderValue:
          store.orders.length > 0 ? Number((totalRevenue / store.orders.length).toFixed(2)) : 0,
        lowStockCount: lowStockItems.length,
      },
    });
  });

  app.post('/api/admin/upload', requireAdmin, (req, res) => {
    const { filename, dataBase64, kind } = req.body as {
      filename?: string;
      dataBase64?: string;
      kind?: 'image' | 'model';
    };

    if (!filename || !dataBase64 || !['image', 'model'].includes(String(kind))) {
      res.status(400).json({ error: 'Missing file payload.' });
      return;
    }

    const ext = path.extname(path.basename(filename)).toLowerCase();
    const allowedExts = kind === 'image' ? ['.jpg', '.jpeg', '.png', '.webp'] : ['.glb', '.gltf'];
    if (!allowedExts.includes(ext)) {
      res.status(400).json({ error: `Unsupported file type. Allowed: ${allowedExts.join(', ')}` });
      return;
    }

    const cleanBase64 = dataBase64.includes(',') ? dataBase64.split(',')[1] : dataBase64;
    const buffer = Buffer.from(cleanBase64, 'base64');
    if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
      res.status(400).json({ error: 'File must be between 1 byte and 15MB.' });
      return;
    }

    const safeName = `${kind}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`;
    const targetPath = path.resolve(UPLOADS_DIR, safeName);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid upload path.' });
      return;
    }

    fs.writeFileSync(targetPath, buffer);
    res.json({ url: `/uploads/${safeName}` });
  });

  app.post('/api/admin/menu', requireAdmin, (req, res) => {
    const item = req.body as Partial<MenuItem>;
    if (!item.name || !item.category || !MENU_CATEGORIES.includes(item.category) || typeof item.price !== 'number') {
      res.status(400).json({ error: 'Valid name, category, and numeric price are required.' });
      return;
    }
    const store = loadStore();
    const newItem: MenuItem = {
      id: `${item.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${crypto.randomBytes(2).toString('hex')}`,
      name: item.name.trim().slice(0, 80),
      category: item.category,
      price: Math.round(Math.max(10, item.price)),
      description: String(item.description || '').slice(0, 400),
      ingredients: Array.isArray(item.ingredients) ? item.ingredients.slice(0, 20) : [],
      dietary: Array.isArray(item.dietary) ? item.dietary.slice(0, 10) : [],
      allergens: Array.isArray(item.allergens) ? item.allergens.slice(0, 10) : ['None'],
      imageUrl: String(item.imageUrl || '/src/assets/images/italian_tiramisu_classico_1796292070484.jpg'),
      modelType: item.modelType || 'espresso_cup',
      customModelUrl: item.customModelUrl || undefined,
      viewerTheme: item.viewerTheme || 'espresso-amber',
      stock: typeof item.stock === 'number' ? Math.max(0, Math.floor(item.stock)) : 25,
      available: item.available ?? true,
      featured: Boolean(item.featured),
      calories: typeof item.calories === 'number' ? item.calories : undefined,
    };
    store.menu.unshift(newItem);
    saveStore(store);
    res.status(201).json({ item: newItem, menu: store.menu });
  });

  app.put('/api/admin/menu/:id', requireAdmin, (req, res) => {
    const { id } = req.params;
    const updates = req.body as Partial<MenuItem>;
    const store = loadStore();
    const idx = store.menu.findIndex((m) => m.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Menu item not found.' });
      return;
    }
    const current = store.menu[idx];
    store.menu[idx] = {
      ...current,
      name: updates.name ? updates.name.trim().slice(0, 80) : current.name,
      category: updates.category && MENU_CATEGORIES.includes(updates.category) ? updates.category : current.category,
      price: typeof updates.price === 'number' ? Number(Math.max(0.5, updates.price).toFixed(2)) : current.price,
      description: typeof updates.description === 'string' ? updates.description.slice(0, 400) : current.description,
      ingredients: Array.isArray(updates.ingredients) ? updates.ingredients : current.ingredients,
      dietary: Array.isArray(updates.dietary) ? updates.dietary : current.dietary,
      allergens: Array.isArray(updates.allergens) ? updates.allergens : current.allergens,
      imageUrl: typeof updates.imageUrl === 'string' && updates.imageUrl ? updates.imageUrl : current.imageUrl,
      modelType: updates.modelType || current.modelType,
      customModelUrl: updates.customModelUrl !== undefined ? updates.customModelUrl : current.customModelUrl,
      viewerTheme: updates.viewerTheme || current.viewerTheme,
      stock: typeof updates.stock === 'number' ? Math.max(0, Math.floor(updates.stock)) : current.stock,
      available: typeof updates.available === 'boolean' ? updates.available : current.available,
      featured: typeof updates.featured === 'boolean' ? updates.featured : current.featured,
    };
    saveStore(store);
    res.json({ item: store.menu[idx], menu: store.menu });
  });

  app.delete('/api/admin/menu/:id', requireAdmin, (req, res) => {
    const { id } = req.params;
    const store = loadStore();
    store.menu = store.menu.filter((m) => m.id !== id);
    saveStore(store);
    res.json({ menu: store.menu });
  });

  app.put('/api/admin/menu/bulk', requireAdmin, (req, res) => {
    const { items } = req.body as { items?: Partial<MenuItem>[] };
    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: 'At least one valid menu item is required.' });
      return;
    }
    const store = loadStore();
    const sanitized: MenuItem[] = [];
    for (const raw of items.slice(0, 100)) {
      if (!raw.name || !raw.category || !MENU_CATEGORIES.includes(raw.category)) continue;
      const existing = store.menu.find((m) => m.id === raw.id);
      sanitized.push({
        id: String(raw.id || `${raw.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${crypto.randomBytes(2).toString('hex')}`),
        name: String(raw.name).trim().slice(0, 80),
        category: raw.category,
        price: typeof raw.price === 'number' && Number.isFinite(raw.price) ? Math.max(10, Math.round(raw.price)) : 390,
        description: String(raw.description || existing?.description || '').slice(0, 400),
        ingredients: Array.isArray(raw.ingredients) ? raw.ingredients.slice(0, 20) : existing?.ingredients || [],
        dietary: Array.isArray(raw.dietary) ? raw.dietary.slice(0, 10) : existing?.dietary || [],
        allergens: Array.isArray(raw.allergens) ? raw.allergens.slice(0, 10) : existing?.allergens || ['None'],
        imageUrl: String(raw.imageUrl || existing?.imageUrl || '/src/assets/images/italian_tiramisu_classico_1796292070484.jpg'),
        modelType: raw.modelType || existing?.modelType || 'pastry_dome',
        customModelUrl: raw.customModelUrl || existing?.customModelUrl,
        viewerTheme: raw.viewerTheme || existing?.viewerTheme || 'espresso-amber',
        customizations: raw.customizations || existing?.customizations,
        featured: typeof raw.featured === 'boolean' ? raw.featured : existing?.featured,
        calories: typeof raw.calories === 'number' ? raw.calories : existing?.calories,
        stock: typeof raw.stock === 'number' && Number.isFinite(raw.stock) ? Math.max(0, Math.floor(raw.stock)) : 20,
        available: typeof raw.available === 'boolean' ? raw.available : true,
      });
    }
    if (sanitized.length === 0) {
      res.status(400).json({ error: 'No valid menu items provided.' });
      return;
    }
    store.menu = sanitized;
    saveStore(store);
    res.json({ menu: store.menu });
  });

  app.patch('/api/admin/orders/:id/status', requireAdmin, (req, res) => {
    const { id } = req.params;
    const { stage, estimatedMinutes } = req.body as { stage?: OrderStage; estimatedMinutes?: number };
    if (!stage || !ORDER_STAGES.includes(stage)) {
      res.status(400).json({ error: 'Invalid order stage.' });
      return;
    }
    const store = loadStore();
    const order = store.orders.find((o) => o.id === id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    order.stage = stage;
    if (typeof estimatedMinutes === 'number' && estimatedMinutes >= 0) {
      order.estimatedMinutes = Math.round(estimatedMinutes);
    }
    order.updatedAt = new Date().toISOString();
    saveStore(store);
    res.json({ order: sanitizeOrderForClient(order) });
  });

  app.patch('/api/admin/reservations/:id/status', requireAdmin, (req, res) => {
    const { id } = req.params;
    const { status } = req.body as { status?: TableReservation['status'] };
    if (!status || !['Confirmed', 'Seated', 'Cancelled'].includes(status)) {
      res.status(400).json({ error: 'Invalid reservation status.' });
      return;
    }
    const store = loadStore();
    const reservation = (store.reservations || []).find((r) => r.id === id);
    if (!reservation) {
      res.status(404).json({ error: 'Reservation not found.' });
      return;
    }
    reservation.status = status;
    saveStore(store);
    res.json({ reservation });
  });

  app.post('/api/admin/coupons', requireAdmin, (req, res) => {
    const { code, type, value, minOrder, description } = req.body as {
      code?: string;
      type?: 'percent' | 'fixed';
      value?: number;
      minOrder?: number;
      description?: string;
    };
    if (!code || !type || !['percent', 'fixed'].includes(type) || typeof value !== 'number' || value <= 0) {
      res.status(400).json({ error: 'Valid coupon code, type, and positive value are required.' });
      return;
    }
    const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 20);
    const store = loadStore();
    const existingIdx = store.coupons.findIndex((c) => c.code === cleanCode);
    const coupon = {
      code: cleanCode,
      type,
      value: Number(value.toFixed(2)),
      minOrder: typeof minOrder === 'number' ? Math.max(0, minOrder) : 0,
      active: true,
      description: String(description || `${type === 'percent' ? `${value}%` : `₹${value}`} off`),
    };
    if (existingIdx >= 0) store.coupons[existingIdx] = coupon;
    else store.coupons.unshift(coupon);
    saveStore(store);
    res.json({ coupons: store.coupons });
  });

  app.delete('/api/admin/coupons/:code', requireAdmin, (req, res) => {
    const clean = req.params.code.trim().toUpperCase();
    const store = loadStore();
    store.coupons = store.coupons.filter((c) => c.code !== clean);
    saveStore(store);
    res.json({ coupons: store.coupons });
  });

  app.put('/api/admin/location', requireAdmin, (req, res) => {
    const loc = req.body as Partial<CafeLocationConfig>;
    const store = loadStore();
    const hasCoords = typeof loc.lat === 'number' && typeof loc.lng === 'number' && !Number.isNaN(loc.lat) && !Number.isNaN(loc.lng);
    const hasAddress = typeof loc.address === 'string' && loc.address.trim().length > 3;
    store.location = {
      configured: Boolean(hasCoords && hasAddress),
      name: String(loc.name || store.location.name).slice(0, 100),
      address: String(loc.address || '').slice(0, 240),
      lat: hasCoords ? Number(loc.lat) : null,
      lng: hasCoords ? Number(loc.lng) : null,
      phone: String(loc.phone || '').slice(0, 40),
      openingHours: String(loc.openingHours || store.location.openingHours).slice(0, 100),
      placeId: String(loc.placeId || '').slice(0, 120),
      notes: String(loc.notes || '').slice(0, 240),
    };
    saveStore(store);
    res.json({ location: store.location });
  });

  app.put('/api/admin/themes', requireAdmin, (req, res) => {
    const updates = req.body as Partial<SectionThemeConfig>;
    const store = loadStore();
    store.sectionThemes = {
      heroGlow: String(updates.heroGlow || store.sectionThemes.heroGlow),
      coffeeWorldBg: String(updates.coffeeWorldBg || store.sectionThemes.coffeeWorldBg),
      dessertWorldBg: String(updates.dessertWorldBg || store.sectionThemes.dessertWorldBg),
      foodWorldBg: String(updates.foodWorldBg || store.sectionThemes.foodWorldBg),
      signatureWorldBg: String(updates.signatureWorldBg || store.sectionThemes.signatureWorldBg),
      particleDensity: updates.particleDensity || store.sectionThemes.particleDensity,
    };
    saveStore(store);
    res.json({ sectionThemes: store.sectionThemes });
  });

  app.put('/api/admin/chatbot', requireAdmin, (req, res) => {
    const updates = req.body as { greeting?: string; storeNotes?: string; suggestions?: string[] };
    const store = loadStore();
    store.chatbotConfig = {
      ...store.chatbotConfig,
      greeting: typeof updates.greeting === 'string' ? updates.greeting.slice(0, 300) : store.chatbotConfig.greeting,
      storeNotes: typeof updates.storeNotes === 'string' ? updates.storeNotes.slice(0, 1000) : store.chatbotConfig.storeNotes,
      suggestions: Array.isArray(updates.suggestions)
        ? updates.suggestions.filter((s) => typeof s === 'string' && s.trim()).slice(0, 5)
        : store.chatbotConfig.suggestions,
    };
    saveStore(store);
    res.json({ chatbotConfig: store.chatbotConfig });
  });

  // Vite Dev Middleware or Production Static Serve
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const srcAssetsDir = path.resolve(process.cwd(), 'src/assets');
    if (fs.existsSync(srcAssetsDir)) {
      app.use('/src/assets', express.static(srcAssetsDir));
    }

    const distDir = path.resolve(process.cwd(), 'dist');
    const distIndex = path.join(distDir, 'index.html');
    if (fs.existsSync(distIndex)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(distIndex);
      });
    } else {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CAFETINA server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CAFETINA server:', err);
  process.exit(1);
});
