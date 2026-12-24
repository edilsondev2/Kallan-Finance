import { describe, expect, it } from "vitest";
import { planAsk, trimHistory } from "@/modules/intelligence/assistant";
import { systemPrompt, buildContext } from "@/modules/intelligence/ai.server";
import type { FinanceData } from "@/modules/finance/types";

describe("plano de custo da pergunta", () => {
  it("pergunta geral: contexto curto, sem guia e com teto menor", () => {
    const p = planAsk("me explica o que é CDI com um exemplo simples", 1500);
    expect(p).toMatchObject({ guide: false, detail: false, maxTokens: 900 });
  });
  it("compra liga o cálculo de orçamento e mantém o teto", () => {
    const p = planAsk("quero comprar um iphone, vale a pena parcelar?", 1500);
    expect(p.purchase).toBe(true);
    expect(p.maxTokens).toBe(1500);
  });
  it("dúvida de navegação manda o guia; pergunta de extrato manda detalhes", () => {
    expect(planAsk("onde fica a aba de cartões?", 1500).guide).toBe(true);
    expect(planAsk("quanto gastei no pix ontem", 1500).detail).toBe(true);
  });
  it("histórico: só as últimas 6 mensagens, antigas cortadas, a última inteira", () => {
    const msgs = Array.from({ length: 10 }, (_, i) => ({ role: (i % 2 ? "assistant" : "user") as "user" | "assistant", text: "x".repeat(1000) }));
    const h = trimHistory(msgs);
    expect(h).toHaveLength(6);
    expect(h[0]!.text).toHaveLength(700);
    expect(h[5]!.text).toHaveLength(1000);
  });
});

describe("prompt do assistente", () => {
  it("sem guia fica mais curto e não recusa assuntos gerais", () => {
    const withGuide = systemPrompt({ name: "Ana", hidden: false, guide: true });
    const without = systemPrompt({ name: "Ana", hidden: false, guide: false });
    expect(without.length).toBeLessThan(withGuide.length - 800);
    expect(without).not.toContain("Guia do app");
    expect(without).toContain("Veredito");
    expect(without).not.toContain("recuse educadamente o resto");
  });
  it("contexto leve não manda movimentações nem contas", () => {
    const d = { accounts: [{ name: "Nu", institution_name: "Nu", balance: 10 }], cards: [], invoices: [], investments: [], categories: [], goals: [], snapshots: [], transactions: [{ occurred_on: "2026-12-01", description: "Mercado", amount: 5, direction: "out", type: "expense", category_id: null }] } as unknown as FinanceData;
    const now = new Date("2026-12-10T15:00:00Z");
    expect(buildContext(d, now, { detail: false })).not.toContain("Últimas movimentações");
    expect(buildContext(d, now, { detail: true })).toContain("Últimas movimentações");
  });
});
