import { useId, useMemo } from "react";
import { countsAsFlow } from "../calculations";
import { parseLocalDate, toNumber } from "@/lib/format";
import type { Transaction } from "../types";

/** Cumulative expenses by day of a month (index 0 = day 1). Only days up to `upTo` are filled when given. */
export function cumulativeExpenses(transactions: Transaction[], year: number, month: number, upTo?: number): number[] {
  const days = new Date(year, month + 1, 0).getDate();
  const perDay = new Array<number>(days).fill(0);
  for (const tx of transactions) {
    if (tx.direction !== "out" || !countsAsFlow(tx)) continue;
    const d = parseLocalDate(tx.occurred_on);
    if (d.getFullYear() !== year || d.getMonth() !== month) continue;
    perDay[d.getDate() - 1] = (perDay[d.getDate() - 1] ?? 0) + toNumber(tx.amount);
  }
  const out: number[] = [];
  let acc = 0;
  const last = upTo === undefined ? days : Math.min(days, upTo);
  for (let i = 0; i < last; i++) {
    acc += perDay[i] ?? 0;
    out.push(Math.round(acc * 100) / 100);
  }
  return out;
}

const W = 340;
const H = 150;
const PAD_X = 6;
const PAD_Y = 14;

function pathOf(values: number[], max: number, days: number): string {
  if (!values.length) return "";
  return values
    .map((v, i) => {
      const x = PAD_X + (i / Math.max(1, days - 1)) * (W - PAD_X * 2);
      const y = H - PAD_Y - (v / max) * (H - PAD_Y * 2);
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

/** This month's cumulative spending (solid) against the previous month (dashed). */
export function SpendLine({ transactions, now }: { transactions: Transaction[]; now: Date }) {
  const gid = useId().replace(/:/g, "");
  const calc = useMemo(() => {
    const y = now.getFullYear();
    const m = now.getMonth();
    const days = new Date(y, m + 1, 0).getDate();
    const cur = cumulativeExpenses(transactions, y, m, now.getDate());
    const py = m === 0 ? y - 1 : y;
    const pm = m === 0 ? 11 : m - 1;
    const prevFull = cumulativeExpenses(transactions, py, pm);
    const prevSame = prevFull[Math.min(prevFull.length, now.getDate()) - 1] ?? 0;
    const max = Math.max(1, cur[cur.length - 1] ?? 0, prevFull[prevFull.length - 1] ?? 0);
    return { days, cur, prevFull, prevSame, max };
  }, [transactions, now]);
  const total = calc.cur[calc.cur.length - 1] ?? 0;
  const lastX = PAD_X + ((calc.cur.length - 1) / Math.max(1, calc.days - 1)) * (W - PAD_X * 2);
  const lastY = H - PAD_Y - (total / calc.max) * (H - PAD_Y * 2);
  return (
    <svg className="k-spl" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Gastos acumulados do mês comparados ao mês anterior">
      <defs>
        <linearGradient id={`g${gid}`} x1="0" x2="1">
          <stop offset="0" stopColor="#5eead4" />
          <stop offset="1" stopColor="#7c4dff" />
        </linearGradient>
      </defs>
      {[0, 0.5, 1].map((p) => (
        <line key={p} x1={PAD_X} x2={W - PAD_X} y1={H - PAD_Y - p * (H - PAD_Y * 2)} y2={H - PAD_Y - p * (H - PAD_Y * 2)} className="k-spl-grid" />
      ))}
      <path d={pathOf(calc.prevFull, calc.max, calc.days)} className="k-spl-prev" />
      <path d={pathOf(calc.cur, calc.max, calc.days)} className="k-spl-cur" stroke={`url(#g${gid})`} />
      {calc.cur.length > 0 && <circle cx={lastX} cy={lastY} r="5" className="k-spl-dot" />}
    </svg>
  );
}

/** Circular progress ring with an icon in the middle. `share` is 0..1. */
export function Ring({ share, color, children }: { share: number; color: string; children: React.ReactNode }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const len = Math.max(0, Math.min(1, share)) * c;
  return (
    <span className="k-ring">
      <svg viewBox="0 0 80 80" aria-hidden="true">
        <circle cx="40" cy="40" r={r} fill="none" stroke="var(--surface-3)" strokeWidth="5" />
        <circle cx="40" cy="40" r={r} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${len} ${c - len}`} transform="rotate(-90 40 40)" className="k-ring-arc" />
      </svg>
      <span className="k-ring-in">{children}</span>
    </span>
  );
}

/** Smooth-ish line for a numeric series (net worth / cash over time). Returns null when there are fewer than 2 points. */
export function SeriesLine({ values }: { values: number[] }) {
  const gid = useId().replace(/:/g, "");
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => {
    const x = PAD_X + (i / (values.length - 1)) * (W - PAD_X * 2);
    const y = H - PAD_Y - ((v - min) / span) * (H - PAD_Y * 2);
    return [x, y] as const;
  });
  const d = pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const last = pts[pts.length - 1] as readonly [number, number];
  return (
    <svg className="k-spl tall" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Evolução do saldo em contas">
      <defs>
        <linearGradient id={`a${gid}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#7c4dff" stopOpacity="0.35" />
          <stop offset="1" stopColor="#7c4dff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d} L${last[0]},${H} L${pts[0]?.[0] ?? 0},${H} Z`} fill={`url(#a${gid})`} />
      <path d={d} className="k-spl-cur" stroke="#b79cff" />
      <circle cx={last[0]} cy={last[1]} r="5" className="k-spl-dot" />
    </svg>
  );
}

/** Spending so far this month and in the same stretch (day 1..today) of the previous month. */
export function spentSoFar(transactions: Transaction[], now: Date): { current: number; previousSame: number; days: number } {
  const y = now.getFullYear();
  const m = now.getMonth();
  const cur = cumulativeExpenses(transactions, y, m, now.getDate());
  const py = m === 0 ? y - 1 : y;
  const pm = m === 0 ? 11 : m - 1;
  const prev = cumulativeExpenses(transactions, py, pm, now.getDate());
  return { current: cur[cur.length - 1] ?? 0, previousSame: prev[prev.length - 1] ?? 0, days: new Date(y, m + 1, 0).getDate() };
}

/** How many months back (from `now`) the oldest spending record is, so the Home can offer every month the data covers. */
export function oldestSpendMonthsBack(transactions: Transaction[], now: Date): number {
  let oldest = 0;
  for (const t of transactions) {
    if (t.direction !== "out" || !countsAsFlow(t)) continue;
    const d = parseLocalDate(t.occurred_on);
    oldest = Math.max(oldest, (now.getFullYear() - d.getFullYear()) * 12 + (now.getMonth() - d.getMonth()));
  }
  return oldest;
}
