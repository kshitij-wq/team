-- Parallel stages: a client can run several stages at once (Integration and Prod refresh, a Bonus cycle next to a live
-- Appraisal cycle...). Each running stage is a thread with its own start and end dates, picked in the Client list.
-- Also: weekly notes and how old they are, the first end date and how often it moved, how long a stage has waited on
-- the client, "has to finish first" links, and one list per client of asks, risks, issues, decisions and actions.
-- Run once in the Supabase SQL editor, after the threads step. Safe to run more than once.

-- A thread is one stage (or "something else") with dates; its label ("HRMS", "Appraisal") is optional.
alter table public.threads drop constraint if exists threads_name_check;
alter table public.threads add constraint threads_name_check check (char_length(name) <= 80);
alter table public.threads drop constraint if exists threads_stage_check;
alter table public.threads add constraint threads_stage_check check (stage in (
  'unsorted', 'onboarding', 'integration', 'uat', 'prod_refresh', 'cycle_live', 'mid_year_cycle', 'bonus_cycle', 'cycle_closed', 'other'));
alter table public.threads add column if not exists done_on date;                 -- unticked: finished that day
alter table public.threads add column if not exists planned_end date;             -- the first end date given (kept by the database)
alter table public.threads add column if not exists end_moves integer not null default 0;  -- how often the end date moved
alter table public.threads add column if not exists waiting_since date;           -- when it started waiting on someone
alter table public.threads add column if not exists noted_at timestamptz;         -- latest weekly note
alter table public.threads add column if not exists last_note text not null default '';
alter table public.threads drop constraint if exists threads_last_note_check;
alter table public.threads add constraint threads_last_note_check check (char_length(last_note) <= 280);
alter table public.threads add column if not exists after_id uuid references public.threads (id) on delete set null;  -- has to wait for

-- The feed can say when a stage started or stopped waiting on someone.
alter table public.activity drop constraint if exists activity_field_check;
alter table public.activity add constraint activity_field_check check (field in ('stage', 'health', 'go_live', 'owner', 'csm', 'waiting'));

-- History the database keeps (nobody writes these directly): stage moves, the first end date, end date moves,
-- since when it waits. The latest note is copied in only by the trigger on activity below.
create or replace function public.thread_stage_log() returns trigger
language plpgsql as $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if tg_op = 'INSERT' then
    new.stage_log := jsonb_build_array(jsonb_build_object('stage', new.stage, 'on', new.started_on));
    new.planned_end := new.go_live;
    new.end_moves := 0;
    new.waiting_since := case when new.waiting_on <> '' then today end;
    new.noted_at := null;
    new.last_note := '';
  else
    new.stage_log := old.stage_log;
    if new.stage is distinct from old.stage then
      new.stage_log := old.stage_log || jsonb_build_array(jsonb_build_object('stage', new.stage, 'on', today));
    end if;
    new.planned_end := coalesce(old.planned_end, new.go_live);
    new.end_moves := old.end_moves + case when old.go_live is not null and new.go_live is distinct from old.go_live then 1 else 0 end;
    new.waiting_since := case when new.waiting_on = '' then null
                              when new.waiting_on is distinct from old.waiting_on then today
                              else old.waiting_since end;
    if coalesce(current_setting('lineup.note', true), '') <> 'on' then
      new.noted_at := old.noted_at;
      new.last_note := old.last_note;
    end if;
  end if;
  return new;
end $$;

-- What a thread is called in the feed: "Integration · HRMS", or its own name for "something else".
create or replace function public.thread_label(t public.threads) returns text
language sql stable as $$
  select case when t.stage = 'other' then t.name
              when t.name = '' then stage_label(t.stage)
              else stage_label(t.stage) || ' · ' || t.name end
$$;

create or replace function public.log_thread_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  cname text;
  label text := thread_label(new);
