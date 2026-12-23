import { useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, ChevronLeft, ChevronRight, CreditCard, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Page, PageHeader } from "@/components/kallan/page";
import { DemoBadge } from "@/components/kallan/badges";
import { Money } from "@/components/kallan/money";
import { CreditCardFace } from "@/components/kallan/credit-card-face";
import { InstitutionAvatar } from "@/components/kallan/institution-avatar";
import { CategoryIcon, categoryColor } from "@/components/kallan/category-icon";
import { TxLogo } from "@/components/kallan/tx-logo";
import { formatBRL, formatDate, formatPercent, parseLocalDate, toNumber } from "@/lib/format";
import { useHideValues } from "@/modules/settings/queries";
import { useBudgets, useSetBudget } from "../budgets";
import { useFinanceData } from "../queries";
import { categoryBreakdown, countsAsFlow, financialPosition, isSettledCardBill, monthKeyOf, prevMonth, type CategorySlice, type MonthKey } from "../calculations";
import type { FinanceData, Transaction } from "../types";
import { FinanceEditor } from "./editor";
import { Transactions, type TransactionFilters } from "./transactions";
import { ControlTab } from "./control";

/** "estatisticas" stays valid only so old links keep working: it opens Categorias, which now has the same rankings. */
export type SpendingTab = "controle" | "categorias" | "cartoes" | "estatisticas" | "extrato";
export type SpendingSearch = TransactionFilters & { tab?: SpendingTab | undefined };

const TABS: { key: SpendingTab; label: string }[] = [
  { key: "controle", label: "Controle" },
  { key: "categorias", label: "Categorias" },
  { key: "cartoes", label: "Cartões" },
  { key: "extrato", label: "Extrato" },
];

const monthName = (k: MonthKey) => new Date(k.year, k.month, 1).toLocaleDateString("pt-BR", { month: "long", year: k.year === new Date().getFullYear() ? undefined : "numeric" });
const sameMonth = (a: MonthKey, b: MonthKey) => a.year === b.year && a.month === b.month;
const nextMonth = (k: MonthKey): MonthKey => (k.month === 11 ? { year: k.year + 1, month: 0 } : { year: k.year, month: k.month + 1 });

/** Spending area: Categories, Cards and the full statement, in one place. */
export function Spending({ filters, onFilter }: { filters: SpendingSearch; onFilter: (patch: SpendingSearch) => void }) {
  const { data, mode } = useFinanceData();
  const tab: SpendingTab = filters.tab === "estatisticas" ? "categorias" : filters.tab ?? "controle";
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
        {tab === "controle" && <ControlTab data={data} onOpenCards={() => setTab("cartoes")} />}
        {tab === "categorias" && <CategoriesTab data={data} onOpenCategory={(id) => onFilter({ tab: "extrato", category: id ?? "none", type: "expense" })} />}
        {tab === "cartoes" && <CardsTab data={data} onAll={() => setTab("extrato")} />}
        {tab === "extrato" && <Transactions filters={filters} onFilter={onFilter} embedded />}
      </div>
    </Page>
  );
}

