import { useMemo, useState, type CSSProperties } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowDown, ArrowDownRight, ArrowUp, ArrowUpRight, Sparkles, Trophy } from "lucide-react";
import { Money } from "@/components/kallan/money";
import { formatPercent } from "@/lib/format";
import { incomeSources } from "../health";
import { monthKeyOf, monthSummary, prevMonth, relativeChange, type MonthKey } from "../calculations";
import type { FinanceData } from "../types";

type Range = "3m" | "6m" | "12m" | "ano";
const RANGES: { key: Range; label: string }[] = [
  { key: "3m", label: "3 meses" },
  { key: "6m", label: "6 meses" },
  { key: "12m", label: "12 meses" },
  { key: "ano", label: "Este ano" },
];

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const monthLong = (k: MonthKey) => new Date(k.year, k.month, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

/** Cash flow: tap a month to see what came in, what went out and where it went. */
export function FlowTab({ data }: { data: FinanceData }) {
  const now = useMemo(() => new Date(), []);
  const [range, setRange] = useState<Range>("6m");
  const [sel, setSel] = useState<number | null>(null); // index in `months`; null = whole period

  const keys = useMemo(() => {
    const ref = monthKeyOf(now);
    const n = range === "3m" ? 3 : range === "6m" ? 6 : range === "12m" ? 12 : ref.month + 1;
    const out: MonthKey[] = [];
    let k = ref;
    for (let i = 0; i < n; i++) { out.unshift(k); k = prevMonth(k); }
    return out;
  }, [range, now]);

  const months = useMemo(
    () => keys.map((k) => ({ k, ...monthSummary(data.transactions, k), label: new Date(k.year, k.month, 1).toLocaleDateString("pt-BR", { month: "short" }).replace(".", "") })),
    [keys, data.transactions],
  );
  const max = Math.max(1, ...months.flatMap((m) => [m.income, m.expenses]));
  const active = sel !== null && sel < months.length ? sel : null;
  const scope = active !== null ? [months[active]!] : months;
  const income = scope.reduce((s, m) => s + m.income, 0);
  const expenses = scope.reduce((s, m) => s + m.expenses, 0);
  const result = income - expenses;
  const saved = income > 0 ? result / income : null;

  // Comparison: the selected month against the one before it (all months in the data, not only the visible ones).
  const prevExpenses = active !== null ? monthSummary(data.transactions, prevMonth(months[active]!.k)).expenses : null;
  const change = active !== null && prevExpenses !== null ? relativeChange(months[active]!.expenses, prevExpenses) : null;

  const withData = months.filter((m) => m.income > 0 || m.expenses > 0);
  const best = withData.length > 1 ? withData.reduce((a, b) => (b.result > a.result ? b : a)) : null;
  const avgExpenses = withData.length ? withData.reduce((s, m) => s + m.expenses, 0) / withData.length : 0;

  const scopeKeys = active !== null ? [months[active]!.k] : keys;
  // "Para onde foi" lives in Gastos > Categorias. Here the new information is the other side: where the money came from.
  const sources = useMemo(() => incomeSources(data.transactions, scopeKeys), [active, keys, data]); // eslint-disable-line react-hooks/exhaustive-deps
  const topSource = sources[0]?.total || 1;

  const first = scopeKeys[0]!;
  const last = scopeKeys[scopeKeys.length - 1]!;
  const from = iso(first.year, first.month, 1);
  const until = iso(last.year, last.month, new Date(last.year, last.month + 1, 0).getDate());
  const title = active !== null ? monthLong(months[active]!.k) : range === "ano" ? `Ano de ${now.getFullYear()}` : `Últimos ${keys.length} meses`;
  const empty = !withData.length;

  return (
    <>
      <div className="k-fx-hero">
        <div className="k-fx-chips" role="tablist" aria-label="Período">
          {RANGES.map((r) => (
            <button key={r.key} type="button" role="tab" aria-selected={range === r.key} className={range === r.key ? "on" : ""} onClick={() => { setRange(r.key); setSel(null); }}>
              {r.label}
            </button>
          ))}
        </div>
        <small className="k-fx-title">{title}</small>
        <div key={`${range}-${active}`} className={`k-fx-big ${result >= 0 ? "up" : "down"}`}>
          <span>{result >= 0 ? "Sobrou" : "Faltou"}</span>
          <Money value={Math.abs(result)} count />
        </div>
        {change !== null && (
          <b className={`k-fx-delta ${change <= 0 ? "up" : "down"}`}>
            {change <= 0 ? <ArrowDownRight /> : <ArrowUpRight />}
            {formatPercent(Math.abs(change))} {change <= 0 ? "menos" : "mais"} gastos que no mês anterior
          </b>
        )}
        {active !== null && (
          <button type="button" className="k-pill-btn" onClick={() => setSel(null)}>Ver o período todo</button>
        )}
      </div>

      {empty ? (
        <p className="k-sp-empty">Ainda não há movimentações neste período. Conecte uma instituição ou registre um gasto para ver seu fluxo de caixa.</p>
      ) : (
        <div className="k-fx-chart" style={{ gridTemplateColumns: `repeat(${months.length}, minmax(0, 1fr))` }} role="group" aria-label="Entradas e saídas por mês. Toque em um mês para ver os detalhes.">
          {months.map((m, i) => {
            const on = active === i;
            return (
              <button key={`${m.k.year}-${m.k.month}`} type="button" aria-pressed={on} aria-label={`${monthLong(m.k)}: entrou ${Math.round(m.income)} reais, saiu ${Math.round(m.expenses)} reais`} className={`k-fx-col${on ? " on" : ""}${active !== null && !on ? " dim" : ""}`} onClick={() => setSel(on ? null : i)}>
                <span className="k-fx-pair">
                  <i className="in" style={{ height: `${Math.max(4, (m.income / max) * 100)}%`, "--d": `${i * 40}ms` } as CSSProperties} />
                  <i className="out" style={{ height: `${Math.max(4, (m.expenses / max) * 100)}%`, "--d": `${i * 40 + 60}ms` } as CSSProperties} />
                </span>
                <em>{m.label}</em>
              </button>
            );
          })}
        </div>
      )}
      <div className="k-bars-legend"><span><i className="in" /> Entrou</span><span><i className="out" /> Saiu</span></div>

      <div className="k-fx-stats">
        <div className="in"><span><ArrowDown /></span><div><small>Entrou</small><Money value={income} /></div></div>
        <div className="out"><span><ArrowUp /></span><div><small>Saiu</small><Money value={expenses} /></div></div>
        <div className="sv">
          <svg viewBox="0 0 36 36" aria-hidden="true">
            <circle cx="18" cy="18" r="15" fill="none" strokeWidth="4" className="trk" />
            <circle cx="18" cy="18" r="15" fill="none" strokeWidth="4" strokeLinecap="round" className="arc" strokeDasharray={`${Math.max(0, Math.min(1, saved ?? 0)) * 94.2} 94.2`} transform="rotate(-90 18 18)" />
          </svg>
          <div><small>Guardou</small><b>{saved === null ? "—" : saved < 0 ? "0%" : `${Math.round(saved * 100)}%`}</b><em>do que entrou</em></div>
        </div>
      </div>

      {!empty && active === null && (
        <div className="k-fx-tips">
          {best && (
            <div><Trophy /><span><small>Melhor mês</small><b>{best.label} · sobrou <Money value={best.result} /></b></span></div>
          )}
          <div><Sparkles /><span><small>Gasto médio por mês</small><b><Money value={avgExpenses} /></b></span></div>
        </div>
      )}

      {sources.length > 0 ? (
        <>
          <div className="k-sp-sec"><h2>De onde veio{active !== null ? ` em ${months[active]!.label}` : ""}</h2><Link to={"/movimentacoes" as never} search={{ tab: "categorias" } as never}>Ver gastos por categoria</Link></div>
          <div className="k-fx-cats">
            {sources.map((c, i) => (
              <div key={c.key} className="k-fx-cat">
                <span className="k-fx-in-ic"><ArrowDown /></span>
                <span className="k-fx-cat-main">
                  <span className="k-fx-cat-top"><b>{c.label}</b><Money value={c.total} /></span>
                  <span className="k-fx-meter"><i style={{ width: `${Math.max(4, (c.total / topSource) * 100)}%`, background: "#34d399", "--d": `${i * 60}ms` } as CSSProperties} /></span>
                  <small>{(c.share * 100).toFixed(1).replace(".", ",")}% do que entrou · {c.count} {c.count === 1 ? "entrada" : "entradas"}</small>
                </span>
              </div>
            ))}
          </div>
        </>
      ) : (
        !empty && <p className="k-sp-empty">Sem entradas neste período.</p>
      )}
    </>
  );
}
