import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { OpenFinanceInstitution } from './provider';
import { mapItemStatus, isOwnedRealItem, institutionExists, isValidCpf, onlyDigits } from './calculations';

export const listOpenFinanceInstitutions = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async (): Promise<OpenFinanceInstitution[]> => {
  const { MalvoProvider } = await import('./malvo.server');
  return new MalvoProvider().listInstitutions();
});

let logoCache: { at: number; map: Record<string, string> } | null = null;
/** name -> logo url for the provider catalog, so Wallet can show the institution's logo. */
export const getInstitutionLogos = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async () => {
  if (logoCache && Date.now() - logoCache.at < 10 * 60_000) return logoCache.map;
  const map: Record<string, string> = {};
  try {
    const { MalvoProvider } = await import('./malvo.server');
    for (const i of await new MalvoProvider().listInstitutions()) if (i.imageUrl) map[i.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()] = i.imageUrl;
    logoCache = { at: Date.now(), map };
  } catch { throw new Error('logos'); /* cosmetic: the client keeps initials and retries later */ }
  return map;
});

/** Technical detail for the empty state: is test mode on, and what does Malvo return per listing variant. */
export const openFinanceDiagnostics = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async () => {
  const { probeConnectors, sandboxAllowed, credentialStatus } = await import('./malvo.server');
  const creds = credentialStatus();
  try {
    return { sandboxMode: sandboxAllowed(), creds, probes: await probeConnectors() };
  } catch {
    return { sandboxMode: sandboxAllowed(), creds, probes: [] };
  }
});

export const createConnectToken = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ institutionId: z.string().regex(/^\d+$/), origin: z.string().regex(/^https:\/\/[a-z0-9.-]+(:\d+)?$/i).max(200).optional() }).parse(d))
  .handler(async ({ data, context }) => {
    (await import('@/lib/rate-limit.server')).rateLimit(`createConnectToken:${context.userId}`, 8, 60000);
    const { MalvoProvider, sandboxAllowed } = await import('./malvo.server');
    const provider = new MalvoProvider();
    const institutions = await provider.listInstitutions();
    if (!institutionExists(institutions, data.institutionId, sandboxAllowed())) throw new Error('Esta instituição não está habilitada para conexões reais.');
    const { getRequest } = await import('@tanstack/react-start/server');
    const host = getRequest()?.headers.get('x-forwarded-host') ?? getRequest()?.headers.get('host') ?? '';
    // The return address must be this app's own origin: never a caller-chosen site.
    const returnUrl = data.origin && new URL(data.origin).host === host ? `${data.origin}/open-finance?src=kallan` : undefined;
    return provider.createConnectToken(context.userId, returnUrl);
  });

/**
 * Starts the connection with the CPF already informed, so the user goes straight to the institution (no Malvo screen).
 * Returns authUrl=null when Malvo could not start it directly; the client then falls back to the Malvo widget.
 * The CPF is sent once to Malvo and is neither stored nor logged.
 */
export const startDirectConnection = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ institutionId: z.string().regex(/^\d+$/), cpf: z.string().max(20).refine(isValidCpf), origin: z.string().regex(/^https:\/\/[a-z0-9.-]+(:\d+)?$/i).max(200) }).parse(d))
  .handler(async ({ data, context }): Promise<{ itemId: string | null; authUrl: string | null }> => {
    (await import('@/lib/rate-limit.server')).rateLimit(`startDirectConnection:${context.userId}`, 6, 60000);
    const { MalvoProvider, sandboxAllowed } = await import('./malvo.server');
    const provider = new MalvoProvider();
    const institutions = await provider.listInstitutions();
    if (!institutionExists(institutions, data.institutionId, sandboxAllowed())) throw new Error('Esta instituição não está habilitada para conexões reais.');
    const { getRequest } = await import('@tanstack/react-start/server');
    const host = getRequest()?.headers.get('x-forwarded-host') ?? getRequest()?.headers.get('host') ?? '';
    if (new URL(data.origin).host !== host) return { itemId: null, authUrl: null };
    try {
      return await provider.createItem(context.userId, Number(data.institutionId), onlyDigits(data.cpf), `${data.origin}/open-finance?src=kallan`);
    } catch {
      return { itemId: null, authUrl: null };
    }
  });