/* ---------- Categorias: total, barra empilhada e blocos por categoria (+ ranking de estabelecimentos) ---------- */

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
  const [view, setView] = useState<"cat" | "shop">("cat");
  const slices = useMemo(() => categoryBreakdown(data.transactions, data.categories, month), [data, month]);
  const total = slices.reduce((s, c) => s + c.total, 0);
  // Home already shows the month's total and daily line. Here we answer "what changed?": each category against the previous
  // month (same days only while the month is still running, so a half month is never compared with a full one) and its last 6 months.
  const trend = useMemo(() => {
    const isNow = sameMonth(month, monthKeyOf(new Date()));
    const maxDay = isNow ? new Date().getDate() : 31;
    const upTo = data.transactions.filter((t) => Number(t.occurred_on.slice(8, 10)) <= maxDay);
    const before = new Map(categoryBreakdown(upTo, data.categories, prevMonth(month)).map((c) => [c.categoryId ?? "none", c.total]));
    const months: MonthKey[] = [];
    let k = month;
    for (let i = 0; i < 6; i++) { months.unshift(k); k = prevMonth(k); }
    const series = new Map<string, number[]>();
    months.forEach((mk, i) => {
      for (const c of categoryBreakdown(data.transactions, data.categories, mk)) {
        const key = c.categoryId ?? "none";
        const arr = series.get(key) ?? new Array<number>(6).fill(0);
        arr[i] = c.total; series.set(key, arr);
      }
    });
    return { before, series, days: isNow ? maxDay : null };
  }, [data, month]);
  const rows = useMemo(() => slices.map((c) => {
    const key = c.categoryId ?? "none";
    const was = trend.before.get(key) ?? 0;
    return { c, was, diff: c.total - was, pct: was >= 30 ? (c.total - was) / was : null, spark: trend.series.get(key) ?? [] };
  }), [slices, trend]);
  const gone = useMemo(() => [...trend.before].filter(([key, v]) => v >= 50 && !slices.some((c) => (c.categoryId ?? "none") === key)).length, [trend, slices]);
  const [sort, setSort] = useState<"spend" | "change">("spend");
  const ordered = useMemo(() => (sort === "spend" ? rows : [...rows].sort((a, b) => b.diff - a.diff)), [rows, sort]);
  const moved = useMemo(() => {
    const ups = rows.filter((r) => r.diff >= 50 && r.was > 0).sort((a, b) => b.diff - a.diff).slice(0, 2);
    const downs = rows.filter((r) => r.diff <= -50).sort((a, b) => a.diff - b.diff).slice(0, 1);
    return [...ups, ...downs];
  }, [rows]);
  const shops = useMemo(() => {
    const acc = new Map<string, { label: string; total: number; count: number }>();
    for (const t of data.transactions) {
      if (t.direction !== "out" || !countsAsFlow(t) || !sameMonth(monthKeyOf(parseLocalDate(t.occurred_on)), month)) continue;
      const key = t.description.trim().toUpperCase();
      const slot = acc.get(key) ?? { label: t.description.trim(), total: 0, count: 0 };
      slot.total += toNumber(t.amount); slot.count += 1; acc.set(key, slot);
    }
    return [...acc.values()].sort((a, b) => b.total - a.total).slice(0, 12);
  }, [data, month]);
  const [hide] = useHideValues();
  const brl = (n: number) => (hide ? "R$ ••••••" : formatBRL(n));
  const budgets = useBudgets();
  const limits = budgets.data?.byCategory ?? {};
  const canBudget = budgets.data?.available === true;
  const [editing, setEditing] = useState<CategorySlice | null>(null);
  const tile = (c: CategorySlice, i: number, big: boolean, r: { was: number; diff: number; pct: number | null; spark: number[] }) => {
    const limit = c.categoryId ? limits[c.categoryId] : undefined;
    const used = limit ? c.total / limit : null;
    const col = categoryColor(c.color);
    return (
      <div key={c.categoryId ?? "none"} className={`k-ct${big ? " big" : ""}`} style={{ "--ct": col, animationDelay: `${Math.min(i, 9) * 45}ms` } as CSSProperties}>
        <button type="button" className="k-ct-main press" onClick={() => onOpenCategory(c.categoryId)}>
          <CategoryIcon icon={c.icon} color={c.color} className="size-10 shrink-0 rounded-2xl" />
          <em>{Math.round(c.share * 100)}%</em>
          <b>{c.name}</b>
          <Money value={c.total} className="k-ct-v" />
          <small className={`k-ct-d ${r.was <= 0 ? "" : r.diff > 0 ? "up" : r.diff < 0 ? "down" : ""}`}>
            {r.was <= 0 ? `${c.count} ${c.count === 1 ? "movimentação" : "movimentações"}` : r.diff === 0 ? "Igual ao mês passado" : `${r.diff > 0 ? "▲" : "▼"} ${brl(Math.abs(r.diff))}${r.pct !== null ? ` (${r.pct > 0 ? "+" : "−"}${Math.round(Math.abs(r.pct) * 100)}%)` : ""} vs. mês passado`}
          </small>
          <Spark values={r.spark} />
        </button>
        {canBudget && c.categoryId && (
          <div className="k-ct-budget">
            {limit && used !== null ? (
              <>
                <div className="k-cat-meter" role="img" aria-label={`${Math.round(used * 100)}% do limite usado`}>
                  <i className={used >= 1 ? "over" : used >= 0.8 ? "warn" : ""} style={{ width: `${Math.min(100, used * 100)}%` }} />
                </div>
                <span>{used >= 1 ? `Passou ${brl(c.total - limit)}` : `${brl(limit - c.total)} restantes`}</span>
              </>
            ) : null}
            <button type="button" className="k-cat-edit" onClick={() => setEditing(c)}><Pencil /> {limit ? "Editar limite" : "Definir limite"}</button>
          </div>
        )}
      </div>
    );
  };
  return (
    <>
      <div className="k-cx-nav k-cx-nav-solo">
        <button type="button" aria-label="Mês anterior" onClick={() => setMonth(prevMonth(month))} className="press"><ChevronLeft /></button>
        <span className="capitalize">{monthName(month)}</span>
        <button type="button" aria-label="Próximo mês" disabled={sameMonth(month, now)} onClick={() => setMonth(nextMonth(month))} className="press"><ChevronRight /></button>
      </div>

      {slices.length > 0 && (
        <section className="k-cc" aria-label="O que mudou">
          <h2>O que mudou{trend.days ? ` até o dia ${trend.days}` : ""}</h2>
          <p>{`Comparado com ${monthName(prevMonth(month))}${trend.days ? `, mesmos ${trend.days} dias` : ""}.`}</p>
          {moved.length ? (
            <ul>
              {moved.map((r) => (
                <li key={r.c.categoryId ?? "none"} className={r.diff > 0 ? "up" : "down"}>
                  <CategoryIcon icon={r.c.icon} color={r.c.color} className="size-9 shrink-0 rounded-xl" />
                  <span><b>{r.c.name}</b><small>{r.diff > 0 ? "gastou mais" : "gastou menos"}</small></span>
                  <em>{r.diff > 0 ? "+" : "−"}{brl(Math.abs(r.diff))}</em>
                </li>
              ))}
            </ul>
          ) : <p className="k-cc-ok">Nada mudou de forma relevante nas categorias. Seu padrão está estável.</p>}
          {gone > 0 && <p className="k-cc-ok">{gone} {gone === 1 ? "categoria que tinha gasto" : "categorias que tinham gasto"} no mês passado ainda não {gone === 1 ? "teve" : "tiveram"} nenhum agora.</p>}
        </section>
      )}

      {slices.length > 0 && (
        <div className="k-cs-seg" role="tablist" aria-label="Agrupar por">
          <button type="button" role="tab" aria-selected={view === "cat"} className={view === "cat" ? "on" : ""} onClick={() => setView("cat")}>Categorias</button>
          <button type="button" role="tab" aria-selected={view === "shop"} className={view === "shop" ? "on" : ""} onClick={() => setView("shop")}>Estabelecimentos</button>
        </div>
      )}

      {slices.length > 0 && view === "cat" && (
        <div className="k-cs-sort" role="group" aria-label="Ordenar categorias">
          <span>Ordenar por</span>
          <button type="button" className={sort === "spend" ? "on" : ""} onClick={() => setSort("spend")}>Maior gasto</button>
          <button type="button" className={sort === "change" ? "on" : ""} onClick={() => setSort("change")}>O que mais subiu</button>
        </div>
      )}

      {slices.length ? (
        view === "cat" ? (
          <div className="k-ct-grid">{ordered.map((r, i) => tile(r.c, i, sort === "spend" && i === 0, r))}</div>
        ) : (
          <ol className="k-cs-shops">
            {shops.map((r, i) => (
              <li key={`${r.label}-${i}`}>
                <b className="k-cs-rank">{i + 1}</b>
                <span className="k-ct-name"><b>{r.label}</b><small>{r.count} {r.count === 1 ? "compra" : "compras"} · {formatPercent(total ? r.total / total : 0)} do mês</small></span>
                <Money value={r.total} className="font-semibold" />
              </li>
            ))}
          </ol>
        )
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

/** Last 6 months of one category; the last point (this month) is drawn as a dot. */
function Spark({ values }: { values: number[] }) {
  if (values.length < 2 || Math.max(...values) <= 0) return null;
  const W = 120, H = 28, max = Math.max(...values);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * W, H - 3 - (v / max) * (H - 8)] as const);
  const last = pts[pts.length - 1]!;
  return (
    <svg className="k-ct-spark" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Gasto dos últimos 6 meses nesta categoria" preserveAspectRatio="none">
      <polyline points={pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")} fill="none" />
      <circle cx={last[0]} cy={last[1]} r="3" />
    </svg>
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
        {data.cards.map((c) => (
          <div key={c.id} role="tab" aria-selected={sel === c.id} className="w-[84%] shrink-0 snap-center">
            <CreditCardFace institution={c.institution_name} name={c.name} lastFour={c.last_four} className="aspect-auto h-40" />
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
