import { describe, expect, it } from "vitest";
import { estimateCost, priceFor, readUsage, usdBrlRate } from "@/modules/intelligence/ai-cost";

describe("ai-cost", () => {
  it("lê o uso real devolvido pela API", () => {
    const u = readUsage({ prompt_tokens: 1000, completion_tokens: 200, prompt_tokens_details: { cached_tokens: 400 }, completion_tokens_details: { reasoning_tokens: 50 } });
    expect(u).toEqual({ inputTokens: 1000, outputTokens: 200, cachedInputTokens: 400, reasoningTokens: 50 });
  });
  it("não inventa números quando falta o uso", () => {
    const u = readUsage(undefined);
    expect(u.inputTokens).toBeNull();
    expect(estimateCost("gpt-6.2-sol", u, 5).costUsd).toBeNull();
  });
  it("calcula o custo em dólar e só converte para reais com câmbio configurado", () => {
    const u = readUsage({ prompt_tokens: 1_000_000, completion_tokens: 100_000, prompt_tokens_details: { cached_tokens: 0 } });
    expect(estimateCost("gpt-6.2-sol", u, null)).toEqual({ costUsd: 3, costBrl: null });
    expect(estimateCost("gpt-6.2-sol", u, 5).costBrl).toBe(15);
  });
  it("modelo sem preço conhecido não gera custo", () => {
    expect(priceFor("modelo-desconhecido")).toBeNull();
    expect(estimateCost("modelo-desconhecido", readUsage({ prompt_tokens: 10, completion_tokens: 10 }), 5).costUsd).toBeNull();
  });
  it("aceita câmbio com vírgula e rejeita valores absurdos", () => {
    expect(usdBrlRate("5,40")).toBe(5.4);
    expect(usdBrlRate("0")).toBeNull();
    expect(usdBrlRate(undefined)).toBeNull();
  });
});
