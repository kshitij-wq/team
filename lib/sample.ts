import { STAGE_LABEL, clientCount, localDate } from "./format";
import { PRIORITIES, PRODUCTS, inFlightFeature, isInProgressStage, isLiveStage } from "./types";
import type { Activity, Client, Feature, FeatureStatus, Health, Kind, Person, PersonStatus, ClientItem, Product, Role, Stage, Tables, Task, TaskStatus, Thread, ThreadStage, Waiting } from "./types";

/**
 * Made-up data for demo mode (no Supabase settings). Mirrors supabase/seed.sql.
 * Built at load time so dates stay relative to today.
 */
export function sampleTables(): Tables {
  const now = Date.now();
  const stamp = new Date(now).toISOString();
  const ago = (mins: number) => new Date(now - mins * 60_000).toISOString();

  const P: [string, Role, string, PersonStatus, string][] = [
    ["Meera Iyer", "product", "Product manager", "active", "Comp letters and Kestrel UAT"],
    ["Ishita Rao", "product", "Product manager", "active", "Pay-band redesign"],
    ["Priya Kulkarni", "product", "Implementation lead", "active", "Cost-center budgets"],
    ["Anaya Sen", "cs", "Customer success", "active", "Renewals and onboarding"],
    ["Rohan Das", "tech", "Backend engineer", "active", "Bulk letter export"],
    ["Kabir Shah", "tech", "Backend engineer", "active", "Cost-center budget engine"],
    ["Arjun Nair", "tech", "Full-stack engineer", "active", "Band import currency fix"],
    ["Dev Menon", "tech", "Platform engineer", "active", "SSO with Okta and Azure AD"],
    ["Sana Qureshi", "tech", "Frontend engineer", "active", "Letter templating"],
    ["Neel Joshi", "tech", "Data engineer", "active", "Migration scripts"],
    ["Vikram Rao", "tech", "Integration engineer", "blocked", "Waiting on Orbit HR data"],
    ["Tara Pillai", "tech", "Frontend engineer", "active", "Bell-curve card tweaks"],
    ["Aditi Ghosh", "tech", "QA engineer", "ooo", "Regression suite for release 4.2"],
    ["Karan Malhotra", "leadership", "Head of engineering", "active", "Release planning"],
  ];
  const people: Person[] = P.map(([name, role, title, status, focus], i) => ({
    id: `p${i + 1}`, name, role, title, status, focus, updated_at: stamp,
  }));
  const pid = (name: string) => people.find((p) => p.name === name)?.id ?? null;

  const C: [string, Stage, Health, number, string, string][] = [
    ["Northwind Logistics", "prod_refresh", "watch", 18, "Meera Iyer", "Second payroll cycle closed clean; asked for a bulk letter export."],
    ["Helio Pharma", "cycle_closed", "watch", -18, "Ishita Rao", "Pay-band import fails for 14 employees; fix is in review."],
    ["Kestrel Bank", "uat", "good", 9, "Meera Iyer", "UAT round 2 signed off on comp letters; SSO still pending."],
    ["Brightline Retail", "integration", "good", 26, "Priya Kulkarni", "Cost-center hierarchy mapped; data migration under way."],
    ["Orbit Insurance", "integration", "risk", 14, "Ishita Rao", "HRIS credentials still missing from the client; go-live date at risk."],
    ["Tandem Health", "onboarding", "good", 55, "Priya Kulkarni", "Kickoff done; waiting on HRIS access."],
    ["Lumen Telecom", "bonus_cycle", "good", -96, "Anaya Sen", "Q4 increment cycle running on CompUp."],
    ["Cobalt Foods", "uat", "watch", 4, "Meera Iyer", "Asked to change bell-curve buckets during UAT."],
    ["Vista Motors", "onboarding", "good", 48, "Anaya Sen", "Contract signed; implementation plan shared."],
    ["Northwind Freight", "uat", "good", 12, "Meera Iyer", "Second Northwind entity; UAT on its own payroll."],
  ];
  const clients: Client[] = C.map(([name, stage, health, days, owner, note], i) => ({
    id: `c${i + 1}`, name, stage, health, go_live: localDate(days), product_owner_id: pid(owner), latest_update: note, updated_at: stamp,
    parent_id: name === "Northwind Freight" ? "c1" : null, // a demo group: Northwind Logistics with one sub-client
    products: PRODUCTS.filter((_, k) => k === i % 5 || k === (i * 2 + 2) % 5),
    priority: i === 5 ? null : PRIORITIES[i % 3],
    health_reason: health === "risk" ? "HRIS credentials still missing; three follow-ups with no reply." : health === "watch" ? "Scope changes late in UAT; timeline under review." : "",
    health_auto: name !== "Helio Pharma", // one client with its health set by hand, to show an override
  }));
  const cid = (name: string | null) => (name ? clients.find((c) => c.name === name)?.id ?? null : null);

  const team: [string, string][] = [
    ["Northwind Logistics", "Rohan Das"], ["Northwind Logistics", "Kabir Shah"], ["Helio Pharma", "Arjun Nair"],
    ["Kestrel Bank", "Dev Menon"], ["Kestrel Bank", "Sana Qureshi"], ["Brightline Retail", "Kabir Shah"],
    ["Brightline Retail", "Neel Joshi"], ["Orbit Insurance", "Vikram Rao"], ["Lumen Telecom", "Arjun Nair"],
    ["Cobalt Foods", "Rohan Das"], ["Cobalt Foods", "Tara Pillai"], ["Vista Motors", "Neel Joshi"],
  ];

  const F: [string, FeatureStatus, string | null, number | null, string][] = [
    ["Custom cost-center hierarchy", "in_progress", "Brightline Retail", 10, "Parent-child budgets roll up; UI next."],
    ["Bulk letter export", "merged_dev", "Northwind Logistics", 6, "PDF merge works; zip download next."],
    ["Pay-band import validation", "merged_demo", "Helio Pharma", 2, "PR up for review."],
    ["SAML SSO", "in_progress", "Kestrel Bank", 7, "Okta works; Azure AD next."],
    ["Performance bell-curve card", "ready_prod", "Cobalt Foods", 3, "Bucket edits from UAT in QA."],
    ["Data migration toolkit", "dev_review", "Brightline Retail", 12, "Employee and band tables migrated."],
    ["Orbit HRIS connector", "on_hold", "Orbit Insurance", null, "Waiting on API credentials from the client."],
    ["Bulk import messaging", "merged_prod", null, -2, "Pending-on states now explain who to chase."],
    ["EPF revision letters", "merged_prod", "Lumen Telecom", -5, "Live for Lumen."],
    ["Budget 2x bug fix", "merged_prod", "Brightline Retail", -1, "Budgets no longer show double."],
    ["Audit log v2", "not_picked", null, 30, "Spec agreed."],
    ["Increment cycle analytics", "discussion", "Lumen Telecom", 25, "Scoping with Lumen HR."],
    ["Offer approval workflow", "discussion_done", null, 40, "Discovery calls booked."],
  ];
  const features: Feature[] = F.map(([name, status, client, days, note], i) => ({
    id: `f${i + 1}`, name, status, client_id: cid(client),
    eta: status !== "merged_prod" && days != null ? localDate(days) : null,
    shipped_at: status === "merged_prod" && days != null ? localDate(days) : null,
    latest_update: note, updated_at: stamp,
    product_owner_id: pid(["Meera Iyer", "Ishita Rao", "Priya Kulkarni"][i % 3]),
    ...(i % 3 === 0 ? { prev_status: (["not_picked", "in_progress", "merged_dev", "merged_demo"] as const)[i % 4], moved_on: localDate(-1) } : {}),
  }));
  const fid = (name: string | null) => (name ? features.find((f) => f.name === name)?.id ?? null : null);

  const owners: [string, string][] = [
    ["Custom cost-center hierarchy", "Kabir Shah"], ["Bulk letter export", "Rohan Das"], ["Bulk letter export", "Sana Qureshi"],
    ["Pay-band import validation", "Arjun Nair"], ["SAML SSO", "Dev Menon"], ["Performance bell-curve card", "Tara Pillai"],
    ["Data migration toolkit", "Neel Joshi"], ["Orbit HRIS connector", "Vikram Rao"], ["Bulk import messaging", "Rohan Das"],
    ["EPF revision letters", "Sana Qureshi"], ["Budget 2x bug fix", "Kabir Shah"], ["Audit log v2", "Aditi Ghosh"],
    ["Increment cycle analytics", "Arjun Nair"], ["Offer approval workflow", "Ishita Rao"],
  ];

  const A: [number, string, Kind, string, string | null, string | null][] = [
    [8, "Rohan Das", "update", "Bulk letter export: PDF merge working, picking up zip download next", null, "Bulk letter export"],
    [24, "Meera Iyer", "milestone", "Kestrel signed off UAT round 2 on comp letters", "Kestrel Bank", null],
    [60, "Vikram Rao", "blocker", "Still no HRIS API credentials from Orbit, flagging go-live risk", "Orbit Insurance", "Orbit HRIS connector"],
    [120, "Kabir Shah", "ship", "Shipped the fix for cost-center budgets showing 2x", "Brightline Retail", "Budget 2x bug fix"],
    [180, "Ishita Rao", "update", "Pay-band import validation PR is up for review", "Helio Pharma", "Pay-band import validation"],
    [300, "Anaya Sen", "milestone", "Vista kickoff scheduled for Thursday", "Vista Motors", null],
    [420, "Tara Pillai", "update", "Cobalt asked to tweak the bell-curve buckets during UAT", "Cobalt Foods", "Performance bell-curve card"],
    [1440, "Arjun Nair", "blocker", "14 employees failing band import, root cause is the currency field", "Helio Pharma", "Pay-band import validation"],
    [1500, "Karan Malhotra", "golive", "Lumen Telecom crossed 90 days live", "Lumen Telecom", null],
    [2880, "Sana Qureshi", "ship", "EPF revision letters are live for Lumen", "Lumen Telecom", "EPF revision letters"],
  ];
  const activity: Activity[] = A.map(([mins, who, kind, text, client, feature], i) => ({
    id: `a${i + 1}`, at: ago(mins), person_id: pid(who), kind, text, client_id: cid(client), feature_id: fid(feature), source: "manual",
  }));

  // How the demo clients got to their stage, for the client timeline.
  const S: [string, [number, Stage][]][] = [
    ["Kestrel Bank", [[60, "unsorted"], [52, "onboarding"], [38, "integration"], [11, "uat"]]],
    ["Northwind Logistics", [[110, "unsorted"], [101, "onboarding"], [88, "integration"], [61, "uat"], [42, "cycle_live"], [8, "prod_refresh"]]],
    ["Orbit Insurance", [[45, "unsorted"], [40, "onboarding"], [21, "integration"]]],
  ];
  for (const [name, steps] of S) {
    steps.forEach(([days, stage], i) => {
      const prev = i ? steps[i - 1][1] : null;
      activity.push({
        id: `s-${name}-${i}`, at: ago(days * 1440 + 200 + i * 7), person_id: null, kind: stage === "cycle_live" ? "golive" : "milestone",
        text: prev == null ? `${name} added as a client` : `${name} moved to ${STAGE_LABEL[stage]}`,
        client_id: cid(name), feature_id: null, source: "system", field: "stage", old_value: prev, new_value: stage,
      });
    });
  }
  activity.push({ id: "h-orbit", at: ago(3 * 1440), person_id: null, kind: "blocker", text: "Orbit Insurance flagged at risk",
    client_id: cid("Orbit Insurance"), feature_id: null, source: "system", field: "health", old_value: "good", new_value: "risk" });

  // Stages running side by side: [id, client, stage, label, product, health, start, end, owner, next step, waiting on,
  // waiting since, last note (days ago, text), done (days ago), has to wait for, first end date]. Days are relative to today.
  const W: [string, string, ThreadStage, string, Product | null, Health, number, number | null, string, string, Waiting, number | null,
    [number, string] | null, number | null, string | null, number | null][] = [
    ["w1", "Northwind Logistics", "integration", "HRMS", null, "risk", -32, -3, "Kabir Shah", "Darwinbox adds the 4 missing API fields", "client", -6,
      [1, "Chased Darwinbox again; the 4 API fields are still missing"], null, null, -12],
    ["w2", "Northwind Logistics", "prod_refresh", "Workforce planning", "workforce_planning", "watch", -8, 18, "Ishita Rao", "Load January payroll once the HRMS sync works", "us", -2,
      [2, "Prod refresh started on the old HRMS export"], null, "w1", null],
    ["w3", "Northwind Logistics", "bonus_cycle", "", null, "good", 25, 103, "Meera Iyer", "Client shares this year's bonus rules", "client", -2,
      [3, "Bonus rules template sent to the client"], null, null, null],
    ["w4", "Northwind Logistics", "other", "Bonus letters", null, "good", 74, 92, "Sana Qureshi", "Letter template signed off by HR", "", null, null, null, null, null],
    ["w5", "Northwind Logistics", "cycle_live", "Appraisal FY26", "compensation", "good", -108, -16, "Meera Iyer", "", "", null, null, -16, null, null],
    ["w6", "Northwind Logistics", "onboarding", "", null, "good", -60, -32, "Priya Kulkarni", "", "", null, null, -32, null, null],
    ["w7", "Kestrel Bank", "uat", "Appraisal", "compensation", "good", -11, 9, "Meera Iyer", "UAT round 3 walkthrough with HR", "us", -1, [1, "Round 2 signed off"], null, null, null],
    ["w8", "Kestrel Bank", "integration", "SSO", null, "watch", -17, 5, "Dev Menon", "Okta metadata from the client's IT team", "client", -2, [10, "Okta works; Azure AD next"], null, null, null],
    ["w9", "Orbit Insurance", "integration", "", null, "risk", -23, -4, "Vikram Rao", "HRIS API credentials from Orbit IT", "client", -11, [8, "Third reminder sent for credentials"], null, null, null],
    ["w10", "Cobalt Foods", "uat", "", null, "watch", -17, 4, "Meera Iyer", "Bell-curve buckets signed off", "client", -3, [4, "Client asked to change bell-curve buckets"], null, null, null],
    ["w11", "Lumen Telecom", "cycle_live", "Appraisal", null, "good", -78, 28, "Anaya Sen", "Mid-cycle check-in with HR", "", null, [2, "Cycle running smoothly"], null, null, null],
    ["w12", "Lumen Telecom", "bonus_cycle", "", null, "good", -17, 44, "Anaya Sen", "Bonus pool numbers from finance", "client", -1, [1, "Bonus rules agreed"], null, null, null],
    ["w13", "Brightline Retail", "integration", "", null, "watch", -28, 23, "Priya Kulkarni", "Data migration dry run 2", "us", -3, [3, "End date moved again for the cost-center mapping"], null, null, 11],
    ["w14", "Tandem Health", "onboarding", "", null, "good", -6, 33, "Priya Kulkarni", "HRIS access from the client", "client", -4, [4, "Kickoff done"], null, null, null],
    ["w15", "Vista Motors", "onboarding", "", null, "good", -3, 45, "Anaya Sen", "Implementation plan sign-off", "", null, [2, "Plan shared"], null, null, null],
    ["w16", "Northwind Freight", "uat", "", null, "good", -10, 12, "Meera Iyer", "Payroll UAT on the Freight entity", "us", -1, [1, "UAT started"], null, null, null],
  ];
  const threads: Thread[] = W.map(([id, client, stage, name, product, health, start, end, owner, next_step, waiting_on, since, note, done, after, first]) => ({
    id, client_id: cid(client) as string, name, product, stage, health, started_on: localDate(start), go_live: end == null ? null : localDate(end),
    cycle_month: product === "compensation" ? "May & October" : "", product_owner_id: pid(owner), csm_id: pid("Anaya Sen"), next_step, waiting_on,
    checklist: id === "w2" ? [{ text: "Payroll data loaded", done: true }, { text: "Bands reviewed with HR", done: true }, { text: "Letters signed off", done: false }] : [],
    stage_log: [{ stage, on: localDate(start) }], done_on: done == null ? null : localDate(done), after_id: after,
    planned_end: first == null ? (end == null ? null : localDate(end)) : localDate(first), end_moves: first == null ? 0 : id === "w13" ? 2 : 1,
    waiting_since: since == null ? null : localDate(since), noted_at: note ? ago(note[0] * 1440 + 60) : null, last_note: note?.[1] ?? "",
    created_at: ago(Math.max(1, -start) * 1440), updated_at: stamp,
  }));
  // Notes on the threads, and when HRMS integration waited on the client before (for "who held it up").
  for (const t of threads) if (t.noted_at) activity.push({ id: `n-${t.id}`, at: t.noted_at, person_id: t.product_owner_id, kind: "update", text: t.last_note ?? "",
    client_id: t.client_id, feature_id: null, thread_id: t.id, source: "manual" });
  ([[20, "client"], [12, ""], [6, "client"]] as const).forEach(([d, to], i, all) => activity.push({ id: `wt-${i}`, at: ago(d * 1440), person_id: null, kind: "update",
    text: `Northwind Logistics: Integration · HRMS ${to ? "is waiting on the client" : "is not waiting on anyone"}`, client_id: cid("Northwind Logistics"), feature_id: null,
    thread_id: "w1", source: "system", field: "waiting", old_value: i ? all[i - 1][1] : "", new_value: to }));
  const client_items: ClientItem[] = ([
    ["Northwind Logistics", "w1", "ask", "Escalate to Darwinbox's account manager?", "", "Kabir Shah", 2],
    ["Northwind Logistics", "w2", "ask", "Move the Workforce planning go-live to Jan 12?", "", "Ishita Rao", 1],
    ["Northwind Logistics", "w1", "risk", "HRMS gaps may push the January go-live", "high", "Kabir Shah", 5],
    ["Northwind Logistics", null, "issue", "Manager hierarchy missing in the HRMS export", "", "Ishita Rao", 7],
    ["Northwind Logistics", null, "decision", "UAT round 2 runs on sample data", "", "Meera Iyer", 8],
    ["Northwind Logistics", "w3", "action", "Client HR shares the bonus rules by Dec 22", "", "Anaya Sen", 2],
    ["Orbit Insurance", "w9", "ask", "Move Orbit's go-live to February?", "", "Vikram Rao", 1],
  ] as const).map(([client, thread, kind, text, severity, who, d], i) => ({
    id: `i${i + 1}`, client_id: cid(client) as string, thread_id: thread, kind, text, severity, person_id: pid(who), status: "open", answer: "",
    created_at: ago(d * 1440), resolved_at: null,
  }));


  // A few days of standups.
  const T: [number, string, string | null, string, TaskStatus][] = [
    [0, "Meera Iyer", "Kestrel Bank", "UAT round 3 walkthrough with Kestrel HR", "doing"],
    [0, "Meera Iyer", "Cobalt Foods", "Confirm new bell-curve buckets", "todo"],
    [0, "Ishita Rao", "Orbit Insurance", "Chase HRIS credentials with Orbit IT", "blocked"],
    [0, "Ishita Rao", "Helio Pharma", "Re-run pay-band import for 14 employees", "doing"],
    [0, "Priya Kulkarni", "Brightline Retail", "Cost-center budget mapping review", "doing"],
    [0, "Anaya Sen", "Vista Motors", "Share implementation plan", "done"],
    [-1, "Meera Iyer", "Kestrel Bank", "Comp letter sign-off follow-up", "done"],
    [-1, "Ishita Rao", "Helio Pharma", "Pay-band import root cause", "done"],
    [-1, "Priya Kulkarni", "Tandem Health", "Kickoff notes and HRIS access request", "done"],
    [-1, "Anaya Sen", "Lumen Telecom", "Q4 increment cycle check-in", "done"],
    [-2, "Meera Iyer", "Northwind Logistics", "Bulk letter export requirements", "done"],
    [-2, "Priya Kulkarni", "Brightline Retail", "Data migration dry run", "done"],
    [-2, "Ishita Rao", null, "Pay-band redesign spec", "doing"],
  ];
  const tasks: Task[] = T.map(([day, who, client, text, status], i) => ({
    id: `t${i + 1}`, day: localDate(day), person_id: pid(who) as string, client_id: cid(client), text, status, source: "manual",
    created_at: ago(-day * 1440 + 300 - i), updated_at: stamp,
  }));

  const H = [[2, 4, 3, 1], [2, 4, 4, 1], [2, 5, 4, 2], [3, 4, 4, 1], [3, 4, 5, 1], [3, 5, 5, 2], [3, 5, 6, 2], [3, 6, 5, 2], [3, 6, 6, 1]];
  const metrics_daily = H.map(([live, impl, building, blockers], i) => ({
    day: localDate(-(H.length - i)), live, impl, building, blockers,
  }));

  return {
    people,
    clients,
    client_people: team.map(([c, p]) => ({ client_id: cid(c) as string, person_id: pid(p) as string })),
    features,
    feature_owners: owners.map(([f, p]) => ({ feature_id: fid(f) as string, person_id: pid(p) as string })),
    activity,
    metrics_daily,
    tasks,
    // Northwind's Workforce planning runs on its own timeline, so the Products page differs from the Client list there.
    threads,
    client_items,
  };
}

/** Today's counts from the tables, as the database trigger computes them. */
export function countToday(t: Tables) {
  return {
    day: localDate(0),
    live: clientCount(t.clients.filter((c) => isLiveStage(c.stage))),
    impl: clientCount(t.clients.filter((c) => isInProgressStage(c.stage))),
    building: t.features.filter((f) => inFlightFeature(f.status)).length,
    blockers:
      t.people.filter((p) => p.status === "blocked").length +
      clientCount(t.clients.filter((c) => c.health === "risk")),
  };
}

