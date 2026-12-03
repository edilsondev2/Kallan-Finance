import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpRight, ArrowDownRight, CreditCard, Landmark, TrendingUp } from "lucide-react";
import { Page, PageHeader } from "@/components/kallan/page";
import { DemoBadge } from "@/components/kallan/badges";
import { Money } from "@/components/kallan/money";
import { InstitutionAvatar } from "@/components/kallan/institution-avatar";
import { CategoryIcon } from "@/components/kallan/category-icon";
import { formatPercent, toNumber } from "@/lib/format";
import { useFinanceData } from "../queries";
import { cashVariation, categoryBreakdown, financialPosition, monthKeyOf, monthSummary, prevMonth, type MonthKey } from "../calculations";
import type { FinanceData } from "../types";
import { SeriesLine } from "./charts";
import { WalletPage } from "./wallet";

type Tab = "patrimonio" | "investimentos" | "fluxo" | "contas";
const TABS: { key: Tab; label: string }[] = [
  { key: "patrimonio", label: "Patrimônio" },
  { key: "investimentos", label: "Investimentos" },
  { key: "fluxo", label: "Fluxo de caixa" },
  { key: "contas", label: "Contas" },
];

export function NetWorthPage() {
  const { data, mode } = useFinanceData();
  const [tab, setTab] = useState<Tab>("patrimonio");
  if (!data) return null;
  return (
    <Page>
      <PageHeader title="Patrimônio" eyebrow="O que você tem, em um só lugar" />
      {mode === "demo" && <div className="mb-4"><DemoBadge /></div>}
      <div className="k-sp-tabs" role="tablist" aria-label="Seções do patrimônio">
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={tab === t.key ? "on" : ""} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>
      <div key={tab} className="k-sp-body">
        {tab === "patrimonio" && <WorthTab data={data} />}
        {tab === "investimentos" && <InvestTab data={data} />}
        {tab === "fluxo" && <FlowTab data={data} />}
        {tab === "contas" && <WalletPage embedded />}
      </div>
    </Page>
  );
}

/** Total cash per day for the last `days` days, from stored balance snapshots (null when there is no history). */
function cashSeries(data: FinanceData, days: number, now: Date): number[] | null {
  const byAccount = new Map<string, { t: number; v: number }[]>();
  for (const s of data.snapshots) {
    const list = byAccount.get(s.account_id) ?? [];
    list.push({ t: new Date(s.captured_at).getTime(), v: toNumber(s.balance) });
    byAccount.set(s.account_id, list);
  }
  if (!byAccount.size) return null;
  for (const list of byAccount.values()) list.sort((a, b) => a.t - b.t);
  const out: number[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i, 23, 59, 59).getTime();
    let total = 0;
    let any = false;
    for (const list of byAccount.values()) {
      let v: number | null = null;
      for (const p of list) { if (p.t <= end) v = p.v; else break; }
      if (v !== null) { total += v; any = true; }
    }
    out.push(any ? total : 0);
  }
  const first = out.findIndex((v, i) => v !== 0 || i === out.length - 1);
  const trimmed = out.slice(Math.max(0, first));
  return trimmed.length >= 2 ? trimmed : null;
}

