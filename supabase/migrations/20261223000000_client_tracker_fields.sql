-- Clients follow the CompUp client tracker: its stages, plus each client's CSM and cycle month.
-- Run once in the Supabase SQL editor. Safe to run more than once.
select set_config('radar.seeding', 'on', false);  -- no feed posts for these changes

-- CSM and cycle month.
alter table public.clients add column if not exists csm_id uuid references public.people (id) on delete set null;
alter table public.clients add column if not exists cycle_month text not null default '' check (char_length(cycle_month) <= 80);

-- The tracker's stages ("unsorted" stays: it is the Clients bucket for clients not placed yet).
alter table public.clients drop constraint if exists clients_stage_check;
update public.clients set stage = case stage
  when 'implementation' then 'integration' when 'live' then 'cycle_live'
  when 'paused' then 'cycle_closed' when 'churned' then 'cycle_closed' else stage end;
alter table public.clients add constraint clients_stage_check check (stage in (
  'unsorted', 'onboarding', 'integration', 'uat', 'prod_refresh', 'cycle_live', 'bonus_cycle', 'cycle_closed'));
alter table public.clients alter column stage set default 'unsorted';

-- Earlier timeline entries use the old stage names.
update public.activity set
  old_value = case old_value when 'implementation' then 'integration' when 'live' then 'cycle_live'
                             when 'paused' then 'cycle_closed' when 'churned' then 'cycle_closed' else old_value end,
  new_value = case new_value when 'implementation' then 'integration' when 'live' then 'cycle_live'
                             when 'paused' then 'cycle_closed' when 'churned' then 'cycle_closed' else new_value end
where field = 'stage';

-- The timeline can now also record CSM changes.
alter table public.activity drop constraint if exists activity_field_check;
alter table public.activity add constraint activity_field_check check (field in ('stage', 'health', 'go_live', 'owner', 'csm'));

create or replace function public.stage_label(s text) returns text
language sql immutable as $$
  select case s
    when 'unsorted' then 'Clients' when 'onboarding' then 'Onboarding' when 'integration' then 'Integration'
    when 'uat' then 'UAT' when 'prod_refresh' then 'Prod refresh' when 'cycle_live' then 'Cycle live'
    when 'bonus_cycle' then 'Bonus cycle' when 'cycle_closed' then 'Cycle closed' else s end
$$;

create or replace function public.log_client_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  old_name text;
  new_name text;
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
    values (case when new.stage = 'cycle_live' then 'golive' else 'milestone' end,
            case when new.stage = 'unsorted' then format('%s moved back to Clients', new.name)
                 else format('%s moved to %s', new.name, stage_label(new.stage)) end,
            new.id, 'system', 'stage', old.stage, new.stage);
  end if;

  if new.health is distinct from old.health then
    insert into activity (kind, text, client_id, source, field, old_value, new_value)
    values (case when new.health = 'risk' then 'blocker' else 'update' end,
            case new.health when 'risk' then format('%s flagged at risk', new.name)
                            when 'watch' then format('%s marked to watch', new.name)
                            else format('%s back to healthy', new.name) end,
            new.id, 'system', 'health', old.health, new.health);
  end if;

  if new.go_live is distinct from old.go_live
     and not (new.stage = 'cycle_live' and old.stage is distinct from 'cycle_live' and old.go_live is null) then
    insert into activity (kind, text, client_id, source, field, old_value, new_value)
    values ('update',
            case when new.go_live is null then format('%s go-live date cleared', new.name)
                 else format('%s go-live date set to %s', new.name, to_char(new.go_live, 'FMDD Mon YYYY')) end,
            new.id, 'system', 'go_live', old.go_live::text, new.go_live::text);
  end if;

  if new.product_owner_id is distinct from old.product_owner_id then
    select name into old_name from people where id = old.product_owner_id;
    select name into new_name from people where id = new.product_owner_id;
    insert into activity (kind, text, client_id, source, field, old_value, new_value)
    values ('update',
            case when new_name is null then format('%s has no implementation owner now', new.name)
                 else format('%s implementation owner is now %s', new.name, new_name) end,
            new.id, 'system', 'owner', old_name, new_name);
  end if;

  if new.csm_id is distinct from old.csm_id then
    select name into old_name from people where id = old.csm_id;
    select name into new_name from people where id = new.csm_id;
    insert into activity (kind, text, client_id, source, field, old_value, new_value)
    values ('update',
            case when new_name is null then format('%s has no CSM now', new.name)
                 else format('%s CSM is now %s', new.name, new_name) end,
            new.id, 'system', 'csm', old_name, new_name);
  end if;

  return null;
end $$;

-- Daily numbers: live = a cycle running (live or bonus); in progress = onboarding to prod refresh.
create or replace function public.refresh_metrics() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into metrics_daily as m (day, live, impl, building, blockers, updated_at)
  select current_date,
         (select count(*) from clients where stage in ('cycle_live', 'bonus_cycle')),
         (select count(*) from clients where stage in ('onboarding', 'integration', 'uat', 'prod_refresh')),
         (select count(*) from features where status in ('ready_dev', 'in_progress', 'dev_review', 'merged_dev', 'ready_demo', 'merged_demo', 'ready_prod')),
         (select count(*) from people where status = 'blocked') + (select count(*) from clients where health = 'risk'),
         now()
  on conflict (day) do update
    set live = excluded.live, impl = excluded.impl, building = excluded.building,
        blockers = excluded.blockers, updated_at = excluded.updated_at;
  return null;
end $$;

select set_config('radar.seeding', '', false);
