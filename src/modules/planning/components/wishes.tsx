import { useMemo , Fragment } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Check, Gift, Pencil, Plus, RotateCcw } from 'lucide-react';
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
import { PRIORITY_LABEL, WISH_KIND_LABEL, monthlyNeeded, ratio, remaining, sortWishes, wishTotals, type Wish } from '../planning';
import { NOT_READY } from '../planning';
import { addProgress, deleteWish, saveWish, setWishStatus } from '../planning.functions';
import { wishesOptions } from '../queries';
import { ConfirmDelete, FormDialog } from './dialogs';

const KEY = ['wishes'];
const PRIORITY_TONE = { high: 'text-destructive', medium: 'text-warning', low: 'text-muted-foreground' } as const;

function WishForm({ wish, children }: { wish?: Wish; children: React.ReactNode }) {
  const save = useServerFn(saveWish);
  const v = <K extends keyof Wish>(k: K, fallback = '') => String(wish?.[k] ?? fallback);
  return (
    <FormDialog title={wish ? 'Editar desejo' : 'Novo desejo'} description="Registre uma compra ou um objetivo e acompanhe quanto já separou." trigger={children} invalidate={KEY}
      onSubmit={async (f) => { await save({ data: { ...(wish ? { id: wish.id } : {}), kind: f['kind'], title: f['title'], estimated_amount: f['estimated_amount'], saved_amount: f['saved_amount'] || 0, priority: f['priority'], target_date: f['target_date'] || null, note: f['note'] || null } as never }); }}>
      <Field label="Nome" htmlFor="wish-title"><Input id="wish-title" name="title" required maxLength={80} defaultValue={v('title')} placeholder="Ex.: Notebook novo" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Tipo" htmlFor="wish-kind"><FieldSelect id="wish-kind" name="kind" defaultValue={v('kind', 'purchase')}>{Object.entries(WISH_KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</FieldSelect></Field>
        <Field label="Prioridade" htmlFor="wish-priority"><FieldSelect id="wish-priority" name="priority" defaultValue={v('priority', 'medium')}>{Object.entries(PRIORITY_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</FieldSelect></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Valor estimado (R$)" htmlFor="wish-est"><Input id="wish-est" name="estimated_amount" inputMode="decimal" required defaultValue={wish ? String(wish.estimated_amount).replace('.', ',') : ''} placeholder="0,00" /></Field>
        <Field label="Já separado (R$)" htmlFor="wish-saved"><Input id="wish-saved" name="saved_amount" inputMode="decimal" defaultValue={wish ? String(wish.saved_amount).replace('.', ',') : ''} placeholder="0,00" /></Field>
      </div>
      <Field label="Quando quer realizar (opcional)" htmlFor="wish-date"><Input id="wish-date" name="target_date" type="date" defaultValue={v('target_date')} /></Field>
      <Field label="Observação (opcional)" htmlFor="wish-note"><Textarea id="wish-note" name="note" maxLength={300} rows={2} defaultValue={v('note')} /></Field>
    </FormDialog>
  );
}

function ProgressForm({ entity, id, children }: { entity: 'wish' | 'project'; id: string; children: React.ReactNode }) {
  const add = useServerFn(addProgress);
  return (
    <FormDialog title="Registrar progresso" description="Informe quanto você separou. Use um valor negativo para corrigir." trigger={children} invalidate={[entity === 'wish' ? 'wishes' : 'projects']}
      onSubmit={async (f) => { await add({ data: { entity, id, amount: f['amount'] } as never }); }}>
      <Field label="Valor (R$)" htmlFor={`prog-${id}`}><Input id={`prog-${id}`} name="amount" inputMode="decimal" required placeholder="0,00" /></Field>
    </FormDialog>
  );
}
export { ProgressForm };

function WishCard({ w }: { w: Wish }) {
  const status = useServerFn(setWishStatus);
  const remove = useServerFn(deleteWish);
  const qc = useQueryClient();
  const done = w.status === 'done';
  const pct = ratio(w.saved_amount, w.estimated_amount);
  const need = monthlyNeeded(w.saved_amount, w.estimated_amount, w.target_date);
  return (
    <article className={cn('surface-card p-5', done && 'opacity-70')}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="break-words font-semibold">{w.title}</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {WISH_KIND_LABEL[w.kind]} · Prioridade <span className={PRIORITY_TONE[w.priority]}>{PRIORITY_LABEL[w.priority].toLowerCase()}</span>
          </p>
        </div>
        <WishForm wish={w}><Button variant="ghost" size="icon-sm" aria-label="Editar desejo" title="Editar desejo"><Pencil /></Button></WishForm>
        <ConfirmDelete label="Excluir desejo" invalidate={KEY} onConfirm={() => remove({ data: { id: w.id } })} />
      </div>
      <div className="my-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <Money value={w.saved_amount} className="text-xl font-semibold" />
          <p className="mt-1 text-xs text-muted-foreground">de <Money value={w.estimated_amount} /></p>
        </div>
        <span className="text-sm text-positive">{Math.round(pct * 100)}%</span>
      </div>
      <ProgressBar value={pct} />
      <p className="mt-3 text-xs text-muted-foreground">
        {done ? 'Realizado' : pct >= 1 ? 'Valor completo separado' : <>Faltam <Money value={remaining(w.saved_amount, w.estimated_amount)} /></>}
        {!done && w.target_date ? ` · até ${formatDate(w.target_date)}` : ''}
        {!done && need !== null ? <> · ~<Money value={need} />/mês</> : null}
      </p>
      {w.note && <p className="mt-2 break-words text-xs text-muted-foreground">{w.note}</p>}
      <div className="mt-4 flex gap-2">
        {!done && <ProgressForm entity="wish" id={w.id}><Button className="flex-1" variant="secondary"><Plus /> Registrar progresso</Button></ProgressForm>}
        <Button variant={done ? 'outline' : 'ghost'} className={done ? 'flex-1' : ''} onClick={async () => { try { await status({ data: { id: w.id, status: done ? 'open' : 'done' } }); await qc.invalidateQueries({ queryKey: KEY }); } catch { toast.error('Não foi possível atualizar.'); } }}>{done ? <><RotateCcw /> Reabrir</> : <><Check /> Concluir</>}</Button>
      </div>
    </article>
  );
}

export function WishesPage({ embedded = false }: { embedded?: boolean } = {}) {
  const Wrap = embedded ? Fragment : Page;
  const userId = useUserId();
  const q = useQuery(wishesOptions(userId));
  const list = useMemo(() => sortWishes(q.data ?? []), [q.data]);
  const totals = useMemo(() => wishTotals(q.data ?? []), [q.data]);
  return (
    <Wrap>
      <PageHeader title="Desejos" eyebrow="Compras e objetivos" description="Registre o que você quer conquistar, com valor e prioridade, e acompanhe o progresso."
        actions={<WishForm><Button><Plus /> Novo desejo</Button></WishForm>} />
      {q.isPending ? <LoadingCards count={3} /> : q.isError ? (q.error instanceof Error && q.error.message.includes(NOT_READY) ? <EmptyState icon={Gift} title="Em ativação" description="Este recurso ainda está sendo ativado na sua conta. Volte em breve." /> : <ErrorState onRetry={() => void q.refetch()} />) : !list.length ? (
        <EmptyState icon={Gift} title="O que você quer conquistar?" description="Uma compra planejada, um objetivo pessoal. Seu primeiro desejo começa aqui." action={<WishForm><Button><Plus /> Adicionar desejo</Button></WishForm>} />
      ) : (
        <>
          {totals.count > 0 && (
            <p className="mb-4 text-sm text-muted-foreground">
              {totals.count} {totals.count === 1 ? 'desejo aberto' : 'desejos abertos'} · <Money value={totals.saved} /> separados de <Money value={totals.estimated} />
            </p>
          )}
          <div className="grid gap-4 md:grid-cols-2">{list.map((w) => <WishCard key={w.id} w={w} />)}</div>
        </>
      )}
    </Wrap>
  );
}
