-- CreditVidya and Prefr are the same client: keep one, named Prefr, with CreditVidya's stage, owners and history.
-- Anything already on the new Prefr row (tasks, features, feed posts, team, products) moves over. Safe to run more than once.
select set_config('radar.seeding', 'on', false);  -- no feed posts for this
do $$
declare cv uuid; pf uuid;
begin
  select id into cv from public.clients where lower(name) = 'creditvidya';
  if cv is null then return; end if;  -- already done
  select id into pf from public.clients where lower(name) = 'prefr';
  if pf is not null then
    update public.tasks    set client_id = cv where client_id = pf;
    update public.features set client_id = cv where client_id = pf;
    update public.activity set client_id = cv where client_id = pf;
    insert into public.client_people (client_id, person_id)
      select cv, person_id from public.client_people where client_id = pf on conflict do nothing;
    update public.clients set products = array(select distinct unnest(
      (select products from public.clients where id = cv) || (select products from public.clients where id = pf)))
    where id = cv;
    delete from public.clients where id = pf;
  end if;
  update public.clients set name = 'Prefr' where id = cv;
end $$;
