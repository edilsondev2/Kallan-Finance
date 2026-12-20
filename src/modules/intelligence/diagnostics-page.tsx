import type { ReactNode } from 'react';
import { ArrowDownLeft, ArrowUpRight, BarChart3, Info, Lightbulb, Repeat, Scale } from 'lucide-react';
import { Page } from '@/components/kallan/page';
import { IaHero } from '@/components/kallan/ia-hero';
import { Money } from '@/components/kallan/money';
import { DemoBadge } from '@/components/kallan/badges';
import { ProgressBar } from '@/components/kallan/progress-bar';
import { useFinanceData } from '@/modules/finance/queries';
import { monthSummary, monthKeyOf, categoryBreakdown, recurringExpenses, generateInsights, dataQuality } from '@/modules/finance/calculations';
import { PlanAnalyses } from '@/modules/plans/plan-analyses';
import { monthLabel, formatDateTime } from '@/lib/format';

function Block({ title, icon: Icon, children }: { title: string; icon: typeof Lightbulb; children: ReactNode }) {
  return (
    <section className="rounded-3xl border border-border bg-surface p-5">
      <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold"><span className="flex size-8 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon className="size-4" /></span>{title}</h2>
      {children}
    </section>
  );
}

export function DiagnosticsPage() {
  const { data, mode } = useFinanceData();
  if (!data) return null;
  const now = new Date(), ref = monthKeyOf(now);
  const month = monthSummary(data.transactions, ref);
  const cats = categoryBreakdown(data.transactions, data.categories, ref);
  const recurring = recurringExpenses(data.transactions, ref);
  const insights = generateInsights(data, ref);
  const quality = dataQuality(data);
  const status = mode === 'demo' ? 'Referência ilustrativa' : quality.lastUpdate ? `Atualizado em ${formatDateTime(quality.lastUpdate)}` : 'Sem registros financeiros';
  const tiles = [
    { label: 'Entradas', value: month.income, icon: ArrowDownLeft, tone: 'text-emerald-400 bg-emerald-400/10' },
    { label: 'Saídas', value: month.expenses, icon: ArrowUpRight, tone: 'text-rose-400 bg-rose-400/10' },
    { label: 'Resultado', value: month.result, icon: Scale, tone: 'text-primary bg-primary/10' },
  ];
  return (
    <Page>
      <IaHero icon={BarChart3} eyebrow="Kallan IA" title="Relatórios e análises" text="Um olhar claro sobre os números que você já registrou, calculado sem IA e sem gastar respostas do seu plano.">
        <p className="text-xs text-muted-foreground">{status} · {quality.transactionCount} movimentações</p>
        {quality.missing.length > 0 && <p className="mt-1 flex items-start gap-1.5 text-xs text-warning"><Info className="mt-0.5 size-3.5 shrink-0" /> Ainda faltam dados de {quality.missing.join(', ')}.</p>}
      </IaHero>
      {mode === 'demo' && <div className="mb-5"><DemoBadge /></div>}

      <h2 className="text-label mb-3 text-muted-foreground">{monthLabel(now)}</h2>
      <div className="mb-4 grid grid-cols-3 gap-3">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-2xl border border-border bg-surface p-4">
            <span className={`mb-3 flex size-8 items-center justify-center rounded-xl ${t.tone}`}><t.icon className="size-4" /></span>
            <p className="text-xs text-muted-foreground">{t.label}</p>
            <Money value={t.value} className="mt-1 block text-base font-semibold sm:text-xl" />
          </div>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Block title="Onde o dinheiro foi" icon={BarChart3}>
          {cats.length ? cats.slice(0, 4).map((c) => (
            <div key={c.categoryId ?? 'none'} className="mb-4 last:mb-0">
              <div className="mb-1.5 flex justify-between gap-3 text-sm"><span>{c.name}</span><Money value={c.total} /></div>
              <ProgressBar value={c.share} />
            </div>
          )) : <p className="text-sm text-muted-foreground">Sem saídas registradas neste mês.</p>}
        </Block>
        <Block title="O que os registros mostram" icon={Lightbulb}>
          {insights.length ? insights.map((i) => (
            <div key={i.id} className="mb-4 border-l-2 border-primary pl-3 last:mb-0">
              <h3 className="text-sm font-semibold">{i.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{i.explanation}</p>
            </div>
          )) : <p className="text-sm leading-relaxed text-muted-foreground">Ainda não há histórico suficiente para afirmar mudanças nos seus hábitos.</p>}
        </Block>
        <Block title="Despesas recorrentes" icon={Repeat}>
          {recurring.length ? recurring.map((r) => (
            <div key={r.key} className="flex items-center gap-3 border-b border-border py-3 last:border-0 last:pb-0 first:pt-0">
              <div className="min-w-0 flex-1"><h3 className="truncate text-sm">{r.label}</h3><p className="text-xs text-muted-foreground">Presente em {r.months} dos últimos 3 meses</p></div>
              <Money value={r.averageAmount} className="text-sm" />
            </div>
          )) : <p className="text-sm text-muted-foreground">Nenhuma recorrência confirmada nos registros disponíveis.</p>}
        </Block>
      </div>

      <PlanAnalyses />
    </Page>
  );
}
