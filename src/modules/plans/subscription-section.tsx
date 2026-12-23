import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Check, ChevronRight, Crown, Rocket, ShieldCheck, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LegalLink } from "@/components/kallan/legal";
import { useUserId } from "@/modules/auth/auth-context";
import { cn } from "@/lib/utils";
import friendsPhoto from "@/assets/plans/friends.jpg.asset.json";
import couplePhoto from "@/assets/plans/couple.jpg.asset.json";
import seasidePhoto from "@/assets/plans/seaside.jpg.asset.json";
import { PLANS, PLAN_ORDER, type PlanId } from "./plans";
import { getBilling, startCheckout, cancelSubscription, requestRefund } from "@/modules/billing/billing.functions";
import { isValidCpfCnpj } from "@/modules/billing/asaas.logic";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { myPlanOptions } from "./plan-queries";

const price = (n: number) => (n === 0 ? "R$ 0" : `R$ ${n.toFixed(2).replace(".", ",")}`);
const day = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "long" });
const ICON: Record<PlanId, typeof Sparkles> = { free: Sparkles, start: Rocket, pro: Crown };
const TAGLINE: Record<PlanId, string> = { free: "Para começar com tudo organizado", start: "Entenda para onde seu dinheiro vai", pro: "Planeje o futuro com seus próprios números" };
const PHOTOS = {
  free: { url: friendsPhoto.url, alt: "Amigos compartilhando um café em uma rua arborizada" },
  start: { url: couplePhoto.url, alt: "Casal aproveitando uma manhã na feira de flores" },
  pro: { url: seasidePhoto.url, alt: "Três amigos juntos em um restaurante à beira-mar" },
};

export function PlansButton() {
  const userId = useUserId();
  const [open, setOpen] = useState(false);
  const plan = useQuery(myPlanOptions(userId)).data?.plan ?? "free";
  return <>
    <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(true)} className="mt-3 rounded-full">
      <Crown aria-hidden="true" /> Plano {PLANS[plan].name} · Planos <ChevronRight aria-hidden="true" />
    </Button>
    {open && <PlansScreen onClose={() => setOpen(false)} />}
  </>;
}

