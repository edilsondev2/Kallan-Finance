import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ChevronDown, Lock } from "lucide-react";
import { SectionTitle } from "@/components/kallan/page";
import { Money } from "@/components/kallan/money";
import { ProgressBar } from "@/components/kallan/progress-bar";
import { Button } from "@/components/ui/button";
import { useUserId } from "@/modules/auth/auth-context";
import { useFinanceData } from "@/modules/finance/queries";
import { formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import { FEATURE_MIN_PLAN, PLANS, planAllows, type Feature } from "./plans";
import { myPlanOptions } from "./plan-queries";
import { getPlanReport, runSimulation, type ReportKind } from "./plans.functions";

type Item = { kind: ReportKind; feature: Feature; title: string };
const START: Item[] = [
  { kind: "compare", feature: "month_comparison", title: "Comparação entre meses" },
  { kind: "categories", feature: "category_report", title: "Relatório do mês por categoria" },
  { kind: "variations", feature: "expense_variations", title: "Variações de despesas" },
  { kind: "recommendations", feature: "recommendations", title: "Recomendações para você" },
  { kind: "goals", feature: "goal_tracking", title: "Evolução das metas" },
];
const PRO: Item[] = [
  { kind: "diagnosis", feature: "full_diagnosis", title: "Diagnóstico financeiro completo" },
  { kind: "action_plan", feature: "action_plan", title: "Plano de ação" },
  { kind: "projection", feature: "projection", title: "Projeção de gastos e fluxo" },
  { kind: "patterns", feature: "patterns", title: "Padrões e despesas recorrentes" },
  { kind: "advanced", feature: "advanced_report", title: "Relatório financeiro avançado" },
];

const Row = ({ label, children }: { label: ReactNode; children: ReactNode }) => (
  <div className="flex items-center justify-between gap-3 border-b border-border py-2 text-sm last:border-0"><span className="min-w-0 truncate">{label}</span><span className="shrink-0 tabular-nums">{children}</span></div>
);
const Empty = ({ text = "Ainda não há dados suficientes para esta análise." }: { text?: string }) => <p className="text-sm text-muted-foreground">{text}</p>;
const pct = (n: number | null) => (n === null ? "sem base" : `${n >= 0 ? "+" : "−"}${formatPercent(Math.abs(n))}`);

/* eslint-disable @typescript-eslint/no-explicit-any */
function Body({ kind, r }: { kind: ReportKind; r: any }) {
  switch (kind) {
    case "compare":
      return !r.hasData ? <Empty /> : (
        <>
          <Row label={`Saídas em ${r.currentLabel} (até o dia ${r.dayOfMonth})`}><Money value={r.current.expenses} /></Row>
          <Row label={`Saídas em ${r.previousLabel} (mesmo trecho)`}><Money value={r.previousSameStretchExpenses} /></Row>
          <Row label="Variação">{pct(r.expenseChangeSameStretch)}</Row>
          <p className="mt-3 mb-1 text-xs text-muted-foreground">Por categoria (este mês × {r.previousLabel} inteiro)</p>
          {r.rows.slice(0, 6).map((c: any) => <Row key={c.name} label={c.name}><Money value={c.current} /> <span className="text-muted-foreground">/ <Money value={c.previous} /></span></Row>)}
        </>
      );
    case "categories":
      return r.categories.length === 0 ? <Empty text="Sem saídas neste mês." /> : (
        <>
          <Row label={`Total de ${r.label}`}><Money value={r.total} /></Row>
          {r.categories.map((c: any) => <div key={c.name} className="py-2"><div className="mb-1 flex justify-between text-sm"><span>{c.name} <span className="text-muted-foreground">· {c.count}x</span></span><Money value={c.total} /></div><ProgressBar value={c.share} /></div>)}
        </>
      );
    case "variations":
      return r.rises.length + r.drops.length === 0 ? <Empty text={`Nenhuma variação relevante em relação a ${r.basis}.`} /> : (
        <>
          <p className="mb-2 text-xs text-muted-foreground">Base: {r.basis}</p>
          {r.rises.map((v: any) => <Row key={`u${v.name}`} label={`↑ ${v.name}`}><Money value={v.delta} /> <span className="text-muted-foreground">({pct(v.change)})</span></Row>)}
          {r.drops.map((v: any) => <Row key={`d${v.name}`} label={`↓ ${v.name}`}><Money value={Math.abs(v.delta)} /> <span className="text-muted-foreground">({pct(v.change)})</span></Row>)}
        </>
      );
    case "recommendations":
      return r.length === 0 ? <Empty text="Nada a recomendar agora com base nos seus dados." /> : r.map((x: any) => <div key={x.id} className="mb-3 border-l-2 border-primary pl-3"><p className="text-sm font-semibold">{x.title}</p><p className="mt-1 text-xs text-muted-foreground">{x.detail}</p></div>);
    case "goals":
      return r.length === 0 ? <Empty text="Você ainda não criou metas." /> : r.map((g: any) => (
        <div key={g.id} className="mb-5">
          <div className="mb-1 flex justify-between text-sm"><span>{g.title}</span><span>{Math.round(g.progress * 100)}%</span></div>
          <ProgressBar value={g.progress} tone={g.status === "behind" ? "warning" : "primary"} />
          {g.status === "done" ? <p className="mt-1 text-xs text-muted-foreground">Meta concluída.</p> : (
            <>
              <p className="mt-1 text-xs text-muted-foreground">Faltam <Money value={g.remaining} />{g.neededPerMonth ? <>; para chegar no prazo, guardar <Money value={g.neededPerMonth} /> por mês.</> : ". Defina um prazo para ver quanto guardar por mês."}</p>
              {g.averagePerMonth !== null && <p className="mt-1 text-xs text-muted-foreground">Seu ritmo nos últimos 3 meses: <Money value={g.averagePerMonth} /> por mês{g.etaMonths ? ` — nesse ritmo faltam cerca de ${g.etaMonths} mês(es)` : ""}{g.onPace === true ? ". Você está no ritmo." : g.onPace === false ? ". Abaixo do necessário." : "."}</p>}
              {!g.hasHistory && <p className="mt-1 text-xs text-muted-foreground">Registre aportes na meta para acompanhar seu ritmo.</p>}
              {g.hasHistory && <div className="mt-2 flex items-end gap-1" aria-hidden="true">{g.history.map((h: any, i: number) => { const mx = Math.max(1, ...g.history.map((x: any) => x.total)); return <div key={i} className="flex-1 text-center"><div className="mx-auto w-full rounded-t bg-primary/70" style={{ height: `${Math.max(3, (h.total / mx) * 36)}px` }} /><span className="text-[10px] capitalize text-muted-foreground">{h.label}</span></div>; })}</div>}
            </>
          )}
        </div>
      ));
    case "diagnosis":
      return !r.enoughData ? <Empty /> : (
        <>
          <Row label="Renda média mensal"><Money value={r.baseline.income} /></Row>
          <Row label="Gasto médio mensal"><Money value={r.baseline.expenses} /></Row>
          <Row label="Taxa de poupança">{r.savingsRate === null ? "—" : formatPercent(r.savingsRate)}</Row>
          <Row label="Fôlego do dinheiro em conta">{r.runwayMonths === null ? "—" : `${r.runwayMonths.toFixed(1).replace(".", ",")} mês(es)`}</Row>
          <Row label="Patrimônio líquido"><Money value={r.position.netWorth} /></Row>
          {r.strengths.length > 0 && <><p className="mt-3 text-xs font-semibold">Pontos fortes</p><ul className="mt-1 list-disc pl-5 text-sm">{r.strengths.map((s: string) => <li key={s}>{s}</li>)}</ul></>}
          {r.attention.length > 0 && <><p className="mt-3 text-xs font-semibold">Atenção</p><ul className="mt-1 list-disc pl-5 text-sm">{r.attention.map((s: string) => <li key={s}>{s}</li>)}</ul></>}
          <p className="mt-3 text-xs text-muted-foreground">Baseado em {r.baseline.months} mês(es) completos.</p>
        </>
      );
    case "action_plan":
      return r.length === 0 ? <Empty /> : <ol className="grid gap-3">{r.map((s: any, i: number) => <li key={s.id} className="flex gap-3"><span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/15 text-xs font-semibold text-primary">{i + 1}</span><span><b className="text-sm">{s.title}</b><br /><span className="text-xs text-muted-foreground">{s.detail}</span></span></li>)}</ol>;
    case "projection":
      return !r.enoughData ? <Empty /> : (
        <>
          <p className="mb-2 text-xs text-muted-foreground">Média dos últimos {r.basedOnMonths} mês(es) completos. É uma estimativa, não uma previsão.</p>
          {r.currentMonthPaceExpenses !== null && <Row label="Gasto estimado até o fim deste mês, no ritmo atual"><Money value={r.currentMonthPaceExpenses} /></Row>}
          {r.rows.map((m: any) => <Row key={m.label} label={<span className="capitalize">{m.label}</span>}>{m.net >= 0 ? "+" : "−"}<Money value={Math.abs(m.net)} /> <span className="text-muted-foreground">→ <Money value={m.endCash} /></span></Row>)}
        </>
      );
    case "patterns":
      return !r.enoughData ? <Empty text="Preciso de mais movimentações nos últimos 90 dias." /> : (
        <>
          <Row label="Ticket médio"><Money value={r.averageTicket} /></Row>
          {r.topWeekday && <Row label="Dia da semana que mais gasta"><span className="capitalize">{r.topWeekday.name}</span></Row>}
          <Row label="Início / meio / fim do mês"><Money value={r.monthParts.inicio} /> · <Money value={r.monthParts.meio} /> · <Money value={r.monthParts.fim} /></Row>
          {r.biggest && <Row label={`Maior gasto: ${r.biggest.description}`}><Money value={r.biggest.amount} /></Row>}
          {r.recurring.length > 0 && <p className="mt-3 mb-1 text-xs font-semibold">Despesas recorrentes</p>}
          {r.recurring.map((x: any) => <Row key={x.key} label={x.label}><Money value={x.averageAmount} /></Row>)}
          {r.topMerchants.length > 0 && <p className="mt-3 mb-1 text-xs font-semibold">Onde mais se repete</p>}
          {r.topMerchants.map((x: any) => <Row key={x.label} label={`${x.label} · ${x.count}x`}><Money value={x.total} /></Row>)}
        </>
      );
    case "advanced":
      return !r.enoughData ? <Empty /> : (
        <>
          {r.series.map((s: any) => <Row key={s.key} label={<span className="capitalize">{s.label}</span>}><Money value={s.income} /> − <Money value={s.expenses} /> {s.savingsRate !== null && <span className="text-muted-foreground">({Math.round(s.savingsRate * 100)}%)</span>}</Row>)}
          <p className="mt-3 text-xs text-muted-foreground">Gasto médio: <Money value={r.averageExpenses} />{r.bestMonth ? <> · melhor mês: <span className="capitalize">{r.bestMonth}</span></> : null}</p>
          {r.categoryTrend.map((c: any) => <Row key={c.name} label={c.name}><span className="text-muted-foreground">{c.values.map((v: number) => Math.round(v)).join(" · ")}</span></Row>)}
        </>
      );
  }
}

function Report({ item }: { item: Item }) {
  const userId = useUserId();
  const [open, setOpen] = useState(false);
  // Only asks the server when opened: ten analyses at once made this screen long and slow.
  const q = useQuery({ queryKey: ["plan-report", userId, item.kind], queryFn: () => getPlanReport({ data: { kind: item.kind } }), staleTime: 60_000, enabled: open });
  return (
    <div className="surface-card p-5">
      <button type="button" className="flex w-full items-center justify-between gap-3 text-left" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <h3 className="text-sm font-semibold">{item.title}</h3>
        <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden="true" />
      </button>
      {open && <div className="mt-3">{q.isPending ? <div className="h-16 animate-pulse rounded-xl bg-surface-3" /> : q.isError ? <Empty text="Não foi possível carregar agora." /> : <Body kind={item.kind} r={q.data?.result} />}</div>}
    </div>
  );
}

function Locked({ item }: { item: Item }) {
  const need = PLANS[FEATURE_MIN_PLAN[item.feature]].name;
  return (
    <Link to="/perfil" className="surface-card flex items-center gap-3 p-4 opacity-80">
      <Lock className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span className="min-w-0 flex-1"><b className="text-sm">{item.title}</b><br /><span className="text-xs text-muted-foreground">Incluído no plano {need}. Veja em Perfil &gt; Assinatura.</span></span>
    </Link>
  );
}

function Simulator() {
  const { data } = useFinanceData();
  const cats = (data?.categories ?? []).filter((c) => c.kind === "expense");
  const [catId, setCatId] = useState("");
  const [cut, setCut] = useState(10);
  const [extra, setExtra] = useState("");
  const [goalId, setGoalId] = useState("");
  const run = useMutation({
    mutationFn: () => runSimulation({ data: { categoryCuts: catId ? [{ categoryId: catId, pct: cut }] : [], extraMonthlyIncome: Math.max(0, Number(extra.replace(",", ".")) || 0), ...(goalId ? { goalId } : {}) } }),
  });
  const r = run.data;
  return (
    <div className="surface-card p-5">
      <h3 className="mb-3 text-sm font-semibold">Simulações com seus dados</h3>
      <div className="grid gap-3 text-sm">
        <label className="grid gap-1">Cortar gasto em
          <select className="rounded-xl border border-border bg-surface-2 p-2" value={catId} onChange={(e) => setCatId(e.target.value)}>
            <option value="">Nenhuma categoria</option>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        {catId && <label className="grid gap-1">Redução de {cut}%<input type="range" min={5} max={100} step={5} value={cut} onChange={(e) => setCut(Number(e.target.value))} /></label>}
        <label className="grid gap-1">Renda extra por mês (R$)<input inputMode="decimal" placeholder="0,00" className="rounded-xl border border-border bg-surface-2 p-2" value={extra} onChange={(e) => setExtra(e.target.value)} /></label>
        {(data?.goals ?? []).length > 0 && (
          <label className="grid gap-1">Meta para acompanhar
            <select className="rounded-xl border border-border bg-surface-2 p-2" value={goalId} onChange={(e) => setGoalId(e.target.value)}>
              <option value="">Nenhuma</option>
              {data?.goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
            </select>
          </label>
        )}
        <Button type="button" onClick={() => run.mutate()} disabled={run.isPending}>{run.isPending ? "Calculando…" : "Simular"}</Button>
      </div>
      {run.isError && <p className="mt-3 text-sm text-destructive">Não foi possível simular agora.</p>}
      {r && (!r.enoughData ? <p className="mt-3"><Empty /></p> : (
        <div className="mt-4">
          <Row label="Sobra mensal hoje (média)"><Money value={r.currentNet} /></Row>
          <Row label="Sobra mensal simulada"><Money value={r.newNet} /></Row>
          <Row label="Ganho por mês"><Money value={r.monthlyGain} /></Row>
          <Row label="Em 12 meses"><Money value={r.in12Months} /></Row>
          {r.goal && <Row label={`Meta "${r.goal.title}"`}>{r.goal.months === null ? "sem sobra para atingir" : r.goal.months === 0 ? "já concluída" : `${r.goal.months} mês(es)`}</Row>}
          <p className="mt-3 text-xs text-muted-foreground">Cálculo sobre a média dos seus últimos meses completos; não é promessa de resultado.</p>
        </div>
      ))}
    </div>
  );
}

/** Inteligência > "Análises do seu plano": unlocked items load on the server (plan checked there); locked ones point to Perfil > Assinatura. */
export function PlanAnalyses() {
  const userId = useUserId();
  const plan = useQuery(myPlanOptions(userId)).data;
  if (!plan) return null;
  const items = [...START, ...PRO];
  return (
    <section className="mt-8 border-t border-border pt-6">
      <SectionTitle title="Análises do seu plano" />
      <p className="mb-4 text-xs text-muted-foreground">Plano {PLANS[plan.plan].name}. Calculado com os seus registros, sem consumir respostas de IA.</p>
      <div className="grid gap-3">
        {items.map((it) => (planAllows(plan.plan, it.feature) ? <Report key={it.kind} item={it} /> : <Locked key={it.kind} item={it} />))}
        {planAllows(plan.plan, "simulations") ? <Simulator /> : <Locked item={{ kind: "projection", feature: "simulations", title: "Simulações com seus dados" }} />}
      </div>
    </section>
  );
}
