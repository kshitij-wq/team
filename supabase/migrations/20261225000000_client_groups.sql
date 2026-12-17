-- Client groups: a client can sit under another one (CreditVidya, Prefr, VA Tech, New Tap and Kuvera under CRED).
-- Run once in the Supabase SQL editor. Safe to run more than once.
select set_config('radar.seeding', 'on', false);  -- no feed posts for these changes

alter table public.clients add column if not exists parent_id uuid references public.clients (id) on delete set null;
alter table public.clients drop constraint if exists clients_parent_not_self;
alter table public.clients add constraint clients_parent_not_self check (parent_id is distinct from id);

-- "VA Tech / New Tap / Kuvera" becomes three clients; New Tap keeps the old row and its history.
update public.clients set name = 'New Tap' where name = 'VA Tech / New Tap / Kuvera';
insert into public.clients (name, stage, health, go_live, product_owner_id, csm_id, cycle_month)
  select n, stage, health, go_live, product_owner_id, csm_id, cycle_month
  from public.clients, (values ('VA Tech'), ('Kuvera')) v(n) where name = 'New Tap'
on conflict (name) do nothing;
insert into public.clients (name, stage) values ('Prefr', 'unsorted') on conflict (name) do nothing;

update public.clients set parent_id = (select id from public.clients where name = 'CRED')
where name in ('CreditVidya', 'Prefr', 'VA Tech', 'New Tap', 'Kuvera');
