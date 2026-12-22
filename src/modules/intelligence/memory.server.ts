import { EMPTY_PROFILE, type AiProfile } from './memory';

/**
 * The profile lives in the user's own rows (ai_conversations agent='memoria' + one ai_messages row) under RLS: no new table,
 * nothing in the login token, and it is erased with the rest of their history. The history list only shows agent='financeiro'.
 */
type Db = {
  from: (t: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
};

async function convId(db: Db, userId: string, create: boolean): Promise<string | null> {
  const found = await db.from('ai_conversations').select('id').eq('agent', 'memoria').limit(1).maybeSingle();
  if (found.data?.id) return found.data.id as string;
  if (!create) return null;
  const made = await db.from('ai_conversations').insert({ user_id: userId, title: 'Memória da Kallan', agent: 'memoria' }).select('id').single();
  return (made.data?.id as string | undefined) ?? null;
}

export async function loadProfile(db: Db, userId: string): Promise<AiProfile> {
  try {
    const id = await convId(db, userId, false);
    if (!id) return { ...EMPTY_PROFILE, facts: [], topics: {} };
    const row = await db.from('ai_messages').select('content').eq('conversation_id', id).order('created_at', { ascending: false }).limit(1).maybeSingle();
    const j = JSON.parse((row.data?.content as string | undefined) ?? '{}') as Partial<AiProfile>;
    return {
      on: j.on !== false,
      facts: Array.isArray(j.facts) ? j.facts.filter((f) => typeof f?.t === 'string').slice(-12) : [],
      topics: j.topics && typeof j.topics === 'object' ? j.topics : {},
      answers: Number.isFinite(j.answers) ? Number(j.answers) : 0,
    };
  } catch {
    return { ...EMPTY_PROFILE, facts: [], topics: {} };
  }
}

export async function saveProfile(db: Db, userId: string, p: AiProfile): Promise<void> {
  const id = await convId(db, userId, true);
  if (!id) throw new Error('Não foi possível salvar a memória agora.');
  const ins = await db.from('ai_messages').insert({ conversation_id: id, user_id: userId, role: 'assistant', content: JSON.stringify(p), created_at: new Date().toISOString() });
  if (ins.error) throw new Error('Não foi possível salvar a memória agora.');
  // Keep a single row: drop the older versions after the new one is safely written.
  const all = await db.from('ai_messages').select('id').eq('conversation_id', id).order('created_at', { ascending: false });
  const old = ((all.data ?? []) as { id: string }[]).slice(1).map((r) => r.id);
  if (old.length) await db.from('ai_messages').delete().in('id', old);
}
