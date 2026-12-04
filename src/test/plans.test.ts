import { describe, expect, it } from "vitest";
import { PLANS, FEATURE_MIN_PLAN, buildEntitlements, cycleWindow, effectivePlan, limitMessage, planAllows, withAiQuota, type Entitlements, type SubscriptionRow } from "@/modules/plans/plans";
import { verifyBillingSignature } from "@/modules/plans/plans.server";
import { createHmac } from "node:crypto";

const NOW = new Date("2026-12-10T15:00:00Z");
const paid = (over: Partial<SubscriptionRow> = {}): SubscriptionRow => ({ plan: "start", status: "active", current_period_start: "2026-12-05T00:00:00Z", current_period_end: "2027-01-05T00:00:00Z", ...over });

describe("planos e limites", () => {
  it("define preços e limites de IA anunciados", () => {
    expect(PLANS.free.priceBrl).toBe(0);
    expect(PLANS.start.priceBrl).toBe(49.9);
    expect(PLANS.pro.priceBrl).toBe(99.9);
    expect([PLANS.free.aiPerMonth, PLANS.start.aiPerMonth, PLANS.pro.aiPerMonth]).toEqual([5, 30, 100]);
  });
  it("todos começam no Free: sem assinatura, nada pago", () => {
    expect(effectivePlan(null, NOW)).toBe("free");
    expect(effectivePlan(undefined, NOW)).toBe("free");
  });
  it("plano pago só vale com assinatura ativa e período vigente", () => {
    expect(effectivePlan(paid(), NOW)).toBe("start");
    expect(effectivePlan(paid({ plan: "pro" }), NOW)).toBe("pro");
    expect(effectivePlan(paid({ status: "canceled" }), NOW)).toBe("free");
    expect(effectivePlan(paid({ status: "past_due" }), NOW)).toBe("free");
    expect(effectivePlan(paid({ current_period_end: "2026-12-09T00:00:00Z" }), NOW)).toBe("free");
    expect(effectivePlan(paid({ current_period_end: null }), NOW)).toBe("free");
    expect(effectivePlan(paid({ plan: "enterprise" }), NOW)).toBe("free");
  });
  it("Free não tem recursos pagos; Start não tem os do Pro; Pro tem tudo", () => {
    expect(PLANS.free.features).toHaveLength(0);
    expect(planAllows("free", "month_comparison")).toBe(false);
    expect(planAllows("start", "month_comparison")).toBe(true);
    expect(planAllows("start", "full_diagnosis")).toBe(false);
    expect(planAllows("start", "simulations")).toBe(false);
    for (const f of PLANS.pro.features) expect(planAllows("pro", f)).toBe(true);
    for (const f of PLANS.start.features) expect(planAllows("pro", f)).toBe(true);
    expect(FEATURE_MIN_PLAN.month_comparison).toBe("start");
    expect(FEATURE_MIN_PLAN.action_plan).toBe("pro");
  });
  it("Free renova no dia 1º (horário de Brasília)", () => {
    const w = cycleWindow(null, new Date("2026-12-10T15:00:00Z"));
    expect(w.start.toISOString()).toBe("2026-12-01T03:00:00.000Z");
    expect(w.end.toISOString()).toBe("2027-01-01T03:00:00.000Z");
    // 02:59 UTC de 1º/dez ainda é 30/nov em Brasília
    expect(cycleWindow(null, new Date("2026-12-01T02:59:00Z")).start.toISOString()).toBe("2026-11-01T03:00:00.000Z");
    expect(cycleWindow(null, new Date("2026-12-01T03:00:00Z")).start.toISOString()).toBe("2026-12-01T03:00:00.000Z");
  });
  it("plano pago renova com o período de cobrança", () => {
    const w = cycleWindow(paid(), NOW);
    expect(w.start.toISOString()).toBe("2026-12-05T00:00:00.000Z");
    expect(w.end.toISOString()).toBe("2027-01-05T00:00:00.000Z");
  });
  it("calcula o restante do mês e nunca fica negativo", () => {
    expect(buildEntitlements(null, 2, NOW).aiRemaining).toBe(3);
    expect(buildEntitlements(paid(), 30, NOW).aiRemaining).toBe(0);
    expect(buildEntitlements(paid(), 99, NOW).aiRemaining).toBe(0);
    expect(buildEntitlements(paid({ plan: "pro" }), 40, NOW)).toMatchObject({ plan: "pro", aiLimit: 100, aiRemaining: 60 });
  });
});

describe("consumo de IA (withAiQuota)", () => {
  const ent = (used: number): Entitlements => buildEntitlements(null, used, NOW);
  const mk = (reserveResult: string | null = "r1") => {
    const calls: string[] = [];
    return { calls, deps: { reserve: async () => { calls.push("reserve"); return reserveResult; }, complete: async (id: string) => { calls.push(`complete:${id}`); }, release: async (id: string) => { calls.push(`release:${id}`); } } };
  };
  it("conta só quando a resposta é entregue", async () => {
    const { calls, deps } = mk();
    const out = await withAiQuota(ent(0), deps, async () => ({ conversationId: "c1", text: "oi" }));
    expect(out.text).toBe("oi");
    expect(calls).toEqual(["reserve", "complete:r1"]);
  });
  it("erro não consome: a reserva é liberada e o erro volta", async () => {
    const { calls, deps } = mk();
    await expect(withAiQuota(ent(0), deps, async () => { throw new Error("OpenAI fora do ar"); })).rejects.toThrow("OpenAI fora do ar");
    expect(calls).toEqual(["reserve", "release:r1"]);
  });
  it("sem saldo não chama a IA nem reserva", async () => {
    const { calls, deps } = mk();
    let ran = false;
    await expect(withAiQuota(ent(5), deps, async () => { ran = true; return { conversationId: null }; })).rejects.toThrow(/LIMITE_IA/);
    expect(ran).toBe(false);
    expect(calls).toEqual([]);
  });
  it("corrida: se o banco recusa a reserva, a IA não é chamada", async () => {
    const { calls, deps } = mk(null);
    let ran = false;
    await expect(withAiQuota(ent(4), deps, async () => { ran = true; return { conversationId: null }; })).rejects.toThrow(/LIMITE_IA/);
    expect(ran).toBe(false);
    expect(calls).toEqual(["reserve"]);
  });
  it("a mensagem de limite cita o plano", () => {
    expect(limitMessage({ plan: "free", aiLimit: 5 })).toContain("plano Free");
    expect(limitMessage({ plan: "pro", aiLimit: 100 })).toContain("renova");
  });
});

describe("webhook de cobrança: assinatura", () => {
  const secret = "segredo-de-teste-com-mais-de-16";
  const body = JSON.stringify({ a: 1 });
  const sig = createHmac("sha256", secret).update(body).digest("hex");
  it("aceita assinatura válida", () => expect(verifyBillingSignature(body, sig, secret)).toBe(true));
  it("recusa assinatura errada, ausente ou corpo alterado", () => {
    expect(verifyBillingSignature(body, "0".repeat(64), secret)).toBe(false);
    expect(verifyBillingSignature(body, null, secret)).toBe(false);
    expect(verifyBillingSignature(body + " ", sig, secret)).toBe(false);
  });
  it("sem segredo configurado (ou fraco) nada é aceito", () => {
    expect(verifyBillingSignature(body, sig, undefined)).toBe(false);
    expect(verifyBillingSignature(body, sig, "curto")).toBe(false);
  });
});
