import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeftRight, Check, CreditCard, Landmark, TrendingUp, X } from "lucide-react";

const STEPS = ["Autorização confirmada", "Recebendo dados da instituição", "Organizando contas e cartões", "Importando suas movimentações", "Montando seu painel"];

/** Animated "receiving your data" screen shown when the person comes back from the bank's authorization page. */
export function ConnectProgress({ finished, error, onClose }: { finished: boolean; error: string | null; onClose: () => void }) {
  const [idx, setIdx] = useState(0);
  const [shown, setShown] = useState(false);
  const burst = useRef(false);
  const orbRef = useRef<HTMLDivElement>(null);
  const [pct, setPct] = useState(0);
  const [closing, setClosing] = useState(false);

  // Steps tick on their own while the server works; they fast-forward once it is done, so the story always finishes.
  useEffect(() => {
    if (error) return;
    if (idx >= STEPS.length - 1) { if (finished) setShown(true); return; }
    const t = window.setTimeout(() => setIdx((i) => i + 1), finished ? 260 : 1150);
    return () => window.clearTimeout(t);
  }, [idx, finished, error]);
  useEffect(() => { burst.current = shown; }, [shown]);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);
  useEffect(() => {
    if (!shown) return;
    const t1 = window.setTimeout(() => setClosing(true), 2700);
    const t2 = window.setTimeout(onClose, 3250);
    return () => { window.clearTimeout(t1); window.clearTimeout(t2); };
  }, [shown, onClose]);

  const progress = error ? 0 : shown ? 1 : (idx + 1) / (STEPS.length + 0.4);
  useEffect(() => {
    let raf = 0;
    const tick = () => { setPct((p) => { const t = Math.round(progress * 100), d = t - p; return Math.abs(d) < 1 ? t : p + Math.sign(d) * Math.max(1, Math.abs(d) * 0.12); }); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [progress]);
  useEffect(() => { if (shown) try { navigator.vibrate?.([18, 40, 30]); } catch { /* ignore */ } }, [shown]);

  return createPortal(
    <div className="k-cp" role="status" aria-live="polite" data-state={error ? "error" : shown ? "done" : "work"} data-closing={closing ? "1" : "0"} onClick={shown ? onClose : undefined} style={{ ["--p" as string]: progress }}>
      <Particles burst={burst} paused={!!error} orbRef={orbRef} />
      <div className="k-cp-glow" aria-hidden="true" />
      <div className="k-cp-core">
        <div className="k-cp-orb" ref={orbRef} aria-hidden="true">
          {!error && !shown && <span className="k-cp-pulse" />}
          {!error && !shown && [[Landmark, -150, -170], [CreditCard, 160, -150], [ArrowLeftRight, -170, 130], [TrendingUp, 150, 160]].map(([Icon, x, y], i) => {
            const I = Icon as typeof Landmark;
            return <span key={i} className="k-cp-chip" style={{ ["--i" as string]: i, ["--sx" as string]: `${x as number}px`, ["--sy" as string]: `${y as number}px` }}><I /></span>;
          })}
          {shown && <span className="k-cp-flood" />}
          {shown && <span className="k-cp-shock" />}
          <i /><i />
          <span className="k-cp-mark">
            {error ? <X /> : shown ? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" pathLength="1" /></svg> : null}
          </span>
        </div>
        <h2 className="k-cp-title">{error ? "Não foi possível concluir" : shown ? "Tudo conectado" : "Recebendo seus dados"}</h2>
        {error ? (
          <p className="k-cp-sub">{error}</p>
        ) : shown ? (
          <p className="k-cp-sub k-cp-sub-done">Seu dinheiro já está no Kallan.</p>
        ) : (
          <div className="k-cp-live">
            <div className="k-cp-pct"><b>{Math.round(pct)}</b><small>%</small></div>
            <p key={idx} className="k-cp-now">{STEPS[idx]}…</p>
            <div className="k-cp-dots" aria-hidden="true">{STEPS.map((l, i) => <i key={l} data-on={i <= idx ? "1" : "0"} />)}</div>
          </div>
        )}
        {!shown && <div className="k-cp-bar" aria-hidden="true"><i /></div>}
        {error && <button type="button" className="k-cp-btn" onClick={onClose}>Fechar</button>}
        {!error && !shown && <p className="k-cp-hint">Isso leva só alguns segundos. Não feche o app.</p>}
      </div>
    </div>,
    document.body,
  );
}

/** A vortex of light spiralling into the orb (data arriving); a spark burst outward when it is done. */
function Particles({ burst, paused, orbRef }: { burst: { current: boolean }; paused: boolean; orbRef: { current: HTMLElement | null } }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv || paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = (cv.width = Math.floor(window.innerWidth * dpr));
    const h = (cv.height = Math.floor(window.innerHeight * dpr));
    const R = Math.hypot(w, h) * 0.55;
    type V = { a: number; r: number; sp: number; hue: number; sz: number; arm: number };
    const vs: V[] = Array.from({ length: 420 }, (_, i) => ({ a: Math.random() * Math.PI * 2, r: Math.random() * R, sp: 0.55 + Math.random() * 0.9, hue: 248 + Math.random() * 60, sz: (0.7 + Math.random() * 1.7) * dpr, arm: i % 3 }));
    type S = { x: number; y: number; vx: number; vy: number; life: number; hue: number; sz: number };
    const sparks: S[] = [];
    let wasBurst = false, raf = 0, last = performance.now(), cx = w / 2, cy = h * 0.34;
    const loop = (now: number) => {
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
      last = now;
      const el = orbRef.current;
      if (el) { const b = el.getBoundingClientRect(); cx = (b.left + b.width / 2) * dpr; cy = (b.top + b.height / 2) * dpr; }
      if (burst.current && !wasBurst) {
        wasBurst = true;
        for (let i = 0; i < 160; i++) { const a = Math.random() * Math.PI * 2, sp = (140 + Math.random() * 640) * dpr; sparks.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, hue: 250 + Math.random() * 70, sz: (1 + Math.random() * 2.6) * dpr }); }
      }
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "rgba(6,4,14,0.16)";
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      if (!wasBurst) {
        for (const v of vs) {
          // Closer = faster swirl, like water going down a drain; the pull keeps strengthening.
          v.a += (0.9 + 420 / (v.r / dpr + 30)) * v.sp * dt;
          v.r -= (70 + v.r * 0.55) * v.sp * dt * dpr * 0.8;
          if (v.r < 22 * dpr) { v.r = R * (0.85 + Math.random() * 0.2); v.a = Math.random() * Math.PI * 2; }
          const x = cx + Math.cos(v.a) * v.r, y = cy + Math.sin(v.a) * v.r * 0.82;
          const near = 1 - Math.min(1, v.r / (R * 0.7));
          ctx.fillStyle = `hsla(${v.hue + near * 20},95%,${62 + near * 30}%,${0.25 + near * 0.75})`;
          ctx.beginPath(); ctx.arc(x, y, v.sz * (0.7 + near * 0.9), 0, Math.PI * 2); ctx.fill();
        }
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i]!;
        p.life += dt; p.vx *= 0.975; p.vy = p.vy * 0.975 + 160 * dpr * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.life > 1.9) { sparks.splice(i, 1); continue; }
        ctx.fillStyle = `hsla(${p.hue},95%,80%,${Math.max(0, 1 - p.life / 1.9)})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.sz, 0, Math.PI * 2); ctx.fill();
      }
      raf = requestAnimationFrame(loop);
    };
    ctx.fillStyle = "#06040e"; ctx.fillRect(0, 0, w, h);
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [burst, paused, orbRef]);
  return <canvas ref={ref} className="k-cp-canvas" aria-hidden="true" />;
}
