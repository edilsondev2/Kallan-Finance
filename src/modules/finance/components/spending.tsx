import { useMemo, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, ChevronLeft, ChevronRight, CreditCard, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Page, PageHeader } from "@/components/kallan/page";
import { DemoBadge } from "@/components/kallan/badges";
import { Money } from "@/components/kallan/money";
import { InstitutionAvatar } from "@/components/kallan/institution-avatar";
import { CategoryIcon, categoryColor } from "@/components/kallan/category-icon";
import { TxLogo } from "@/components/kallan/tx-logo";
import { formatDate, formatPercent, toNumber } from "@/lib/format";
import { useFinanceData } from "../queries";
import { categoryBreakdown, financialPosition, monthKeyOf, monthlySeries, monthSummary, prevMonth, relativeChange, type CategorySlice, type MonthKey } from "../calculations";
import type { FinanceData, Transaction } from "../types";
import { FinanceEditor } from "./editor";
import { Transactions, type TransactionFilters } from "./transactions";

export type SpendingTab = "categorias" | "cartoes" | "estatisticas" | "extrato";
export type SpendingSearch = TransactionFilters & { tab?: SpendingTab | undefined };

const TABS: { key: SpendingTab; label: string }[] = [
  { key: "categorias", label: "Categorias" },
  { key: "cartoes", label: "Cartões" },
  { key: "estatisticas", label: "Estatísticas" },
  { key: "extrato", label: "Extrato" },
];

const monthName = (k: MonthKey) => new Date(k.year, k.month, 1).toLocaleDateString("pt-BR", { month: "long", year: k.year === new Date().getFullYear() ? undefined : "numeric" });
const sameMonth = (a: MonthKey, b: MonthKey) => a.year === b.year && a.month === b.month;
const nextMonth = (k: MonthKey): MonthKey => (k.month === 11 ? { year: k.year + 1, month: 0 } : { year: k.year, month: k.month + 1 });

/** Spending area: Categories, Cards, Statistics and the full statement, in one place. */
export function Spending({ filters, onFilter }: { filters: SpendingSearch; onFilter: (patch: SpendingSearch) => void }) {
  const { data, mode } = useFinanceData();
  const tab: SpendingTab = filters.tab ?? "categorias";
  if (!data) return null;
  const setTab = (t: SpendingTab) => onFilter({ tab: t });
  return (
    <Page>
      <PageHeader
        title="Gastos"
        eyebrow="Para onde seu dinheiro vai"
        actions={
          <FinanceEditor entity="transaction">
            <Button><Plus /> Novo registro</Button>
          </FinanceEditor>
        }
      />
      {mode === "demo" && <div className="mb-4"><DemoBadge /></div>}
      <div className="k-sp-tabs" role="tablist" aria-label="Seções de gastos">
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={tab === t.key ? "on" : ""} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>
      <div key={tab} className="k-sp-body">
        {tab === "categorias" && <CategoriesTab data={data} onOpenCategory={(id) => onFilter({ tab: "extrato", category: id ?? "none", type: "expense" })} />}
        {tab === "cartoes" && <CardsTab data={data} onAll={() => setTab("extrato")} />}
        {tab === "estatisticas" && <StatsTab data={data} />}
        {tab === "extrato" && <Transactions filters={filters} onFilter={onFilter} embedded />}
      </div>
    </Page>
  );
}

/* ---------- Categorias: rosca grande + lista ---------- */

const R = 120;
const STROKE = 46;
const GAP = 3;

