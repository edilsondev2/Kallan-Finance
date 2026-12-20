import { useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, ChevronLeft, ChevronRight, CreditCard, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Page, PageHeader } from "@/components/kallan/page";
import { DemoBadge } from "@/components/kallan/badges";
import { Money } from "@/components/kallan/money";
import { InstitutionAvatar } from "@/components/kallan/institution-avatar";
import { CategoryIcon, categoryColor } from "@/components/kallan/category-icon";
import { TxLogo } from "@/components/kallan/tx-logo";
import { formatBRL, formatDate, formatPercent, parseLocalDate, toNumber } from "@/lib/format";
import { useHideValues } from "@/modules/settings/queries";
import { useBudgets, useSetBudget } from "../budgets";
import { useFinanceData } from "../queries";
import { categoryBreakdown, countsAsFlow, financialPosition, isSettledCardBill, monthKeyOf, monthSummary, prevMonth, relativeChange, type CategorySlice, type MonthKey } from "../calculations";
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

/** Spending area: Categories, Cards and the full statement, in one place. */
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
  // Months that actually have spending, newest first: the screen opens on the latest one instead of an empty current month.
  const spendMonths = useMemo(() => {
    const seen = new Map<string, MonthKey>();
    for (const t of data.transactions) {
      if (t.direction !== "out" || !countsAsFlow(t)) continue;
      const k = monthKeyOf(parseLocalDate(t.occurred_on));
      seen.set(`${k.year}-${k.month}`, k);
    }
    return [...seen.values()].sort((a, b) => b.year - a.year || b.month - a.month);
  }, [data.transactions]);
  const [month, setMonth] = useState<MonthKey>(() => (spendMonths.some((m) => sameMonth(m, now)) ? now : spendMonths[0] ?? now));
  const slices = useMemo(() => categoryBreakdown(data.transactions, data.categories, month), [data, month]);
  const total = slices.reduce((s, c) => s + c.total, 0);
  const prev = useMemo(() => monthSummary(data.transactions, prevMonth(month)).expenses, [data, month]);
  const change = relativeChange(total, prev);
  const [hide] = useHideValues();
  const brl = (n: number) => (hide ? "R$ ••••••" : formatBRL(n));
  const budgets = useBudgets();
  const limits = budgets.data?.byCategory ?? {};
  const canBudget = budgets.data?.available === true;
  const [editing, setEditing] = useState<CategorySlice | null>(null);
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
          <div className="k-cat-head"><span>Categorias</span><span>Gasto</span><span /></div>
          {slices.map((c) => {
            const limit = c.categoryId ? limits[c.categoryId] : undefined;
            const used = limit ? c.total / limit : null;
            return (
              <div key={c.categoryId ?? "none"} className="k-cat-wrap">
                <button type="button" className="k-cat-row" onClick={() => onOpenCategory(c.categoryId)}>
                  <CategoryIcon icon={c.icon} color={c.color} className="size-11 rounded-2xl" />
                  <span className="k-cat-name"><b>{c.name}</b><small>{c.count} {c.count === 1 ? "movimentação" : "movimentações"} · {Math.round(c.share * 100)}% do mês</small></span>
                  <Money value={c.total} className="k-cat-v" />
                  <ChevronRight className="k-cat-go" />
                </button>
                {canBudget && c.categoryId && (
                  <div className="k-cat-budget">
                    {limit && used !== null ? (
                      <>
                        <div className="k-cat-meter" role="img" aria-label={`${Math.round(used * 100)}% do limite usado`}>
                          <i className={used >= 1 ? "over" : used >= 0.8 ? "warn" : ""} style={{ width: `${Math.min(100, used * 100)}%` }} />
                        </div>
                        <span>{used >= 1 ? `Passou ${brl(c.total - limit)} do limite de ${brl(limit)}` : `${brl(limit - c.total)} restantes de ${brl(limit)}`}</span>
                      </>
                    ) : null}
                    <button type="button" className="k-cat-edit" onClick={() => setEditing(c)}><Pencil /> {limit ? "Editar" : "Definir limite"}</button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="k-sp-empty">
          Sem gastos em {monthName(month)}.{" "}
          {spendMonths.length > 0 ? (
            <>
              Há gastos em:{" "}
              {spendMonths.slice(0, 6).map((m) => (
                <button key={`${m.year}-${m.month}`} type="button" className="k-cat-edit" onClick={() => setMonth(m)}>{monthName(m)}</button>
              ))}
            </>
          ) : "Quando houver saídas, elas aparecem aqui por categoria."}
        </p>
      )}
      <BudgetDialog slice={editing} current={editing?.categoryId ? limits[editing.categoryId] : undefined} onClose={() => setEditing(null)} />
    </>
  );
}

function BudgetDialog({ slice, current, onClose }: { slice: CategorySlice | null; current: number | undefined; onClose: () => void }) {
  const set = useSetBudget();
  const [value, setValue] = useState("");
  const open = slice !== null;
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!slice?.categoryId) return;
    const raw = value.trim();
    const n = raw === "" ? null : Number(raw.replace(/\./g, "").replace(",", "."));
    if (n !== null && (!Number.isFinite(n) || n <= 0 || n > 10_000_000)) {
      toast.error("Informe um valor maior que zero.");
      return;
    }
    try {
      await set.mutateAsync({ categoryId: slice.categoryId, limit: n });
      toast.success(n === null ? "Limite removido." : "Limite salvo.");
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível salvar.");
    }
  }
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); else setValue(current ? String(current).replace(".", ",") : ""); }}>
      <DialogContent className="w-[calc(100%-2rem)] rounded-2xl" onOpenAutoFocus={() => setValue(current ? String(current).replace(".", ",") : "")}>
        <DialogTitle>Limite mensal: {slice?.name}</DialogTitle>
        <DialogDescription>Quanto você quer gastar, no máximo, nessa categoria por mês. Deixe vazio para remover.</DialogDescription>
        <form onSubmit={(e) => void submit(e)} className="grid gap-4">
          <Input inputMode="decimal" placeholder="Ex.: 500,00" aria-label="Limite mensal em reais" value={value} onChange={(e) => setValue(e.target.value)} />
          <Button type="submit" disabled={set.isPending}>Salvar limite</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- Cartões: carteira + transações recentes ---------- */

