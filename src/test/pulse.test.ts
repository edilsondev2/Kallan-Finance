import { describe, expect, it } from "vitest";
import { buildPulse } from "@/modules/finance/pulse";
import type { FinanceData, Transaction } from "@/modules/finance/types";

const base = { accounts: [], cards: [], invoices: [], investments: [], categories: [], snapshots: [], goals: [] } as unknown as Omit<FinanceData, "transactions">;
let n = 0;
const tx = (occurred_on: string, direction: "in" | "out", amount: number, description: string): Transaction =>
  ({ id: `t${++n}`, occurred_on, direction, amount, description, type: direction === "in" ? "income" : "expense", category_id: null, source: "manual", card_id: null } as unknown as Transaction);
const NOW = new Date("2026-12-10T15:00:00Z"); // dia 10 de 31

describe("controle do mês", () => {
  it("sem renda nem gasto não inventa limite", () => {
    expect(buildPulse({ ...base, transactions: [] }, {}, NOW).status).toBe("nodata");
  });
  it("calcula quanto pode gastar por dia", () => {
    const t = [tx("2026-11-05", "in", 5000, "Salário"), tx("2026-10-05", "in", 5000, "Salário"), tx("2026-12-05", "in", 5000, "Salário"), tx("2026-12-02", "out", 1000, "Mercado"), tx("2026-11-20", "out", 2000, "Aluguel")];
    const p = buildPulse({ ...base, transactions: t }, {}, NOW);
    expect(p.expectedIncome).toBe(5000);
    expect(p.spent).toBe(1000);
    expect(p.daysLeft).toBe(22);
    expect(p.remaining).toBe(4000);
    expect(p.perDay).toBeCloseTo(181.82, 1);
  });
  it("desconta conta fixa que ainda não veio no mês", () => {
    const t = [tx("2026-11-05", "in", 4000, "Salário"), tx("2026-10-05", "in", 4000, "Salário"), tx("2026-11-08", "out", 1200, "Aluguel"), tx("2026-10-08", "out", 1200, "Aluguel")];
    const p = buildPulse({ ...base, transactions: t }, {}, NOW);
    expect(p.committed).toBe(1200);
    expect(p.remaining).toBe(4000 - 1200);
  });
  it("avisa possível cobrança em duplicidade", () => {
    const t = [tx("2026-11-05", "in", 3000, "Salário"), tx("2026-12-03", "out", 39.9, "Streaming X"), tx("2026-12-04", "out", 39.9, "Streaming X")];
    const p = buildPulse({ ...base, transactions: t }, {}, NOW);
    expect(p.alerts.some((a) => a.id.startsWith("dup-"))).toBe(true);
  });
  it("fica no vermelho quando já gastou mais que a renda esperada", () => {
    const t = [tx("2026-11-05", "in", 1000, "Salário"), tx("2026-12-02", "out", 1500, "Compra grande")];
    expect(buildPulse({ ...base, transactions: t }, {}, NOW).status).toBe("over");
  });
});
