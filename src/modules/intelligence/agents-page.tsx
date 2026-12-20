import { useRef, useState } from 'react';
import { BarChart3, Check, Lightbulb, Sparkles, Target } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Page } from '@/components/kallan/page';
import { IaHero } from '@/components/kallan/ia-hero';
import { useAgentChoice } from '@/modules/settings/components/agent-picker';
import { AGENTS, AGENT_IDS, type AgentId } from './agents';
import { cn } from '@/lib/utils';

const LOOK: Record<AgentId, { icon: LucideIcon; tint: string; glow: string; traits: [string, number][]; sample: string }> = {
  kallan: { icon: Sparkles, tint: 'text-primary bg-primary/15 ring-primary/30', glow: 'from-primary/25', traits: [['Objetividade', 3], ['Humor', 3], ['Detalhe', 3]], sample: '“Como foi meu mês?”' },
  analista: { icon: BarChart3, tint: 'text-sky-400 bg-sky-400/15 ring-sky-400/30', glow: 'from-sky-400/25', traits: [['Objetividade', 5], ['Humor', 1], ['Profundidade', 4]], sample: '“Quanto gastei com mercado e quanto variou?”' },
  planejador: { icon: Target, tint: 'text-emerald-400 bg-emerald-400/15 ring-emerald-400/30', glow: 'from-emerald-400/25', traits: [['Objetividade', 3], ['Humor', 2], ['Foco em metas', 5]], sample: '“Quanto preciso guardar por mês para minha viagem?”' },
  estrategista: { icon: Lightbulb, tint: 'text-amber-400 bg-amber-400/15 ring-amber-400/30', glow: 'from-amber-400/25', traits: [['Objetividade', 4], ['Humor', 2], ['Foco em economia', 5]], sample: '“Onde posso economizar sem sentir?”' },
};

export function AgentsPage() {
  const { current, loading, saving, choose } = useAgentChoice();
  const [active, setActive] = useState(0);
  const rail = useRef<HTMLDivElement>(null);
  const go = (i: number) => { const el = rail.current?.children[i] as HTMLElement | undefined; el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); };
  return (
    <Page>
      <IaHero icon={Sparkles} eyebrow="Kallan IA" title="Agentes" text="O mesmo assistente, com jeitos diferentes de responder. Os números e as regras são sempre os das suas finanças; muda só o estilo." />
      <div
        ref={rail}
        role="radiogroup"
        aria-label="Agente do assistente"
        onScroll={(e) => { const el = e.currentTarget; const w = (el.children[0] as HTMLElement | undefined)?.offsetWidth ?? 1; setActive(Math.min(AGENT_IDS.length - 1, Math.max(0, Math.round(el.scrollLeft / (w + 16))))); }}
        className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {AGENT_IDS.map((id) => {
          const L = LOOK[id]; const Icon = L.icon; const on = current === id;
          return (
            <article key={id} className={cn('relative w-[84%] shrink-0 snap-center overflow-hidden rounded-3xl border bg-surface p-5 transition-colors md:w-auto', on ? 'border-primary' : 'border-border')}>
              <div aria-hidden className={cn('pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b to-transparent', L.glow)} />
              <div className="relative flex items-center justify-between">
                <span className={cn('flex size-12 items-center justify-center rounded-2xl ring-1', L.tint)}><Icon className="size-6" /></span>
                {on && <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2.5 py-1 text-[11px] font-semibold text-primary"><Check className="size-3" /> Em uso</span>}
              </div>
              <h2 className="relative mt-4 text-xl font-semibold">{AGENTS[id].label}</h2>
              <p className="relative mt-1 text-sm text-muted-foreground">{AGENTS[id].tagline}</p>
              <div className="relative mt-5 space-y-3">
                {L.traits.map(([name, n]) => (
                  <div key={name}>
                    <div className="mb-1 flex justify-between text-xs"><span>{name}</span><span className="text-muted-foreground">{n}/5</span></div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-border"><div className="h-full rounded-full bg-primary transition-all duration-700" style={{ width: `${n * 20}%` }} /></div>
                  </div>
                ))}
              </div>
              <p className="relative mt-5 rounded-xl bg-surface-2 px-3 py-2.5 text-xs text-muted-foreground"><b className="text-foreground">Pergunte assim: </b>{L.sample}</p>
              <button type="button" role="radio" aria-checked={on} disabled={loading || saving} onClick={() => choose(id)} className={cn('press relative mt-5 w-full rounded-2xl py-3 text-sm font-semibold', on ? 'bg-primary/15 text-primary' : 'bg-primary text-primary-foreground')}>
                {on ? 'Agente em uso' : `Usar ${AGENTS[id].label}`}
              </button>
            </article>
          );
        })}
      </div>
      <div className="mt-1 flex justify-center gap-2 md:hidden" aria-hidden>
        {AGENT_IDS.map((id, i) => <button key={id} type="button" tabIndex={-1} onClick={() => go(i)} className={cn('h-2 rounded-full transition-all', active === i ? 'w-6 bg-primary' : 'w-2 bg-border')} />)}
      </div>
    </Page>
  );
}
