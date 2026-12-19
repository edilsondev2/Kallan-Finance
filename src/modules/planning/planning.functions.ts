import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { NOT_READY, isMissingSchema, projectInputSchema, progressInputSchema, stepInputSchema, wishInputSchema, type Project, type ProjectStep, type Wish } from './planning';
import { AGENT_IDS, type AgentId } from '@/modules/intelligence/agents';

/**
 * Wishes, projects and assistant style. Every call uses the signed-in user's own session (RLS) and also filters by user_id,
 * so a guessed id from another person matches nothing. The new tables are reached through an untyped client on purpose:
 * Lovable regenerates src/integrations/supabase/types.ts from the database, and these rows are typed in ./planning.
 */
type Ctx = { supabase: unknown; userId: string };
const db = (c: Ctx) => c.supabase as SupabaseClient;
const num = <T extends Record<string, unknown>>(row: T, keys: string[]): T => {
  const out: Record<string, unknown> = { ...row };
  for (const k of keys) if (out[k] !== null && out[k] !== undefined) out[k] = Number(out[k]);
  return out as T;
};
const fail = (what: string, err?: { code?: string; message?: string } | null): never => {
  if (isMissingSchema(err)) throw new Error(NOT_READY);
  throw new Error(`Não foi possível ${what}. Tente novamente.`);
};
const idOnly = z.object({ id: z.string().uuid() });

export const listWishes = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }): Promise<Wish[]> => {
  const { data, error } = await db(context).from('wishes').select('*').eq('user_id', context.userId).order('created_at', { ascending: true }).limit(500);
  if (error) return fail('carregar sua lista de desejos', error);
  return (data ?? []).map((r) => num(r as Wish, ['estimated_amount', 'saved_amount']));
});

export const saveWish = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((d: unknown) => wishInputSchema.parse(d)).handler(async ({ data, context }) => {
  (await import('@/lib/rate-limit.server')).rateLimit(`planning:${context.userId}`, 60, 60000);
  const { id, ...fields } = data;
  const row = fields;
  const q = id
    ? db(context).from('wishes').update(row).eq('id', id).eq('user_id', context.userId)
    : db(context).from('wishes').insert({ ...row, user_id: context.userId });
  const { error } = await q.select('id').single();
  if (error) return fail('salvar o desejo', error);
  return { ok: true as const };
});

export const setWishStatus = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => idOnly.extend({ status: z.enum(['open', 'done']) }).parse(d)).handler(async ({ data, context }) => {
    const { error } = await db(context).from('wishes').update({ status: data.status, completed_at: data.status === 'done' ? new Date().toISOString() : null }).eq('id', data.id).eq('user_id', context.userId).select('id').single();
    if (error) return fail('atualizar o desejo');
    return { ok: true as const };
  });

export const deleteWish = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((d: unknown) => idOnly.parse(d)).handler(async ({ data, context }) => {
  const { error } = await db(context).from('wishes').delete().eq('id', data.id).eq('user_id', context.userId).select('id').single();
  if (error) return fail('apagar o desejo');
  return { ok: true as const };
});

export const listProjects = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }): Promise<{ projects: Project[]; steps: ProjectStep[] }> => {
  const [p, s] = await Promise.all([
    db(context).from('projects').select('*').eq('user_id', context.userId).order('created_at', { ascending: true }).limit(200),
    db(context).from('project_steps').select('*').eq('user_id', context.userId).order('created_at', { ascending: true }).limit(2000),
  ]);
  if (p.error || s.error) return fail('carregar seus projetos', p.error ?? s.error);
  return {
    projects: (p.data ?? []).map((r) => num(r as Project, ['target_amount', 'saved_amount'])),
    steps: (s.data ?? []).map((r) => num(r as ProjectStep, ['amount'])),
  };
});

export const saveProject = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((d: unknown) => projectInputSchema.parse(d)).handler(async ({ data, context }) => {
  (await import('@/lib/rate-limit.server')).rateLimit(`planning:${context.userId}`, 60, 60000);
  const { id, ...fields } = data;
  const q = id
    ? db(context).from('projects').update(fields).eq('id', id).eq('user_id', context.userId)
    : db(context).from('projects').insert({ ...fields, user_id: context.userId });
  const { error } = await q.select('id').single();
  if (error) return fail('salvar o projeto', error);
  return { ok: true as const };
});

