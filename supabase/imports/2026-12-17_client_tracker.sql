-- CompUp client tracker: stage, CSM, implementation SPOC, cycle month and health for each client.
-- Run after the client tracker migration. Safe to run more than once.
-- Not imported: EQT and UC (skipped), and Kreena, Akshat and Ramesh (no longer at CompUp), so their clients get no SPOC or CSM.
select set_config('radar.seeding', 'on', false);  -- no feed posts for an import

drop table if exists pg_temp.src;
create temp table src (name text, stage text, csm text, spoc text, cycle_month text, health text, is_new boolean);
insert into src values
  ('HCC', 'cycle_closed', null, null, 'May', null, false),
  ('Simpplr', 'cycle_closed', 'Anmol', 'Spandana J', 'March', null, false),
  ('Moneyview', 'cycle_closed', 'Anmol', 'Kesava Reddy', 'May', 'good', false),
  ('Canara HSBC Life Insurance', 'cycle_closed', 'Anmol', null, 'June', 'watch', false),
  ('IIFL Finance', 'cycle_closed', 'Anmol', 'Kshitij', 'April', 'good', false),
  ('IIFL Home Loan', 'onboarding', 'Anmol', 'Kesava Reddy', 'Mid year/ April', 'watch', false),
  ('PGP Glass', 'cycle_closed', 'Anmol', 'Kshitij', 'June', 'watch', false),
  ('Zeomega', 'cycle_closed', 'Anmol', 'Kshitij', 'July', 'good', false),
  ('Expleo', 'bonus_cycle', 'Anmol', 'Kshitij', 'February', 'good', false),
  ('Lighthouse Canton', 'cycle_closed', 'Anmol', 'Kshitij', 'February', 'good', false),
  ('Sprinto', 'cycle_closed', 'Anmol', 'Kshitij', 'August', 'good', false),
  ('Oxane Partners', 'cycle_live', 'Anmol', 'Kesava Reddy', 'September', 'good', false),
  ('LatentView', 'onboarding', 'Anmol', 'Harshiv', 'April', 'watch', false),
  ('Tata Hitachi', 'prod_refresh', 'Anmol', 'Kesava Reddy', 'October', 'risk', false),
  ('PwC', 'cycle_live', 'Anmol', 'Kshitij', 'Performance cycle in October', 'watch', false),
  ('VFS Global', 'cycle_live', 'Bhavesh', 'Spandana J', 'May', 'good', false),
  ('Navi', 'cycle_closed', 'Bhavesh', 'Spandana J', 'June', 'good', false),
  ('CRED', 'cycle_live', 'Bhavesh', 'Spandana J', 'July', 'watch', false),
  ('CreditVidya', 'cycle_closed', 'Bhavesh', 'Spandana J', 'April', null, true),
  ('VA Tech / New Tap / Kuvera', 'cycle_live', 'Bhavesh', 'Spandana J', 'January', null, true),
  ('Acko', 'prod_refresh', 'Bhavesh', 'Kesava Reddy', 'March', 'good', false),
  ('HFCL', 'prod_refresh', 'Bhavesh', 'Kshitij', 'July', 'good', false),
  ('Porter', 'cycle_live', 'Bhavesh', 'Kesava Reddy', 'May & October', 'good', false),
  ('Ionic', 'prod_refresh', 'Bhavesh', 'Kesava Reddy', 'May', 'good', true),
  ('Angel One', 'prod_refresh', 'Bhavesh', 'Kshitij', 'February', 'watch', false),
  ('Tavant', 'prod_refresh', 'Bhavesh', 'Kesava Reddy', 'April', 'watch', false),
  ('Future Pipe Industries', 'prod_refresh', 'Bhavesh', null, 'May & October', 'watch', false),
  ('Infocepts', 'prod_refresh', 'Bhavesh', 'Spandana J', 'June', 'risk', true),
  ('Spark Minda', 'integration', 'Bhavesh', 'Kshitij', 'June', 'watch', false),
  ('CEAT', 'integration', 'Bhavesh', 'Spandana J', 'June', 'good', false),
  ('KEC International', 'integration', 'Bhavesh', 'Kesava Reddy', 'June', 'good', false),
  ('RPG Life Sciences', 'integration', 'Bhavesh', 'Spandana J', 'June', 'good', false),
  ('Raychem', 'integration', 'Bhavesh', null, 'May & October', 'good', false),
  ('RPG', 'integration', 'Bhavesh', 'Kesava Reddy', 'April', 'good', false),
  ('RPG KACL', 'integration', 'Bhavesh', 'Kesava Reddy', 'June', 'good', true),
  ('NSDL', 'prod_refresh', 'Bhavesh', 'Kesava Reddy', 'April', 'watch', true),
  ('Digit', 'cycle_closed', 'Bhavesh', 'Spandana J', 'April', 'good', false),
  ('PW', 'onboarding', 'Bhavesh', 'Spandana J', 'December', 'watch', false),
  ('CFC', 'uat', 'Bhavesh', 'Kshitij', 'July', 'good', false),
  ('ShareChat', 'onboarding', 'Bhavesh', 'Kshitij', null, 'good', false),
  ('redBus', 'uat', 'Bhavesh', 'Kesava Reddy', 'October', 'good', false);

-- New clients from the tracker.
insert into public.clients (name)
select s.name from src s
where s.is_new and not exists (select 1 from public.clients c where lower(c.name) = lower(s.name));

-- Everything the tracker knows about each client. Blank cells leave Lineup's value as it is.
update public.clients c set
  stage = coalesce(s.stage, c.stage),
  csm_id = coalesce((select p.id from public.people p where p.name = s.csm), c.csm_id),
  product_owner_id = coalesce((select p.id from public.people p where p.name = s.spoc), c.product_owner_id),
  cycle_month = coalesce(s.cycle_month, c.cycle_month),
  health = coalesce(s.health, c.health)
from src s
where lower(c.name) = lower(s.name);

drop table src;
select set_config('radar.seeding', '', false);
