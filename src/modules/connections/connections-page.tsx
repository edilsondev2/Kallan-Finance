import { Link } from '@tanstack/react-router';
import { Calendar, ChevronRight, FileText, Landmark, Mail, MessageCircle, NotebookPen, Palette } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Page, PageHeader, SectionTitle } from '@/components/kallan/page';
import { INTEGRATIONS, STATUS_LABEL } from './integrations';

const ICONS: Record<string, LucideIcon> = { whatsapp: MessageCircle, gmail: Mail, 'google-calendar': Calendar, 'google-docs': FileText, canva: Palette, evernote: NotebookPen };

export function ConnectionsPage() {
  return (
    <Page>
      <PageHeader title="Integrações" eyebrow="Conexões com outros apps" description="Os apps abaixo ainda não estão conectados ao Kallan. Mostramos aqui o que está planejado." />
      <SectionTitle title="Já disponível" />
      <Link to="/open-finance" className="surface-card press mb-8 flex items-center gap-4 p-4">
        <span className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary"><Landmark /></span>
        <span className="min-w-0 flex-1"><b className="block text-sm">Bancos (Open Finance)</b><small className="text-xs text-muted-foreground">Conecte suas instituições, somente leitura.</small></span>
        <ChevronRight className="size-4 text-muted-foreground" />
      </Link>
      <SectionTitle title="Em breve" />
      <ul className="grid gap-3 md:grid-cols-2">
        {INTEGRATIONS.map((i) => {
          const Icon = ICONS[i.id] ?? FileText;
          return (
            <li key={i.id} className="surface-card flex items-start gap-4 p-4" aria-disabled="true">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-muted-foreground"><Icon /></span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold">{i.name}</h2>
                  <span className="rounded-full border border-border bg-surface-2 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">{STATUS_LABEL[i.status]}</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{i.description}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </Page>
  );
}
