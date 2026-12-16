# CompUp Team

One board for which clients are live, who in product and engineering works on each one, and what the team is building. Changes show up for everyone straight away.

- **Overview:** live and in-progress counts with trends, the client list with stage and go-live, the activity feed, delivery status and upcoming go-lives.
- **Clients:** a pipeline from Onboarding through Implementation and UAT to Live. Add or edit a client, its product owner and team.
- **People:** who works on which clients and what they are building, filterable by team.
- **Features:** a board from Planned to Shipped, with client and owners.
- **Post update:** add a go-live, release, blocker or note to the feed.

Stage and status changes post themselves to the feed (for example "Kestrel Bank went live"), and the day's numbers are recorded for the trend lines.

Built with Next.js and Supabase, and deployed on Vercel.

## How it works

```
Browser (Next.js page) ──reads/writes──▶ Supabase Postgres (tables + row-level security)
        ▲                                          │
        └──────── Supabase Realtime ◀──────────────┘  every change is pushed to open browsers
```

- `supabase/migrations/…_radar_init.sql` creates the tables, the access policies, the triggers that write the feed and daily numbers, and turns on Realtime.
- `supabase/seed.sql` adds optional sample data (made-up clients and people).
- `lib/store.ts` loads everything, listens for changes and saves edits.
- Without Supabase settings the app runs in **demo mode** on sample data, and nothing is saved. A Vercel deploy works before the database exists.

## Setup: about 15 minutes

### 1. Create the Supabase project

1. Sign up at [supabase.com](https://supabase.com) and create a **New project**. Pick the region nearest your team (for India, Mumbai `ap-south-1`) and save the database password somewhere safe.
2. When it's ready, open **SQL Editor → New query**. Paste all of `supabase/migrations/20261216000000_radar_init.sql`, then press **Run**.
   Then run the other files in `supabase/migrations/` the same way, in date order: the Clients column, client logos, and daily tasks with the client timeline (`20261219000000_daily_tasks_timeline.sql`). Each is safe to run twice.
3. Optional: to start with sample data, run `supabase/seed.sql` the same way. The top of that file has the line that clears it out later.
4. Open **Connect** (top of the dashboard) or **Project Settings → API Keys** and copy:
   - the **Project URL**, like `https://abcd1234.supabase.co`
   - the **Publishable key**, starting `sb_publishable_`. On older projects this is the `anon` key.

   Do not use the **secret** or `service_role` key in this app.

### 2. Put the code on GitHub

Push this folder to a GitHub repository; Vercel deploys from there.

### 3. Deploy on Vercel

1. Sign up at [vercel.com](https://vercel.com) with your GitHub account.
2. **Add New → Project**, then pick the repository. Vercel detects Next.js; leave the build settings as they are.
3. Under **Environment Variables**, add:

   | Name | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | the Project URL |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | the publishable key |

4. Press **Deploy**. The site is live at `https://<project>.vercel.app` in about a minute.

If you add or change the variables later, use **Deployments → ⋯ → Redeploy**. The values are built into the page, so an old deployment won't see them.

The header shows **Live** once Realtime is connected. **Demo data** means the two variables are missing from that deployment.

### Run it on your computer

```bash
npm install
```

```bash
cp .env.example .env.local
```

Fill in the two values in `.env.local`, then:

```bash
npm run dev
```

Open http://localhost:3000.

## Who can see and change it

As set up, **anyone with the link can view and edit**. There is no login. The publishable key is in the page, so anyone who finds the URL can also read and change the data through Supabase's API. That's fine for an internal placeholder. Before putting real client data in it, add a login:

1. In Supabase, turn on **Authentication → Providers → Google** (or email magic links).
2. In the migration's access section, change `to anon, authenticated` to `to authenticated`, and run the changed policies.
3. Add a sign-in screen to the app. `@supabase/supabase-js` handles the session.

## Data model

| Table | What it holds |
| --- | --- |
| `clients` | name, stage (onboarding · implementation · uat · live · paused · churned), health (good · watch · risk), go-live date, product owner, latest update |
| `people` | name, team (product · tech · cs · leadership · other), title, status (active · blocked · away), current focus |
| `client_people` | who works on which client, besides the product owner |
| `features` | name, status (planned · building · review · blocked · shipped), client, ETA, shipped date, latest update |
| `feature_owners` | who owns each feature |
| `activity` | the feed: posted updates plus automatic entries for stage and status changes |
| `metrics_daily` | one row per day: live, in implementation, in flight, blockers. Written only by a trigger |

## Next: Slack

The tables are ready for a Slack sync. `activity.source` already allows `slack`. A later version can add a Vercel Cron route (`app/api/sync/route.ts`) that:

1. reads chosen channels with a Slack app's bot token,
2. sends the messages to the Claude API to pick out clients, people, features and go-lives,
3. writes the results here with a server-only Supabase key.

That needs a Slack bot token and an Anthropic API key, stored as Vercel environment variables (never `NEXT_PUBLIC_`).

## Scripts

| Command | Does |
| --- | --- |
| `npm run dev` | Local development server |
| `npm run build` | Production build, as Vercel runs it |
| `npm run typecheck` | TypeScript check |
