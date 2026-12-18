/** The CompUp client tracker's stages, in order; "unsorted" is the Clients bucket for clients not placed yet. */
export const STAGES = ["unsorted", "onboarding", "integration", "uat", "prod_refresh", "cycle_live", "mid_year_cycle", "bonus_cycle", "cycle_closed"] as const;
export const HEALTHS = ["good", "watch", "risk"] as const;
const ROLES = ["product", "tech", "cs", "sales", "operations", "leadership", "other"] as const;
const PERSON_STATUSES = ["active", "blocked", "ooo"] as const;
/** The statuses from the weekly Product & Engineering tracker, in the order work moves through them. */
export const FEATURE_STATUSES = [
  "not_picked", "discussion", "discussion_done", "ready_dev", "in_progress", "dev_review", "merged_dev",
  "ready_demo", "merged_demo", "ready_prod", "merged_prod", "on_hold",
] as const;
/** CompUp's products, in the order the Products page shows them. */
export const PRODUCTS = ["workforce_planning", "performance_moderation", "compensation", "sales_incentive", "offer_proposal"] as const;
export type Product = (typeof PRODUCTS)[number];

/** How much a client matters right now: P0 highest, then P1 to P4 (the tracker sheet uses all five). */
export const PRIORITIES = ["p0", "p1", "p2", "p3", "p4"] as const;
export type Priority = (typeof PRIORITIES)[number];
export const KINDS = ["golive", "ship", "blocker", "milestone", "update"] as const;
export const TASK_STATUSES = ["todo", "doing", "done", "blocked"] as const;

export type Stage = (typeof STAGES)[number];
/** A comp cycle is running. */
export const isLiveStage = (s: Stage) => s === "cycle_live" || s === "mid_year_cycle" || s === "bonus_cycle";
/** Getting set up or refreshed for a cycle. */
export const isInProgressStage = (s: Stage) => s === "onboarding" || s === "integration" || s === "uat" || s === "prod_refresh";
export type Health = (typeof HEALTHS)[number];
export type Role = (typeof ROLES)[number];
export type PersonStatus = (typeof PERSON_STATUSES)[number];
export type FeatureStatus = (typeof FEATURE_STATUSES)[number];

/** Board columns for features: each groups a few tracker statuses. `drop` is the status a card gets when dragged in. */
export const FEATURE_GROUPS: { key: string; label: string; statuses: FeatureStatus[]; drop: FeatureStatus }[] = [
  { key: "pick", label: "To pick up", statuses: ["not_picked", "discussion", "discussion_done"], drop: "not_picked" },
  { key: "build", label: "Building", statuses: ["ready_dev", "in_progress", "dev_review", "merged_dev"], drop: "in_progress" },
  { key: "demo", label: "Demo", statuses: ["ready_demo", "merged_demo"], drop: "merged_demo" },
  { key: "ready", label: "Ready for prod", statuses: ["ready_prod"], drop: "ready_prod" },
  { key: "prod", label: "On prod", statuses: ["merged_prod"], drop: "merged_prod" },
  { key: "hold", label: "On hold", statuses: ["on_hold"], drop: "on_hold" },
];
export const featureGroup = (s: FeatureStatus) => FEATURE_GROUPS.find((g) => g.statuses.includes(s)) ?? FEATURE_GROUPS[0];
/** Being worked on: building, on demo, or waiting for prod. */
export const inFlightFeature = (s: FeatureStatus) => ["build", "demo", "ready"].includes(featureGroup(s).key);
export type Kind = (typeof KINDS)[number];
export type TaskStatus = (typeof TASK_STATUSES)[number];

/** Rows exactly as they are stored in Supabase. */
export interface Person {
  id: string;
  name: string;
  role: Role;
  title: string;
  status: PersonStatus;
  focus: string;
  updated_at: string;
  created_at?: string;
}