function Donut({ slices, children }: { slices: CategorySlice[]; children: ReactNode }) {
  const C = 2 * Math.PI * R;
  let acc = 0;
  return (
    <div className="k-donut">
      <svg viewBox="0 0 300 300" role="img" aria-label="Gastos por categoria no mês">
        <circle cx="150" cy="150" r={R} fill="none" stroke="var(--surface-2)" strokeWidth={STROKE} />
        {slices.map((s) => {
          const len = Math.max(0, s.share * C - GAP);
          const el = (
            <circle
              key={s.categoryId ?? "none"}
              cx="150"
              cy="150"
              r={R}
              fill="none"
              stroke={categoryColor(s.color)}
              strokeWidth={STROKE}
              strokeLinecap="round"
              strokeDasharray={`${len} ${C - len}`}
              strokeDashoffset={-acc * C}
              transform="rotate(-90 150 150)"
              className="k-donut-seg"
            />
          );
          acc += s.share;
          return el;
        })}
      </svg>
      <div className="k-donut-in">{children}</div>
    </div>
  );
}

function CategoriesTab({ data, onOpenCategory }: { data: FinanceData; onOpenCategory: (id: string | null) => void }) {
  const now = useMemo(() => monthKeyOf(new Date()), []);
  const [month, setMonth] = useState<MonthKey>(now);
  const slices = useMemo(() => categoryBreakdown(data.transactions, data.categories, month), [data, month]);
  const total = slices.reduce((s, c) => s + c.total, 0);
  const prev = useMemo(() => monthSummary(data.transactions, prevMonth(month)).expenses, [data, month]);
  const change = relativeChange(total, prev);
  return (
    <>
      <Donut slices={slices}>
        <div className="k-donut-month">
          <button type="button" aria-label="Mês anterior" onClick={() => setMonth(prevMonth(month))}><ChevronLeft /></button>
          <span>{monthName(month)}</span>
          <button type="button" aria-label="Próximo mês" disabled={sameMonth(month, now)} onClick={() => setMonth(nextMonth(month))}><ChevronRight /></button>
        </div>
        <Money value={total} className="k-donut-total" />
        <small>
          {change === null ? "gastos do mês" : `${change >= 0 ? "+" : "−"}${formatPercent(Math.abs(change))} vs. mês anterior`}
        </small>
      </Donut>

      {slices.length ? (
        <div className="k-cat-list">
          <div className="k-cat-head"><span>Categorias</span><span>Gasto</span><span>% do mês</span></div>
          {slices.map((c) => (
            <button key={c.categoryId ?? "none"} type="button" className="k-cat-row" onClick={() => onOpenCategory(c.categoryId)}>
              <CategoryIcon icon={c.icon} color={c.color} className="size-11 rounded-2xl" />
              <span className="k-cat-name"><b>{c.name}</b><small>{c.count} {c.count === 1 ? "movimentação" : "movimentações"}</small></span>
              <Money value={c.total} className="k-cat-v" />
              <span className="k-cat-p" style={{ color: categoryColor(c.color) }}>{Math.round(c.share * 100)}%</span>
              <ChevronRight className="k-cat-go" />
            </button>
          ))}
        </div>
      ) : (
        <p className="k-sp-empty">Sem gastos em {monthName(month)}. Quando houver saídas, elas aparecem aqui por categoria.</p>
      )}
    </>
  );
}

/* ---------- Cartões: carteira + transações recentes ---------- */

const CARD_TINTS = ["linear-gradient(135deg,#2dd4bf,#0f766e)", "linear-gradient(135deg,#a78bfa,#6d28d9)", "linear-gradient(135deg,#60a5fa,#1d4ed8)"];

function RecentRow({ tx }: { tx: Transaction }) {
  const cat = tx.type === "transfer" ? "Transferência" : tx.direction === "in" ? "Entrada" : "Saída";
  return (
    <div className="k-rec-row">
      <TxLogo
        tx={tx}
        fallback={<span className="k-rec-ic">{tx.type === "transfer" ? <ArrowLeftRight /> : tx.direction === "in" ? <ArrowDownLeft /> : <ArrowUpRight />}</span>}
      />
      <span className="k-rec-t"><b>{tx.description}</b><small>{cat}</small></span>
      <span className="k-rec-v">
        <Money value={tx.amount} tone={tx.direction === "in" && tx.type !== "transfer" ? "positive" : "neutral"} />
        <small>{formatDate(tx.occurred_on, { day: "2-digit", month: "short" })}</small>
      </span>
    </div>
  );
}

