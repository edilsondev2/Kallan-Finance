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
import { KallanGlyph } from "./logo";

type Phase = "off" | "on" | "out";

type LaunchApi = {
  /** Shows the Kallan opening screen, then runs `onFinish` while it fades away. */
  launch: (onFinish: () => void | Promise<unknown>) => void;
  running: boolean;
};

const LaunchContext = createContext<LaunchApi | null>(null);

/** Time the drawn K stays on screen, and the fade that reveals the next page (matches .k-intro.out). */
const HOLD_MS = 1750;
const FADE_MS = 620;
/** Longest the opening screen waits for the next page before fading anyway. */
const MAX_WAIT_MS = 6000;

const reduced = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The Kallan opening screen: black background, the violet light below and the K drawing itself
 * in the middle. It plays when the client presses "Acessar conta" and then hands over to the
 * destination while fading out, so the new page is already there underneath.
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

  const finish = useCallback(() => {
    const run = pending.current;
    pending.current = null;
    seq.current += 1; // cancels a pending fade started by launch()
    clearTimers();
    setPhase("off");
    run?.();
  }, [clearTimers]);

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
      timers.current.push(
        window.setTimeout(() => {
          const run = pending.current;
          pending.current = null;
          // Keep the K on screen until the destination is really ready (loaders finished), with a safety cap,
          // so the fade never reveals the previous screen again while the next one is still loading.
          const ready = Promise.resolve()
            .then(() => run?.())
            .catch(() => undefined);
          const cap = new Promise<void>((resolve) => timers.current.push(window.setTimeout(resolve, MAX_WAIT_MS)));
          void Promise.race([ready, cap]).then(() => {
            if (seq.current !== id) return;
            setPhase("out");
            timers.current.push(window.setTimeout(() => setPhase("off"), FADE_MS));
          });
        }, HOLD_MS),
      );
    },
    [clearTimers],
  );

  return (
    <LaunchContext.Provider value={{ launch, running: phase !== "off" }}>
      {children}
      {phase !== "off" && (
        <div
          className={cn("k-intro", phase === "out" && "out")}
          aria-hidden="true"
          onClick={finish}
        >
          <div className="k-px" />
          <span className="k-mark big">
            <KallanGlyph animated />
          </span>
          <div className="k-intro-name">KALLAN</div>
          <div className="k-intro-sub">Seu dinheiro. Seu negócio. Seu próximo passo.</div>
          <div className="k-intro-hint">Toque para continuar</div>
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
