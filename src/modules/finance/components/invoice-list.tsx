import { Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Money } from '@/components/kallan/money';
import { formatDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { FinanceData } from '../types';
import { DeleteRecord, FinanceEditor } from './editor';

const STATUS: Record<string, { label: string; cls: string }> = {
  open: { label: 'Aberta', cls: 'bg-primary/15 text-primary' },
  closed: { label: 'Fechada', cls: 'bg-warning/15 text-warning' },
  overdue: { label: 'Vencida', cls: 'bg-destructive/15 text-destructive' },
  paid: { label: 'Paga', cls: 'bg-positive/15 text-positive' },
};

function Row({ i, cardName, canEdit }: { i: FinanceData['invoices'][number]; cardName: string; canEdit: boolean }) {
  const st = STATUS[i.status] ?? { label: i.status, cls: 'bg-surface-2 text-muted-foreground' };
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-border py-4">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{cardName}</p>
        <p className="text-xs text-muted-foreground">{formatDate(i.reference_month, { month: 'long', year: 'numeric' })}{i.due_date ? ` · vence ${formatDate(i.due_date)}` : ''}</p>
      </div>
      <Money value={i.amount} tone={i.status === 'overdue' ? 'negative' : 'neutral'} />
      <span className={cn('rounded-full px-3 py-1 text-xs font-semibold', st.cls)}>{st.label}</span>
      {canEdit && (
        <>
          <FinanceEditor entity="invoice" initial={i}><Button variant="ghost" size="icon-sm" aria-label="Editar fatura" title="Editar fatura"><Pencil /></Button></FinanceEditor>
          <DeleteRecord entity="invoice" id={i.id} />
        </>
      )}
    </div>
  );
}

/** Invoices that need attention first, with a clear status label; paid ones are folded away so the list stays short. */
export function InvoiceList({ data, editable }: { data: FinanceData; editable: boolean }) {
  const name = (id: string) => data.cards.find((c) => c.id === id)?.name ?? 'Cartão';
  const byDue = (a: { due_date: string | null }, b: { due_date: string | null }) => ((a.due_date ?? '') < (b.due_date ?? '') ? 1 : -1);
  const pending = data.invoices.filter((i) => i.status !== 'paid').sort(byDue);
  const paid = data.invoices.filter((i) => i.status === 'paid').sort(byDue);
  if (!data.invoices.length) return <p className="py-5 text-sm text-muted-foreground">Nenhuma fatura registrada.</p>;
  return (
    <>
      {pending.length ? pending.map((i) => <Row key={i.id} i={i} cardName={name(i.card_id)} canEdit={editable && i.source === 'manual'} />) : <p className="py-4 text-sm text-muted-foreground">Nenhuma fatura em aberto.</p>}
      {paid.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer list-none py-4 text-sm text-muted-foreground [&::-webkit-details-marker]:hidden">Faturas pagas ({paid.length})</summary>
          {paid.map((i) => <Row key={i.id} i={i} cardName={name(i.card_id)} canEdit={editable && i.source === 'manual'} />)}
        </details>
      )}
    </>
  );
}
