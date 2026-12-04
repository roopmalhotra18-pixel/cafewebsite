import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CreditCard, Minus, Plus, ShoppingBag, Tag, Trash2, X } from 'lucide-react';
import type { CartItem, Coupon, FulfillmentType, OrderRecord } from '../types/cafetina';
import { formatINR } from '../utils/currency';
import { tryAppendOrderToConnectedSheet } from '../utils/googleSheetsSync';
import { createLocalOrder, saveLocalOrder } from '../utils/offlineFallback';
import { notifyZapierOrderCompleted } from '../utils/zapierWebhook';

interface CartCheckoutDrawerProps {
  open: boolean;
  cart: CartItem[];
  coupons: Coupon[];
  razorpayEnabled: boolean;
  razorpayKeyId: string | null;
  onClose: () => void;
  onUpdateQty: (cartKey: string, delta: number) => void;
  onRemoveItem: (cartKey: string) => void;
  onOrderComplete: (order: OrderRecord) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function CartCheckoutDrawer({
  open,
  cart,
  coupons,
  razorpayEnabled,
  razorpayKeyId,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onOrderComplete,
}: CartCheckoutDrawerProps) {
  const [fulfillmentType, setFulfillmentType] = useState<FulfillmentType>('dine-in');
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [tableNumber, setTableNumber] = useState('T-04');
  const [pickupTime, setPickupTime] = useState('ASAP (15-20 min)');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const subtotal = Math.round(
    cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
  );

  let discount = 0;
  if (appliedCoupon && subtotal >= appliedCoupon.minOrder) {
    discount =
      appliedCoupon.type === 'percent'
        ? Math.round((subtotal * appliedCoupon.value) / 100)
        : Math.round(Math.min(subtotal, appliedCoupon.value));
  }
  const afterDiscount = Math.max(0, subtotal - discount);
  const tax = Math.round(afterDiscount * 0.05);
  const deliveryFee = fulfillmentType === 'delivery' && afterDiscount < 1500 && afterDiscount > 0 ? 60 : 0;
  const total = Math.round(afterDiscount + tax + deliveryFee);

  const handleApplyCoupon = () => {
    setErrorMsg('');
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setAppliedCoupon(null);
      return;
    }
    const match = coupons.find((c) => c.code === code && c.active);
    if (!match) {
      setErrorMsg(`Coupon "${code}" is not active.`);
      return;
    }
    if (subtotal < match.minOrder) {
      setErrorMsg(`Minimum order of ${formatINR(match.minOrder)} required for ${match.code}.`);
      return;
    }
    setAppliedCoupon(match);
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (cart.length === 0) return;

    const cleanName = customerName.trim();
    const digits = phone.replace(/\D/g, '');
    if (cleanName.length < 2) {
      setErrorMsg('Please provide your name.');
      return;
    }
    if (digits.length < 4) {
      setErrorMsg('Please provide a valid phone number (at least 4 digits).');
      return;
    }
    if (fulfillmentType === 'dine-in' && !tableNumber.trim()) {
      setErrorMsg('Table number is required for dine-in orders.');
      return;
    }
    if (fulfillmentType === 'delivery' && deliveryAddress.trim().length < 5) {
      setErrorMsg('Delivery address is required for home delivery.');
      return;
    }

    const placeOfflineOrder = () => {
      const localOrder = createLocalOrder({
        customerName: cleanName,
        phone,
        fulfillmentType,
        tableNumber,
        pickupTime,
        deliveryAddress,
        appliedCoupon,
        cart,
      });
      void tryAppendOrderToConnectedSheet(localOrder);
      notifyZapierOrderCompleted(localOrder, phone);
      onOrderComplete(localOrder);
      setSubmitting(false);
    };

    setSubmitting(true);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: cleanName,
          phone,
          fulfillmentType,
          tableNumber: fulfillmentType === 'dine-in' ? tableNumber : undefined,
          pickupTime: fulfillmentType === 'pickup' ? pickupTime : undefined,
          deliveryAddress: fulfillmentType === 'delivery' ? deliveryAddress : undefined,
          couponCode: appliedCoupon?.code,
          items: cart.map((c) => ({
            menuItemId: c.menuItemId,
            quantity: c.quantity,
            selectedOptions: c.selectedOptions,
            specialInstructions: c.specialInstructions,
          })),
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json') || res.status === 404 || res.status >= 500) {
        placeOfflineOrder();
        return;
      }

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not place order.');
        setSubmitting(false);
        return;
      }

      const createdOrder = data.order as OrderRecord;

      if (razorpayEnabled && razorpayKeyId && data.razorpayOrder) {
        const loaded = await loadRazorpayScript();
        if (!loaded || !window.Razorpay) {
          setErrorMsg('Unable to load Razorpay Checkout SDK.');
          setSubmitting(false);
          return;
        }
        const rzp = new window.Razorpay({
          key: razorpayKeyId,
          amount: data.razorpayOrder.amount,
          currency: data.razorpayOrder.currency,
          name: 'CAFETINA',
          description: `Order ${createdOrder.id}`,
          order_id: data.razorpayOrder.id,
          prefill: { name: cleanName, contact: phone },
          theme: { color: '#465a24' },
          handler: async (resp: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            const vRes = await fetch('/api/payments/razorpay/verify', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                orderId: createdOrder.id,
                ...resp,
              }),
            });
            const vData = await vRes.json();
            if (vRes.ok) {
              saveLocalOrder(vData.order as OrderRecord);
              void tryAppendOrderToConnectedSheet(vData.order as OrderRecord);
              notifyZapierOrderCompleted(vData.order as OrderRecord, phone);
              onOrderComplete(vData.order);
            } else {
              setErrorMsg(vData.error || 'Payment verification failed.');
            }
            setSubmitting(false);
          },
          modal: {
            ondismiss: () => setSubmitting(false),
          },
        });
        rzp.open();
        return;
      }

      // Sandbox Checkout confirmation when Razorpay live credentials are not configured
      const sbRes = await fetch('/api/payments/sandbox/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: createdOrder.id,
          verificationCode: createdOrder.verificationCode,
        }),
      });
      const sbContentType = sbRes.headers.get('content-type') || '';
      if (!sbContentType.includes('application/json')) {
        placeOfflineOrder();
        return;
      }
      const sbData = await sbRes.json();
      if (!sbRes.ok) {
        setErrorMsg(sbData.error || 'Checkout confirmation failed.');
        setSubmitting(false);
        return;
      }
      saveLocalOrder(sbData.order as OrderRecord);
      void tryAppendOrderToConnectedSheet(sbData.order as OrderRecord);
      notifyZapierOrderCompleted(sbData.order as OrderRecord, phone);
      onOrderComplete(sbData.order);
      setSubmitting(false);
    } catch {
      placeOfflineOrder();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex justify-end bg-[#1c2218]/65"
        >
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-lg h-full bg-white dark:bg-[#121510] border-l border-[#465a24]/18 dark:border-[#9cb36b]/25 flex flex-col"
            aria-label="Shopping Cart and Checkout"
          >
            <div className="px-6 py-5 border-b border-[#465a24]/12 dark:border-[#9cb36b]/18 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="w-5 h-5 text-[#465a24] dark:text-[#9cb36b]" />
                <h2 className="font-display text-2xl font-semibold text-[#1c2218] dark:text-[#f7f8f3]">
                  Your CAFETINA Bag
                </h2>
              </div>
              <button
                onClick={onClose}
                aria-label="Close bag"
                className="w-9 h-9 flex items-center justify-center text-[#4a5343] dark:text-[#c5cbbd] hover:text-[#1c2218] dark:hover:text-[#f7f8f3] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
              {cart.length === 0 ? (
                <div className="py-16 text-center space-y-2">
                  <p className="font-display text-2xl text-[#1c2218] dark:text-[#f7f8f3]">
                    Your bag is currently empty
                  </p>
                  <p className="text-sm text-[#6f7866] dark:text-[#939b8a]">
                    Explore our Italian pasticceria menu to add artisanal tiramisu, gelato, coffee, or wood-fired dishes.
                  </p>
                </div>
              ) : (
                <>
                  {/* Items */}
                  <div className="space-y-4">
                    {cart.map((item) => (
                      <div
                        key={item.cartKey}
                        className="p-4 bg-[#f6f7f2] dark:bg-[#191d16] border border-[#465a24]/12 dark:border-[#9cb36b]/18 flex gap-3.5"
                      >
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          className="w-16 h-16 object-cover shrink-0"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-sm font-semibold text-[#1c2218] dark:text-[#f7f8f3] truncate">
                              {item.name}
                            </h3>
                            <button
                              onClick={() => onRemoveItem(item.cartKey)}
                              aria-label={`Remove ${item.name}`}
                              className="text-[#6f7866] hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                          {Object.keys(item.selectedOptions).length > 0 && (
                            <div className="text-xs text-[#6f7866] dark:text-[#939b8a] mt-0.5">
                              {Object.values(item.selectedOptions).join(' · ')}
                            </div>
                          )}
                          {item.specialInstructions && (
                            <div className="text-xs italic text-[#6f7866] dark:text-[#939b8a] mt-0.5">
                              Note: {item.specialInstructions}
                            </div>
                          )}
                          <div className="mt-2.5 flex items-center justify-between">
                            <div className="flex items-center border border-[#465a24]/20 dark:border-[#9cb36b]/25 bg-white dark:bg-[#121510]">
                              <button
                                onClick={() => onUpdateQty(item.cartKey, -1)}
                                className="w-7 h-7 flex items-center justify-center cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="font-mono-tabular w-7 text-center text-xs">
                                {item.quantity}
                              </span>
                              <button
                                onClick={() => onUpdateQty(item.cartKey, 1)}
                                className="w-7 h-7 flex items-center justify-center cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <span className="font-mono-tabular text-sm font-semibold text-[#465a24] dark:text-[#9cb36b]">
                              {formatINR(item.unitPrice * item.quantity)}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Coupon */}
                  <div className="space-y-2 pt-2 border-t border-[#465a24]/12 dark:border-[#9cb36b]/15">
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Tag className="w-4 h-4 text-[#6f7866] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={couponInput}
                          onChange={(e) => setCouponInput(e.target.value)}
                          placeholder="Promo code (e.g. OLIVA15)"
                          className="w-full pl-9 pr-3 py-2 text-xs uppercase bg-[#f6f7f2] dark:bg-[#191d16] border border-[#465a24]/18 dark:border-[#9cb36b]/25 focus:outline-none focus:border-[#465a24]"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleApplyCoupon}
                        className="px-4 py-2 text-xs uppercase tracking-wider font-semibold border border-[#465a24] dark:border-[#9cb36b] text-[#465a24] dark:text-[#9cb36b] cursor-pointer"
                      >
                        Apply
                      </button>
                    </div>
                    {coupons.length > 0 && (
                      <div className="text-[11px] text-[#6f7866] dark:text-[#939b8a]">
                        Available: {coupons.map((c) => `${c.code} (${c.description})`).join(' · ')}
                      </div>
                    )}
                  </div>

                  {/* Checkout Form */}
                  <form id="checkout-form" onSubmit={handleCheckout} className="space-y-4 pt-2 border-t border-[#465a24]/12 dark:border-[#9cb36b]/15">
                    <div>
                      <div className="text-xs uppercase tracking-wider font-semibold mb-2 text-[#1c2218] dark:text-[#f7f8f3]">
                        Fulfillment Mode
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            { id: 'dine-in', label: 'Dine-In' },
                            { id: 'pickup', label: 'Pickup' },
                            { id: 'delivery', label: 'Delivery' },
                          ] as const
                        ).map((mode) => (
                          <button
                            type="button"
                            key={mode.id}
                            onClick={() => setFulfillmentType(mode.id)}
                            className={`py-2 text-xs font-semibold uppercase tracking-wider border transition-colors cursor-pointer ${
                              fulfillmentType === mode.id
                                ? 'bg-[#465a24] dark:bg-[#9cb36b] text-white dark:text-[#121510] border-transparent'
                                : 'border-[#465a24]/20 dark:border-[#9cb36b]/25 text-[#4a5343] dark:text-[#c5cbbd]'
                            }`}
                          >
                            {mode.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        required
                        type="text"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Your Name"
                        className="px-3.5 py-2.5 text-sm bg-[#f6f7f2] dark:bg-[#191d16] border border-[#465a24]/18 dark:border-[#9cb36b]/25 focus:outline-none focus:border-[#465a24]"
                      />
                      <input
                        required
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="Mobile Number (+91)"
                        className="px-3.5 py-2.5 text-sm bg-[#f6f7f2] dark:bg-[#191d16] border border-[#465a24]/18 dark:border-[#9cb36b]/25 focus:outline-none focus:border-[#465a24]"
                      />
                    </div>

                    {fulfillmentType === 'dine-in' && (
                      <input
                        required
                        type="text"
                        value={tableNumber}
                        onChange={(e) => setTableNumber(e.target.value)}
                        placeholder="Table Number (e.g. T-04)"
                        className="w-full px-3.5 py-2.5 text-sm bg-[#f6f7f2] dark:bg-[#191d16] border border-[#465a24]/18 dark:border-[#9cb36b]/25 focus:outline-none focus:border-[#465a24]"
                      />
                    )}
                    {fulfillmentType === 'pickup' && (
                      <select
                        value={pickupTime}
                        onChange={(e) => setPickupTime(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm bg-[#f6f7f2] dark:bg-[#191d16] border border-[#465a24]/18 dark:border-[#9cb36b]/25 focus:outline-none focus:border-[#465a24]"
                      >
                        <option value="ASAP (15-20 min)">ASAP (15-20 min)</option>
                        <option value="In 30 minutes">In 30 minutes</option>
                        <option value="In 45 minutes">In 45 minutes</option>
                        <option value="In 1 hour">In 1 hour</option>
                      </select>
                    )}
                    {fulfillmentType === 'delivery' && (
                      <textarea
                        required
                        rows={2}
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        placeholder="House/Flat No, Street, Landmark, Pin Code..."
                        className="w-full px-3.5 py-2.5 text-sm bg-[#f6f7f2] dark:bg-[#191d16] border border-[#465a24]/18 dark:border-[#9cb36b]/25 focus:outline-none focus:border-[#465a24]"
                      />
                    )}

                    {errorMsg && (
                      <div className="p-3 text-xs bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300">
                        {errorMsg}
                      </div>
                    )}
                  </form>
                </>
              )}
            </div>

            {cart.length > 0 && (
              <div className="p-6 border-t border-[#465a24]/15 dark:border-[#9cb36b]/20 bg-[#f6f7f2] dark:bg-[#161913] space-y-3">
                <div className="space-y-1 text-xs text-[#4a5343] dark:text-[#c5cbbd]">
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span className="font-mono-tabular">{formatINR(subtotal)}</span>
                  </div>
                  {discount > 0 && (
                    <div className="flex justify-between text-[#465a24] dark:text-[#9cb36b] font-medium">
                      <span>Discount ({appliedCoupon?.code})</span>
                      <span className="font-mono-tabular">-{formatINR(discount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>GST (5%)</span>
                    <span className="font-mono-tabular">{formatINR(tax)}</span>
                  </div>
                  {deliveryFee > 0 && (
                    <div className="flex justify-between">
                      <span>Delivery Fee (Free over ₹1,500)</span>
                      <span className="font-mono-tabular">{formatINR(deliveryFee)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-base font-semibold text-[#1c2218] dark:text-[#f7f8f3] pt-2 border-t border-[#465a24]/12 dark:border-[#9cb36b]/15">
                    <span>Total</span>
                    <span className="font-mono-tabular text-[#465a24] dark:text-[#9cb36b]">
                      {formatINR(total)}
                    </span>
                  </div>
                </div>

                <button
                  type="submit"
                  form="checkout-form"
                  disabled={submitting}
                  className="w-full py-3.5 px-6 text-xs uppercase tracking-wider font-semibold bg-[#465a24] dark:bg-[#9cb36b] text-white dark:text-[#121510] hover:bg-[#38481c] dark:hover:bg-[#b4ca83] disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>
                    {submitting
                      ? 'Processing Order...'
                      : razorpayEnabled
                        ? `Pay ${formatINR(total)} via Razorpay`
                        : `Complete Order (Sandbox Mode) · ${formatINR(total)}`}
                  </span>
                </button>
              </div>
            )}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
