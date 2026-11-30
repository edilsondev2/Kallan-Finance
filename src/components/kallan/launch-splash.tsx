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
const HOLD_MS = 1500;
const FADE_MS = 450;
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
        <div className={cn("k-warp", phase === "out" && "out")} aria-hidden="true" onClick={finish}>
          <div className="k-warp-open">
            <div className="k-warp-blob a" />
            <div className="k-warp-blob b" />
            <div className="k-warp-blob c" />
            <WarpCanvas />
            <div className="k-warp-flash" />
            <p className="k-warp-text">Preparando suas finanças</p>
          </div>
          <div className="k-warp-ring" />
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

/** Warp-speed light streaks radiating from the centre: slow at first, accelerating until the flash at ~2s. */
function WarpCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = (cv.width = Math.floor(window.innerWidth * dpr));
    const h = (cv.height = Math.floor(window.innerHeight * dpr));
    const cx = w / 2, cy = h * 0.46, maxD = Math.hypot(w, h) / 2 + 40;
    const stars = Array.from({ length: 170 }, () => ({ a: Math.random() * Math.PI * 2, d: Math.random() * maxD * 0.25, v: 0.5 + Math.random() * 1.1, hue: 250 + Math.random() * 45, l: 70 + Math.random() * 25, wd: 0.6 + Math.random() * 1.6 }));
    const t0 = performance.now();
    let raf = 0, last = t0;
    const loop = (now: number) => {
      const t = Math.max(0, now - t0) / 1000, dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
      last = now;
      const speed = 90 + 2600 * Math.pow(Math.min(t / 1.15, 1), 2.2);
      ctx.fillStyle = "rgba(5,3,12,0.28)";
      ctx.fillRect(0, 0, w, h);
      ctx.lineCap = "round";
      for (const s of stars) {
        const prev = s.d;
        s.d += (speed * s.v * dt + s.d * 1.1 * dt * (speed / 900)) * dpr;
        if (s.d > maxD) { s.d = Math.random() * 20; s.a = Math.random() * Math.PI * 2; }
        const fade = Math.min(1, s.d / (maxD * 0.5));
        const len = Math.max(s.d - prev, 1.2 * dpr);
        const x1 = cx + Math.cos(s.a) * s.d, y1 = cy + Math.sin(s.a) * s.d;
        const x0 = cx + Math.cos(s.a) * (s.d - len * (1 + speed / 700)), y0 = cy + Math.sin(s.a) * (s.d - len * (1 + speed / 700));
        ctx.strokeStyle = `hsla(${s.hue},90%,${s.l}%,${0.15 + fade * 0.85})`;
        ctx.lineWidth = s.wd * dpr * (0.6 + fade);
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      }
      raf = requestAnimationFrame(loop);
    };
    ctx.fillStyle = "#05030c";
    ctx.fillRect(0, 0, w, h);
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} className="k-warp-canvas" />;
}
