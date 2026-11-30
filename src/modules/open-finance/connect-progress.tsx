import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, X } from "lucide-react";

export type ConnectResult = { accounts: number; cards: number; investments: number; transactions: number } | null;
const STEPS = ["Autorização confirmada", "Recebendo dados da instituição", "Organizando contas e cartões", "Importando suas movimentações", "Montando seu painel"];

/** Animated "receiving your data" screen shown when the person comes back from the bank's authorization page. */
export function ConnectProgress({ finished, error, result, onClose }: { finished: boolean; error: string | null; result: ConnectResult; onClose: () => void }) {
  const [idx, setIdx] = useState(0);
  const [shown, setShown] = useState(false);
  const burst = useRef(false);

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
    const t = window.setTimeout(onClose, 4200);
    return () => window.clearTimeout(t);
  }, [shown, onClose]);

  const progress = error ? 0 : shown ? 1 : (idx + 1) / (STEPS.length + 0.4);

  return createPortal(
    <div className="k-cp" role="status" aria-live="polite" data-state={error ? "error" : shown ? "done" : "work"} style={{ ["--p" as string]: progress }}>
      <Particles burst={burst} paused={!!error} />
      <div className="k-cp-glow" aria-hidden="true" />
      <div className="k-cp-core">
        <div className="k-cp-orb" aria-hidden="true">
          <i /><i />
          <span className="k-cp-mark">
            {error ? <X /> : shown ? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" pathLength="1" /></svg> : null}
          </span>
        </div>
        <h2 className="k-cp-title">{error ? "Não foi possível concluir" : shown ? "Tudo certo!" : "Recebendo seus dados"}</h2>
        {error ? (
          <p className="k-cp-sub">{error}</p>
        ) : shown && result ? (
          <div className="k-cp-stats">
            {([["Contas", result.accounts], ["Cartões", result.cards], ["Investimentos", result.investments], ["Movimentações", result.transactions]] as const).map(([label, n], i) => (
              <div key={label} style={{ animationDelay: `${0.15 + i * 0.1}s` }}><b><Counter to={n} /></b><span>{label}</span></div>
            ))}
          </div>
        ) : shown ? (
          <p className="k-cp-sub">Conexão registrada. Seus dados aparecem em instantes.</p>
        ) : (
          <ul className="k-cp-steps">
            {STEPS.map((label, i) => (
              <li key={label} data-state={i < idx ? "done" : i === idx ? "now" : "wait"}>
                <span className="k-cp-ic">{i < idx ? <Check /> : <i />}</span>
                <span>{label}{i === idx ? "…" : ""}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="k-cp-bar" aria-hidden="true"><i /></div>
        {(shown || error) && <button type="button" className="k-cp-btn" onClick={onClose}>{error ? "Fechar" : "Ver minhas finanças"}</button>}
        {!error && !shown && <p className="k-cp-hint">Isso leva só alguns segundos. Não feche o app.</p>}
      </div>
    </div>,
    document.body,
  );
}

function Counter({ to }: { to: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setN(to); return; }
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, Math.max(0, now - t0) / 1100);
      setN(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return <>{n.toLocaleString("pt-BR")}</>;
}

/** Points of light drawn in from the edges to the core (data arriving); a burst outward when it is done. */
function Particles({ burst, paused }: { burst: { current: boolean }; paused: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv || paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = (cv.width = Math.floor(window.innerWidth * dpr));
    const h = (cv.height = Math.floor(window.innerHeight * dpr));
    const cx = w / 2, cy = h * 0.34;
    type P = { x: number; y: number; vx: number; vy: number; life: number; hue: number; r: number; out: boolean };
    const ps: P[] = [];
    const spawnIn = () => {
      const a = Math.random() * Math.PI * 2, d = Math.hypot(w, h) * (0.5 + Math.random() * 0.2);
      ps.push({ x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, vx: 0, vy: 0, life: 0, hue: 255 + Math.random() * 45, r: (0.8 + Math.random() * 1.8) * dpr, out: false });
    };
    let wasBurst = false, raf = 0, last = performance.now();
    const loop = (now: number) => {
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
      last = now;
      if (burst.current && !wasBurst) {
        wasBurst = true;
        ps.length = 0;
        for (let i = 0; i < 90; i++) { const a = Math.random() * Math.PI * 2, s = (120 + Math.random() * 520) * dpr; ps.push({ x: cx, y: cy, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0, hue: 255 + Math.random() * 60, r: (1 + Math.random() * 2.4) * dpr, out: true }); }
      }
      if (!wasBurst && ps.length < 140 && Math.random() < 0.9) spawnIn();
      ctx.fillStyle = "rgba(6,4,14,0.22)";
      ctx.fillRect(0, 0, w, h);
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i]!;
        p.life += dt;
        if (p.out) { p.vx *= 0.97; p.vy *= 0.97; p.x += p.vx * dt; p.y += p.vy * dt; if (p.life > 1.4) { ps.splice(i, 1); continue; } }
        else {
          const dx = cx - p.x, dy = cy - p.y, d = Math.hypot(dx, dy);
          const pull = (260 + (1 - Math.min(1, d / (Math.hypot(w, h) * 0.6))) * 900) * dpr;
          p.x += (dx / d) * pull * dt; p.y += (dy / d) * pull * dt;
          if (d < 26 * dpr) { ps.splice(i, 1); continue; }
        }
        const a = p.out ? Math.max(0, 1 - p.life / 1.4) : Math.min(1, p.life * 2.2);
        ctx.fillStyle = `hsla(${p.hue},95%,${p.out ? 82 : 74}%,${a})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      }
      raf = requestAnimationFrame(loop);
    };
    ctx.fillStyle = "#06040e"; ctx.fillRect(0, 0, w, h);
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [burst, paused]);
  return <canvas ref={ref} className="k-cp-canvas" aria-hidden="true" />;
}
