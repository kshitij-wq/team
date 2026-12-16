-- Weekly Product & Engineering tracker, 10 Dec 2026: the items whose status changed since 3 Dec,
-- plus the ones added this week. Run after the tracker statuses migration. Safe to run more than once.
select set_config('radar.seeding', 'on', false);  -- the feed posts below are written by hand, dated 10 Dec

-- Update features that already exist (matched by name)...
with src(name, status, prev_status, client, notes, dev) as (values
  ('Workforce Planning', 'merged_demo', 'merged_dev', null, 'version 1 merged on dev (5th Nov 26)', null),
  ('Variable Payout Formula Builder', 'ready_prod', 'merged_demo', null, 'need to get it done by end of Nov 2026', null),
  ('Download Custom Data from DB Per Cycle Level', 'merged_prod', 'merged_demo', null, null, 'Murari'),
  ('Role based column customisation', 'merged_prod', 'merged_demo', null, 'will start working from 13th Nov 2026', null),
  ('Migrate Data to Planning Optimization (Edit Employee Data -> Add to Simualtion -> Merge from cycle page)', 'merged_prod', 'ready_prod', null, '5k employees --> 10seconds in my local (gave aastha to validate on numbers and all)', null),
  ('Custom Card Integration (cycle settings for setup) and consume in planning --> Aggregation of formula builder', 'ready_prod', 'merged_demo', null, 'Ooptimisation is done for now', null),
  ('Added formula directory search and sorting by type', 'merged_prod', 'ready_prod', null, null, null),
  ('Managers visiblity coloumn refactoring (first version merged to prod second version ready for dev)', 'on_hold', 'ready_dev', null, 'First Similar Employee in Workflow feature will be pushed, post that this will start', null),
  ('Consolidation of Cycles', 'merged_demo', 'ready_dev', 'PwC', null, null),
  ('Migration to the UUID hex completely', 'merged_prod', 'ready_dev', null, 'Offer proposal models are left', null),
  ('Formula Builder – Add Searchable Filters for Formula Name and Formula Type', 'merged_prod', 'in_progress', null, null, null),
  ('Formula builder GRID view → Implement Options in Grid View', 'merged_prod', 'in_progress', null, null, null),
  ('Flags in Variable Payout', 'merged_demo', 'in_progress', null, 'backend is merged on dev, Fe needs cleanup, testing on demo', null),
  ('Bands data import as per the currency code', 'merged_prod', 'merged_demo', null, null, null),
  ('Edit Employee Data in Variable payout', 'in_progress', null, null, 'Prereq(Version history to be made)', null),
  ('File too long name issue in some places Bug Fix', 'merged_demo', null, null, null, null),
  ('View Type from BE in Planning page', 'merged_demo', null, null, null, null),
  ('Bands update optimisation', 'merged_prod', null, null, '10k bands in 15sec, earlier 4minutes', null),
  ('Demographic Updates for Basic deatils, bands Update, Manager Update and ID Update', 'merged_prod', null, null, 'bands Update 20k -> 10mins to 52sec, Managers Update 20k 1.2min -> 13sec, Employee ID 16sec -> 8sec', null),
  ('Promotion Changes in Planning Side using BE API', 'in_progress', null, null, null, null),
  ('Impersonation Logs in Bulk Activity Log and Comment', 'merged_demo', null, null, null, null),
  ('Enhance Fields Feature with optimisations and Bulk Upload for multiple Fields', 'not_picked', null, null, null, null),
  ('Add Employee in live cycle in Variable Payout', 'not_picked', null, null, null, null),
  ('Delete Employee from Live Cycle in Variable Payout in Bulk', 'not_picked', null, null, null, null),
  ('Send Letter to Darwinbox from FE if integration is enabled', 'in_progress', null, null, null, null),
  ('Push of Salary Components to Darwinbox', 'in_progress', null, null, null, null),
  ('FPI Integration with Adrenalin SFTP Integration', 'in_progress', null, 'Future Pipe Industries', null, null),
  ('Import Employee Meta Data optimization/Async', 'not_picked', null, null, null, null),
  ('Export Org chart Employee Data Optimization', 'not_picked', null, null, null, null),
  ('Formula mapping while creating a dynamic parameter', 'not_picked', null, null, null, null),
  ('Promotion Preferences Configuration in FE', 'not_picked', null, null, null, null),
  ('HRBP and Manager Reassignment', 'not_picked', null, 'PwC', null, null),
  ('Plan level Analytics Page for Simulation Comparison', 'not_picked', null, 'PwC', null, null)
)
update public.features f
set status = s.status, prev_status = s.prev_status, moved_on = date '2026-12-10',
    client_id = coalesce((select c.id from public.clients c where lower(c.name) = lower(s.client)), f.client_id),
    latest_update = case when s.notes is null then f.latest_update else left(s.notes, 500) end
