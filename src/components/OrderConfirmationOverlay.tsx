import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, Clock, Printer, ShieldCheck, X } from 'lucide-react';
import type { OrderRecord } from '../types/cafetina';
import { formatINR } from '../utils/currency';

interface OrderConfirmationOverlayProps {
  order: OrderRecord | null;
  onClose: () => void;
  onTrackOrder: () => void;
}

export function OrderConfirmationOverlay({
  order,
  onClose,
  onTrackOrder,
}: OrderConfirmationOverlayProps) {
  const handlePrintReceipt = () => {
    window.print();
  };

  return (
    <AnimatePresence>
      {order && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[80] bg-[#1c2218]/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0"
          role="dialog"
          aria-modal="true"
          aria-label="Order Confirmation and Receipt"
        >
          <motion.div
            id="cafetina-receipt-print"
            initial={{ opacity: 0, scale: 0.95, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-lg rounded-3xl bg-[#faf8f3] dark:bg-[#141811] border border-[#465a24]/22 dark:border-[#9cb36b]/30 shadow-2xl overflow-hidden my-auto print:shadow-none print:border print:border-neutral-300 print:rounded-none print:bg-white print:text-black"
          >
            {/* Header Banner */}
            <div className="px-6 py-5 bg-[#1f2419] text-white flex items-start justify-between gap-4 print:bg-white print:text-black print:border-b print:border-neutral-300">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-7 h-7 text-[#c9df8a] shrink-0 print:text-[#465a24]" />
                <div>
                  <div className="text-[11px] uppercase tracking-[0.2em] text-[#c9df8a] font-semibold print:text-neutral-600">
                    CAFETINA Pasticceria &amp; Caffè
                  </div>
                  <h2 className="font-display text-2xl font-semibold text-white print:text-black">
                    Grazie! Order Confirmed
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close confirmation overlay"
                className="p-1.5 rounded-full text-white/75 hover:text-white hover:bg-white/10 cursor-pointer print:hidden"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto print:max-h-none print:overflow-visible">
              {/* Prominent Verification Code Card */}
              <div className="p-5 rounded-2xl bg-white dark:bg-[#1b2017] border-2 border-[#465a24] dark:border-[#9cb36b] text-center space-y-1.5 shadow-sm print:border-black">
                <div className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.2em] font-semibold text-[#465a24] dark:text-[#9cb36b] print:text-neutral-700">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Order Verification Code</span>
                </div>
                <div className="font-mono-tabular text-4xl sm:text-5xl font-bold tracking-[0.28em] text-[#1f2419] dark:text-[#f7f8f3] pl-3 print:text-black">
                  {order.verificationCode}
                </div>
                <p className="text-xs text-[#6f7866] dark:text-[#98a18e] print:text-neutral-600">
                  Order ID <strong className="font-mono-tabular text-[#1f2419] dark:text-[#f7f8f3] print:text-black">{order.id}</strong> · Show this code for counter pickup or live tracking
                </p>
              </div>

              {/* Customer & Fulfillment Summary */}
              <div className="grid grid-cols-2 gap-3 text-xs p-4 rounded-2xl bg-white/85 dark:bg-[#191d16] border border-[#465a24]/14 dark:border-[#9cb36b]/20 print:border-neutral-200">
                <div>
                  <div className="text-[#6f7866] dark:text-[#939b8a]">Guest</div>
                  <div className="font-semibold text-[#1f2419] dark:text-[#f7f8f3] mt-0.5 print:text-black">
                    {order.customerName}
                  </div>
                </div>
                <div>
                  <div className="text-[#6f7866] dark:text-[#939b8a]">Fulfillment</div>
                  <div className="font-semibold text-[#1f2419] dark:text-[#f7f8f3] mt-0.5 uppercase print:text-black">
                    {order.fulfillmentType}
                    {order.tableNumber ? ` · ${order.tableNumber}` : ''}
                    {order.pickupTime ? ` · ${order.pickupTime}` : ''}
                  </div>
                </div>
                <div>
                  <div className="text-[#6f7866] dark:text-[#939b8a]">Estimated Time</div>
                  <div className="font-semibold text-[#465a24] dark:text-[#9cb36b] mt-0.5 flex items-center gap-1 print:text-black">
                    <Clock className="w-3.5 h-3.5" />
                    <span>~{order.estimatedMinutes} mins</span>
                  </div>
                </div>
                <div>
                  <div className="text-[#6f7866] dark:text-[#939b8a]">Payment</div>
                  <div className="font-semibold text-[#1f2419] dark:text-[#f7f8f3] mt-0.5 print:text-black">
                    {order.paymentStatus === 'paid_razorpay'
                      ? 'Paid via Razorpay'
                      : 'Confirmed (Sandbox)'}
                  </div>
                </div>
              </div>

              {/* Itemized Receipt */}
              <div className="p-4 rounded-2xl bg-white dark:bg-[#191d16] border border-[#465a24]/14 dark:border-[#9cb36b]/20 space-y-3 print:border-neutral-200">
                <div className="text-[11px] uppercase tracking-[0.18em] font-semibold text-[#6f7866] dark:text-[#939b8a]">
                  Order Receipt
                </div>
                <div className="space-y-2 text-xs">
                  {order.items.map((item, idx) => (
                    <div
                      key={`${item.menuItemId}-${idx}`}
                      className="flex items-start justify-between gap-3 py-1.5 border-b border-[#465a24]/10 dark:border-[#9cb36b]/12 last:border-b-0"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-[#1f2419] dark:text-[#f7f8f3] print:text-black">
                          <span className="font-mono-tabular font-semibold">{item.quantity}×</span>{' '}
                          {item.name}
                        </div>
                        {Object.keys(item.selectedOptions).length > 0 && (
                          <div className="text-[11px] text-[#6f7866] dark:text-[#939b8a]">
                            {Object.values(item.selectedOptions).join(' · ')}
                          </div>
                        )}
                      </div>
                      <span className="font-mono-tabular font-semibold text-[#1f2419] dark:text-[#f7f8f3] shrink-0 print:text-black">
                        {formatINR(item.unitPrice * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-2.5 border-t border-[#465a24]/15 dark:border-[#9cb36b]/18 space-y-1 text-xs text-[#4a5343] dark:text-[#c5cbbd] print:text-neutral-700">
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span className="font-mono-tabular">{formatINR(order.subtotal)}</span>
                  </div>
                  {order.discount > 0 && (
                    <div className="flex justify-between text-[#465a24] dark:text-[#9cb36b]">
                      <span>Discount {order.couponCode ? `(${order.couponCode})` : ''}</span>
                      <span className="font-mono-tabular">-{formatINR(order.discount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>GST (5%)</span>
                    <span className="font-mono-tabular">{formatINR(order.tax)}</span>
                  </div>
                  {order.deliveryFee > 0 && (
                    <div className="flex justify-between">
                      <span>Delivery Fee</span>
                      <span className="font-mono-tabular">{formatINR(order.deliveryFee)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-base font-semibold text-[#1f2419] dark:text-[#f7f8f3] pt-2 border-t border-[#465a24]/12 print:text-black">
                    <span>Total Paid</span>
                    <span className="font-mono-tabular text-[#465a24] dark:text-[#9cb36b] print:text-black">
                      {formatINR(order.total)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row gap-2.5 pt-1 print:hidden">
                <button
                  type="button"
                  onClick={handlePrintReceipt}
                  className="flex-1 py-3 px-5 rounded-full text-xs font-semibold border border-[#465a24] dark:border-[#9cb36b] text-[#465a24] dark:text-[#9cb36b] hover:bg-[#465a24]/8 flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print Receipt</span>
                </button>
                <button
                  type="button"
                  onClick={onTrackOrder}
                  className="flex-1 py-3 px-5 rounded-full text-xs font-semibold bg-[#1f2419] dark:bg-[#9cb36b] text-white dark:text-[#121510] hover:bg-[#465a24] dark:hover:bg-[#b4ca83] cursor-pointer transition-colors"
                >
                  Track Live Order
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
