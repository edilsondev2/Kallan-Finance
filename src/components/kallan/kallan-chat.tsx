import { createContext, Fragment, useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { LegalLink } from "@/components/kallan/legal";
import { MemoryPanel } from "@/components/kallan/memory-panel";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUp, Brain, Briefcase, Check, ChevronRight, Clock, BarChart3, Bot, FolderKanban, Gift, MoreVertical, Landmark, Mic, Plug, Plus, Receipt, Settings, Sparkles, Square, Users, X } from "lucide-react";
import { useSpeechInput, type SpeechError } from "@/lib/use-speech-input";
import { toast } from "sonner";
import { useUserId } from "@/modules/auth/auth-context";
import { financeQueryOptions, selectFinanceData } from "@/modules/finance/queries";
import { useHideValues, useMyProfile, useSettings } from "@/modules/settings/queries";
import { detectShoppingIntent, type ProductResults } from "@/modules/intelligence/product-search";
import { buildReply, chartFor, SUGGESTIONS, type Act, type Block, type ChartItem, type MiniRow } from "@/modules/intelligence/chat-replies";
import { firstName } from "@/lib/format";
import { CategoryIcon, categoryColor } from "./category-icon";
import { KallanOrb, type OrbState } from "./orb";
import { askKallan, listConversations, loadConversation, type SavedConversation } from "@/modules/intelligence/ai.functions";
import { useTypewriter } from "@/lib/use-typewriter";
import { cn } from "@/lib/utils";

const VOICE_ERRORS: Record<SpeechError, string> = {
  denied: "Permita o uso do microfone nas configurações do navegador para falar com a Kallan.",
  "no-speech": "Não consegui ouvir. Toque no microfone e tente de novo.",
  "no-mic": "Não encontrei um microfone neste aparelho.",
  network: "Sem conexão com o serviço de voz. Tente de novo ou digite.",
  unsupported: "Este navegador não permite falar com a Kallan. Digite sua mensagem.",
  failed: "Não foi possível usar o microfone agora. Digite sua mensagem.",
};

type Msg = { id: number; role: "user" | "bot"; text?: string; blocks?: Block[]; fresh?: boolean };

/** What the assistant "looks at" for a question, shown step by step before the answer. Purely presentational: the reply itself is local. */
function thinkingSteps(q: string): string[] {
  const t = q.toLowerCase();
  const steps = ["Entendendo sua pergunta"];
  if (/(fatura|cart[aã]o|limite)/.test(t)) steps.push("Consultando seus cartões e faturas");
  else if (/(invest|rend|aplica|patrim)/.test(t)) steps.push("Consultando seus investimentos e patrimônio");
  else if (/(meta|objetivo|sonho)/.test(t)) steps.push("Verificando o andamento das suas metas");
  else if (/(saldo|conta|banco|dinheiro)/.test(t)) steps.push("Consultando saldos das suas contas");
  else steps.push("Lendo suas movimentações recentes");
  if (/(gast|despes|categoria|compr|mercado|quanto)/.test(t)) steps.push("Somando e agrupando por categoria");
  else if (/(receb|entrada|sal[aá]rio|ganh)/.test(t)) steps.push("Somando suas entradas do período");
  else steps.push("Comparando com o mês anterior");
  steps.push("Preparando a resposta");
  return steps;
}

/** Bot messages whose typing animation already finished, so reopening a conversation does not replay it. */
const revealed = new Set<number>();

type ChatContextValue = {
  isOpen: boolean;
  /** Opens Kallan Intelligence; an optional question is sent as soon as the numbers are ready. */
  openChat: (question?: string) => void;
  closeChat: () => void;
};

const ChatContext = createContext<ChatContextValue | null>(null);

export function useKallanChat(): ChatContextValue {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error("useKallanChat must be used inside <KallanChatProvider>.");
  return ctx;
}

