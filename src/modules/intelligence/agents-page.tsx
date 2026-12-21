import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from '@tanstack/react-router';
import { Check, ChevronLeft, MessageCircleQuestion, Smile, Target, Volume2, VolumeX, Zap, Gauge } from 'lucide-react';
import { KallanOrb } from '@/components/kallan/orb';
import { useAgentChoice } from '@/modules/settings/components/agent-picker';
import { AGENTS, AGENT_IDS, type AgentId } from './agents';
import { cn } from '@/lib/utils';

type Look = { hue: number; glow: string; focus: string; traits: [string, number][]; sample: string; voice: string };
const LOOK: Record<AgentId, Look> = {
  kallan: { hue: 0, glow: '99,102,241', focus: 'Equilíbrio', traits: [['Objetividade', 3], ['Humor', 3], ['Detalhe', 3]], sample: 'Como foi meu mês?', voice: 'Oi, eu sou a Kallan. Respondo de forma clara, próxima e prática.' },
  analista: { hue: 150, glow: '56,189,248', focus: 'Números', traits: [['Objetividade', 5], ['Humor', 1], ['Profundidade', 4]], sample: 'Quanto gastei com mercado e quanto variou?', voice: 'Sou o Analista. Vou direto aos números, sem rodeios.' },
  planejador: { hue: 80, glow: '52,211,153', focus: 'Metas', traits: [['Objetividade', 3], ['Humor', 2], ['Foco em metas', 5]], sample: 'Quanto preciso guardar por mês para minha viagem?', voice: 'Eu sou o Planejador. Cuido das suas metas, desejos e projetos, um passo de cada vez.' },
  estrategista: { hue: 215, glow: '251,191,36', focus: 'Economia', traits: [['Objetividade', 4], ['Humor', 2], ['Foco em economia', 5]], sample: 'Onde posso economizar sem sentir?', voice: 'Sou o Estrategista. Vou te mostrar onde o dinheiro vaza e como gastar melhor.' },
};
const TRAIT_ICON = [Gauge, Smile, Target];
const VOICE_KEY = 'kallan.agents.voice';

function speak(text: string) {
  try {
    const synth = window.speechSynthesis; if (!synth) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text); u.lang = 'pt-BR'; u.rate = 1.02;
    const v = synth.getVoices().find((x) => x.lang?.toLowerCase().startsWith('pt')); if (v) u.voice = v;
    synth.speak(u);
  } catch { /* voice is optional */ }
}

