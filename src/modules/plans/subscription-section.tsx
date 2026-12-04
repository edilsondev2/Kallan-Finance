import { useQuery } from "@tanstack/react-query";
import { Check, Sparkles } from "lucide-react";
import { SectionTitle } from "@/components/kallan/page";
import { ProgressBar } from "@/components/kallan/progress-bar";
import { useUserId } from "@/modules/auth/auth-context";
import { cn } from "@/lib/utils";
import { PLANS, PLAN_ORDER } from "./plans";
import { myPlanOptions } from "./plan-queries";

const price = (n: number) => (n === 0 ? "R$ 0" : `R$ ${n.toFixed(2).replace(".", ",")}`);
const day = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "long" });

/** Perfil > Assinatura: current plan, this cycle's AI use and the three plans. Paid plans show as "em breve": nothing is purchasable yet. */
export function SubscriptionSection() {
  const userId = useUserId();
  const q = useQuery(myPlanOptions(userId));
  const ent = q.data;
  return (
    <section className="mt-8 max-w-xl border-t border-border pt-6" aria-labelledby="assinatura-title">
      <SectionTitle title="Assinatura" />
      <span id="assinatura-title" className="sr-only">Assinatura</span>
      {ent ? (
        <div className="surface-card mb-5 p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted-foreground">Seu plano</p>
              <p className="text-xl font-semibold">{PLANS[ent.plan].name}</p>
            </div>
            <Sparkles className="size-5 text-primary" aria-hidden="true" />
          </div>
          <div className="mt-4">
            <div className="mb-2 flex justify-between text-sm">
              <span>Respostas da Kallan Intelligence</span>
              <span className="tabular-nums">{ent.aiUsed} de {ent.aiLimit}</span>
            </div>
            <ProgressBar value={ent.aiLimit ? ent.aiUsed / ent.aiLimit : 0} tone={ent.aiRemaining === 0 ? "negative" : ent.aiRemaining <= 1 ? "warning" : "primary"} />
            <p className="mt-2 text-xs text-muted-foreground">Renova em {day(ent.cycleEnd)}. Só conta resposta entregue; erros e histórico não consomem.</p>
          </div>
        </div>
      ) : q.isError ? (
        <p className="mb-5 text-sm text-muted-foreground">Não foi possível carregar seu plano agora.</p>
      ) : (
        <div className="surface-card mb-5 h-28 animate-pulse" aria-hidden="true" />
      )}
      <div className="grid gap-3">
        {PLAN_ORDER.map((id) => {
          const p = PLANS[id];
          const current = ent?.plan === id;
          return (
            <div key={id} className={cn("surface-card p-5", current && "ring-2 ring-primary")}>
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-base font-semibold">{p.name}</h3>
                <p className="text-sm"><b className="text-lg">{price(p.priceBrl)}</b>{p.priceBrl > 0 && <span className="text-muted-foreground">/mês</span>}</p>
              </div>
              <ul className="mt-3 grid gap-2 text-sm">
                {p.highlights.map((h) => (
                  <li key={h} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" /><span>{h}</span></li>
                ))}
              </ul>
              <p className={cn("mt-4 text-xs", current ? "font-semibold text-primary" : "text-muted-foreground")}>
                {current ? "Seu plano atual" : id === "free" ? "Incluído em todas as contas" : "Contratação em breve"}
              </p>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">O Open Finance é completo em todos os planos, sem limite de instituições.</p>
    </section>
  );
}
