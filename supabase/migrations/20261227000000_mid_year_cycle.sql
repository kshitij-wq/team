-- New client stage: Mid-year cycle (a cycle running, so it counts as live, like Cycle live and Bonus cycle).
-- Run once in the Supabase SQL editor. Safe to run more than once.
alter table public.clients drop constraint if exists clients_stage_check;
alter table public.clients add constraint clients_stage_check check (stage in (
  'unsorted', 'onboarding', 'integration', 'uat', 'prod_refresh', 'cycle_live', 'mid_year_cycle', 'bonus_cycle', 'cycle_closed'));

-- Its name in feed posts and timelines.
create or replace function public.stage_label(s text) returns text
language sql immutable as $$
  select case s
    when 'unsorted' then 'Clients' when 'onboarding' then 'Onboarding' when 'integration' then 'Integration'
    when 'uat' then 'UAT' when 'prod_refresh' then 'Prod refresh' when 'cycle_live' then 'Cycle live'
    when 'mid_year_cycle' then 'Mid-year cycle' when 'bonus_cycle' then 'Bonus cycle' when 'cycle_closed' then 'Cycle closed' else s end
$$;

-- Daily numbers: live = a cycle running (live, mid-year or bonus); in progress = onboarding to prod refresh.
create or replace function public.refresh_metrics() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into metrics_daily as m (day, live, impl, building, blockers, updated_at)
  select current_date,
         (select count(*) from clients where stage in ('cycle_live', 'mid_year_cycle', 'bonus_cycle')),
         (select count(*) from clients where stage in ('onboarding', 'integration', 'uat', 'prod_refresh')),
         (select count(*) from features where status in ('ready_dev', 'in_progress', 'dev_review', 'merged_dev', 'ready_demo', 'merged_demo', 'ready_prod')),
         (select count(*) from people where status = 'blocked') + (select count(*) from clients where health = 'risk'),
         now()
  on conflict (day) do update
    set live = excluded.live, impl = excluded.impl, building = excluded.building,
        blockers = excluded.blockers, updated_at = excluded.updated_at;
  return null;
end $$;
