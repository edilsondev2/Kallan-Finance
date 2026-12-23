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
  it("calcula a sugestão por dia com margem e arredondando para baixo", () => {
    const t = [tx("2026-11-05", "in", 5000, "Salário"), tx("2026-10-05", "in", 5000, "Salário"), tx("2026-12-05", "in", 5000, "Salário"), tx("2026-12-02", "out", 1000, "Mercado"), tx("2026-11-20", "out", 2000, "Aluguel")];
    const p = buildPulse({ ...base, transactions: t }, {}, NOW);
    expect(p.expectedIncome).toBe(5000);
    expect(p.spent).toBe(1000);
    expect(p.margin).toBe(400); // 10% de 4000
    expect(p.remaining).toBe(3600);
    expect(p.perDay).toBe(163); // 3600 / 22 dias, para baixo
    expect(p.confidence).toBe("ok");
  });
  it("usa o MENOR dos últimos meses como renda esperada", () => {
    const t = [tx("2026-11-05", "in", 6000, "Salário"), tx("2026-10-05", "in", 2000, "Freela"), tx("2026-09-05", "in", 4000, "Freela")];
    expect(buildPulse({ ...base, transactions: t }, {}, NOW).expectedIncome).toBe(2000);
  });
  it("nunca sugere mais do que o saldo livre das contas", () => {
    const acc = [{ id: "a", balance: 300, institution_name: "B" }] as never;
    const t = [tx("2026-11-05", "in", 5000, "Salário"), tx("2026-10-05", "in", 5000, "Salário"), tx("2026-09-05", "in", 5000, "Salário")];
    const p = buildPulse({ ...base, accounts: acc, transactions: t }, {}, NOW);
    expect(p.limitedBy).toBe("cash");
    expect(p.remaining).toBe(300);
    expect(p.perDay).toBe(13); // 300 / 22
  });
  it("fatura vencida zera a sugestão", () => {
    const inv = [{ id: "i", card_id: "c", status: "overdue", amount: 800, due_date: "2026-12-01" }] as never;
    const acc = [{ id: "a", balance: 5000 }] as never;
    const t = [tx("2026-11-05", "in", 5000, "Salário"), tx("2026-10-05", "in", 5000, "Salário")];
    const p = buildPulse({ ...base, accounts: acc, invoices: inv, transactions: t }, {}, NOW);
    expect(p.perDay).toBe(0);
    expect(p.status).toBe("over");
    expect(p.limitedBy).toBe("overdue");
  });
  it("com menos de dois meses de histórico a margem dobra e avisa", () => {
    const t = [tx("2026-11-05", "in", 5000, "Salário"), tx("2026-12-09", "out", 1000, "Mercado")];
    const p = buildPulse({ ...base, transactions: t }, {}, NOW);
    expect(p.confidence).toBe("low");
    expect(p.margin).toBe(800); // 20% de 4000
  });
  it("avisa quando os registros estão velhos", () => {
    const t = [tx("2026-11-05", "in", 5000, "Salário"), tx("2026-11-20", "out", 100, "Mercado")];
    expect(buildPulse({ ...base, transactions: t }, {}, NOW).stale).toBe(true);
  });
  it("desconta conta fixa que ainda não veio no mês", () => {
    const t = [tx("2026-11-05", "in", 4000, "Salário"), tx("2026-10-05", "in", 4000, "Salário"), tx("2026-11-08", "out", 1200, "Aluguel"), tx("2026-10-08", "out", 1200, "Aluguel")];
    const p = buildPulse({ ...base, transactions: t }, {}, NOW);
    expect(p.committed).toBe(1200);
    expect(p.remaining).toBe(2520); // (4000 − 1200) − margem de 10%... ajustada pela confiança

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
