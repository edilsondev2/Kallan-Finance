import { isOwnedRealItem, mapItemStatus } from './calculations';

/**
 * Daily automatic refresh of Open Finance data, called by the scheduler (never by the browser).
 * Only real (non-sandbox) connections are touched. Idempotent: a connection synced in the last MIN_AGE_H hours is skipped,
 * so the schedule can run more than once a day without extra work. It only READS what Malvo already holds and stores it;
 * it never creates items or consents, so it cannot generate new consent charges.
 */
const MIN_AGE_H = 20;
const BATCH = 60;
const BUDGET_MS = 50_000;

export interface DailySyncReport { checked: number; synced: number; skipped: number; failed: number; expired: number; revoked: number; stoppedEarly: boolean }

export interface SyncOptions { userId?: string; minAgeH?: number; budgetMs?: number }

export async function runDailySync(now = new Date(), opts: SyncOptions = {}): Promise<DailySyncReport> {
  const { supabaseAdmin: db } = await import('@/integrations/supabase/client.server');
  const { MalvoProvider, MalvoError } = await import('./malvo.server');
  const { syncConnection } = await import('./sync.server');
  const report: DailySyncReport = { checked: 0, synced: 0, skipped: 0, failed: 0, expired: 0, revoked: 0, stoppedEarly: false };
  const cutoff = new Date(now.getTime() - (opts.minAgeH ?? MIN_AGE_H) * 3600_000).toISOString();
  const budget = opts.budgetMs ?? BUDGET_MS;
  let query = db
    .from('of_connections')
    .select('id, user_id, provider, provider_item_id, institution_name, status, last_sync_at')
    .eq('provider', 'malvo')
    .in('status', ['completed', 'verifying', 'syncing'])
    .not('provider_item_id', 'is', null)
    .or(`last_sync_at.is.null,last_sync_at.lt.${cutoff}`)
    .order('last_sync_at', { ascending: true, nullsFirst: true })
    .limit(BATCH);
  if (opts.userId) query = query.eq('user_id', opts.userId);
  const { data: due, error } = await query;
  if (error) throw new Error('Não foi possível listar as conexões.');
  const data = [...(due ?? [])];
  if (opts.userId) {
    // A connection that is registered but has no imported data yet (the person left the page while it was still loading,
    // often on another browser) must not wait for the "synced recently" window: its last_sync_at may come from the provider.
    const [all, accs, cards, invs] = await Promise.all([
      db.from('of_connections').select('id, user_id, provider, provider_item_id, institution_name, status, last_sync_at').eq('provider', 'malvo').eq('user_id', opts.userId).in('status', ['completed', 'verifying', 'syncing']).not('provider_item_id', 'is', null).limit(50),
      db.from('accounts').select('connection_id').eq('user_id', opts.userId).not('connection_id', 'is', null),
      db.from('credit_cards').select('connection_id').eq('user_id', opts.userId).not('connection_id', 'is', null),
      db.from('investments').select('connection_id').eq('user_id', opts.userId).not('connection_id', 'is', null),
    ]);
    if (!all.error && !accs.error && !cards.error && !invs.error) {
      const withData = new Set([...(accs.data ?? []), ...(cards.data ?? []), ...(invs.data ?? [])].map((r) => r.connection_id));
      const have = new Set(data.map((c) => c.id));
      for (const c of all.data ?? []) if (!withData.has(c.id) && !have.has(c.id)) data.push(c);
    }
  }
  const provider = new MalvoProvider();
  const started = Date.now();
  for (const c of data) {
    if (Date.now() - started > budget) { report.stoppedEarly = true; break; }
    if (!c.provider_item_id) { report.skipped++; continue; }
    report.checked++;
    const conn = { id: c.id, user_id: c.user_id, provider: c.provider, provider_item_id: c.provider_item_id, institution_name: c.institution_name };
    try {
      const item = await provider.getItem(conn.provider_item_id);
      if (!isOwnedRealItem(item, conn.user_id)) { report.skipped++; continue; }
      const status = mapItemStatus(item);
      await db.from('of_connections').update({ status, status_detail: item.executionStatus ?? null }).eq('id', conn.id).eq('user_id', conn.user_id);
      if (status === 'failed' || status === 'consent_expired') { if (status === 'consent_expired') report.expired++; else report.failed++; continue; }
      await syncConnection(conn);
      report.synced++;
    } catch (e) {
      if (e instanceof MalvoError && e.status === 404) {
        await db.from('of_connections').update({ status: 'revoked', status_detail: 'ITEM_NOT_FOUND' }).eq('id', conn.id).eq('user_id', conn.user_id);
        report.revoked++;
      } else if (e instanceof MalvoError && e.code === 'ITEM_CONSENT_TERMINATED') {
        await db.from('of_connections').update({ status: 'consent_expired', status_detail: e.code }).eq('id', conn.id).eq('user_id', conn.user_id);
        report.expired++;
      } else {
        report.failed++;
        console.error('[daily-sync] connection failed', conn.id, e instanceof Error ? e.message : 'erro');
      }
    }
  }
  return report;
}
