import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";
import { KallanGlyph } from "@/components/kallan/logo";

type Phase = "off" | "on" | "out";

type LaunchApi = {
  /** Shows the Kallan opening screen, then runs `onFinish` while it fades away. */
  launch: (onFinish: () => void | Promise<unknown>) => void;
  running: boolean;
};

const LaunchContext = createContext<LaunchApi | null>(null);

/** Timing matches the brand reveal and the curtain exit in kallan.css. */
const HOLD_MS = 900;
const FADE_MS = 260;
/** Safety limit: the cover never stays longer than this even if the destination is slow. */
const MAX_MS = 3500;

const reduced = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * A quiet graphite brand reveal hands over to the destination with a lifting curtain.
 * Navigation runs underneath the cover so the previous screen never flashes back.
 */
export function LaunchSplashProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>("off");
  const timers = useRef<number[]>([]);
  const seq = useRef(0);
  const pending = useRef<(() => void | Promise<unknown>) | null>(null);

  const clearTimers = useCallback(() => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  // Reopening the app with a saved session: short brand intro over the app while it loads underneath (once per app launch).
  useEffect(() => {
    if (reduced()) return;
    try {
      if (window.sessionStorage.getItem("k-launched")) return;
      window.sessionStorage.setItem("k-launched", "1");
      const hasSession = Object.keys(window.localStorage).some((k) => /^sb-.+-auth-token$/.test(k));
      if (!hasSession) return;
    } catch {
      return;
    }
    const id = (seq.current += 1);
    setPhase("on");
    timers.current.push(
      window.setTimeout(() => {
        if (seq.current !== id) return;
        setPhase("out");
        timers.current.push(window.setTimeout(() => setPhase("off"), FADE_MS));
      }, HOLD_MS),
    );
  }, []);

  const launch = useCallback(
    (onFinish: () => void | Promise<unknown>) => {
      if (reduced()) {
        void onFinish();
        return;
      }
      clearTimers();
      const id = (seq.current += 1);
      pending.current = onFinish;
      setPhase("on");
      // The cover stays at least HOLD_MS and until the navigation finished (so the old screen never shows after the tap),
      // but never longer than MAX_MS. It does not depend on any tap.
      const run = pending.current;
      pending.current = null;
      const started = Date.now();
      const close = () => {
        if (seq.current !== id) return;
        setPhase("out");
        timers.current.push(window.setTimeout(() => setPhase("off"), FADE_MS));
      };
      let closed = false;
      const finish = () => {
        if (closed) return;
        closed = true;
        const wait = Math.max(0, HOLD_MS - (Date.now() - started));
        timers.current.push(window.setTimeout(close, wait));
      };
      timers.current.push(window.setTimeout(finish, MAX_MS));
      void Promise.resolve()
        .then(() => run?.())
        .catch(() => undefined)
        .then(finish);
    },
    [clearTimers],
  );

  return (
    <LaunchContext.Provider value={{ launch, running: phase !== "off" }}>
      {children}
      {phase !== "off" && (
        <div className={cn("k-dark k-launch", phase === "out" && "out")} role="status" aria-label="Abrindo sua conta">
          <div className="k-lb" aria-hidden="true">
            <KallanGlyph className="k-lb-symbol" animated />
            <span className="k-lb-word"><span>Kallan <em>Finance</em></span></span>
          </div>
        </div>
      )}
    </LaunchContext.Provider>
  );
}

export function useLaunchSplash() {
  const ctx = useContext(LaunchContext);
  if (!ctx) throw new Error("useLaunchSplash precisa de LaunchSplashProvider");
  return ctx;
}
