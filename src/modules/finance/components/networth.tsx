import { useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { FinanceEditor, DeleteRecord } from "./editor";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Plus, Pencil, ArrowUpRight, ArrowDownRight, CreditCard, Landmark, TrendingUp } from "lucide-react";
import { Page, PageHeader } from "@/components/kallan/page";
import { DemoBadge } from "@/components/kallan/badges";
import { Money } from "@/components/kallan/money";
import { InstitutionAvatar } from "@/components/kallan/institution-avatar";
import { formatDate, formatPercent, toNumber } from "@/lib/format";
import { useFinanceData } from "../queries";
import { cashVariation, financialPosition } from "../calculations";
import type { FinanceData } from "../types";
import { SeriesLine } from "./charts";
import { WalletPage } from "./wallet";
import { FlowTab } from "./flow";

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
  const [openId, setOpenId] = useState<string | null>(null);
  const total = data.investments.reduce((s, i) => s + toNumber(i.amount), 0);
  const list = [...data.investments].sort((a, b) => toNumber(b.amount) - toNumber(a.amount));
  // Result only where the institution (or you) informed how much was applied.
  const known = list.filter((i) => i.invested_amount != null && toNumber(i.invested_amount) > 0);
  const applied = known.reduce((s, i) => s + toNumber(i.invested_amount), 0);
  const current = known.reduce((s, i) => s + toNumber(i.amount), 0);
  const gain = current - applied;
  const byKind = new Map<string, number>();
  for (const i of list) byKind.set(KIND_LABEL[i.kind] ?? "Outros", (byKind.get(KIND_LABEL[i.kind] ?? "Outros") ?? 0) + toNumber(i.amount));
  const kinds = [...byKind.entries()].sort((a, b) => b[1] - a[1]);
  const palette = ["var(--primary)", "#60a5fa", "#f59e0b", "#34d399", "#f472b6", "#a78bfa"];
  const sel = list.find((i) => i.id === openId) ?? null;
  const share = (v: number) => (total > 0 ? Math.round((v / total) * 100) : 0);
  return (
    <>
      <div className="k-nw-top">
        <Money value={total} count className="k-nw-big" />
        <div className="k-nw-var"><em>{list.length} {list.length === 1 ? "investimento" : "investimentos"}</em></div>
      </div>
      <div className="mb-4 flex justify-end"><FinanceEditor entity="investment"><Button size="sm" variant="outline"><Plus /> Novo investimento</Button></FinanceEditor></div>
      {known.length > 0 && (
        <div className="mb-4 grid grid-cols-3 gap-3">
          {[["Aplicado", applied, ""], ["Valor atual", current, ""], ["Resultado", gain, gain >= 0 ? "text-emerald-400" : "text-rose-400"]].map(([l, v, c]) => (
            <div key={String(l)} className="rounded-2xl border border-border bg-surface p-3">
              <small className="text-[11px] text-muted-foreground">{l}</small>
              <Money value={Number(v)} className={`mt-1 block text-sm font-semibold ${c}`} />
              {l === "Resultado" && applied > 0 && <small className={`text-[11px] ${c}`}>{gain >= 0 ? "+" : "−"}{formatPercent(Math.abs(gain) / applied)}</small>}
            </div>
          ))}
        </div>
      )}
      {kinds.length > 0 && total > 0 && (
        <div className="mb-5 rounded-2xl border border-border bg-surface p-4">
          <small className="text-xs text-muted-foreground">Por tipo</small>
          <div className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-border">{kinds.map(([k, v], n) => <i key={k} title={k} style={{ width: `${(v / total) * 100}%`, background: palette[n % palette.length] }} />)}</div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs">{kinds.map(([k, v], n) => <span key={k} className="inline-flex items-center gap-1.5"><i className="size-2 rounded-full" style={{ background: palette[n % palette.length] }} />{k} <b>{share(v)}%</b></span>)}</div>
        </div>
      )}
      <div className="k-nw-list">
        {list.map((i) => (
          <button key={i.id} type="button" onClick={() => setOpenId(i.id)} className="k-nw-row w-full text-left" aria-label={`Ver detalhes de ${i.name}`}>
            <InstitutionAvatar name={i.institution_name ?? i.name} size={44} />
            <span className="k-nw-name"><b>{i.name}</b><small>{KIND_LABEL[i.kind] ?? "Investimento"}{i.institution_name ? ` · ${i.institution_name}` : ""}</small></span>
            <span className="k-nw-right"><Money value={i.amount} className="k-nw-v" /><small>{total > 0 ? `${share(toNumber(i.amount))}%` : ""}</small></span>
          </button>
        ))}
        {!list.length && <p className="k-sp-empty">Nenhum investimento ainda. Conecte uma instituição com investimentos ou registre um manualmente na aba Contas.</p>}
      </div>
      <Dialog open={!!sel} onOpenChange={(o) => { if (!o) setOpenId(null); }}>
        <DialogContent className="w-[calc(100%-2rem)] rounded-3xl">
          {sel && (() => {
            const ap = sel.invested_amount != null ? toNumber(sel.invested_amount) : null;
            const g = ap && ap > 0 ? toNumber(sel.amount) - ap : null;
            const rows: [string, ReactNode][] = [
              ["Tipo", KIND_LABEL[sel.kind] ?? sel.kind],
              ["Instituição", sel.institution_name ?? "Não informada"],
              ["Valor atual", <Money key="a" value={sel.amount} />],
              ["Valor aplicado", ap != null && ap > 0 ? <Money key="b" value={ap} /> : "Não informado"],
              ["Resultado", g != null && ap ? <span key="c" className={g >= 0 ? "text-emerald-400" : "text-rose-400"}><Money value={g} /> ({g >= 0 ? "+" : "−"}{formatPercent(Math.abs(g) / ap)})</span> : "Sem dados para calcular"],
              ["Peso na carteira", `${share(toNumber(sel.amount))}%`],
              ["Posição em", formatDate(sel.position_date)],
              ["Origem", sel.source === "open_finance" ? "Instituição conectada" : "Informado por você"],
            ];
            return (
              <>
                <div className="flex items-center gap-3"><InstitutionAvatar name={sel.institution_name ?? sel.name} size={44} /><div className="min-w-0"><DialogTitle className="truncate">{sel.name}</DialogTitle><DialogDescription>Dados do investimento</DialogDescription></div></div>
                {sel.source === "manual" && <div className="flex gap-2"><FinanceEditor entity="investment" initial={sel}><Button size="sm" variant="outline"><Pencil /> Editar</Button></FinanceEditor><DeleteRecord entity="investment" id={sel.id} /></div>}
                <dl className="divide-y divide-border text-sm">{rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2.5"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}</dl>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>
    </>
  );
}
