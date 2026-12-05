import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { Entitlements, Feature } from './plans';

/** Current plan, AI usage of the cycle and what the plan includes. Reading it never consumes anything. */
export const getMyPlan = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Entitlements> => {
    const { getEntitlements } = await import('./plans.server');
    return getEntitlements(context.userId);
  });

const reportKind = z.enum(['compare', 'categories', 'variations', 'recommendations', 'goals', 'diagnosis', 'action_plan', 'projection', 'patterns', 'advanced']);
export type ReportKind = z.infer<typeof reportKind>;
const FEATURE_OF: Record<ReportKind, Feature> = {
  compare: 'month_comparison', categories: 'category_report', variations: 'expense_variations', recommendations: 'recommendations', goals: 'goal_tracking',
  diagnosis: 'full_diagnosis', action_plan: 'action_plan', projection: 'projection', patterns: 'patterns', advanced: 'advanced_report',
};

/** Brazil's calendar "now": the server runs in UTC. */
const brNow = () => new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));

/** Runs one analysis on the user's real records. The plan is checked here, on the server, before any data is computed. */
export const getPlanReport = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ kind: reportKind }).parse(d))
  .handler(async ({ data, context }) => {
    const { requireFeature } = await import('./plans.server');
    await requireFeature(context.userId, FEATURE_OF[data.kind] as Feature);
    const { loadFinanceForAI } = await import('@/modules/intelligence/ai.server');
    const r = await import('./reports');
    const { monthKeyOf } = await import('@/modules/finance/calculations');
    const d = await loadFinanceForAI(context.supabase, 200);
    const now = brNow(), ref = monthKeyOf(now);
    switch (data.kind) {
      case 'compare': return { kind: data.kind, result: r.compareMonths(d, ref, now) } as const;
      case 'categories': return { kind: data.kind, result: r.categoryReport(d, ref) } as const;
      case 'variations': return { kind: data.kind, result: r.expenseVariations(d, ref, now) } as const;
      case 'recommendations': return { kind: data.kind, result: r.recommendations(d, ref, now) } as const;
      case 'goals': {
        const since = new Date(now.getFullYear(), now.getMonth() - 6, 1).toISOString().slice(0, 10);
        const { data: contribs, error } = await context.supabase.from('goal_contributions').select('goal_id, amount, contributed_on').gte('contributed_on', since).limit(2000);
        if (error) throw new Error('Não consegui consultar seus aportes agora.');
        return { kind: data.kind, result: r.goalEvolution(d, now, contribs ?? []) } as const;
      }
      case 'diagnosis': return { kind: data.kind, result: r.fullDiagnosis(d, ref) } as const;
      case 'action_plan': return { kind: data.kind, result: r.actionPlan(d, ref, now) } as const;
      case 'projection': return { kind: data.kind, result: r.projection(d, ref, now) } as const;
      case 'patterns': return { kind: data.kind, result: r.patterns(d, ref, now) } as const;
      case 'advanced': return { kind: data.kind, result: r.advancedReport(d, ref) } as const;
      default: throw new Error('Relatório inválido.');
    }
  });

const simSchema = z.object({
  categoryCuts: z.array(z.object({ categoryId: z.string().uuid().nullable(), pct: z.number().min(0).max(100) })).max(8),
  extraMonthlyIncome: z.number().min(0).max(1_000_000),
  goalId: z.string().uuid().optional(),
});

/** What-if on the user's real averages (Pro). */
export const runSimulation = createServerFn({ method: 'POST' })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => simSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { requireFeature } = await import('./plans.server');
    await requireFeature(context.userId, 'simulations');
    const { loadFinanceForAI } = await import('@/modules/intelligence/ai.server');
    const { simulate } = await import('./reports');
    const { monthKeyOf } = await import('@/modules/finance/calculations');
    const d = await loadFinanceForAI(context.supabase, 200);
    return simulate(d, monthKeyOf(brNow()), { categoryCuts: data.categoryCuts, extraMonthlyIncome: data.extraMonthlyIncome, goalId: data.goalId });
  });
