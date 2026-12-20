import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useUserId } from '@/modules/auth/auth-context';
import type { AgentId } from '@/modules/intelligence/agents';
import { setAgent } from '@/modules/planning/planning.functions';
import { agentOptions } from '@/modules/planning/queries';

/** Current assistant style of the user and a way to change it (optimistic, saved in the user's own settings). */
export function useAgentChoice() {
  const userId = useUserId();
  const qc = useQueryClient();
  const q = useQuery(agentOptions(userId));
  const current: AgentId = q.data ?? 'kallan';
  const save = useMutation({
    mutationFn: (agent: AgentId) => setAgent({ data: { agent } }),
    onMutate: async (agent) => { await qc.cancelQueries({ queryKey: ['ai-agent', userId] }); const prev = qc.getQueryData<AgentId>(['ai-agent', userId]); qc.setQueryData(['ai-agent', userId], agent); return { prev }; },
    onSuccess: () => toast.success('Agente atualizado. A próxima resposta já vem nesse estilo.'),
    onError: (e, _a, ctx) => { qc.setQueryData(['ai-agent', userId], ctx?.prev ?? 'kallan'); toast.error(e instanceof Error && e.message.includes('RECURSO_NAO_ATIVADO') ? 'Os agentes ainda estão sendo ativados na sua conta.' : 'Não foi possível salvar o agente.'); },
    onSettled: () => void qc.invalidateQueries({ queryKey: ['ai-agent', userId] }),
  });
  return { current, loading: q.isPending, saving: save.isPending, choose: (id: AgentId) => { if (id !== current) save.mutate(id); } };
}
