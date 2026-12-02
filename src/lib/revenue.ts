import type { SupabaseClient } from "@supabase/supabase-js";

/** Revenue module (phase 1). Labels, the row shape, and the totals every view is built from. */

export const SOURCE_TYPES = [
  { key: "streaming", label: "Streaming royalties", hint: "Spotify, Apple Music, JioSaavn… via PDL" },
  { key: "youtube", label: "YouTube AdSense", hint: "" },
  { key: "brand", label: "Brand tie-up", hint: "" },
  { key: "studio", label: "Studio rental", hint: "" },
  { key: "content", label: "Content services", hint: "Reels and videos made for clients" },
  { key: "other", label: "Other", hint: "" },
] as const;
export const DEPARTMENTS = [
  { key: "music", label: "Music" },
  { key: "studio", label: "Studio" },
  { key: "brand_sales", label: "Brand / Sales" },
  { key: "content", label: "Content" },
] as const;
export const REVENUE_STATUSES = [
  { key: "expected", label: "Expected" },
  { key: "invoiced", label: "Invoiced" },
  { key: "received", label: "Received" },
] as const;
/** Suggestions for the counterparty box; anything else can be typed. */
export const COUNTERPARTIES = ["PDL - Spotify", "PDL - Apple Music", "PDL - JioSaavn", "PDL - YouTube Music", "PDL - Amazon Music", "PDL - Wynk", "PDL - Gaana", "PDL - all stores", "YouTube AdSense"];
/** When the team agreed to start recording revenue. Used as the default view. */
export const REVENUE_START = "2027-01";

export type SourceType = (typeof SOURCE_TYPES)[number]["key"];
export type Department = (typeof DEPARTMENTS)[number]["key"];
export type RevenueStatus = (typeof REVENUE_STATUSES)[number]["key"];
export const sourceLabel = (k: string) => SOURCE_TYPES.find((x) => x.key === k)?.label ?? k;
export const departmentLabel = (k: string) => DEPARTMENTS.find((x) => x.key === k)?.label ?? k;
export const statusLabel = (k: string) => REVENUE_STATUSES.find((x) => x.key === k)?.label ?? k;

export type RevenueRow = {
  id: string; received_on: string | null; period_month: string; amount: number; currency: string; fx_rate: number; amount_inr: number;
  source_type: SourceType; department: Department; page_id: string; song_id: string | null; counterparty: string;
  reference_no: string | null; status: RevenueStatus; proof_url: string | null; notes: string | null;
  entered_by: string; updated_by: string | null; created_at: string; updated_at: string;
  song: { code: string; title: string } | null; page: { name: string; slug: string } | null;
};
export const REVENUE_COLS = "id, received_on, period_month, amount, currency, fx_rate, amount_inr, source_type, department, page_id, song_id, counterparty, reference_no, status, proof_url, notes, entered_by, updated_by, created_at, updated_at, song:songs(code, title), page:pages(name, slug)";

export const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
export const monthLabel = (ym: string) => new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${ym.slice(0, 7)}-01T00:00:00Z`));
export const isMonth = (s: unknown): s is string => typeof s === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);

export type Bucket = { key: string; label: string; expected: number; invoiced: number; received: number; total: number; lines: number };
const empty = (key: string, label: string): Bucket => ({ key, label, expected: 0, invoiced: 0, received: 0, total: 0, lines: 0 });

/** Adds rows up by any key. Totals are in INR; every status is kept apart so "expected" is never mixed into "received". */
export function groupBy(rows: RevenueRow[], key: (r: RevenueRow) => string | null, label: (k: string, r: RevenueRow) => string): Bucket[] {
  const map = new Map<string, Bucket>();
  for (const r of rows) {
    const k = key(r);
    if (k === null) continue;
    const b = map.get(k) ?? empty(k, label(k, r));
    b[r.status] += Number(r.amount_inr);
    b.total += Number(r.amount_inr);
    b.lines += 1;
    map.set(k, b);
  }
  return [...map.values()];
}

export function totals(rows: RevenueRow[]): Bucket {
  return groupBy(rows, () => "all", () => "All")[0] ?? empty("all", "All");
}

export type RevenueFilter = { from: string; to: string; songId?: string; pageId?: string; department?: string; source?: string; status?: string };

/** Rows for a span of months (YYYY-MM, inclusive). Row-level security returns nothing to anyone but admins and owners. */
export async function fetchRevenue(db: SupabaseClient, f: RevenueFilter): Promise<RevenueRow[]> {
  const [ty, tm] = f.to.split("-").map(Number);
  const end = new Date(Date.UTC(ty, tm, 1)).toISOString().slice(0, 10); // first day after the last month
  let q = db.from("revenue_entries").select(REVENUE_COLS).gte("period_month", `${f.from}-01`).lt("period_month", end).order("period_month", { ascending: false }).order("created_at", { ascending: false }).limit(5000);
  if (f.songId) q = q.eq("song_id", f.songId);
  if (f.pageId) q = q.eq("page_id", f.pageId);
  if (f.department) q = q.eq("department", f.department);
  if (f.source) q = q.eq("source_type", f.source);
  if (f.status) q = q.eq("status", f.status);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as RevenueRow[]).map((r) => ({ ...r, amount: Number(r.amount), fx_rate: Number(r.fx_rate), amount_inr: Number(r.amount_inr) }));
}

/** The summary every view and the weekly / monthly reports use. */
export function summarise(rows: RevenueRow[]) {
  const byDesc = (a: Bucket, b: Bucket) => b.total - a.total;
  return {
    totals: totals(rows),
    byMonth: groupBy(rows, (r) => r.period_month.slice(0, 7), (k) => monthLabel(k)).sort((a, b) => a.key.localeCompare(b.key)),
    byDepartment: groupBy(rows, (r) => r.department, (k) => departmentLabel(k)).sort(byDesc),
    byPage: groupBy(rows, (r) => r.page_id, (_, r) => (r.page?.name ?? "").replace("Zinema.music ", "").replace("Zinema.music", "Main") || "Main").sort(byDesc),
    bySource: groupBy(rows, (r) => r.source_type, (k) => sourceLabel(k)).sort(byDesc),
    topSources: groupBy(rows, (r) => r.counterparty.trim().toLowerCase(), (_, r) => r.counterparty.trim()).sort(byDesc).slice(0, 5),
    bySong: groupBy(rows, (r) => r.song?.code ?? null, (_, r) => `${r.song!.code} · ${r.song!.title}`).sort(byDesc),
  };
}

/** Per song: the total, split by platform / counterparty. */
export function songPlatforms(rows: RevenueRow[], code: string): Bucket[] {
  return groupBy(rows.filter((r) => r.song?.code === code), (r) => r.counterparty.trim().toLowerCase(), (_, r) => r.counterparty.trim()).sort((a, b) => b.total - a.total);
}
