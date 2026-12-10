import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useUserId } from "@/modules/auth/auth-context";
import { recoverPendingConnections } from "./open-finance.functions";

/**
 * People often authorize at the bank and come back in the browser instead of the installed app. The connection is then finished on
 * the server when the app opens or returns to the foreground: data loads in the background and the screens refresh by themselves.
 */
export function useRecoverConnections() {
  const recover = useServerFn(recoverPendingConnections);
  const qc = useQueryClient();
  const userId = useUserId();
  useEffect(() => {
    if (!userId) return;
    let last = 0;
    let running = false;
    const run = () => {
      if (running || document.visibilityState !== "visible" || Date.now() - last < 30_000) return;
      running = true;
      last = Date.now();
      recover()
        .then(async (r) => {
          if (!r.recovered.length) return;
          await Promise.all([qc.invalidateQueries({ queryKey: ["of-connections", userId] }), qc.invalidateQueries({ queryKey: ["finance", userId] })]);
          window.dispatchEvent(new Event("kf:of-refresh-now"));
          toast.success(r.recovered.length === 1 ? `Dados de ${r.recovered[0]} carregados.` : `Dados de ${r.recovered.length} instituições carregados.`);
        })
        .catch(() => undefined)
        .finally(() => { running = false; });
    };
    run();
    document.addEventListener("visibilitychange", run);
    window.addEventListener("focus", run);
    return () => { document.removeEventListener("visibilitychange", run); window.removeEventListener("focus", run); };
  }, [userId, recover, qc]);
}
