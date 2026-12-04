import type { OrderRecord, TableReservation } from '../types/cafetina';

export const ZAPIER_WEBHOOK_URL = 'https://hooks.zapier.com/hooks/catch/29677095/4r5h113/';

export type ZapierFlatPayload = Record<string, string | number | boolean>;

export async function dispatchZapierWebhook(payload: ZapierFlatPayload): Promise<void> {
  const body = JSON.stringify(payload);

  // 1. Prefer server-side Express forwarding (zero CORS issues, application/json, 202 non-blocking)
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3500);
    const res = await fetch('/api/integrations/zapier', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
      signal: controller.signal,
    });
    window.clearTimeout(timer);

    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      return;
    }
  } catch {
    // Fall through to direct browser no-cors webhook for static-site deployments
  }

  // 2. Fallback for static deployments without Express: direct POST with no-cors + text/plain JSON
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4500);
    await fetch(ZAPIER_WEBHOOK_URL, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body,
      keepalive: true,
      signal: controller.signal,
    });
    window.clearTimeout(timer);
  } catch {
    // Never block or fail customer checkout, reservation, or chat if Zapier is unreachable
  }
}

export function notifyZapierOrderCompleted(order: OrderRecord, customerPhone?: string): void {
  const itemsCount = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const itemsSummary = order.items
    .map((item) => {
      const opts = Object.values(item.selectedOptions || {}).filter(Boolean).join(', ');
      const note = item.specialInstructions ? ` [${item.specialInstructions}]` : '';
      return `${item.quantity}x ${item.name}${opts ? ` (${opts})` : ''}${note} - Rs.${item.unitPrice * item.quantity}`;
    })
    .join(' | ');

  const payload: ZapierFlatPayload = {
    event_type: 'order_completed',
    timestamp: order.updatedAt || order.createdAt || new Date().toISOString(),
    order_id: order.id,
    verification_code: order.verificationCode,
    customer_name: order.customerName,
    customer_phone: customerPhone || order.phone || order.phoneLast4,
    phone_last4: order.phoneLast4,
    fulfillment_type: order.fulfillmentType,
    table_number: order.tableNumber || '',
    pickup_time: order.pickupTime || '',
    delivery_address: order.deliveryAddress || '',
    items_summary: itemsSummary,
    items_count: itemsCount,
    subtotal_inr: order.subtotal,
    discount_inr: order.discount,
    coupon_code: order.couponCode || '',
    tax_inr: order.tax,
    delivery_fee_inr: order.deliveryFee,
    total_inr: order.total,
    order_stage: order.stage,
    estimated_minutes: order.estimatedMinutes,
    payment_status: order.paymentStatus,
    payment_id: order.paymentId || '',
    source: 'CAFETINA Order Bag',
  };

  void dispatchZapierWebhook(payload);
}

export function notifyZapierReservationSubmitted(reservation: TableReservation): void {
  const payload: ZapierFlatPayload = {
    event_type: 'reservation_submitted',
    timestamp: reservation.createdAt || new Date().toISOString(),
    reservation_id: reservation.id,
    customer_name: reservation.guestName,
    customer_phone: reservation.phone,
    party_size: reservation.guests,
    seating_zone: reservation.zone,
    reservation_date: reservation.date,
    time_slot: reservation.timeSlot,
    special_notes: reservation.notes || '',
    reservation_status: reservation.status,
    source: 'CAFETINA Table Reservation',
  };

  void dispatchZapierWebhook(payload);
}

export function notifyZapierConciergeMessage(params: {
  customerMessage: string;
  assistantReply: string;
  conciergeName: string;
  conciergeMode: string;
  mentionedDishes: string;
  turnCount: number;
}): void {
  const payload: ZapierFlatPayload = {
    event_type: 'concierge_message',
    timestamp: new Date().toISOString(),
    customer_message: params.customerMessage,
    assistant_reply: params.assistantReply,
    concierge_name: params.conciergeName || 'CAFIE',
    concierge_mode: params.conciergeMode,
    mentioned_dishes: params.mentionedDishes,
    conversation_turn_count: params.turnCount,
    source: 'Cafetina Concierge',
  };

  void dispatchZapierWebhook(payload);
}
