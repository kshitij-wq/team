-- Daily tasks (who worked on what, for which client, on which day) and a fuller client timeline.
-- Run once in the Supabase SQL editor. Safe to run more than once.

-- ---------------------------------------------------------------------------
-- 1. Daily tasks
-- ---------------------------------------------------------------------------

create table if not exists public.tasks (
  id          uuid primary key default gen_random_uuid(),
  day         date not null default current_date,
  person_id   uuid not null references public.people (id) on delete cascade,
  client_id   uuid references public.clients (id) on delete set null,
  text        text not null check (char_length(text) between 1 and 280),
  status      text not null default 'doing' check (status in ('todo', 'doing', 'done', 'blocked')),
  source      text not null default 'manual' check (source in ('manual', 'slack', 'sheet')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists tasks_day_idx on public.tasks (day desc);
create index if not exists tasks_person_idx on public.tasks (person_id);
create index if not exists tasks_client_idx on public.tasks (client_id);

drop trigger if exists tasks_touch on public.tasks;
create trigger tasks_touch before update on public.tasks for each row execute function public.touch_updated_at();

-- Same access as the other tables: anyone with the link can read and edit.
alter table public.tasks enable row level security;
drop policy if exists "read tasks" on public.tasks;
drop policy if exists "add tasks" on public.tasks;
drop policy if exists "edit tasks" on public.tasks;
drop policy if exists "remove tasks" on public.tasks;
create policy "read tasks" on public.tasks for select to anon, authenticated using (true);
create policy "add tasks" on public.tasks for insert to anon, authenticated with check (true);
create policy "edit tasks" on public.tasks for update to anon, authenticated using (true) with check (true);
create policy "remove tasks" on public.tasks for delete to anon, authenticated using (true);
grant select, insert, update, delete on public.tasks to anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tasks') then
    alter publication supabase_realtime add table public.tasks;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Timeline: every client change records what it changed from and to
-- ---------------------------------------------------------------------------

alter table public.activity add column if not exists field text
  check (field in ('stage', 'health', 'go_live', 'owner'));
alter table public.activity add column if not exists old_value text check (char_length(old_value) <= 120);
alter table public.activity add column if not exists new_value text check (char_length(new_value) <= 120);
create index if not exists activity_client_idx on public.activity (client_id, at desc);

create or replace function public.log_client_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  old_owner text;
  new_owner text;
begin
  if public.radar_seeding() then return null; end if;

  if tg_op = 'INSERT' then
    insert into activity (kind, text, client_id, source, field, new_value)
    values ('milestone',
            case when new.stage = 'unsorted' then format('%s added as a client', new.name)
                 else format('%s added as a client (%s)', new.name, stage_label(new.stage)) end,
            new.id, 'system', 'stage', new.stage);
    return null;
  end if;

  if new.stage is distinct from old.stage then
    insert into activity (kind, text, client_id, source, field, old_value, new_value)
    values (case when new.stage = 'live' then 'golive' else 'milestone' end,
            case when new.stage = 'live' then format('%s went live', new.name)
                 when new.stage = 'unsorted' then format('%s moved back to Clients', new.name)
                 else format('%s moved to %s', new.name, stage_label(new.stage)) end,
            new.id, 'system', 'stage', old.stage, new.stage);
  end if;

  if new.health is distinct from old.health then
    insert into activity (kind, text, client_id, source, field, old_value, new_value)
    values (case when new.health = 'risk' then 'blocker' else 'update' end,
            case new.health when 'risk' then format('%s flagged at risk', new.name)
                            when 'watch' then format('%s marked to watch', new.name)
                            else format('%s back on track', new.name) end,
            new.id, 'system', 'health', old.health, new.health);
  end if;

  -- Going live fills in today's date by itself; that isn't worth a separate entry.
  if new.go_live is distinct from old.go_live
     and not (new.stage = 'live' and old.stage is distinct from 'live' and old.go_live is null) then
    insert into activity (kind, text, client_id, source, field, old_value, new_value)
    values ('update',
            case when new.go_live is null then format('%s go-live date cleared', new.name)
                 else format('%s go-live date set to %s', new.name, to_char(new.go_live, 'FMDD Mon YYYY')) end,
            new.id, 'system', 'go_live', old.go_live::text, new.go_live::text);
  end if;

  if new.product_owner_id is distinct from old.product_owner_id then
    select name into old_owner from people where id = old.product_owner_id;
    select name into new_owner from people where id = new.product_owner_id;
    insert into activity (kind, text, client_id, source, field, old_value, new_value)
    values ('update',
            case when new_owner is null then format('%s has no product owner now', new.name)
                 else format('%s product owner is now %s', new.name, new_owner) end,
            new.id, 'system', 'owner', old_owner, new_owner);
  end if;

  return null;
end $$;

-- Older entries only have the sentence ("CRED moved to UAT"); work out the stage from it.
update public.activity a
set field = 'stage', new_value = x.new_stage
from (
  select a.id,
         case
           when a.text = c.name || ' went live' then 'live'
           when a.text = c.name || ' moved back to Clients' then 'unsorted'
           when a.text = c.name || ' added as a client' then 'unsorted'
           else (select s from unnest(array['unsorted', 'onboarding', 'implementation', 'uat', 'live', 'paused', 'churned']) s
                 where a.text in (c.name || ' moved to ' || stage_label(s), c.name || ' added as a client (' || stage_label(s) || ')')
                 limit 1)
         end as new_stage
  from public.activity a
  join public.clients c on c.id = a.client_id
  where a.field is null and a.source = 'system' and a.feature_id is null
) x
where a.id = x.id and x.new_stage is not null;

update public.activity a
set field = 'health', new_value = 'risk'
from public.clients c
where c.id = a.client_id and a.field is null and a.source = 'system' and a.text = c.name || ' flagged at risk';

-- ...and the stage each move came from: the stage the entry before it moved to.
update public.activity a
set old_value = s.prev
from (
  select id, lag(new_value) over (partition by client_id order by at) as prev
  from public.activity
  where field = 'stage'
) s
where a.id = s.id and a.field = 'stage' and a.old_value is null and s.prev is not null
  and a.text not like '%added as a client%';

-- ---------------------------------------------------------------------------
-- 3. Standup items already posted to the feed become daily tasks (the feed keeps them too)
-- ---------------------------------------------------------------------------

insert into public.tasks (day, person_id, client_id, text, status, source, created_at)
select (a.at at time zone 'Asia/Kolkata')::date, a.person_id, a.client_id, a.text, 'doing',
       case when a.source = 'slack' then 'slack' else 'manual' end, a.at
from public.activity a
where a.kind = 'update' and a.person_id is not null and a.feature_id is null
  and a.source in ('manual', 'slack')
  and not exists (select 1 from public.tasks t
                  where t.person_id = a.person_id and t.text = a.text and t.created_at = a.at);
