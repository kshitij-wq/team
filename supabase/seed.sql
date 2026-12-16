-- Optional sample data: made-up clients and people so the board isn't empty on day one.
-- Run after the migration. Remove it later with:
--   truncate public.activity, public.feature_owners, public.features,
--            public.client_people, public.clients, public.people, public.metrics_daily;

begin;
set local radar.seeding = 'on';

insert into public.people (name, role, title, status, focus) values
  ('Meera Iyer',     'product',    'Product manager',      'active',  'Comp letters and Kestrel UAT'),
  ('Ishita Rao',     'product',    'Product manager',      'active',  'Pay-band redesign'),
  ('Priya Kulkarni', 'product',    'Implementation lead',  'active',  'Cost-center budgets'),
  ('Anaya Sen',      'cs',         'Client success',       'active',  'Renewals and onboarding'),
  ('Rohan Das',      'tech',       'Backend engineer',     'active',  'Bulk letter export'),
  ('Kabir Shah',     'tech',       'Backend engineer',     'active',  'Cost-center budget engine'),
  ('Arjun Nair',     'tech',       'Full-stack engineer',  'active',  'Band import currency fix'),
  ('Dev Menon',      'tech',       'Platform engineer',    'active',  'SSO with Okta and Azure AD'),
  ('Sana Qureshi',   'tech',       'Frontend engineer',    'active',  'Letter templating'),
  ('Neel Joshi',     'tech',       'Data engineer',        'active',  'Migration scripts'),
  ('Vikram Rao',     'tech',       'Integration engineer', 'blocked', 'Waiting on Orbit HR data'),
  ('Tara Pillai',    'tech',       'Frontend engineer',    'active',  'Bell-curve card tweaks'),
  ('Aditi Ghosh',    'tech',       'QA engineer',          'ooo',     'Regression suite for release 4.2'),
  ('Karan Malhotra', 'leadership', 'Head of engineering',  'active',  'Release planning');

insert into public.clients (name, stage, health, go_live, product_owner_id, latest_update)
select c.name, c.stage, c.health, current_date + c.days, p.id, c.note
from (values
  ('Northwind Logistics', 'live',           'good',  -42, 'Meera Iyer',     'Second payroll cycle closed clean; asked for a bulk letter export.'),
  ('Helio Pharma',        'live',           'watch', -18, 'Ishita Rao',     'Pay-band import fails for 14 employees; fix is in review.'),
  ('Kestrel Bank',        'uat',            'good',    9, 'Meera Iyer',     'UAT round 2 signed off on comp letters; SSO still pending.'),
  ('Brightline Retail',   'implementation', 'good',   26, 'Priya Kulkarni', 'Cost-center hierarchy mapped; data migration under way.'),
  ('Orbit Insurance',     'implementation', 'risk',   14, 'Ishita Rao',     'HRIS credentials still missing from the client; go-live date at risk.'),
  ('Tandem Health',       'onboarding',     'good',   55, 'Priya Kulkarni', 'Kickoff done; waiting on HRIS access.'),
  ('Lumen Telecom',       'live',           'good',  -96, 'Anaya Sen',      'Q4 increment cycle running on CompUp.'),
  ('Cobalt Foods',        'uat',            'watch',   4, 'Meera Iyer',     'Asked to change bell-curve buckets during UAT.'),
  ('Vista Motors',        'onboarding',     'good',   48, 'Anaya Sen',      'Contract signed; implementation plan shared.')
) as c(name, stage, health, days, owner, note)
join public.people p on p.name = c.owner;

insert into public.client_people (client_id, person_id)
select c.id, p.id
from (values
  ('Northwind Logistics', 'Rohan Das'), ('Northwind Logistics', 'Kabir Shah'),
  ('Helio Pharma', 'Arjun Nair'),
  ('Kestrel Bank', 'Dev Menon'), ('Kestrel Bank', 'Sana Qureshi'),
  ('Brightline Retail', 'Kabir Shah'), ('Brightline Retail', 'Neel Joshi'),
  ('Orbit Insurance', 'Vikram Rao'),
  ('Lumen Telecom', 'Arjun Nair'),
  ('Cobalt Foods', 'Rohan Das'), ('Cobalt Foods', 'Tara Pillai'),
  ('Vista Motors', 'Neel Joshi')
) as x(client, person)
join public.clients c on c.name = x.client
join public.people p on p.name = x.person;

insert into public.features (name, status, client_id, eta, shipped_at, latest_update)
select f.name, f.status, c.id,
       case when f.status <> 'shipped' and f.days is not null then current_date + f.days end,
       case when f.status = 'shipped' then current_date + f.days end,
       f.note
