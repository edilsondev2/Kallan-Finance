import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { SectionTitle } from '@/components/kallan/page';
import { useUserId } from '@/modules/auth/auth-context';
import { AGENTS, AGENT_IDS, type AgentId } from '@/modules/intelligence/agents';
import { setAgent } from '@/modules/planning/planning.functions';
import { agentOptions } from '@/modules/planning/queries';
import { cn } from '@/lib/utils';

/** How the assistant talks to you. Same model and same rules; only the style changes. Saved in your own settings. */
export function AgentPicker({ compact = false }: { compact?: boolean }) {
  const userId = useUserId();
  const qc = useQueryClient();
  const q = useQuery(agentOptions(userId));
  const current: AgentId = q.data ?? 'kallan';
  const save = useMutation({
    mutationFn: (agent: AgentId) => setAgent({ data: { agent } }),
    onMutate: async (agent) => { await qc.cancelQueries({ queryKey: ['ai-agent', userId] }); const prev = qc.getQueryData<AgentId>(['ai-agent', userId]); qc.setQueryData(['ai-agent', userId], agent); return { prev }; },
    onError: (e, _a, ctx) => { qc.setQueryData(['ai-agent', userId], ctx?.prev ?? 'kallan'); toast.error(e instanceof Error && e.message.includes('RECURSO_NAO_ATIVADO') ? 'Os estilos do assistente ainda estão sendo ativados na sua conta.' : 'Não foi possível salvar o estilo do assistente.'); },
    onSettled: () => void qc.invalidateQueries({ queryKey: ['ai-agent', userId] }),
  });
  const Wrap = compact ? 'div' : 'section';
  return (
    <Wrap className={compact ? 'px-1 pb-3' : 'mt-8 max-w-xl'}>
      {!compact && <SectionTitle title="Assistente" />}
      <div className={compact ? 'rounded-2xl border border-border p-3' : 'surface-card p-4'}>
        <p className="text-sm font-medium">Estilo da Kallan</p>
        <p className="mt-1 text-xs text-muted-foreground">Muda só o jeito de responder. Os números continuam sendo os das suas finanças.</p>
        <div role="radiogroup" aria-label="Estilo do assistente" className="mt-3 grid grid-cols-2 gap-2">
          {AGENT_IDS.map((id) => (
            <button key={id} type="button" role="radio" aria-checked={current === id} disabled={q.isPending} onClick={() => current !== id && save.mutate(id)}
              className={cn('press rounded-xl border p-3 text-left', current === id ? 'border-primary bg-surface-2' : 'border-border bg-surface')}>
              <span className="block text-sm font-semibold">{AGENTS[id].label}</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{AGENTS[id].tagline}</span>
            </button>
          ))}
        </div>
      </div>
    </Wrap>
  );
}