const uuid = z.string().uuid();

const CONN_COLS = 'id, user_id, provider, provider_item_id, institution_name, status';

async function loadConnection(id: string, userId: string) {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data } = await supabaseAdmin.from('of_connections').select(CONN_COLS).eq('id', id).eq('user_id', userId).in('provider', ['malvo', 'malvo_sandbox']).maybeSingle();
  if (!data?.provider_item_id) throw new Error('Conexão não encontrada.');
  return { ...data, provider_item_id: data.provider_item_id };
}

/** Records an item the user just authorized, then imports its data. Trusts only what the provider returns for it. */
export const registerConnection = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ itemId: uuid }).parse(d))
  .handler(async ({ data, context }) => {
    (await import('@/lib/rate-limit.server')).rateLimit(`registerConnection:${context.userId}`, 10, 60000);
    const { MalvoProvider, MalvoError, sandboxAllowed } = await import('./malvo.server');
    const { syncConnection } = await import('./sync.server');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const item = await new MalvoProvider().getItem(data.itemId);
    const status = mapItemStatus(item);
    const sandbox = item.connector.isSandbox === true;
    // A sandbox item is accepted only in test mode and only for its owner; it is stored under its own provider name so it can never pass for a real bank.
    const owner = item.clientUserId == null || item.clientUserId === '' ? 'missing' : item.clientUserId === context.userId ? 'match' : 'mismatch';
    // Sandbox items may come back without clientUserId; the item id is an unguessable UUID obtained from the widget session, and test mode only holds fake data.
    const allowed = sandbox ? sandboxAllowed() && (owner === 'match' || owner === 'missing') : isOwnedRealItem(item, context.userId);
    if (!allowed) {
      console.error('[open-finance] register rejected', { sandbox, owner, testMode: sandboxAllowed(), isSandbox: item.connector.isSandbox });
      throw new Error(`Conexão não pertence a esta conta (sandbox=${String(item.connector.isSandbox)}, dono=${owner}, modo teste=${sandboxAllowed() ? 'ligado' : 'desligado'}).`);
    }
    // Never take over an item that is already stored for another account.
    const existing = await supabaseAdmin.from('of_connections').select('user_id').eq('provider', sandbox ? 'malvo_sandbox' : 'malvo').eq('provider_item_id', item.id).maybeSingle();
    if (existing.data && existing.data.user_id !== context.userId) throw new Error('Conexão não pertence a esta conta.');
    const { data: row, error } = await supabaseAdmin
      .from('of_connections')
      .upsert({ user_id: context.userId, provider: sandbox ? 'malvo_sandbox' : 'malvo', provider_item_id: item.id, institution_name: item.connector.name, status, status_detail: item.executionStatus ?? null, last_sync_at: item.lastUpdatedAt ?? null }, { onConflict: 'provider,provider_item_id' })
      .select('id, user_id, provider, provider_item_id, institution_name, status')
      .single();
    if (error || !row?.provider_item_id) throw new Error('Não foi possível salvar a conexão.');
    let sync: Awaited<ReturnType<typeof syncConnection>> | null = null;
    let syncError: string | null = null;
    // In test mode a sandbox item may report a non-success status right after connecting; still try to import so the data can be checked.
    if (status === 'completed' || status === 'verifying' || status === 'syncing' || status === 'connecting' || status === 'awaiting_authorization' || (sandbox && status === 'failed')) {
      try { sync = await syncConnection({ ...row, provider_item_id: row.provider_item_id }); }
      catch (e) {
        if (e instanceof MalvoError && e.code === 'ITEM_CONSENT_TERMINATED') await supabaseAdmin.from('of_connections').update({ status: 'consent_expired', status_detail: e.code }).eq('id', row.id);
        syncError = 'A importação dos dados falhou. Use "Atualizar dados" para tentar de novo.';
      }
    }
    return { id: row.id, status: row.status, sandbox, sync, syncError, providerStatus: item.status, providerExecution: item.executionStatus ?? null };
  });

