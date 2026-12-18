# Lineup — project handoff

Context for continuing this project in a new chat or account. Paste this file (or point Claude at it in the repo) at the start.

## What it is

**Lineup** is CompUp's internal tool: one place to see who works on which client, what each person did each day, which features are moving, and where every client stands. Anyone with the link can view and edit (no login yet — planned for later).

- **Code:** GitHub `kshitij-wq/team`, branch `main` (every push deploys).
- **Hosting:** Vercel, connected to that repo.
- **Database:** Supabase (Postgres + Realtime). Changes show in every open browser within a second or two.
- **Stack:** Next.js 16 (App Router, one client page), React 19, TypeScript, `@supabase/supabase-js`. Fonts: Plus Jakarta Sans + IBM Plex Mono. Plain CSS in `app/globals.css` (no Tailwind).
- **Vercel env vars (type: Config):** `NEXT_PUBLIC_SUPABASE_URL` (https://<ref>.supabase.co, no path) and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or `..._ANON_KEY`). Never the secret / service_role key. Redeploy after changing them.
- **Link asks for a Vercel login?** That's Vercel's Deployment Protection, not the app: Project → Settings → Deployment Protection → turn off Vercel Authentication (or Standard Protection), and share the main domain from Settings → Domains.
- Without the env vars the app runs in **demo mode** on made-up data (`lib/sample.ts`).

## Pages

| Page | What it shows |
|---|---|
| **Overview** | Blue band: live clients, clients going live in 30 days, KPIs (Live clients, In progress, Features in flight, **Clients at risk**: opens Delivery filtered to at risk). **Needs attention**: only clients whose health is At risk (health from their stages or set by hand, see "Health from stages"); the Why column adds context (days past go-live or going live soon, no owner, moved this week). Activity feed, Delivery summary, Go-lives (`components/GoLives.tsx`: clients live now and going live (Onboarding → Prod refresh). A client's go-live month = its go-live date's month if set, else its cycle month(s). Annual: a rolling 12 months starting two months back ("Jan ’27" labels), a mark on the go-live day ("Dec 16", with the year if not this year) or in the cycle month ("Sep"); filled = live, outlined = going live; dashed line today. Monthly: ‹ month ›, that month's cohort on a track by week (1–7, 8–14 …), dated clients on their day, cycle-month-only clients as a band across the month, then the list. Clients with neither a date nor a cycle month listed underneath. The chart shows 10 rows and scrolls inside for the rest).. **Insights** (after Needs attention): clients by stage, health split, product adoption, go-lives over the next 6 months, implementation-owner and CSM load (every client, closed cycles included); one hue per card, health in status colours with icons, hover a bar to list its clients (`components/Insights.tsx`). |
| **Client list** | Every client, editable in the row: Products (tags; set in the client form), Stage, Health, Cycle month, Go-live, Implementation owner, CSM. Every value is coloured (the user wants it that way: "easy to identify"): priority (P0 red → P4 blue), products (one colour each), stages, health (On track green, Watch amber, At risk red), cycle month (one colour per month), go-live (red past and not live, amber within 30 days, green once live), implementation owner and CSM in the person's colour. Go-live shows "in N days" or "N days late" (red) and turns into a date box on click. Health: the closed cell shows just the health; the open list has two groups, "From its stages" and "Set by hand". Long client names wrap to a second line. On phones the filters fold behind one **Filters** button. Stage buttons (no "Clients" button; unplaced clients show under All) and a filter bar (Health, Implementation owner, CSM, Cycle month, Clear filters, count). **Client groups**: a group (e.g. CRED) shows an arrow that opens its sub-clients under it; any filter or search lists every match flat. **A group counts as one client everywhere** (nav, KPIs, hero, stage/product/filter counts, Insights, Go-lives summary, daily numbers): CRED + 3 sub-clients = 1. In a bucket (a stage, a health, an owner…) the group counts once if any of its clients is in it, so a group can count under both Live and In progress. One helper: `clientCount` in `lib/format.ts`; the database uses `count(distinct coalesce(parent_id, id))`. Lists still show every client by name. Click a client's name (here or anywhere in the app) for its **client page**. **Stages running** (replaces the Stage select): a client can run several stages at once (Integration and Prod refresh, a Bonus cycle next to a live Appraisal cycle, Bonus letters…). The cell shows one chip per stage, **no dates** (by request: dates are entered in the stage picker and shown on the client page's timeline), with the products or labels it runs for: `Cycle live · Moderation, Appraisal`. Editors click it to open the stage picker (`components/StagePicker.tsx`): tick every stage running, each with Start, End and **For**: Whole client, one of the five products, or Something else (a label such as HRMS; a label typed earlier that names a product is read as that product); "+ Another Integration" for two at once (e.g. Cycle live for Moderation and for Appraisal); the same stage twice for the same thing, or once for the whole client and once for a product, is refused with a message; "Something else" for anything that isn't a stage; with nothing ticked, choose Cycle closed or Not placed yet. Save adds ticked stages as threads, changes dates and labels, marks unticked ones done (deletes them if they hadn't started), and sets the client's own stage to the furthest one running (that is what KPIs, Insights and the daily numbers count). The stage buttons count a client under every stage it runs. |
| **Client page** (`#client/<id>`, `components/ClientPage.tsx`) | View only: stages are picked in the Client list (editors also get **Edit stages** here, the same picker). Header: logo, name, priority, implementation owner, CSM (no health chip: the verdict carries it); **Details** opens the client panel. **Verdict**: one pill (the client's health now), the worst stage as a bold title ("Integration · HRMS is 3 days late"), then the facts (waiting on the client N days, holds up …) and the latest weekly note; a note when health is set by hand. **Five numbers**: running now (+ planned), late, waiting on client (days in total), next end date, notes up to date. **What's running** (white timeline; the blue-mat version was tried and reverted on Dec 18 at the user's request): the range fits the running stages and today (two weeks back, four ahead at least; old finished stages start at the left edge), months and week ticks on top, each stage one bar from start to end (no end-date diamond, by request) with its start date before it and its end date, "N days late" or "no end date" after it, and its dates in a dark label on hover; the line under a bar only when it adds something (late, moved, waits for), and Next / waiting only when set. One row per stage, worst first; bar from start to today, dashed to its end date, amber stripes while it waits on the client, red stripes when past its end date, a dotted mark at the first end date if it moved ("was Dec 6"), a dashed mark where the stage it waits for ends, a running stage with no end date fades out after today; under it where it stands and "Next … · Waiting on client · 6 days". Finished stages under **Done**. Side cards: **Needs your call** (asks; Yes/No answers them, Undo in the toast), **Next 14 days** (starts and ends), **Risks and decisions** (named in words, plus answered asks from the last 30 days; ✓ marks done, × deletes, both with Undo), **Who held it up, last 30 days** (days waiting on the client vs on us, from the waiting changes in the feed). Click a stage for its panel: dates (first end date and moves, waiting since, waits for / holds up), **This week's note** (health + text: becomes the stage's latest note), next step, checklist, notes and changes, and the form (stage or Something else, label, product, dates, owner, health, next step, waiting on, has to wait for; Mark done / Running again; Delete). On phones each row's name sits above its bar. |
| **Delivery** (`#delivery`, `components/Delivery.tsx`) | For the delivery head: every running stage at every client, worst first. Five filter tiles (at risk = late, at risk or can't finish before what it waits for; watch; waiting on client 5+ days; note older than 7 days; ending in 14 days), group by Health / Owner / Stage, search. Table: client (links to its page) and stage (opens its panel), owner, dates, where it stands, waiting on (who, days, next step), last note. On track is folded ("Show all"). Filters live in the link (`#delivery?f=risk&g=owner`), so a view can be bookmarked or shared. On phones rows become cards. |
| **Products** | One tab per product (Workforce planning, Performance moderation, Appraisal, Sales incentive, Offer proposal). Each row is that product at one client, read from the client's thread for that product (see "Priority and per-product tracking"); stage buttons and filters work on those values. |
| **People** | Team buttons first: All · Product / Implementation · Engineering · Customer success · Sales & marketing · Operations · Leadership (no Other tab; role `other` still exists in the form). Members: name, title (as the team tag), Clients (logos, max 6 then "+N" with hover list; not shown for Engineering), Building (features; only for engineers). No status anywhere (everyone listed is active). |
| **Features** | No summary line under the title. Board grouped from the weekly tracker's statuses: To pick up, Building, Demo, Ready for prod, On hold (On prod is the Shipped tab). Each card: client logo (name on hover), exact tracker status, "from X · date" if it moved in the last 7 days, product owner + devs, notes, "Move to" menu (drag also works). Summary counts update live. **Board / Shipped tabs**: the board has five columns (To pick up, Building, Demo, Ready for prod, On hold). Merged to prod = shipped: the card leaves the board and goes to the **Shipped** tab (every feature on prod, grouped by month, newest first, with client, product owner, devs and date; the search box filters it). Ship a card with its "Move to" menu or by dragging it onto the Shipped tab. No database change. |
| **Client panel** | Details (go-live, owner, CSM, cycle month, team), features, **Timeline**: strip with time spent in each stage, then dated events like an audit log (stage moves with from→to and "after N days in X", health, go-live, owner, CSM, notes, feature moves). |
| **Update** (header button) | Menu: **Weekly feature tracker** (upload CSV or paste the sheet → compares the two latest "Status - …" columns → only moved/new items → preview → apply), **Note** (free-text feed post). |

## Data model (Supabase, all in `public`)

- `people` — name (unique), role (`product`, `tech`, `cs`, `sales` = Sales & marketing, `operations`, `leadership`, `other`), title (shown as their tag), status (kept but unused in UI), focus.
- `clients` — name, stage, health (`good`=Healthy, `watch`, `risk`), go_live, `product_owner_id` (= **Implementation owner**), `csm_id`, `cycle_month` (text), latest_update, website, logo_url, `parent_id` (group, one level deep), `health_auto` (true = health follows the stages; migration 20), `products` (text[] of `workforce_planning`, `performance_moderation`, `compensation` (shown as "Appraisal"), `sales_incentive`, `offer_proposal`).
- `client_people` — extra team members on a client.
- `features` — name, status (tracker statuses), prev_status, moved_on, client_id, product_owner_id, eta, shipped_at, latest_update. `feature_owners` = the devs.
- `tasks` — day, person_id, client_id, text, status (`todo`, `doing`, `done`, `blocked`), source.
- `threads` — one stage running at a client, with dates (picked in the Client list; migration 19 changed them from "a piece of work moving through stages" to this). Fields: name, product (optional), stage, health, started_on, go_live (target; for a live stage, the day it went live), cycle_month, product_owner_id (owner), csm_id, next_step, waiting_on (`''`, `client`, `us`), checklist (jsonb `[{text, done}]`), stage_log (jsonb `[{stage, on}]`, written only by a trigger: first stage on the start date, then each move on the day it happened, India time). Since migration 19 also: `stage` may be `other` (Something else, named by `name`), `name` may be empty (it is the optional label), `done_on` (finished), `after_id` (has to wait for), and kept by the database: `planned_end` (first end date), `end_moves`, `waiting_since`, `noted_at` and `last_note` (copied from the newest note posted on it). Triggers post starts, stage changes, done, health and waiting changes to `activity` with `thread_id` (waiting changes with `field = 'waiting'`).
- `client_items` — per client: asks for the delivery head (`ask`, answered with `answer` Yes/No and `status = 'done'`), risks (with `severity`), issues, decisions, actions; `person_id` = raised by / owner; optional `thread_id`.
- `activity` — the feed and timelines; triggers log client/feature changes with `field`, `old_value`, `new_value`; `thread_id` links an update to a thread (kept, unlinked, if the thread is deleted).
- `metrics_daily` — daily counts for the KPI trend lines (kept by triggers).
- RLS: open to `anon` (anyone with the link). Setting `radar.seeding = on` in a session suppresses automatic feed posts (used by imports).

**Client stages** (from the CompUp client tracker): `unsorted` (shown as "Clients" — not placed yet), `onboarding`, `integration`, `uat`, `prod_refresh`, `cycle_live`, `mid_year_cycle`, `bonus_cycle`, `cycle_closed`. Live = cycle_live + mid_year_cycle + bonus_cycle; In progress = onboarding, integration, uat, prod_refresh.

**Feature statuses** (from the weekly Product & Engineering tracker): `not_picked`, `discussion`, `discussion_done`, `ready_dev`, `in_progress`, `dev_review`, `merged_dev`, `ready_demo`, `merged_demo`, `ready_prod`, `merged_prod`, `on_hold`.

## Migrations — all run on the live Supabase, in this order

1. `20261216000000_radar_init.sql` — tables, triggers, RLS, realtime
2. `20261217000000_clients_bucket.sql` — "Clients" (unsorted) stage
3. `20261218000000_client_logos.sql` — website, logo_url
4. `20261219000000_daily_tasks_timeline.sql` — tasks table, timeline fields, standup → tasks
5. `20261220000000_implementation_owner_wording.sql`
6. `20261221000000_feature_product_owner.sql`
7. `20261222000000_feature_tracker_statuses.sql`
8. `20261223000000_client_tracker_fields.sql` — tracker stages, csm_id, cycle_month
9. `20261224000000_people_teams.sql` — `operations` role; adds Manoj P, Shalini, Shradha Vadhone (sales), Meenal Jha (operations), Ramesh Konatham, Anurag, Anshul Mishra (leadership)
10. `20261225000000_client_groups.sql` — `parent_id`; splits "VA Tech / New Tap / Kuvera" into three, adds Prefr, puts CreditVidya, Prefr, VA Tech, New Tap, Kuvera under CRED
11. `20261226000000_client_products.sql` — `products`
12. `20261227000000_mid_year_cycle.sql` — Mid-year cycle stage (counts as live: stage check, feed label, daily live count)
13. `20261228000000_count_groups_once.sql` — daily numbers count a client group once (matches the page)
14. `20261229000000_editors_login.sql` — sign-in for editing: `editors` table (owner / editor emails), `is_editor()`, every table read by all, written only by editors
15. `20261230000000_client_priority.sql` — `clients.priority` (p0 / p1 / p2 / p3 / null)
16. `20261231000000_product_tracks.sql` — per-product tracking per client (run after 14)
17. `20270101000000_health_reason_and_p4.sql` — `clients.health_reason` (≤500 chars) and priority P4
18. `20270102000000_client_threads.sql` — `threads` table, `activity.thread_id`, stage-history and feed triggers, editor-only writes; copies any `product_tracks` rows into threads once (the old table stays, unused)
19. `20270103000000_parallel_stages.sql` — parallel stages (see `threads`), `client_items`, `activity.field` gains `waiting`, a trigger on `activity` that copies a stage's newest note onto it; gives each client whose stage is a working stage one running thread for it (start = the day it moved there, or its go-live for a live stage; end = its go-live for an in-progress stage), quietly (no feed posts). Run after 18. Don't re-run 18 after 19: it would put back 18's older trigger functions (re-run 19 to fix).
20. `20270104000000_health_from_stages.sql` — `clients.health_auto` (default true); clients with a health reason start as set by hand (false). Until it runs, the app treats a client without a health reason as automatic, and switching a client back to "From its stages" says the step is needed.
- Data load (Dec 17): priority and health reason per client from the Client Tracker sheet were loaded with a one-off SQL given in chat, not stored in the repo (it holds client notes). It matched names loosely (case, spaces, punctuation ignored) with aliases: FPI → Future Pipe Industries, CHL → Canara HSBC Life, NRUCFC → CFC, CreditVidya → Prefr, Go Digit → Digit, Oxane → Oxane Partners, VA Tech / New Tap / Kuvera → three rows.

Imports (also run): `supabase/imports/2026-12-10_tracker_moves.sql` (33 features that moved or were new on the 10 Dec tracker) and `supabase/imports/2026-12-17_client_tracker.sql` (stage, CSM, SPOC, cycle month, health for 41 clients; added CreditVidya, VA Tech / New Tap / Kuvera, Ionic, Infocepts, RPG KACL, NSDL).

Also run by hand in chat (not in files): people's roles and titles (below), deleting Anshul Mishra (later added back as a leader), setting all clients to `unsorted` early on, deleting early fake features, deleting the churned clients HCC, Infocepts and GoKwik, and Apna (not a client). Groups set by hand: RPG (itself = HML & Enterprise) over CEAT, KEC International, RPG Life Sciences, Raychem, RPG KACL; Angel One over Ionic. CreditVidya merged into Prefr (`supabase/imports/2026-12-18_prefr_merge.sql`: one row named Prefr, with CreditVidya's stage, owners and history).

All migrations and imports were run twice on a scratch Postgres 16 to confirm they are safe to repeat.

## Team (as stored)

- **Product / Implementation (role `product`)**: Kesava Reddy — Product Analyst; Spandana J — Business Analyst; Kshitij — Associate Product Manager; Harshiv — Implementation Analyst; Simran Jha — Implementation Analyst.
- **Engineering (role `tech`)**: Frontend — Yash Nigam, Rohit Ranjan, Aryan Jain. Backend — Aastha Mittal, Anugrah Agarwal, Ashish Singh, Murari, Prashant Kumar Singh, Prince Kumar. QA — J Prasath. Integration — Chinmaya.
- **Customer success (role `cs`)**: Anmol, Bhavesh.
- **Sales & marketing (role `sales`)**: Manoj P — Director of Sales; Shalini — SDR; Shradha Vadhone — Marketing Manager.
- **Operations (role `operations`)**: Meenal Jha.
- **Leadership (role `leadership`)**: Ramesh Konatham, Anurag, Anshul Mishra (no titles yet).
- Not added on purpose (no longer at CompUp): Kreena, Akshat, Ramesh (the old account; Ramesh Konatham is current). In Slack but not added: Anjali, raksha, the old "anugrah" account.

Each person has a fixed colour (soft tinted avatar + coloured name), handed out from a 15-colour palette ordered so each colour is as far as possible from the ones before it (`lib/colors.ts`; every colour passes 4.5:1). Implementation owners and CSMs get colours first (in join order), so the people side by side in the client list are clearly different; everyone else follows. Adding a new owner or CSM can shift colours.

## Clients

About 45 clients after the deletes (HCC, Infocepts, GoKwik, Apna removed) and the CRED split. Logos are bundled in `public/logos/icon/*.webp` (128 px WebP, ~2 KB each; cached by browsers for a day) (cut from compup.io screenshots, trimmed and squared the same way; wordmarks that don't read small are cut to their symbol: Canara HSBC, FPI, RPG Life Sciences, KEC; Spark Minda and Tata Hitachi are stacked). `lib/logos.ts` maps names to files. Clients without a logo show initials (the tracker additions, Prefr, VA Tech, New Tap, Kuvera).

Name matches used when importing the client tracker (sheet → Lineup): CHL → Canara HSBC Life Insurance, MindaCorp → Spark Minda, "RPG - HML & Enterprise" → RPG, NRUCFC → CFC, Oxane → Oxane Partners, FPI → Future Pipe Industries, Go Digit → Digit, PhysicsWallah → PW, RPG - CEAT → CEAT, RPG - KEC → KEC International, RPG - LifeSciences → RPG Life Sciences, RPG - Raychem → Raychem, Redbus → redBus, VFS → VFS Global, IIFL → IIFL Finance, IIFL Home Loans → IIFL Home Loan, Light House Canton → Lighthouse Canton, Angelone → Angel One. EQT and UC were skipped on purpose. Altius, Apna, Cipla, GoKwik, MoEngage aren't in the tracker and stay in "Clients".

Client aliases for the standup reader live in `lib/match.ts`.

## Design decisions the user made

- **Launch polish (Option A chosen over a "fresh look" Option B, Dec 17):** keep the current look (Plus Jakarta Sans + IBM Plex Mono, blue header, editorial headings) with a polish pass at the end of `globals.css`: client table cells are quiet (coloured fill, no outline; empty cells plain; outline, chevron and date icon appear on row hover or focus), table fits 1440px without scrolling, row hover tint; Insights in 4 columns (Go-lives ahead spans 2; 2 columns under 1240px) with meters as name + number over a full-width bar; tabular numbers; balanced headings.

- **Blue cutting mat and calm colours (Dec 18, replaces the editorial look below):** headings without full stops and without bracket labels; the landing page sits on a blue cutting mat (`--mat` #2C5594, cream `--paper` labels, orange `--cut`; the client page timeline went back to white); the rest of the app uses the same blue as `--accent` / `--band` (final `:root` block at the end of `globals.css`). Overview keeps the big at-a-glance band (the user preferred it to a smaller version).
- **Colour stays (Dec 18):** a "calm colours" pass (neutral cells, stage dots, priority as weight, avatar-only person colours) was reverted the same day at the user's request. Keep every table value coloured, each person a distinct colour (pastel avatar + coloured name), Insights bars coloured (Priority: P0 red, P1 orange, P2 ochre, P3 teal, P4 blue), Go-lives marks coloured by month.
- Look: header and Overview band colour **#3461A2**; header logo is the **white** CompUp tile; browser tab icon is the **dark** tile (`app/icon.png`). Primary buttons blue; Update button white on the blue header.
- Wording: "Implementation owner" (not product owner); "Customer success" (not client success); team button "Product / Implementation", but each person shows their own title; Health "Healthy / Watch / At risk".
- People page: team buttons, then the members list (no Daily tasks). Engineering: Name · Team · Building. Product and Customer success: title under the name, then Clients. Sales & marketing, Operations, Leadership: name only. A person's clients come only from the Client list (owner, CSM, team); the person form has no client picker, and saving a person keeps their client links. Switching pages clears the search box; no Status column/tag/field; Clients column hidden for Engineering; Building only for engineers.
- Features: no "All / Moved this week" toggle; moves shown for the last 7 days.
- The old Clients kanban board was removed (Client list covers it). Overview shows "Needs attention", not every client.
- People rows don't open the person panel (it's only for "Add person"); person-only feed posts don't open anything.
- Logos: same white rounded square (24% corners, even inner space) for every client everywhere; client logo instead of client name in tight places, with the name on hover.
- Type: buttons, tabs, status tags, menus and the nav use the normal font in normal case; the mono uppercase style is only for small labels.
- Colour: coloured values everywhere (see "Colour stays" above).

## How the user likes to work

- They paste SQL into the Supabase SQL editor themselves: **always give the full SQL in the chat** (they can't download files), safe to run twice, and say what to expect after.
- Push to `main` after each change (Vercel deploys). Before big visual restyles, ask first.
- **Don't change things that already work** without asking first (the user's words: "don't mess the things which are already working fine"). Redesigns touch only what was asked; keep colours, layouts and wording that weren't part of the request.
- Ask short multiple-choice questions when a data decision is ambiguous (name matches, who someone is).
- Test before pushing: type check (`npx tsc --noEmit`), build, and a browser check (Playwright). A local Postgres + PostgREST copy was used to test migrations and imports twice.

## Open ideas / next steps

- **Slack automation**: once Slack is connected to Claude, a scheduled job reads the Product and Tech channels daily and writes tasks the same way as the standup paste (`lib/standup.ts`).
- **Weekly feature tracker**: upload each week via Update → Weekly feature tracker.
- Logos for the clients that show initials.
- Fill in each client's products (Products page is empty until then).
- Titles for Meenal Jha, Ramesh Konatham, Anurag, Anshul Mishra.
- A "Client tracker" upload in Update (like the feature tracker) if the client sheet keeps being the source.
- Login (Supabase Auth, e.g. Google) — change RLS policies from `anon, authenticated` to `authenticated`.
- Product owner and devs for the 33 imported features (sheet only had Murari).

## Sign-in and view-only

- Anyone with the link can **view** everything. Only accounts listed in `public.editors` can change anything; the database enforces it (RLS: anon has no insert/update/delete; authenticated writes need `is_editor()`).
- Two accounts: the owner (Kshitij's own email, role `owner`) and one shared editing account (role `editor`). Both have the same rights today. Create them in Supabase → Authentication → Users → Add user (auto-confirm), add their emails to `editors`, and keep public sign-ups off.
- **Landing page** (`components/Landing.tsx`, the front door for anyone not signed in as an editor): left ~60% is the blue cutting mat (ruler strips, "Lineup", "Every client’s road to cycle live.", a team-wide line, and a board: one real client per stage as a chip with its days in the stage and days late, a live client spanning the last two columns, then live / in progress / features in flight from the real data; the board is hidden on phones); right side mostly empty: CompUp logo top centre, level with the Lineup logo (the navy app tile, `BrandMark dark`), "Welcome to Lineup", two doors **I’ve got the keys** (editors; the form is headed "Keys, please.": email + password; wrong password → "That email and password don't match."; right password but the email isn't in `editors` → says so, naming the email; editors list unreadable (SQL not run) → says so with the database message; either way signed out) and **Just looking, thanks** (straight in, view only; remembered for the browser tab, `sessionStorage` key `lineup-entry`), "Powered by CompUp" at the bottom. Reduced motion: the chips don't slide in. Sign out → back to the landing page. Coming in through either door always opens the Overview, scrolled to the top; a reload keeps the page you were on. On laptops the whole landing page fits one screen (sizes scale with the window height). Right side: "Welcome to Lineup" (no time-of-day greeting, removed by request) and the two doors sit just under the CompUp logo (no rotating facts card, by request).
- Tests: demo sign-in is kept per tab in `sessionStorage` (`lineup-demo-editor`); browser tests set it with `addInitScript` (guarded by a `test-init` flag) to skip the landing page.
- Page: header shows **Sign in** for viewers (goes to the landing page with the editor form open); editors see **Update** and **Sign out**. Viewers get no Add buttons, no Move menus or drag, locked row cells (`.ltbl.ro`), and side panels without the Edit form. Sign-in panel: `SignInForm` in `Drawer.tsx`; hook: `lib/auth.ts` (`useAccess`), context `CanEdit` / `useCanEdit()` in `ui.tsx`. Sessions persist (`persistSession: true`).
- Demo mode pretends: any email and password sign in as an editor (for that tab); Just looking works the same as live.
- To add an editor later: create the user in Authentication, then `insert into public.editors (email, role) values (lower('name@compup.io'), 'editor') on conflict (email) do nothing;`

## Security (audited Dec 18)

- **Read:** anyone with the link can read clients, people, features, activity and daily numbers (the user's choice: "Just looking" stays open). The publishable key in the browser bundle is expected; it can only do what RLS allows.
- **Write:** probed live with the public key: insert, update and delete are refused (`42501 permission denied`) on every table (people, clients, client_people, features, feature_owners, activity, metrics_daily, tasks, product_tracks, editors). Only accounts in `editors` can write.
- `editors` is not readable by the public key (401); a signed-in account sees only its own row. The API schema listing needs the secret key. Public sign-ups are off (`disable_signup: true`).
- Only harmless functions are callable over the API (`is_editor`, `radar_seeding`, both return false for the public); trigger functions can't be called.
- Code: no raw SQL (all queries via supabase-js, parameterised), no `dangerouslySetInnerHTML`/`eval`, logo URLs limited to https or local paths, no secret keys in the repo or bundle, `npm audit` clean.
- Headers (`next.config.ts`): Content-Security-Policy (self + Supabase https/wss, https images), X-Frame-Options DENY + frame-ancestors none (no clickjacking), nosniff, Referrer-Policy, Permissions-Policy, HSTS, COOP; `X-Powered-By` removed. Checked against live Supabase: data, realtime and all logos load, no CSP violations.
- If viewing should ever require a login: add a shared viewer account or Google sign-in limited to @compup.io and change the read policies from `anon, authenticated` to signed-in only.

## Performance (Dec 18)

- Load: 8 small queries in parallel (people, clients, client_people, features, feature_owners, activity ×80, metrics_daily ×30, product_tracks); `tasks` is no longer loaded (Daily tasks are hidden), nor per client in the timeline.
- Saves: with realtime connected, the refetch after a save joins the database's own change events (one debounced refetch, `settle()` in `lib/store.ts`) instead of two full refetches. Without realtime it refetches straight away.
- Back on the tab: refetch only if realtime dropped or the data is over a minute old. No polling while idle.
- Client logos are 128 px WebP (477 KB → 88 KB) with `Cache-Control: max-age=86400, stale-while-revalidate=604800`. `preconnect` to Supabase in `app/layout.tsx`.
- Measured: page shows in ~0.2 s; data arrives in ~1–1.5 s, bound by Supabase round trips (each small query 0.3–1.3 s from a US test machine; faster from India). JS ~235 KB compressed (React, Next, supabase-js); only 4 dependencies.

## Health from stages

- A client's health is worked out from its running stages (`stagesHealth` in `lib/threads.ts`): any stage at risk (late, marked at risk, or can't end before what it waits for) → At risk; any marked watch or waiting on the client 5+ days → Watch; otherwise On track. Nothing running → the stored health.
- An editor can set it by hand instead (Client list Health cell or the client form), with a reason; "From its stages" switches back. `ClientView.healthNow` is what every page shows and counts (Overview, Needs attention, Insights, Go-lives, Delivery, filters); `health` stays the stored value (the Products page edits that).
- Delivery's link update calls `History.prototype.replaceState`, not `window.history.replaceState`: Next patches the latter, keeps the URL as its own and writes it back after the next hash change, which sent people back to Delivery.

## Stages per product (Dec 18)

- A stage is for the whole client, for one product (`threads.product`, with `name` = the product's label) or for a label of its own (`name`, e.g. HRMS). A client live for two products has two Cycle live stages; it still counts as live once (its own `stage` is the furthest running).
- One-off cleanup run in chat for PwC, which had Cycle live for the whole client and again for Performance moderation: delete running whole-client stages (no product, no label) that the same client also runs for a product.

## Priority and per-product tracking

- **Priority** P0 (boldest, highest) / P1 / P2 / P3 / P4 (lightest) / not set, shown by text weight rather than colour: Client list column + filter, client form and panel, Insights "Priority" card (sub-line: P0 or P1 clients at risk), Needs attention has its own Priority column (Client · Priority · Stage · Go-live · Team · Why) and sorts P0 first. **Health reason** (`health_reason`, from the tracker's "Health Reason" column): shown under the tags in Needs attention's Why column, as "Health, because" in the client panel, as the Health cell's tooltip in the Client list, and editable in the client form.
- **Products page**: each row is one product at one client with its **own** Stage, Health, Cycle month, Go-live, Implementation owner, CSM, read from the client's **thread** for that product (the open one changed last, if there are several). No Priority or Products columns there. A product with no thread yet shows its client's values; the first edit on the Products page turns the same stage running for the whole client into that product's (never the same stage twice), or else adds a thread named after the product; either way it then shows on the client page. Client list edits never touch threads. (Until Dec 18 this was the `product_tracks` table; migration 18 moved it to threads.)
- Client list Products cell is one line: first product + "+N"; hover or open it for all.

## Code map

- `components/Radar.tsx` — app shell, header, menu, routing by `#hash`, toasts.
- `components/Overview.tsx`, `ClientList.tsx`, `StagePicker.tsx` (Stages cell and picker), `ClientPage.tsx` (client page, stage panel and form), `Delivery.tsx`, `Boards.tsx` (People, Features), `Drawer.tsx` (all side panels and forms), `Timeline.tsx` (client timeline), `Imports.tsx` (Update menu, tracker preview), `ui.tsx` (Avatar, Logo, ClientMark(s), PersonName, PersonSelect, Tag…).
- `lib/store.ts` — loading from Supabase, realtime, every save action (and the demo-mode equivalents). `lib/derive.ts` joins tables for the screens. `lib/timeline.ts`, `lib/threads.ts` (stage labels and colours, late, slips, waiting days, note age, verdict, health from stages `stagesHealth` / `HEALTH_RULE`, who held it up, next dates, timeline axis), `lib/standup.ts`, `lib/tracker.ts`, `lib/match.ts` are the pure logic. `lib/format.ts` has labels, tones and dates.

## Daily tasks are hidden

At the user's request the Daily tasks UI was removed everywhere (People tab, person panel, client timeline, Update → Daily standup, task form). The `tasks` table, its data, the store actions and `lib/standup.ts` are kept, so the Slack automation idea can still write tasks and the UI can come back from git history (commit before "Remove daily tasks").

## Cross-page consistency

- A client's **Team** is its implementation owner, its CSM and the extra members (each once) — the same people whose People row lists that client. The client form's team chips are the extra members only.
- Insights **Go-lives ahead** counts only clients not live yet (Onboarding → Prod refresh), the same set the hero's "going live in 30 days" uses. The Go-lives section shows live + going-live clients.
- `tests/cross-page.js` checks every page against the Client list (the menu shows no counts, hero and KPIs, Needs attention, Insights, Go-lives, Products tabs, People) and repeats after edits (health, stage, go-live, CSM, product, owner, new person, feature move, client delete). Run it against demo data after changes.
