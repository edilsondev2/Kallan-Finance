-- Agentes de IA, lista de desejos e projetos. Tudo isolado por usuário (RLS).

-- 1) Estilo do assistente escolhido pelo usuário (mesmo modelo; muda só as instruções).
alter table public.user_settings
  add column if not exists ai_agent text not null default 'kallan'
  check (ai_agent in ('kallan','analista','planejador','estrategista'));

-- 2) Lista de desejos: compras e objetivos com valor estimado, prioridade e progresso.
create table public.wishes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  kind text not null default 'purchase' check (kind in ('purchase','goal')),
  title text not null check (char_length(title) between 1 and 80),
  estimated_amount numeric(14,2) not null check (estimated_amount > 0),
  saved_amount numeric(14,2) not null default 0 check (saved_amount >= 0),
  priority text not null default 'medium' check (priority in ('high','medium','low')),
  status text not null default 'open' check (status in ('open','done','archived')),
  target_date date,
  note text check (char_length(note) <= 300),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index wishes_user_idx on public.wishes(user_id);

-- 3) Projetos: objetivos maiores com valor, prazo e etapas.
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  kind text not null default 'other' check (kind in ('trip','vehicle','business','home','study','other')),
  title text not null check (char_length(title) between 1 and 80),
  target_amount numeric(14,2) not null check (target_amount > 0),
  saved_amount numeric(14,2) not null default 0 check (saved_amount >= 0),
  deadline date,
  status text not null default 'active' check (status in ('active','done','archived')),
  note text check (char_length(note) <= 300),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index projects_user_idx on public.projects(user_id);

create table public.project_steps (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null,
  title text not null check (char_length(title) between 1 and 100),
  amount numeric(14,2) check (amount is null or amount >= 0),
  due_date date,
  done boolean not null default false,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index project_steps_project_idx on public.project_steps(project_id);
create index project_steps_user_idx on public.project_steps(user_id);

revoke all on public.wishes, public.projects, public.project_steps from public, anon;
grant select, insert, update, delete on public.wishes, public.projects, public.project_steps to authenticated;
grant all on public.wishes, public.projects, public.project_steps to service_role;
alter table public.wishes enable row level security;
alter table public.projects enable row level security;
alter table public.project_steps enable row level security;

create policy "Own wishes select" on public.wishes for select to authenticated using (user_id = (select auth.uid()));
create policy "Own wishes insert" on public.wishes for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Own wishes update" on public.wishes for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Own wishes delete" on public.wishes for delete to authenticated using (user_id = (select auth.uid()));

create policy "Own projects select" on public.projects for select to authenticated using (user_id = (select auth.uid()));
create policy "Own projects insert" on public.projects for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Own projects update" on public.projects for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Own projects delete" on public.projects for delete to authenticated using (user_id = (select auth.uid()));

-- A etapa só pode apontar para um projeto do próprio usuário (na criação e na edição).
create policy "Own steps select" on public.project_steps for select to authenticated using (user_id = (select auth.uid()));
create policy "Own steps insert" on public.project_steps for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.projects p where p.id = project_id and p.user_id = (select auth.uid())));
create policy "Own steps update" on public.project_steps for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and exists (select 1 from public.projects p where p.id = project_id and p.user_id = (select auth.uid())));
create policy "Own steps delete" on public.project_steps for delete to authenticated using (user_id = (select auth.uid()));

create trigger wishes_updated before update on public.wishes for each row execute function public.set_updated_at();
create trigger projects_updated before update on public.projects for each row execute function public.set_updated_at();
create trigger project_steps_updated before update on public.project_steps for each row execute function public.set_updated_at();
