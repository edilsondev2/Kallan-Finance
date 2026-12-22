import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { ArrowLeft, Loader2, Mail, ShieldCheck, Sparkles, Target, Wallet } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { LegalLink } from "@/components/kallan/legal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { KallanLogo } from "@/components/kallan/logo";
import { AuthStage } from "@/components/kallan/stage";
import { useAuth } from "@/modules/auth/auth-context";
import { formatCpf, isValidCpf, onlyDigits } from "@/modules/open-finance/calculations";

const searchSchema = z.object({ mode: z.enum(["entrar", "criar"]).optional() });

export const Route = createFileRoute("/auth")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Entrar ou criar conta — Kallan Finance" },
      { name: "description", content: "Acesse sua conta Kallan Finance ou crie uma nova em poucos segundos." },
      { property: "og:title", content: "Entrar — Kallan Finance" },
      { property: "og:description", content: "Acesse sua conta Kallan Finance." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

const emailSchema = z.string().trim().email("Digite um e-mail válido").max(255);
const passwordSchema = z
  .string()
  .min(10, "A senha precisa ter pelo menos 10 caracteres")
  .max(72, "Senha muito longa")
  .regex(/[A-Za-z]/, "Inclua pelo menos uma letra")
  .regex(/[0-9]/, "Inclua pelo menos um número");
const nameSchema = z.string().trim().min(2, "Digite seu nome").max(80, "Nome muito longo").refine((v) => v.split(/\s+/).filter((w) => w.length > 1).length >= 2, "Digite o nome completo, como está no CPF");

type View = "entrar" | "criar" | "recuperar" | "verifique";

function AppleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden="true">
      <path d="M16.37 12.62c-.03-2.72 2.22-4.03 2.32-4.09-1.26-1.85-3.23-2.1-3.93-2.13-1.67-.17-3.26.98-4.11.98-.85 0-2.15-.96-3.54-.93-1.82.03-3.5 1.06-4.44 2.69-1.89 3.28-.48 8.14 1.36 10.8.9 1.3 1.97 2.76 3.38 2.71 1.36-.05 1.87-.88 3.51-.88 1.64 0 2.1.88 3.54.85 1.46-.02 2.39-1.33 3.28-2.64 1.03-1.51 1.46-2.97 1.48-3.05-.03-.01-2.84-1.09-2.85-4.31ZM13.68 4.6c.75-.91 1.25-2.17 1.11-3.43-1.08.04-2.38.72-3.15 1.62-.69.8-1.3 2.08-1.14 3.31 1.2.09 2.43-.61 3.18-1.5Z" />
    </svg>
  );
}

function GoogleIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true" className="size-[18px]">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
    </svg>
  );
}

function AuthPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const [view, setView] = useState<View>(search.mode ?? "entrar");
  const [name, setName] = useState("");
  const [cpf, setCpf] = useState("");
  const [declared, setDeclared] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const { user, ready } = useAuth();

  // Already signed in (or returning from Google): go straight to the app.
  useEffect(() => {
    if (ready && user) navigate({ to: "/inicio", replace: true });
  }, [ready, user, navigate]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const em = emailSchema.safeParse(email);
    if (!em.success) errs["email"] = em.error.issues[0]?.message ?? "E-mail inválido";
    if (view === "criar") {
      const n = nameSchema.safeParse(name);
      if (!n.success) errs["name"] = n.error.issues[0]?.message ?? "Nome inválido";
      if (!isValidCpf(cpf)) errs["cpf"] = "CPF inválido. Confira os números.";
      else if (!declared) errs["cpf"] = "Confirme que o CPF é seu para continuar.";
      const p = passwordSchema.safeParse(password);
      if (!p.success) errs["password"] = p.error.issues[0]?.message ?? "Senha inválida";
    } else if (view === "entrar" && !password) {
      errs["password"] = "Digite sua senha";
    }
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setBusy(true);
    try {
      if (view === "criar") {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: window.location.origin + "/onboarding", data: { display_name: name.trim().split(/\s+/)[0], full_name: name.trim().replace(/\s+/g, " "), signup_cpf: onlyDigits(cpf), signup_cpf_declared_at: new Date().toISOString() } },
        });
        if (error) throw error;
        if (data.session) navigate({ to: "/onboarding" });
        else setView("verifique");
      } else if (view === "entrar") {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) {
          if (error.message.toLowerCase().includes("confirm")) throw new Error("Confirme seu e-mail pelo link que enviamos antes de entrar.");
          throw new Error("E-mail ou senha incorretos.");
        }
        navigate({ to: "/inicio" });
      } else if (view === "recuperar") {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        toast.success("Se houver uma conta com este e-mail, enviaremos um link para redefinir a senha.");
        setView("entrar");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Não foi possível concluir. Tente novamente.";
      toast.error(msg.includes("already registered") ? "Este e-mail já tem uma conta. Tente entrar." : msg);
    } finally {
      setBusy(false);
    }
  }

  async function onSocial(provider: "google" | "apple") {
    const label = provider === "google" ? "o Google" : "a Apple";
    setBusy(true);
    // Own Supabase project (VITE_AUTH_PROVIDER=supabase): sign-in runs straight through Supabase Auth with the project's own provider credentials.
    // Default (Lovable Cloud): Lovable's managed sign-in.
    if (import.meta.env["VITE_AUTH_PROVIDER"] === "supabase") {
      const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: window.location.origin + "/auth" } });
      if (error) {
        toast.error(`Não foi possível entrar com ${label}.`);
        setBusy(false);
      }
      return;
    }
    const result = await lovable.auth.signInWithOAuth(provider, { redirect_uri: window.location.origin + "/auth" });
    if (result.error) {
      toast.error(`Não foi possível entrar com ${label}.`);
      setBusy(false);
      return;
    }
    if (result.redirected) return;
    navigate({ to: "/inicio" });
  }

  const titles: Record<View, [string, string]> = {
    entrar: ["Bem-vindo de volta", "Entre para ver sua vida financeira em um só lugar."],
    criar: ["Crie sua conta", "Só o essencial: nome, e-mail e senha."],
    recuperar: ["Recuperar senha", "Enviaremos um link seguro para o seu e-mail."],
    verifique: ["Confirme seu e-mail", "Enviamos um link de confirmação. Abra-o para ativar sua conta."],
  };

  return (
    <AuthStage>
      <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
        <aside className="relative hidden lg:flex lg:flex-col lg:justify-between lg:p-12">
          <Link to="/" className="k-up">
            <KallanLogo />
          </Link>
          <div className="relative max-w-md">
            <p className="text-label k-up" style={{ "--n": 1 } as React.CSSProperties}>
              Kallan Finance
            </p>
            <p className="k-up mt-3 font-display text-5xl font-semibold leading-[1.05] tracking-tight" style={{ "--n": 2 } as React.CSSProperties}>
              Seu dinheiro. Seu negócio. <span className="k-shine">Seu próximo passo.</span>
            </p>
            <div className="mt-10 flex flex-wrap gap-3">
              <span className="k-fchip" style={{ "--d": "0s" } as React.CSSProperties}>
                <Wallet /> Contas em um só lugar
              </span>
              <span className="k-fchip" style={{ "--d": "1.2s" } as React.CSSProperties}>
                <Target /> Metas que avançam
              </span>
              <span className="k-fchip" style={{ "--d": "2.4s" } as React.CSSProperties}>
                <Sparkles /> Kallan Intelligence
              </span>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">Plataforma independente de gestão e inteligência financeira.</p>
        </aside>

        <main className="relative flex flex-col px-5 py-6 sm:px-10">
          <div className="relative flex items-center justify-between lg:hidden">
            <Link to="/">
              <KallanLogo />
            </Link>
          </div>
          <div className="relative mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-8">
            <div className="k-auth-card k-up">
              {view !== "entrar" && view !== "criar" && (
                <button onClick={() => setView("entrar")} className="press mb-5 inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
                  <ArrowLeft className="size-4" /> Voltar para entrar
                </button>
              )}

              {(view === "entrar" || view === "criar") && (
                <div className="k-tabs mb-7" role="tablist" data-on={view}>
                  {(["entrar", "criar"] as const).map((v) => (
                    <button
                      key={v}
                      type="button"
                      role="tab"
                      aria-selected={view === v}
                      onClick={() => {
                        setView(v);
                        setErrors({});
                      }}
                      className="press"
                    >
                      {v === "entrar" ? "Entrar" : "Criar conta"}
                    </button>
                  ))}
                </div>
              )}

              <div key={view} className="k-swap">
                <h1 className="font-display text-3xl font-semibold tracking-tight">{titles[view][0]}</h1>
                <p className="mt-2 text-sm text-muted-foreground">{titles[view][1]}</p>

                {view === "verifique" ? (
                  <div className="mt-8 flex flex-col items-center text-center">
                    <div className="k-orbit">
                      <i />
                      <span>
                        <Mail />
                      </span>
                    </div>
                    <p className="mt-6 text-sm text-muted-foreground">
                      Enviamos para <span className="text-foreground">{email}</span>. Depois de confirmar, você volta direto para o app.
                    </p>
                  </div>
                ) : (
                  <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
                    {view === "criar" && (
                      <>
                        <Field id="name" label="Nome completo" error={errors["name"]} hint="Como está no seu CPF.">
                          <Input id="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!errors["name"]} placeholder="Maria da Silva" />
                        </Field>
                        <Field id="cpf" label="CPF" error={errors["cpf"]} hint="Pedimos uma única vez. Ele fica vinculado à sua conta e você não precisa digitar de novo ao conectar um banco ou assinar um plano.">
                          <Input id="cpf" inputMode="numeric" autoComplete="off" maxLength={14} value={cpf} onChange={(e) => setCpf(formatCpf(e.target.value))} aria-invalid={!!errors["cpf"]} placeholder="000.000.000-00" />
                        </Field>
                        <label className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
                          <input type="checkbox" checked={declared} onChange={(e) => setDeclared(e.target.checked)} className="mt-0.5 size-4 shrink-0" />
                          <span>Declaro que este CPF é meu. Depois de vinculado, ele não pode ser trocado pelo app.</span>
                        </label>
                      </>
                    )}
                    <Field id="email" label="E-mail" error={errors["email"]}>
                      <Input id="email" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!errors["email"]} placeholder="voce@email.com" />
                    </Field>
                    {view !== "recuperar" && (
                      <Field
                        id="password"
                        label="Senha"
                        error={errors["password"]}
                        hint={view === "criar" ? "Mínimo de 10 caracteres, com letras e números." : undefined}
                        extra={
                          view === "entrar" ? (
                            <button type="button" onClick={() => setView("recuperar")} className="text-xs text-brand hover:underline">
                              Esqueci minha senha
                            </button>
                          ) : null
                        }
                      >
                        <Input id="password" type="password" autoComplete={view === "criar" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={!!errors["password"]} placeholder="••••••••" />
                      </Field>
                    )}
                    {view === "criar" && (
                      <p className="text-center text-xs text-muted-foreground">
                        Ao criar a conta você concorda com os <LegalLink doc="termos">Termos de uso</LegalLink> e a <LegalLink doc="privacidade">Política de privacidade</LegalLink>.
                      </p>
                    )}
                    <Button type="submit" variant="hero" size="lg" className="w-full" disabled={busy}>
                      {busy && <Loader2 className="animate-spin" />}
                      {view === "entrar" ? "Entrar" : view === "criar" ? "Criar conta" : "Enviar link"}
                    </Button>
                  </form>
                )}

                {(view === "entrar" || view === "criar") && (
                  <>
                    <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
                      <span className="h-px flex-1 bg-border" /> ou <span className="h-px flex-1 bg-border" />
                    </div>
                    <div className="space-y-3">
                      <Button type="button" variant="secondary" size="lg" className="w-full" onClick={() => onSocial("google")} disabled={busy}>
                        <GoogleIcon /> Continuar com Google
                      </Button>
                      <Button type="button" variant="secondary" size="lg" className="w-full" onClick={() => onSocial("apple")} disabled={busy}>
                        <AppleIcon /> Continuar com Apple
                      </Button>
                    </div>
                  </>
                )}
              </div>
            </div>

            <p className="k-up mt-6 flex items-start gap-2 px-2 text-xs text-muted-foreground" style={{ "--n": 3 } as React.CSSProperties}>
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand" />
              O Kallan nunca pede senha bancária. Conexões com instituições acontecem apenas pelo canal oficial de cada instituição.
            </p>
          </div>
        </main>
      </div>
    </AuthStage>
  );
}

function Field({
  id,
  label,
  error,
  hint,
  extra,
  children,
}: {
  id: string;
  label: string;
  error?: string | undefined;
  hint?: string | undefined;
  extra?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <Label htmlFor={id} className="text-xs font-medium text-muted-foreground">
          {label}
        </Label>
        {extra}
      </div>
      {children}
      {error ? <p className="text-xs text-destructive">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
