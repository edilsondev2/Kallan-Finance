import { countsAsFlow, financialPosition, inMonth, monthKeyOf, monthSummary, normalizeDescription, prevMonth, recurringExpenses, type MonthKey } from "./calculations";
import { toNumber } from "@/lib/format";
import type { FinanceData, Transaction } from "./types";

/**
 * Indicators that no other screen shows: how many months the money in accounts would last, how much of the income is already
 * committed to fixed bills, how much of the card limit is in use and how much is saved. Common reference ranges, not advice.
 */
export type HealthTone = "good" | "ok" | "warn" | "bad";
export type Health = { id: string; label: string; value: string; tone: HealthTone; hint: string };

const pct = (n: number) => `${Math.round(n * 100)}%`;
const months = (n: number) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${n >= 1.95 || n < 0.95 ? "meses" : "mês"}`;

function lastFull(d: FinanceData, now: Date, n = 3) {
  const out: { k: MonthKey; income: number; expenses: number; result: number }[] = [];
  let k = prevMonth(monthKeyOf(now));
  for (let i = 0; i < n; i++) { const s = monthSummary(d.transactions, k); if (s.income > 0 || s.expenses > 0) out.push({ k, income: s.income, expenses: s.expenses, result: s.result }); k = prevMonth(k); }
  return out;
}

export function healthIndicators(d: FinanceData, now = new Date()): Health[] {
  const list: Health[] = [];
  const hist = lastFull(d, now);
  const avgIncome = hist.length ? hist.reduce((a, b) => a + b.income, 0) / hist.length : 0;
  const avgExpenses = hist.length ? hist.reduce((a, b) => a + b.expenses, 0) / hist.length : 0;
  const pos = financialPosition(d.accounts, d.investments, d.invoices, d.cards);

  if (d.accounts.length && avgExpenses > 0) {
    const m = Math.max(0, pos.availableCash - pos.obligations) / avgExpenses;
    list.push({ id: "reserva", label: "Reserva de emergência", value: months(m), tone: m >= 6 ? "good" : m >= 3 ? "ok" : m >= 1 ? "warn" : "bad", hint: "Quanto tempo o dinheiro em conta, já descontadas as faturas, cobre o seu gasto médio. Muita gente usa 3 a 6 meses como referência." });
  }
  if (hist.length && avgIncome > 0) {
    const fixed = recurringExpenses(d.transactions, prevMonth(monthKeyOf(now))).reduce((a, r) => a + r.averageAmount, 0);
    if (fixed > 0) { const r = fixed / avgIncome; list.push({ id: "fixas", label: "Renda já comprometida", value: pct(Math.min(r, 9.99)), tone: r <= 0.5 ? "good" : r <= 0.7 ? "warn" : "bad", hint: "Parte da renda que vai para contas que se repetem todo mês. Até metade costuma ser considerado saudável." }); }
    const save = hist.reduce((a, b) => a + b.result, 0) / hist.length / avgIncome;
    list.push({ id: "poupanca", label: "Quanto você guarda", value: save < 0 ? "Negativo" : pct(save), tone: save >= 0.2 ? "good" : save >= 0.1 ? "ok" : save >= 0 ? "warn" : "bad", hint: "Média do que sobrou da renda nos últimos meses. 10% a 20% é uma referência comum." });
  }
  const limit = d.cards.reduce((a, c) => a + toNumber(c.credit_limit), 0);
  const avail = d.cards.reduce((a, c) => a + (c.available_limit == null ? toNumber(c.credit_limit) : toNumber(c.available_limit)), 0);
  if (limit > 0) { const u = Math.max(0, limit - avail) / limit; list.push({ id: "limite", label: "Uso do limite do cartão", value: pct(u), tone: u <= 0.3 ? "good" : u <= 0.5 ? "ok" : u <= 0.7 ? "warn" : "bad", hint: "Quanto do limite total dos cartões está ocupado. Abaixo de 30% é a referência mais usada." }); }
  return list;
}

export type IncomeSource = { key: string; label: string; total: number; share: number; count: number };

/** Where the money came from in a period: income grouped by what the entry is called (salary, freelance, transfers received…). */
export function incomeSources(tx: Transaction[], keys: MonthKey[], limit = 6): IncomeSource[] {
  const acc = new Map<string, { label: string; total: number; count: number }>();
  let grand = 0;
  for (const t of tx) {
    if (t.direction !== "in" || !countsAsFlow(t) || !keys.some((k) => inMonth(t.occurred_on, k))) continue;
    const key = normalizeDescription(t.description) || "outros";
    const e = acc.get(key) ?? { label: t.description.trim() || "Outras entradas", total: 0, count: 0 };
    e.total += toNumber(t.amount); e.count++; grand += toNumber(t.amount); acc.set(key, e);
  }
  return [...acc.entries()].map(([key, e]) => ({ key, label: e.label, total: Math.round(e.total * 100) / 100, share: grand ? e.total / grand : 0, count: e.count })).sort((a, b) => b.total - a.total).slice(0, limit);
}
