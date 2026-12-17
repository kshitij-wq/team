-- Sign-in for editing. Anyone with the link can still view everything; only accounts listed in `editors` can change anything.
-- Run once in the Supabase SQL editor. Safe to run more than once.
-- Before or after running it: create the two accounts in Supabase → Authentication → Users → Add user (email + password, tick
-- "Auto confirm user"), and turn off public sign-ups (Authentication → Sign In / Providers → "Allow new users to sign up").

-- 1. Who may edit. Emails are stored lower-case. Only the SQL editor can change this list.
create table if not exists public.editors (
  email     text primary key check (email = lower(email) and position('@' in email) > 1),
  role      text not null default 'editor' check (role in ('owner', 'editor')),
  added_at  timestamptz not null default now()
);
alter table public.editors enable row level security;
drop policy if exists "see own editor row" on public.editors;
create policy "see own editor row" on public.editors for select to authenticated
  using (email = lower(coalesce(auth.jwt() ->> 'email', '')));
revoke all on public.editors from anon, authenticated;
grant select on public.editors to authenticated;

-- 2. Is the signed-in account an editor? Used by every write policy below.
create or replace function public.is_editor() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.editors where email = lower(coalesce(auth.jwt() ->> 'email', '')))
$$;
revoke all on function public.is_editor() from public;
grant execute on function public.is_editor() to anon, authenticated;

-- 3. Every table: everyone reads, only editors add, edit or delete.
do $$
declare t text;
begin
  foreach t in array array['people', 'clients', 'client_people', 'features', 'feature_owners', 'activity', 'tasks', 'product_tracks'] loop
    continue when to_regclass('public.' || t) is null;  -- tables from later steps are covered when they are created
    execute format('drop policy if exists "add %1$s" on public.%1$I', t);
    execute format('drop policy if exists "edit %1$s" on public.%1$I', t);
    execute format('drop policy if exists "remove %1$s" on public.%1$I', t);
    execute format('create policy "add %1$s" on public.%1$I for insert to authenticated with check (public.is_editor())', t);
    execute format('create policy "edit %1$s" on public.%1$I for update to authenticated using (public.is_editor()) with check (public.is_editor())', t);
    execute format('create policy "remove %1$s" on public.%1$I for delete to authenticated using (public.is_editor())', t);
    execute format('revoke insert, update, delete on public.%I from anon', t);
    execute format('grant select on public.%I to anon, authenticated', t);
    execute format('grant insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- 4. The two accounts. Replace both emails with the real ones (same as in Authentication → Users), then run.
insert into public.editors (email, role) values
  (lower('owner@compup.io'),  'owner'),   -- your own email
  (lower('editor@compup.io'), 'editor')   -- the shared editing account
on conflict (email) do update set role = excluded.role;
