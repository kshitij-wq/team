-- Daily numbers count a client group once: CRED with its sub-clients is 1 client, not 4 (same for RPG and Angel One).
-- A group counts in a bucket if any of its clients is in it. Matches the page (clientCount in lib/format.ts).
-- Run once in the Supabase SQL editor. Safe to run more than once. Past days keep the numbers they were saved with.
create or replace function public.refresh_metrics() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into metrics_daily as m (day, live, impl, building, blockers, updated_at)
  select current_date,
         (select count(distinct coalesce(parent_id, id)) from clients where stage in ('cycle_live', 'mid_year_cycle', 'bonus_cycle')),
         (select count(distinct coalesce(parent_id, id)) from clients where stage in ('onboarding', 'integration', 'uat', 'prod_refresh')),
         (select count(*) from features where status in ('ready_dev', 'in_progress', 'dev_review', 'merged_dev', 'ready_demo', 'merged_demo', 'ready_prod')),
         (select count(*) from people where status = 'blocked') + (select count(distinct coalesce(parent_id, id)) from clients where health = 'risk'),
         now()
  on conflict (day) do update
    set live = excluded.live, impl = excluded.impl, building = excluded.building,
        blockers = excluded.blockers, updated_at = excluded.updated_at;
  return null;
end $$;

-- Today's row with the new rule right away (the function above only runs when something changes).
insert into metrics_daily as m (day, live, impl, building, blockers, updated_at)
select current_date,
       (select count(distinct coalesce(parent_id, id)) from clients where stage in ('cycle_live', 'mid_year_cycle', 'bonus_cycle')),
       (select count(distinct coalesce(parent_id, id)) from clients where stage in ('onboarding', 'integration', 'uat', 'prod_refresh')),
       (select count(*) from features where status in ('ready_dev', 'in_progress', 'dev_review', 'merged_dev', 'ready_demo', 'merged_demo', 'ready_prod')),
       (select count(*) from people where status = 'blocked') + (select count(distinct coalesce(parent_id, id)) from clients where health = 'risk'),
       now()
on conflict (day) do update
  set live = excluded.live, impl = excluded.impl, building = excluded.building,
      blockers = excluded.blockers, updated_at = excluded.updated_at;
