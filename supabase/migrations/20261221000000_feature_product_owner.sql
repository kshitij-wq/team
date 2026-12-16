-- Each feature gets a product owner; the people in feature_owners are the devs building it.
-- Safe to run more than once.
alter table public.features add column if not exists product_owner_id uuid
  references public.people (id) on delete set null;
create index if not exists features_product_owner_idx on public.features (product_owner_id);
