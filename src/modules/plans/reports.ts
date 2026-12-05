/**
 * Plan analyses. Pure functions over the user's own records: no AI, no invented numbers. Each result says how much data it rests on,
 * and returns `null`-safe "not enough data" shapes instead of guessing. The server runs these only for plans that include them.
 */
import { parseLocalDate, toNumber } from '@/lib/format';
import { categoryBreakdown, countsAsFlow, financialPosition, goalProgress, inMonth, monthKeyOf, monthSummary, normalizeDescription, prevMonth, recurringExpenses, type MonthKey } from '@/modules/finance/calculations';
import type { FinanceData, Transaction } from '@/modules/finance/types';

const r2 = (n: number) => Math.round(n * 100) / 100;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const change = (cur: number, prev: number) => (prev > 0 ? (cur - prev) / prev : null);
const monthName = (k: MonthKey) => new Date(k.year, k.month, 1).toLocaleDateString('pt-BR', { month: 'long' });
const key = (k: MonthKey) => `${k.year}-${k.month}`;

/** Expenses of a month up to (and including) `day`, so a partial month is compared with the same stretch of the previous one. */
function spentUntil(tx: Transaction[], k: MonthKey, day: number, catId?: string | null): number {
  let total = 0;
  for (const t of tx) {
    if (t.direction !== 'out' || !countsAsFlow(t) || !inMonth(t.occurred_on, k)) continue;
    if (parseLocalDate(t.occurred_on).getDate() > day) continue;
    if (catId !== undefined && (t.category_id ?? null) !== catId) continue;
    total += toNumber(t.amount);
  }
  return r2(total);
}

/** Previous full months that actually have movements (most recent first), up to n. */
function fullMonthsWithData(d: FinanceData, ref: MonthKey, n: number): MonthKey[] {
  const out: MonthKey[] = [];
  let k = prevMonth(ref);
  for (let i = 0; i < 12 && out.length < n; i++, k = prevMonth(k)) if (monthSummary(d.transactions, k).count > 0) out.push(k);
  return out;
}

export function baseline(d: FinanceData, ref: MonthKey) {
  const ms = fullMonthsWithData(d, ref, 3);
  const sums = ms.map((k) => monthSummary(d.transactions, k));
  const n = sums.length;
  return { months: n, income: n ? r2(sum(sums.map((s) => s.income)) / n) : 0, expenses: n ? r2(sum(sums.map((s) => s.expenses)) / n) : 0 };
}

/* ---------------------------------- START ---------------------------------- */

export function compareMonths(d: FinanceData, ref: MonthKey, now: Date) {
  const prev = prevMonth(ref);
  const day = now.getDate();
  const cur = monthSummary(d.transactions, ref);
  const before = monthSummary(d.transactions, prev);
  const curCats = categoryBreakdown(d.transactions, d.categories, ref);
  const prevCats = categoryBreakdown(d.transactions, d.categories, prev);
  const ids = new Set([...curCats, ...prevCats].map((c) => c.categoryId ?? 'none'));
  const rows = [...ids].map((id) => {
    const c = curCats.find((x) => (x.categoryId ?? 'none') === id);
    const p = prevCats.find((x) => (x.categoryId ?? 'none') === id);
    const catId = id === 'none' ? null : id;
    const prevSameStretch = spentUntil(d.transactions, prev, day, catId);
    return { name: (c ?? p)!.name, current: c?.total ?? 0, previous: p?.total ?? 0, previousSameStretch: prevSameStretch, change: change(c?.total ?? 0, prevSameStretch) };
  }).sort((a, b) => Math.max(b.current, b.previous) - Math.max(a.current, a.previous));
  const prevStretch = spentUntil(d.transactions, prev, day);
  return {
    currentLabel: monthName(ref), previousLabel: monthName(prev), dayOfMonth: day,
    current: cur, previous: before, previousSameStretchExpenses: prevStretch,
    expenseChangeSameStretch: change(cur.expenses, prevStretch), hasData: cur.count + before.count > 0, rows: rows.slice(0, 10),
  };
}

