import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Money in Zinema OS: income (revenue_entries) and costs (cost_entries), admins and owners only.
 * Both tables share one shape here (a "ledger"), so the same totals and views work for either,
 * and profit per song is income minus costs.
 */

export type Kind = "income" | "cost";

export const SOURCE_TYPES = [
  { key: "streaming", label: "Streaming royalties" },
  { key: "youtube", label: "YouTube AdSense" },
  { key: "brand", label: "Brand tie-up" },
  { key: "studio", label: "Studio rental" },
  { key: "content", label: "Content services" },
  { key: "other", label: "Other" },
] as const;
export const COST_CATEGORIES = [
  { key: "recording", label: "Recording" },
  { key: "mix", label: "Mixing" },
  { key: "master", label: "Mastering" },
  { key: "music_production", label: "Music production" },
  { key: "artist_fee", label: "Artist / singer fee" },
  { key: "video", label: "Video production" },
  { key: "ads", label: "Ads / boosting" },
  { key: "influencer", label: "Influencer / creator" },
  { key: "design", label: "Design / artwork" },
  { key: "distribution", label: "Distribution fees" },
  { key: "studio", label: "Studio running costs" },
  { key: "other", label: "Other" },
] as const;
export const DEPARTMENTS = [
  { key: "music", label: "Music" },
  { key: "studio", label: "Studio" },
  { key: "brand_sales", label: "Brand / Sales" },
  { key: "content", label: "Content" },
] as const;

/** Each kind has three stages; the totals keep them apart. Stage 1 = promised, 2 = billed, 3 = money moved. */
export const LEDGER = {
  income: {
    table: "revenue_entries", history: "revenue_history", partyCol: "counterparty", typeCol: "source_type", dateCol: "received_on",
    types: SOURCE_TYPES as readonly { key: string; label: string }[],
    statuses: [{ key: "expected", label: "Expected" }, { key: "invoiced", label: "Invoiced" }, { key: "received", label: "Received" }],
    party: "Paid by (platform, brand or client)", date: "Date received", done: "Received", noun: "income",
  },
  cost: {
    table: "cost_entries", history: "cost_history", partyCol: "payee", typeCol: "category", dateCol: "paid_on",
    types: COST_CATEGORIES as readonly { key: string; label: string }[],
    statuses: [{ key: "committed", label: "Committed" }, { key: "invoiced", label: "Invoiced" }, { key: "paid", label: "Paid" }],
    party: "Paid to (studio, artist, vendor)", date: "Date paid", done: "Paid", noun: "cost",
  },
} as const;
const STAGE: Record<string, 1 | 2 | 3> = { expected: 1, committed: 1, invoiced: 2, received: 3, paid: 3 };

/** Suggestions for the "paid by" box; anything else can be typed. */
export const COUNTERPARTIES = ["PDL - Spotify", "PDL - Apple Music", "PDL - JioSaavn", "PDL - YouTube Music", "PDL - Amazon Music", "PDL - Wynk", "PDL - Gaana", "PDL - all stores", "YouTube AdSense"];
export const PAYEES = ["Draxel Studios, Chennai", "Draxel Studios, Bangalore", "Meta ads", "YouTube ads", "PDL"];
/** When the team agreed to start recording money. Used as the default view. */
export const REVENUE_START = "2027-01";

export const typeLabel = (kind: Kind, k: string) => LEDGER[kind].types.find((x) => x.key === k)?.label ?? k;
export const sourceLabel = (k: string) => typeLabel("income", k);
export const departmentLabel = (k: string) => DEPARTMENTS.find((x) => x.key === k)?.label ?? k;
export const statusLabel = (k: string) => [...LEDGER.income.statuses, ...LEDGER.cost.statuses].find((x) => x.key === k)?.label ?? k;

