import { categoryBreakdown, financialPosition, countsAsFlow, inMonth, monthKeyOf, monthSummary, normalizeDescription, prevMonth, recurringExpenses, type MonthKey } from "./calculations";
import { budgetOf } from "@/modules/intelligence/afford";
import { parseLocalDate, toNumber } from "@/lib/format";
import type { FinanceData, Transaction } from "./types";

/**
 * "Controle": answers the question people open a money app for — how much can I spend today without regretting it?
 * Everything is computed from the user's own records (accrual: card purchases count when made, bill payments never twice).
 * It is an estimate, and the screen says how it was made.
 */
export type PulseStatus = "ok" | "tight" | "over" | "nodata";
export type PulseAlert = { id: string; tone: "attention" | "positive" | "neutral"; title: string; text: string };
export type Upcoming = { id: string; label: string; amount: number; date: string; overdue: boolean };

/** Why the suggestion is what it is: the plan's own math, the money actually in the bank, or something overdue that comes first. */
export type PulseLimit = "budget" | "cash" | "overdue";

export type Pulse = {
  status: PulseStatus;
  limitedBy: PulseLimit;
  /** Money in accounts today minus unpaid card bills; null when no account is connected (then we cannot know it). */
  cash: number | null;
  /** "low" with less than two full months of income history. */
  confidence: "low" | "ok";
  /** Last record is old: the numbers may be behind reality. */
  stale: boolean;
  overdue: number;
  margin: number;
  day: number;
  daysInMonth: number;
  daysLeft: number;
  spent: number;
  expectedIncome: number;
  goalReserve: number;
  committed: number;
  remaining: number;
  perDay: number;
  usualPerDay: number | null;
  cur: number[];
  prev: number[];
  paceVsPrev: number | null;
  upcoming: Upcoming[];
  alerts: PulseAlert[];
};

const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const r2 = (n: number) => Math.round(n * 100) / 100;
const spendOf = (t: Transaction) => t.direction === "out" && countsAsFlow(t);
const dayOf = (iso: string) => Number(iso.slice(8, 10));
const daysIn = (k: MonthKey) => new Date(k.year, k.month + 1, 0).getDate();

function cumulative(tx: Transaction[], k: MonthKey, upTo: number): number[] {
  const out = new Array<number>(upTo).fill(0);
  for (const t of tx) if (spendOf(t) && inMonth(t.occurred_on, k)) { const d = dayOf(t.occurred_on); if (d >= 1 && d <= upTo) out[d - 1]! += toNumber(t.amount); }
  let acc = 0;
  return out.map((v) => (acc = r2(acc + v)));
}

