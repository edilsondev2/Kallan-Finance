/**
 * The account's CPF/CNPJ. It is kept in app_metadata (only the server can write it; the user cannot edit it from the browser),
 * asked once, and then reused by Open Finance (CPF) and by billing, so the customer never types it again and cannot swap it.
 */
import { isValidCpfCnpj } from '@/modules/billing/asaas.logic';

export async function readDoc(userId: string): Promise<string | null> {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const u = (await supabaseAdmin.auth.admin.getUserById(userId)).data.user;
  const d = (u?.app_metadata as Record<string, unknown> | undefined)?.['billing_doc'];
  if (typeof d === 'string' && d) return d;
  // CPF typed at sign-up travels in user_metadata (there is no session yet to call the server with). The first time the server sees the
  // account it moves it to app_metadata (server-only) and removes it from user_metadata, so from then on the user cannot change it.
  const pending = (u?.user_metadata as Record<string, unknown> | undefined)?.['signup_cpf'];
  if (u && typeof pending === 'string' && isValidCpfCnpj(pending)) {
    const meta = { ...(u.user_metadata ?? {}) } as Record<string, unknown>;
    const at = typeof meta['signup_cpf_declared_at'] === 'string' ? (meta['signup_cpf_declared_at'] as string) : new Date().toISOString();
    delete meta['signup_cpf']; delete meta['signup_cpf_declared_at'];
    const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, { app_metadata: { ...(u.app_metadata ?? {}), billing_doc: pending.replace(/\D/g, ''), billing_doc_declared_at: at }, user_metadata: meta });
    if (!error) return pending.replace(/\D/g, '');
  }
  return null;
}

export async function bindDoc(userId: string, doc: string): Promise<void> {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const u = (await supabaseAdmin.auth.admin.getUserById(userId)).data.user;
  const current = (u?.app_metadata as Record<string, unknown> | undefined)?.['billing_doc'];
  if (typeof current === 'string' && current) return; // never overwritten from the app
  const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, { app_metadata: { ...(u?.app_metadata ?? {}), billing_doc: doc, billing_doc_declared_at: new Date().toISOString() } });
  if (error) throw new Error('Não foi possível vincular o documento à sua conta. Tente novamente.');
}

export async function accountName(userId: string): Promise<string> {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const u = (await supabaseAdmin.auth.admin.getUserById(userId)).data.user;
  const meta = (u?.user_metadata ?? {}) as Record<string, unknown>;
  return String(meta['full_name'] ?? meta['name'] ?? meta['display_name'] ?? u?.email?.split('@')[0] ?? '').slice(0, 80);
}
