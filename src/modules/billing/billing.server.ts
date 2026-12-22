import type { SupabaseClient } from '@supabase/supabase-js';
import { applyBillingEvent } from '@/modules/plans/plans.server';
import { parseExternalRef, toBillingEvent, refundWindow, planPrice, makeExternalRef, isValidCpfCnpj, maskDoc, type AsaasWebhook, type PaidPlan } from './asaas.logic';
import * as asaas from './asaas.server';

async function admin(): Promise<SupabaseClient> {
  return (await import('@/integrations/supabase/client.server')).supabaseAdmin as unknown as SupabaseClient;
}

/** Re-reads the payment from Asaas (truth), resolves user and plan from our own reference, then applies the generic billing event. */
export async function handleAsaasWebhook(w: AsaasWebhook): Promise<'applied' | 'duplicate' | 'ignored'> {
  const id = w.payment?.id;
  if (!w.event || !id) return 'ignored';
  const live = await asaas.getPayment(id);
  let ref = parseExternalRef(live.externalReference);
  if (!ref && live.subscription) ref = parseExternalRef((await asaas.getSubscription(live.subscription)).externalReference);
  const ev = toBillingEvent({ ...w, payment: { ...live, id } }, ref);
  if (!ev) return 'ignored';
  return applyBillingEvent(ev);
}

async function current(userId: string) {
  const db = await admin();
  const { data } = await db.from('subscriptions').select('plan, status, current_period_end, provider, provider_ref').eq('user_id', userId).maybeSingle();
  return data as { plan: string; status: string; current_period_end: string | null; provider: string | null; provider_ref: string | null } | null;
}

/** The billing document is kept in app_metadata (only the server can write it; the user cannot edit it from the browser). */
export async function lockedDoc(userId: string): Promise<string | null> {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const u = (await supabaseAdmin.auth.admin.getUserById(userId)).data.user;
  const d = (u?.app_metadata as Record<string, unknown> | undefined)?.['billing_doc'];
  return typeof d === 'string' && d ? d : null;
}
async function maskedDoc(userId: string): Promise<string | null> {
  try { const d = await lockedDoc(userId); return d ? maskDoc(d) : null; } catch { return null; }
}
async function lockDoc(userId: string, doc: string): Promise<void> {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const u = (await supabaseAdmin.auth.admin.getUserById(userId)).data.user;
  const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, { app_metadata: { ...(u?.app_metadata ?? {}), billing_doc: doc, billing_doc_declared_at: new Date().toISOString() } });
  if (error) throw new Error('Não foi possível vincular o documento à sua conta. Tente novamente.');
}

export async function startCheckout(a: { userId: string; email: string; name: string; cpfCnpj: string | null; declared: boolean; plan: PaidPlan }): Promise<{ url: string }> {
  const sub = await current(a.userId);
  const active = !!sub && sub.status === 'active' && !!sub.current_period_end && new Date(sub.current_period_end).getTime() > Date.now();
  if (active && sub.plan === a.plan) throw new Error('Você já tem este plano ativo.');
  // The document is bound to the account: once linked it is never asked again and cannot be swapped from the app.
  const locked = await lockedDoc(a.userId);
  const doc = locked ?? a.cpfCnpj;
  if (!doc || !isValidCpfCnpj(doc)) throw new Error('CPF ou CNPJ inválido. Confira os números.');
  if (!locked) {
    if (!a.declared) throw new Error('Confirme que o CPF ou CNPJ é seu para continuar.');
    if (await asaas.docUsedByOther(doc, a.userId)) throw new Error('Este CPF ou CNPJ já está vinculado a outra conta. Entre na conta original ou fale com o suporte.');
  }
  const customer = await asaas.ensureCustomer({ userId: a.userId, name: a.name, email: a.email, cpfCnpj: doc });
  const today = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10); // Brasília
  const created = await asaas.createSubscription({ customer, value: planPrice(a.plan), description: `Kallan Finance — plano ${a.plan === 'pro' ? 'Pro' : 'Start'}`, externalReference: makeExternalRef(a.userId, a.plan), dueDate: today });
  const payments = await asaas.subscriptionPayments(created.id);
  const url = payments.find((p) => p.invoiceUrl)?.invoiceUrl;
  if (!url) throw new Error('Não foi possível gerar o link de pagamento. Tente novamente.');
  // Changing plan: the previous Asaas subscription stops charging; access of the paid period is kept until it ends.
  if (active && sub.provider === 'asaas' && sub.provider_ref?.startsWith('sub_')) await asaas.cancelSubscription(sub.provider_ref).catch(() => undefined);
  if (!locked) await lockDoc(a.userId, doc);
  return { url };
}

export interface BillingState { docMasked: string | null; configured: boolean; paid: boolean; canCancel: boolean; refundUntil: string | null; periodEnd: string | null }

export async function billingState(userId: string): Promise<BillingState> {
  const sub = await current(userId);
  const paid = !!sub && sub.plan !== 'free' && sub.status === 'active' && !!sub.current_period_end && new Date(sub.current_period_end).getTime() > Date.now();
  const base: BillingState = { docMasked: await maskedDoc(userId), configured: asaas.asaasConfigured(), paid, canCancel: false, refundUntil: null, periodEnd: sub?.current_period_end ?? null };
  if (!paid || sub?.provider !== 'asaas' || !sub.provider_ref?.startsWith('sub_') || !base.configured) return base;
  base.canCancel = true;
  try {
    const last = (await asaas.subscriptionPayments(sub.provider_ref)).find((p) => ['CONFIRMED', 'RECEIVED'].includes(p.status ?? ''));
    if (last) { const w = refundWindow(last); if (w.eligible) base.refundUntil = w.until.toISOString(); }
  } catch { /* state is informative: without the provider we just hide the refund button */ }
  return base;
}

export async function cancelMine(userId: string): Promise<{ until: string | null }> {
  const sub = await current(userId);
  if (!sub || sub.provider !== 'asaas' || !sub.provider_ref?.startsWith('sub_')) throw new Error('Não há assinatura para cancelar.');
  await asaas.cancelSubscription(sub.provider_ref);
  return { until: sub.current_period_end };
}

/** Automatic refund inside the 7-day window: refunds the last payment at Asaas, stops renewals and returns the user to Free at once. */
export async function refundMine(userId: string): Promise<void> {
  const sub = await current(userId);
  if (!sub || sub.provider !== 'asaas' || !sub.provider_ref?.startsWith('sub_')) throw new Error('Não há pagamento para reembolsar.');
  const last = (await asaas.subscriptionPayments(sub.provider_ref)).find((p) => ['CONFIRMED', 'RECEIVED'].includes(p.status ?? ''));
  if (!last || !refundWindow(last).eligible) throw new Error('O prazo de 7 dias para reembolso automático já passou. Fale com o suporte.');
  await asaas.refundPayment(last.id);
  await asaas.cancelSubscription(sub.provider_ref).catch(() => undefined);
  await applyBillingEvent({ provider: 'asaas', eventId: `${last.id}:refund`, type: 'subscription.canceled', userId, providerRef: sub.provider_ref });
}
