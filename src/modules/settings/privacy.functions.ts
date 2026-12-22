import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

/** Tables the person owns, by the column that points at them (LGPD: export and erasure). */
const OWNED: [string, string][] = [
  ['profiles', 'id'], ['user_settings', 'user_id'], ['accounts', 'user_id'], ['balance_snapshots', 'user_id'], ['credit_cards', 'user_id'],
  ['card_invoices', 'user_id'], ['investments', 'user_id'], ['categories', 'user_id'], ['transactions', 'user_id'], ['goals', 'user_id'],
  ['goal_contributions', 'user_id'], ['notifications', 'user_id'], ['ai_conversations', 'user_id'], ['ai_messages', 'user_id'],
  ['diagnostics', 'user_id'], ['action_plans', 'user_id'], ['action_plan_steps', 'user_id'], ['businesses', 'owner_id'], ['business_entries', 'user_id'],
  ['posts', 'author_id'], ['post_comments', 'author_id'], ['post_reactions', 'user_id'], ['events', 'author_id'], ['of_consents', 'user_id'],
];
/** Tables that exist only after later migrations: skipped when missing, never allowed to break export or erasure. */
const OPTIONAL_TABLES = ['category_budgets', 'subscriptions', 'ai_usage', 'project_steps', 'projects', 'wishes'];
/** Provider identifiers and tokens never leave the server: only what the person can already see. */
const CONNECTION_COLUMNS = 'id, provider, institution_name, status, last_sync_at, created_at';
/** Delete children before parents; profiles last so community rows cascade cleanly. */
const ERASE: [string, string][] = [
  ['action_plan_steps', 'user_id'], ['action_plans', 'user_id'], ['diagnostics', 'user_id'], ['ai_messages', 'user_id'], ['ai_conversations', 'user_id'],
  ['goal_contributions', 'user_id'], ['goals', 'user_id'], ['business_entries', 'user_id'], ['transactions', 'user_id'], ['card_invoices', 'user_id'],
  ['credit_cards', 'user_id'], ['balance_snapshots', 'user_id'], ['accounts', 'user_id'], ['investments', 'user_id'], ['of_consents', 'user_id'],
  ['of_connections', 'user_id'], ['categories', 'user_id'], ['notifications', 'user_id'], ['reports', 'reporter_id'], ['user_roles', 'user_id'],
  ['user_settings', 'user_id'],
];

export const exportMyData = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  (await import('@/lib/rate-limit.server')).rateLimit(`exportMyData:${context.userId}`, 3, 60000);
  const db = context.supabase as unknown as { from: (t: string) => { select: (c: string) => { eq: (k: string, v: string) => { limit: (n: number) => Promise<{ data: unknown[] | null; error: unknown }>; range: (a: number, b: number) => Promise<{ data: unknown[] | null; error: unknown }> } } } };
  const out: Record<string, unknown> = { exported_at: new Date().toISOString(), user_id: context.userId };
  for (const [table, col] of OWNED) {
    const all: unknown[] = [];
    for (let from = 0; from < 100000; from += 1000) {
      const r = await db.from(table).select('*').eq(col, context.userId).range(from, from + 999);
      if (r.error) throw new Error('Não foi possível reunir todos os seus dados. Tente novamente.');
      const page = r.data ?? [];
      all.push(...page);
      if (page.length < 1000) break;
    }
    out[table] = all;
  }
  // Optional table (exists only after the budgets migration): a missing table must never break the export.
  for (const t of OPTIONAL_TABLES) {
    try {
      const b = await db.from(t).select('*').eq('user_id', context.userId).limit(2000);
      if (!b.error) out[t] = b.data ?? [];
    } catch { /* table not created yet */ }
  }
  const c = await db.from('of_connections').select(CONNECTION_COLUMNS).eq('user_id', context.userId).limit(500);
  if (c.error) throw new Error('Não foi possível reunir suas conexões.');
  out['of_connections'] = c.data ?? [];
  // The export is JSON; transmit its text rather than unknown database values through RPC.
  return JSON.stringify(out);
});

