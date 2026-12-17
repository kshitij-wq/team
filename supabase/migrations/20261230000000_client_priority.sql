-- Client priority: P0 (highest), P1, P2, P3, or not set. Shown in the Client list, its filters, the client form and Insights.
-- Run once in the Supabase SQL editor. Safe to run more than once.
alter table public.clients add column if not exists priority text;
alter table public.clients drop constraint if exists clients_priority_check;
alter table public.clients add constraint clients_priority_check check (priority is null or priority in ('p0', 'p1', 'p2', 'p3'));
