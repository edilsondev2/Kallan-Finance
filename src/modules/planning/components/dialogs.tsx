import { useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2, Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';

/** One small form dialog shared by wishes, projects, steps and progress: same look as the existing editors. */
export function FormDialog({ title, description, trigger, children, submitLabel = 'Salvar', onSubmit, invalidate }: {
  title: string; description?: string; trigger: ReactNode; children: ReactNode; submitLabel?: string;
  onSubmit: (values: Record<string, string>) => Promise<void>; invalidate: string[];
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const qc = useQueryClient();
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    const values = Object.fromEntries(new FormData(e.currentTarget).entries()) as Record<string, string>;
    setBusy(true);
    try {
      await onSubmit(values);
      await Promise.all(invalidate.map((k) => qc.invalidateQueries({ queryKey: [k] })));
      setOpen(false);
      toast.success('Salvo.');
    } catch (err) {
      setError(firstMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setError(''); }}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="top-4 max-h-[calc(100dvh-2rem)] translate-y-0 sm:top-[8vh] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description ?? ' '}</DialogDescription>
        <form onSubmit={submit} className="space-y-4">
          {children}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" className="w-full" disabled={busy}>{busy ? <Loader2 className="animate-spin" /> : <Save />} {submitLabel}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** zod issues arrive as JSON text from the server: show the first human message instead. */
export function firstMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : '';
  try {
    const parsed = JSON.parse(raw) as { message?: string }[];
    if (Array.isArray(parsed) && parsed[0]?.message) return parsed[0].message;
  } catch { /* not JSON */ }
  return raw || 'Não foi possível salvar.';
}

export function ConfirmDelete({ label, onConfirm, invalidate }: { label: string; onConfirm: () => Promise<unknown>; invalidate: string[] }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const qc = useQueryClient();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={label} title={label}><Trash2 className="text-destructive" /></Button>
      </DialogTrigger>
      <DialogContent className="w-[calc(100%-2rem)] rounded-2xl">
        <DialogTitle>{label}?</DialogTitle>
        <DialogDescription>Essa exclusão é permanente.</DialogDescription>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
          <Button variant="destructive" disabled={busy} onClick={async () => {
            setBusy(true); setError('');
            try { await onConfirm(); await Promise.all(invalidate.map((k) => qc.invalidateQueries({ queryKey: [k] }))); setOpen(false); }
            catch (e) { setError(firstMessage(e)); } finally { setBusy(false); }
          }}>{busy ? <Loader2 className="animate-spin" /> : null} Excluir</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
