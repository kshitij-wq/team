-- Which CompUp products each client uses (or will use). Drives the Products page.
-- Run once in the Supabase SQL editor. Safe to run more than once.
alter table public.clients add column if not exists products text[] not null default '{}';
alter table public.clients drop constraint if exists clients_products_check;
alter table public.clients add constraint clients_products_check check (products <@ array[
  'workforce_planning', 'performance_moderation', 'compensation', 'sales_incentive', 'offer_proposal']::text[]);
