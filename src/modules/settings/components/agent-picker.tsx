import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useUserId } from '@/modules/auth/auth-context';
import { AGENTS, AGENT_IDS, type AgentId } from '@/modules/intelligence/agents';
import { setAgent } from '@/modules/planning/planning.functions';
import { agentOptions } from '@/modules/planning/queries';
import { cn } from '@/lib/utils';

const TRAITS: Record<AgentId, [number, number, number]> = {
  kallan: [3, 3, 3],
  analista: [5, 1, 3],
  planejador: [3, 2, 5],
  estrategista: [4, 2, 5],
};
const TRAIT_NAMES = ['Objetividade', 'Humor', 'Foco no futuro'] as const;
const TRAIT_NAMES_BY: Record<AgentId, readonly string[]> = {
  kallan: TRAIT_NAMES,
  analista: ['Objetividade', 'Humor', 'Profundidade'],
  planejador: ['Objetividade', 'Humor', 'Foco em metas'],
  estrategista: ['Objetividade', 'Humor', 'Foco em economia'],
};

/** Agents screen inside the Kallan chat: swipe between styles and pick one. Same model and rules; only the style changes. */
export function AgentCarousel() {
  const userId = useUserId();
  const qc = useQueryClient();
  const q = useQuery(agentOptions(userId));
  const current: AgentId = q.data ?? 'kallan';
  const save = useMutation({
    mutationFn: (agent: AgentId) => setAgent({ data: { agent } }),
    onMutate: async (agent) => { await qc.cancelQueries({ queryKey: ['ai-agent', userId] }); const prev = qc.getQueryData<AgentId>(['ai-agent', userId]); qc.setQueryData(['ai-agent', userId], agent); return { prev }; },
    onError: (e, _a, ctx) => { qc.setQueryData(['ai-agent', userId], ctx?.prev ?? 'kallan'); toast.error(e instanceof Error && e.message.includes('RECURSO_NAO_ATIVADO') ? 'Os agentes ainda estão sendo ativados na sua conta.' : 'Não foi possível salvar o agente.'); },
    onSettled: () => void qc.invalidateQueries({ queryKey: ['ai-agent', userId] }),
  });
  return (
    <div>
      <p className="px-1 pb-3 text-xs text-muted-foreground">Deslize para ver cada agente. Muda só o jeito de responder; os números continuam sendo os das suas finanças.</p>
      <div className="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-3" role="radiogroup" aria-label="Agente do assistente">
        {AGENT_IDS.map((id) => (
          <div key={id} className={cn('w-[82%] shrink-0 snap-center rounded-2xl border p-4', current === id ? 'border-primary bg-surface-2' : 'border-border')}>
            <b className="block text-base">{AGENTS[id].label}</b>
            <span className="mt-1 block text-xs text-muted-foreground">{AGENTS[id].tagline}</span>
            <div className="mt-4 space-y-2.5">
              {TRAITS[id].map((n, i) => (
                <div key={i} className="flex items-center justify-between gap-3 text-xs">
                  <span>{TRAIT_NAMES_BY[id][i]}</span>
                  <span className="flex gap-1" aria-label={`${n} de 5`}>{[1, 2, 3, 4, 5].map((d) => <i key={d} className={cn('size-2 rounded-full', d <= n ? 'bg-primary' : 'bg-border')} />)}</span>
                </div>
              ))}
            </div>
            <button type="button" role="radio" aria-checked={current === id} disabled={q.isPending || save.isPending} onClick={() => current !== id && save.mutate(id)}
              className={cn('press mt-4 w-full rounded-xl py-2.5 text-sm font-semibold', current === id ? 'bg-primary/15 text-primary' : 'bg-primary text-primary-foreground')}>
              {current === id ? 'Em uso' : 'Usar este agente'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
