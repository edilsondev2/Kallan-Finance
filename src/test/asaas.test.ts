import { describe, expect, it } from "vitest";
import { maskDoc, addOneMonth, asaasBaseUrl, isValidCpfCnpj, makeExternalRef, parseExternalRef, refundWindow, toBillingEvent } from "@/modules/billing/asaas.logic";

const U = "123e4567-e89b-42d3-a456-426614174000";
const now = new Date("2026-12-21T15:00:00Z");

describe("asaas: cpf/cnpj", () => {
  it("accepts valid and rejects invalid", () => {
    expect(isValidCpfCnpj("529.982.247-25")).toBe(true);
    expect(isValidCpfCnpj("111.111.111-11")).toBe(false);
    expect(isValidCpfCnpj("529.982.247-24")).toBe(false);
    expect(isValidCpfCnpj("11.222.333/0001-81")).toBe(true);
    expect(isValidCpfCnpj("11.222.333/0001-82")).toBe(false);
    expect(isValidCpfCnpj("123")).toBe(false);
  });
});

describe("asaas: reference and environment", () => {
  it("round-trips the user and plan and rejects junk", () => {
    expect(parseExternalRef(makeExternalRef(U, "pro"))).toEqual({ userId: U, plan: "pro" });
    expect(parseExternalRef(`${U}|free`)).toBeNull();
    expect(parseExternalRef("x|pro")).toBeNull();
    expect(parseExternalRef(null)).toBeNull();
  });
  it("sandbox keys go to the sandbox", () => {
    expect(asaasBaseUrl("$aact_hmlg_abc")).toContain("sandbox");
    expect(asaasBaseUrl("$aact_prod_abc")).toBe("https://api.asaas.com/v3");
  });
  it("adds one month without overflowing", () => {
    expect(addOneMonth(new Date("2026-01-31T12:00:00Z")).toISOString().slice(0, 10)).toBe("2026-02-28");
    expect(addOneMonth(new Date("2026-12-21T12:00:00Z")).toISOString().slice(0, 10)).toBe("2027-01-21");
  });
});

describe("asaas: webhook to billing event", () => {
  const ref = { userId: U, plan: "start" as const };
  const pay = { id: "pay_1", status: "RECEIVED", value: 49.9, subscription: "sub_1", paymentDate: "2026-12-21" };
  it("a confirmed payment of the right value activates the plan for one month", () => {
    const e = toBillingEvent({ event: "PAYMENT_RECEIVED", payment: pay }, ref, now);
    expect(e).toMatchObject({ provider: "asaas", type: "subscription.activated", plan: "start", userId: U, eventId: "pay_1:paid", providerRef: "sub_1" });
    expect(e?.periodEnd?.slice(0, 10)).toBe("2027-01-21");
  });
  it("CONFIRMED and RECEIVED share one idempotency key", () => {
    const a = toBillingEvent({ event: "PAYMENT_CONFIRMED", payment: { ...pay, status: "CONFIRMED" } }, ref, now);
    const b = toBillingEvent({ event: "PAYMENT_RECEIVED", payment: pay }, ref, now);
    expect(a?.eventId).toBe(b?.eventId);
  });
  it("never grants a plan for a wrong value, a pending payment or an unknown user", () => {
    expect(toBillingEvent({ event: "PAYMENT_RECEIVED", payment: { ...pay, value: 10 } }, ref, now)).toBeNull();
    expect(toBillingEvent({ event: "PAYMENT_CONFIRMED", payment: { ...pay, status: "PENDING" } }, ref, now)).toBeNull();
    expect(toBillingEvent({ event: "PAYMENT_RECEIVED", payment: pay }, null, now)).toBeNull();
    expect(toBillingEvent({ event: "PAYMENT_CREATED", payment: pay }, ref, now)).toBeNull();
  });
  it("refund, chargeback and overdue take the plan away", () => {
    expect(toBillingEvent({ event: "PAYMENT_REFUNDED", payment: pay }, ref, now)?.type).toBe("subscription.canceled");
    expect(toBillingEvent({ event: "PAYMENT_CHARGEBACK_REQUESTED", payment: pay }, ref, now)?.type).toBe("subscription.canceled");
    expect(toBillingEvent({ event: "PAYMENT_OVERDUE", payment: { ...pay, status: "OVERDUE" } }, ref, now)?.type).toBe("subscription.past_due");
  });
});

describe("asaas: refund window", () => {
  const p = { id: "pay_1", status: "RECEIVED", paymentDate: "2026-12-18" };
  it("is open for 7 days after payment", () => {
    expect(refundWindow(p, new Date("2026-12-25T10:00:00Z")).eligible).toBe(true);
    expect(refundWindow(p, new Date("2026-12-26T10:00:00Z")).eligible).toBe(false);
  });
  it("needs a paid payment", () => {
    expect(refundWindow({ ...p, status: "PENDING" }, new Date("2026-12-19T10:00:00Z")).eligible).toBe(false);
  });
});

describe("maskDoc", () => {
  it("mostra só o miolo do CPF e do CNPJ", () => {
    expect(maskDoc("529.982.247-25")).toBe("***.982.247-**");
    expect(maskDoc("11222333000181")).toBe("**.***.333/0001-**");
    expect(maskDoc("123")).toBe("");
  });
});