export function AgentsPage() {
  const router = useRouter();
  const { current, loading, saving, choose } = useAgentChoice();
  const [active, setActive] = useState(Math.max(0, AGENT_IDS.indexOf(current)));
  const [voice, setVoice] = useState(() => { try { return localStorage.getItem(VOICE_KEY) !== 'off'; } catch { return true; } });
  const rail = useRef<HTMLDivElement>(null);
  const ready = useRef(false);
  const last = useRef(-1);
  const id = AGENT_IDS[active]!; const L = LOOK[id];

  // Start on the agent in use (no voice), then speak only when the person swipes.
  useEffect(() => {
    const el = rail.current; if (!el) return;
    const i = Math.max(0, AGENT_IDS.indexOf(current));
    el.scrollTo({ left: i * el.clientWidth, behavior: 'auto' });
    setActive(i); last.current = i;
    const t = window.setTimeout(() => { ready.current = true; }, 400);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);
  useEffect(() => () => { try { window.speechSynthesis?.cancel(); } catch { /* noop */ } }, []);

  const onScroll = useCallback(() => {
    const el = rail.current; if (!el) return;
    const i = Math.min(AGENT_IDS.length - 1, Math.max(0, Math.round(el.scrollLeft / el.clientWidth)));
    setActive(i);
    if (ready.current && i !== last.current && voice) speak(LOOK[AGENT_IDS[i]!].voice);
    last.current = i;
  }, [voice]);
  const go = (i: number) => rail.current?.scrollTo({ left: i * rail.current.clientWidth, behavior: 'smooth' });
  const toggleVoice = () => { const v = !voice; setVoice(v); try { localStorage.setItem(VOICE_KEY, v ? 'on' : 'off'); } catch { /* noop */ } if (!v) { try { window.speechSynthesis?.cancel(); } catch { /* noop */ } } else speak(L.voice); };
  const on = current === id;

  return (
    <div className="fixed inset-0 z-[60] flex flex-col overflow-hidden bg-background" style={{ ['--g' as string]: L.glow }}>
      <div aria-hidden className="pointer-events-none absolute inset-0 transition-[background] duration-700" style={{ background: `radial-gradient(60% 45% at 50% 34%, rgba(${L.glow},0.32), transparent 70%)` }} />
      <header className="relative flex items-center justify-between px-4 pt-[max(16px,env(safe-area-inset-top))]">
        <button type="button" onClick={() => (window.history.length > 1 ? router.history.back() : void router.navigate({ to: '/inicio' }))} aria-label="Voltar" className="press flex size-10 items-center justify-center rounded-full border border-border bg-surface/80"><ChevronLeft className="size-5" /></button>
        <div className="flex gap-2" role="tablist" aria-label="Agentes">
          {AGENT_IDS.map((a, i) => <button key={a} type="button" role="tab" aria-selected={active === i} aria-label={AGENTS[a].label} onClick={() => go(i)} className={cn('h-2 rounded-full transition-all', active === i ? 'w-6 bg-foreground' : 'w-2 bg-border')} />)}
        </div>
        <button type="button" onClick={toggleVoice} aria-label={voice ? 'Desligar voz' : 'Ligar voz'} aria-pressed={voice} className="press flex size-10 items-center justify-center rounded-full border border-border bg-surface/80">{voice ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}</button>
      </header>

      <div ref={rail} onScroll={onScroll} role="radiogroup" aria-label="Agente do assistente" className="relative flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {AGENT_IDS.map((a, i) => {
          const l = LOOK[a];
          return (
            <section key={a} aria-label={AGENTS[a].label} className="flex w-full shrink-0 snap-center flex-col items-center overflow-y-auto px-6 pb-4 pt-6">
              <div className={cn('transition-all duration-500', active === i ? 'scale-100 opacity-100' : 'scale-75 opacity-40')} style={{ filter: `hue-rotate(${l.hue}deg)` }}>
                <KallanOrb size={190} state={active === i ? 'speaking' : 'idle'} glyph />
              </div>
              <h1 className="mt-7 text-4xl font-bold tracking-tight">{AGENTS[a].label}</h1>
              <p className="mt-1 text-center text-sm text-muted-foreground">{AGENTS[a].tagline}</p>
              <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-border bg-surface/70 px-3 py-1 text-xs"><Zap className="size-3.5" /> Foco: {l.focus}</span>
              <div className="mt-6 w-full max-w-md divide-y divide-border">
                {l.traits.map(([name, n], k) => { const Ic = TRAIT_ICON[k] ?? Gauge; return (
                  <div key={name} className="flex items-center gap-3 py-3.5">
                    <Ic className="size-5 shrink-0" />
                    <span className="w-36 shrink-0 text-sm font-medium">{name}</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-border"><i className="block h-full rounded-full transition-all duration-700" style={{ width: active === i ? `${n * 20}%` : '0%', background: `linear-gradient(90deg, rgba(${l.glow},0.7), rgba(${l.glow},1))`, boxShadow: `0 0 12px rgba(${l.glow},0.6)` }} /></span>
                  </div>
                ); })}
              </div>
              <p className="mt-5 flex max-w-md items-start gap-2 rounded-2xl border border-border bg-surface/70 px-4 py-3 text-sm text-muted-foreground"><MessageCircleQuestion className="mt-0.5 size-4 shrink-0" /><span><b className="text-foreground">Pergunte assim:</b> “{l.sample}”</span></p>
            </section>
          );
        })}
      </div>

      <div className="relative px-6 pb-[max(20px,env(safe-area-inset-bottom))] pt-2">
        <button type="button" role="radio" aria-checked={on} disabled={loading || saving} onClick={() => choose(id)} className="press mx-auto flex w-full max-w-md items-center justify-center gap-2 rounded-full py-4 text-base font-semibold text-white shadow-lg transition-all disabled:opacity-60" style={{ background: `linear-gradient(135deg, rgba(${L.glow},0.95), rgba(${L.glow},0.6))`, boxShadow: `0 8px 32px -8px rgba(${L.glow},0.8)` }}>
          {on ? <><Check className="size-5" /> {AGENTS[id].label} em uso</> : `Escolher ${AGENTS[id].label}`}
        </button>
        <p className="mt-3 text-center text-[11px] text-muted-foreground">Muda só o jeito de responder. Os números são sempre os das suas finanças.</p>
      </div>
    </div>
  );
}