export function KallanChatProvider({ children }: { children: ReactNode }) {
  const [isOpen, setOpen] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [convId, setConvId] = useState<string | null>(null);
  const nextId = useRef(Date.now());
  const lastPress = useRef<{ x: number; y: number } | null>(null);
  const [origin, setOrigin] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Remember where the person touched so the opening animation can expand from that point.
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      lastPress.current = { x: e.clientX, y: e.clientY };
    };
    window.addEventListener("pointerdown", onDown, { capture: true, passive: true });
    return () => window.removeEventListener("pointerdown", onDown, { capture: true });
  }, []);

  const openChat = useCallback((question?: string) => {
    if (question) setPending(question);
    setOrigin(lastPress.current ?? { x: window.innerWidth / 2, y: window.innerHeight - 48 });
    setOpen(true);
  }, []);
  const closeChat = useCallback(() => setOpen(false), []);
  const value = useMemo(() => ({ isOpen, openChat, closeChat }), [isOpen, openChat, closeChat]);

  return (
    <ChatContext.Provider value={value}>
      {children}
      {isOpen && (
        <ChatOverlay
          messages={messages}
          setMessages={setMessages}
          convId={convId}
          setConvId={setConvId}
          nextId={nextId}
          origin={origin}
          pending={pending}
          clearPending={() => setPending(null)}
          onClose={closeChat}
        />
      )}
    </ChatContext.Provider>
  );
}

function titleOf(messages: Msg[]): string {
  return messages.find((m) => m.role === "user")?.text ?? "Conversa";
}

function MiniList({ rows }: { rows: MiniRow[] }) {
  return (
    <div className="k-mini">
      {rows.map((r, i) => (
        <div key={`${r.label}-${i}`} className="k-mini-row">
          <CategoryIcon icon={r.icon} color={r.color} className="size-[34px] rounded-xl" />
          <div>
            <div className="k-mini-top">
              <span>{r.label}</span>
              <b>{r.value}</b>
            </div>
            {r.sub && <small className="k-muted">{r.sub}</small>}
          </div>
        </div>
      ))}
    </div>
  );
}

function ChartCard({ title, caption, items }: { title: string; caption: string; items: ChartItem[] }) {
  return (
    <div className="k-chartc">
      <b className="k-chartc-t">{title}</b>
      <div className="k-chartc-bar" role="img" aria-label={title}>
        {items.map((it, i) => (
          <i key={`${it.label}-${i}`} style={{ flexGrow: Math.max(0.02, it.share), background: categoryColor(it.color) }} />
        ))}
      </div>
      <div className="k-chartc-rows">
        {items.map((it, i) => (
          <div key={`${it.label}-${i}`} className="k-chartc-row">
            <span className="k-chartc-dot" style={{ background: categoryColor(it.color) }} />
            <span className="k-chartc-l">{it.label}</span>
            <span className="k-chartc-v">{it.value}</span>
            <b className="k-chartc-p">{Math.round(it.share * 100)}%</b>
          </div>
        ))}
      </div>
      <small className="k-chartc-c">{caption}</small>
    </div>
  );
}

function textLength(blocks: Block[]): number {
  let n = 0;
  for (const b of blocks) if (b.kind === "p") for (const part of b.parts) n += typeof part === "string" ? part.length : part.b.length;
  return n;
}

/** Plain text of a reply for text-to-speech (no emoji, amounts read as reais). */
function speechText(blocks: Block[]): string {
  const t = blocks
    .filter((b): b is Extract<Block, { kind: "p" }> => b.kind === "p")
    .map((b) => b.parts.map((p) => (typeof p === "string" ? p : p.b)).join(""))
    .join(" ")
    .replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu, "")
    .replace(/R\$\s?([\d.]+(?:,\d{1,2})?)/g, "$1 reais")
    .replace(/\s+/g, " ")
    .trim();
  return t || "Pronto, deixei os detalhes na tela.";
}

