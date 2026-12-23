import type { ReactNode } from 'react';
import { BarChart3, Info, Lightbulb, Repeat } from 'lucide-react';
import { Page } from '@/components/kallan/page';
import { IaHero } from '@/components/kallan/ia-hero';
import { Money } from '@/components/kallan/money';
import { DemoBadge } from '@/components/kallan/badges';
import { useFinanceData } from '@/modules/finance/queries';
import { healthIndicators } from '@/modules/finance/health';
import { monthKeyOf, recurringExpenses, generateInsights, dataQuality } from '@/modules/finance/calculations';
import { PlanAnalyses } from '@/modules/plans/plan-analyses';
import { formatDateTime } from '@/lib/format';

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
  const recurring = recurringExpenses(data.transactions, ref);
  const insights = generateInsights(data, ref);
  const quality = dataQuality(data);
  const health = healthIndicators(data, now);
  const status = mode === 'demo' ? 'Referência ilustrativa' : quality.lastUpdate ? `Atualizado em ${formatDateTime(quality.lastUpdate)}` : 'Sem registros financeiros';
  return (
    <Page>
      <IaHero icon={BarChart3} eyebrow="Kallan IA" title="Relatórios e análises" text="Um olhar claro sobre os números que você já registrou, calculado sem IA e sem gastar respostas do seu plano.">
        <p className="text-xs text-muted-foreground">{status} · {quality.transactionCount} movimentações</p>
        {quality.missing.length > 0 && <p className="mt-1 flex items-start gap-1.5 text-xs text-warning"><Info className="mt-0.5 size-3.5 shrink-0" /> Ainda faltam dados de {quality.missing.join(', ')}.</p>}
      </IaHero>
      {mode === 'demo' && <div className="mb-5"><DemoBadge /></div>}

      <h2 className="text-label mb-3 text-muted-foreground">Saúde financeira</h2>
      {health.length ? (
        <div className="mb-4 grid gap-3 sm:grid-cols-2">
          {health.map((h) => (
            <div key={h.id} className="rounded-2xl border border-border bg-surface p-4">
              <p className="text-xs text-muted-foreground">{h.label}</p>
              <p className={`mt-1 text-2xl font-bold ${h.tone === 'good' ? 'text-emerald-400' : h.tone === 'ok' ? 'text-primary' : h.tone === 'warn' ? 'text-amber-400' : 'text-rose-400'}`}>{h.value}</p>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{h.hint}</p>
            </div>
          ))}
        </div>
      ) : (
        <p className="mb-4 rounded-2xl border border-border bg-surface p-4 text-sm text-muted-foreground">Com pelo menos um mês de entradas e gastos registrados (e uma conta conectada), eu calculo sua reserva de emergência, quanto da renda já está comprometida e quanto você guarda.</p>
      )}
      <p className="mb-6 text-[11px] leading-relaxed text-muted-foreground">Referências comuns de educação financeira, calculadas só com os seus registros. Não são recomendação de investimento nem garantia.</p>

      <div className="grid gap-4 md:grid-cols-2">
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
