import { STAGE_LABEL, clientCount, localDate } from "./format";
import { PRIORITIES, PRODUCTS, inFlightFeature, isInProgressStage, isLiveStage } from "./types";
import type { Activity, Client, Feature, FeatureStatus, Health, Kind, Person, PersonStatus, Product, Role, Stage, Tables, Task, TaskStatus, Thread, Waiting } from "./types";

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
    ["Northwind Logistics", "cycle_live", "good", -42, "Meera Iyer", "Second payroll cycle closed clean; asked for a bulk letter export."],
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
    ["Northwind Logistics", [[110, "unsorted"], [101, "onboarding"], [88, "integration"], [61, "uat"], [42, "cycle_live"]]],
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

  // Work running side by side at a few clients: [client, name, product, health, start, target, owner, next step, waiting on, checklist, stages].
  // Days are relative to today; each stage is [day it began, stage].
  const W: [string, string, Product | null, Health, number, number | null, string, string, Waiting, [string, boolean][], [number, Stage][]][] = [
    ["Northwind Logistics", "Workforce planning", "workforce_planning", "watch", -78, 20, "Ishita Rao", "Client sign-off on UAT round 2 (3 open items)", "client",
      [["Payroll data loaded", true], ["Bands reviewed with HR", true], ["Letters signed off", false], ["Manager access tested", false]],
      [[-78, "onboarding"], [-45, "integration"], [-12, "uat"]]],
    ["Northwind Logistics", "HRMS integration", null, "risk", -60, -3, "Kabir Shah", "Darwinbox to add the missing API fields", "client", [],
      [[-60, "onboarding"], [-32, "integration"]]],
    ["Northwind Logistics", "Appraisal cycle FY26", "compensation", "good", -80, -16, "Meera Iyer", "Close the cycle and share the summary report", "us", [],
      [[-80, "onboarding"], [-62, "integration"], [-46, "uat"], [-30, "prod_refresh"], [-16, "cycle_live"]]],
    ["Northwind Logistics", "Data refresh (Jan payroll)", null, "good", 4, 18, "Neel Joshi", "Payroll file due from the client", "client", [],
      [[4, "prod_refresh"]]],
    ["Kestrel Bank", "Appraisal", "compensation", "good", -52, 9, "Meera Iyer", "UAT round 3 walkthrough with HR", "us",
      [["Comp letters signed off", true], ["Bell curve checked", true], ["SSO working", false]],
      [[-52, "onboarding"], [-38, "integration"], [-11, "uat"]]],
    ["Kestrel Bank", "SSO setup", null, "watch", -20, 5, "Dev Menon", "Okta metadata from the client's IT team", "client", [],
      [[-20, "integration"]]],
    ["Orbit Insurance", "HRIS integration", null, "risk", -40, 14, "Vikram Rao", "HRIS API credentials from Orbit IT", "client", [],
      [[-40, "onboarding"], [-21, "integration"]]],
  ];
  const threads: Thread[] = W.map(([client, name, product, health, start, target, owner, next_step, waiting_on, list, stages], i) => ({
    id: `w${i + 1}`, client_id: cid(client) as string, name, product, health, stage: stages[stages.length - 1][1],
    started_on: localDate(start), go_live: target == null ? null : localDate(target), cycle_month: product === "compensation" ? "May & October" : "",
    product_owner_id: pid(owner), csm_id: pid("Anaya Sen"), next_step, waiting_on,
    checklist: list.map(([text, done]) => ({ text, done })), stage_log: stages.map(([d, stage]) => ({ stage, on: localDate(d) })), updated_at: stamp,
  }));
  activity.push(
    { id: "w-1", at: ago(2 * 1440 + 90), person_id: pid("Kabir Shah"), kind: "blocker", text: "Chased Darwinbox again; the API fields are still missing",
      client_id: cid("Northwind Logistics"), feature_id: null, thread_id: "w2", source: "manual" },
    { id: "w-2", at: ago(5 * 1440 + 60), person_id: pid("Ishita Rao"), kind: "update", text: "UAT round 1 done; 3 open items for round 2",
      client_id: cid("Northwind Logistics"), feature_id: null, thread_id: "w1", source: "manual" },
  );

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

