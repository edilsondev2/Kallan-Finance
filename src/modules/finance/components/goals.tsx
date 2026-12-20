import { useState } from 'react';
import { Plus, Target, Pencil, Repeat } from 'lucide-react';
import { WishesPage } from '@/modules/planning/components/wishes';
import { ProjectsPage } from '@/modules/planning/components/projects';
import { Button } from '@/components/ui/button';
import { Page, PageHeader } from '@/components/kallan/page';
import { Money } from '@/components/kallan/money';
import { DemoBadge } from '@/components/kallan/badges';
import { ProgressBar } from '@/components/kallan/progress-bar';
import { EmptyState } from '@/components/kallan/states';
import { formatDate } from '@/lib/format';
import { useFinanceData } from '../queries';
import { goalProgress, monthKeyOf, recurringExpenses } from '../calculations';
import { FinanceEditor, DeleteRecord } from './editor';
import { GoalWizard } from './goal-wizard';
const PLAN_TABS=[['metas','Metas'],['desejos','Desejos'],['projetos','Projetos'],['recorrentes','Recorrentes']] as const;
type PlanTab=typeof PLAN_TABS[number][0];
function Recurring(){
 const {data}=useFinanceData(); if(!data)return null;
 const list=recurringExpenses(data.transactions,monthKeyOf(new Date()));
 return <div><p className="mb-4 text-sm text-muted-foreground">Gastos que se repetem todo mês nos seus registros. Servem para você prever o que já está comprometido.</p>{list.length?<ul className="space-y-2">{list.map(r=><li key={r.key} className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-4"><span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><Repeat className="size-5"/></span><div className="min-w-0 flex-1"><b className="block truncate text-sm">{r.label}</b><small className="text-xs text-muted-foreground">Presente em {r.months} dos últimos 3 meses</small></div><Money value={r.averageAmount} className="text-sm font-semibold"/></li>)}</ul>:<p className="rounded-2xl border border-border bg-surface p-5 text-sm text-muted-foreground">Nenhuma recorrência confirmada ainda. Com mais meses de registros, elas aparecem aqui.</p>}</div>;
}
export function GoalsPage() {
 const [tab,setTab]=useState<PlanTab>('metas');
 const {data,mode}=useFinanceData(); if(!data)return null;
 if(tab!=='metas') return <Page><PageHeader title="Plano" eyebrow="Seu próximo passo"/><div className="k-sp-tabs" role="tablist" aria-label="Seções do plano">{PLAN_TABS.map(([k,l])=><button key={k} type="button" role="tab" aria-selected={tab===k} className={tab===k?'on':''} onClick={()=>setTab(k)}>{l}</button>)}</div><div key={tab} className="k-sp-body">{tab==='desejos'&&<WishesPage embedded/>}{tab==='projetos'&&<ProjectsPage embedded/>}{tab==='recorrentes'&&<Recurring/>}</div></Page>;
 return <Page><PageHeader title="Plano" eyebrow="Seu próximo passo" description="Transforme planos em progresso, no seu ritmo." actions={<GoalWizard><Button><Plus/> Nova meta</Button></GoalWizard>}/>{mode==='demo'&&<div className="mb-5"><DemoBadge/></div>}<div className="k-sp-tabs" role="tablist" aria-label="Seções do plano">{PLAN_TABS.map(([k,l])=><button key={k} type="button" role="tab" aria-selected={tab===k} className={tab===k?'on':''} onClick={()=>setTab(k)}>{l}</button>)}</div><div className="grid gap-4 md:grid-cols-2">{data.goals.map(g=><article key={g.id} className="surface-card p-6"><div className="flex items-center gap-3"><span className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary"><Target/></span><h2 className="min-w-0 flex-1 break-words font-semibold">{g.title}</h2>{mode!=='demo'&&<><FinanceEditor entity="goal" initial={g}><Button variant="ghost" size="icon-sm" aria-label="Editar meta" title="Editar meta"><Pencil/></Button></FinanceEditor><DeleteRecord entity="goal" id={g.id}/></>}</div><div className="my-5 flex flex-wrap items-end justify-between gap-2"><div><Money value={g.current_amount} className="text-2xl font-semibold"/><p className="mt-1 text-xs text-muted-foreground">de <Money value={g.target_amount}/></p></div><span className="text-sm text-positive">{Math.round(goalProgress(g)*100)}%</span></div><ProgressBar value={goalProgress(g)}/><p className="mt-3 text-xs text-muted-foreground">{goalProgress(g)>=1?'Objetivo alcançado':g.deadline?`Prazo: ${formatDate(g.deadline)}`:'Sem prazo definido'}</p>{mode!=='demo'&&<FinanceEditor entity="contribution" initial={{goal_id:g.id}}><Button className="mt-5 w-full" variant="secondary"><Plus/> Registrar progresso</Button></FinanceEditor>}</article>)}</div>{!data.goals.length&&<EmptyState icon={Target} title="Qual é o seu próximo objetivo?" description="Uma reserva, uma viagem, um novo projeto. Sua primeira meta começa aqui." action={<GoalWizard><Button><Plus/> Criar meta</Button></GoalWizard>}/>}
 </Page>;
}