from src s where lower(f.name) = lower(s.name);

-- ...and add the rest.
with src(name, status, prev_status, client, notes, dev) as (values
  ('Workforce Planning', 'merged_demo', 'merged_dev', null, 'version 1 merged on dev (5th Nov 26)', null),
  ('Variable Payout Formula Builder', 'ready_prod', 'merged_demo', null, 'need to get it done by end of Nov 2026', null),
  ('Download Custom Data from DB Per Cycle Level', 'merged_prod', 'merged_demo', null, null, 'Murari'),
  ('Role based column customisation', 'merged_prod', 'merged_demo', null, 'will start working from 13th Nov 2026', null),
  ('Migrate Data to Planning Optimization (Edit Employee Data -> Add to Simualtion -> Merge from cycle page)', 'merged_prod', 'ready_prod', null, '5k employees --> 10seconds in my local (gave aastha to validate on numbers and all)', null),
  ('Custom Card Integration (cycle settings for setup) and consume in planning --> Aggregation of formula builder', 'ready_prod', 'merged_demo', null, 'Ooptimisation is done for now', null),
  ('Added formula directory search and sorting by type', 'merged_prod', 'ready_prod', null, null, null),
  ('Managers visiblity coloumn refactoring (first version merged to prod second version ready for dev)', 'on_hold', 'ready_dev', null, 'First Similar Employee in Workflow feature will be pushed, post that this will start', null),
  ('Consolidation of Cycles', 'merged_demo', 'ready_dev', 'PwC', null, null),
  ('Migration to the UUID hex completely', 'merged_prod', 'ready_dev', null, 'Offer proposal models are left', null),
  ('Formula Builder – Add Searchable Filters for Formula Name and Formula Type', 'merged_prod', 'in_progress', null, null, null),
  ('Formula builder GRID view → Implement Options in Grid View', 'merged_prod', 'in_progress', null, null, null),
  ('Flags in Variable Payout', 'merged_demo', 'in_progress', null, 'backend is merged on dev, Fe needs cleanup, testing on demo', null),
  ('Bands data import as per the currency code', 'merged_prod', 'merged_demo', null, null, null),
  ('Edit Employee Data in Variable payout', 'in_progress', null, null, 'Prereq(Version history to be made)', null),
  ('File too long name issue in some places Bug Fix', 'merged_demo', null, null, null, null),
  ('View Type from BE in Planning page', 'merged_demo', null, null, null, null),
  ('Bands update optimisation', 'merged_prod', null, null, '10k bands in 15sec, earlier 4minutes', null),
  ('Demographic Updates for Basic deatils, bands Update, Manager Update and ID Update', 'merged_prod', null, null, 'bands Update 20k -> 10mins to 52sec, Managers Update 20k 1.2min -> 13sec, Employee ID 16sec -> 8sec', null),
  ('Promotion Changes in Planning Side using BE API', 'in_progress', null, null, null, null),
  ('Impersonation Logs in Bulk Activity Log and Comment', 'merged_demo', null, null, null, null),
  ('Enhance Fields Feature with optimisations and Bulk Upload for multiple Fields', 'not_picked', null, null, null, null),
  ('Add Employee in live cycle in Variable Payout', 'not_picked', null, null, null, null),
  ('Delete Employee from Live Cycle in Variable Payout in Bulk', 'not_picked', null, null, null, null),
  ('Send Letter to Darwinbox from FE if integration is enabled', 'in_progress', null, null, null, null),
  ('Push of Salary Components to Darwinbox', 'in_progress', null, null, null, null),
  ('FPI Integration with Adrenalin SFTP Integration', 'in_progress', null, 'Future Pipe Industries', null, null),
  ('Import Employee Meta Data optimization/Async', 'not_picked', null, null, null, null),
  ('Export Org chart Employee Data Optimization', 'not_picked', null, null, null, null),
  ('Formula mapping while creating a dynamic parameter', 'not_picked', null, null, null, null),
  ('Promotion Preferences Configuration in FE', 'not_picked', null, null, null, null),
  ('HRBP and Manager Reassignment', 'not_picked', null, 'PwC', null, null),
  ('Plan level Analytics Page for Simulation Comparison', 'not_picked', null, 'PwC', null, null)
)
insert into public.features (name, status, prev_status, moved_on, client_id, latest_update)
select s.name, s.status, s.prev_status, date '2026-12-10',
       (select c.id from public.clients c where lower(c.name) = lower(s.client)), left(coalesce(s.notes, ''), 500)
from src s
where not exists (select 1 from public.features f where lower(f.name) = lower(s.name));

