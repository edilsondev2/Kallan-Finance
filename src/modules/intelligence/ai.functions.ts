import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

const turn = z.object({ role: z.enum(['user', 'assistant']), text: z.string().max(1200) });
const askSchema = z.object({
  messages: z.array(turn).min(1).max(12),
  name: z.string().max(40).optional(),
  hidden: z.boolean().default(false),
  conversationId: z.string().uuid().optional(),
});

export type SavedConversation = { id: string; title: string; updatedAt: string };
export type SavedMessage = { role: 'user' | 'assistant'; content: string; products?: import('./product-search').ProductResults };

/**
 * Kallan Intelligence: the model sees a server-built summary of the signed-in user's own data, never client-supplied numbers.
 * Each answered question is saved to ai_conversations / ai_messages with the user's own session (RLS applies), and the assistant
 * message carries the technical usage record (model, real token counts, cost estimate, request id) in `payload`.
 */
export const askKallan = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => askSchema.parse(d))
  .handler(async ({ data, context }): Promise<{ text: string; conversationId: string | null; remaining: number; limit: number; products?: import('./product-search').ProductResults }> => {
    const rl = (await import('@/lib/rate-limit.server')).rateLimit;
    rl(`askKallan:${context.userId}`, 20, 60000);
    rl(`askKallanDay:${context.userId}`, 300, 86400000);
    // Plan limit, enforced here (never in the browser). The answer is reserved before the call, counted only if it is delivered,
    // and the reservation is released on any error, so failures and history views never consume.
    const plans = await import('@/modules/plans/plans.server');
    const { withAiQuota } = await import('@/modules/plans/plans');
    const ent = await plans.getEntitlements(context.userId);
    const out = await withAiQuota(
      ent,
      { reserve: () => plans.reserveAiAnswer(context.userId, ent), complete: plans.completeAiAnswer, release: plans.releaseAiAnswer },
      () => answer(data, context, ent.aiLimit - ent.aiUsed - 1),
    );
    return { ...out, limit: ent.aiLimit };
  });

type AskCtx = { supabase: import('@supabase/supabase-js').SupabaseClient<import('@/integrations/supabase/types').Database>; userId: string };

