import { describe, expect, it } from "vitest";
import { actionPlan, baseline, compareMonths, expenseVariations, fullDiagnosis, goalEvolution, patterns, projection, recommendations, simulate } from "@/modules/plans/reports";
import type { FinanceData } from "@/modules/finance/types";

const NOW = new Date(2026, 11, 20); // 20/dez/2026
const REF = { year: 2026, month: 11 };
const cat = (id: string, name: string) => ({ id, name, kind: "expense", icon: "circle", color: "slate", scope: "personal", user_id: null, business_id: null, created_at: "" });
let n = 0;
const tx = (date: string, amount: number, direction: "in" | "out", category_id: string | null, description = "Compra") =>
  ({ id: `t${n++}`, occurred_on: date, amount, direction, type: direction === "in" ? "income" : "expense", category_id, description, source: "manual", card_id: null }) as never;

const data = (over: Partial<FinanceData> = {}): FinanceData => ({
  accounts: [{ balance: 3000, institution_name: "Banco" } as never], cards: [], invoices: [], investments: [], snapshots: [],
  categories: [cat("a", "Alimentação"), cat("b", "Lazer")] as never,
  goals: [],
  transactions: [
    // outubro e novembro completos: renda 5000, gastos 2000 (A 1500, B 500) / 2200
    tx("2026-10-05", 5000, "in", null, "Salário"), tx("2026-10-10", 1500, "out", "a"), tx("2026-10-20", 500, "out", "b"),
    tx("2026-11-05", 5000, "in", null, "Salário"), tx("2026-11-10", 1500, "out", "a"), tx("2026-11-12", 700, "out", "b"),
    // dezembro até o dia 20: Alimentação subiu
    tx("2026-12-05", 5000, "in", null, "Salário"), tx("2026-12-08", 2400, "out", "a"), tx("2026-12-15", 100, "out", "b"),
  ],
  ...over,
} as FinanceData);

describe("análises dos planos", () => {
  it("baseline usa a média dos meses cheios anteriores", () => {
    expect(baseline(data(), REF)).toEqual({ months: 2, income: 5000, expenses: 2100 });
  });
  it("compara o mês com o mesmo trecho do anterior (sem punir mês parcial)", () => {
    const c = compareMonths(data(), REF, NOW);
    expect(c.current.expenses).toBe(2500);
    expect(c.previousSameStretchExpenses).toBe(2200);
    expect(c.expenseChangeSameStretch).toBeCloseTo(300 / 2200, 5);
    expect(c.rows[0]?.name).toBe("Alimentação");
  });
  it("identifica variações relevantes", () => {
    const v = expenseVariations(data(), REF, NOW);
    expect(v.rises.map((r) => r.name)).toContain("Alimentação");
    expect(v.drops.map((r) => r.name)).toContain("Lazer");
  });
  it("recomendações citam números reais e fatura vencida vem primeiro", () => {
    const d = data({ invoices: [{ status: "overdue", amount: 800 } as never] });
    const r = recommendations(d, REF, NOW);
    expect(r[0]?.id).toBe("overdue");
    expect(r[0]?.detail).toContain("800");
  });
  it("sem dados não inventa nada", () => {
    const empty = data({ transactions: [], accounts: [] });
    expect(baseline(empty, REF).months).toBe(0);
    expect(fullDiagnosis(empty, REF).enoughData).toBe(false);
    expect(projection(empty, REF, NOW).enoughData).toBe(false);
    expect(recommendations(empty, REF, NOW)).toEqual([]);
    expect(patterns(empty, REF, NOW).enoughData).toBe(false);
  });
  it("diagnóstico: taxa de poupança e fôlego", () => {
    const dg = fullDiagnosis(data(), REF);
    expect(dg.savingsRate).toBeCloseTo(0.58, 2);
    expect(dg.runwayMonths).toBeCloseTo(3000 / 2100, 5);
    expect(dg.strengths.length).toBeGreaterThan(0);
  });
  it("projeção usa a média e acumula o caixa", () => {
    const p = projection(data(), REF, NOW, 3);
    expect(p.rows).toHaveLength(3);
    expect(p.rows[0]).toMatchObject({ label: "janeiro", net: 2900, endCash: 5900 });
    expect(p.rows[2]?.endCash).toBe(11700);
  });
  it("simulação: cortar 10% de Alimentação e renda extra", () => {
    const s = simulate(data(), REF, { categoryCuts: [{ categoryId: "a", pct: 10 }], extraMonthlyIncome: 100 });
    expect(s.monthlyGain).toBe(250);
    expect(s.newNet).toBe(3150);
    expect(s.in12Months).toBe(37800);
  });
  it("simulação limita corte a 0–100% e nunca dá ganho negativo", () => {
    const s = simulate(data(), REF, { categoryCuts: [{ categoryId: "a", pct: 500 }], extraMonthlyIncome: 0 });
    expect(s.monthlyGain).toBe(1500);
  });
  it("metas: valor mensal necessário até o prazo", () => {
    const g = goalEvolution(data({ goals: [{ id: "g", title: "Viagem", status: "active", target_amount: 1200, current_amount: 200, deadline: "2027-04-30" } as never] }), NOW);
    expect(g[0]).toMatchObject({ remaining: 1000, monthsLeft: 4, neededPerMonth: 250, status: "open" });
  });
  it("metas: ritmo real vem dos aportes dos últimos 3 meses", () => {
    const goals = [{ id: "g", title: "Viagem", status: "active", target_amount: 1200, current_amount: 600, deadline: "2027-04-30" } as never];
    const contribs = [
      { goal_id: "g", amount: 100, contributed_on: "2026-09-10" }, { goal_id: "g", amount: 100, contributed_on: "2026-10-10" }, { goal_id: "g", amount: 100, contributed_on: "2026-11-10" },
      { goal_id: "outra", amount: 999, contributed_on: "2026-11-10" },
    ];
    const g = goalEvolution(data({ goals }), NOW, contribs)[0]!;
    expect(g.averagePerMonth).toBe(100);
    expect(g.neededPerMonth).toBe(150);
    expect(g.etaMonths).toBe(6);
    expect(g.onPace).toBe(false);
    expect(g.status).toBe("behind");
    expect(g.history).toHaveLength(6);
  });
  it("metas sem aportes não inventam ritmo", () => {
    const g = goalEvolution(data({ goals: [{ id: "g", title: "X", status: "active", target_amount: 500, current_amount: 0, deadline: null } as never] }), NOW, [])[0]!;
    expect(g.averagePerMonth).toBeNull();
    expect(g.etaMonths).toBeNull();
    expect(g.hasHistory).toBe(false);
  });
  it("plano de ação parte dos números do usuário", () => {
    const steps = actionPlan(data(), REF, NOW);
    expect(steps.some((s) => s.id === "reserve")).toBe(true);
    expect(steps.find((s) => s.id === "trim")?.title).toContain("Alimentação");
  });
});
