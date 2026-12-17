-- People page teams: Sales & marketing, Operations and Leadership get their own tabs.
-- Run once in the Supabase SQL editor. Safe to run more than once.

-- New "operations" team.
alter table public.people drop constraint if exists people_role_check;
alter table public.people add constraint people_role_check
  check (role in ('product', 'tech', 'cs', 'sales', 'operations', 'leadership', 'other'));

-- New people (or fix their team and title if they are already there).
insert into public.people (name, role, title) values
  ('Manoj P',         'sales',      'Director of Sales'),
  ('Shalini',         'sales',      'SDR'),
  ('Shradha Vadhone', 'sales',      'Marketing Manager'),
  ('Meenal Jha',      'operations', ''),
  ('Ramesh Konatham', 'leadership', ''),
  ('Anurag',          'leadership', ''),
  ('Anshul Mishra',   'leadership', '')
on conflict (name) do update set role = excluded.role, title = excluded.title;
