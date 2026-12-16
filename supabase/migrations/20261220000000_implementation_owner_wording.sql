-- Say "implementation owner" (not "product owner") in the feed. Safe to run more than once.

create or replace function public.log_client_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  old_owner text;
  new_owner text;
begin
  if public.radar_seeding() then return null; end if;

  if tg_op = 'INSERT' then
    insert into activity (kind, text, client_id, source, field, new_value)
    values ('milestone',
            case when new.stage = 'unsorted' then format('%s added as a client', new.name)
                 else format('%s added as a client (%s)', new.name, stage_label(new.stage)) end,
            new.id, 'system', 'stage', new.stage);
    return null;
  end if;

  if new.stage is distinct from old.stage then
    insert into activity (kind, text, client_id, source, field, old_value, new_value)
    values (case when new.stage = 'live' then 'golive' else 'milestone' end,
            case when new.stage = 'live' then format('%s went live', new.name)
                 when new.stage = 'unsorted' then format('%s moved back to Clients', new.name)
                 else format('%s moved to %s', new.name, stage_label(new.stage)) end,
            new.id, 'system', 'stage', old.stage, new.stage);
  end if;

  if new.health is distinct from old.health then
    insert into activity (kind, text, client_id, source, field, old_value, new_value)
    values (case when new.health = 'risk' then 'blocker' else 'update' end,
            case new.health when 'risk' then format('%s flagged at risk', new.name)
                            when 'watch' then format('%s marked to watch', new.name)
                            else format('%s back on track', new.name) end,
            new.id, 'system', 'health', old.health, new.health);
  end if;

  -- Going live fills in today's date by itself; that isn't worth a separate entry.
  if new.go_live is distinct from old.go_live
     and not (new.stage = 'live' and old.stage is distinct from 'live' and old.go_live is null) then
    insert into activity (kind, text, client_id, source, field, old_value, new_value)
    values ('update',
            case when new.go_live is null then format('%s go-live date cleared', new.name)
                 else format('%s go-live date set to %s', new.name, to_char(new.go_live, 'FMDD Mon YYYY')) end,
            new.id, 'system', 'go_live', old.go_live::text, new.go_live::text);
  end if;

  if new.product_owner_id is distinct from old.product_owner_id then
    select name into old_owner from people where id = old.product_owner_id;
    select name into new_owner from people where id = new.product_owner_id;
    insert into activity (kind, text, client_id, source, field, old_value, new_value)
    values ('update',
            case when new_owner is null then format('%s has no implementation owner now', new.name)
                 else format('%s implementation owner is now %s', new.name, new_owner) end,
            new.id, 'system', 'owner', old_owner, new_owner);
  end if;

  return null;
end $$;

-- Entries already in the feed.
update public.activity set text = replace(text, ' product owner is now ', ' implementation owner is now ')
where field = 'owner' and text like '% product owner is now %';
update public.activity set text = replace(text, ' has no product owner now', ' has no implementation owner now')
where field = 'owner' and text like '% has no product owner now';
