-- Orçamento mensal por categoria (opcional, definido pelo próprio usuário).
-- Aditivo: não altera nem apaga nada existente.
create table if not exists public.category_budgets (
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  monthly_limit numeric(14,2) not null check (monthly_limit > 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, category_id)
);
grant select, insert, update, delete on public.category_budgets to authenticated;
grant all on public.category_budgets to service_role;
alter table public.category_budgets enable row level security;
create policy "Own budgets select" on public.category_budgets for select to authenticated using (user_id = auth.uid());
create policy "Own budgets insert" on public.category_budgets for insert to authenticated with check (user_id = auth.uid() and exists (select 1 from public.categories c where c.id = category_id and (c.user_id is null or c.user_id = auth.uid())));
create policy "Own budgets update" on public.category_budgets for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Own budgets delete" on public.category_budgets for delete to authenticated using (user_id = auth.uid());
create trigger category_budgets_updated before update on public.category_budgets for each row execute function public.set_updated_at();