/** Screens the assistant may point to with [[ir:chave|Rótulo]]. Only these keys are honoured, so the model cannot send people elsewhere. */
const APP_SCREENS: Record<string, { to: string; search?: Record<string, string> }> = {
  inicio: { to: "/inicio" },
  gastos: { to: "/movimentacoes", search: { tab: "categorias" } },
  categorias: { to: "/movimentacoes", search: { tab: "categorias" } },
  cartoes: { to: "/movimentacoes", search: { tab: "cartoes" } },
  extrato: { to: "/movimentacoes", search: { tab: "extrato" } },
  patrimonio: { to: "/carteira" },
  metas: { to: "/metas" },
  desejos: { to: "/desejos" },
  projetos: { to: "/projetos" },
  integracoes: { to: "/integracoes" },
  perfil: { to: "/perfil" },
  conexoes: { to: "/open-finance" },
  notificacoes: { to: "/notificacoes" },
  diagnosticos: { to: "/inteligencia" },
};

/** Model text → blocks: paragraphs, with **bold** kept, plus shortcut buttons for any [[ir:chave|Rótulo]] tags. */
function textToBlocks(raw: string): Block[] {
  const acts: Act[] = [];
  const text = raw.replace(/\[\[\s*ir\s*:\s*([a-z]+)\s*\|\s*([^\]]{1,40}?)\s*\]\]/gi, (_m, key: string, label: string) => {
    const screen = APP_SCREENS[key.toLowerCase()];
    if (screen && acts.length < 2 && !acts.some((a) => a.to === screen.to && JSON.stringify(a.search) === JSON.stringify(screen.search))) {
      acts.push({ label: label.trim(), to: screen.to, ...(screen.search ? { search: screen.search } : {}) });
    }
    return "";
  });
  const paragraphs: Block[] = text
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => ({
      kind: "p" as const,
      parts: line.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((seg) => (seg.startsWith("**") && seg.endsWith("**") ? { b: seg.slice(2, -2) } : seg)),
    }));
  return acts.length ? [...paragraphs, { kind: "acts", acts }] : paragraphs;
}

