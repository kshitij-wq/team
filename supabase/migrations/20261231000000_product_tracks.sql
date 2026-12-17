-- Per-product tracking: each product at each client has its own stage, health, cycle month, go-live, implementation owner and CSM
-- (the Products page). A product with no row here shows its client's values until someone edits it on the Products page.
-- Run once in the Supabase SQL editor, after the sign-in step. Safe to run more than once.
create table if not exists public.product_tracks (
  client_id         uuid not null references public.clients (id) on delete cascade,
  product           text not null check (product in ('workforce_planning', 'performance_moderation', 'compensation', 'sales_incentive', 'offer_proposal')),
  stage             text not null default 'unsorted' check (stage in (
                      'unsorted', 'onboarding', 'integration', 'uat', 'prod_refresh', 'cycle_live', 'mid_year_cycle', 'bonus_cycle', 'cycle_closed')),
  health            text not null default 'good' check (health in ('good', 'watch', 'risk')),
  cycle_month       text not null default '' check (char_length(cycle_month) <= 80),
  go_live           date,
  product_owner_id  uuid references public.people (id) on delete set null,
  csm_id            uuid references public.people (id) on delete set null,
  updated_at        timestamptz not null default now(),
  primary key (client_id, product)
);

drop trigger if exists product_tracks_touch on public.product_tracks;
create trigger product_tracks_touch before update on public.product_tracks for each row execute function public.touch_updated_at();

-- Everyone reads; only editors write (is_editor() comes from the sign-in step).
alter table public.product_tracks enable row level security;
drop policy if exists "read product_tracks" on public.product_tracks;
drop policy if exists "add product_tracks" on public.product_tracks;
drop policy if exists "edit product_tracks" on public.product_tracks;
drop policy if exists "remove product_tracks" on public.product_tracks;
create policy "read product_tracks" on public.product_tracks for select to anon, authenticated using (true);
create policy "add product_tracks" on public.product_tracks for insert to authenticated with check (public.is_editor());
create policy "edit product_tracks" on public.product_tracks for update to authenticated using (public.is_editor()) with check (public.is_editor());
create policy "remove product_tracks" on public.product_tracks for delete to authenticated using (public.is_editor());
revoke insert, update, delete on public.product_tracks from anon;
grant select on public.product_tracks to anon, authenticated;
grant insert, update, delete on public.product_tracks to authenticated;

-- Every open browser hears changes.
do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'product_tracks') then
    alter publication supabase_realtime add table public.product_tracks;
  end if;
end $$;
