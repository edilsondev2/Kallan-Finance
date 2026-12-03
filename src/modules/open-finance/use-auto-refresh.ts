import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { financeKeys } from "@/modules/finance/queries";
import { autoRefreshMine } from "./open-finance.functions";

const MIN_GAP_MS = 10 * 60_000; // never ask more than once every 10 minutes from this device
const EVERY_MS = 30 * 60_000; // while the app stays open

/**
 * Keeps bank data fresh without the person pressing anything: refreshes when the app opens, when it returns to the
 * foreground and every 30 minutes while open. Failures are silent; the manual refresh in Conexões still exists.
 */
export function useAutoRefresh(userId: string) {
  const qc = useQueryClient();
  const run = useServerFn(autoRefreshMine);
  const last = useRef(0);
  const busy = useRef(false);
  useEffect(() => {
    const go = async () => {
      if (busy.current || document.visibilityState !== "visible" || Date.now() - last.current < MIN_GAP_MS) return;
      busy.current = true;
      last.current = Date.now();
      try {
        const r = await run();
        if (r.synced > 0) await qc.invalidateQueries({ queryKey: financeKeys.all(userId) });
      } catch {
        /* silent: next opportunity tries again */
      } finally {
        busy.current = false;
      }
    };
    void go();
    const onVisible = () => { if (document.visibilityState === "visible") void go(); };
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(() => void go(), EVERY_MS);
    return () => { document.removeEventListener("visibilitychange", onVisible); window.clearInterval(timer); };
  }, [qc, run, userId]);
}