export const setProjectStatus = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => idOnly.extend({ status: z.enum(['active', 'done']) }).parse(d)).handler(async ({ data, context }) => {
    const { error } = await db(context).from('projects').update({ status: data.status, completed_at: data.status === 'done' ? new Date().toISOString() : null }).eq('id', data.id).eq('user_id', context.userId).select('id').single();
    if (error) return fail('atualizar o projeto');
    return { ok: true as const };
  });

export const deleteProject = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((d: unknown) => idOnly.parse(d)).handler(async ({ data, context }) => {
  const { error } = await db(context).from('projects').delete().eq('id', data.id).eq('user_id', context.userId).select('id').single();
  if (error) return fail('apagar o projeto');
  return { ok: true as const };
});

export const saveStep = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((d: unknown) => stepInputSchema.parse(d)).handler(async ({ data, context }) => {
  (await import('@/lib/rate-limit.server')).rateLimit(`planning:${context.userId}`, 120, 60000);
  // The project must be the caller's own (RLS also enforces this on insert and update).
  const own = await db(context).from('projects').select('id').eq('id', data.project_id).eq('user_id', context.userId).maybeSingle();
  if (own.error || !own.data) throw new Error('O projeto não está disponível para sua conta.');
  const { id, project_id, ...fields } = data;
  const q = id
    ? db(context).from('project_steps').update(fields).eq('id', id).eq('user_id', context.userId).eq('project_id', project_id)
    : db(context).from('project_steps').insert({ ...fields, project_id, user_id: context.userId });
  const { error } = await q.select('id').single();
  if (error) return fail('salvar a etapa', error);
  return { ok: true as const };
});

export const toggleStep = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => idOnly.extend({ done: z.boolean() }).parse(d)).handler(async ({ data, context }) => {
    const { error } = await db(context).from('project_steps').update({ done: data.done, done_at: data.done ? new Date().toISOString() : null }).eq('id', data.id).eq('user_id', context.userId).select('id').single();
    if (error) return fail('atualizar a etapa');
    return { ok: true as const };
  });

export const deleteStep = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((d: unknown) => idOnly.parse(d)).handler(async ({ data, context }) => {
  const { error } = await db(context).from('project_steps').delete().eq('id', data.id).eq('user_id', context.userId).select('id').single();
  if (error) return fail('apagar a etapa');
  return { ok: true as const };
});

/** Adds (or, with a negative value, takes back) an amount from the saved progress of a wish or project. Never below zero. */
export const addProgress = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((d: unknown) => progressInputSchema.parse(d)).handler(async ({ data, context }) => {
  (await import('@/lib/rate-limit.server')).rateLimit(`planning:${context.userId}`, 60, 60000);
  const table = data.entity === 'wish' ? 'wishes' : 'projects';
  const cur = await db(context).from(table).select('saved_amount').eq('id', data.id).eq('user_id', context.userId).maybeSingle();
  if (cur.error || !cur.data) throw new Error('Item não disponível para sua conta.');
  const next = Math.max(0, Math.round((Number((cur.data as { saved_amount: unknown }).saved_amount) + data.amount) * 100) / 100);
  const { error } = await db(context).from(table).update({ saved_amount: next }).eq('id', data.id).eq('user_id', context.userId).select('id').single();
  if (error) return fail('registrar o progresso');
  return { ok: true as const, saved: next };
});

/** Assistant style: stored in the user's own settings row. */
export const getAgent = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }): Promise<AgentId> => {
  const ai = await import('@/modules/intelligence/ai.server');
  return ai.loadAgent(context.supabase, context.userId);
});

export const setAgent = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ agent: z.enum(AGENT_IDS) }).parse(d)).handler(async ({ data, context }) => {
    const { error } = await db(context).from('user_settings').update({ ai_agent: data.agent }).eq('user_id', context.userId).select('user_id').single();
    if (error) return fail('salvar o estilo do assistente', error);
    return { ok: true as const, agent: data.agent };
  });