export function categoryReport(d: FinanceData, ref: MonthKey) {
  const cats = categoryBreakdown(d.transactions, d.categories, ref);
  const total = sum(cats.map((c) => c.total));
  return { label: monthName(ref), total: r2(total), categories: cats.map((c) => ({ name: c.name, total: c.total, share: c.share, count: c.count })), income: monthSummary(d.transactions, ref).income };
}

export function expenseVariations(d: FinanceData, ref: MonthKey, now: Date) {
  const cmp = compareMonths(d, ref, now);
  const items = cmp.rows
    .map((r) => ({ name: r.name, current: r.current, reference: r.previousSameStretch, delta: r2(r.current - r.previousSameStretch), change: r.change }))
    .filter((r) => Math.abs(r.delta) >= 50 && (r.change === null ? r.reference === 0 && r.current >= 100 : Math.abs(r.change) >= 0.25));
  return { rises: items.filter((i) => i.delta > 0).sort((a, b) => b.delta - a.delta), drops: items.filter((i) => i.delta < 0).sort((a, b) => a.delta - b.delta), basis: `${cmp.previousLabel} até o dia ${cmp.dayOfMonth}` };
}

export type Recommendation = { id: string; priority: 1 | 2 | 3; title: string; detail: string };

export function recommendations(d: FinanceData, ref: MonthKey, now: Date): Recommendation[] {
  const out: Recommendation[] = [];
  const pos = financialPosition(d.accounts, d.investments, d.invoices, d.cards);
  const base = baseline(d, ref);
  const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  if (pos.overdueInvoices > 0) out.push({ id: 'overdue', priority: 1, title: 'Há fatura vencida', detail: `Você tem ${brl(pos.overdueInvoices)} em faturas vencidas. Regularize primeiro para evitar juros e multa.` });
  const cur = monthSummary(d.transactions, ref);
  if (cur.expenses > cur.income && cur.count >= 3) out.push({ id: 'negative', priority: 1, title: 'Saídas acima das entradas neste mês', detail: `Até agora saíram ${brl(cur.expenses)} e entraram ${brl(cur.income)}.` });
  const v = expenseVariations(d, ref, now);
  const top = v.rises[0];
  if (top) out.push({ id: 'rise', priority: 2, title: `${top.name} subiu`, detail: `${brl(top.current)} neste mês contra ${brl(top.reference)} em ${v.basis}. Vale conferir se foi pontual.` });
  if (base.months >= 1 && base.expenses > 0 && pos.availableCash < base.expenses * 3) {
    const months = pos.availableCash > 0 ? (pos.availableCash / base.expenses).toFixed(1).replace('.', ',') : '0';
    out.push({ id: 'reserve', priority: 2, title: 'Reserva curta', detail: `Seu dinheiro em conta cobre cerca de ${months} mês(es) do seu gasto médio de ${brl(base.expenses)}. Uma reserva de 3 a 6 meses dá mais segurança.` });
  }
  const rec = recurringExpenses(d.transactions, ref);
  if (rec.length && base.income > 0) {
    const t = sum(rec.map((r) => r.averageAmount));
    out.push({ id: 'recurring', priority: 3, title: 'Gastos que se repetem', detail: `${rec.length} despesas recorrentes somam cerca de ${brl(t)} por mês (${Math.round((t / base.income) * 100)}% da sua renda média). Revise as que não usa mais.` });
  }
  for (const g of goalEvolution(d, now).filter((x) => x.status === 'behind').slice(0, 1)) out.push({ id: `goal-${g.id}`, priority: 2, title: `Meta "${g.title}" pede ${brl(g.neededPerMonth ?? 0)} por mês`, detail: `Faltam ${brl(g.remaining)} até ${g.deadline}.` });
  return out.sort((a, b) => a.priority - b.priority).slice(0, 6);
}

export interface Contribution { goal_id: string; amount: number | string; contributed_on: string }