function WorthTab({ data }: { data: FinanceData }) {
  const now = useMemo(() => new Date(), []);
  const p = financialPosition(data.accounts, data.investments, data.invoices, data.cards);
  const variation = cashVariation(data.snapshots, data.accounts, 30, now);
  const series = useMemo(() => cashSeries(data, 30, now), [data, now]);
  const ratio = variation && variation.previous !== 0 ? variation.change / Math.abs(variation.previous) : null;
  const up = (variation?.change ?? 0) >= 0;
  const rows = [
    { name: "Em contas", value: p.availableCash, icon: <Landmark />, tint: "teal" },
    { name: "Investimentos", value: p.investmentsTotal, icon: <TrendingUp />, tint: "violet" },
    { name: "Faturas de cartão em aberto", value: -p.obligations, icon: <CreditCard />, tint: "rose" },
  ].filter((r) => r.value !== 0);
  const base = rows.reduce((s, r) => s + Math.abs(r.value), 0) || 1;
  const assetsBase = p.availableCash + p.investmentsTotal;
  const parts = [
    { key: "teal", value: Math.max(0, p.availableCash) },
    { key: "violet", value: Math.max(0, p.investmentsTotal) },
  ].filter((x) => x.value > 0);
  return (
    <>
      <div className="k-nw-top">
        <Money value={p.netWorth} count className="k-nw-big" />
        {variation && (
          <div className="k-nw-var">
            <span>{up ? "+" : "−"}<Money value={Math.abs(variation.change)} /></span>
            {ratio !== null && <b className={up ? "up" : "down"}>{up ? <ArrowUpRight /> : <ArrowDownRight />}{formatPercent(Math.abs(ratio))}</b>}
            <em>saldo em contas, últimos 30 dias</em>
          </div>
        )}
      </div>
      {series ? <SeriesLine values={series} /> : <p className="k-sp-empty">O gráfico aparece quando houver pelo menos dois dias de saldo registrado.</p>}
      {rows.length > 0 && (
        <div className="k-nw-kpis">
          <div className="teal"><small>Em contas</small><Money value={p.availableCash} /></div>
          <div className="violet"><small>Investido</small><Money value={p.investmentsTotal} /></div>
          <div className="rose"><small>Faturas</small><Money value={p.obligations} /></div>
        </div>
      )}
      {parts.length > 0 && assetsBase > 0 && (
        <>
          <div className="k-nw-mix" role="img" aria-label={`Composição dos seus bens: ${parts.map((x) => `${x.key === "teal" ? "contas" : "investimentos"} ${Math.round((x.value / assetsBase) * 100)}%`).join(", ")}`}>
            {parts.map((x) => <i key={x.key} className={x.key} style={{ width: `${(x.value / assetsBase) * 100}%` }} />)}
          </div>
          <div className="k-nw-mixleg"><span><i className="teal" /> Contas</span><span><i className="violet" /> Investimentos</span></div>
        </>
      )}
      <p className="k-nw-note">Patrimônio = saldo em contas + investimentos − faturas de cartão em aberto. O gráfico mostra só o saldo em contas, que é o que tem histórico.</p>
      <div className="k-nw-list">
        {rows.map((r) => (
          <div key={r.name} className="k-nw-row">
            <span className={`k-nw-ic ${r.tint}`}>{r.icon}</span>
            <span className="k-nw-name"><b>{r.name}</b><small>{Math.round((Math.abs(r.value) / base) * 100)}%</small></span>
            <Money value={r.value} tone={r.value < 0 ? "negative" : "neutral"} className="k-nw-v" />
          </div>
        ))}
        {!rows.length && <p className="k-sp-empty">Conecte uma instituição ou registre uma conta para ver seu patrimônio.</p>}
      </div>
    </>
  );
}

const KIND_LABEL: Record<string, string> = { renda_fixa: "Renda fixa", acoes: "Ações", etf: "ETF", fundos: "Fundos", coe: "COE", titulos: "Títulos", outro: "Outro" };

function InvestTab({ data }: { data: FinanceData }) {
  const total = data.investments.reduce((s, i) => s + toNumber(i.amount), 0);
  const list = [...data.investments].sort((a, b) => toNumber(b.amount) - toNumber(a.amount));
  return (
    <>
      <div className="k-nw-top">
        <Money value={total} count className="k-nw-big" />
        <div className="k-nw-var"><em>{list.length} {list.length === 1 ? "investimento" : "investimentos"}</em></div>
      </div>
      <div className="k-nw-list">
        {list.map((i) => (
          <div key={i.id} className="k-nw-row">
            <InstitutionAvatar name={i.institution_name ?? i.name} size={44} />
            <span className="k-nw-name"><b>{i.name}</b><small>{KIND_LABEL[i.kind] ?? "Investimento"}{i.institution_name ? ` · ${i.institution_name}` : ""}</small></span>
            <span className="k-nw-right"><Money value={i.amount} className="k-nw-v" /><small>{total > 0 ? `${Math.round((toNumber(i.amount) / total) * 100)}%` : ""}</small></span>
          </div>
        ))}
        {!list.length && <p className="k-sp-empty">Nenhum investimento ainda. Conecte uma instituição com investimentos ou registre um manualmente na aba Contas.</p>}
      </div>
    </>
  );
}

