import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { AiProfile } from './memory';

export type AiMemoryView = { on: boolean; facts: { i: number; t: string; at: string }[]; answers: number };
const view = (p: AiProfile): AiMemoryView => ({ on: p.on, facts: p.facts.map((f, i) => ({ i, t: f.t, at: f.at })), answers: p.answers });

export const getAiMemory = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AiMemoryView> => {
    const { loadProfile } = await import('./memory.server');
    return view(await loadProfile(context.supabase as never, context.userId));
  });

/** Turn learning on/off, forget one item, or forget everything. Only ever touches the caller's own rows. */
export const updateAiMemory = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ on: z.boolean().optional(), forget: z.number().int().min(0).max(50).optional(), forgetAll: z.boolean().optional() }).parse(d))
  .handler(async ({ data, context }): Promise<AiMemoryView> => {
    const rl = (await import('@/lib/rate-limit.server')).rateLimit;
    rl(`aiMemory:${context.userId}`, 30, 60_000);
    const { loadProfile, saveProfile } = await import('./memory.server');
    const db = context.supabase as never;
    const p = await loadProfile(db, context.userId);
    if (data.forgetAll) { p.facts = []; p.topics = {}; p.answers = 0; }
    else if (data.forget !== undefined) p.facts = p.facts.filter((_, i) => i !== data.forget);
    if (data.on !== undefined) p.on = data.on;
    await saveProfile(db, context.userId, p);
    return view(p);
  });
