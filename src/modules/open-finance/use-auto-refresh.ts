import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { financeKeys } from "@/modules/finance/queries";

/** Set before leaving for the bank; read when the app is back in front (see useAutoRefresh). */
export const CONNECTING_KEY = "kf-of-connecting";
export const REFRESH_NOW_EVENT = "kf:of-refresh-now";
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
        const r = await run({ data: {} });
        if (r.synced > 0) await qc.invalidateQueries({ queryKey: financeKeys.all(userId) });
      } catch {
        /* silent: next opportunity tries again */
      } finally {
        busy.current = false;
      }
    };
    void go();
    // Back from the bank (or a connection was just registered): the 30-minute rule must not hide the new data. Imports right away,
    // then twice more, because the provider may still be collecting when the person returns.
    let forcing = false;
    const force = async () => {
      if (forcing) return;
      forcing = true;
      try {
        for (const wait of [0, 20_000, 60_000]) {
          if (wait) await new Promise((res) => window.setTimeout(res, wait));
          if (document.visibilityState !== "visible") continue;
          try {
            await run({ data: { force: true } });
          } catch {
            /* silent: the next attempt or the manual refresh covers it */
          }
          await Promise.all([qc.invalidateQueries({ queryKey: financeKeys.all(userId) }), qc.invalidateQueries({ queryKey: ["of-connections", userId] })]);
        }
        last.current = Date.now();
      } finally {
        forcing = false;
      }
    };
    const returning = () => {
      try {
        const at = Number(localStorage.getItem(CONNECTING_KEY));
        if (at && Date.now() - at < 60 * 60_000) {
          localStorage.removeItem(CONNECTING_KEY);
          void force();
        }
      } catch { /* storage unavailable */ }
    };
    returning();
    const onNow = () => void force();
    window.addEventListener(REFRESH_NOW_EVENT, onNow);
    const onVisible = () => { if (document.visibilityState === "visible") { returning(); void go(); } };
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(() => void go(), EVERY_MS);
    return () => { document.removeEventListener("visibilitychange", onVisible); window.removeEventListener(REFRESH_NOW_EVENT, onNow); window.clearInterval(timer); };
  }, [qc, run, userId]);
}
