import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Check, ChevronRight, Crown, Rocket, Sparkles } from "lucide-react";
import { useUserId } from "@/modules/auth/auth-context";
import { cn } from "@/lib/utils";
import { PLANS, PLAN_ORDER, type PlanId } from "./plans";
import { myPlanOptions } from "./plan-queries";

const price = (n: number) => (n === 0 ? "R$ 0" : `R$ ${n.toFixed(2).replace(".", ",")}`);
const day = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "long" });
const ICON: Record<PlanId, typeof Sparkles> = { free: Sparkles, start: Rocket, pro: Crown };
const ACCENT: Record<PlanId, string> = { free: "#2dd4bf", start: "#8b6bff", pro: "#f5b73d" };
const TAGLINE: Record<PlanId, string> = { free: "Para começar com tudo organizado", start: "Entenda para onde seu dinheiro vai", pro: "Planeje o futuro com seus próprios números" };

/** Button under the e-mail in Perfil: shows the current plan and opens the full-screen plans page. Nothing here sells anything yet. */
export function PlansButton() {
  const userId = useUserId();
  const [open, setOpen] = useState(false);
  const plan = useQuery(myPlanOptions(userId)).data?.plan ?? "free";
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-primary/15 px-3.5 py-1.5 text-xs font-semibold text-primary">
        <Crown className="size-3.5" aria-hidden="true" /> Plano {PLANS[plan].name} · Planos <ChevronRight className="size-3.5" aria-hidden="true" />
      </button>
      {open && <PlansScreen onClose={() => setOpen(false)} />}
    </>
  );
}

function PlansScreen({ onClose }: { onClose: () => void }) {
  const userId = useUserId();
  const q = useQuery(myPlanOptions(userId));
  const ent = q.data;
  const [sel, setSel] = useState<PlanId>(ent?.plan ?? "free");
  useEffect(() => { if (ent) setSel(ent.plan); }, [ent?.plan]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [onClose]);

  const p = PLANS[sel];
  const Icon = ICON[sel];
  const accent = ACCENT[sel];
  const current = ent?.plan === sel;
  const ratio = ent && ent.aiLimit ? Math.min(1, ent.aiUsed / ent.aiLimit) : 0;
  return (
    <div role="dialog" aria-modal="true" aria-label="Planos" className="fixed inset-0 z-[80] overflow-y-auto bg-black text-white" style={{ background: "radial-gradient(120% 42% at 50% 108%, rgba(124,77,255,.34), rgba(76,44,190,.12) 48%, transparent 72%), #000" }}>
      <div className="mx-auto flex min-h-full max-w-xl flex-col px-5 pb-10 pt-[max(env(safe-area-inset-top),16px)]">
        <header className="flex items-center gap-3 py-3">
          <button type="button" onClick={onClose} aria-label="Voltar" className="grid size-10 place-items-center rounded-full bg-white/10"><ArrowLeft className="size-5" /></button>
          <h1 className="text-lg font-semibold">Planos</h1>
        </header>

        {ent && (
          <div className="mt-2 flex items-center gap-4 rounded-3xl border border-white/10 bg-white/[.05] p-4">
            <svg viewBox="0 0 36 36" className="size-16 shrink-0" aria-hidden="true">
              <circle cx="18" cy="18" r="15" fill="none" strokeWidth="4" stroke="rgba(255,255,255,.12)" />
              <circle cx="18" cy="18" r="15" fill="none" strokeWidth="4" strokeLinecap="round" stroke={ent.aiRemaining === 0 ? "#fb7185" : "#a78bfa"} strokeDasharray={`${ratio * 94.2} 94.2`} transform="rotate(-90 18 18)" style={{ transition: "stroke-dasharray .7s ease" }} />
              <text x="18" y="21.5" textAnchor="middle" fontSize="9" fontWeight="700" fill="#fff">{ent.aiRemaining}</text>
            </svg>
            <div className="min-w-0">
              <p className="text-sm font-semibold">{ent.aiRemaining} de {ent.aiLimit} respostas de IA restantes</p>
              <p className="mt-0.5 text-xs text-white/60">Seu plano: {PLANS[ent.plan].name}. Renova em {day(ent.cycleEnd)}. Só conta resposta entregue.</p>
            </div>
          </div>
        )}

        <div role="tablist" aria-label="Escolha um plano" className="mt-5 grid grid-cols-3 gap-1 rounded-full bg-white/10 p-1">
          {PLAN_ORDER.map((id) => (
            <button key={id} type="button" role="tab" aria-selected={sel === id} onClick={() => setSel(id)} className={cn("rounded-full py-2.5 text-sm font-semibold transition", sel === id ? "bg-white text-black" : "text-white/70")}>{PLANS[id].name}</button>
          ))}
        </div>

        <div key={sel} className="relative mt-5 overflow-hidden rounded-[28px] border p-6 [animation:k-up_.35s_both]" style={{ borderColor: `${accent}55`, background: `linear-gradient(160deg, ${accent}2e, rgba(255,255,255,.03) 55%)` }}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest" style={{ color: accent }}>{current ? "Seu plano atual" : `Plano ${p.name}`}</p>
              <p className="mt-2 text-sm text-white/70">{TAGLINE[sel]}</p>
            </div>
            <span className="grid size-12 place-items-center rounded-2xl" style={{ background: `${accent}33`, color: accent }}><Icon className="size-6" /></span>
          </div>
          <p className="mt-5 text-5xl font-bold tracking-tight">{price(p.priceBrl)}<span className="text-base font-medium text-white/60">{p.priceBrl > 0 ? " /mês" : ""}</span></p>
          <p className="mt-1 text-sm font-semibold" style={{ color: accent }}>{p.aiPerMonth} respostas de IA por mês</p>
          <ul className="mt-5 grid gap-3 text-[15px]">
            {p.highlights.map((h) => (
              <li key={h} className="flex gap-3"><span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full" style={{ background: `${accent}33`, color: accent }}><Check className="size-3.5" aria-hidden="true" /></span><span>{h}</span></li>
            ))}
          </ul>
          <button type="button" disabled className="mt-6 w-full rounded-2xl py-3.5 text-sm font-semibold disabled:opacity-100" style={current ? { background: "rgba(255,255,255,.1)", color: "#fff" } : { background: "rgba(255,255,255,.08)", color: "rgba(255,255,255,.6)" }}>
            {current ? "Plano ativo" : sel === "free" ? "Incluído em todas as contas" : "Contratação em breve"}
          </button>
        </div>

        <p className="mt-5 text-center text-xs text-white/50">O Open Finance é completo em todos os planos.<br />Valores mensais. A contratação dos planos pagos ainda não está disponível.</p>
      </div>
    </div>
  );
}
