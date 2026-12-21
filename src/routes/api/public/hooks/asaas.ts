import { createFileRoute } from "@tanstack/react-router";
import { timingSafeEqual } from "node:crypto";

/**
 * Asaas webhook. Asaas sends the token you set in its panel in the `asaas-access-token` header.
 * Disabled (503) until ASAAS_WEBHOOK_TOKEN (min. 16 chars) exists. The payment is re-read from the Asaas API before anything changes,
 * so a forged body can never grant a plan. Unknown events answer 200 (Asaas pauses the queue after repeated failures).
 */
const same = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

export const Route = createFileRoute("/api/public/hooks/asaas")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const token = process.env["ASAAS_WEBHOOK_TOKEN"];
        if (!token || token.length < 16) return new Response("Webhook not configured", { status: 503 });
        const sent = request.headers.get("asaas-access-token") ?? "";
        if (!same(sent, token)) return new Response("Unauthorized", { status: 401 });
        const raw = await request.text();
        if (raw.length > 50_000) return new Response("Payload too large", { status: 413 });
        let body: import("@/modules/billing/asaas.logic").AsaasWebhook;
        try { body = JSON.parse(raw); } catch { return new Response("Invalid payload", { status: 400 }); }
        try {
          const { handleAsaasWebhook } = await import("@/modules/billing/billing.server");
          const result = await handleAsaasWebhook(body);
          return Response.json({ result }, { headers: { "cache-control": "no-store" } });
        } catch (e) {
          console.error("[asaas-webhook] failed", e instanceof Error ? e.message : "erro");
          return new Response("Failed", { status: 500 });
        }
      },
    },
  },
});