export interface Client {
  id: string;
  name: string;
  stage: Stage;
  health: Health;
  go_live: string | null;
  product_owner_id: string | null;
  latest_update: string;
  updated_at: string;
  created_at?: string;
  /** Company website, e.g. cred.club. Used to show the client's logo. Empty until the logo migration runs. */
  website?: string;
  /** Optional logo image URL that overrides the one taken from the website. */
  logo_url?: string;
  /** Customer success manager. Missing until the client tracker migration runs. */
  csm_id?: string | null;
  /** When the client's comp cycle runs, as the tracker says it ("May & October"). */
  cycle_month?: string;
  /** The group this client belongs to (e.g. CreditVidya under CRED). Missing until the sub-client migration runs. */
  parent_id?: string | null;
  /** CompUp products the client uses or will use. Missing until the products migration runs. */
  products?: Product[];
  /** P0 to P4. Missing until the priority migration runs. */
  priority?: Priority | null;
  /** Why the client has its health, e.g. "No reply since Sep". Missing until the health reason migration runs. */
  health_reason?: string;
  /** True: health comes from the client's running stages; false: `health` was set by hand (an override, ideally with a
   * reason). Missing until the health migration runs; then a client with a health reason counts as set by hand. */
  health_auto?: boolean;
}

/** Who a thread is waiting on: the client, us, or nobody. */
export type Waiting = "" | "client" | "us";

/** A thread's stage: one of the client stages, or "other" for something else (its name says what, e.g. Bonus letters). */
export type ThreadStage = Stage | "other";
/** Stages a client can run at the same time, as the Client list's stage picker offers them. */
export const RUNNING_STAGES = ["onboarding", "integration", "uat", "prod_refresh", "cycle_live", "mid_year_cycle", "bonus_cycle"] as const satisfies readonly Stage[];

/** One stage running at a client, with its own dates, next to the others (picked in the Client list). Its name is an
 * optional label ("HRMS", "Appraisal"). A thread with a product is that product's row on the Products page. */
export interface Thread {
  id: string;
  client_id: string;
  name: string;
  product: Product | null;
  stage: ThreadStage;
  health: Health;
  started_on: string;
  /** Target date; for a live stage, the day it went live. */
  go_live: string | null;
  cycle_month: string;
  product_owner_id: string | null;
  csm_id: string | null;
  next_step: string;
  waiting_on: Waiting;
  checklist: { text: string; done: boolean }[];
  /** Kept by the database: the first stage from the start date, then every move and its day. */
  stage_log: { stage: ThreadStage; on: string }[];
  /** The day it was unticked (finished); null while running. */
  done_on?: string | null;
  /** Kept by the database: the first end date given, and how often the end date moved since. */
  planned_end?: string | null;
  end_moves?: number;
  /** Kept by the database: since when it waits on someone. */
  waiting_since?: string | null;
  /** Kept by the database: the latest weekly note and when it was posted. */
  noted_at?: string | null;
  last_note?: string;
  /** Has to wait for this other thread to finish. */
  after_id?: string | null;
  updated_at?: string;
  created_at?: string;
}
export type ThreadInput = Partial<Omit<Thread, "stage_log" | "planned_end" | "end_moves" | "waiting_since" | "noted_at" | "last_note" | "updated_at" | "created_at">>;

export const ITEM_KINDS = ["ask", "risk", "issue", "decision", "action"] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];
/** Something about a client the delivery head should see: a question for them, a risk, an issue, a decision or an action. */
export interface ClientItem {
  id: string;
  client_id: string;
  thread_id: string | null;
  kind: ItemKind;
  text: string;
  severity: "" | "high" | "medium" | "low";
  /** Raised by (an ask) or owner (the rest). */
  person_id: string | null;
  status: "open" | "done";
  answer: string;
  created_at: string;
  resolved_at: string | null;
}
export type ItemInput = Partial<Omit<ClientItem, "created_at">>;

/** One product at one client on the Products page: its thread (with `id`) or, until someone edits it, the client's values. */
export type ProductTrack = Pick<Thread, "client_id" | "health" | "cycle_month" | "go_live" | "product_owner_id" | "csm_id"> & { stage: Stage; product: Product; id?: string };
export type TrackPatch = Partial<Pick<ProductTrack, "stage" | "health" | "cycle_month" | "go_live" | "product_owner_id" | "csm_id">>;

export interface ClientPerson {
  client_id: string;
  person_id: string;
}

export interface Feature {
  id: string;
  name: string;
  status: FeatureStatus;
  client_id: string | null;
  eta: string | null;
  shipped_at: string | null;
  latest_update: string;
  updated_at: string;
  /** Who owns it on the product side. Missing until the feature owner migration runs. */
  product_owner_id?: string | null;
  /** Where it was before its last move, and the day it moved. */
  prev_status?: FeatureStatus | null;
  moved_on?: string | null;
}

export interface FeatureOwner {
  feature_id: string;
  person_id: string;
}