export type LedgerRow = {
  id: string; kind: Kind; date: string | null; period_month: string; amount: number; currency: string; fx_rate: number; amount_inr: number;
  type: string; department: string; page_id: string; song_id: string | null; party: string; reference_no: string | null;
  status: string; stage: 1 | 2 | 3; proof_url: string | null; notes: string | null; entered_by: string; created_at: string;
  song: { code: string; title: string } | null; page: { name: string; slug: string } | null;
};
/** Kept for existing callers: an income row. */
export type RevenueRow = LedgerRow;

const cols = (kind: Kind) => {
  const k = LEDGER[kind];
  return `id, ${k.dateCol}, period_month, amount, currency, fx_rate, amount_inr, ${k.typeCol}, department, page_id, song_id, ${k.partyCol}, reference_no, status, proof_url, notes, entered_by, created_at, song:songs(code, title), page:pages(name, slug)`;
};
export const REVENUE_COLS = cols("income");
export const COST_COLS = cols("cost");

/** Turns a database row of either table into the shared shape. */
export function toLedger(kind: Kind, r: Record<string, unknown>): LedgerRow {
  const k = LEDGER[kind];
  return {
    id: r.id as string, kind, date: (r[k.dateCol] as string | null) ?? null, period_month: r.period_month as string,
    amount: Number(r.amount), currency: r.currency as string, fx_rate: Number(r.fx_rate), amount_inr: Number(r.amount_inr),
    type: r[k.typeCol] as string, department: r.department as string, page_id: r.page_id as string, song_id: (r.song_id as string | null) ?? null,
    party: String(r[k.partyCol] ?? ""), reference_no: (r.reference_no as string | null) ?? null, status: r.status as string, stage: STAGE[r.status as string] ?? 1,
    proof_url: (r.proof_url as string | null) ?? null, notes: (r.notes as string | null) ?? null, entered_by: r.entered_by as string, created_at: r.created_at as string,
    song: (r.song as LedgerRow["song"]) ?? null, page: (r.page as LedgerRow["page"]) ?? null,
  };
}

