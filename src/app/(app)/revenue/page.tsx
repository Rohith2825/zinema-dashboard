import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { deleteRevenue, saveRevenue } from "@/app/actions";
import { ActionForm, Submit } from "@/components/action-form";
import { ListSkeleton } from "@/components/skeletons";
import { Badge, Empty, PageTitle, pageShort, type Tone } from "@/components/ui";
import { getSession } from "@/lib/session";
import { fmtDate, shortName, type Page } from "@/lib/types";
import {
  COUNTERPARTIES, DEPARTMENTS, REVENUE_START, REVENUE_STATUSES, SOURCE_TYPES, departmentLabel, fetchRevenue, inr, isMonth, monthLabel,
  songPlatforms, sourceLabel, statusLabel, summarise, type Bucket, type RevenueRow,
} from "@/lib/revenue";

export const metadata: Metadata = { title: "Revenue" };

export default function RevenuePage({ searchParams }: PageProps<"/revenue">) {
  return (
    <Suspense fallback={<ListSkeleton label="Loading revenue" rows={6} />}>
      <Revenue searchParams={searchParams} />
    </Suspense>
  );
}

const STATUS_TONE: Record<string, Tone> = { expected: "zinc", invoiced: "amber", received: "green" };
const one = (v: string | string[] | undefined) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