function PlansScreen({ onClose }: { onClose: () => void }) {
  const userId = useUserId();
  const q = useQuery(myPlanOptions(userId));
  const ent = q.data;
  const [sel, setSel] = useState<PlanId>(ent?.plan ?? "free");
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (ent) setSel(ent.plan); }, [ent?.plan]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const previousFocus = document.activeElement;
    const dialog = dialogRef.current;
    dialog?.querySelector<HTMLButtonElement>('button')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key !== "Tab" || !dialog) return;
      const buttons = Array.from(dialog.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
      if (previousFocus instanceof HTMLElement) previousFocus.focus();
    };
  }, [onClose]);

  const p = PLANS[sel];
  const Icon = ICON[sel];
  const current = ent?.plan === sel;
  const ratio = ent && ent.aiLimit ? Math.min(1, ent.aiUsed / ent.aiLimit) : 0;
  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="plans-title" className="k-dark fixed inset-0 z-[80] overflow-y-auto bg-background text-foreground">
      <div className="relative pb-8">
        <header className="absolute inset-x-0 top-0 z-20 mx-auto flex max-w-5xl items-center justify-between px-5 pb-4 pt-[calc(env(safe-area-inset-top)+16px)] sm:px-8">
          <div className="flex items-center gap-3">
            <Button type="button" variant="ghost" size="icon" onClick={onClose} aria-label="Voltar" className="rounded-full border border-foreground/20 bg-background/35 backdrop-blur-md hover:bg-background/60"><ArrowLeft /></Button>
            <h1 id="plans-title" className="text-lg font-semibold tracking-normal">Planos</h1>
          </div>
          <span className="text-xs text-foreground/85">Kallan Finance</span>
        </header>

        <div role="tablist" aria-label="Escolha um plano" className="absolute inset-x-5 top-[calc(clamp(360px,60svh,560px)-64px)] z-20 mx-auto grid max-w-sm grid-cols-3 gap-1 rounded-full border border-foreground/20 bg-background/45 p-1 backdrop-blur-md sm:inset-x-8">
          {PLAN_ORDER.map((id) => <Button key={id} id={`plan-tab-${id}`} type="button" role="tab" aria-controls="plan-details" aria-selected={sel === id} tabIndex={sel === id ? 0 : -1} onClick={() => setSel(id)} onKeyDown={(e) => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
            e.preventDefault();
            const index = PLAN_ORDER.indexOf(id);
            const next = e.key === 'Home' ? PLAN_ORDER[0] : e.key === 'End' ? PLAN_ORDER[2] : PLAN_ORDER[(index + (e.key === 'ArrowRight' ? 1 : 2)) % 3];
            if (next) { setSel(next); document.getElementById(`plan-tab-${next}`)?.focus(); }
          }} variant={sel === id ? "default" : "ghost"} className={cn("h-10 rounded-full", sel !== id && "text-muted-foreground")}>{PLANS[id].name}</Button>)}
        </div>

        <section id="plan-details" role="tabpanel" aria-labelledby={`plan-tab-${sel}`}>
          <div key={sel} className="relative h-[clamp(360px,60svh,560px)] overflow-hidden motion-safe:animate-fade">
            <img src={PHOTOS[sel].url} alt={PHOTOS[sel].alt} className="absolute inset-0 h-full w-full object-cover object-[center_40%]" fetchPriority="high" />
            <div className="absolute inset-0 bg-[image:var(--plans-photo-shade)]" />
            <div className="absolute inset-x-0 bottom-0 mx-auto max-w-5xl px-5 pb-20 sm:px-8 sm:pb-24">
              <span className="mb-2 inline-flex items-center gap-2 text-xs font-medium text-foreground"><Icon className="size-4" /> Kallan {p.name}</span>
              <h2 className="max-w-sm text-2xl font-semibold leading-tight tracking-normal md:text-3xl">{TAGLINE[sel]}</h2>
            </div>
          </div>

          <div className="mx-auto max-w-5xl px-5 pt-5 sm:px-8 md:py-6">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold">Plano {p.name}</p>
              {current && <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><Check className="size-3.5" /> Seu plano atual</span>}
            </div>
            <p className="mt-3 flex flex-wrap items-baseline gap-2 font-display text-4xl font-semibold tabular">{price(p.priceBrl)}<span className="font-sans text-sm font-normal text-muted-foreground">{p.priceBrl > 0 ? "/mês" : "para começar"}</span></p>
            <p className="mt-3 flex items-center gap-2 text-sm text-brand"><Sparkles className="size-4" /> {p.aiPerMonth} respostas de IA por mês</p>
            <ul className="mt-5 grid gap-3 border-t border-border pt-5 text-sm leading-relaxed">
              {p.highlights.map((h) => <li key={h} className="flex gap-3"><Check className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden="true" /><span>{h}</span></li>)}
            </ul>
            {sel === "free" || current
              ? <Button type="button" variant="secondary" disabled className="mt-6 w-full disabled:opacity-100">{current ? "Plano ativo" : "Incluído em todas as contas"}</Button>
              : <Checkout plan={sel as "start" | "pro"} />}
          </div>
        </section>

        <div className="mx-auto max-w-5xl">
        {ent && <section aria-label="Consumo de inteligência artificial" className="mx-5 mt-6 border-y border-border py-4 sm:mx-8">
          <div className="flex items-center justify-between gap-3 text-xs"><span className="font-medium">Seu uso de IA · {PLANS[ent.plan].name}</span><span className="tabular text-muted-foreground">{ent.aiRemaining} de {ent.aiLimit} restantes</span></div>
          <svg viewBox="0 0 100 2" preserveAspectRatio="none" className="mt-3 h-1 w-full overflow-hidden rounded-full" aria-hidden="true"><path d="M0 1H100" stroke="var(--surface-3)" strokeWidth="2" /><path d={`M0 1H${ratio * 100}`} stroke={ent.aiRemaining === 0 ? "var(--destructive)" : "var(--brand)"} strokeWidth="2" /></svg>
          <p className="mt-2 text-xs text-muted-foreground">Renova em {day(ent.cycleEnd)}. Só conta resposta entregue.</p>
        </section>}
        <ManageBilling />
        {q.isError && <p role="alert" className="mx-5 mt-5 text-sm text-destructive">Não foi possível carregar seu plano atual. Tente novamente mais tarde.</p>}
        <footer className="px-5 pt-5 text-center sm:px-8">
          <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground"><ShieldCheck className="size-4 shrink-0" /> Open Finance completo em todos os planos.</p>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">Valores mensais. Pagamento por Pix, boleto ou cartão, processado pelo Asaas. Cancele quando quiser e, em até 7 dias após o pagamento, peça o reembolso aqui mesmo.<br /><LegalLink doc="termos">Termos de uso</LegalLink> · <LegalLink doc="privacidade">Política de privacidade</LegalLink> · <LegalLink doc="ia">Sobre a Kallan IA</LegalLink></p>
        </footer>
        </div>
      </div>
    </div>
  );
}