export const inr = (n: number) => `${n < 0 ? "−" : ""}₹${Math.abs(Math.round(n)).toLocaleString("en-IN")}`;
export const monthLabel = (ym: string) => new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${ym.slice(0, 7)}-01T00:00:00Z`));
export const isMonth = (s: unknown): s is string => typeof s === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);

/** Stage totals. For income: expected / invoiced / received. For costs the same slots hold committed / invoiced / paid. */
export type Bucket = { key: string; label: string; expected: number; invoiced: number; received: number; total: number; lines: number };
const empty = (key: string, label: string): Bucket => ({ key, label, expected: 0, invoiced: 0, received: 0, total: 0, lines: 0 });
const SLOT = { 1: "expected", 2: "invoiced", 3: "received" } as const;

export function groupBy(rows: LedgerRow[], key: (r: LedgerRow) => string | null, label: (k: string, r: LedgerRow) => string): Bucket[] {
  const map = new Map<string, Bucket>();
  for (const r of rows) {
    const k = key(r);
    if (k === null) continue;
    const b = map.get(k) ?? empty(k, label(k, r));
    b[SLOT[r.stage]] += r.amount_inr;
    b.total += r.amount_inr;
    b.lines += 1;
    map.set(k, b);
  }
  return [...map.values()];
}
export const totals = (rows: LedgerRow[]): Bucket => groupBy(rows, () => "all", () => "All")[0] ?? empty("all", "All");

export type RevenueFilter = { from: string; to: string; songId?: string; pageId?: string; department?: string; source?: string; status?: string };

/** Rows for a span of months (YYYY-MM, inclusive). Row-level security returns nothing to anyone but admins and owners. */
export async function fetchLedger(db: SupabaseClient, kind: Kind, f: RevenueFilter): Promise<LedgerRow[]> {
  const k = LEDGER[kind];
  const [ty, tm] = f.to.split("-").map(Number);
  const end = new Date(Date.UTC(ty, tm, 1)).toISOString().slice(0, 10);
  let q = db.from(k.table).select(cols(kind)).gte("period_month", `${f.from}-01`).lt("period_month", end)
    .order("period_month", { ascending: false }).order("created_at", { ascending: false }).limit(5000);
  if (f.songId) q = q.eq("song_id", f.songId);
  if (f.pageId) q = q.eq("page_id", f.pageId);
  if (f.department) q = q.eq("department", f.department);
  if (f.source) q = q.eq(k.typeCol, f.source);
  if (f.status) q = q.eq("status", f.status);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as Record<string, unknown>[]).map((r) => toLedger(kind, r));
}
export const fetchRevenue = (db: SupabaseClient, f: RevenueFilter) => fetchLedger(db, "income", f);

const pageName = (r: LedgerRow) => (r.page?.name ?? "").replace("Zinema.music ", "").replace("Zinema.music", "Main") || "Main";

/** The summary every view and the weekly / monthly reports use. */
export function summarise(rows: LedgerRow[]) {
  const byDesc = (a: Bucket, b: Bucket) => b.total - a.total;
  const kind = rows[0]?.kind ?? "income";
  return {
    totals: totals(rows),
    byMonth: groupBy(rows, (r) => r.period_month.slice(0, 7), (k) => monthLabel(k)).sort((a, b) => a.key.localeCompare(b.key)),
    byDepartment: groupBy(rows, (r) => r.department, (k) => departmentLabel(k)).sort(byDesc),
    byPage: groupBy(rows, (r) => r.page_id, (_, r) => pageName(r)).sort(byDesc),
    bySource: groupBy(rows, (r) => r.type, (k) => typeLabel(kind, k)).sort(byDesc),
    topSources: groupBy(rows, (r) => r.party.trim().toLowerCase(), (_, r) => r.party.trim()).sort(byDesc).slice(0, 5),
    bySong: groupBy(rows, (r) => r.song?.code ?? null, (_, r) => `${r.song!.code} · ${r.song!.title}`).sort(byDesc),
  };
}

/** Per song: the total, split by platform / payee. */
export function songPlatforms(rows: LedgerRow[], code: string): Bucket[] {
  return groupBy(rows.filter((r) => r.song?.code === code), (r) => r.party.trim().toLowerCase(), (_, r) => r.party.trim()).sort((a, b) => b.total - a.total);
}

export type Profit = { key: string; label: string; income: number; received: number; costs: number; paid: number; profit: number; cash: number };

/** Profit = all recorded income minus all recorded costs; cash = money received minus money paid out. */
export function profitBy(income: LedgerRow[], costs: LedgerRow[], key: (r: LedgerRow) => string | null, label: (k: string, r: LedgerRow) => string): Profit[] {
  const map = new Map<string, Profit>();
  const add = (r: LedgerRow, isIncome: boolean) => {
    const k = key(r);
    if (k === null) return;
    const p = map.get(k) ?? { key: k, label: label(k, r), income: 0, received: 0, costs: 0, paid: 0, profit: 0, cash: 0 };
    if (isIncome) { p.income += r.amount_inr; if (r.stage === 3) p.received += r.amount_inr; }
    else { p.costs += r.amount_inr; if (r.stage === 3) p.paid += r.amount_inr; }
    p.profit = p.income - p.costs;
    p.cash = p.received - p.paid;
    map.set(k, p);
  };
  income.forEach((r) => add(r, true));
  costs.forEach((r) => add(r, false));
  return [...map.values()];
}
export const profitBySong = (income: LedgerRow[], costs: LedgerRow[]) =>
  profitBy(income, costs, (r) => r.song?.code ?? null, (_, r) => `${r.song!.code} · ${r.song!.title}`).sort((a, b) => b.profit - a.profit);
export const profitByMonth = (income: LedgerRow[], costs: LedgerRow[]) =>
  profitBy(income, costs, (r) => r.period_month.slice(0, 7), (k) => monthLabel(k)).sort((a, b) => a.key.localeCompare(b.key));
export const profitTotal = (income: LedgerRow[], costs: LedgerRow[]) =>
  profitBy(income, costs, () => "all", () => "All")[0] ?? { key: "all", label: "All", income: 0, received: 0, costs: 0, paid: 0, profit: 0, cash: 0 };