/** Re-reads the item status from Malvo and imports the latest data. */
export const refreshConnection = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ connectionId: uuid }).parse(d))
  .handler(async ({ data, context }) => {
    (await import('@/lib/rate-limit.server')).rateLimit(`refreshConnection:${context.userId}`, 8, 60000);
    const { MalvoProvider, MalvoError, sandboxAllowed } = await import('./malvo.server');
    const { syncConnection, isTestConnection } = await import('./sync.server');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const conn = await loadConnection(data.connectionId, context.userId);
    if (conn.status === 'revoked') throw new Error('Esta conexão foi revogada. Conecte a instituição de novo.');
    let patch: { status: 'revoked' | ReturnType<typeof mapItemStatus>; status_detail: string | null; last_sync_at?: string | null };
    try {
      const item = await new MalvoProvider().getItem(conn.provider_item_id);
      const owned = isTestConnection(conn) ? sandboxAllowed() && (!item.clientUserId || item.clientUserId === context.userId) : isOwnedRealItem(item, context.userId);
      if (!owned) throw new Error('Conexão não autorizada.');
      patch = { status: mapItemStatus(item), status_detail: item.executionStatus ?? null, last_sync_at: item.lastUpdatedAt ?? null };
    } catch (e) {
      if (e instanceof MalvoError && e.status === 404) patch = { status: 'revoked', status_detail: 'ITEM_NOT_FOUND' };
      else throw new Error('Não foi possível consultar o provedor.');
    }
    const saved = await supabaseAdmin.from('of_connections').update(patch).eq('id', conn.id).eq('user_id', context.userId);
    if (saved.error) throw new Error('Não foi possível atualizar a conexão.');
    let sync: Awaited<ReturnType<typeof syncConnection>> | null = null;
    if (patch.status !== 'revoked' && patch.status !== 'failed' && patch.status !== 'consent_expired') {
      try { sync = await syncConnection(conn); }
      catch (e) {
        if (e instanceof MalvoError && e.code === 'ITEM_CONSENT_TERMINATED') await supabaseAdmin.from('of_connections').update({ status: 'consent_expired', status_detail: e.code }).eq('id', conn.id);
        throw new Error('A importação dos dados falhou.');
      }
    }
    return { status: patch.status, sync };
  });

/** Shows what Malvo returns for a connection next to what Kallan stored (counts and balances). */
export const inspectConnection = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ connectionId: uuid }).parse(d))
  .handler(async ({ data, context }) => {
    (await import('@/lib/rate-limit.server')).rateLimit(`inspectConnection:${context.userId}`, 10, 60000);
    const { inspectConnection: inspect } = await import('./sync.server');
    try { return await inspect(await loadConnection(data.connectionId, context.userId)); }
    catch (e) { console.error('[open-finance] inspect failed', e instanceof Error ? e.message : 'erro'); throw new Error('Não foi possível conferir os dados agora.'); }
  });

export const revokeConnection = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ connectionId: uuid }).parse(d))
  .handler(async ({ data, context }) => {
    (await import('@/lib/rate-limit.server')).rateLimit(`revokeConnection:${context.userId}`, 10, 60000);
    const { MalvoProvider, MalvoError } = await import('./malvo.server');
    const { deleteConnectionData, isTestConnection } = await import('./sync.server');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const conn = await loadConnection(data.connectionId, context.userId);
    try { await new MalvoProvider().revokeConsent(conn.provider_item_id); }
    catch (e) { if (!(e instanceof MalvoError && e.status === 404)) throw new Error('Não foi possível revogar no provedor.'); }
    if (isTestConnection(conn)) {
      // Test data is removed completely so it cannot linger next to real data.
      await deleteConnectionData(conn);
      const gone = await supabaseAdmin.from('of_connections').delete().eq('id', conn.id).eq('user_id', context.userId);
      if (gone.error) throw new Error('Não foi possível remover a conexão de teste.');
      return { ok: true };
    }
    const saved = await supabaseAdmin.from('of_connections').update({ status: 'revoked', status_detail: 'REVOKED_BY_USER' }).eq('id', conn.id).eq('user_id', context.userId);
    if (saved.error) throw new Error('Não foi possível salvar a revogação.');
    return { ok: true };
  });

export const listMyConnections = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data, error } = await context.supabase.from('of_connections').select('id, provider, institution_name, status, status_detail, last_sync_at, created_at').order('created_at', { ascending: false });
  if (error) throw new Error('Não foi possível carregar suas conexões.');
  return data ?? [];
});
