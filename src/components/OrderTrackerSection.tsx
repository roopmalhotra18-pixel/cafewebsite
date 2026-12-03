import { useEffect, useState } from 'react';
import { Check, Clock, RefreshCw, Search } from 'lucide-react';
import { ORDER_STAGES, type OrderRecord } from '../types/cafetina';
import { formatINR } from '../utils/currency';
import { findLocalOrder, saveLocalOrder } from '../utils/offlineFallback';

interface OrderTrackerSectionProps {
  activeOrder: OrderRecord | null;
  onOrderLoaded: (order: OrderRecord) => void;
}

export function OrderTrackerSection({ activeOrder, onOrderLoaded }: OrderTrackerSectionProps) {
  const [orderIdInput, setOrderIdInput] = useState(activeOrder?.id || '');
  const [verificationInput, setVerificationInput] = useState(
    activeOrder?.verificationCode || activeOrder?.phoneLast4 || ''
  );
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (activeOrder) {
      setOrderIdInput(activeOrder.id);
      setVerificationInput(activeOrder.verificationCode || activeOrder.phoneLast4);
    }
  }, [activeOrder]);

  const fetchStatus = async (idToTrack: string, verToUse: string, silent = false) => {
    if (!idToTrack || !verToUse) return;
    if (!silent) {
      setLoading(true);
      setErrorMsg('');
    }
    try {
      const res = await fetch('/api/orders/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: idToTrack, verification: verToUse }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        const localMatch = findLocalOrder(idToTrack, verToUse);
        if (localMatch) {
          onOrderLoaded(localMatch);
        } else if (!silent) {
          setErrorMsg('No matching order found with that verification code or phone digits.');
        }
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        const localMatch = findLocalOrder(idToTrack, verToUse);
        if (localMatch) {
          onOrderLoaded(localMatch);
        } else if (!silent) {
          setErrorMsg(data.error || 'Unable to verify order.');
        }
      } else if (data.order) {
        saveLocalOrder(data.order as OrderRecord);
        onOrderLoaded(data.order);
      }
    } catch {
      const localMatch = findLocalOrder(idToTrack, verToUse);
      if (localMatch) {
        onOrderLoaded(localMatch);
      } else if (!silent) {
        setErrorMsg('Network error checking order status.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    if (!activeOrder || activeOrder.stage === 'Completed') return;
    const timer = window.setInterval(() => {
      fetchStatus(
        activeOrder.id,
        activeOrder.verificationCode || activeOrder.phoneLast4,
        true
      );
    }, 5000);
    return () => window.clearInterval(timer);
  }, [activeOrder]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchStatus(orderIdInput, verificationInput);
  };

  const currentStageIndex = activeOrder ? ORDER_STAGES.indexOf(activeOrder.stage) : -1;

  return (
    <section
      id="track"
      className="py-20 bg-[#f3f1e8] dark:bg-[#161913] border-t border-[#465a24]/10 dark:border-[#9cb36b]/15"
    >
      <div className="max-w-5xl mx-auto px-6 md:px-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div>
            <div className="text-xs font-medium tracking-[0.14em] text-[#465a24] dark:text-[#9cb36b] mb-2">
              Live Pasticceria Tracker
            </div>
            <h2
              className="font-display text-3xl sm:text-4xl font-semibold text-[#1f2419] dark:text-[#f7f8f3]"
              style={{ textWrap: 'balance' }}
            >
              Track Your Order in Real Time
            </h2>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={orderIdInput}
              onChange={(e) => setOrderIdInput(e.target.value)}
              placeholder="Order ID (e.g. CAF-123456)"
              className="px-4 py-2.5 rounded-full text-sm font-mono-tabular uppercase bg-white dark:bg-[#191d16] border border-[#465a24]/20 dark:border-[#9cb36b]/25 w-48 focus:outline-none focus:border-[#465a24]"
            />
            <input
              type="text"
              value={verificationInput}
              onChange={(e) => setVerificationInput(e.target.value)}
              placeholder="Phone last 4 or code"
              className="px-4 py-2.5 rounded-full text-sm font-mono-tabular bg-white dark:bg-[#191d16] border border-[#465a24]/20 dark:border-[#9cb36b]/25 w-44 focus:outline-none focus:border-[#465a24]"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold bg-[#1f2419] dark:bg-[#9cb36b] text-white dark:text-[#121510] hover:bg-[#465a24] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5" />
              <span>{loading ? 'Checking...' : 'Track'}</span>
            </button>
          </form>
        </div>

        {errorMsg && (
          <div className="mb-6 p-4 rounded-2xl text-sm bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300">
            {errorMsg}
          </div>
        )}

        {activeOrder ? (
          <div className="p-6 sm:p-8 rounded-2xl bg-white dark:bg-[#191d16] border border-[#465a24]/16 dark:border-[#9cb36b]/25 space-y-8 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#465a24]/12 dark:border-[#9cb36b]/15">
              <div>
                <div className="flex items-center gap-3">
                  <span className="font-mono-tabular text-xl font-semibold text-[#465a24] dark:text-[#9cb36b]">
                    {activeOrder.id}
                  </span>
                  <span className="text-xs text-[#6f7866] dark:text-[#939b8a]">
                    Verification Code:{' '}
                    <strong className="font-mono-tabular text-[#1f2419] dark:text-[#f7f8f3]">
                      {activeOrder.verificationCode}
                    </strong>
                  </span>
                </div>
                <div className="text-xs text-[#4a5343] dark:text-[#c5cbbd] mt-1">
                  {activeOrder.customerName} · {activeOrder.fulfillmentType.toUpperCase()}
                  {activeOrder.tableNumber ? ` (Table ${activeOrder.tableNumber})` : ''}
                  {activeOrder.pickupTime ? ` (${activeOrder.pickupTime})` : ''}
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="flex items-center gap-1.5 text-xs text-[#4a5343] dark:text-[#c5cbbd]">
                  <Clock className="w-4 h-4 text-[#465a24] dark:text-[#9cb36b]" />
                  <span>
                    {activeOrder.stage === 'Completed'
                      ? 'Completed'
                      : `Est. ${activeOrder.estimatedMinutes} mins`}
                  </span>
                </div>
                <button
                  onClick={() =>
                    fetchStatus(
                      activeOrder.id,
                      activeOrder.verificationCode || activeOrder.phoneLast4
                    )
                  }
                  aria-label="Refresh order status"
                  className="p-2 rounded-full border border-[#465a24]/20 dark:border-[#9cb36b]/25 hover:border-[#465a24] cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* 5-Stage Progress */}
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-4">
              {ORDER_STAGES.map((stage, idx) => {
                const done = idx <= currentStageIndex;
                const active = idx === currentStageIndex;
                return (
                  <div
                    key={stage}
                    className={`p-4 rounded-xl border transition-colors ${
                      active
                        ? 'border-[#465a24] dark:border-[#9cb36b] bg-[#eef1e6] dark:bg-[#9cb36b]/14'
                        : done
                          ? 'border-[#465a24]/30 dark:border-[#9cb36b]/30'
                          : 'border-[#465a24]/12 dark:border-white/10 opacity-50'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-mono-tabular text-xs text-[#6f7866] dark:text-[#939b8a]">
                        0{idx + 1}
                      </span>
                      {done && (
                        <Check className="w-4 h-4 text-[#465a24] dark:text-[#9cb36b]" />
                      )}
                    </div>
                    <div className="text-xs font-semibold text-[#1f2419] dark:text-[#f7f8f3]">
                      {stage}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Order Items & Total */}
            <div className="pt-4 border-t border-[#465a24]/12 dark:border-[#9cb36b]/15 flex flex-col sm:flex-row justify-between gap-4 text-sm">
              <div className="space-y-1">
                {activeOrder.items.map((item, idx) => (
                  <div key={idx} className="text-[#4a5343] dark:text-[#c5cbbd]">
                    <span className="font-mono-tabular font-semibold text-[#1f2419] dark:text-[#f7f8f3]">
                      {item.quantity}×
                    </span>{' '}
                    {item.name}
                  </div>
                ))}
              </div>
              <div className="sm:text-right">
                <div className="text-xs text-[#6f7866] dark:text-[#939b8a]">
                  Payment:{' '}
                  {activeOrder.paymentStatus === 'paid_razorpay'
                    ? 'Paid via Razorpay'
                    : activeOrder.paymentStatus === 'paid_sandbox'
                      ? 'Confirmed (Sandbox)'
                      : 'Pending'}
                </div>
                <div className="font-mono-tabular text-xl font-semibold text-[#465a24] dark:text-[#9cb36b] mt-1">
                  Total: {formatINR(activeOrder.total)}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-8 rounded-2xl bg-white dark:bg-[#191d16] border border-[#465a24]/14 dark:border-[#9cb36b]/18 text-center">
            <p className="text-sm text-[#4a5343] dark:text-[#c5cbbd]">
              Place an order or enter your Order ID and verification digits above to view live pasticceria preparation stages.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
