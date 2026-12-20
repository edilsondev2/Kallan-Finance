import { useMemo , Fragment } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Check, FolderKanban, Pencil, Plus, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Field, FieldSelect } from '@/components/kallan/field';
import { Money } from '@/components/kallan/money';
import { Page, PageHeader } from '@/components/kallan/page';
import { ProgressBar } from '@/components/kallan/progress-bar';
import { EmptyState, ErrorState, LoadingCards } from '@/components/kallan/states';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useUserId } from '@/modules/auth/auth-context';
import { PROJECT_KIND_LABEL, isOverdue, monthlyNeeded, ratio, remaining, stepsSummary, type Project, type ProjectStep } from '../planning';
import { NOT_READY } from '../planning';
import { deleteProject, deleteStep, saveProject, saveStep, setProjectStatus, toggleStep } from '../planning.functions';
import { projectsOptions } from '../queries';
import { ConfirmDelete, FormDialog } from './dialogs';
import { ProgressForm } from './wishes';

const KEY = ['projects'];
const money = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n).replace('.', ','));

function ProjectForm({ project, children }: { project?: Project; children: React.ReactNode }) {
  const save = useServerFn(saveProject);
  const v = <K extends keyof Project>(k: K) => String(project?.[k] ?? '');
  return (
    <FormDialog title={project ? 'Editar projeto' : 'Novo projeto'} description="Um objetivo maior, com valor, prazo e etapas." trigger={children} invalidate={KEY}
      onSubmit={async (f) => { await save({ data: { ...(project ? { id: project.id } : {}), kind: f['kind'], title: f['title'], target_amount: f['target_amount'], saved_amount: f['saved_amount'] || 0, deadline: f['deadline'] || null, note: f['note'] || null } as never }); }}>
      <Field label="Nome" htmlFor="proj-title"><Input id="proj-title" name="title" required maxLength={80} defaultValue={v('title')} placeholder="Ex.: Viagem para a Bahia" /></Field>
      <Field label="Tipo" htmlFor="proj-kind"><FieldSelect id="proj-kind" name="kind" defaultValue={project?.kind ?? 'trip'}>{Object.entries(PROJECT_KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</FieldSelect></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Valor total (R$)" htmlFor="proj-target"><Input id="proj-target" name="target_amount" inputMode="decimal" required defaultValue={money(project?.target_amount)} placeholder="0,00" /></Field>
        <Field label="Já separado (R$)" htmlFor="proj-saved"><Input id="proj-saved" name="saved_amount" inputMode="decimal" defaultValue={money(project?.saved_amount)} placeholder="0,00" /></Field>
      </div>
      <Field label="Prazo (opcional)" htmlFor="proj-deadline"><Input id="proj-deadline" name="deadline" type="date" defaultValue={v('deadline')} /></Field>
      <Field label="Observação (opcional)" htmlFor="proj-note"><Textarea id="proj-note" name="note" maxLength={300} rows={2} defaultValue={v('note')} /></Field>
    </FormDialog>
  );
}

function StepForm({ projectId, step, children }: { projectId: string; step?: ProjectStep; children: React.ReactNode }) {
  const save = useServerFn(saveStep);
  return (
    <FormDialog title={step ? 'Editar etapa' : 'Nova etapa'} description="Uma parte do caminho, com valor e data se quiser." trigger={children} invalidate={KEY}
      onSubmit={async (f) => { await save({ data: { ...(step ? { id: step.id } : {}), project_id: projectId, title: f['title'], amount: f['amount'] || null, due_date: f['due_date'] || null } as never }); }}>
      <Field label="Etapa" htmlFor={`step-title-${step?.id ?? 'new'}`}><Input id={`step-title-${step?.id ?? 'new'}`} name="title" required maxLength={100} defaultValue={step?.title ?? ''} placeholder="Ex.: Comprar passagens" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Valor (opcional)" htmlFor={`step-amount-${step?.id ?? 'new'}`}><Input id={`step-amount-${step?.id ?? 'new'}`} name="amount" inputMode="decimal" defaultValue={money(step?.amount)} placeholder="0,00" /></Field>
        <Field label="Prazo (opcional)" htmlFor={`step-due-${step?.id ?? 'new'}`}><Input id={`step-due-${step?.id ?? 'new'}`} name="due_date" type="date" defaultValue={step?.due_date ?? ''} /></Field>
      </div>
    </FormDialog>
  );
}

function StepRow({ s }: { s: ProjectStep }) {
  const toggle = useServerFn(toggleStep);
  const remove = useServerFn(deleteStep);
  const qc = useQueryClient();
  const late = !s.done && isOverdue(s.due_date);
  return (
    <li className="flex items-center gap-2 py-1.5">
      <input type="checkbox" className="size-5 shrink-0 accent-[var(--primary)]" checked={s.done} aria-label={`Etapa concluída: ${s.title}`}
        onChange={async (e) => { try { await toggle({ data: { id: s.id, done: e.target.checked } }); await qc.invalidateQueries({ queryKey: KEY }); } catch { toast.error('Não foi possível atualizar a etapa.'); } }} />
      <div className="min-w-0 flex-1">
        <p className={cn('break-words text-sm', s.done && 'text-muted-foreground line-through')}>{s.title}</p>
        {(s.amount !== null || s.due_date) && (
          <p className={cn('text-xs', late ? 'text-destructive' : 'text-muted-foreground')}>
            {s.amount !== null && <Money value={s.amount} />}{s.amount !== null && s.due_date ? ' · ' : ''}{s.due_date ? `${late ? 'Atrasada · ' : ''}${formatDate(s.due_date)}` : ''}
          </p>
        )}
      </div>
      <StepForm projectId={s.project_id} step={s}><Button variant="ghost" size="icon-sm" aria-label="Editar etapa" title="Editar etapa"><Pencil /></Button></StepForm>
      <ConfirmDelete label="Excluir etapa" invalidate={KEY} onConfirm={() => remove({ data: { id: s.id } })} />
    </li>
  );
}

function ProjectCard({ p, steps }: { p: Project; steps: ProjectStep[] }) {
  const status = useServerFn(setProjectStatus);
  const remove = useServerFn(deleteProject);
  const qc = useQueryClient();
  const done = p.status === 'done';
  const pct = ratio(p.saved_amount, p.target_amount);
  const need = done ? null : monthlyNeeded(p.saved_amount, p.target_amount, p.deadline);
  const sum = stepsSummary(steps);
  return (
    <article className={cn('surface-card p-5 md:p-6', done && 'opacity-70')}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="break-words font-semibold">{p.title}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{PROJECT_KIND_LABEL[p.kind]}{p.deadline ? ` · prazo ${formatDate(p.deadline)}` : ''}</p>
        </div>
        <ProjectForm project={p}><Button variant="ghost" size="icon-sm" aria-label="Editar projeto" title="Editar projeto"><Pencil /></Button></ProjectForm>
        <ConfirmDelete label="Excluir projeto" invalidate={KEY} onConfirm={() => remove({ data: { id: p.id } })} />
      </div>
      <div className="my-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <Money value={p.saved_amount} className="text-xl font-semibold" />
          <p className="mt-1 text-xs text-muted-foreground">de <Money value={p.target_amount} /></p>
        </div>
        <span className="text-sm text-positive">{Math.round(pct * 100)}%</span>
      </div>
      <ProgressBar value={pct} />
      <p className="mt-3 text-xs text-muted-foreground">
        {done ? 'Projeto concluído' : pct >= 1 ? 'Valor completo separado' : <>Faltam <Money value={remaining(p.saved_amount, p.target_amount)} /></>}
        {need !== null ? <> · ~<Money value={need} />/mês até o prazo</> : null}
        {!done && p.deadline && isOverdue(p.deadline) && pct < 1 ? ' · prazo vencido' : ''}
      </p>
      {p.note && <p className="mt-2 break-words text-xs text-muted-foreground">{p.note}</p>}

      <div className="mt-5 border-t border-border pt-4">
        <div className="mb-1 flex items-center justify-between">
          <h3 className="text-sm font-semibold">Etapas{sum.total ? <span className="ml-2 font-normal text-muted-foreground">{sum.done}/{sum.total}</span> : null}</h3>
          <StepForm projectId={p.id}><Button variant="ghost" size="sm"><Plus /> Etapa</Button></StepForm>
        </div>
        {steps.length ? <ul className="divide-y divide-border">{steps.map((s) => <StepRow key={s.id} s={s} />)}</ul> : <p className="py-2 text-xs text-muted-foreground">Divida o projeto em etapas para acompanhar o caminho.</p>}
      </div>

      <div className="mt-4 flex gap-2">
        {!done && <ProgressForm entity="project" id={p.id}><Button className="flex-1" variant="secondary"><Plus /> Registrar progresso</Button></ProgressForm>}
        <Button variant={done ? 'outline' : 'ghost'} className={done ? 'flex-1' : ''} onClick={async () => {
          try { await status({ data: { id: p.id, status: done ? 'active' : 'done' } }); await qc.invalidateQueries({ queryKey: KEY }); } catch { toast.error('Não foi possível atualizar.'); }
        }}>{done ? <><RotateCcw /> Reabrir</> : <><Check /> Concluir</>}</Button>
      </div>
    </article>
  );
}

export function ProjectsPage({ embedded = false }: { embedded?: boolean } = {}) {
  const Wrap = embedded ? Fragment : Page;
  const userId = useUserId();
  const q = useQuery(projectsOptions(userId));
  const grouped = useMemo(() => {
    const byProject = new Map<string, ProjectStep[]>();
    for (const s of q.data?.steps ?? []) byProject.set(s.project_id, [...(byProject.get(s.project_id) ?? []), s]);
    const list = [...(q.data?.projects ?? [])].sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || a.created_at.localeCompare(b.created_at));
    return { byProject, list };
  }, [q.data]);
  return (
    <Wrap>
      <PageHeader title="Projetos" eyebrow="Objetivos maiores" description="Viagens, um carro, abrir um negócio: organize valor, prazo e etapas em um só lugar."
        actions={<ProjectForm><Button><Plus /> Novo projeto</Button></ProjectForm>} />
      {q.isPending ? <LoadingCards count={2} /> : q.isError ? (q.error instanceof Error && q.error.message.includes(NOT_READY) ? <EmptyState icon={FolderKanban} title="Em ativação" description="Este recurso ainda está sendo ativado na sua conta. Volte em breve." /> : <ErrorState onRetry={() => void q.refetch()} />) : !grouped.list.length ? (
        <EmptyState icon={FolderKanban} title="Qual é o seu próximo grande projeto?" description="Uma viagem, a compra de um veículo, a abertura de um negócio. Comece pelo valor e pelo prazo." action={<ProjectForm><Button><Plus /> Criar projeto</Button></ProjectForm>} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">{grouped.list.map((p) => <ProjectCard key={p.id} p={p} steps={grouped.byProject.get(p.id) ?? []} />)}</div>
      )}
    </Wrap>
  );
}
