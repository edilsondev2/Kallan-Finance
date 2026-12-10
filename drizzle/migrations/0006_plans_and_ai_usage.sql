-- Sem chave estrangeira para auth.users (regra da plataforma); a exclusão de conta remove estas linhas explicitamente (privacy.functions.ts).
-- Planos (Free / Start / Pro), consumo mensal de IA e eventos de cobrança.
-- Aditivo: não altera nem apaga nada existente. Sem linha em `subscriptions` = Free.
-- O usuário só LÊ o próprio plano e consumo; quem grava é o servidor (service_role), nunca o navegador.

create table if not exists public.subscriptions (
  user_id uuid primary key,
  plan text not null default 'free' check (plan in ('free', 'start', 'pro')),
  status text not null default 'active' check (status in ('active', 'past_due', 'canceled')),
  current_period_start timestamptz,
  current_period_end timestamptz,
  provider text,
  provider_ref text,
  updated_at timestamptz not null default now()
);
grant select on public.subscriptions to authenticated;
grant all on public.subscriptions to service_role;
alter table public.subscriptions enable row level security;
create policy "Own subscription select" on public.subscriptions for select to authenticated using (user_id = auth.uid());
create trigger subscriptions_updated before update on public.subscriptions for each row execute function public.set_updated_at();

create table if not exists public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  status text not null default 'reserved' check (status in ('reserved', 'completed')),
  conversation_id uuid,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists ai_usage_user_created_idx on public.ai_usage (user_id, created_at);
grant select on public.ai_usage to authenticated;
grant all on public.ai_usage to service_role;
alter table public.ai_usage enable row level security;
create policy "Own ai usage select" on public.ai_usage for select to authenticated using (user_id = auth.uid());

-- Eventos do provedor de pagamento (idempotência do webhook). Só o servidor acessa.
create table if not exists public.billing_events (
  provider text not null,
  event_id text not null,
  user_id uuid,
  event_type text not null,
  received_at timestamptz not null default now(),
  primary key (provider, event_id)
);
grant all on public.billing_events to service_role;
alter table public.billing_events enable row level security;

-- Reserva atômica de uma resposta de IA: só reserva se o total do ciclo (concluídas + reservas recentes) está abaixo do limite.
-- A reserva vira "completed" quando a resposta é entregue e é apagada se a chamada falhar (erro não consome).
create or replace function public.reserve_ai_usage(p_user uuid, p_limit integer, p_start timestamptz, p_end timestamptz)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  used integer;
  new_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 0));
  select count(*) into used from public.ai_usage
   where user_id = p_user and created_at >= p_start and created_at < p_end
     and (status = 'completed' or created_at > now() - interval '5 minutes');
  if used >= p_limit then
    return null;
  end if;
  insert into public.ai_usage (user_id, status) values (p_user, 'reserved') returning id into new_id;
  return new_id;
end;
$$;
revoke all on function public.reserve_ai_usage(uuid, integer, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.reserve_ai_usage(uuid, integer, timestamptz, timestamptz) to service_role;