const CARD_TINTS = ["linear-gradient(135deg,#2dd4bf,#0f766e)", "linear-gradient(135deg,#a78bfa,#6d28d9)", "linear-gradient(135deg,#60a5fa,#1d4ed8)"];

function RecentRow({ tx }: { tx: Transaction }) {
  const cat = isSettledCardBill(tx) ? "Pagamento de fatura" : tx.type === "transfer" ? "Transferência" : tx.direction === "in" ? "Entrada" : "Saída";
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
  const [sel, setSel] = useState<string | null>(null);
  const rail = useRef<HTMLDivElement>(null);
  const card = sel ? data.cards.find((c) => c.id === sel) ?? null : null;
  const sorted = useMemo(() => [...data.transactions].sort((a, b) => (a.occurred_on < b.occurred_on ? 1 : -1)), [data.transactions]);
  // Bill payments received belong to the invoices (Carteira), not to the list of purchases: showing them here repeated the same information.
  const recent = useMemo(() => sorted.filter((t) => (card ? t.card_id === card.id : t.card_id != null) && !(t.type === "payment" && t.direction === "in" && /pagamento/i.test(t.description))).slice(0, 8), [sorted, card]);
  return (
    <>
      <div
        ref={rail}
        role="tablist"
        aria-label="Escolher cartão"
        onScroll={(e) => {
          const el = e.currentTarget; const w = (el.children[0] as HTMLElement | undefined)?.offsetWidth ?? 1;
          const i = Math.min(data.cards.length, Math.max(0, Math.round(el.scrollLeft / (w + 12))));
          const next = i === 0 ? null : data.cards[i - 1]?.id ?? null;
          setSel((cur) => (cur === next ? cur : next));
        }}
        className="-mx-4 mt-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <div role="tab" aria-selected={sel === null} className="relative flex h-40 w-[84%] shrink-0 snap-center flex-col justify-between overflow-hidden rounded-3xl border border-border p-5" style={{ background: "linear-gradient(135deg,#475569,#1e293b)" }}>
          <small className="text-[11px] font-semibold tracking-widest text-white/70">TOTAL DEVIDO · {data.cards.length} {data.cards.length === 1 ? "CARTÃO" : "CARTÕES"}</small>
          <Money value={p.obligations} className="text-3xl font-bold text-white" />
          <small className="text-xs text-white/70">{data.cards.length > 1 ? "Deslize para ver cada cartão" : "Todas as compras no cartão"}</small>
        </div>
        {data.cards.map((c, i) => (
          <div key={c.id} role="tab" aria-selected={sel === c.id} className="relative flex h-40 w-[84%] shrink-0 snap-center flex-col justify-between overflow-hidden rounded-3xl p-5 text-white shadow-lg" style={{ background: CARD_TINTS[i % CARD_TINTS.length] }}>
            <div className="flex items-center gap-2"><InstitutionAvatar name={c.institution_name ?? c.name} size={28} /><b className="text-sm">{c.institution_name ?? c.name}</b></div>
            <span className="text-lg font-semibold tracking-[0.2em]">{c.last_four ? `•••• ${c.last_four}` : c.name}</span>
            <small className="text-xs text-white/80">Toque em Ver abaixo para limite e fatura</small>
          </div>
        ))}
      </div>
      {data.cards.length > 1 && (
        <div className="mb-2 flex justify-center gap-1.5" aria-hidden>
          {[null, ...data.cards.map((c) => c.id)].map((id) => <i key={id ?? "all"} className={`h-1.5 rounded-full transition-all ${sel === id ? "w-5 bg-foreground" : "w-1.5 bg-border"}`} />)}
        </div>
      )}

      {card && (
        <Link to="/carteira" className="k-card-sum" aria-label="Ver limite e faturas">
          <small>Limite, fatura e vencimento do {card.institution_name ?? card.name} ficam em Patrimônio</small>
          <em>Ver <ChevronRight /></em>
        </Link>
      )}

      <div className="k-sp-sec">
        <h2>{card ? `Compras e estornos em ${card.institution_name ?? card.name}` : "Compras e estornos no cartão"}</h2>
        <button type="button" onClick={onAll}>Ver todas</button>
      </div>
      {recent.length ? <div className="k-rec">{recent.map((tx) => <RecentRow key={tx.id} tx={tx} />)}</div> : <p className="k-sp-empty">{card ? "Ainda não há compras registradas neste cartão." : "Ainda não há compras no cartão. O extrato completo fica na aba Extrato."}</p>}
    </>
  );
}


/* ---------- Estatísticas: ranking por categoria ou estabelecimento, em períodos ---------- */

type StatPeriod = "month" | "30d" | "90d";
type StatMetric = "cat-value" | "cat-count" | "shop-value";
const PERIODS: [StatPeriod, string][] = [["month", "Este mês"], ["30d", "Últimos 30 dias"], ["90d", "Últimos 3 meses"]];
const METRICS: [StatMetric, string][] = [["cat-value", "Categorias por valor"], ["cat-count", "Categorias por nº de compras"], ["shop-value", "Estabelecimentos por valor"]];

function StatsTab({ data }: { data: FinanceData }) {
  const [period, setPeriod] = useState<StatPeriod>("month");
  const [metric, setMetric] = useState<StatMetric>("cat-value");
  const rows = useMemo(() => {
    const now = new Date();
    const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const from = period === "month" ? iso(new Date(now.getFullYear(), now.getMonth(), 1)) : iso(new Date(now.getTime() - (period === "30d" ? 30 : 90) * 86400000));
    const names = new Map(data.categories.map((c) => [c.id, c]));
    const acc = new Map<string, { label: string; total: number; count: number; color?: string | null }>();
    for (const t of data.transactions) {
      if (t.direction !== "out" || !countsAsFlow(t) || t.occurred_on < from) continue;
      const cat = t.category_id ? names.get(t.category_id) : undefined;
      const shop = metric === "shop-value";
      const key = shop ? t.description.trim().toUpperCase() : t.category_id ?? "none";
      const slot = acc.get(key) ?? { label: shop ? t.description.trim() : cat?.name ?? "Sem categoria", total: 0, count: 0, color: shop ? null : cat?.color };
      slot.total += toNumber(t.amount); slot.count += 1; acc.set(key, slot);
    }
    const list = [...acc.values()].sort((a, b) => (metric === "cat-count" ? b.count - a.count : b.total - a.total));
    const sum = list.reduce((s, r) => s + (metric === "cat-count" ? r.count : r.total), 0);
    return { list: list.slice(0, 12), sum, all: list.reduce((s, r) => s + r.total, 0) };
  }, [data, period, metric]);
  const seg = (items: [string, string][], value: string, set: (v: never) => void, label: string) => (
    <div className="mb-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]" role="tablist" aria-label={label}>
      {items.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={value === k} onClick={() => set(k as never)} className={`press shrink-0 rounded-full border px-3.5 py-2 text-xs font-medium ${value === k ? "border-primary bg-primary/15 text-primary" : "border-border text-muted-foreground"}`}>{l}</button>)}
    </div>
  );
  return (
    <>
      {seg(PERIODS, period, setPeriod as (v: never) => void, "Período")}
      <div className="mb-5 rounded-3xl border border-border bg-surface p-5">
        <small className="text-xs text-muted-foreground">Total gasto no período</small>
        <Money value={rows.all} className="mt-1 block text-3xl font-bold" />
        <small className="mt-1 block text-xs text-muted-foreground">Não inclui pagamento de fatura nem transferências entre contas.</small>
      </div>
      {seg(METRICS, metric, setMetric as (v: never) => void, "Ordenar por")}
      {rows.list.length ? (
        <ol className="space-y-3">
          {rows.list.map((r, i) => {
            const v = metric === "cat-count" ? r.count : r.total;
            const share = rows.sum ? v / rows.sum : 0;
            return (
              <li key={`${r.label}-${i}`} className="rounded-2xl border border-border bg-surface p-4">
                <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                  <span className="flex min-w-0 items-center gap-2"><b className="w-5 text-xs text-muted-foreground">{i + 1}</b><span className="truncate font-medium">{r.label}</span></span>
                  {metric === "cat-count" ? <b>{r.count} {r.count === 1 ? "compra" : "compras"}</b> : <Money value={r.total} className="font-semibold" />}
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-border"><i className="block h-full rounded-full transition-all duration-700" style={{ width: `${Math.max(3, share * 100)}%`, background: r.color ? categoryColor(r.color) : "var(--primary)" }} /></div>
                <small className="mt-1.5 block text-[11px] text-muted-foreground">{formatPercent(share)} do total{metric !== "cat-count" ? ` · ${r.count} ${r.count === 1 ? "compra" : "compras"}` : ""}</small>
              </li>
            );
          })}
        </ol>
      ) : <p className="k-sp-empty">Sem gastos neste período.</p>}
    </>
  );
}
