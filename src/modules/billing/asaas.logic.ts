import { PLANS, type PlanId } from '@/modules/plans/plans';
import type { BillingEvent } from '@/modules/plans/plans.server';

/** Pure rules of the Asaas integration (no network, no secrets). Tested in src/test/asaas.test.ts. */

export type PaidPlan = 'start' | 'pro';
export const isPaidPlan = (p: unknown): p is PaidPlan => p === 'start' || p === 'pro';
export const planPrice = (p: PaidPlan): number => PLANS[p].priceBrl;

/** Direito de arrependimento (CDC art. 49): reembolso automático dentro de 7 dias do pagamento. */
export const REFUND_DAYS = 7;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const makeExternalRef = (userId: string, plan: PaidPlan) => `${userId}|${plan}`;
export function parseExternalRef(ref: unknown): { userId: string; plan: PaidPlan } | null {
  if (typeof ref !== 'string') return null;
  const [userId, plan] = ref.split('|');
  return userId && UUID.test(userId) && isPaidPlan(plan) ? { userId, plan } : null;
}

/** CPF (11) or CNPJ (14) with check digits. Digits only are returned by `onlyDigits`. */
export const onlyDigits = (s: string) => s.replace(/\D/g, '');
export function isValidCpfCnpj(raw: string): boolean {
  const d = onlyDigits(raw);
  if (/^(\d)\1+$/.test(d)) return false;
  if (d.length === 11) {
    const calc = (n: number) => { let sum = 0; for (let i = 0; i < n; i++) sum += Number(d[i]) * (n + 1 - i); const r = (sum * 10) % 11; return r === 10 ? 0 : r; };
    return calc(9) === Number(d[9]) && calc(10) === Number(d[10]);
  }
  if (d.length === 14) {
    const calc = (n: number) => { const w = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]; let sum = 0; for (let i = 0; i < n; i++) sum += Number(d[i]) * (w[i] as number); const r = sum % 11; return r < 2 ? 0 : 11 - r; };
    return calc(12) === Number(d[12]) && calc(13) === Number(d[13]);
  }
  return false;
}

/** Sandbox keys contain "_hmlg_". Anything else goes to production. */
export const asaasBaseUrl = (key: string) => (key.includes('_hmlg_') ? 'https://api-sandbox.asaas.com/v3' : 'https://api.asaas.com/v3');

export function addOneMonth(from: Date): Date {
  const d = new Date(from.getTime());
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + 1);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d;
}

export interface AsaasPayment {
  id: string;
  status?: string;
  value?: number;
  subscription?: string | null;
  externalReference?: string | null;
  paymentDate?: string | null;
  confirmedDate?: string | null;
}
export interface AsaasWebhook { id?: string; event?: string; payment?: AsaasPayment }

const PAID_EVENTS = new Set(['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED']);
const PAID_STATUS = new Set(['CONFIRMED', 'RECEIVED', 'RECEIVED_IN_CASH']);
const REFUND_EVENTS = new Set(['PAYMENT_REFUNDED', 'PAYMENT_CHARGEBACK_REQUESTED', 'PAYMENT_CHARGEBACK_DISPUTE']);
const FAIL_EVENTS = new Set(['PAYMENT_OVERDUE']);

/** Moment the payment was made (date-only values count as noon in Brasília, which is 15:00 UTC). */
export function paidAt(p: AsaasPayment, now: Date): Date {
  const raw = p.confirmedDate ?? p.paymentDate;
  if (!raw) return now;
  const d = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T15:00:00Z`) : new Date(raw);
  return Number.isNaN(d.getTime()) ? now : d;
}

/**
 * Turns an Asaas notification (already checked against the Asaas API) into a generic billing event.
 * Returns null when nothing should change: unknown event, unknown user/plan, or a value that does not match the plan price.
 * One idempotency key per payment and kind, so CONFIRMED followed by RECEIVED does not extend the period twice.
 */
export function toBillingEvent(w: AsaasWebhook, ref: { userId: string; plan: PaidPlan } | null, now = new Date()): BillingEvent | null {
  const p = w.payment;
  if (!w.event || !p?.id || !ref) return null;
  const base = { provider: 'asaas', userId: ref.userId, providerRef: p.subscription ?? p.id };
  if (PAID_EVENTS.has(w.event)) {
    if (p.status && !PAID_STATUS.has(p.status)) return null;
    if (typeof p.value !== 'number' || Math.abs(p.value - planPrice(ref.plan)) > 0.009) return null;
    const start = paidAt(p, now);
    return { ...base, eventId: `${p.id}:paid`, type: 'subscription.activated', plan: ref.plan, periodStart: start.toISOString(), periodEnd: addOneMonth(start).toISOString() };
  }
  if (REFUND_EVENTS.has(w.event)) return { ...base, eventId: `${p.id}:refund`, type: 'subscription.canceled' };
  if (FAIL_EVENTS.has(w.event)) return { ...base, eventId: `${p.id}:overdue`, type: 'subscription.past_due' };
  return null;
}

export function refundWindow(p: AsaasPayment, now = new Date()): { eligible: boolean; until: Date } {
  const until = new Date(paidAt(p, now).getTime() + REFUND_DAYS * 86400000);
  const paid = !!p.status && PAID_STATUS.has(p.status);
  return { eligible: paid && now.getTime() <= until.getTime(), until };
}
export const planOf = (p: string): PlanId => (isPaidPlan(p) ? p : 'free');

/** Shows only the middle of a CPF/CNPJ, so the screen confirms which document is linked without exposing it. */
export function maskDoc(doc: string): string {
  const d = onlyDigits(doc);
  if (d.length === 11) return `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**`;
  if (d.length === 14) return `**.***.${d.slice(5, 8)}/${d.slice(8, 12)}-**`;
  return '';
}
