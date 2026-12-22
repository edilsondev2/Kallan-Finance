import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { LegalLink } from "@/components/kallan/legal";
import { createPortal } from "react-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, ArrowLeft, ArrowLeftRight, Building2, Check, ChevronRight, Loader2, Search, ShieldCheck, SlidersHorizontal, X } from "lucide-react";
import { KallanGlyph } from "@/components/kallan/logo";
import { Button } from "@/components/ui/button";
import { useUserId } from "@/modules/auth/auth-context";
import { cn } from "@/lib/utils";
import type { OpenFinanceInstitution } from "./provider";
import { createConnectToken, listOpenFinanceInstitutions, openFinanceDiagnostics, registerConnection, startDirectConnection } from "./open-finance.functions";
import { formatCpf, isValidCpf, maskCpf } from "./calculations";
import { getIdentity } from "@/modules/account/identity.functions";
import { openMalvoWidget } from "./widget";
import { connectionsOptions } from "./queries";
import { ACTIVE_CONNECTION_STATUSES, MAX_CONNECTIONS } from "./limits";
import { InstitutionAvatar } from "@/components/kallan/institution-avatar";

type Step = "bank" | "review" | "authorizing" | "verifying" | "done" | "failed";

/** Brand light for the connect sheet. Falls back to the Kallan violet. */
const BRANDS: [string, string][] = [
  ["nubank", "#8a05be"], ["banco do brasil", "#ffcc00"], ["itau", "#ec7000"], ["bradesco", "#cc092f"], ["santander", "#ec0000"],
  ["caixa", "#0070af"], ["inter", "#ff7a00"], ["c6", "#8d8d95"], ["btg", "#1a4fa3"], ["sicoob", "#00a39a"], ["sicredi", "#3fa535"],
  ["picpay", "#21c25e"], ["mercado pago", "#00b1ea"], ["xp", "#e8c100"], ["safra", "#1d3f8a"], ["original", "#2bb24c"], ["neon", "#00d6d6"], ["next", "#00ff5f"], ["banrisul", "#1f5fb4"], ["bnb", "#e2231a"],
];
export function brandColor(name: string) {
  const n = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const hit = BRANDS.find(([k]) => new RegExp(`(^|[^a-z0-9])${k}([^a-z0-9]|$)`).test(n));
  return hit?.[1] ?? "#7c4dff";
}

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function ConnectFlow({ onClose }: { onClose: () => void }) {
  const userId = useUserId();
  const qc = useQueryClient();
  const listFn = useServerFn(listOpenFinanceInstitutions);
  const tokenFn = useServerFn(createConnectToken);
  const registerFn = useServerFn(registerConnection);
  const directFn = useServerFn(startDirectConnection);
  const diagFn = useServerFn(openFinanceDiagnostics);

  const [step, setStep] = useState<Step>("bank");
  const [picked, setPicked] = useState<OpenFinanceInstitution | null>(null);
  const [query, setQuery] = useState("");
  const [product, setProduct] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [testRun, setTestRun] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [failDetail, setFailDetail] = useState<string | null>(null);
  const [cpf, setCpf] = useState("");
  const [declared, setDeclared] = useState(false);
  const identity = useQuery({ queryKey: ["identity", userId], queryFn: () => getIdentity(), enabled: !!userId, staleTime: 60_000, retry: false });
  const linked = identity.data?.cpfReady === true;
  const cpfOk = linked || (isValidCpf(cpf) && declared);

  const mine = useQuery({ ...connectionsOptions(userId ?? ""), enabled: !!userId });
  const usedSlots = (mine.data ?? []).filter((c) => c.provider === "malvo" && (ACTIVE_CONNECTION_STATUSES as readonly string[]).includes(c.status)).length;
  const institutions = useQuery({ queryKey: ["of-institutions", userId], queryFn: () => listFn(), staleTime: 5 * 60_000 });
  const all = institutions.data ?? [];
  const noneListed = institutions.isSuccess && all.length === 0;
  const diag = useQuery({ queryKey: ["of-diagnostics", userId], queryFn: () => diagFn(), enabled: noneListed || institutions.isError, staleTime: 60_000 });
  const products = useMemo(() => [...new Set(all.flatMap((i) => i.products))], [all]);
  const shown = useMemo(() => {
    const q = norm(query.trim());
    return all.filter((i) => (!q || norm(i.name).includes(q)) && (!product || i.products.includes(product)));
  }, [all, query, product]);

  const sheetOpen = step !== "bank";
  const bank = picked ? brandColor(picked.name) : "#7c4dff";
  const back = () => {
    if (step === "verifying") return;
    // While waiting for the authorization window the user can always give up and go back to the review card.
    if (step === "authorizing") setStep("review");
    else if (step === "review") setStep("bank");
    else onClose();
  };

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && back();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  async function verify(itemId: string) {
    setStep("verifying");
    try {
      const row = await registerFn({ data: { itemId } });
      await Promise.all([qc.invalidateQueries({ queryKey: ["of-connections", userId] }), qc.invalidateQueries({ queryKey: ["finance", userId] })]);
      setResult(row.status);
      setTestRun(row.sandbox);
      const sy = row.sync;
      setSummary(sy ? `Importamos ${sy.accounts} conta(s), ${sy.cards} cartão(ões), ${sy.invoices} fatura(s), ${sy.investments} investimento(s) e ${sy.transactions} movimentação(ões).${sy.warnings.length ? ` Avisos: ${sy.warnings.join("; ")}.` : ""}` : row.syncError);
      const imported = !!sy && sy.accounts + sy.cards + sy.investments + sy.transactions > 0;
      const bad = (row.status === "failed" && !imported) || row.status === "consent_expired";
      setFailDetail(bad ? `Situação na Malvo: ${row.providerStatus}${row.providerExecution ? ` / ${row.providerExecution}` : ""}.${row.syncError ? ` ${row.syncError}` : ""}` : null);
      setStep(bad ? "failed" : "done");
    } catch (e) {
      setFailDetail(`Erro ao registrar a conexão: ${e instanceof Error ? e.message : "desconhecido"}.`);
      setStep("failed");
    }
  }

  async function proceed() {
    if (!picked) return;
    setStep("authorizing");
    try {
      // With a valid CPF the connection starts here and the user goes straight to the institution (no provider screen).
      if (cpfOk && window.location.protocol === "https:") {
        const direct = await directFn({ data: { institutionId: picked.id, origin: window.location.origin, ...(linked ? {} : { cpf, declared }) } });
        if (direct.authUrl) {
          setCpf("");
          void qc.invalidateQueries({ queryKey: ["identity", userId] });
          try { localStorage.setItem("kf-of-connecting", String(Date.now())); } catch { /* ignore */ }
          window.location.assign(direct.authUrl);
          return;
        }
        // Could not start directly: fall back to the Malvo window below.
      }
      const { connectToken } = await tokenFn({ data: { institutionId: picked.id, origin: window.location.protocol === "https:" ? window.location.origin : undefined } });
      let finished = false;
      await openMalvoWidget({
        connectToken,
        connectorId: Number(picked.id) || undefined,
        includeSandbox: picked.sandbox === true,
        onSuccess: (itemId) => { finished = true; void verify(itemId); },
        onError: () => { finished = true; setFailDetail("A janela da Malvo informou um erro."); setStep("failed"); },
        // onClose also fires on success, and may arrive just before onSuccess: wait a moment before falling back to the review card.
        onClose: () => { window.setTimeout(() => { if (!finished) setStep("review"); }, 2500); },
      });
    } catch (e) {
      setFailDetail(`Erro ao iniciar a conexão: ${e instanceof Error ? e.message : "desconhecido"}.`);
      setStep("failed");
    }
  }

  const stepIndex = step === "bank" ? 0 : step === "review" ? 1 : 2;
  const sheetLabel = { review: "Conectar conta", authorizing: "Aguardando autorização", verifying: "Verificando conexão", done: "Conexão registrada", failed: "Falha na conexão", bank: "" }[step];

  return createPortal(
    <div className="k-cn" role="dialog" aria-modal="true" aria-label="Conectar instituição">
      <div className="k-px" aria-hidden="true" />
      <div className="k-cn-col">
        <header className="k-cn-head">
          <Button variant="ghost" type="button" className="k-icon-btn" onClick={() => (sheetOpen ? back() : onClose())} aria-label={sheetOpen ? "Voltar" : "Fechar"}>
            {sheetOpen ? <ArrowLeft /> : <X />}
          </Button>
          <div className="k-cn-steps" role="progressbar" aria-valuemin={1} aria-valuemax={3} aria-valuenow={stepIndex + 1} aria-label={`Etapa ${stepIndex + 1} de 3`}>
            {[0, 1, 2].map((i) => (
              <i key={i} className={cn(i <= stepIndex && "on")} />
            ))}
          </div>
          <span className="w-[46px]" />
        </header>

        <h1 className="k-cn-title k-up">Selecione sua instituição</h1>
        <p className="k-cn-sub k-up" style={{ "--n": 1 } as CSSProperties}>
          Escolha onde você é cliente. A autorização acontece no canal oficial da instituição, somente para leitura.{" "}
          <b>{usedSlots} de {MAX_CONNECTIONS} instituições conectadas</b> nesta fase de testes.
        </p>

        <div className="k-cn-searchrow k-up" style={{ "--n": 2 } as CSSProperties}>
          <label className="k-cn-search">
            <Search aria-hidden="true" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar instituição" aria-label="Buscar instituição" autoComplete="off" />
            {query && (
              <Button variant="ghost" type="button" onClick={() => setQuery("")} aria-label="Limpar busca">
                <X />
              </Button>
            )}
          </label>
          <Button variant="ghost" type="button" className={cn("k-icon-btn k-cn-filter", (filtersOpen || product) && "on")} onClick={() => setFiltersOpen((v) => !v)} aria-label="Filtrar por tipo de dado" aria-expanded={filtersOpen}>
            <SlidersHorizontal />
            {product && <i />}
          </Button>
        </div>

        {filtersOpen && (
          <div className="k-cn-filters k-swap" role="group" aria-label="Filtrar por tipo de dado">
            {products.map((p) => (
              <Button variant="ghost" key={p} type="button" className={cn("k-cn-pill", product === p && "on")} aria-pressed={product === p} onClick={() => setProduct(product === p ? null : p)}>
                {p}
              </Button>
            ))}
            {product && (
              <Button variant="ghost" type="button" className="k-cn-pill clear" onClick={() => setProduct(null)}>
                Limpar
              </Button>
            )}
          </div>
        )}

        <div className="k-cn-list" aria-live="polite">
          {institutions.isLoading ? (
            Array.from({ length: 5 }).map((_, i) => <div key={i} className="k-cn-bank skeleton" style={{ height: 96 }} />)
          ) : institutions.isError ? (
            <div className="k-cn-empty">
              <b>Não foi possível carregar as instituições.</b>
              <Button variant="ghost" type="button" className="k-lnk" onClick={() => void institutions.refetch()}>
                Tentar novamente
              </Button>
              {diag.data && (
                <details className="mt-4 text-left text-xs">
                  <summary className="cursor-pointer text-center">Detalhes técnicos</summary>
                  <p className="mt-2">Secrets lidos: ID <b>{diag.data.creds.clientId.join(", ") || "nenhum"}</b> · chave <b>{diag.data.creds.secret.join(", ") || "nenhuma"}</b></p>
                  <ul className="mt-2 space-y-1.5">
                    {diag.data.probes.map((p) => (
                      <li key={p.label}><b>{p.label}:</b> {p.ok ? `${p.total} conectores` : `falhou (${p.error})`}</li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          ) : shown.length ? (
            shown.map((inst, i) => (
              <Button variant="ghost" key={inst.id} type="button" className="k-cn-bank k-up" style={{ "--n": Math.min(i, 10) } as CSSProperties} onClick={() => { setPicked(inst); setStep("review"); }}>
                <InstitutionAvatar name={inst.name} imageUrl={inst.imageUrl} />
                <span className="k-cn-bank-body">
                  <b>{inst.name}</b>
                  <small>{inst.sandbox ? "Ambiente de testes · " : ""}{inst.products.join(" · ")}</small>
                </span>
                <ChevronRight aria-hidden="true" />
              </Button>
            ))
          ) : (
            <div className="k-cn-empty">
              <b>{all.length ? "Nenhuma instituição encontrada." : "Conexões reais ainda não habilitadas."}</b>
              {all.length ? "Confira o nome ou limpe os filtros." : "Nenhuma instituição real foi retornada pelo provedor para esta conta."}
              {!all.length && diag.data && (
                <details className="mt-4 text-left text-xs">
                  <summary className="cursor-pointer text-center">Detalhes técnicos</summary>
                  <p className="mt-2">Secrets lidos: ID <b>{diag.data.creds.clientId.join(", ") || "nenhum"}</b> · chave <b>{diag.data.creds.secret.join(", ") || "nenhuma"}</b></p>
                  <p className="mt-2">Modo de teste: <b>{diag.data.sandboxMode ? "ligado" : "desligado (secret OPEN_FINANCE_SANDBOX não lido)"}</b></p>
                  <ul className="mt-2 space-y-1.5">
                    {diag.data.probes.map((p) => (
                      <li key={p.label}>
                        <b>{p.label}:</b> {p.ok ? `${p.total} conectores, ${p.sandbox} de teste${p.sample?.length ? ` (${p.sample.join(", ")})` : ""}` : `falhou (${p.error})`}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          )}
        </div>
      </div>

      {sheetOpen && picked && createPortal(
        <div className="k-cn-wrap" style={{ "--bank": bank, zIndex: 210 } as CSSProperties} onClick={(e) => { if (e.target === e.currentTarget) back(); }}>
          <div className="k-cn-sheet" role="dialog" aria-modal="true" aria-label={sheetLabel}>
            <div className="k-grab" />
            <div key={step} className="k-swap">
              {step === "review" && (
                <div>
                  <h2 className="k-cn-h2 center">Conectar conta</h2>
                  <div className="k-cn-link" aria-hidden="true">
                    <span className="k-cn-kmark"><KallanGlyph /></span>
                    <span className="k-cn-line"><i /><ArrowLeftRight /></span>
                    <InstitutionAvatar name={picked.name} size={64} imageUrl={picked.imageUrl} />
                  </div>
                  <div className="k-cn-card">
                    <Building2 aria-hidden="true" />
                    <div>
                      <b>{picked.name}</b>
                      <small>{picked.products.join(", ")} · Somente leitura · Validade definida pela instituição</small>
                    </div>
                  </div>
                  {linked ? (
                    <div className="k-cn-id">
                      <div><small>Titular</small><b>{identity.data?.name || "Sua conta"}</b></div>
                      <div><small>CPF</small><b>{identity.data?.docMasked}</b></div>
                      <p><ShieldCheck aria-hidden="true" /> Vinculado à sua conta. Para corrigir, fale com o suporte.</p>
                    </div>
                  ) : (
                    <label className="k-cn-cpf">
                      <span>Seu CPF</span>
                      <input
                        value={cpf}
                        onChange={(e) => setCpf(formatCpf(e.target.value))}
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder="000.000.000-00"
                        aria-invalid={cpf.length >= 14 && !isValidCpf(cpf)}
                        maxLength={14}
                      />
                      <small className={cn(cpf.length >= 14 && !isValidCpf(cpf) && "bad")}>
                        {isValidCpf(cpf) ? `CPF ${maskCpf(cpf)} · pedido só desta vez: fica vinculado à sua conta e não precisa ser digitado de novo.` : cpf.length >= 14 ? "CPF inválido. Confira os números." : "Usamos o CPF para ir direto à sua instituição."}
                      </small>
                      <span className="k-cn-decl">
                        <input type="checkbox" checked={declared} onChange={(e) => setDeclared(e.target.checked)} aria-label="Confirmo que o CPF é meu" />
                        <em>Confirmo que este CPF é meu. Depois de vinculado, ele não pode ser trocado.</em>
                      </span>
                    </label>
                  )}
                  <Button variant="hero" size="lg" className="mt-5 w-full" disabled={!cpfOk} onClick={() => void proceed()}>
                    Continuar
                  </Button>
                  <p className="k-cn-foot">
                    <ShieldCheck aria-hidden="true" />
                    {picked.sandbox ? "Ambiente de testes: os dados importados ficam marcados como \"teste\" e podem ser removidos a qualquer momento. " : ""}Você será levado ao canal seguro de {picked.name} para autorizar. O Kallan nunca pede nem guarda sua senha bancária. Ao continuar você autoriza a leitura dos dados (<LegalLink doc="openfinance">saiba mais</LegalLink>).
                  </p>
                </div>
              )}

              {(step === "authorizing" || step === "verifying") && (
                <div className="k-cn-done">
                  <Loader2 className="mx-auto size-10 animate-spin text-muted-foreground" aria-hidden="true" />
                  <h2 className="k-cn-h2 center">{step === "authorizing" ? "Aguardando autorização" : "Verificando com o provedor"}</h2>
                  <p>{step === "authorizing" ? "Conclua a autorização na janela da instituição. Se ela não abriu, confira se o navegador bloqueou pop-ups." : "Confirmando a conexão antes de mostrá-la como ativa."}</p>
                  {step === "authorizing" && <Button variant="ghost" type="button" className="mt-4" onClick={back}>Cancelar</Button>}
                </div>
              )}

              {step === "done" && (
                <div className="k-cn-done">
                  <div className="k-orbit"><i /><span><Check /></span></div>
                  <h2 className="k-cn-h2 center">{testRun ? "Conexão de teste concluída" : result === "completed" ? "Conexão concluída" : "Conexão em andamento"}</h2>
                  <p>{(testRun ? `${picked.name} foi conectada em modo de teste: os dados abaixo são de teste, marcados como "teste" no app.` : result === "completed" ? `${picked.name} foi conectada e confirmada pelo provedor.` : `A autorização em ${picked.name} foi recebida. O provedor ainda está sincronizando; acompanhe o status na lista de conexões.`) + (summary ? ` ${summary}` : "")}</p>
                  <Button variant="hero" size="lg" className="mt-5 w-full" onClick={onClose}>Entendi</Button>
                </div>
              )}

              {step === "failed" && (
                <div className="k-cn-done">
                  <AlertTriangle className="mx-auto size-10 text-destructive" aria-hidden="true" />
                  <h2 className="k-cn-h2 center">Não foi possível conectar</h2>
                  <p>Nenhum dado foi importado. Você pode tentar de novo agora.{failDetail ? <small className="mt-2 block break-words text-xs text-muted-foreground">{failDetail}</small> : null}</p>
                  <Button variant="hero" size="lg" className="mt-5 w-full" onClick={() => setStep("review")}>Tentar novamente</Button>
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>,
    document.body,
  );
}