const money = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Offers found by the web search. Every field shown was confirmed on the store page; what was not is labelled "não verificado". */
function ProductCards({ results }: { results: ProductResults }) {
  return (
    <div className="k-prods">
      {results.offers.map((o) => (
        <article key={o.url} className="k-prod">
          {o.imageUrl ? <img src={o.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="k-prod-img" onError={(e) => { e.currentTarget.style.display = "none"; }} /> : null}
          <div className="k-prod-body">
            <b className="k-prod-name">{o.name}</b>
            <span className="k-prod-store">{o.store}</span>
            <strong className="k-prod-price">{money(o.priceBrl)} <small>à vista</small></strong>
            <small>Frete: {o.shipping.status === "gratis" ? "grátis" : o.shipping.status === "valor" && o.shipping.brl !== null ? money(o.shipping.brl) : "não verificado (confira na loja)"}</small>
            <small>Entrega: {o.delivery ?? "não verificado"}</small>
            <small>Parcelamento: {o.installments ?? "não verificado"}</small>
            <a href={o.url} target="_blank" rel="noopener noreferrer nofollow" className="k-chip">Ver na loja</a>
          </div>
        </article>
      ))}
    </div>
  );
}

function Blocks({ blocks, onAsk, onNavigate, limit = Infinity }: { blocks: Block[]; onAsk: (q: string) => void; onNavigate: () => void; limit?: number }) {
  const total = textLength(blocks);
  let budget = limit;
  return (
    <>
      {blocks.map((blk, i) => {
        if (blk.kind === "p") {
          if (budget <= 0) return null;
          return (
            <p key={i}>
              {blk.parts.map((part, k) => {
                const str = typeof part === "string" ? part : part.b;
                const shown = str.slice(0, Math.max(0, budget));
                budget -= str.length;
                if (!shown) return null;
                return typeof part === "string" ? <Fragment key={k}>{shown}</Fragment> : <b key={k}>{shown}</b>;
              })}
            </p>
          );
        }
        if (limit < total) return null;
        if (blk.kind === "chart") {
          return (
            <div key={i} className="k-fadein">
              <ChartCard title={blk.title} caption={blk.caption} items={blk.items} />
            </div>
          );
        }
        if (blk.kind === "products") {
          return (
            <div key={i} className="k-fadein">
              <ProductCards results={blk.results} />
            </div>
          );
        }
        if (blk.kind === "mini") {
          return (
            <div key={i} className="k-fadein">
              <MiniList rows={blk.rows} />
            </div>
          );
        }
        return (
          <div key={i} className="k-acts k-fadein">
            {blk.acts.map((a) =>
              a.ask ? (
                <button key={a.label} type="button" className="k-chip" onClick={() => onAsk(a.ask ?? a.label)}>
                  {a.label}
                </button>
              ) : (
                <Link key={a.label} to={(a.to ?? "/inicio") as never} {...(a.search ? { search: a.search as never } : {})} className="k-chip" onClick={onNavigate}>
                  {a.label}
                </Link>
              ),
            )}
          </div>
        );
      })}
    </>
  );
}

/** One bot reply. New replies are typed out; the orb reports when it is "speaking". */
function BotBody({ m, onAsk, onNavigate, onSpeak, onGrow }: { m: Msg; onAsk: (q: string) => void; onNavigate: () => void; onSpeak: (id: number, on: boolean) => void; onGrow: () => void }) {
  const blocks = m.blocks ?? [];
  const total = textLength(blocks);
  const animate = !!m.fresh && !revealed.has(m.id);
  const n = useTypewriter(total, animate);
  const done = n >= total;

  useEffect(() => {
    onSpeak(m.id, animate && !done);
    if (done) revealed.add(m.id);
    onGrow();
  }, [n, done, animate, m.id, onSpeak, onGrow]);

  useEffect(() => () => onSpeak(m.id, false), [m.id, onSpeak]);

  return <Blocks blocks={blocks} onAsk={onAsk} onNavigate={onNavigate} limit={done ? Infinity : n} />;
}

type OverlayProps = {
  messages: Msg[];
  setMessages: React.Dispatch<React.SetStateAction<Msg[]>>;
  convId: string | null;
  setConvId: (id: string | null) => void;
  nextId: React.MutableRefObject<number>;
  origin: { x: number; y: number };
  pending: string | null;
  clearPending: () => void;
  onClose: () => void;
};

function ChatOverlay({ messages, setMessages, convId, setConvId, nextId, origin, pending, clearPending, onClose }: OverlayProps) {
  const userId = useUserId();
  const finance = useQuery(financeQueryOptions(userId));
  const settings = useSettings();
  const { data: profile } = useMyProfile();
  const [hidden] = useHideValues();
  const name = firstName(profile?.display_name);
  const qc = useQueryClient();
  // Saved conversations (ai_conversations): they stay after the app is closed.
  const saved = useQuery({ queryKey: ["ai-conversations", userId], queryFn: () => listConversations(), staleTime: 30_000, enabled: !!userId, retry: 1 });
  const convIdRef = useRef(convId);
  convIdRef.current = convId;

  const [text, setText] = useState("");
  const [think, setThink] = useState<{ steps: string[]; done: number } | null>(null);
  const typing = think !== null;
  const [speakingId, setSpeakingId] = useState<number | null>(null);
  const [sheet, setSheet] = useState<null | "menu" | "history" | "memory">(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const timers = useRef<number[]>([]);

  const ready = !finance.isLoading && !settings.isLoading;
  const resolved = useMemo(
    () => (finance.data ? selectFinanceData(finance.data, false) : null),
    [finance.data],
  );

  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const asking = useRef(false);

  const ask = useCallback(
    (raw: string): boolean => {
      const q = raw.trim();
      if (!q || asking.current) return false;
      asking.current = true;
      const history = [...messagesRef.current, { id: -1, role: "user" as const, text: q }]
        .slice(-10)
        .map((m) => ({ role: m.role === "user" ? ("user" as const) : ("assistant" as const), text: (m.role === "user" ? (m.text ?? "") : speechText(m.blocks ?? [])).slice(0, 1000) }));
      setMessages((m) => [...m, { id: nextId.current++, role: "user", text: q }]);
      const steps = thinkingSteps(q);
      setThink({ steps, done: 0 });
      const started = Date.now();
      // The visible steps advance while the real answer is on its way; the last one stays on until it arrives.
      const tick = window.setInterval(() => setThink((th) => (th && th.done < th.steps.length - 1 ? { ...th, done: th.done + 1 } : th)), 650);
      timers.current.push(tick);
      void (async () => {
        let blocks: Block[];
        try {
          const r = await askKallan({ data: { messages: history, name, hidden, ...(convIdRef.current ? { conversationId: convIdRef.current } : {}) } });
          if (r.conversationId && r.conversationId !== convIdRef.current) setConvId(r.conversationId);
          void qc.invalidateQueries({ queryKey: ["ai-conversations", userId] });
          void qc.invalidateQueries({ queryKey: ["my-plan", userId] });
          void qc.invalidateQueries({ queryKey: ["ai-memory", userId] });
          if (r.limit < 100 && r.remaining <= 2) {
            toast(r.remaining === 0 ? "Essa foi a sua última resposta de IA do mês." : `Restam ${r.remaining} ${r.remaining === 1 ? "resposta" : "respostas"} de IA neste mês.`, { description: "O Start tem 30 e o Pro 100 por mês. Sem IA, o app continua mostrando seus números.", action: { label: "Ver planos", onClick: () => window.location.assign("/perfil") } });
          }
          blocks = textToBlocks(r.text);
          if (!blocks.length) throw new Error("empty");
          if (r.products?.offers.length) {
            const at = blocks.findIndex((b) => b.kind === "p");
            blocks = [...blocks.slice(0, at + 1), { kind: "products", results: r.products }, ...blocks.slice(at + 1)];
          }
          const chart = chartFor(q, { data: resolved?.data ?? null, mode: resolved?.mode ?? "empty", now: new Date(), hidden });
          if (chart) blocks = [...blocks, chart];
        } catch (e) {
          // A shopping question must never get the generic number-only reply: say what actually failed.
          const shopping = detectShoppingIntent(q).search;
          const searchDown = e instanceof Error && (e.message.startsWith("BUSCA_INDISPONIVEL:") || shopping);
          if (e instanceof Error && e.message.startsWith("LIMITE_IA:")) toast(`${e.message.slice(10).trim()} Respondendo só com os números do app.`, { action: { label: "Ver planos", onClick: () => window.location.assign("/perfil") } });
          else if (e instanceof Error && /ativados no banco/.test(e.message)) toast(e.message);
          else if (e instanceof Error && /OpenAI|configurada/.test(e.message)) toast(`${e.message} Respondendo só com os números do app.`);
          // No key yet, no network or a limit: the local, number-only answer keeps the conversation going.
          // Search down: say so plainly (nothing was consumed) instead of a number-only reply that would not help.
          blocks = searchDown
            ? [{ kind: "p", parts: [`${(e instanceof Error ? e.message.replace(/^(BUSCA_INDISPONIVEL|LIMITE_IA):/, "").trim() : "") || "Não consegui buscar ofertas agora."} Não vou chutar preços nem lojas.`] }]
            : buildReply(q, { data: resolved?.data ?? null, mode: resolved?.mode ?? "empty", now: new Date(), hidden, name, failed: finance.isError });
        }
        const wait = Math.max(0, 1500 - (Date.now() - started));
        await new Promise((res) => window.setTimeout(res, wait)); // not tracked: closing the chat must not swallow the answer
        window.clearInterval(tick);
        asking.current = false;
        setMessages((m) => [...m, { id: nextId.current++, role: "bot", blocks, fresh: true }]);
        if (alive.current) setThink(null);
      })();
      return true;
    },
    [resolved, hidden, name, finance.isError, setMessages, nextId, setConvId, qc, userId],
  );

  // Send the question that opened the chat once the numbers are ready.
  const sent = useRef<string | null>(null);
  useEffect(() => {
    if (!pending) {
      sent.current = null;
      return;
    }
    if (!ready || sent.current === pending) return;
    sent.current = pending;
    clearPending();
    ask(pending);
  }, [pending, ready, ask, clearPending]);

  // Lock page scroll, close on Escape, focus the field on devices with a pointer.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (sheet) setSheet(null);
      else onClose();
    };
    document.addEventListener("keydown", onKey);
    if (window.matchMedia("(hover: hover)").matches) inputRef.current?.focus();
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [sheet, onClose]);

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, typing]);

  // Speaking replaces typing: when the person stops talking the text goes to the conversation by itself.
  const voice = useSpeechInput({
    onFinal: (t) => ask(t.slice(0, 200)),
    onError: (e) => toast(VOICE_ERRORS[e]),
  });

  const started = messages.length > 0;
  const orbState: OrbState = voice.listening ? "listening" : typing ? "thinking" : speakingId !== null ? "speaking" : "idle";
  const onSpeak = useCallback((id: number, on: boolean) => setSpeakingId((cur) => (on ? id : cur === id ? null : cur)), []);
  const onGrow = useCallback(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (voice.listening) { voice.stop(); return; } // tap while listening = finish now and send what was heard
    if (text.trim()) {
      ask(text);
      setText("");
    } else {
      voice.start();
    }
  }

  function startNew() {
    setMessages([]);
    setConvId(null);
    setSheet(null);
  }

  async function openConvo(c: SavedConversation) {
    if (asking.current) return;
    if (c.id === convId && messages.length) { setSheet(null); return; }
    try {
      const rows = await loadConversation({ data: { id: c.id } });
      const msgs: Msg[] = rows.map((m) => {
        const id = nextId.current++;
        if (m.role === "user") return { id, role: "user", text: m.content };
        revealed.add(id); // already read: do not replay the typing
        let blocks = textToBlocks(m.content);
        if (m.products?.offers.length) {
          const at = blocks.findIndex((b) => b.kind === "p");
          blocks = [...blocks.slice(0, at + 1), { kind: "products", results: m.products }, ...blocks.slice(at + 1)];
        }
        return { id, role: "bot", blocks };
      });
      setMessages(msgs);
      setConvId(c.id);
      setSheet(null);
    } catch {
      toast("Não foi possível abrir essa conversa agora.");
    }
  }

  return (
    <div className="k-chat" role="dialog" aria-modal="true" aria-label="Kallan Intelligence" style={{ "--ox": `${origin.x}px`, "--oy": `${origin.y}px` } as React.CSSProperties}>
      <div className="k-chat-splash" aria-hidden="true">
        <span className="k-splash-rings">
          <i />
          <i />
          <i />
        </span>
        <KallanOrb size={150} state="speaking" glyph />
        <b>KALLAN</b>
        <small>INTELLIGENCE</small>
      </div>
      <div className="k-px" aria-hidden="true" />
      <div className="k-chat-col">
        <header className="k-chat-head">
          <button type="button" className="k-icon-btn" onClick={onClose} aria-label="Fechar conversa">
            <X />
          </button>
          {started && <KallanOrb size={40} state={orbState} className="k-head-orb" glyph />}
          <div className="flex items-center gap-1">
            <button type="button" className="k-icon-btn" onClick={() => setSheet("history")} aria-label="Conversas anteriores">
              <Clock />
            </button>
            <button type="button" className="k-icon-btn" onClick={() => setSheet("menu")} aria-label="Menu da Kallan">
              <MoreVertical />
            </button>
          </div>
        </header>

        <div className="k-chat-scroll" ref={scrollRef}>
          {!started && (
            <div className="k-chat-start">
              <KallanOrb size={132} state={orbState} glyph />
              <h2>{name ? `Olá, ${name}` : "Olá"}</h2>
              <p>Como posso te ajudar?</p>
            </div>
          )}
          <div className="k-msgs" aria-live="polite">
            {messages.map((m) =>
              m.role === "user" ? (
                <div key={m.id} className="k-msg user">
                  {m.text}
                </div>
              ) : (
                <div key={m.id} className="k-msg bot">
                  <span className="k-bav">
                    <Sparkles />
                  </span>
                  <div className="k-bbody">
                    <BotBody m={m} onAsk={ask} onNavigate={onClose} onSpeak={onSpeak} onGrow={onGrow} />
                  </div>
                </div>
              ),
            )}
            {typing && (
              <div className="k-msg bot">
                <span className="k-bav">
                  <Sparkles />
                </span>
                <div className="k-bbody">
                  <ul className="k-think" aria-live="polite" aria-label="A Kallan está consultando suas informações">
                    {think?.steps.map((label, i) => {
                      const state = i < think.done ? "done" : i === think.done ? "now" : "wait";
                      return (
                        <li key={label} data-state={state}>
                          <span className="k-think-ic">{state === "done" ? <Check /> : <i />}</span>
                          <span>{label}{state === "now" ? "…" : ""}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="k-chat-foot">
          {!started && (
            <div className="k-pills">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" className="k-pill" onClick={() => ask(s)}>
                  {s}
                </button>
              ))}
            </div>
          )}
          <form className={cn("k-composer", voice.listening && "listening")} onSubmit={submit} autoComplete="off">
            {voice.listening ? (
              <button type="button" className="k-cbtn" onClick={voice.cancel} aria-label="Cancelar gravação">
                <X />
              </button>
            ) : (
              <button type="button" className="k-cbtn" onClick={() => setSheet("menu")} aria-label="Mais ações">
                <Plus />
              </button>
            )}
            {voice.listening ? (
              <div className="k-voice" role="status" aria-live="polite">
                <span className="k-voice-orb" aria-hidden="true"><i /><i /></span>
                <span className="k-voice-text">{voice.interim ? <b>{voice.interim}</b> : "Ouvindo… pode falar"}</span>
              </div>
            ) : (
              <input
                ref={inputRef}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Envie uma mensagem"
                aria-label="Mensagem para a Kallan"
                maxLength={200}
              />
            )}
            <button type="submit" className={cn("k-send", voice.listening && "rec")} aria-label={voice.listening ? "Parar e enviar" : text.trim() ? "Enviar mensagem" : "Falar por voz"}>
              {voice.listening ? <Square /> : text.trim() ? <ArrowUp /> : <Mic />}
            </button>
          </form>
          <p className="k-chat-note">A Kallan é uma IA e usa os números do seu app. Ela pode errar: confira valores importantes. <LegalLink doc="ia">Saiba mais</LegalLink></p>
        </div>
      </div>

      {sheet && (
        <div
          className="k-sheet-wrap"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSheet(null);
          }}
        >
          <div className="k-sheet" role="dialog" aria-modal="true" aria-label={sheet === "menu" ? "Menu" : sheet === "memory" ? "Memória" : "Conversas"}>
            <div className="k-grab" />
            <div className="k-sheet-head">
              <div>
                <small>{sheet === "menu" ? "Kallan" : sheet === "memory" ? "Personalização" : "Histórico"}</small>
                <h2>{sheet === "menu" ? "Menu" : sheet === "memory" ? "Memória da Kallan" : "Conversas"}</h2>
              </div>
              <button type="button" className="k-icon-btn" onClick={() => setSheet(null)} aria-label="Fechar">
                <X />
              </button>
            </div>

            {sheet === "menu" ? (
              <div className="k-menu-list">
                <Link to="/agentes" className="k-row" onClick={onClose}>
                  <span className="k-tile"><Bot /></span>
                  <span className="grow"><b>Agentes</b><small>Escolha o jeito de a Kallan responder</small></span>
                  <ChevronRight />
                </Link>
                <button type="button" className="k-row" onClick={() => setSheet("memory")}>
                  <span className="k-tile"><Brain /></span>
                  <span className="grow"><b>Memória da Kallan</b><small>O que ela aprendeu sobre você</small></span>
                  <ChevronRight />
                </button>
                <Link to="/integracoes" className="k-row" onClick={onClose}>
                  <span className="k-tile"><Plug /></span>
                  <span className="grow"><b>Conexões</b><small>WhatsApp, Gmail e outros (em breve)</small></span>
                  <ChevronRight />
                </Link>
                <Link to="/projetos" className="k-row" onClick={onClose}>
                  <span className="k-tile"><FolderKanban /></span>
                  <span className="grow"><b>Projetos</b><small>Viagens, veículo, negócio: valor, prazo e etapas</small></span>
                  <ChevronRight />
                </Link>
                <Link to="/desejos" className="k-row" onClick={onClose}>
                  <span className="k-tile"><Gift /></span>
                  <span className="grow"><b>Desejos</b><small>Compras e objetivos que você quer conquistar</small></span>
                  <ChevronRight />
                </Link>
                <Link to="/inteligencia" className="k-row" onClick={onClose}>
                  <span className="k-tile"><BarChart3 /></span>
                  <span className="grow"><b>Relatórios e análises</b><small>Resumo do mês, hábitos e análises dos seus projetos</small></span>
                  <ChevronRight />
                </Link>
                <button type="button" className="k-row" onClick={() => setSheet("history")}>
                  <span className="k-tile"><Clock /></span>
                  <span className="grow"><b>Conversas anteriores</b><small>Retome uma conversa</small></span>
                  <ChevronRight />
                </button>
                <Link to="/movimentacoes" className="k-row" onClick={onClose}>
                  <span className="k-tile"><Receipt /></span>
                  <span className="grow"><b>Ver movimentações</b><small>Entradas e saídas do mês</small></span>
                  <ChevronRight />
                </Link>
                <Link to="/open-finance" className="k-row" onClick={onClose}>
                  <span className="k-tile"><Landmark /></span>
                  <span className="grow"><b>Conectar instituição</b><small>Traga outro banco para o app</small></span>
                  <ChevronRight />
                </Link>
                <Link to="/negocios" className="k-row" onClick={onClose}>
                  <span className="k-tile"><Briefcase /></span>
                  <span className="grow"><b>Negócios</b><small>Finanças da sua empresa</small></span>
                  <ChevronRight />
                </Link>
                <Link to="/comunidade" className="k-row" onClick={onClose}>
                  <span className="k-tile"><Users /></span>
                  <span className="grow"><b>Comunidade</b><small>Troque ideias com outros empreendedores</small></span>
                  <ChevronRight />
                </Link>
                <Link to="/perfil" className="k-row" onClick={onClose}>
                  <span className="k-tile"><Settings /></span>
                  <span className="grow"><b>Configurações</b><small>Preferências e privacidade</small></span>
                  <ChevronRight />
                </Link>
                <button type="button" className="k-row" onClick={startNew}>
                  <span className="k-tile"><Sparkles /></span>
                  <span className="grow"><b>Nova conversa</b><small>Começar do zero</small></span>
                  <ChevronRight />
                </button>
              </div>
            ) : sheet === "memory" ? (
              <MemoryPanel />
            ) : saved.data?.length || messages.length ? (
              <div className="k-menu-list">
                {messages.length > 0 && !convId && (
                  <button type="button" className="k-row" onClick={() => setSheet(null)}>
                    <span className="k-tile"><Sparkles /></span>
                    <span className="grow"><b>{titleOf(messages)}</b><small>Conversa atual</small></span>
                    <ChevronRight />
                  </button>
                )}
                {(saved.data ?? []).map((c) => (
                  <button key={c.id} type="button" className="k-row" onClick={() => void openConvo(c)}>
                    <span className="k-tile"><Sparkles /></span>
                    <span className="grow"><b>{c.title}</b><small>{c.id === convId ? "Conversa atual" : new Date(c.updatedAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", timeZone: "America/Sao_Paulo" })}</small></span>
                    <ChevronRight />
                  </button>
                ))}
              </div>
            ) : (
              <div className="k-hist-empty">
                <b>Nenhuma conversa ainda.</b>
                Suas conversas com a Kallan aparecem aqui.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
