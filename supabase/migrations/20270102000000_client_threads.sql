-- Threads: the pieces of work running side by side at one client (an integration, a UAT round, a prod refresh, a cycle),
-- each with its own stage, health, dates, owner, next step, checklist and stage history. They show on the client's page.
-- A thread with a product is that product's row on the Products page, so this replaces product_tracks (its rows are copied
-- in below; the old table is left alone).
-- Run once in the Supabase SQL editor, after the sign-in step. Safe to run more than once.
create table if not exists public.threads (
  id                uuid primary key default gen_random_uuid(),
  client_id         uuid not null references public.clients (id) on delete cascade,
  name              text not null check (char_length(name) between 1 and 80),
  product           text check (product in ('workforce_planning', 'performance_moderation', 'compensation', 'sales_incentive', 'offer_proposal')),
  stage             text not null default 'onboarding' check (stage in (
                      'unsorted', 'onboarding', 'integration', 'uat', 'prod_refresh', 'cycle_live', 'mid_year_cycle', 'bonus_cycle', 'cycle_closed')),
  health            text not null default 'good' check (health in ('good', 'watch', 'risk')),
  started_on        date not null default current_date,
  go_live           date,
  cycle_month       text not null default '' check (char_length(cycle_month) <= 80),
  product_owner_id  uuid references public.people (id) on delete set null,
  csm_id            uuid references public.people (id) on delete set null,
  next_step         text not null default '' check (char_length(next_step) <= 300),
  waiting_on        text not null default '' check (waiting_on in ('', 'client', 'us')),
  checklist         jsonb not null default '[]' check (jsonb_typeof(checklist) = 'array' and octet_length(checklist::text) <= 6000),
  stage_log         jsonb not null default '[]' check (jsonb_typeof(stage_log) = 'array'),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index if not exists threads_client_idx on public.threads (client_id);

-- Updates can belong to a thread.
alter table public.activity add column if not exists thread_id uuid references public.threads (id) on delete set null;
create index if not exists activity_thread_idx on public.activity (thread_id) where thread_id is not null;

drop trigger if exists threads_touch on public.threads;
create trigger threads_touch before update on public.threads for each row execute function public.touch_updated_at();

-- The database keeps each thread's stage history (the bars on the client page): the first stage from its start date,
-- then every move with the day it happened (India time). Nobody can write the history directly.
create or replace function public.thread_stage_log() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.stage_log := jsonb_build_array(jsonb_build_object('stage', new.stage, 'on', new.started_on));
  else
    new.stage_log := old.stage_log;
    if new.stage is distinct from old.stage then
      new.stage_log := old.stage_log || jsonb_build_array(jsonb_build_object('stage', new.stage, 'on', (now() at time zone 'Asia/Kolkata')::date));
    end if;
  end if;
  return new;
end $$;
drop trigger if exists threads_stage_log on public.threads;
create trigger threads_stage_log before insert or update on public.threads for each row execute function public.thread_stage_log();

-- New threads, moves and health changes show in the activity feed and the client's timeline.
create or replace function public.log_thread_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  cname text;
begin
  select name into cname from clients where id = new.client_id;
  if tg_op = 'INSERT' then
    insert into activity (kind, text, client_id, thread_id, source)
    values ('milestone', left(format('%s: new thread, %s (%s)', cname, new.name, stage_label(new.stage)), 280), new.client_id, new.id, 'system');
    return null;
  end if;
  if new.stage is distinct from old.stage then
    insert into activity (kind, text, client_id, thread_id, source)
    values (case when new.stage in ('cycle_live', 'mid_year_cycle', 'bonus_cycle') then 'golive' else 'milestone' end,
            left(format('%s: %s is now in %s', cname, new.name, stage_label(new.stage)), 280), new.client_id, new.id, 'system');
  end if;
  if new.health is distinct from old.health then
    insert into activity (kind, text, client_id, thread_id, source)
    values (case when new.health = 'risk' then 'blocker' else 'update' end,
            left(format('%s: %s is %s', cname, new.name,
                        case new.health when 'risk' then 'at risk' when 'watch' then 'one to watch' else 'back on track' end), 280),
            new.client_id, new.id, 'system');
  end if;
  return null;
end $$;
drop trigger if exists threads_log on public.threads;
create trigger threads_log after insert or update on public.threads for each row execute function public.log_thread_change();

-- Everyone reads; only editors write (is_editor() comes from the sign-in step).
alter table public.threads enable row level security;
drop policy if exists "read threads" on public.threads;
drop policy if exists "add threads" on public.threads;
drop policy if exists "edit threads" on public.threads;
drop policy if exists "remove threads" on public.threads;
create policy "read threads" on public.threads for select to anon, authenticated using (true);
create policy "add threads" on public.threads for insert to authenticated with check (public.is_editor());
create policy "edit threads" on public.threads for update to authenticated using (public.is_editor()) with check (public.is_editor());
create policy "remove threads" on public.threads for delete to authenticated using (public.is_editor());
revoke insert, update, delete on public.threads from anon;
grant select on public.threads to anon, authenticated;
grant insert, update, delete on public.threads to authenticated;

-- Per-product rows edited on the Products page become threads (once each).
do $$
begin
  if to_regclass('public.product_tracks') is not null then
    insert into public.threads (client_id, name, product, stage, health, cycle_month, go_live, product_owner_id, csm_id, started_on)
    select pt.client_id,
           case pt.product when 'workforce_planning' then 'Workforce planning' when 'performance_moderation' then 'Performance moderation'
                           when 'compensation' then 'Appraisal' when 'sales_incentive' then 'Sales incentive' else 'Offer proposal' end,
           pt.product, pt.stage, pt.health, pt.cycle_month, pt.go_live, pt.product_owner_id, pt.csm_id, pt.updated_at::date
    from public.product_tracks pt
    where not exists (select 1 from public.threads t where t.client_id = pt.client_id and t.product = pt.product);
  end if;
end $$;

-- Every open browser hears changes.
do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'threads') then
    alter publication supabase_realtime add table public.threads;
  end if;
end $$;
