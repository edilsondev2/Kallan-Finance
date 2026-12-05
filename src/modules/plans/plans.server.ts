import type { SupabaseClient } from '@supabase/supabase-js';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { buildEntitlements, cycleWindow, effectivePlan, planAllows, PLANS, type Entitlements, type Feature, type PlanId, type SubscriptionRow } from './plans';

/** The plan tables come from migration 0006. Until it is applied, say so plainly instead of failing with a generic error. */
const missingTable = (e: { code?: string; message?: string } | null) => !!e && (e.code === '42P01' || e.code === 'PGRST205' || e.code === 'PGRST202' || /does not exist|schema cache/i.test(e.message ?? ''));
const PENDING_MESSAGE = 'Os planos ainda não foram ativados no banco de dados (migração 0006 pendente). Avise o administrador do app.';

/** Server-only. Reads and writes with the service role: the browser can never change a plan or a usage count. */
async function admin(): Promise<SupabaseClient> {
  // The generated types do not know the plan tables yet (they appear after the migration is applied); the queries below are checked by tests.
  return (await import('@/integrations/supabase/client.server')).supabaseAdmin as unknown as SupabaseClient;
}

export async function loadSubscription(userId: string): Promise<SubscriptionRow | null> {
  const db = await admin();
  const { data, error } = await db.from('subscriptions').select('plan, status, current_period_start, current_period_end').eq('user_id', userId).maybeSingle();
  if (error) throw new Error(missingTable(error) ? PENDING_MESSAGE : 'Não foi possível verificar seu plano. Tente novamente.');
  return data;
}

export async function getEntitlements(userId: string, now = new Date()): Promise<Entitlements> {
  const sub = await loadSubscription(userId);
  const { start, end } = cycleWindow(sub, now);
  const db = await admin();
  const { count, error } = await db.from('ai_usage').select('id', { count: 'exact', head: true })
    .eq('user_id', userId).eq('status', 'completed').gte('created_at', start.toISOString()).lt('created_at', end.toISOString());
  if (error) throw new Error(missingTable(error) ? PENDING_MESSAGE : 'Não foi possível verificar seu consumo de IA. Tente novamente.');
  return buildEntitlements(sub, count ?? 0, now);
}

/** Throws unless the user's plan includes the feature. Call it in every server function that returns plan-only content. */
export async function requireFeature(userId: string, feature: Feature): Promise<Entitlements> {
  const ent = await getEntitlements(userId);
  if (!planAllows(ent.plan, feature)) throw new Error('Este recurso não está incluído no seu plano. Veja os planos em Perfil > Assinatura.');
  return ent;
}

/** Atomically reserves one AI answer for the current cycle. Returns null when the limit is reached. */
export async function reserveAiAnswer(userId: string, ent: Entitlements): Promise<string | null> {
  const db = await admin();
  const { data, error } = await db.rpc('reserve_ai_usage', { p_user: userId, p_limit: ent.aiLimit, p_start: ent.cycleStart, p_end: ent.cycleEnd });
  if (error) throw new Error(missingTable(error) ? PENDING_MESSAGE : 'Não foi possível verificar seu consumo de IA. Tente novamente.');
  return typeof data === 'string' ? data : null;
}

/** The answer was delivered: the reservation becomes a counted use. */
export async function completeAiAnswer(reservationId: string, conversationId: string | null) {
  const db = await admin();
  const { error } = await db.from('ai_usage').update({ status: 'completed', completed_at: new Date().toISOString(), conversation_id: conversationId }).eq('id', reservationId);
  if (error) console.error('[ai-usage] could not complete reservation', reservationId);
}

/** The call failed: the reservation is removed, so errors never consume. */
export async function releaseAiAnswer(reservationId: string) {
  const db = await admin();
  const { error } = await db.from('ai_usage').delete().eq('id', reservationId).eq('status', 'reserved');
  if (error) console.error('[ai-usage] could not release reservation', reservationId);
}

/* ---------- Payment provider webhook (provider-agnostic; no provider is connected yet) ---------- */

export interface BillingEvent {
  provider: string;
  eventId: string;
  type: 'subscription.activated' | 'subscription.renewed' | 'subscription.canceled' | 'subscription.past_due';
  userId: string;
  plan?: PlanId;
  periodStart?: string;
  periodEnd?: string;
  providerRef?: string;
}

/** HMAC-SHA256 over the raw body, hex, compared in constant time. With no secret configured nothing is ever accepted. */
export function verifyBillingSignature(rawBody: string, signature: string | null, secret: string | undefined): boolean {
  if (!secret || secret.length < 16 || !signature) return false;
  const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signature.trim().toLowerCase(), 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Applies a CONFIRMED payment event. Idempotent per (provider, eventId). A paid plan is written only for an activation/renewal
 * that carries a paid plan and a future period end; cancellation and past-due fall back to Free without touching Open Finance.
 */
export async function applyBillingEvent(ev: BillingEvent, now = new Date()): Promise<'applied' | 'duplicate' | 'ignored'> {
  const db = await admin();
  const paid = ev.type === 'subscription.activated' || ev.type === 'subscription.renewed';
  if (paid && (!ev.plan || ev.plan === 'free' || !PLANS[ev.plan] || !ev.periodStart || !ev.periodEnd || new Date(ev.periodEnd).getTime() <= now.getTime())) return 'ignored';
  const seen = await db.from('billing_events').insert({ provider: ev.provider, event_id: ev.eventId, user_id: ev.userId, event_type: ev.type });
  if (seen.error) {
    if (seen.error.code === '23505') return 'duplicate';
    throw new Error('Não foi possível registrar o evento de cobrança.');
  }
  const row: Record<string, unknown> = paid
    ? { user_id: ev.userId, plan: ev.plan as PlanId, status: 'active', current_period_start: ev.periodStart ?? null, current_period_end: ev.periodEnd ?? null, provider: ev.provider, provider_ref: ev.providerRef ?? null }
    : { user_id: ev.userId, status: ev.type === 'subscription.canceled' ? 'canceled' : 'past_due', provider: ev.provider, ...(ev.providerRef ? { provider_ref: ev.providerRef } : {}) };
  const { error } = await db.from('subscriptions').upsert(row, { onConflict: 'user_id' });
  if (error) throw new Error('Não foi possível atualizar a assinatura.');
  return 'applied';
}

export { effectivePlan };
