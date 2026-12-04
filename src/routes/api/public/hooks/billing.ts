import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

/**
 * Receives CONFIRMED payment events from the payment provider (none is connected yet).
 * Disabled (503) until BILLING_WEBHOOK_SECRET is set; every request must carry `x-signature` = HMAC-SHA256(body, secret) in hex.
 * The provider adapter that turns its own payload into this shape is added when the provider is chosen.
 */
const eventSchema = z.object({
  provider: z.string().min(2).max(40),
  eventId: z.string().min(1).max(120),
  type: z.enum(["subscription.activated", "subscription.renewed", "subscription.canceled", "subscription.past_due"]),
  userId: z.string().uuid(),
  plan: z.enum(["start", "pro"]).optional(),
  periodStart: z.string().datetime().optional(),
  periodEnd: z.string().datetime().optional(),
  providerRef: z.string().max(120).optional(),
});

export const Route = createFileRoute("/api/public/hooks/billing")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const secret = process.env["BILLING_WEBHOOK_SECRET"];
        if (!secret) return new Response("Billing webhook not configured", { status: 503 });
        const raw = await request.text();
        if (raw.length > 20_000) return new Response("Payload too large", { status: 413 });
        const { verifyBillingSignature, applyBillingEvent } = await import("@/modules/plans/plans.server");
        if (!verifyBillingSignature(raw, request.headers.get("x-signature"), secret)) return new Response("Unauthorized", { status: 401 });
        let parsed: z.infer<typeof eventSchema>;
        try {
          parsed = eventSchema.parse(JSON.parse(raw));
        } catch {
          return new Response("Invalid payload", { status: 400 });
        }
        try {
          const { plan, periodStart, periodEnd, providerRef, ...rest } = parsed;
          const result = await applyBillingEvent({ ...rest, ...(plan ? { plan } : {}), ...(periodStart ? { periodStart } : {}), ...(periodEnd ? { periodEnd } : {}), ...(providerRef ? { providerRef } : {}) });
          return Response.json({ result }, { headers: { "cache-control": "no-store" } });
        } catch (e) {
          console.error("[billing] failed", e instanceof Error ? e.message : "erro");
          return new Response("Failed", { status: 500 });
        }
      },
    },
  },
});