/** Progress, required pace and the real pace from the user's own contributions (last 3 full months). */
export function goalEvolution(d: FinanceData, now: Date, contributions: Contribution[] = []) {
  const ref = monthKeyOf(now);
  const last6: MonthKey[] = [];
  let k = ref;
  for (let i = 0; i < 6; i++) { last6.unshift(k); k = prevMonth(k); }
  return d.goals.filter((g) => g.status === 'active').map((g) => {
    const target = toNumber(g.target_amount), current = toNumber(g.current_amount);
    const remaining = Math.max(0, r2(target - current));
    let monthsLeft: number | null = null;
    if (g.deadline) {
      const dl = parseLocalDate(g.deadline);
      monthsLeft = Math.max(0, (dl.getFullYear() - now.getFullYear()) * 12 + dl.getMonth() - now.getMonth());
    }
    const neededPerMonth = remaining > 0 && monthsLeft !== null ? r2(remaining / Math.max(1, monthsLeft)) : null;
    const mine = contributions.filter((c) => c.goal_id === g.id);
    const history = last6.map((m) => ({ label: new Date(m.year, m.month, 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''), total: r2(sum(mine.filter((c) => inMonth(c.contributed_on, m)).map((c) => toNumber(c.amount)))) }));
    const averagePerMonth = mine.length ? r2(sum(history.slice(2, 5).map((h) => h.total)) / 3) : null;
    const etaMonths = remaining > 0 && averagePerMonth && averagePerMonth > 0 ? Math.ceil(remaining / averagePerMonth) : null;
    const onPace = neededPerMonth !== null && averagePerMonth !== null ? averagePerMonth >= neededPerMonth : null;
    const status: 'done' | 'behind' | 'open' = remaining === 0 ? 'done' : (monthsLeft !== null && monthsLeft <= 1) || onPace === false ? 'behind' : 'open';
    return { id: g.id, title: g.title, progress: goalProgress(g), remaining, deadline: g.deadline, monthsLeft, neededPerMonth, history, averagePerMonth, etaMonths, onPace, hasHistory: mine.length > 0, status };
  });
}

/* ----------------------------------- PRO ----------------------------------- */

export function fullDiagnosis(d: FinanceData, ref: MonthKey) {
  const pos = financialPosition(d.accounts, d.investments, d.invoices, d.cards);
  const base = baseline(d, ref);
  const savingsRate = base.income > 0 ? (base.income - base.expenses) / base.income : null;
  const runway = base.expenses > 0 ? pos.availableCash / base.expenses : null;
  const strengths: string[] = [], attention: string[] = [];
  if (savingsRate !== null) (savingsRate >= 0.1 ? strengths : attention).push(savingsRate >= 0.1 ? `Você guarda cerca de ${Math.round(savingsRate * 100)}% da renda em média.` : savingsRate >= 0 ? `Você guarda só ${Math.round(savingsRate * 100)}% da renda em média.` : 'Em média você gasta mais do que recebe.');
  if (runway !== null) (runway >= 3 ? strengths : attention).push(`Seu dinheiro em conta cobre ${runway.toFixed(1).replace('.', ',')} mês(es) de gastos.`);
  if (pos.overdueInvoices > 0) attention.push('Existem faturas vencidas.');
  else if (pos.openInvoices > 0 && pos.availableCash >= pos.openInvoices) strengths.push('As faturas em aberto cabem no saldo atual.');
  else if (pos.openInvoices > pos.availableCash) attention.push('As faturas em aberto superam o dinheiro em conta.');
  if (pos.investmentsTotal > 0) strengths.push('Você já tem dinheiro investido.');
  return { position: pos, baseline: base, savingsRate, runwayMonths: runway, strengths, attention, enoughData: base.months >= 1 };
}

export type ActionStep = { id: string; title: string; detail: string };