-- Devs named in the Owner column.
with src(name, status, prev_status, client, notes, dev) as (values
  ('Workforce Planning', 'merged_demo', 'merged_dev', null, 'version 1 merged on dev (5th Nov 26)', null),
  ('Variable Payout Formula Builder', 'ready_prod', 'merged_demo', null, 'need to get it done by end of Nov 2026', null),
  ('Download Custom Data from DB Per Cycle Level', 'merged_prod', 'merged_demo', null, null, 'Murari'),
  ('Role based column customisation', 'merged_prod', 'merged_demo', null, 'will start working from 13th Nov 2026', null),
  ('Migrate Data to Planning Optimization (Edit Employee Data -> Add to Simualtion -> Merge from cycle page)', 'merged_prod', 'ready_prod', null, '5k employees --> 10seconds in my local (gave aastha to validate on numbers and all)', null),
  ('Custom Card Integration (cycle settings for setup) and consume in planning --> Aggregation of formula builder', 'ready_prod', 'merged_demo', null, 'Ooptimisation is done for now', null),
  ('Added formula directory search and sorting by type', 'merged_prod', 'ready_prod', null, null, null),
  ('Managers visiblity coloumn refactoring (first version merged to prod second version ready for dev)', 'on_hold', 'ready_dev', null, 'First Similar Employee in Workflow feature will be pushed, post that this will start', null),
  ('Consolidation of Cycles', 'merged_demo', 'ready_dev', 'PwC', null, null),
  ('Migration to the UUID hex completely', 'merged_prod', 'ready_dev', null, 'Offer proposal models are left', null),
  ('Formula Builder – Add Searchable Filters for Formula Name and Formula Type', 'merged_prod', 'in_progress', null, null, null),
  ('Formula builder GRID view → Implement Options in Grid View', 'merged_prod', 'in_progress', null, null, null),
  ('Flags in Variable Payout', 'merged_demo', 'in_progress', null, 'backend is merged on dev, Fe needs cleanup, testing on demo', null),
  ('Bands data import as per the currency code', 'merged_prod', 'merged_demo', null, null, null),
  ('Edit Employee Data in Variable payout', 'in_progress', null, null, 'Prereq(Version history to be made)', null),
  ('File too long name issue in some places Bug Fix', 'merged_demo', null, null, null, null),
  ('View Type from BE in Planning page', 'merged_demo', null, null, null, null),
  ('Bands update optimisation', 'merged_prod', null, null, '10k bands in 15sec, earlier 4minutes', null),
  ('Demographic Updates for Basic deatils, bands Update, Manager Update and ID Update', 'merged_prod', null, null, 'bands Update 20k -> 10mins to 52sec, Managers Update 20k 1.2min -> 13sec, Employee ID 16sec -> 8sec', null),
  ('Promotion Changes in Planning Side using BE API', 'in_progress', null, null, null, null),
  ('Impersonation Logs in Bulk Activity Log and Comment', 'merged_demo', null, null, null, null),
  ('Enhance Fields Feature with optimisations and Bulk Upload for multiple Fields', 'not_picked', null, null, null, null),
  ('Add Employee in live cycle in Variable Payout', 'not_picked', null, null, null, null),
  ('Delete Employee from Live Cycle in Variable Payout in Bulk', 'not_picked', null, null, null, null),
  ('Send Letter to Darwinbox from FE if integration is enabled', 'in_progress', null, null, null, null),
  ('Push of Salary Components to Darwinbox', 'in_progress', null, null, null, null),
  ('FPI Integration with Adrenalin SFTP Integration', 'in_progress', null, 'Future Pipe Industries', null, null),
  ('Import Employee Meta Data optimization/Async', 'not_picked', null, null, null, null),
  ('Export Org chart Employee Data Optimization', 'not_picked', null, null, null, null),
  ('Formula mapping while creating a dynamic parameter', 'not_picked', null, null, null, null),
  ('Promotion Preferences Configuration in FE', 'not_picked', null, null, null, null),
  ('HRBP and Manager Reassignment', 'not_picked', null, 'PwC', null, null),
  ('Plan level Analytics Page for Simulation Comparison', 'not_picked', null, 'PwC', null, null)
)
insert into public.feature_owners (feature_id, person_id)
select f.id, p.id
from src s
join public.features f on lower(f.name) = lower(s.name)
join public.people p on lower(p.name) = lower(s.dev)
on conflict do nothing;

