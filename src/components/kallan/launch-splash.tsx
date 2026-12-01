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

type Phase = "off" | "on" | "out";

type LaunchApi = {
  /** Shows the Kallan opening screen, then runs `onFinish` while it fades away. */
  launch: (onFinish: () => void | Promise<unknown>) => void;
  running: boolean;
};

const LaunchContext = createContext<LaunchApi | null>(null);

/** Time the drawn K stays on screen, and the fade that reveals the next page (matches .k-intro.out). */
const HOLD_MS = 460;
const FADE_MS = 220;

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
      // Fixed, short and not tied to the destination or to any tap: navigation starts right away in the background and the cover
      // always fades after HOLD_MS (the destination shows its own loading state if its data is not there yet).
      const run = pending.current;
      pending.current = null;
      void Promise.resolve()
        .then(() => run?.())
        .catch(() => undefined);
      timers.current.push(
        window.setTimeout(() => {
          if (seq.current !== id) return;
          setPhase("out");
          timers.current.push(window.setTimeout(() => setPhase("off"), FADE_MS));
        }, HOLD_MS),
      );
    },
    [clearTimers],
  );

  return (
    <LaunchContext.Provider value={{ launch, running: phase !== "off" }}>
      {children}
      {phase !== "off" && (
        <div className={cn("k-iris", phase === "out" && "out")} aria-hidden="true">
          <div className="k-iris-open">
            <div className="k-iris-light" />
            <div className="k-iris-sweep" />
          </div>
          <div className="k-iris-ring" />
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