export interface Activity {
  id: string;
  at: string;
  person_id: string | null;
  kind: Kind;
  text: string;
  client_id: string | null;
  feature_id: string | null;
  /** The thread an update is about. Missing until the threads migration runs. */
  thread_id?: string | null;
  source: "manual" | "system" | "slack";
  /** What a client change touched, and its value before and after. Only on entries logged after the timeline migration. */
  field?: "stage" | "health" | "go_live" | "owner" | "csm" | "waiting" | null;
  old_value?: string | null;
  new_value?: string | null;
}

/** One line of someone's daily standup: what they worked on, for which client, on which day. */
export interface Task {
  id: string;
  day: string;
  person_id: string;
  client_id: string | null;
  text: string;
  status: TaskStatus;
  source: "manual" | "slack" | "sheet";
  created_at: string;
  updated_at: string;
}

export interface Metric {
  day: string;
  live: number;
  impl: number;
  building: number;
  blockers: number;
}

export interface Tables {
  people: Person[];
  clients: Client[];
  client_people: ClientPerson[];
  features: Feature[];
  feature_owners: FeatureOwner[];
  activity: Activity[];
  metrics_daily: Metric[];
  /** Daily tasks from `tasksSince` on, or null when the tasks table hasn't been created yet. */
  tasks: Task[] | null;
  /** Threads, or null until the threads migration has run. */
  threads: Thread[] | null;
  /** Asks, risks, issues, decisions and actions, or null until the parallel stages migration has run. */
  client_items: ClientItem[] | null;
}

/** Joined shapes the views render. */
export interface ClientView extends Client {
  productOwner: Person | null;
  csm: Person | null;
  team: Person[];
  features: FeatureView[];
  threads: Thread[];
  items: ClientItem[];
  /** The health to show everywhere: from the running stages, unless set by hand (or nothing is running). */
  healthNow: Health;
  /** What the running stages say (null with none running), and whether `healthNow` came from them. */
  healthFromStages: Health | null;
  healthAuto: boolean;
}

export interface PersonView extends Person {
  clients: Client[];
  features: Feature[];
}

export interface FeatureView extends Feature {
  client: Client | null;
  /** The devs building it. */
  owners: Person[];
  productOwner: Person | null;
}

export interface TaskView extends Task {
  person: Person | null;
  client: Client | null;
}

export interface ActivityView extends Activity {
  person: Person | null;
  client: Client | null;
  feature: Feature | null;
}

export interface Board {
  clients: ClientView[];
  people: PersonView[];
  features: FeatureView[];
  activity: ActivityView[];
  metrics: Metric[];
  /** Newest day first. Empty until the tasks migration has run (see `tasksReady`). */
  tasks: TaskView[];
  tasksReady: boolean;
  /** Every thread, or null until the threads migration has run. */
  threads: Thread[] | null;
  /** Null until the parallel stages migration has run. */
  items: ClientItem[] | null;
}

/** What the edit forms send. */
export interface ClientInput {
  id?: string;
  name: string;
  stage: Stage;
  health: Health;
  go_live: string | null;
  product_owner_id: string | null;
  latest_update: string;
  team_ids: string[];
  website?: string;
  logo_url?: string;
  csm_id?: string | null;
  cycle_month?: string;
  parent_id?: string | null;
  products?: Product[];
  priority?: Priority | null;
  health_reason?: string;
  health_auto?: boolean;
}

export interface PersonInput {
  id?: string;
  name: string;
  role: Role;
  title: string;
  status: PersonStatus;
  focus: string;
  /** Leave out to keep the person's client links as they are (they're set from the Client list). */
  client_ids?: string[];
}

export interface FeatureInput {
  id?: string;
  name: string;
  status: FeatureStatus;
  client_id: string | null;
  eta: string | null;
  shipped_at: string | null;
  latest_update: string;
  /** The devs building it. */
  owner_ids: string[];
  product_owner_id: string | null;
}

export interface ActivityInput {
  person_id: string | null;
  kind: Kind;
  text: string;
  client_id: string | null;
  feature_id: string | null;
  thread_id?: string | null;
}

export interface TaskInput {
  id?: string;
  day: string;
  person_id: string;
  client_id: string | null;
  status: TaskStatus;
  /** One task per entry; a new task form can add several at once. */
  texts: string[];
}

export type TaskPatch = Partial<Pick<Task, "status" | "text" | "client_id" | "day" | "person_id">>;

/** Everything recorded for one client, for its timeline. */
export interface ClientHistory {
  activity: Activity[];
  tasks: Task[];
}