-- One feed post per move, on 10 Dec (also shows on each client's timeline).
with src(name, status, prev_status, client, notes, dev) as (values
  ('Workforce Planning', 'merged_demo', 'merged_dev', null, 'version 1 merged on dev (5th Nov 26)', null),
  ('Variable Payout Formula Builder', 'ready_prod', 'merged_demo', null, 'need to get it done by end of Nov 2026', null),
  ('Download Custom Data from DB Per Cycle Level', 'merged_prod', 'merged_demo', null, null, 'Murari'),
  ('Role based column customisation', 'merged_prod', 'merged_demo', null, 'will start working from 13th Nov 2026', null),
  ('Migrate Data to Planning Optimization (Edit Employee Data -> Add to Simualtion -> Merge from cycle page)', 'merged_prod', 'ready_prod', null, '5k employees --> 10seconds in my local (gave aastha to validate on numbers and all)', null),
  ('Custom Card Integration (cycle settings for setup) and consume in planning --> Aggregation of formula builder', 'ready_prod', 'merged_demo', null, 'Ooptimisation is done for now', null),
  ('Added formula directory search and sorting by type', 'merged_prod', 'ready_prod', null, null, null),
  ('Managers visiblity coloumn refactoring (first version merged to prod second version ready for dev)', 'on_hold', 'ready_dev', null, 'First Similar Employee in Workflow feature will be pushed, post that this will start', null),
  ('Consolidation of Cycles', 'merged_demo', 'ready_dev', 'PwC', null, null),
  ('Migration to the UUID hex completely', 'merged_prod', 'ready_dev', null, 'Offer proposal models are left', null),
  ('Formula Builder – Add Searchable Filters for Formula Name and Formula Type', 'merged_prod', 'in_progress', null, null, null),
  ('Formula builder GRID view → Implement Options in Grid View', 'merged_prod', 'in_progress', null, null, null),
  ('Flags in Variable Payout', 'merged_demo', 'in_progress', null, 'backend is merged on dev, Fe needs cleanup, testing on demo', null),
  ('Bands data import as per the currency code', 'merged_prod', 'merged_demo', null, null, null),
  ('Edit Employee Data in Variable payout', 'in_progress', null, null, 'Prereq(Version history to be made)', null),
  ('File too long name issue in some places Bug Fix', 'merged_demo', null, null, null, null),
  ('View Type from BE in Planning page', 'merged_demo', null, null, null, null),
  ('Bands update optimisation', 'merged_prod', null, null, '10k bands in 15sec, earlier 4minutes', null),
  ('Demographic Updates for Basic deatils, bands Update, Manager Update and ID Update', 'merged_prod', null, null, 'bands Update 20k -> 10mins to 52sec, Managers Update 20k 1.2min -> 13sec, Employee ID 16sec -> 8sec', null),
  ('Promotion Changes in Planning Side using BE API', 'in_progress', null, null, null, null),
  ('Impersonation Logs in Bulk Activity Log and Comment', 'merged_demo', null, null, null, null),
  ('Enhance Fields Feature with optimisations and Bulk Upload for multiple Fields', 'not_picked', null, null, null, null),
  ('Add Employee in live cycle in Variable Payout', 'not_picked', null, null, null, null),
  ('Delete Employee from Live Cycle in Variable Payout in Bulk', 'not_picked', null, null, null, null),
  ('Send Letter to Darwinbox from FE if integration is enabled', 'in_progress', null, null, null, null),
  ('Push of Salary Components to Darwinbox', 'in_progress', null, null, null, null),
  ('FPI Integration with Adrenalin SFTP Integration', 'in_progress', null, 'Future Pipe Industries', null, null),
  ('Import Employee Meta Data optimization/Async', 'not_picked', null, null, null, null),
  ('Export Org chart Employee Data Optimization', 'not_picked', null, null, null, null),
  ('Formula mapping while creating a dynamic parameter', 'not_picked', null, null, null, null),
  ('Promotion Preferences Configuration in FE', 'not_picked', null, null, null, null),
  ('HRBP and Manager Reassignment', 'not_picked', null, 'PwC', null, null),
  ('Plan level Analytics Page for Simulation Comparison', 'not_picked', null, 'PwC', null, null)
)
insert into public.activity (at, kind, text, client_id, feature_id, source)
select timestamptz '2026-12-10 12:00:00+05:30',
       case when s.status = 'merged_prod' then 'ship' else 'update' end,
       left(case when s.prev_status is null then format('New this week: %s (%s)', f.name, public.status_label(s.status))
                 else format('%s: %s → %s', f.name, public.status_label(s.prev_status), public.status_label(s.status)) end, 280),
       f.client_id, f.id, 'system'
from src s
join public.features f on lower(f.name) = lower(s.name)
where not exists (select 1 from public.activity a where a.feature_id = f.id and a.at = timestamptz '2026-12-10 12:00:00+05:30');

select set_config('radar.seeding', '', false);
