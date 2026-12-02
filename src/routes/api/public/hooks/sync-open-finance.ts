import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

/** Called once a day by the scheduler with `Authorization: Bearer <LOVABLE_CRON_SECRET>`. Returns counts only (no personal data). */
export const Route = createFileRoute("/api/public/hooks/sync-open-finance")({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const denied = await authenticateCronRequest(request);
        if (denied) return denied;
        try {
          const { runDailySync } = await import("@/modules/open-finance/daily-sync.server");
          const report = await runDailySync();
          return Response.json(report, { headers: { "cache-control": "no-store" } });
        } catch (e) {
          console.error("[daily-sync] failed", e instanceof Error ? e.message : "erro");
          return new Response("Sync failed", { status: 500 });
        }
      },
    },
  },
});
