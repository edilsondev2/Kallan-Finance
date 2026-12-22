import { describe, expect, it } from "vitest";
import { affordLines, budgetSummary, installmentOf, type Budget } from "@/modules/intelligence/afford";
import { detectResearchIntent, detectShoppingIntent } from "@/modules/intelligence/product-search";

const b: Budget = { monthlyFree: 1260, goalReserve: 300, afterGoals: 960, spendableNow: 1500, monthsUsed: 3 };

describe("cruzamento com o orçamento", () => {
  it("lê a parcela do texto da loja", () => {
    expect(installmentOf("10x de R$ 299,90 sem juros")).toEqual({ n: 10, value: 299.9 });
    expect(installmentOf("12x de R$ 1.049,00")).toEqual({ n: 12, value: 1049 });
    expect(installmentOf(null)).toBeNull();
  });
  it("diz se cabe à vista e quanto da sobra a parcela usa", () => {
    const t = affordLines(b, 1200, "10x de R$ 120,00").join("\n");
    expect(t).toContain("cabe no caixa");
    expect(t).toContain("13%");
  });
  it("calcula em quantos meses junta quando não cabe", () => {
    const t = affordLines({ ...b, spendableNow: 0 }, 1920).join("\n");
    expect(t).toContain("não cabe");
    expect(t).toContain("2 meses");
  });
  it("não inventa sem histórico", () => {
    expect(affordLines({ monthlyFree: null, goalReserve: 0, afterGoals: null, spendableNow: 0, monthsUsed: 0 }, 100).join(" ")).toContain("meses suficientes");
    expect(budgetSummary(b)).toContain("960");
  });
});

describe("pesquisa na web", () => {
  it("reconhece hotel, passagem e cotação", () => {
    expect(detectResearchIntent("Consulte valores de hotel em Porto de Galinhas em fevereiro").research).toBe(true);
    expect(detectResearchIntent("quanto custa uma passagem para Salvador").research).toBe(true);
  });
  it("não pesquisa a vida financeira do próprio usuário nem produto de loja", () => {
    expect(detectResearchIntent("quanto eu gastei com viagem esse mês").research).toBe(false);
    expect(detectShoppingIntent("quero um ps5 com dois controles").search).toBe(true);
    expect(detectResearchIntent("oi tudo bem").research).toBe(false);
  });
});