export function actionPlan(d: FinanceData, ref: MonthKey, now: Date): ActionStep[] {
  const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const pos = financialPosition(d.accounts, d.investments, d.invoices, d.cards);
  const base = baseline(d, ref);
  const steps: ActionStep[] = [];
  if (pos.overdueInvoices > 0) steps.push({ id: 'overdue', title: 'Quitar faturas vencidas', detail: `Priorize ${brl(pos.overdueInvoices)} em atraso.` });
  const cats = categoryBreakdown(d.transactions, d.categories, prevMonth(ref)).slice(0, 3).filter((c) => c.total > 0);
  if (cats.length && base.expenses > 0) {
    const c = cats[0]!;
    steps.push({ id: 'trim', title: `Reduzir ${c.name} em 10%`, detail: `Foi seu maior gasto no mês passado (${brl(c.total)}). Cortar 10% libera ${brl(c.total * 0.1)} por mês.` });
  }
  if (base.expenses > 0) {
    const target = r2(base.expenses * 6), have = Math.max(0, pos.availableCash + pos.investmentsTotal), gap = Math.max(0, r2(target - have));
    if (gap > 0) steps.push({ id: 'reserve', title: 'Montar a reserva de emergência', detail: `Meta de 6 meses de gastos: ${brl(target)}. Hoje você tem ${brl(have)} entre contas e investimentos; faltam ${brl(gap)}.` });
  }
  for (const g of goalEvolution(d, now).filter((x) => x.status !== 'done' && x.neededPerMonth).slice(0, 2)) steps.push({ id: `goal-${g.id}`, title: `Meta "${g.title}"`, detail: `Guardar ${brl(g.neededPerMonth ?? 0)} por mês até ${g.deadline}.` });
  const rec = recurringExpenses(d.transactions, ref);
  if (rec.length) steps.push({ id: 'recurring', title: 'Revisar despesas recorrentes', detail: `Confira ${rec.slice(0, 3).map((r) => r.label).join(', ')}.` });
  return steps;
}

export function projection(d: FinanceData, ref: MonthKey, now: Date, months = 3) {
  const base = baseline(d, ref);
  const pos = financialPosition(d.accounts, d.investments, d.invoices, d.cards);
  const cur = monthSummary(d.transactions, ref);
  const dim = new Date(ref.year, ref.month + 1, 0).getDate();
  const day = Math.max(1, now.getDate());
  const paceExpenses = day >= 5 ? r2((cur.expenses / day) * dim) : null; // too early in the month to extrapolate
  const rows: { label: string; income: number; expenses: number; net: number; endCash: number }[] = [];
  let cash = pos.availableCash;
  let k = ref;
  for (let i = 0; i < months; i++) {
    k = { year: k.year + Math.floor((k.month + 1) / 12), month: (k.month + 1) % 12 };
    cash = r2(cash + base.income - base.expenses);
    rows.push({ label: monthName(k), income: base.income, expenses: base.expenses, net: r2(base.income - base.expenses), endCash: cash });
  }
  return { enoughData: base.months >= 1, basedOnMonths: base.months, baseline: base, currentMonthPaceExpenses: paceExpenses, rows, startCash: pos.availableCash };
}

export interface SimulationInput { categoryCuts: { categoryId: string | null; pct: number }[]; extraMonthlyIncome: number; goalId?: string | undefined }

export function simulate(d: FinanceData, ref: MonthKey, input: SimulationInput) {
  const base = baseline(d, ref);
  const ms = fullMonthsWithData(d, ref, 3);
  let saved = 0;
  for (const cut of input.categoryCuts) {
    const pct = Math.min(100, Math.max(0, cut.pct)) / 100;
    const avg = ms.length ? sum(ms.map((m) => categoryBreakdown(d.transactions, d.categories, m).find((c) => (c.categoryId ?? null) === cut.categoryId)?.total ?? 0)) / ms.length : 0;
    saved += avg * pct;
  }
  const monthlyGain = r2(saved + input.extraMonthlyIncome);
  const currentNet = r2(base.income - base.expenses);
  const newNet = r2(currentNet + monthlyGain);
  const pos = financialPosition(d.accounts, d.investments, d.invoices, d.cards);
  const goal = input.goalId ? d.goals.find((g) => g.id === input.goalId) : undefined;
  let goalMonths: number | null = null;
  if (goal) {
    const remaining = Math.max(0, toNumber(goal.target_amount) - toNumber(goal.current_amount));
    const perMonth = Math.max(0, newNet);
    goalMonths = remaining === 0 ? 0 : perMonth > 0 ? Math.ceil(remaining / perMonth) : null;
  }
  return {
    enoughData: base.months >= 1, baseline: base, currentNet, newNet, monthlyGain, in12Months: r2(newNet * 12), reserveMonthsAfter: base.expenses > 0 ? r2(pos.availableCash / Math.max(1, base.expenses - saved)) : null,
    goal: goal ? { title: goal.title, months: goalMonths } : null,
  };
}

