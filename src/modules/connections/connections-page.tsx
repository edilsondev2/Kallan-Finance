import { Link } from '@tanstack/react-router';
import { Calendar, ChevronRight, FileText, Landmark, Lock, Mail, MessageCircle, NotebookPen, Palette, Plug, ShieldCheck } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Page } from '@/components/kallan/page';
import { IaHero } from '@/components/kallan/ia-hero';
import { INTEGRATIONS, STATUS_LABEL } from './integrations';

const LOOK: Record<string, { icon: LucideIcon; tint: string }> = {
  whatsapp: { icon: MessageCircle, tint: 'bg-emerald-500/15 text-emerald-400 ring-emerald-500/30' },
  gmail: { icon: Mail, tint: 'bg-red-500/15 text-red-400 ring-red-500/30' },
  'google-calendar': { icon: Calendar, tint: 'bg-blue-500/15 text-blue-400 ring-blue-500/30' },
  'google-docs': { icon: FileText, tint: 'bg-sky-500/15 text-sky-400 ring-sky-500/30' },
  canva: { icon: Palette, tint: 'bg-violet-500/15 text-violet-400 ring-violet-500/30' },
  evernote: { icon: NotebookPen, tint: 'bg-lime-500/15 text-lime-400 ring-lime-500/30' },
};

export function ConnectionsPage() {
  return (
    <Page>
      <IaHero icon={Plug} eyebrow="Kallan IA" title="Conexões" text="Traga seus bancos e, em breve, outros apps para a Kallan. Você escolhe o que conectar e pode desfazer quando quiser." />

      <h2 className="text-label mb-3 text-muted-foreground">Disponível agora</h2>
      <Link to="/open-finance" className="press group relative mb-9 flex items-center gap-4 overflow-hidden rounded-3xl border border-primary/40 bg-surface p-5">
        <div aria-hidden className="pointer-events-none absolute -right-10 -top-16 size-44 rounded-full bg-primary/20 blur-3xl" />
        <span className="relative flex size-13 shrink-0 items-center justify-center rounded-2xl bg-primary/15 p-3 text-primary ring-1 ring-primary/30"><Landmark className="size-6" /></span>
        <span className="relative min-w-0 flex-1">
          <b className="block text-base">Bancos (Open Finance)</b>
          <small className="mt-0.5 block text-xs text-muted-foreground">Conecte suas instituições e veja saldos, cartões e movimentações num só lugar.</small>
          <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary"><ShieldCheck className="size-3" /> Somente leitura</span>
        </span>
        <ChevronRight className="relative size-5 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
      </Link>

      <h2 className="text-label mb-3 text-muted-foreground">Em breve</h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {INTEGRATIONS.map((i) => {
          const L = LOOK[i.id] ?? { icon: FileText, tint: 'bg-surface-2 text-muted-foreground ring-border' };
          const Icon = L.icon;
          return (
            <li key={i.id} className="flex items-start gap-4 rounded-2xl border border-border bg-surface p-4" aria-disabled="true">
              <span className={`flex size-12 shrink-0 items-center justify-center rounded-2xl ring-1 ${L.tint}`}><Icon className="size-6" /></span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">{i.name}</h3>
                  <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-2 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground"><Lock className="size-3" /> {STATUS_LABEL[i.status]}</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{i.description}</p>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-6 text-center text-xs text-muted-foreground">Nenhum desses apps está conectado hoje. Avisaremos quando cada um estiver pronto.</p>
    </Page>
  );
}
