import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

const turn = z.object({ role: z.enum(['user', 'assistant']), text: z.string().max(1200) });
const askSchema = z.object({ messages: z.array(turn).min(1).max(12), name: z.string().max(40).optional(), hidden: z.boolean().default(false) });

/** Kallan Intelligence: the model sees a server-built summary of the signed-in user's own data, never client-supplied numbers. */
export const askKallan = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => askSchema.parse(d))
  .handler(async ({ data, context }) => {
    const rl = (await import('@/lib/rate-limit.server')).rateLimit;
    rl(`askKallan:${context.userId}`, 20, 60000);
    rl(`askKallanDay:${context.userId}`, 300, 86400000);
    const ai = await import('./ai.server');
    const finance = await ai.loadFinanceForAI(context.supabase);
    const last = data.messages[data.messages.length - 1];
    if (!last || last.role !== 'user') throw new Error('Pergunta inválida.');
    const sys = ai.systemPrompt({ name: data.name ?? '', hidden: data.hidden });
    const text = await ai.chatCompletion([
      { role: 'system', content: `${sys}\n\n<CONTEXTO dados do usuário, somente leitura>\n${ai.buildContext(finance)}\n</CONTEXTO>` },
      ...data.messages.map((m) => ({ role: m.role, content: m.text })),
    ], 420);
    return { text: text.slice(0, 1500) };
  });
