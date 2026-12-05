/**
 * Plans, limits and permissions. Pure (no I/O) so the rules can be tested; the server enforces them, the app only displays them.
 * Open Finance is NOT a plan feature: every plan has it complete, with no institution limit and no automatic disconnection.
 */
export type PlanId = 'free' | 'start' | 'pro';
export const PLAN_ORDER: PlanId[] = ['free', 'start', 'pro'];

export type Feature =
  | 'month_comparison'
  | 'category_report'
  | 'expense_variations'
  | 'recommendations'
  | 'goal_tracking'
  | 'full_diagnosis'
  | 'action_plan'
  | 'projection'
  | 'simulations'
  | 'patterns'
  | 'advanced_report';

export interface PlanDef { id: PlanId; name: string; priceBrl: number; aiPerMonth: number; features: readonly Feature[]; highlights: readonly string[] }

const START_FEATURES: readonly Feature[] = ['month_comparison', 'category_report', 'expense_variations', 'recommendations', 'goal_tracking'];
const PRO_FEATURES: readonly Feature[] = [...START_FEATURES, 'full_diagnosis', 'action_plan', 'projection', 'simulations', 'patterns', 'advanced_report'];

export const PLANS: Record<PlanId, PlanDef> = {
  free: {
    id: 'free', name: 'Free', priceBrl: 0, aiPerMonth: 5, features: [],
    highlights: ['Open Finance completo', 'Patrimônio, contas, cartões, movimentações, categorias, contas a vencer e metas', '5 respostas da Kallan Intelligence por mês'],
  },
  start: {
    id: 'start', name: 'Start', priceBrl: 49.9, aiPerMonth: 30, features: START_FEATURES,
    highlights: ['Tudo do Free', '30 respostas de IA por mês', 'Comparação de gastos entre meses', 'Relatório mensal por categorias', 'Identificação de variações de despesas', 'Recomendações personalizadas com base nos seus dados', 'Acompanhamento da evolução das metas (histórico de aportes e ritmo)'],
  },
  pro: {
    id: 'pro', name: 'Pro', priceBrl: 99.9, aiPerMonth: 100, features: PRO_FEATURES,
    highlights: ['Tudo do Start', '100 respostas de IA por mês', 'Diagnóstico financeiro completo', 'Plano de ação personalizado', 'Projeção de gastos e fluxo financeiro', 'Simulações baseadas nos seus dados', 'Padrões e despesas recorrentes', 'Relatório financeiro avançado'],
  },
};

export const FEATURE_MIN_PLAN: Record<Feature, PlanId> = Object.fromEntries(
  PLAN_ORDER.flatMap((p) => PLANS[p].features.map((f) => [f, p] as const)).reverse(),
) as Record<Feature, PlanId>;

export const planAllows = (plan: PlanId, feature: Feature): boolean => PLANS[plan].features.includes(feature);

export interface SubscriptionRow { plan: string; status: string; current_period_start: string | null; current_period_end: string | null }

const isPlan = (p: string): p is PlanId => p === 'free' || p === 'start' || p === 'pro';

/**
 * A paid plan counts only while the subscription is confirmed ('active') and its paid period has not ended.
 * Anything else (no row, canceled, past due, expired, unknown value) is Free. There is no way to be paid by default.
 */
export function effectivePlan(sub: SubscriptionRow | null | undefined, now = new Date()): PlanId {
  if (!sub || !isPlan(sub.plan) || sub.plan === 'free') return 'free';
  if (sub.status !== 'active' || !sub.current_period_end) return 'free';
  return new Date(sub.current_period_end).getTime() > now.getTime() ? sub.plan : 'free';
}

const BR_OFFSET_MS = 3 * 3600_000; // Brasília has no daylight saving time since 2019

/** Free (and any non-paid state) renews on the 1st of each month, Brasília time. A paid plan renews with its billing period. */
export function cycleWindow(sub: SubscriptionRow | null | undefined, now = new Date()): { start: Date; end: Date } {
  if (effectivePlan(sub, now) !== 'free' && sub?.current_period_start && sub.current_period_end) {
    return { start: new Date(sub.current_period_start), end: new Date(sub.current_period_end) };
  }
  const br = new Date(now.getTime() - BR_OFFSET_MS);
  const start = new Date(Date.UTC(br.getUTCFullYear(), br.getUTCMonth(), 1) + BR_OFFSET_MS);
  const end = new Date(Date.UTC(br.getUTCFullYear(), br.getUTCMonth() + 1, 1) + BR_OFFSET_MS);
  return { start, end };
}

export interface Entitlements { plan: PlanId; aiLimit: number; aiUsed: number; aiRemaining: number; cycleStart: string; cycleEnd: string; features: Feature[] }

export function buildEntitlements(sub: SubscriptionRow | null | undefined, used: number, now = new Date()): Entitlements {
  const plan = effectivePlan(sub, now);
  const { start, end } = cycleWindow(sub, now);
  const limit = PLANS[plan].aiPerMonth;
  return { plan, aiLimit: limit, aiUsed: used, aiRemaining: Math.max(0, limit - used), cycleStart: start.toISOString(), cycleEnd: end.toISOString(), features: [...PLANS[plan].features] };
}

export const LIMIT_MESSAGE_PREFIX = 'LIMITE_IA:';
export const limitMessage = (e: Pick<Entitlements, 'plan' | 'aiLimit'>) =>
  `${LIMIT_MESSAGE_PREFIX} Você usou as ${e.aiLimit} respostas de IA do plano ${PLANS[e.plan].name} neste mês.${e.plan === 'pro' ? ' O limite renova no próximo ciclo.' : ' Veja os planos em Perfil > Assinatura.'}`;

export interface QuotaDeps {
  reserve: () => Promise<string | null>;
  complete: (reservationId: string, conversationId: string | null) => Promise<void>;
  release: (reservationId: string) => Promise<void>;
}

/**
 * Runs one AI answer under the plan quota: refuses when nothing is left, reserves before the call, counts it only if the
 * answer is delivered, and releases the reservation on any error. Used by the server; kept pure so the rules are tested.
 */
export async function withAiQuota<T extends { conversationId: string | null }>(ent: Entitlements, deps: QuotaDeps, run: () => Promise<T>): Promise<T> {
  if (ent.aiRemaining <= 0) throw new Error(limitMessage(ent));
  const reservation = await deps.reserve();
  if (!reservation) throw new Error(limitMessage(ent));
  let out: T;
  try {
    out = await run();
  } catch (e) {
    await deps.release(reservation);
    throw e;
  }
  await deps.complete(reservation, out.conversationId);
  return out;
}
