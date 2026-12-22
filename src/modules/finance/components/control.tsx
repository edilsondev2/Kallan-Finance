import { useMemo } from "react";
import { AlertTriangle, CalendarClock, CheckCircle2, Info, TrendingDown, TrendingUp } from "lucide-react";
import { Money } from "@/components/kallan/money";
import { formatBRL, formatDate, formatPercent } from "@/lib/format";
import { useHideValues } from "@/modules/settings/queries";
import { useBudgets } from "../budgets";
import { buildPulse, type Pulse } from "../pulse";
import type { FinanceData } from "../types";

/** Controle: how much can I spend today, the month's pace against last month, what is coming and what needs attention. */
export function ControlTab({ data, onOpenCards }: { data: FinanceData; onOpenCards: () => void }) {
  const budgets = useBudgets();
  const limits = budgets.data?.byCategory;
  const p = useMemo(() => buildPulse(data, limits ?? {}), [data, limits]);
  const [hide] = useHideValues();
  const brl = (n: number) => (hide ? "R$ ••••" : formatBRL(n));
  return (
    <div className="k-ctl">
      <Hero p={p} brl={brl} />
      {p.status !== "nodata" && <Pace p={p} />}
      {p.upcoming.length > 0 && (
        <section className="k-ctl-card" aria-label="Próximos vencimentos">
          <div className="k-ctl-h"><h2><CalendarClock /> Próximos vencimentos</h2><button type="button" onClick={onOpenCards}>Ver cartões</button></div>
          <ul className="k-ctl-list">
            {p.upcoming.map((u) => (
              <li key={u.id}>
                <span><b>{u.label}</b><small className={u.overdue ? "bad" : ""}>{u.overdue ? "Vencida em " : "Vence em "}{formatDate(u.date, { day: "2-digit", month: "short" })}</small></span>
                <Money value={u.amount} className="font-semibold" />
              </li>
            ))}
          </ul>
        </section>
      )}
      {p.alerts.length > 0 && (
        <section className="k-ctl-card" aria-label="Atenção">
          <div className="k-ctl-h"><h2>O que merece sua atenção</h2></div>
          <ul className="k-ctl-alerts">
            {p.alerts.map((a) => (
              <li key={a.id} className={a.tone}>
                <i>{a.tone === "attention" ? <AlertTriangle /> : a.tone === "positive" ? <CheckCircle2 /> : <Info />}</i>
                <span><b>{a.title}</b><small>{a.text}</small></span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Hero({ p, brl }: { p: Pulse; brl: (n: number) => string }) {
  if (p.status === "nodata") {
    return (
      <section className="k-ctl-hero nodata">
        <small>Quanto posso gastar por dia</small>
        <b>Ainda sem dados</b>
        <p>Conecte uma conta ou registre suas entradas e gastos. Com isso eu calculo, todo dia, quanto você pode gastar sem estourar o mês.</p>
      </section>
    );
  }
  const title = p.status === "over" ? "Orçamento do mês esgotado" : p.status === "tight" ? "Ritmo pede cuidado" : "Hoje você pode gastar";
  const budget = Math.max(1, p.expectedIncome - p.goalReserve - p.committed);
  const used = Math.min(1, p.spent / budget);
  return (
    <section className={`k-ctl-hero ${p.status}`} aria-label="Quanto posso gastar hoje">
      <small>{title}</small>
      {p.status === "over" ? <Money value={Math.abs(p.remaining)} className="k-ctl-big" /> : <Money value={p.perDay} className="k-ctl-big" />}
      <p>
        {p.status === "over"
          ? "acima do que você costuma receber, contando metas e contas fixas. Segure os gastos variáveis até entrar dinheiro."
          : `por dia, até o fim do mês (${p.daysLeft} ${p.daysLeft === 1 ? "dia" : "dias"}). Sobram ${brl(p.remaining)} no mês.`}
      </p>
      {p.status === "tight" && p.usualPerDay !== null && <p className="warn">Seu gasto habitual é de {brl(p.usualPerDay)} por dia, acima do que cabe agora.</p>}
      <div className="k-ctl-meter" role="img" aria-label={`${Math.round(used * 100)}% do orçamento do mês usado`}><i style={{ width: `${Math.max(2, used * 100)}%` }} /></div>
      <div className="k-ctl-meter-t"><span>Gasto {brl(p.spent)}</span><span>de {brl(budget)}</span></div>
      <details className="k-ctl-how">
        <summary>Como calculamos</summary>
        <ul>
          <li><span>Renda esperada (média dos últimos meses)</span><b>{brl(p.expectedIncome)}</b></li>
          {p.goalReserve > 0 && <li><span>− Reserva mensal para suas metas</span><b>{brl(p.goalReserve)}</b></li>}
          {p.committed > 0 && <li><span>− Contas fixas que ainda não vieram</span><b>{brl(p.committed)}</b></li>}
          <li><span>− Já gasto neste mês</span><b>{brl(p.spent)}</b></li>
          <li className="t"><span>= Sobra para o resto do mês</span><b>{brl(p.remaining)}</b></li>
        </ul>
        <small>É uma estimativa com base no seu histórico. Compra no cartão conta no dia da compra; pagar a fatura não conta de novo.</small>
      </details>
    </section>
  );
}

function Pace({ p }: { p: Pulse }) {
  const W = 320, H = 110, padB = 4;
  const max = Math.max(1, ...p.cur, ...p.prev);
  const x = (i: number, n: number) => (n <= 1 ? 0 : (i / (n - 1)) * W);
  const y = (v: number) => H - padB - (v / max) * (H - padB - 6);
  const path = (arr: number[], total: number) => arr.map((v, i) => `${i ? "L" : "M"}${x(i, total).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const curPath = path(p.cur, p.daysInMonth);
  const lastX = x(Math.max(0, p.cur.length - 1), p.daysInMonth);
  const lastY = y(p.cur[p.cur.length - 1] ?? 0);
  const delta = p.paceVsPrev;
  return (
    <section className="k-ctl-card" aria-label="Ritmo do mês">
      <div className="k-ctl-h"><h2>Ritmo do mês</h2>
        {delta !== null && <span className={`k-ctl-pill ${delta > 0.05 ? "up" : delta < -0.05 ? "down" : ""}`}>{delta > 0.05 ? <TrendingUp /> : <TrendingDown />}{delta > 0.05 ? "+" : delta < -0.05 ? "−" : ""}{formatPercent(Math.abs(delta))} vs. mês passado</span>}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="k-ctl-chart" role="img" aria-label="Gasto acumulado neste mês comparado ao mês passado">
        <defs><linearGradient id="k-ctl-g" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--primary)" stopOpacity="0.35" /><stop offset="1" stopColor="var(--primary)" stopOpacity="0" /></linearGradient></defs>
        {p.prev.length > 1 && <path d={path(p.prev.slice(0, p.daysInMonth), p.daysInMonth)} className="prev" fill="none" />}
        <path d={`${curPath} L${lastX.toFixed(1)} ${H} L0 ${H} Z`} fill="url(#k-ctl-g)" />
        <path d={curPath} className="cur" fill="none" />
        <circle cx={lastX} cy={lastY} r="4" className="dot" />
      </svg>
      <div className="k-ctl-legend"><span><i className="a" /> Este mês</span><span><i className="b" /> Mês passado</span></div>
    </section>
  );
}
