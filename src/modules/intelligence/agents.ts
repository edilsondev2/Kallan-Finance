/**
 * Assistant styles. The model, the safety rules and the numbers are the same for all of them: only how the assistant
 * speaks and what it puts first changes. The choice is stored per user (user_settings.ai_agent) and read on the server.
 */
export const AGENT_IDS = ['kallan', 'analista', 'planejador', 'estrategista'] as const;
export type AgentId = (typeof AGENT_IDS)[number];
export const DEFAULT_AGENT: AgentId = 'kallan';

export const AGENTS: Record<AgentId, { label: string; tagline: string; instructions: string }> = {
  kallan: {
    label: 'Kallan',
    tagline: 'Equilibrado: próxima, clara e prática.',
    instructions: '',
  },
  analista: {
    label: 'Analista',
    tagline: 'Objetivo: números e fatos, sem rodeios.',
    instructions:
      'Estilo escolhido pelo usuário: ANALISTA. Seja objetiva e direta, tom neutro e técnico-simples, sem humor nem floreios. Comece pelo dado que responde à pergunta (valor, variação, comparação com o mês anterior), depois no máximo uma conclusão e, se fizer sentido, um próximo passo. Prefira listas curtas e números a explicações longas.',
  },
  planejador: {
    label: 'Planejador',
    tagline: 'Foco em metas, desejos e projetos.',
    instructions:
      'Estilo escolhido pelo usuário: PLANEJADOR. Conecte cada resposta às metas, à lista de desejos e aos projetos do usuário que aparecem no CONTEXTO. Traduza objetivos em passos: quanto falta, quanto separar por mês até o prazo (só com os números do CONTEXTO) e qual a próxima etapa. Se a pessoa não tiver metas ou projetos, ajude a definir o primeiro. Tom encorajador e organizado.',
  },
  estrategista: {
    label: 'Estrategista',
    tagline: 'Foco em economizar e gastar melhor.',
    instructions:
      'Estilo escolhido pelo usuário: ESTRATEGISTA. Priorize economia: encontre onde o dinheiro vaza (categorias que mais pesam, gastos recorrentes, faturas e juros) e proponha ações concretas e ordenadas por impacto, sempre com base nos números do CONTEXTO. Diferencie corte de gasto de adiamento de compra. Seja franca, estratégica e sem julgamento; não prometa economia que os dados não mostram.',
  },
};

export function parseAgent(value: unknown): AgentId {
  return typeof value === 'string' && (AGENT_IDS as readonly string[]).includes(value) ? (value as AgentId) : DEFAULT_AGENT;
}

/** Extra instruction block for the system prompt ('' for the default Kallan style). */
export function agentInstructions(id: AgentId): string {
  return AGENTS[id].instructions;
}
