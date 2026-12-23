import { describe, expect, it } from "vitest";
import { healthIndicators, incomeSources } from "@/modules/finance/health";
import type { FinanceData, Transaction } from "@/modules/finance/types";

let n = 0;
const tx = (d: string, dir: "in" | "out", amount: number, description: string): Transaction =>
  ({ id: `t${++n}`, occurred_on: d, direction: dir, amount, description, type: dir === "in" ? "income" : "expense", category_id: null, source: "manual", card_id: null } as unknown as Transaction);
const NOW = new Date("2026-12-10T15:00:00Z");
const base = { accounts: [], cards: [], invoices: [], investments: [], categories: [], snapshots: [], goals: [] } as unknown as Omit<FinanceData, "transactions">;

describe("indicadores de saúde financeira", () => {
  const t = [
    tx("2026-11-05", "in", 5000, "Salário"), tx("2026-10-05", "in", 5000, "Salário"),
    tx("2026-11-08", "out", 1500, "Aluguel"), tx("2026-10-08", "out", 1500, "Aluguel"), tx("2026-11-20", "out", 500, "Mercado"), tx("2026-10-20", "out", 500, "Mercado"),
  ];
  it("calcula reserva, renda comprometida, poupança e uso do limite", () => {
    const d = { ...base, accounts: [{ id: "a", balance: 4000 }], cards: [{ id: "c", credit_limit: 2000, available_limit: 1500 }], transactions: t } as unknown as FinanceData;
    const h = Object.fromEntries(healthIndicators(d, NOW).map((x) => [x.id, x]));
    expect(h["reserva"]!.value).toContain("2"); // 4000 / 2000 de gasto médio = 2 meses
    expect(h["reserva"]!.tone).toBe("warn");
    expect(h["limite"]!.value).toBe("25%");
    expect(h["limite"]!.tone).toBe("good");
    expect(h["poupanca"]!.value).toBe("60%");
    expect(h["fixas"]).toBeDefined();
  });
  it("sem histórico não inventa indicador", () => {
    expect(healthIndicators({ ...base, transactions: [] } as unknown as FinanceData, NOW)).toEqual([]);
  });
  it("mostra de onde veio o dinheiro", () => {
    const s = incomeSources([...t, tx("2026-11-15", "in", 1000, "Freela site")], [{ year: 2026, month: 10 }]);
    expect(s[0]!.label).toBe("Salário");
    expect(s[0]!.share).toBeCloseTo(5000 / 6000, 3);
    expect(s).toHaveLength(2);
  });
});
