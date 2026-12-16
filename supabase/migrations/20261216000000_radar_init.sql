-- CompUp Radar: clients, people, features and the activity between them.
-- Run once in the Supabase SQL editor (or with `supabase db push`).

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.people (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique check (char_length(name) between 1 and 120),
  role        text not null default 'other'
              check (role in ('product', 'tech', 'cs', 'sales', 'leadership', 'other')),
  title       text not null default '' check (char_length(title) <= 120),
  status      text not null default 'active' check (status in ('active', 'blocked', 'ooo')),
  focus       text not null default '' check (char_length(focus) <= 200),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.clients (
  id                uuid primary key default gen_random_uuid(),
  name              text not null unique check (char_length(name) between 1 and 120),
  stage             text not null default 'onboarding'
                    check (stage in ('onboarding', 'implementation', 'uat', 'live', 'paused', 'churned')),
  health            text not null default 'good' check (health in ('good', 'watch', 'risk')),
  go_live           date,
  product_owner_id  uuid references public.people (id) on delete set null,
  latest_update     text not null default '' check (char_length(latest_update) <= 500),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- Who works on which client (besides the product owner).
create table public.client_people (
  client_id  uuid not null references public.clients (id) on delete cascade,
  person_id  uuid not null references public.people (id) on delete cascade,
  primary key (client_id, person_id)
);

create table public.features (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (char_length(name) between 1 and 160),
  status         text not null default 'planned'
                 check (status in ('planned', 'building', 'review', 'blocked', 'shipped')),
  client_id      uuid references public.clients (id) on delete set null,
  eta            date,
  shipped_at     date,
  latest_update  text not null default '' check (char_length(latest_update) <= 500),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table public.feature_owners (
  feature_id  uuid not null references public.features (id) on delete cascade,
  person_id   uuid not null references public.people (id) on delete cascade,
  primary key (feature_id, person_id)
);

-- The feed. Rows come from people posting updates and from the triggers below.
create table public.activity (
  id          uuid primary key default gen_random_uuid(),
  at          timestamptz not null default now(),
  person_id   uuid references public.people (id) on delete set null,
  kind        text not null default 'update'
              check (kind in ('golive', 'ship', 'blocker', 'milestone', 'update')),
  text        text not null check (char_length(text) between 1 and 280),
  client_id   uuid references public.clients (id) on delete set null,
  feature_id  uuid references public.features (id) on delete set null,
  source      text not null default 'manual' check (source in ('manual', 'system', 'slack'))
);

-- One row per day, kept current by triggers. Feeds the trend lines and "vs yesterday".
create table public.metrics_daily (
  day         date primary key,
  live        integer not null default 0,
  impl        integer not null default 0,
  building    integer not null default 0,
  blockers    integer not null default 0,
  updated_at  timestamptz not null default now()
);

create index client_people_person_idx on public.client_people (person_id);
create index feature_owners_person_idx on public.feature_owners (person_id);
create index features_client_idx on public.features (client_id);
create index activity_at_idx on public.activity (at desc);

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

-- Seed scripts set `radar.seeding = on` so imports don't flood the feed.
create or replace function public.radar_seeding() returns boolean
language sql stable as $$
  select coalesce(current_setting('radar.seeding', true), '') = 'on'
$$;

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger people_touch   before update on public.people   for each row execute function public.touch_updated_at();
create trigger clients_touch  before update on public.clients  for each row execute function public.touch_updated_at();
create trigger features_touch before update on public.features for each row execute function public.touch_updated_at();

create or replace function public.stage_label(s text) returns text
language sql immutable as $$
  select case s
    when 'onboarding' then 'Onboarding' when 'implementation' then 'Implementation'
    when 'uat' then 'UAT' when 'live' then 'Live' when 'paused' then 'Paused'
    when 'churned' then 'Churned' else s end
$$;

create or replace function public.status_label(s text) returns text
language sql immutable as $$
  select case s
    when 'planned' then 'Planned' when 'building' then 'Building' when 'review' then 'In review'
    when 'blocked' then 'Blocked' when 'shipped' then 'Shipped' else s end
$$;

-- Log stage and health changes on clients.
create or replace function public.log_client_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.radar_seeding() then return null; end if;
  if tg_op = 'INSERT' then
    insert into activity (kind, text, client_id, source)
    values ('milestone', format('%s added as a client (%s)', new.name, stage_label(new.stage)), new.id, 'system');
  elsif new.stage is distinct from old.stage then
    insert into activity (kind, text, client_id, source)
    values (case when new.stage = 'live' then 'golive' else 'milestone' end,
            case when new.stage = 'live' then format('%s went live', new.name)
                 else format('%s moved to %s', new.name, stage_label(new.stage)) end,
            new.id, 'system');
  elsif new.health = 'risk' and old.health is distinct from 'risk' then
    insert into activity (kind, text, client_id, source)
    values ('blocker', format('%s flagged at risk', new.name), new.id, 'system');
  end if;
  return null;
end $$;

create trigger clients_log after insert or update on public.clients
  for each row execute function public.log_client_change();

-- Log status changes on features.
create or replace function public.log_feature_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.radar_seeding() then return null; end if;
  if tg_op = 'INSERT' then
    insert into activity (kind, text, client_id, feature_id, source)
    values ('update', format('New feature: %s (%s)', new.name, status_label(new.status)), new.client_id, new.id, 'system');
  elsif new.status is distinct from old.status then
    insert into activity (kind, text, client_id, feature_id, source)
    values (case new.status when 'shipped' then 'ship' when 'blocked' then 'blocker' else 'update' end,
            case new.status when 'shipped' then format('%s shipped', new.name)
                            when 'blocked' then format('%s is blocked', new.name)
                            else format('%s moved to %s', new.name, status_label(new.status)) end,
            new.client_id, new.id, 'system');
  end if;
  return null;
end $$;

create trigger features_log after insert or update on public.features
  for each row execute function public.log_feature_change();

-- Recount today's numbers whenever clients, features or people change.
create or replace function public.refresh_metrics() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into metrics_daily as m (day, live, impl, building, blockers, updated_at)
  select current_date,
         (select count(*) from clients where stage = 'live'),
         (select count(*) from clients where stage in ('onboarding', 'implementation', 'uat')),
         (select count(*) from features where status in ('building', 'review')),
         (select count(*) from features where status = 'blocked')
           + (select count(*) from people where status = 'blocked')
           + (select count(*) from clients where health = 'risk'),
         now()
  on conflict (day) do update
    set live = excluded.live, impl = excluded.impl, building = excluded.building,
        blockers = excluded.blockers, updated_at = excluded.updated_at;
  return null;
end $$;

create trigger clients_metrics  after insert or update or delete on public.clients  for each statement execute function public.refresh_metrics();
create trigger features_metrics after insert or update or delete on public.features for each statement execute function public.refresh_metrics();
create trigger people_metrics   after insert or update or delete on public.people   for each statement execute function public.refresh_metrics();

-- ---------------------------------------------------------------------------
-- Access: anyone with the link can read and edit (no login).
-- To require sign-in later, change `to anon, authenticated` to `to authenticated`.
-- ---------------------------------------------------------------------------

alter table public.people         enable row level security;
alter table public.clients        enable row level security;
alter table public.client_people  enable row level security;
alter table public.features       enable row level security;
alter table public.feature_owners enable row level security;
alter table public.activity       enable row level security;
alter table public.metrics_daily  enable row level security;

do $$
declare t text;
begin
  foreach t in array array['people', 'clients', 'client_people', 'features', 'feature_owners', 'activity'] loop
    execute format('create policy "read %1$s" on public.%1$I for select to anon, authenticated using (true)', t);
    execute format('create policy "add %1$s" on public.%1$I for insert to anon, authenticated with check (true)', t);
    execute format('create policy "edit %1$s" on public.%1$I for update to anon, authenticated using (true) with check (true)', t);
    execute format('create policy "remove %1$s" on public.%1$I for delete to anon, authenticated using (true)', t);
    execute format('grant select, insert, update, delete on public.%I to anon, authenticated', t);
  end loop;
end $$;

-- Metrics are written only by the trigger above.
create policy "read metrics_daily" on public.metrics_daily for select to anon, authenticated using (true);
grant select on public.metrics_daily to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: every open browser hears changes as they happen.
-- ---------------------------------------------------------------------------

alter publication supabase_realtime add table
  public.people, public.clients, public.client_people,
  public.features, public.feature_owners, public.activity, public.metrics_daily;