function FlowTab({ data }: { data: FinanceData }) {
  const [period, setPeriod] = useState<"ano" | "6m">("ano");
  const now = useMemo(() => new Date(), []);
  const keys = useMemo(() => {
    const ref = monthKeyOf(now);
    const n = period === "ano" ? ref.month + 1 : 6;
    const out: MonthKey[] = [];
    let k = ref;
    for (let i = 0; i < n; i++) { out.unshift(k); k = prevMonth(k); }
    return out;
  }, [period, now]);
  const months = useMemo(() => keys.map((k) => ({ k, ...monthSummary(data.transactions, k), label: new Date(k.year, k.month, 1).toLocaleDateString("pt-BR", { month: "short" }).replace(".", "") })), [keys, data.transactions]);
  const income = months.reduce((s, m) => s + m.income, 0);
  const expenses = months.reduce((s, m) => s + m.expenses, 0);
  const result = income - expenses;
  const max = Math.max(1, ...months.flatMap((m) => [m.income, m.expenses]));
  const cats = useMemo(() => {
    const acc = new Map<string, { name: string; icon: string; color: string; total: number }>();
    for (const k of keys) {
      for (const c of categoryBreakdown(data.transactions, data.categories, k)) {
        const key = c.categoryId ?? "none";
        const cur = acc.get(key) ?? { name: c.name, icon: c.icon, color: c.color, total: 0 };
        cur.total += c.total;
        acc.set(key, cur);
      }
    }
    const all = [...acc.values()].sort((a, b) => b.total - a.total);
    const sum = all.reduce((s, c) => s + c.total, 0) || 1;
    return all.slice(0, 6).map((c) => ({ ...c, share: c.total / sum }));
  }, [keys, data]);
  return (
    <>
      <div className="k-nw-top">
        <Money value={Math.abs(result)} count className="k-nw-big" />
        <div className="k-nw-var">
          <b className={result >= 0 ? "up" : "down"}>{result >= 0 ? "Sobrou" : "Faltou"}</b>
          <button type="button" className="k-pill-btn" onClick={() => setPeriod(period === "ano" ? "6m" : "ano")}>{period === "ano" ? "Este ano" : "Últimos 6 meses"} ⇄</button>
        </div>
      </div>
      <div className="k-bars k-bars-flow" role="img" aria-label="Entradas e saídas por mês" style={{ gridTemplateColumns: `repeat(${Math.max(1, months.length)}, 1fr)` }}>
        {months.map((m) => (
          <div key={`${m.k.year}-${m.k.month}`} className="k-bars-col">
            <div className="k-bars-pair">
              <i className="in" style={{ height: `${Math.max(3, (m.income / max) * 100)}%` }} />
              <i className="out" style={{ height: `${Math.max(3, (m.expenses / max) * 100)}%` }} />
            </div>
            <span>{m.label}</span>
          </div>
        ))}
      </div>
      <div className="k-bars-legend"><span><i className="in" /> Entrou</span><span><i className="out" /> Saiu</span></div>
      <div className="k-flow-cards">
        <div className="in"><span><ArrowDown /></span><div><small>Entrou</small><Money value={income} /></div></div>
        <div className="out"><span><ArrowUp /></span><div><small>Saiu</small><Money value={expenses} /></div></div>
      </div>
      {cats.length > 0 && (
        <>
          <div className="k-sp-sec"><h2>Para onde foi</h2></div>
          <div className="k-nw-list">
            {cats.map((c) => (
              <div key={c.name} className="k-nw-row">
                <CategoryIcon icon={c.icon} color={c.color} className="size-11 rounded-2xl" />
                <span className="k-nw-name"><b>{c.name}</b></span>
                <Money value={c.total} className="k-nw-v" />
                <span className="k-nw-pct">{(c.share * 100).toFixed(1).replace(".", ",")}%</span>
              </div>
            ))}
          </div>
        </>
      )}
      {!cats.length && <p className="k-sp-empty">Sem saídas no período.</p>}
    </>
  );
}

