-- Health reason (the "why" next to a client's health, shown in Needs attention and the client panel) and a fifth priority, P4.
-- Run once in the Supabase SQL editor. Safe to run more than once.
alter table public.clients add column if not exists health_reason text not null default '';
alter table public.clients drop constraint if exists clients_health_reason_check;
alter table public.clients add constraint clients_health_reason_check check (char_length(health_reason) <= 500);
alter table public.clients drop constraint if exists clients_priority_check;
alter table public.clients add constraint clients_priority_check check (priority is null or priority in ('p0', 'p1', 'p2', 'p3', 'p4'));
