import { asaasBaseUrl, type AsaasPayment } from './asaas.logic';

/** Server-only. The API key lives in the app's secrets (never in the repo or in the browser). */
export function asaasKey(): string | null {
  for (const n of ['ASAAS_API_KEY', 'ASAAS_KEY', 'ASAS_API_KEY']) { const v = process.env[n]?.trim(); if (v) return v; }
  return null;
}
export const asaasConfigured = () => !!asaasKey();

export class AsaasError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

async function call<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const key = asaasKey();
  if (!key) throw new AsaasError('Pagamentos ainda não estão configurados.', 503);
  const res = await fetch(`${asaasBaseUrl(key)}${path}`, {
    method,
    headers: { 'content-type': 'application/json', access_token: key, 'user-agent': 'KallanFinance/1.0' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(15000),
  });
  const text = await res.text();
  let json: unknown = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* non-JSON body */ }
  if (!res.ok) {
    const first = (json as { errors?: { description?: string }[] } | null)?.errors?.[0]?.description;
    console.error('[asaas]', method, path.split('?')[0], res.status);
    throw new AsaasError(first ?? 'O provedor de pagamento recusou a operação.', res.status);
  }
  return json as T;
}

export interface AsaasSubscription { id: string; externalReference?: string | null; status?: string }
interface List<T> { data: T[] }

export async function ensureCustomer(a: { userId: string; name: string; email: string; cpfCnpj: string }): Promise<string> {
  const found = await call<List<{ id: string }>>('GET', `/customers?externalReference=${encodeURIComponent(a.userId)}&limit=1`);
  const existing = found.data[0];
  if (existing) { await call('PUT', `/customers/${existing.id}`, { name: a.name, email: a.email, cpfCnpj: a.cpfCnpj }); return existing.id; }
  const c = await call<{ id: string }>('POST', '/customers', { name: a.name, email: a.email, cpfCnpj: a.cpfCnpj, externalReference: a.userId, notificationDisabled: false });
  return c.id;
}

/** True when this CPF/CNPJ already belongs to an Asaas customer created for a different Kallan account. */
export async function docUsedByOther(cpfCnpj: string, userId: string): Promise<boolean> {
  const r = await call<List<{ externalReference?: string | null; deleted?: boolean }>>('GET', `/customers?cpfCnpj=${encodeURIComponent(cpfCnpj)}&limit=20`);
  return r.data.some((c) => !c.deleted && !!c.externalReference && c.externalReference !== userId);
}

export async function createSubscription(a: { customer: string; value: number; description: string; externalReference: string; dueDate: string }): Promise<AsaasSubscription> {
  return call<AsaasSubscription>('POST', '/subscriptions', { customer: a.customer, billingType: 'UNDEFINED', value: a.value, nextDueDate: a.dueDate, cycle: 'MONTHLY', description: a.description, externalReference: a.externalReference });
}
export const getSubscription = (id: string) => call<AsaasSubscription>('GET', `/subscriptions/${encodeURIComponent(id)}`);
export const cancelSubscription = (id: string) => call('DELETE', `/subscriptions/${encodeURIComponent(id)}`);
export const getPayment = (id: string) => call<AsaasPayment & { invoiceUrl?: string }>('GET', `/payments/${encodeURIComponent(id)}`);
export async function subscriptionPayments(id: string): Promise<(AsaasPayment & { invoiceUrl?: string; dueDate?: string })[]> {
  return (await call<List<AsaasPayment & { invoiceUrl?: string; dueDate?: string }>>('GET', `/subscriptions/${encodeURIComponent(id)}/payments?limit=10`)).data;
}
export const refundPayment = (id: string) => call('POST', `/payments/${encodeURIComponent(id)}/refund`, { description: 'Reembolso solicitado pelo cliente (direito de arrependimento, 7 dias)' });
