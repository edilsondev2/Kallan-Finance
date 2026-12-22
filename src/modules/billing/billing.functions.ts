import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { rateLimit } from '@/lib/rate-limit.server';
import { isValidCpfCnpj, onlyDigits } from './asaas.logic';

const SAFE = (e: unknown) => new Error(e instanceof Error && e.message ? e.message : 'Não foi possível concluir. Tente novamente.');

export const getBilling = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { billingState } = await import('./billing.server');
    return billingState(context.userId);
  });

export const startCheckout = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ plan: z.enum(['start', 'pro']), cpfCnpj: z.string().max(20).optional(), declared: z.boolean().optional() }).parse(d))
  .handler(async ({ context, data }) => {
    rateLimit(`checkout:${context.userId}`, 5, 10 * 60_000);
    if (data.cpfCnpj && !isValidCpfCnpj(data.cpfCnpj)) throw new Error('CPF ou CNPJ inválido. Confira os números.');
    try {
      const { asaasConfigured } = await import('./asaas.server');
      if (!asaasConfigured()) throw new Error('A contratação ainda está sendo configurada. Tente novamente em breve.');
      const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
      const u = (await supabaseAdmin.auth.admin.getUserById(context.userId)).data.user;
      const email = u?.email;
      if (!email) throw new Error('Sua conta precisa de um e-mail para a cobrança.');
      const meta = (u?.user_metadata ?? {}) as Record<string, unknown>;
      const name = String(meta['full_name'] ?? meta['name'] ?? email.split('@')[0]).slice(0, 80);
      const { startCheckout: go } = await import('./billing.server');
      return await go({ userId: context.userId, email, name, cpfCnpj: data.cpfCnpj ? onlyDigits(data.cpfCnpj) : null, declared: data.declared === true, plan: data.plan });
    } catch (e) { throw SAFE(e); }
  });

export const cancelSubscription = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    rateLimit(`cancel-sub:${context.userId}`, 5, 10 * 60_000);
    try { const { cancelMine } = await import('./billing.server'); return await cancelMine(context.userId); } catch (e) { throw SAFE(e); }
  });

export const requestRefund = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    rateLimit(`refund:${context.userId}`, 3, 60 * 60_000);
    try { const { refundMine } = await import('./billing.server'); await refundMine(context.userId); return { ok: true as const }; } catch (e) { throw SAFE(e); }
  });