function BucketTable({ title, rows, empty = "Nothing yet.", link }: { title: string; rows: Bucket[]; empty?: string; link?: (b: Bucket) => string }) {
  return (
    <section className="card min-w-0 p-4 md:p-5">
      <p className="eyebrow mb-3">{title}</p>
      {rows.length === 0 ? <p className="text-sm text-muted">{empty}</p> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] text-sm tabular-nums">
            <thead className="text-left text-[11px] uppercase tracking-wide text-muted">
              <tr><th className="py-1.5 font-medium" /><th className="py-1.5 text-right font-medium">Expected</th><th className="py-1.5 text-right font-medium">Invoiced</th><th className="py-1.5 text-right font-medium">Received</th><th className="py-1.5 text-right font-medium">Total</th></tr>
            </thead>
            <tbody className="divide-y divide-black/[0.05]">
              {rows.map((b) => (
                <tr key={b.key}>
                  <td className="max-w-[220px] truncate py-2 pr-3">{link ? <Link href={link(b)} className="hover:underline">{b.label}</Link> : b.label}</td>
                  <td className="py-2 text-right text-muted">{b.expected ? inr(b.expected) : "—"}</td>
                  <td className="py-2 text-right text-amber-700">{b.invoiced ? inr(b.invoiced) : "—"}</td>
                  <td className="py-2 text-right text-emerald-700">{b.received ? inr(b.received) : "—"}</td>
                  <td className="py-2 text-right font-medium">{inr(b.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function EntryForm({ pages, row, defaultSong }: { pages: Page[]; row?: RevenueRow; defaultSong?: string }) {
  return (
    <ActionForm action={saveRevenue} resetOnSuccess={!row} className="space-y-3">
      {row && <input type="hidden" name="id" value={row.id} />}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="space-y-1"><span className="label">Month it is for</span>
          <input name="period_month" type="month" required defaultValue={row?.period_month.slice(0, 7) ?? ""} className="input" /></label>
        <label className="space-y-1"><span className="label">Amount (as on the statement)</span>
          <input name="amount" required inputMode="decimal" defaultValue={row ? String(row.amount) : ""} placeholder="e.g. 12500" className="input tabular-nums" /></label>
        <label className="space-y-1"><span className="label">Currency</span>
          <input name="currency" required maxLength={3} defaultValue={row?.currency ?? "INR"} className="input uppercase" /></label>
        <label className="space-y-1"><span className="label">Exchange rate to ₹ (not for INR)</span>
          <input name="fx_rate" inputMode="decimal" defaultValue={row && row.currency !== "INR" ? String(row.fx_rate) : ""} placeholder="e.g. 84.50" className="input tabular-nums" /></label>
        <label className="space-y-1"><span className="label">Type</span>
          <select name="source_type" required defaultValue={row?.source_type ?? ""} className="input">
            <option value="" disabled>Choose…</option>
            {SOURCE_TYPES.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
          </select></label>
        <label className="space-y-1"><span className="label">Department</span>
          <select name="department" required defaultValue={row?.department ?? ""} className="input">
            <option value="" disabled>Choose…</option>
            {DEPARTMENTS.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
          </select></label>
        <label className="space-y-1"><span className="label">Song code (optional)</span>
          <input name="song_code" defaultValue={row?.song?.code ?? defaultSong ?? ""} placeholder="e.g. TAM-0005" className="input font-mono uppercase" /></label>
        <label className="space-y-1"><span className="label">Page</span>
          <select name="page_id" defaultValue={row?.page_id ?? ""} className="input">
            <option value="">The song&apos;s page</option>
            {pages.map((p) => <option key={p.id} value={p.id}>{pageShort(p.name)}</option>)}
          </select></label>
        <label className="space-y-1 sm:col-span-2"><span className="label">Paid by (platform, brand or client)</span>
          <input name="counterparty" required list="revenue-counterparties" defaultValue={row?.counterparty ?? ""} placeholder="e.g. PDL - Spotify" className="input" /></label>
        <label className="space-y-1"><span className="label">Statement or invoice no.</span>
          <input name="reference_no" defaultValue={row?.reference_no ?? ""} className="input" /></label>
        <label className="space-y-1"><span className="label">Status</span>
          <select name="status" defaultValue={row?.status ?? "expected"} className="input">
            {REVENUE_STATUSES.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
          </select></label>
        <label className="space-y-1"><span className="label">Date received</span>
          <input name="received_on" type="date" defaultValue={row?.received_on ?? ""} className="input" /></label>
        <label className="space-y-1 sm:col-span-2 lg:col-span-3"><span className="label">Proof link (Drive: statement, invoice or bank entry)</span>
          <input name="proof_url" type="url" defaultValue={row?.proof_url ?? ""} placeholder="https://drive.google.com/…" className="input" /></label>
        <label className="space-y-1 sm:col-span-2 lg:col-span-4"><span className="label">Notes</span>
          <input name="notes" maxLength={2000} defaultValue={row?.notes ?? ""} className="input" /></label>
      </div>
      <p className="text-xs text-muted">Only real numbers from a statement or invoice. Needs a statement / invoice no. or a proof link; “Invoiced” needs the invoice no.; “Received” needs the date and a proof link.</p>
      <Submit>{row ? "Save changes" : "Add income"}</Submit>
    </ActionForm>
  );
}

type History = { entry_id: string; at: string; actor_id: string | null; action: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null };
const FIELD: Record<string, string> = {
  period_month: "month", amount: "amount", currency: "currency", fx_rate: "rate", source_type: "type", department: "department", page_id: "page",
  song_id: "song", counterparty: "paid by", reference_no: "reference", status: "status", proof_url: "proof", received_on: "date received", notes: "notes",
};
function changes(h: History): string {
  if (h.action !== "update" || !h.before || !h.after) return h.action === "insert" ? "added it" : "deleted it";
  const changed = Object.keys(FIELD).filter((k) => JSON.stringify(h.before![k]) !== JSON.stringify(h.after![k]));
  if (!changed.length) return "saved without changes";
  return "changed " + changed.map((k) => (["amount", "status", "fx_rate", "currency"].includes(k) ? `${FIELD[k]} ${String(h.before![k] ?? "—")} → ${String(h.after![k] ?? "—")}` : FIELD[k])).join(", ");
}

async function Revenue({ searchParams }: Pick<PageProps<"/revenue">, "searchParams">) {
  const sp = await searchParams;
  const s = await getSession();
  if (!(s.isAdmin || s.isOwner)) {
    return (<><PageTitle title="Revenue" /><Empty>Revenue is visible to admins and owners only.</Empty></>);
  }
  const thisYear = Math.max(Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric" }).format(new Date())), Number(REVENUE_START.slice(0, 4)));
  let from = isMonth(one(sp.from)) ? one(sp.from)! : `${thisYear}-01`;
  let to = isMonth(one(sp.to)) ? one(sp.to)! : `${thisYear}-12`;
  if (from > to) [from, to] = [to, from];
  const pageSlug = one(sp.page), department = one(sp.dept), source = one(sp.source), status = one(sp.status), songCode = one(sp.song)?.toUpperCase();
  const page = s.pages.find((p) => p.slug === pageSlug);
  const { data: song } = songCode ? await s.supabase.from("songs").select("id, code, title").eq("code", songCode).maybeSingle() : { data: null };

  const rows = await fetchRevenue(s.supabase, { from, to, songId: song?.id, pageId: page?.id, department, source, status });
  const sum = summarise(rows);
  const ids = rows.slice(0, 200).map((r) => r.id);
  const [{ data: hist }, { data: people }] = await Promise.all([
    ids.length ? s.supabase.from("revenue_history").select("entry_id, at, actor_id, action, before, after").in("entry_id", ids).order("at", { ascending: false }) : Promise.resolve({ data: [] }),
    s.supabase.from("profiles").select("id, full_name, nickname, email"),
  ]);
  const who = (id: string | null) => shortName((people ?? []).find((p) => p.id === id));
  const history = (hist ?? []) as History[];
  const query = (extra: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ from, to, page: pageSlug, dept: department, source, status, song: songCode, ...extra })) if (v) q.set(k, v);
    return `/revenue?${q}`;
  };
  const outstanding = sum.totals.expected + sum.totals.invoiced;

  return (
    <>
      <PageTitle title="Revenue" sub="Income from statements and invoices, in rupees. Admins and owners only." />
      <datalist id="revenue-counterparties">{COUNTERPARTIES.map((c) => <option key={c} value={c} />)}</datalist>

      {/* Filters */}
      <form action="/revenue" className="card mb-6 grid grid-cols-2 gap-2 p-4 sm:grid-cols-4 2xl:grid-cols-8">
        <input type="month" name="from" defaultValue={from} aria-label="From month" className="input" />
        <input type="month" name="to" defaultValue={to} aria-label="To month" className="input" />
        <select name="page" defaultValue={pageSlug ?? ""} aria-label="Page" className="input">
          <option value="">All pages</option>{s.pages.map((p) => <option key={p.id} value={p.slug}>{pageShort(p.name)}</option>)}
        </select>
        <select name="dept" defaultValue={department ?? ""} aria-label="Department" className="input">
          <option value="">All departments</option>{DEPARTMENTS.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
        </select>
        <select name="source" defaultValue={source ?? ""} aria-label="Type" className="input">
          <option value="">All types</option>{SOURCE_TYPES.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
        </select>
        <select name="status" defaultValue={status ?? ""} aria-label="Status" className="input">
          <option value="">Any status</option>{REVENUE_STATUSES.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
        </select>
        <input name="song" defaultValue={songCode ?? ""} placeholder="Song code" aria-label="Song code" className="input font-mono uppercase" />
        <div className="flex gap-2"><button className="btn flex-1">Show</button><Link href="/revenue" className="btn-ghost">Reset</Link></div>
      </form>

      <p className="mb-4 text-sm text-muted">
        {monthLabel(from)} to {monthLabel(to)}
        {page && <> · {pageShort(page.name)}</>}{department && <> · {departmentLabel(department)}</>}{source && <> · {sourceLabel(source)}</>}{status && <> · {statusLabel(status)}</>}
        {song && <> · <Link href={`/songs/${song.code}`} className="underline">{song.code} {song.title}</Link></>}
        {songCode && !song && <> · <span className="text-red-600">no song {songCode}</span></>}
      </p>

      {/* Totals */}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Received", inr(sum.totals.received), "text-emerald-700"],
          ["Invoiced, not yet paid", inr(sum.totals.invoiced), "text-amber-700"],
          ["Expected", inr(sum.totals.expected), "text-zinc-700"],
          ["Still to come in", inr(outstanding), "text-zinc-900"],
        ].map(([k, v, c]) => (
          <div key={k} className="tile p-4"><p className="eyebrow">{k}</p><p className={`mt-1 text-2xl font-semibold tabular-nums ${c}`}>{v}</p></div>
        ))}
      </div>

      <div className="mb-6 grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-2">
        <BucketTable title="Expected vs received, by month" rows={sum.byMonth} />
        <BucketTable title="Top 5 sources" rows={sum.topSources} />
        <BucketTable title="By department" rows={sum.byDepartment} link={(b) => query({ dept: b.key })} />
        <BucketTable title="By page" rows={sum.byPage} link={(b) => query({ page: s.pages.find((p) => p.id === b.key)?.slug })} />
        <BucketTable title="By type" rows={sum.bySource} link={(b) => query({ source: b.key })} />
        <section className="card min-w-0 p-4 md:p-5">
          <p className="eyebrow mb-3">By song</p>
          {sum.bySong.length === 0 ? <p className="text-sm text-muted">No income is linked to a song yet.</p> : (
            <ul className="divide-y divide-black/[0.05] text-sm">
              {sum.bySong.slice(0, 25).map((b) => (
                <li key={b.key} className="py-2">
                  <details>
                    <summary className="flex cursor-pointer items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate">{b.label}</span>
                      <span className="shrink-0 tabular-nums"><span className="text-emerald-700">{inr(b.received)}</span> <span className="text-xs text-muted">of {inr(b.total)}</span></span>
                    </summary>
                    <ul className="mt-2 space-y-1 pl-3 text-xs">
                      {songPlatforms(rows, b.key).map((p) => (
                        <li key={p.key} className="flex justify-between gap-3"><span className="truncate">{p.label}</span><span className="tabular-nums">{inr(p.total)}{p.received !== p.total && <span className="text-muted"> ({inr(p.received)} received)</span>}</span></li>
                      ))}
                      <li><Link href={query({ song: b.key })} className="text-brand-700 underline">Only this song</Link></li>
                    </ul>
                  </details>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Add */}
      <details className="card mb-6 p-4 md:p-6" open={rows.length === 0}>
        <summary className="cursor-pointer font-medium">Add income</summary>
        <div className="mt-4"><EntryForm pages={s.pages} defaultSong={song?.code} /></div>
      </details>

      {/* Lines */}
      <section className="card p-4 md:p-6">
        <p className="eyebrow mb-3">Income lines · {rows.length}</p>
        {rows.length === 0 ? <Empty>No income recorded for this selection.</Empty> : (
          <ul className="divide-y divide-black/[0.06]">
            {rows.map((r) => {
              const h = history.filter((x) => x.entry_id === r.id);
              return (
                <li key={r.id} className="py-3">
                  <details>
                    <summary className="grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1">
                      <span className="min-w-0">
                        <span className="font-medium">{r.counterparty}</span>
                        <span className="text-xs text-muted"> · {monthLabel(r.period_month)} · {sourceLabel(r.source_type)} · {departmentLabel(r.department)} · {pageShort(r.page?.name)}{r.song && <> · <span className="font-mono">{r.song.code}</span></>}</span>
                      </span>
                      <span className="flex items-center gap-2 tabular-nums">
                        <Badge tone={STATUS_TONE[r.status]}>{statusLabel(r.status)}</Badge>
                        <span className="font-medium">{inr(r.amount_inr)}</span>
                      </span>
                    </summary>
                    <div className="mt-3 space-y-4">
                      <p className="text-xs text-muted">
                        {r.currency !== "INR" && <>{r.amount.toLocaleString("en-IN")} {r.currency} at {r.fx_rate} · </>}
                        {r.reference_no && <>Ref {r.reference_no} · </>}
                        {r.received_on && <>Received {fmtDate(r.received_on)} · </>}
                        {r.proof_url && <><a href={r.proof_url} target="_blank" rel="noreferrer" className="text-brand-700 underline">Proof</a> · </>}
                        Entered by {who(r.entered_by)}{r.notes && <> · “{r.notes}”</>}
                      </p>
                      <EntryForm pages={s.pages} row={r} />
                      {h.length > 0 && (
                        <div>
                          <p className="eyebrow mb-1">History</p>
                          <ul className="space-y-0.5 text-xs text-zinc-600">
                            {h.map((x, i) => <li key={i}>{fmtDate(x.at, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · {who(x.actor_id)} {changes(x)}</li>)}
                          </ul>
                        </div>
                      )}
                      <ActionForm action={deleteRevenue} confirm={`Delete this ${inr(r.amount_inr)} line from ${r.counterparty}? A copy stays in the history.`}>
                        <input type="hidden" name="id" value={r.id} />
                        <Submit className="btn-ghost text-red-700">Delete line</Submit>
                      </ActionForm>
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