export function patterns(d: FinanceData, ref: MonthKey, now: Date) {
  const since = new Date(now); since.setDate(since.getDate() - 90);
  const rows = d.transactions.filter((t) => t.direction === 'out' && countsAsFlow(t) && parseLocalDate(t.occurred_on) >= since);
  const byWeekday = Array.from({ length: 7 }, () => 0);
  const byPart = { inicio: 0, meio: 0, fim: 0 };
  for (const t of rows) {
    const dt = parseLocalDate(t.occurred_on), a = toNumber(t.amount);
    byWeekday[dt.getDay()]! += a;
    byPart[dt.getDate() <= 10 ? 'inicio' : dt.getDate() <= 20 ? 'meio' : 'fim'] += a;
  }
  const names = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const maxDay = byWeekday.indexOf(Math.max(...byWeekday));
  const merchants = new Map<string, { label: string; total: number; n: number }>();
  for (const t of rows) {
    const k = normalizeDescription(t.description);
    if (k.length < 3) continue;
    const e = merchants.get(k) ?? { label: t.description, total: 0, n: 0 };
    e.total += toNumber(t.amount); e.n++; merchants.set(k, e);
  }
  const biggest = rows.reduce<Transaction | null>((m, t) => (!m || toNumber(t.amount) > toNumber(m.amount) ? t : m), null);
  return {
    enoughData: rows.length >= 5, count: rows.length, averageTicket: rows.length ? r2(sum(rows.map((t) => toNumber(t.amount))) / rows.length) : 0,
    topWeekday: rows.length ? { name: names[maxDay]!, total: r2(byWeekday[maxDay]!) } : null, monthParts: { inicio: r2(byPart.inicio), meio: r2(byPart.meio), fim: r2(byPart.fim) },
    recurring: recurringExpenses(d.transactions, ref), topMerchants: [...merchants.values()].filter((m) => m.n >= 2).sort((a, b) => b.total - a.total).slice(0, 5).map((m) => ({ label: m.label, total: r2(m.total), count: m.n })),
    biggest: biggest ? { description: biggest.description, amount: toNumber(biggest.amount), date: biggest.occurred_on } : null,
  };
}

export function advancedReport(d: FinanceData, ref: MonthKey) {
  const keys: MonthKey[] = [];
  let k = ref;
  for (let i = 0; i < 6; i++) { keys.unshift(k); k = prevMonth(k); }
  const series = keys.map((m) => { const s = monthSummary(d.transactions, m); return { label: monthName(m), key: key(m), income: s.income, expenses: s.expenses, result: s.result, savingsRate: s.income > 0 ? s.result / s.income : null, count: s.count }; });
  const topNames = categoryBreakdown(d.transactions, d.categories, ref).slice(0, 4).map((c) => ({ id: c.categoryId, name: c.name }));
  const categoryTrend = topNames.map((c) => ({ name: c.name, values: keys.map((m) => categoryBreakdown(d.transactions, d.categories, m).find((x) => x.categoryId === c.id)?.total ?? 0) }));
  const withData = series.filter((s) => s.count > 0);
  return { series, categoryTrend, averageExpenses: withData.length ? r2(sum(withData.map((s) => s.expenses)) / withData.length) : 0, bestMonth: withData.length ? withData.reduce((a, b) => (b.result > a.result ? b : a)).label : null, enoughData: withData.length >= 2 };
}

export { monthKeyOf };
