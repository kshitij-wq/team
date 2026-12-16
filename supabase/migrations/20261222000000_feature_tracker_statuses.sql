-- Features use the statuses from the weekly Product & Engineering tracker, and remember their last move
-- (from which status, and on which day). Safe to run more than once.
select set_config('radar.seeding', 'on', false);  -- no feed posts for these changes

-- Product owner on features (in case the earlier step wasn't run).
alter table public.features add column if not exists product_owner_id uuid references public.people (id) on delete set null;
create index if not exists features_product_owner_idx on public.features (product_owner_id);

-- The tracker's statuses.
alter table public.features drop constraint if exists features_status_check;
update public.features set status = case status
  when 'planned' then 'not_picked' when 'building' then 'in_progress' when 'review' then 'dev_review'
  when 'blocked' then 'on_hold' when 'shipped' then 'merged_prod' else status end;
alter table public.features add constraint features_status_check check (status in (
  'not_picked', 'discussion', 'discussion_done', 'ready_dev', 'in_progress', 'dev_review', 'merged_dev',
  'ready_demo', 'merged_demo', 'ready_prod', 'merged_prod', 'on_hold'));
alter table public.features alter column status set default 'not_picked';

-- Where it was before its last move, and when it moved.
alter table public.features add column if not exists prev_status text;
alter table public.features add column if not exists moved_on date;
alter table public.features drop constraint if exists features_prev_status_check;
alter table public.features add constraint features_prev_status_check check (prev_status is null or prev_status in (
  'not_picked', 'discussion', 'discussion_done', 'ready_dev', 'in_progress', 'dev_review', 'merged_dev',
  'ready_demo', 'merged_demo', 'ready_prod', 'merged_prod', 'on_hold'));

create or replace function public.status_label(s text) returns text
language sql immutable as $$
  select case s
    when 'not_picked' then 'Not picked' when 'discussion' then 'Needs discussion' when 'discussion_done' then 'Discussion done'
    when 'ready_dev' then 'Ready for dev' when 'in_progress' then 'In progress' when 'dev_review' then 'Dev review pending'
    when 'merged_dev' then 'Merged to dev' when 'ready_demo' then 'Ready for demo' when 'merged_demo' then 'Merged to demo'
    when 'ready_prod' then 'Ready for prod' when 'merged_prod' then 'Merged to prod' when 'on_hold' then 'On hold'
    else s end
$$;

-- Moving a feature records where it came from; reaching prod fills in the date.
create or replace function public.track_feature_move() returns trigger
language plpgsql as $$
begin
  if new.status is distinct from old.status and new.prev_status is not distinct from old.prev_status then
    new.prev_status := old.status;
    new.moved_on := current_date;
  end if;
  if new.status = 'merged_prod' and new.shipped_at is null then new.shipped_at := current_date; end if;
  return new;
end $$;
drop trigger if exists features_move on public.features;
create trigger features_move before update on public.features for each row execute function public.track_feature_move();

-- Feed posts for features, in the tracker's words.
create or replace function public.log_feature_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.radar_seeding() then return null; end if;
  if tg_op = 'INSERT' then
    insert into activity (kind, text, client_id, feature_id, source)
    values ('update', format('New feature: %s (%s)', new.name, status_label(new.status)), new.client_id, new.id, 'system');
  elsif new.status is distinct from old.status then
    insert into activity (kind, text, client_id, feature_id, source)
    values (case when new.status = 'merged_prod' then 'ship' else 'update' end,
            format('%s: %s → %s', new.name, status_label(old.status), status_label(new.status)),
            new.client_id, new.id, 'system');
  end if;
  return null;
end $$;

-- Daily numbers: features in flight are those being built, on demo or waiting for prod.
create or replace function public.refresh_metrics() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into metrics_daily as m (day, live, impl, building, blockers, updated_at)
  select current_date,
         (select count(*) from clients where stage = 'live'),
         (select count(*) from clients where stage in ('onboarding', 'implementation', 'uat')),
         (select count(*) from features where status in ('ready_dev', 'in_progress', 'dev_review', 'merged_dev', 'ready_demo', 'merged_demo', 'ready_prod')),
         (select count(*) from people where status = 'blocked') + (select count(*) from clients where health = 'risk'),
         now()
  on conflict (day) do update
    set live = excluded.live, impl = excluded.impl, building = excluded.building,
        blockers = excluded.blockers, updated_at = excluded.updated_at;
  return null;
end $$;

select set_config('radar.seeding', '', false);
