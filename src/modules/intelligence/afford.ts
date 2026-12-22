import { financialPosition, monthKeyOf, monthSummary, prevMonth } from '@/modules/finance/calculations';
import type { FinanceData } from '@/modules/finance/types';

/**
 * "Does it fit?" computed ONLY from the user's own numbers, on our server. Nothing here is sent to any search provider.
 * Monthly leftover = average result (income − expenses) of the last full months; goals with a deadline reserve what they still need per month.
 */
const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

export type Budget = { monthlyFree: number | null; goalReserve: number; afterGoals: number | null; spendableNow: number; monthsUsed: number };

export function budgetOf(d: FinanceData, now = new Date()): Budget {
  const br = new Date(now.toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
  let k = prevMonth(monthKeyOf(br));
  const results: number[] = [];
  for (let i = 0; i < 3; i++) {
    const m = monthSummary(d.transactions, k);
    if (m.count > 0 && (m.income > 0 || m.expenses > 0)) results.push(m.result);
    k = prevMonth(k);
  }
  const monthlyFree = results.length ? results.reduce((a, b) => a + b, 0) / results.length : null;
  let goalReserve = 0;
  for (const g of d.goals) {
    if (g.status !== 'active' || !g.deadline) continue;
    const left = Math.max(0, num(g.target_amount) - num(g.current_amount));
    const months = Math.max(1, Math.ceil((new Date(g.deadline + 'T12:00:00').getTime() - br.getTime()) / (30 * 86400000)));
    goalReserve += left / months;
  }
  const pos = financialPosition(d.accounts, d.investments, d.invoices, d.cards);
  return { monthlyFree, goalReserve: Math.round(goalReserve * 100) / 100, afterGoals: monthlyFree === null ? null : Math.round((monthlyFree - goalReserve) * 100) / 100, spendableNow: Math.round((pos.availableCash - pos.obligations) * 100) / 100, monthsUsed: results.length };
}

/** First installment value in texts like "10x de R$ 299,90 sem juros". */
export function installmentOf(text: string | null | undefined): { n: number; value: number } | null {
  const m = (text ?? '').match(/(\d{1,2})\s*x\s*(?:de\s*)?R\$\s*([\d.]+,\d{2})/i);
  if (!m) return null;
  const value = Number((m[2] as string).replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(value) && value > 0 ? { n: Number(m[1]), value } : null;
}

export function affordLines(b: Budget, price: number, installments?: string | null): string[] {
  const L: string[] = [];
  if (b.monthlyFree === null) return ['Ainda não tenho meses suficientes de movimentação para dizer se cabe no seu orçamento. Conecte uma conta ou registre seus gastos que eu calculo.'];
  L.push(`**Cruzando com a sua vida financeira** (média dos últimos ${b.monthsUsed} ${b.monthsUsed === 1 ? 'mês' : 'meses'}):`);
  L.push(`Sobram por mês ${brl(b.monthlyFree)}${b.goalReserve > 0 ? `; reservando o que as suas metas pedem por mês (${brl(b.goalReserve)}), sobram ${brl(b.afterGoals ?? 0)}` : ''}.`);
  L.push(b.spendableNow >= price
    ? `À vista, cabe no caixa de hoje: você tem ${brl(b.spendableNow)} livres (já descontadas as faturas) e ficaria com ${brl(b.spendableNow - price)}.`
    : `À vista, não cabe no caixa de hoje: livres ${brl(Math.max(0, b.spendableNow))} (já descontadas as faturas).`);
  const free = b.afterGoals ?? b.monthlyFree;
  const inst = installmentOf(installments);
  if (inst) {
    L.push(free > 0 ? `Parcelado, a parcela de ${brl(inst.value)} (${inst.n}x) usaria ${Math.round((inst.value / free) * 100)}% da sobra mensal.` : `Parcelado em ${inst.n}x de ${brl(inst.value)}: hoje não sobra dinheiro no mês para assumir a parcela.`);
  }
  if (free > 0 && b.spendableNow < price) L.push(`Juntando a sobra, você chegaria ao valor em cerca de ${Math.ceil((price - Math.max(0, b.spendableNow)) / free)} ${Math.ceil((price - Math.max(0, b.spendableNow)) / free) === 1 ? 'mês' : 'meses'}.`);
  return L;
}

/** Summary without a price (trips, hotels…): the user sees how much room the budget has before choosing. */
export function budgetSummary(b: Budget): string {
  if (b.monthlyFree === null) return 'Quando você conectar uma conta ou registrar seus gastos, eu cruzo qualquer valor com o seu orçamento.';
  const free = b.afterGoals ?? b.monthlyFree;
  return `**No seu orçamento:** sobram em média ${brl(b.monthlyFree)} por mês${b.goalReserve > 0 ? ` (${brl(free)} depois de reservar para as metas)` : ''} e você tem ${brl(Math.max(0, b.spendableNow))} livres hoje, já descontadas as faturas. Me diga qual opção interessou e eu calculo se cabe e em quantos meses.`;
}