export function buildPulse(d: FinanceData, limits: Record<string, number> = {}, now = new Date()): Pulse {
  const br = new Date(now.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
  const k = monthKeyOf(br);
  const pk = prevMonth(k);
  const dim = daysIn(k);
  const day = br.getDate();
  const cur = cumulative(d.transactions, k, day);
  const prev = cumulative(d.transactions, pk, daysIn(pk));
  const spent = cur[day - 1] ?? 0;
  const here = monthSummary(d.transactions, k);

  // Expected income is deliberately cautious: the LOWEST of the last full months (or what already came this month, if more).
  // Income that is irregular or late must not turn into spending permission.
  const incomes: number[] = [];
  let m = pk;
  for (let i = 0; i < 3; i++) { const s = monthSummary(d.transactions, m); if (s.income > 0) incomes.push(s.income); m = prevMonth(m); }
  const expectedIncome = r2(Math.max(incomes.length ? Math.min(...incomes) : 0, here.income));

  // Recurring bills not seen yet this month are still to come.
  const seen = new Set(d.transactions.filter((t) => spendOf(t) && inMonth(t.occurred_on, k)).map((t) => normalizeDescription(t.description)));
  const committed = r2(recurringExpenses(d.transactions, k).filter((r) => !seen.has(r.key)).reduce((a, r) => a + r.averageAmount, 0));
  const goalReserve = r2(budgetOf(d, now).goalReserve);

  const budgetLeft = r2(expectedIncome - goalReserve - committed - spent);
  const confidence: "low" | "ok" = incomes.length >= 2 ? "ok" : "low";
  // Safety margin for what never gets recorded (10%, 20% while the history is short), taken only from money that is still free.
  const margin = budgetLeft > 0 ? r2(budgetLeft * (confidence === "low" ? 0.2 : 0.1)) : 0;
  const pos = financialPosition(d.accounts, d.investments, d.invoices, d.cards);
  const cash = d.accounts.length ? r2(pos.availableCash - pos.obligations) : null;
  const overdue = r2(pos.overdueInvoices);

  let remaining = r2(budgetLeft - margin);
  let limitedBy: PulseLimit = "budget";
  // Never suggest more than the money that is really there once the open card bills are paid.
  if (cash !== null && cash < remaining) { remaining = r2(cash); limitedBy = "cash"; }
  if (overdue > 0) limitedBy = "overdue";
  const daysLeft = Math.max(1, dim - day + 1);
  // Rounded DOWN to whole reais: the suggestion can only err on the safe side.
  const perDay = overdue > 0 ? 0 : Math.floor(Math.max(0, remaining) / daysLeft);

  // Usual daily spending in the last full months, to judge whether today's allowance is comfortable.
  let usualTotal = 0, usualDays = 0; m = pk;
  for (let i = 0; i < 3; i++) { const s = monthSummary(d.transactions, m); if (s.expenses > 0) { usualTotal += s.expenses; usualDays += daysIn(m); } m = prevMonth(m); }
  const usualPerDay = usualDays ? r2(usualTotal / usualDays) : null;

  let status: PulseStatus;
  if (!incomes.length && !here.income) status = "nodata";
  else if (overdue > 0 || remaining <= 0 || perDay <= 0) status = "over";
  else if (usualPerDay !== null && perDay < usualPerDay * 0.85) status = "tight";
  else status = "ok";

  const lastTx = d.transactions.reduce((mx, t) => (t.occurred_on > mx ? t.occurred_on : mx), "");
  const stale = lastTx !== "" && (br.getTime() - parseLocalDate(lastTx).getTime()) / 86400000 > 7;

  const prevSame = prev[Math.min(day, prev.length) - 1] ?? 0;
  const paceVsPrev = prevSame > 0 ? (spent - prevSame) / prevSame : null;

  // Card bills and what is already overdue.
  const today = `${br.getFullYear()}-${String(br.getMonth() + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const limit = new Date(br.getTime() + 10 * 86400000);
  const limitIso = `${limit.getFullYear()}-${String(limit.getMonth() + 1).padStart(2, "0")}-${String(limit.getDate()).padStart(2, "0")}`;
  const cards = new Map(d.cards.map((c) => [c.id, c.institution_name ?? c.name]));
  const upcoming: Upcoming[] = d.invoices
    .filter((i) => i.status !== "paid" && i.due_date && toNumber(i.amount) > 0 && (i.status === "overdue" || (i.due_date >= today && i.due_date <= limitIso)))
    .map((i) => ({ id: i.id, label: `Fatura ${cards.get(i.card_id) ?? "do cartão"}`, amount: r2(toNumber(i.amount)), date: i.due_date as string, overdue: i.status === "overdue" || (i.due_date as string) < today }))
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .slice(0, 4);

  const alerts: PulseAlert[] = [];
  // Possible duplicate: same description and value within 3 days.
  const month = d.transactions.filter((t) => spendOf(t) && inMonth(t.occurred_on, k));
  outer: for (let i = 0; i < month.length; i++) for (let j = i + 1; j < month.length; j++) {
    const a = month[i]!, b = month[j]!;
    if (normalizeDescription(a.description) === normalizeDescription(b.description) && Math.abs(toNumber(a.amount) - toNumber(b.amount)) < 0.005 && toNumber(a.amount) >= 5
      && Math.abs(parseLocalDate(a.occurred_on).getTime() - parseLocalDate(b.occurred_on).getTime()) <= 3 * 86400000 && a.type !== "transfer") {
      alerts.push({ id: `dup-${a.id}`, tone: "attention", title: "Possível cobrança em duplicidade", text: `${a.description.trim().slice(0, 40)}, ${brl(toNumber(a.amount))}, aparece duas vezes em poucos dias. Se não foi você, vale contestar.` });
      break outer;
    }
  }
  // Categories that already passed the whole previous month, or their monthly limit.
  const nowCats = categoryBreakdown(d.transactions, d.categories, k);
  const prevCats = new Map(categoryBreakdown(d.transactions, d.categories, pk).map((c) => [c.categoryId ?? "none", c.total]));
  for (const c of nowCats) {
    const lim = c.categoryId ? limits[c.categoryId] : undefined;
    if (lim && c.total >= lim) alerts.push({ id: `lim-${c.categoryId}`, tone: "attention", title: `Limite de ${c.name} estourado`, text: `Você gastou ${brl(c.total)} de um limite de ${brl(lim)} neste mês.` });
    else if (lim && c.total >= lim * 0.8) alerts.push({ id: `lim80-${c.categoryId}`, tone: "attention", title: `${c.name} perto do limite`, text: `Já são ${brl(c.total)} de ${brl(lim)}. Restam ${brl(lim - c.total)} até o fim do mês.` });
    else {
      const before = prevCats.get(c.categoryId ?? "none") ?? 0;
      if (before >= 100 && c.total > before * 1.1 && day < dim) alerts.push({ id: `surge-${c.categoryId ?? "none"}`, tone: "attention", title: `${c.name} já passou do mês passado inteiro`, text: `${brl(c.total)} em ${day} dias, contra ${brl(before)} no mês passado todo.` });
    }
  }
  if (paceVsPrev !== null && paceVsPrev <= -0.15 && spent > 0) alerts.push({ id: "pace-good", tone: "positive", title: "Você está gastando menos que no mês passado", text: `${Math.round(Math.abs(paceVsPrev) * 100)}% a menos até o dia ${day}. Se mantiver o ritmo, o mês fecha mais folgado.` });
  const biggest = month.filter((t) => t.type !== "payment").sort((a, b) => toNumber(b.amount) - toNumber(a.amount))[0];
  if (biggest && toNumber(biggest.amount) >= 100 && alerts.length < 4) alerts.push({ id: "big", tone: "neutral", title: "Maior gasto do mês", text: `${biggest.description.trim().slice(0, 40)}: ${brl(toNumber(biggest.amount))}.` });

  return { status, limitedBy, cash, confidence, stale, overdue, margin, day, daysInMonth: dim, daysLeft, spent: r2(spent), expectedIncome, goalReserve, committed, remaining, perDay, usualPerDay, cur, prev, paceVsPrev, upcoming, alerts: alerts.slice(0, 4) };
}