function CardsTab({ data, onAll }: { data: FinanceData; onAll: () => void }) {
  const p = financialPosition(data.accounts, data.investments, data.invoices, data.cards);
  const cards = data.cards.slice(0, 3);
  const recent = [...data.transactions].sort((a, b) => (a.occurred_on < b.occurred_on ? 1 : -1)).slice(0, 6);
  return (
    <>
      <Link to="/carteira" className="k-wallet" aria-label="Ver cartões e faturas">
        <div className="k-wallet-cards" aria-hidden="true">
          {cards.map((c, i) => (
            <span key={c.id} className="k-wallet-card" style={{ background: CARD_TINTS[i % CARD_TINTS.length], transform: `translateY(${i * -14}px) scale(${1 - i * 0.04})`, zIndex: 3 - i }}>
              <InstitutionAvatar name={c.institution_name ?? c.name} size={26} />
              <em>{c.institution_name ?? c.name}</em>
            </span>
          ))}
          {!cards.length && <span className="k-wallet-card empty"><CreditCard /></span>}
        </div>
        <div className="k-wallet-front">
          <small>TOTAL DEVIDO · {data.cards.length} {data.cards.length === 1 ? "CARTÃO" : "CARTÕES"}</small>
          <Money value={p.obligations} className="k-wallet-total" />
          <span>Ver tudo <ChevronRight /></span>
        </div>
      </Link>

      <div className="k-sp-sec">
        <h2>Transações recentes</h2>
        <button type="button" onClick={onAll}>Ver todas</button>
      </div>
      {recent.length ? <div className="k-rec">{recent.map((tx) => <RecentRow key={tx.id} tx={tx} />)}</div> : <p className="k-sp-empty">Ainda não há movimentações.</p>}
    </>
  );
}

/* ---------- Estatísticas: últimos 6 meses ---------- */

function StatsTab({ data }: { data: FinanceData }) {
  const ref = useMemo(() => monthKeyOf(new Date()), []);
  const series = useMemo(() => monthlySeries(data.transactions, ref, 6), [data, ref]);
  const max = Math.max(1, ...series.flatMap((m) => [m.income, m.expenses]));
  const cur = series[series.length - 1];
  const prev = series[series.length - 2];
  const change = cur && prev ? relativeChange(cur.expenses, prev.expenses) : null;
  const avg = series.length ? series.reduce((s, m) => s + m.expenses, 0) / series.length : 0;
  return (
    <>
      <div className="k-stat-top">
        <div>
          <small>Gastos neste mês</small>
          <Money value={cur?.expenses ?? 0} className="k-stat-big" />
        </div>
        <div>
          <small>Média dos últimos 6 meses</small>
          <Money value={avg} className="k-stat-mid" />
        </div>
      </div>
      {change !== null && (
        <p className="k-stat-note">
          {change > 0.02 ? `Você gastou ${formatPercent(change)} a mais que no mês passado.` : change < -0.02 ? `Você gastou ${formatPercent(Math.abs(change))} a menos que no mês passado.` : "Seus gastos estão estáveis em relação ao mês passado."}
        </p>
      )}
      <div className="k-bars" role="img" aria-label="Entradas e saídas dos últimos 6 meses">
        {series.map((m, i) => (
          <div key={`${m.label}-${i}`} className="k-bars-col">
            <div className="k-bars-pair">
              <i className="in" style={{ height: `${Math.max(3, (toNumber(m.income) / max) * 100)}%` }} />
              <i className="out" style={{ height: `${Math.max(3, (toNumber(m.expenses) / max) * 100)}%` }} />
            </div>
            <span>{m.label}</span>
          </div>
        ))}
      </div>
      <div className="k-bars-legend"><span><i className="in" /> Entradas</span><span><i className="out" /> Saídas</span></div>
    </>
  );
}
