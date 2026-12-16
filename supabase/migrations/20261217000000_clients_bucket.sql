-- Add a "Clients" bucket (stage 'unsorted') as the first column. Every new client starts there
-- and is moved by hand into Onboarding, Implementation, UAT or Live.

alter table public.clients drop constraint if exists clients_stage_check;
alter table public.clients add constraint clients_stage_check
  check (stage in ('unsorted', 'onboarding', 'implementation', 'uat', 'live', 'paused', 'churned'));
alter table public.clients alter column stage set default 'unsorted';

create or replace function public.stage_label(s text) returns text
language sql immutable as $$
  select case s
    when 'unsorted' then 'Clients'
    when 'onboarding' then 'Onboarding' when 'implementation' then 'Implementation'
    when 'uat' then 'UAT' when 'live' then 'Live' when 'paused' then 'Paused'
    when 'churned' then 'Churned' else s end
$$;

create or replace function public.log_client_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.radar_seeding() then return null; end if;
  if tg_op = 'INSERT' then
    insert into activity (kind, text, client_id, source)
    values ('milestone',
            case when new.stage = 'unsorted' then format('%s added as a client', new.name)
                 else format('%s added as a client (%s)', new.name, stage_label(new.stage)) end,
            new.id, 'system');
  elsif new.stage is distinct from old.stage then
    insert into activity (kind, text, client_id, source)
    values (case when new.stage = 'live' then 'golive' else 'milestone' end,
            case when new.stage = 'live' then format('%s went live', new.name)
                 when new.stage = 'unsorted' then format('%s moved back to Clients', new.name)
                 else format('%s moved to %s', new.name, stage_label(new.stage)) end,
            new.id, 'system');
  elsif new.health = 'risk' and old.health is distinct from 'risk' then
    insert into activity (kind, text, client_id, source)
    values ('blocker', format('%s flagged at risk', new.name), new.id, 'system');
  end if;
  return null;
end $$;
