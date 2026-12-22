/**
 * The account's CPF/CNPJ. It is kept in app_metadata (only the server can write it; the user cannot edit it from the browser),
 * asked once, and then reused by Open Finance (CPF) and by billing, so the customer never types it again and cannot swap it.
 */
export async function readDoc(userId: string): Promise<string | null> {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const u = (await supabaseAdmin.auth.admin.getUserById(userId)).data.user;
  const d = (u?.app_metadata as Record<string, unknown> | undefined)?.['billing_doc'];
  return typeof d === 'string' && d ? d : null;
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
  return String(meta['full_name'] ?? meta['name'] ?? u?.email?.split('@')[0] ?? '').slice(0, 80);
}
