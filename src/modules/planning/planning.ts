import { z } from 'zod';

/** Pure rules for Lista de desejos and Projetos: labels, validation, progress. No I/O here, so it is easy to test. */

export const WISH_KIND_LABEL = { purchase: 'Compra', goal: 'Objetivo' } as const;
export const PRIORITY_LABEL = { high: 'Alta', medium: 'Média', low: 'Baixa' } as const;
export const PROJECT_KIND_LABEL = { trip: 'Viagem', vehicle: 'Veículo', business: 'Negócio', home: 'Casa', study: 'Estudos', other: 'Outro' } as const;
export type WishKind = keyof typeof WISH_KIND_LABEL;
export type Priority = keyof typeof PRIORITY_LABEL;
export type ProjectKind = keyof typeof PROJECT_KIND_LABEL;

export type Wish = {
  id: string; user_id: string; kind: WishKind; title: string; estimated_amount: number; saved_amount: number;
  priority: Priority; status: 'open' | 'done' | 'archived'; target_date: string | null; note: string | null;
  completed_at: string | null; created_at: string; updated_at: string;
};
export type Project = {
  id: string; user_id: string; kind: ProjectKind; title: string; target_amount: number; saved_amount: number;
  deadline: string | null; status: 'active' | 'done' | 'archived'; note: string | null;
  completed_at: string | null; created_at: string; updated_at: string;
};
export type ProjectStep = {
  id: string; project_id: string; user_id: string; title: string; amount: number | null; due_date: string | null;
  done: boolean; done_at: string | null; created_at: string; updated_at: string;
};

/** "1.234,56" or "1234.56" -> 1234.56 (NaN when it is not a number). */
export function parseMoney(raw: string | number): number {
  if (typeof raw === 'number') return raw;
  const s = raw.trim().replace(/[R$\s]/g, '');
  if (!s) return NaN;
  const normalized = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s;
  return /^-?\d+(\.\d+)?$/.test(normalized) ? Number(normalized) : NaN;
}

const money = z.preprocess((v) => (typeof v === 'string' ? parseMoney(v) : v), z.number({ message: 'Informe um valor válido.' }).finite('Informe um valor válido.').max(999999999999, 'Valor alto demais.'));
const positive = money.pipe(z.number().positive('Informe um valor maior que zero.'));
const nonNegative = money.pipe(z.number().min(0, 'O valor não pode ser negativo.'));
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida.').refine((v) => { const d = new Date(`${v}T12:00:00Z`); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v; }, 'Data inválida.');
const savedAmount = z.preprocess((v) => (v === '' || v === undefined || v === null ? 0 : v), nonNegative);
const optionalDate = z.preprocess((v) => (v === '' || v === undefined ? null : v), date.nullable());
const optionalText = (max: number) => z.preprocess((v) => (typeof v === 'string' ? v.trim() || null : v ?? null), z.string().max(max, `Use no máximo ${max} caracteres.`).nullable());
const title = (max: number) => z.string().trim().min(1, 'Informe um nome.').max(max, `Use no máximo ${max} caracteres.`);
const id = z.string().uuid().optional();

export const wishInputSchema = z.object({
  id,
  kind: z.enum(['purchase', 'goal']),
  title: title(80),
  estimated_amount: positive,
  saved_amount: savedAmount,
  priority: z.enum(['high', 'medium', 'low']),
  target_date: optionalDate,
  note: optionalText(300),
});
export const projectInputSchema = z.object({
  id,
  kind: z.enum(['trip', 'vehicle', 'business', 'home', 'study', 'other']),
  title: title(80),
  target_amount: positive,
  saved_amount: savedAmount,
  deadline: optionalDate,
  note: optionalText(300),
});
export const stepInputSchema = z.object({
  id,
  project_id: z.string().uuid(),
  title: title(100),
  amount: z.preprocess((v) => (v === '' || v === undefined || v === null ? null : v), nonNegative.nullable()),
  due_date: optionalDate,
});
export const progressInputSchema = z.object({
  entity: z.enum(['wish', 'project']),
  id: z.string().uuid(),
  amount: money.pipe(z.number().refine((n) => n !== 0, 'Informe um valor diferente de zero.')),
});

export const ratio = (saved: number, target: number) => (target > 0 ? Math.max(0, Math.min(1, saved / target)) : 0);
export const remaining = (saved: number, target: number) => Math.max(0, target - saved);

/** Whole months from `today` to `date` counting the current one (min. 1), or null when there is no future date. */
export function monthsUntil(date: string | null, today: Date): number | null {
  if (!date) return null;
  const end = new Date(`${date}T12:00:00`);
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  if (end.getTime() < t.getTime()) return null;
  return Math.max(1, (end.getFullYear() - t.getFullYear()) * 12 + (end.getMonth() - t.getMonth()) + (end.getDate() >= t.getDate() ? 1 : 0));
}

/** How much to set aside per month to arrive at the date; null when there is no future date or nothing left to save. */
export function monthlyNeeded(saved: number, target: number, date: string | null, today = new Date()): number | null {
  const left = remaining(saved, target);
  const months = monthsUntil(date, today);
  if (left <= 0 || months === null) return null;
  return Math.ceil((left / months) * 100) / 100;
}

const PRIORITY_RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 };
/** Open wishes first (by priority, then oldest), finished ones last. */
export function sortWishes(list: Wish[]): Wish[] {
  return [...list].sort((a, b) => {
    const done = Number(a.status !== 'open') - Number(b.status !== 'open');
    if (done) return done;
    return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || a.created_at.localeCompare(b.created_at);
  });
}

export function wishTotals(list: Wish[]) {
  const open = list.filter((w) => w.status === 'open');
  return {
    count: open.length,
    estimated: open.reduce((s, w) => s + w.estimated_amount, 0),
    saved: open.reduce((s, w) => s + Math.min(w.saved_amount, w.estimated_amount), 0),
  };
}

export function stepsSummary(steps: ProjectStep[]) {
  const done = steps.filter((s) => s.done).length;
  return { done, total: steps.length, ratio: steps.length ? done / steps.length : 0 };
}

export function isOverdue(date: string | null, today = new Date()): boolean {
  if (!date) return false;
  const t = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  return date < t;
}

/** Marker thrown by the server when the planning tables are not in the database this app is connected to (yet). */
export const NOT_READY = 'RECURSO_NAO_ATIVADO';
/** True for Postgres/PostgREST "table or column does not exist" errors. */
export function isMissingSchema(err: { code?: string | undefined; message?: string | undefined } | null | undefined): boolean {
  if (!err) return false;
  return err.code === '42P01' || err.code === '42703' || err.code === 'PGRST205' || err.code === 'PGRST204' || /does not exist|schema cache/i.test(err.message ?? '');
}
