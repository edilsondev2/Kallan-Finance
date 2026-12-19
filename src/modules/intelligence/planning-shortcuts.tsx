import { Link } from '@tanstack/react-router';
import { ChevronRight, FolderKanban, Gift, Plug } from 'lucide-react';
import { SectionTitle } from '@/components/kallan/page';
import { AgentPicker } from '@/modules/settings/components/agent-picker';

const ITEMS = [
  { to: '/desejos', title: 'Desejos', text: 'Compras e objetivos com valor, prioridade e progresso.', icon: Gift },
  { to: '/projetos', title: 'Projetos', text: 'Viagem, veículo, negócio: valor, prazo e etapas.', icon: FolderKanban },
  { to: '/integracoes', title: 'Integrações', text: 'WhatsApp, Gmail, Calendar e outros (em breve).', icon: Plug },
] as const;

/** In Kallan Intelligence: choose how the assistant talks, and reach the planning areas. */
export function PlanningShortcuts() {
  return (
    <div className="mt-8">
      <AgentPicker />
      <section className="mt-8 max-w-xl">
        <SectionTitle title="Planejar e conectar" />
        <div className="space-y-2">
          {ITEMS.map(({ to, title, text, icon: Icon }) => (
            <Link key={to} to={to} className="surface-card press flex items-center gap-4 p-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon className="size-5" /></span>
              <span className="min-w-0 flex-1"><b className="block text-sm">{title}</b><small className="text-xs text-muted-foreground">{text}</small></span>
              <ChevronRight className="size-4 text-muted-foreground" />
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
