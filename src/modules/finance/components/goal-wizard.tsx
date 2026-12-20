import { useState, type ReactNode } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useQueryClient } from '@tanstack/react-query';
import { Car, GraduationCap, Home, Loader2, PiggyBank, Plane, Shield, Sparkles } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { saveFinance } from '../finance.functions';
import { financeMutationSchema } from '../schemas';
import { formatBRL } from '@/lib/format';
import { cn } from '@/lib/utils';

const IDEAS: { name: string; icon: LucideIcon }[] = [
  { name: 'Reserva de emergência', icon: Shield },
  { name: 'Viagem', icon: Plane },
  { name: 'Carro', icon: Car },
  { name: 'Casa', icon: Home },
  { name: 'Estudos', icon: GraduationCap },
  { name: 'Outro objetivo', icon: Sparkles },
];
const money = (raw: string) => { const t = raw.trim(); const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t); return Number.isFinite(n) ? n : NaN; };
const addMonths = (n: number) => { const d = new Date(); d.setMonth(d.getMonth() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const STEPS = 4;

/** Create a goal in four short steps: name, target, what is already saved, deadline. Uses the same server function as before. */
export function GoalWizard({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const [saved, setSaved] = useState('');
  const [deadline, setDeadline] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = useServerFn(saveFinance);
  const qc = useQueryClient();
  const targetN = money(target), savedN = saved.trim() ? money(saved) : 0;

  function reset() { setStep(0); setName(''); setTarget(''); setSaved(''); setDeadline(''); setError(''); }
  function next() {
    setError('');
    if (step === 0 && name.trim().length < 2) return setError('Dê um nome para a meta.');
    if (step === 1 && !(targetN > 0)) return setError('Informe quanto você quer juntar.');
    if (step === 2 && (!Number.isFinite(savedN) || savedN < 0)) return setError('Informe um valor válido ou deixe em branco.');
    if (step === 2 && savedN > targetN) return setError('O valor já guardado não pode passar do objetivo.');
    setStep(step + 1);
  }
  async function create() {
    setError(''); setBusy(true);
    try {
      const goal = financeMutationSchema.safeParse({ entity: 'goal', title: name.trim(), target_amount: targetN, deadline: deadline || null });
      if (!goal.success) { setError(goal.error.issues[0]?.message ?? 'Verifique os campos.'); return; }
      const created = (await save({ data: goal.data })) as { id?: string } | null;
      if (savedN > 0 && created?.id) {
        const c = financeMutationSchema.safeParse({ entity: 'contribution', goal_id: created.id, amount: savedN, note: 'Valor inicial' });
        if (c.success) await save({ data: c.data });
      }
      void qc.invalidateQueries({ queryKey: ['finance'] });
      toast.success('Meta criada.'); setOpen(false); reset();
    } catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível criar a meta.'); } finally { setBusy(false); }
  }
  const months = deadline ? Math.max(1, Math.round((new Date(deadline + 'T12:00:00').getTime() - Date.now()) / (30.4 * 86400000))) : null;
  const perMonth = months && targetN > 0 ? Math.max(0, targetN - (savedN || 0)) / months : null;

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="top-4 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] translate-y-0 overflow-y-auto rounded-3xl sm:top-[8vh]">
        <div className="flex gap-1.5" aria-hidden>{Array.from({ length: STEPS }).map((_, i) => <i key={i} className={cn('h-1 flex-1 rounded-full transition-colors', i <= step ? 'bg-primary' : 'bg-border')} />)}</div>
        <DialogTitle className="mt-2 text-2xl">{['Qual é o seu objetivo?', 'Quanto você quer juntar?', 'Quanto já guardou?', 'Até quando?'][step]}</DialogTitle>
        <DialogDescription>{['Escolha uma ideia ou escreva o seu.', 'O valor total da meta.', 'Se ainda não guardou nada, pode pular.', 'Opcional. Com prazo, calculamos quanto guardar por mês.'][step]}</DialogDescription>

        {step === 0 && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              {IDEAS.map(({ name: n, icon: Icon }) => (
                <button key={n} type="button" onClick={() => setName(n === 'Outro objetivo' ? '' : n)} className={cn('press flex flex-col items-center gap-2 rounded-2xl border p-3 text-center text-xs', name === n ? 'border-primary bg-primary/10' : 'border-border')}>
                  <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon className="size-5" /></span>{n}
                </button>
              ))}
            </div>
            <Input aria-label="Nome da meta" placeholder="Nome da meta" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          </div>
        )}
        {step === 1 && <Input aria-label="Valor do objetivo" inputMode="decimal" autoFocus placeholder="R$ 0,00" className="h-14 text-2xl" value={target} onChange={(e) => setTarget(e.target.value)} />}
        {step === 2 && <Input aria-label="Valor já guardado" inputMode="decimal" autoFocus placeholder="R$ 0,00" className="h-14 text-2xl" value={saved} onChange={(e) => setSaved(e.target.value)} />}
        {step === 3 && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">{[['3 meses', 3], ['6 meses', 6], ['1 ano', 12], ['2 anos', 24]].map(([l, n]) => <Button key={String(l)} type="button" size="sm" variant={deadline === addMonths(Number(n)) ? 'default' : 'outline'} onClick={() => setDeadline(addMonths(Number(n)))}>{l}</Button>)}</div>
            <Input aria-label="Prazo" type="date" value={deadline} min={addMonths(0)} onChange={(e) => setDeadline(e.target.value)} />
            <div className="rounded-2xl bg-surface-2 p-4 text-sm">
              <b>{name.trim() || 'Sua meta'}</b>: {Number.isFinite(targetN) ? formatBRL(targetN) : '—'}{savedN > 0 && ` · já guardado ${formatBRL(savedN)}`}
              {perMonth !== null && <p className="mt-1 text-muted-foreground">Para chegar lá, cerca de <b className="text-foreground">{formatBRL(perMonth)}</b> por mês.</p>}
            </div>
          </div>
        )}

        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex gap-2">
          {step > 0 && <Button type="button" variant="outline" onClick={() => { setError(''); setStep(step - 1); }} disabled={busy}>Voltar</Button>}
          {step < STEPS - 1 ? <Button type="button" className="flex-1" onClick={next}>{step === 2 && !saved.trim() ? 'Pular' : 'Continuar'}</Button>
            : <Button type="button" className="flex-1" onClick={() => void create()} disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <PiggyBank />} Criar meta</Button>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