export const deleteMyAccount = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ confirm: z.literal('EXCLUIR') }).parse(d))
  .handler(async ({ context }) => {
    (await import('@/lib/rate-limit.server')).rateLimit(`deleteMyAccount:${context.userId}`, 3, 600000);
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const uid = context.userId;
    // 0. A paid subscription must stop charging BEFORE anything is erased. If Asaas cannot be reached the deletion stops, so nobody is charged after leaving.
    try {
      const sub = await supabaseAdmin.from('subscriptions').select('provider, provider_ref').eq('user_id', uid).maybeSingle();
      if (sub.data?.provider === 'asaas' && sub.data.provider_ref?.startsWith('sub_')) {
        const asaas = await import('./../billing/asaas.server');
        if (asaas.asaasConfigured()) {
          try { await asaas.cancelSubscription(sub.data.provider_ref); }
          catch (e) { if (!(e instanceof asaas.AsaasError && e.status === 404)) throw new Error('Não foi possível cancelar sua assinatura agora. Nada foi excluído; tente de novo em instantes.'); }
        }
      }
    } catch (e) { if (e instanceof Error && e.message.startsWith('Não foi possível cancelar')) throw e; /* subscriptions table not created yet */ }
    // 1. End bank consents at the provider (best effort: a failure must not trap the person's right to erasure).
    try {
      const { MalvoProvider } = await import('./../open-finance/malvo.server');
      const conns = await supabaseAdmin.from('of_connections').select('provider_item_id').eq('user_id', uid);
      const p = new MalvoProvider();
      for (const c of conns.data ?? []) if (c.provider_item_id) { try { await p.revokeConsent(c.provider_item_id); } catch { /* already gone */ } }
    } catch { /* provider not configured */ }
    // 2. Files in the private media bucket.
    try {
      const listed = await supabaseAdmin.storage.from('media').list(uid, { limit: 1000 });
      const paths: string[] = [];
      for (const f of listed.data ?? []) {
        if (f.id) paths.push(`${uid}/${f.name}`);
        else { const sub = await supabaseAdmin.storage.from('media').list(`${uid}/${f.name}`, { limit: 1000 }); for (const s of sub.data ?? []) paths.push(`${uid}/${f.name}/${s.name}`); }
      }
      if (paths.length) await supabaseAdmin.storage.from('media').remove(paths);
    } catch { /* nothing to remove */ }
    // 3. Database rows, children first.
    const admin = supabaseAdmin as unknown as { from: (t: string) => { delete: () => { eq: (k: string, v: string) => Promise<{ error: unknown }> } } };
    for (const [table, col] of ERASE) {
      const r = await admin.from(table).delete().eq(col, uid);
      if (r.error) throw new Error('Não foi possível excluir todos os seus dados. Nada foi encerrado; tente de novo.');
    }
    for (const t of OPTIONAL_TABLES) {
      const r = (await admin.from(t).delete().eq('user_id', uid)) as { error: { code?: string; message?: string } | null };
      if (r.error && !(r.error.code === '42P01' || r.error.code === 'PGRST205' || /does not exist|schema cache/i.test(r.error.message ?? ''))) throw new Error('Não foi possível excluir todos os seus dados. Nada foi encerrado; tente de novo.');
    }
    // Billing events keep only provider/event ids (no personal data); the link to the person is removed.
    try { await (supabaseAdmin as unknown as { from: (t: string) => { update: (v: object) => { eq: (k: string, v: string) => Promise<unknown> } } }).from('billing_events').update({ user_id: null }).eq('user_id', uid); } catch { /* table not created yet */ }
    const prof = await admin.from('profiles').delete().eq('id', uid);
    if (prof.error) throw new Error('Não foi possível excluir seu perfil. Tente de novo.');
    // Audit rows are removed last: deleting the profile can itself write audit entries (business cascade).
    const audit = await admin.from('audit_logs').delete().eq('user_id', uid);
    if (audit.error) throw new Error('Não foi possível excluir todos os seus dados. Tente de novo.');
    // 4. The login itself.
    const gone = await supabaseAdmin.auth.admin.deleteUser(uid);
    if (gone.error) throw new Error('Seus dados foram removidos, mas o login não. Fale com o suporte.');
    return { ok: true };
  });