async function answer(data: z.infer<typeof askSchema>, context: AskCtx, remaining: number): Promise<{ text: string; conversationId: string | null; remaining: number; products?: import('./product-search').ProductResults }> {
  {
    const ai = await import('./ai.server');
    const { estimateCost, usdBrlRate, PRICE_SOURCE } = await import('./ai-cost');
    const last = data.messages[data.messages.length - 1];
    if (!last || last.role !== 'user') throw new Error('Pergunta inválida.');
    const mem = await import('./memory');
    const memStore = await import('./memory.server');
    const profile = await memStore.loadProfile(context.supabase as never, context.userId);
    let learned: string[] = [];
    let text: string;
    let record: Record<string, unknown>;
    let products: import('./product-search').ProductResults | undefined;

    // Compra Inteligente: only a real product-search request runs the web search, and only the question itself leaves the server.
    const shop = await import('./product-search');
    const intent = shop.detectShoppingIntent(last.text);
    const search = intent.search ? await import('./product-search.server') : null;
    const research = !intent.search ? shop.detectResearchIntent(last.text) : { research: false, query: '' };
    const rsearch = research.research ? await import('./product-search.server') : null;
    const afford = await import('./afford');
    // Our own numbers never leave the server: the cross-check below is computed here, after the web answer comes back.
    const budget = async () => { try { return afford.budgetOf(await ai.loadFinanceForAI(context.supabase)); } catch { return null; } };
    if (intent.search && search?.searchEnabled()) {
      const found = await search.searchProducts(context.userId, intent.query);
      products = found.results;
      text = shop.buildAnalysis(found.results).split('\n').filter((l) => !l.startsWith('Se quiser, pergunte')).join('\n');
      const best = found.results.offers[0];
      const b = best ? await budget() : null;
      if (best && b) {
        const total = best.priceBrl + (best.shipping.brl ?? 0);
        text += `\n\n${afford.affordLines(b, total, best.installments).join('\n')}`;
      }
      record = { ...found.record, user_visible: 'products' };
    } else if (research.research && rsearch?.searchEnabled()) {
      const found = await rsearch.researchWeb(context.userId, research.query);
      const b = await budget();
      text = `${found.text}${found.sources.length ? `\n\nFontes: ${found.sources.map((s) => `${s.title} (${s.url})`).join(' · ')}` : ''}${b ? `\n\n${afford.budgetSummary(b)}` : ''}`;
      record = { ...found.record, user_visible: 'research' };
    } else {
      const finance = await ai.loadFinanceForAI(context.supabase);
      const agent = await ai.loadAgent(context.supabase, context.userId);
      const plan = (await import('./assistant')).planAsk(last.text, ai.maxCompletionTokens());
      const planning = plan.detail || agent === 'planejador' ? await ai.planningContext(context.supabase) : '';
      const block = mem.profileBlock(profile);
      const sys = `${ai.systemPrompt({ name: data.name ?? '', hidden: data.hidden, agent, guide: plan.guide })}${profile.on ? `\n${mem.MEMORY_RULES}` : ''}${block ? `\n\n${block}` : ''}`;
      // Purchase-like questions get a line computed by our own code (monthly leftover, free cash), so the model compares instead of guessing.
      const bud = plan.purchase ? afford.budgetOf(finance) : null;
      const budLine = bud ? `\nOrçamento calculado pelo app: ${afford.budgetSummary(bud).replace(/\*\*/g, '').replace(/ Me diga qual opção.*$/, '')}` : '';
      const history = (await import('./assistant')).trimHistory(data.messages);
      const r = await ai.chatCompletion([
        { role: 'system', content: `${sys}\n\n<CONTEXTO dados do usuário, somente leitura>\n${ai.buildContext(finance, new Date(), { detail: plan.detail })}${planning ? `\n${planning}` : ''}${budLine}\n</CONTEXTO>` },
        ...history.map((m) => ({ role: m.role, content: m.text })),
      ], plan.maxTokens);
      const got = mem.extractMemory(r.text);
      if (profile.on) learned = got.facts;
      text = got.text.slice(0, 1500);
      const rate = usdBrlRate(process.env['USD_BRL_RATE']);
      const cost = estimateCost(r.model, r.usage, rate);
      record = {
        kind: 'ai_usage',
        agent,
        model: r.model,
        requested_model: r.requestedModel,
        request_id: r.requestId,
        finish_reason: r.finishReason,
        input_tokens: r.usage.inputTokens,
        output_tokens: r.usage.outputTokens,
        cached_input_tokens: r.usage.cachedInputTokens,
        reasoning_tokens: r.usage.reasoningTokens,
        cost_usd: cost.costUsd,
        cost_brl: cost.costBrl,
        usd_brl_rate: rate,
        price_source: cost.costUsd === null ? null : PRICE_SOURCE,
      };
    }

    // Learn from this exchange (best effort: a failed save never costs the user their answer).
    if (profile.on) {
      try {
        await memStore.saveProfile(context.supabase as never, context.userId, { ...profile, answers: profile.answers + 1, topics: mem.bumpTopics(profile.topics, last.text), facts: mem.mergeFacts(profile.facts, learned) });
      } catch (e) { console.error('[ai-memory] not saved', e instanceof Error ? e.message : e); }
    }

    // Same record in the server log, so it survives even if saving the conversation fails.
    console.log('[ai-usage]', JSON.stringify({ user: context.userId, at: new Date().toISOString(), ...record }));

    let conversationId: string | null = null;
    try {
      const db = context.supabase;
      if (data.conversationId) {
        // RLS only returns the user's own conversation; anything else starts a new one.
        const own = await db.from('ai_conversations').select('id').eq('id', data.conversationId).maybeSingle();
        if (own.data) conversationId = own.data.id;
      }
      if (!conversationId) {
        const firstUser = data.messages.find((m) => m.role === 'user')?.text ?? last.text;
        const created = await db.from('ai_conversations').insert({ user_id: context.userId, title: firstUser.replace(/\s+/g, ' ').trim().slice(0, 60) || 'Conversa', agent: 'financeiro' }).select('id').single();
        if (created.error || !created.data) throw new Error(created.error?.message ?? 'no conversation');
        conversationId = created.data.id;
      }
      const t0 = Date.now();
      const rows = await db.from('ai_messages').insert([
        { conversation_id: conversationId, user_id: context.userId, role: 'user', content: last.text, created_at: new Date(t0).toISOString() },
        { conversation_id: conversationId, user_id: context.userId, role: 'assistant', content: text, payload: (products ? { ...record, products } : record) as never, created_at: new Date(t0 + 1).toISOString() },
      ]);
      if (rows.error) throw new Error(rows.error.message);
      await db.from('ai_conversations').update({ updated_at: new Date().toISOString() }).eq('id', conversationId);
    } catch (e) {
      console.error('[ai-history] not saved', e instanceof Error ? e.message : e);
      conversationId = data.conversationId ?? null;
    }
    return { text, conversationId, remaining: Math.max(0, remaining), ...(products ? { products } : {}) };
  }
}

/** The user's most recent saved conversations (RLS limits this to their own). */
export const listConversations = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<SavedConversation[]> => {
    const { data, error } = await context.supabase.from('ai_conversations').select('id, title, updated_at').eq('agent', 'financeiro').order('updated_at', { ascending: false }).limit(30);
    if (error) throw new Error('Não foi possível carregar as conversas.');
    return (data ?? []).map((c) => ({ id: c.id, title: c.title, updatedAt: c.updated_at }));
  });

/** Messages of one saved conversation, oldest first. */
export const loadConversation = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }): Promise<SavedMessage[]> => {
    const { data: rows, error } = await context.supabase.from('ai_messages').select('role, content, payload').eq('conversation_id', data.id).order('created_at', { ascending: true }).limit(200);
    if (error) throw new Error('Não foi possível abrir a conversa.');
    return (rows ?? []).filter((m) => m.role === 'user' || m.role === 'assistant').map((m) => {
      const p = (m.payload as { products?: import('./product-search').ProductResults } | null)?.products;
      return { role: m.role as 'user' | 'assistant', content: m.content, ...(m.role === 'assistant' && p && Array.isArray(p.offers) ? { products: p } : {}) };
    });
  });