begin
  if public.radar_seeding() then return null; end if;
  select name into cname from clients where id = new.client_id;
  if tg_op = 'INSERT' then
    insert into activity (kind, text, client_id, thread_id, source)
    values (case when new.stage in ('cycle_live', 'mid_year_cycle', 'bonus_cycle') then 'golive' else 'milestone' end,
            left(format('%s: %s started', cname, label), 280), new.client_id, new.id, 'system');
    if new.waiting_on <> '' then
      insert into activity (kind, text, client_id, thread_id, source, field, old_value, new_value)
      values ('update', left(format('%s: %s is waiting on %s', cname, label, case new.waiting_on when 'client' then 'the client' else 'us' end), 280),
              new.client_id, new.id, 'system', 'waiting', '', new.waiting_on);
    end if;
    return null;
  end if;
  if new.stage is distinct from old.stage then
    insert into activity (kind, text, client_id, thread_id, source)
    values (case when new.stage in ('cycle_live', 'mid_year_cycle', 'bonus_cycle') then 'golive' else 'milestone' end,
            left(format('%s: %s is now in %s', cname, coalesce(nullif(new.name, ''), stage_label(old.stage)), stage_label(new.stage)), 280),
            new.client_id, new.id, 'system');
  end if;
  if new.done_on is not null and old.done_on is null then
    insert into activity (kind, text, client_id, thread_id, source)
    values ('milestone', left(format('%s: %s done', cname, label), 280), new.client_id, new.id, 'system');
  end if;
  if new.health is distinct from old.health then
    insert into activity (kind, text, client_id, thread_id, source)
    values (case when new.health = 'risk' then 'blocker' else 'update' end,
            left(format('%s: %s is %s', cname, label,
                        case new.health when 'risk' then 'at risk' when 'watch' then 'one to watch' else 'back on track' end), 280),
            new.client_id, new.id, 'system');
  end if;
  if new.waiting_on is distinct from old.waiting_on then
    insert into activity (kind, text, client_id, thread_id, source, field, old_value, new_value)
    values ('update', left(format('%s: %s %s', cname, label,
                                  case new.waiting_on when 'client' then 'is waiting on the client' when 'us' then 'is waiting on us'
                                                      else 'is not waiting on anyone' end), 280),
            new.client_id, new.id, 'system', 'waiting', old.waiting_on, new.waiting_on);
  end if;
  return null;
end $$;

-- A note posted on a thread becomes its latest note (shown on the client page and in Delivery).
create or replace function public.note_thread() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.thread_id is not null and new.source = 'manual' then
    perform set_config('lineup.note', 'on', true);
    update threads set noted_at = new.at, last_note = left(new.text, 280) where id = new.thread_id;
    perform set_config('lineup.note', 'off', true);
  end if;
  return null;
end $$;
drop trigger if exists activity_note_thread on public.activity;
create trigger activity_note_thread after insert on public.activity for each row execute function public.note_thread();

-- Asks for the delivery head, risks, issues, decisions and actions, per client.
create table if not exists public.client_items (
  id           uuid primary key default gen_random_uuid(),
  client_id    uuid not null references public.clients (id) on delete cascade,
  thread_id    uuid references public.threads (id) on delete set null,
  kind         text not null check (kind in ('ask', 'risk', 'issue', 'decision', 'action')),
  text         text not null check (char_length(text) between 1 and 280),
  severity     text not null default '' check (severity in ('', 'high', 'medium', 'low')),
  person_id    uuid references public.people (id) on delete set null,
  status       text not null default 'open' check (status in ('open', 'done')),
  answer       text not null default '' check (char_length(answer) <= 80),
  created_at   timestamptz not null default now(),
  resolved_at  timestamptz
);
create index if not exists client_items_client_idx on public.client_items (client_id);

alter table public.client_items enable row level security;
drop policy if exists "read client_items" on public.client_items;
drop policy if exists "add client_items" on public.client_items;
drop policy if exists "edit client_items" on public.client_items;
drop policy if exists "remove client_items" on public.client_items;
create policy "read client_items" on public.client_items for select to anon, authenticated using (true);
create policy "add client_items" on public.client_items for insert to authenticated with check (public.is_editor());
create policy "edit client_items" on public.client_items for update to authenticated using (public.is_editor()) with check (public.is_editor());
create policy "remove client_items" on public.client_items for delete to authenticated using (public.is_editor());
revoke insert, update, delete on public.client_items from anon;
grant select on public.client_items to anon, authenticated;
grant insert, update, delete on public.client_items to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'client_items') then
    alter publication supabase_realtime add table public.client_items;
  end if;
end $$;

-- Each client's current stage becomes its first running stage (once; quietly, without feed posts). It starts on the day
-- the client moved to it (or went live), and an in-progress stage ends on the client's go-live date.
select set_config('radar.seeding', 'on', false);
insert into public.threads (client_id, name, stage, started_on, go_live, product_owner_id, csm_id)
select c.id, '', c.stage,
       least(current_date, coalesce(
         case when c.stage in ('cycle_live', 'mid_year_cycle', 'bonus_cycle') then c.go_live end,
         (select max(a.at)::date from public.activity a where a.client_id = c.id and a.field = 'stage' and a.new_value = c.stage and a.thread_id is null),
         c.created_at::date, current_date)),
       case when c.stage in ('onboarding', 'integration', 'uat', 'prod_refresh') then c.go_live end,
       c.product_owner_id, c.csm_id
from public.clients c
where c.stage in ('onboarding', 'integration', 'uat', 'prod_refresh', 'cycle_live', 'mid_year_cycle', 'bonus_cycle')
  and not exists (select 1 from public.threads t where t.client_id = c.id and t.stage = c.stage and t.done_on is null);
select set_config('radar.seeding', 'off', false);