function Checkout({ plan }: { plan: "start" | "pro" }) {
  const userId = useUserId();
  const qc = useQueryClient();
  const bill = useQuery({ queryKey: ["billing", userId], queryFn: () => getBilling(), retry: false, staleTime: 0, refetchOnMount: "always", refetchOnWindowFocus: true });
  const linked = bill.data?.docMasked ?? null;
  const [asking, setAsking] = useState(false);
  const [doc, setDoc] = useState("");
  const [declared, setDeclared] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function go() {
    setErr("");
    if (!linked) {
      if (!isValidCpfCnpj(doc)) return setErr("CPF ou CNPJ inválido. Confira os números.");
      if (!declared) return setErr("Confirme que o documento é seu para continuar.");
    }
    setBusy(true);
    try { const r = await startCheckout({ data: linked ? { plan } : { plan, cpfCnpj: doc, declared } }); await qc.invalidateQueries({ queryKey: ["billing", userId] }); await qc.invalidateQueries({ queryKey: ["identity", userId] }); window.location.href = r.url; }
    catch (e) { setErr(e instanceof Error ? e.message : "Não foi possível iniciar o pagamento."); setBusy(false); void qc.invalidateQueries({ queryKey: ["billing", userId] }); }
  }
  if (!asking) return <Button type="button" className="mt-6 w-full" onClick={() => setAsking(true)}>Assinar {PLANS[plan].name} · {price(PLANS[plan].priceBrl)}/mês</Button>;
  return (
    <div className="mt-6 rounded-2xl border border-border p-4">
      {linked ? (
        <>
          <p className="text-sm font-medium">Cobrança no documento vinculado à sua conta</p>
          <p className="mt-2 rounded-xl bg-surface-2 px-3 py-2.5 text-sm tabular-nums">{linked}</p>
          <p className="mt-2 text-xs text-muted-foreground">Por segurança, o documento da cobrança fica ligado à sua conta e não pode ser trocado aqui. Para corrigir, fale com o suporte.</p>
        </>
      ) : (
        <>
          <label htmlFor="cpf" className="text-sm font-medium">Seu CPF ou CNPJ para a cobrança</label>
          <input id="cpf" inputMode="numeric" autoComplete="off" value={doc} onChange={(e) => setDoc(e.target.value)} placeholder="Somente números" className="mt-2 h-11 w-full rounded-xl border border-border bg-transparent px-3 text-sm" />
          <label className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
            <input type="checkbox" checked={declared} onChange={(e) => setDeclared(e.target.checked)} className="mt-0.5 size-4 shrink-0" />
            <span>Declaro que este CPF ou CNPJ é meu (ou da empresa que represento) e que sou o titular desta conta. Conferi os números: depois de gerar o pagamento ele fica vinculado à conta e não pode ser trocado.</span>
          </label>
          <p className="mt-2 text-xs text-muted-foreground">Usado só para emitir a cobrança no Asaas e evitar fraude. Você escolhe Pix, boleto ou cartão na próxima tela.</p>
        </>
      )}
      {err && <p role="alert" className="mt-2 text-sm text-destructive">{err}</p>}
      <div className="mt-3 flex gap-2"><Button type="button" variant="outline" onClick={() => setAsking(false)} disabled={busy}>Voltar</Button><Button type="button" className="flex-1" onClick={() => void go()} disabled={busy}>{busy ? "Abrindo pagamento…" : "Ir para o pagamento"}</Button></div>
    </div>
  );
}

function ManageBilling() {
  const userId = useUserId();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["billing", userId], queryFn: () => getBilling(), retry: false, staleTime: 30_000 });
  const [busy, setBusy] = useState<"" | "cancel" | "refund">("");
  const b = q.data;
  if (!b || !b.paid) return null;
  const done = async (fn: () => Promise<unknown>, kind: "cancel" | "refund", ok: string) => {
    setBusy(kind);
    try { await fn(); toast.success(ok); await qc.invalidateQueries(); } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível concluir."); } finally { setBusy(""); }
  };
  return (
    <section aria-label="Gerenciar assinatura" className="mx-5 mt-6 rounded-2xl border border-border p-4 sm:mx-8">
      <p className="text-sm font-semibold">Sua assinatura</p>
      {b.periodEnd && <p className="mt-1 text-xs text-muted-foreground">Acesso garantido até {day(b.periodEnd)}.</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {b.canCancel && <Button type="button" variant="outline" size="sm" disabled={!!busy} onClick={() => { if (window.confirm("Cancelar a assinatura? Você mantém o acesso até o fim do período já pago e nada mais é cobrado.")) void done(() => cancelSubscription(), "cancel", "Assinatura cancelada. Nada mais será cobrado."); }}>{busy === "cancel" ? "Cancelando…" : "Cancelar assinatura"}</Button>}
        {b.refundUntil && <Button type="button" variant="outline" size="sm" disabled={!!busy} onClick={() => { if (window.confirm("Pedir reembolso do último pagamento? Seu plano volta para o Free agora.")) void done(() => requestRefund(), "refund", "Reembolso solicitado. O valor volta pela mesma forma de pagamento."); }}>{busy === "refund" ? "Solicitando…" : `Pedir reembolso (até ${day(b.refundUntil)})`}</Button>}
      </div>
    </section>
  );
}
