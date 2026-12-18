-- Health from stages: a client's health is worked out from its running stages (late, at risk, blocked, waiting on the
-- client), unless someone sets it by hand. health_auto = true means "from the stages"; false means `health` is an
-- override (ideally with a health_reason). Clients that already carry a health reason (from the tracker) keep their
-- hand-set health; everyone else follows their stages.
-- Run once in the Supabase SQL editor. Safe to run more than once (the second run changes nothing).
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'clients' and column_name = 'health_auto') then
    alter table public.clients add column health_auto boolean not null default true;
    update public.clients set health_auto = false where coalesce(health_reason, '') <> '';
  end if;
end $$;