from (values
  ('Custom cost-center hierarchy', 'building', 'Brightline Retail',   10,   'Parent-child budgets roll up; UI next.'),
  ('Bulk letter export',           'building', 'Northwind Logistics', 6,    'PDF merge works; zip download next.'),
  ('Pay-band import validation',   'review',   'Helio Pharma',        2,    'PR up for review.'),
  ('SAML SSO',                     'building', 'Kestrel Bank',        7,    'Okta works; Azure AD next.'),
  ('Performance bell-curve card',  'review',   'Cobalt Foods',        3,    'Bucket edits from UAT in QA.'),
  ('Data migration toolkit',       'building', 'Brightline Retail',   12,   'Employee and band tables migrated.'),
  ('Orbit HRIS connector',         'blocked',  'Orbit Insurance',     null, 'Waiting on API credentials from the client.'),
  ('Bulk import messaging',        'shipped',  null,                  -2,   'Pending-on states now explain who to chase.'),
  ('EPF revision letters',         'shipped',  'Lumen Telecom',       -5,   'Live for Lumen.'),
  ('Budget 2x bug fix',            'shipped',  'Brightline Retail',   -1,   'Budgets no longer show double.'),
  ('Audit log v2',                 'planned',  null,                  30,   'Spec agreed.'),
  ('Increment cycle analytics',    'planned',  'Lumen Telecom',       25,   'Scoping with Lumen HR.'),
  ('Offer approval workflow',      'planned',  null,                  40,   'Discovery calls booked.')
) as f(name, status, client, days, note)
left join public.clients c on c.name = f.client;

insert into public.feature_owners (feature_id, person_id)
select f.id, p.id
from (values
  ('Custom cost-center hierarchy', 'Kabir Shah'), ('Bulk letter export', 'Rohan Das'),
  ('Bulk letter export', 'Sana Qureshi'), ('Pay-band import validation', 'Arjun Nair'),
  ('SAML SSO', 'Dev Menon'), ('Performance bell-curve card', 'Tara Pillai'),
  ('Data migration toolkit', 'Neel Joshi'), ('Orbit HRIS connector', 'Vikram Rao'),
  ('Bulk import messaging', 'Rohan Das'), ('EPF revision letters', 'Sana Qureshi'),
  ('Budget 2x bug fix', 'Kabir Shah'), ('Audit log v2', 'Aditi Ghosh'),
  ('Increment cycle analytics', 'Arjun Nair'), ('Offer approval workflow', 'Ishita Rao')
) as x(feature, person)
join public.features f on f.name = x.feature
join public.people p on p.name = x.person;

insert into public.activity (at, person_id, kind, text, client_id, feature_id)
select now() - make_interval(mins => a.mins), p.id, a.kind, a.text, c.id, f.id
from (values
  (8,    'Rohan Das',      'update',    'Bulk letter export: PDF merge working, picking up zip download next', null,                  'Bulk letter export'),
  (24,   'Meera Iyer',     'milestone', 'Kestrel signed off UAT round 2 on comp letters',                     'Kestrel Bank',        null),
  (60,   'Vikram Rao',     'blocker',   'Still no HRIS API credentials from Orbit, flagging go-live risk',   'Orbit Insurance',     'Orbit HRIS connector'),
  (120,  'Kabir Shah',     'ship',      'Shipped the fix for cost-center budgets showing 2x',               'Brightline Retail',   'Budget 2x bug fix'),
  (180,  'Ishita Rao',     'update',    'Pay-band import validation PR is up for review',                   'Helio Pharma',        'Pay-band import validation'),
  (300,  'Anaya Sen',      'milestone', 'Vista kickoff scheduled for Thursday',                             'Vista Motors',        null),
  (420,  'Tara Pillai',    'update',    'Cobalt asked to tweak the bell-curve buckets during UAT',          'Cobalt Foods',        'Performance bell-curve card'),
  (1440, 'Arjun Nair',     'blocker',   '14 employees failing band import, root cause is the currency field', 'Helio Pharma',      'Pay-band import validation'),
  (1500, 'Karan Malhotra', 'golive',    'Lumen Telecom crossed 90 days live',                               'Lumen Telecom',       null),
  (2880, 'Sana Qureshi',   'ship',      'EPF revision letters are live for Lumen',                          'Lumen Telecom',       'EPF revision letters')
) as a(mins, person, kind, text, client, feature)
left join public.people p on p.name = a.person
left join public.clients c on c.name = a.client
left join public.features f on f.name = a.feature;

insert into public.metrics_daily (day, live, impl, building, blockers)
select current_date - d, h.live, h.impl, h.building, h.blockers
from (values (9, 2, 4, 3, 1), (8, 2, 4, 4, 1), (7, 2, 5, 4, 2), (6, 3, 4, 4, 1), (5, 3, 4, 5, 1),
             (4, 3, 5, 5, 2), (3, 3, 5, 6, 2), (2, 3, 6, 5, 2), (1, 3, 6, 6, 1))
  as h(d, live, impl, building, blockers)
on conflict (day) do nothing;

commit;
