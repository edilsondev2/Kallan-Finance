import { queryOptions } from '@tanstack/react-query';
import { getAgent, listProjects, listWishes } from './planning.functions';

export const wishesOptions = (userId: string) => queryOptions({ queryKey: ['wishes', userId], queryFn: () => listWishes(), staleTime: 30_000 });
export const projectsOptions = (userId: string) => queryOptions({ queryKey: ['projects', userId], queryFn: () => listProjects(), staleTime: 30_000 });
export const agentOptions = (userId: string) => queryOptions({ queryKey: ['ai-agent', userId], queryFn: () => getAgent(), staleTime: 60_000 });
