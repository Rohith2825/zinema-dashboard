import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { deleteCost, deleteRevenue, saveCost, saveRevenue } from "@/app/actions";
import { ActionForm, Submit } from "@/components/action-form";
import { ListSkeleton } from "@/components/skeletons";
import { Badge, Empty, PageTitle, pageShort, type Tone } from "@/components/ui";
import { getSession } from "@/lib/session";
import { fmtDate, shortName, type Page } from "@/lib/types";
import {
  COUNTERPARTIES, DEPARTMENTS, LEDGER, PAYEES, REVENUE_START, departmentLabel, fetchLedger, inr, isMonth, monthLabel, profitByMonth, profitBySong, profitTotal,
  songPlatforms, statusLabel, summarise, typeLabel, type Bucket, type Kind, type LedgerRow, type Profit,
} from "@/lib/revenue";

export const metadata: Metadata = { title: "Revenue" };

export default function RevenuePage({ searchParams }: PageProps<"/revenue">) {
  return (
    <Suspense fallback={<ListSkeleton label="Loading revenue" rows={6} />}>
      <Revenue searchParams={searchParams} />
    </Suspense>
  );
}

const STAGE_TONE: Record<number, Tone> = { 1: "zinc", 2: "amber", 3: "green" };
const one = (v: string | string[] | undefined) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const VIEWS = [{ key: "income", label: "Income" }, { key: "costs", label: "Costs" }, { key: "profit", label: "Profit" }] as const;

function BucketTable({ kind, title, rows, link }: { kind: Kind; title: string; rows: Bucket[]; link?: (b: Bucket) => string }) {
  const [s1, s2, s3] = LEDGER[kind].statuses;
  return (
    <section className="card min-w-0 p-4 md:p-5">
      <p className="eyebrow mb-3">{title}</p>
      {rows.length === 0 ? <p className="text-sm text-muted">Nothing yet.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] text-sm tabular-nums">
            <thead className="text-left text-[11px] uppercase tracking-wide text-muted">
              <tr><th className="py-1.5 font-medium" /><th className="py-1.5 text-right font-medium">{s1.label}</th><th className="py-1.5 text-right font-medium">{s2.label}</th><th className="py-1.5 text-right font-medium">{s3.label}</th><th className="py-1.5 text-right font-medium">Total</th></tr>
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

function ProfitTable({ title, rows, link }: { title: string; rows: Profit[]; link?: (p: Profit) => string }) {
  return (
    <section className="card min-w-0 p-4 md:p-5">
      <p className="eyebrow mb-3">{title}</p>
      {rows.length === 0 ? <p className="text-sm text-muted">Nothing yet.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm tabular-nums">
            <thead className="text-left text-[11px] uppercase tracking-wide text-muted">
              <tr><th className="py-1.5 font-medium" /><th className="py-1.5 text-right font-medium">Income</th><th className="py-1.5 text-right font-medium">Costs</th><th className="py-1.5 text-right font-medium">Profit</th><th className="py-1.5 text-right font-medium" title="Money received minus money paid out">Cash so far</th></tr>
            </thead>
            <tbody className="divide-y divide-black/[0.05]">
              {rows.map((p) => (
                <tr key={p.key}>
                  <td className="max-w-[240px] truncate py-2 pr-3">{link ? <Link href={link(p)} className="hover:underline">{p.label}</Link> : p.label}</td>
                  <td className="py-2 text-right">{inr(p.income)}</td>
                  <td className="py-2 text-right">{inr(p.costs)}</td>
                  <td className={`py-2 text-right font-medium ${p.profit < 0 ? "text-red-700" : "text-emerald-700"}`}>{inr(p.profit)}</td>
                  <td className={`py-2 text-right text-xs ${p.cash < 0 ? "text-red-700" : "text-muted"}`}>{inr(p.cash)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function EntryForm({ kind, pages, row, defaultSong }: { kind: Kind; pages: Page[]; row?: LedgerRow; defaultSong?: string }) {
  const L = LEDGER[kind];
  return (
    <ActionForm action={kind === "income" ? saveRevenue : saveCost} resetOnSuccess={!row} className="space-y-3">
      {row && <input type="hidden" name="id" value={row.id} />}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="space-y-1"><span className="label">Month it is for</span>
          <input name="period_month" type="month" required defaultValue={row?.period_month.slice(0, 7) ?? ""} className="input" /></label>
        <label className="space-y-1"><span className="label">Amount (as on the document)</span>
          <input name="amount" required inputMode="decimal" defaultValue={row ? String(row.amount) : ""} placeholder="e.g. 12500" className="input tabular-nums" /></label>
        <label className="space-y-1"><span className="label">Currency</span>
          <input name="currency" required maxLength={3} defaultValue={row?.currency ?? "INR"} className="input uppercase" /></label>
        <label className="space-y-1"><span className="label">Exchange rate to ₹ (not for INR)</span>
          <input name="fx_rate" inputMode="decimal" defaultValue={row && row.currency !== "INR" ? String(row.fx_rate) : ""} placeholder="e.g. 84.50" className="input tabular-nums" /></label>
        <label className="space-y-1"><span className="label">Type</span>
          <select name="type" required defaultValue={row?.type ?? ""} className="input">
            <option value="" disabled>Choose…</option>
            {L.types.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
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
        <label className="space-y-1 sm:col-span-2"><span className="label">{L.party}</span>
          <input name="party" required list={`${kind}-parties`} defaultValue={row?.party ?? ""} className="input" /></label>
        <label className="space-y-1"><span className="label">Statement, bill or invoice no.</span>
          <input name="reference_no" defaultValue={row?.reference_no ?? ""} className="input" /></label>
        <label className="space-y-1"><span className="label">Status</span>
          <select name="status" defaultValue={row?.status ?? L.statuses[0].key} className="input">
            {L.statuses.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
          </select></label>
        <label className="space-y-1"><span className="label">{L.date}</span>
          <input name="date" type="date" defaultValue={row?.date ?? ""} className="input" /></label>
        <label className="space-y-1 sm:col-span-2 lg:col-span-3"><span className="label">Proof link (Drive: statement, bill, invoice or bank entry)</span>
          <input name="proof_url" type="url" defaultValue={row?.proof_url ?? ""} placeholder="https://drive.google.com/…" className="input" /></label>
        <label className="space-y-1 sm:col-span-2 lg:col-span-4"><span className="label">Notes</span>
          <input name="notes" maxLength={2000} defaultValue={row?.notes ?? ""} className="input" /></label>
      </div>
      <p className="text-xs text-muted">Only real numbers from a document. Needs a reference no. or a proof link; “Invoiced” needs the invoice no.; “{L.done}” needs the date and a proof link.</p>
      <Submit>{row ? "Save changes" : kind === "income" ? "Add income" : "Add cost"}</Submit>
    </ActionForm>
  );
}

type History = { entry_id: string; at: string; actor_id: string | null; action: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null };
const FIELD: Record<string, string> = {
  period_month: "month", amount: "amount", currency: "currency", fx_rate: "rate", source_type: "type", category: "type", department: "department", page_id: "page",
  song_id: "song", counterparty: "paid by", payee: "paid to", reference_no: "reference", status: "status", proof_url: "proof", received_on: "date received", paid_on: "date paid", notes: "notes",
};
function changes(h: History): string {
  if (h.action !== "update" || !h.before || !h.after) return h.action === "insert" ? "added it" : "deleted it";
  const changed = Object.keys(FIELD).filter((k) => k in h.after! && JSON.stringify(h.before![k]) !== JSON.stringify(h.after![k]));
  if (!changed.length) return "saved without changes";
  return "changed " + changed.map((k) => (["amount", "status", "fx_rate", "currency"].includes(k) ? `${FIELD[k]} ${String(h.before![k] ?? "—")} → ${String(h.after![k] ?? "—")}` : FIELD[k])).join(", ");
}

function Lines({ kind, rows, history, pages, who }: { kind: Kind; rows: LedgerRow[]; history: History[]; pages: Page[]; who: (id: string | null) => string }) {
  if (rows.length === 0) return <Empty>Nothing recorded for this selection.</Empty>;
  return (
    <ul className="divide-y divide-black/[0.06]">
      {rows.map((r) => {
        const h = history.filter((x) => x.entry_id === r.id);
        return (
          <li key={r.id} className="py-3">
            <details>
              <summary className="grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1">
                <span className="min-w-0">
                  <span className="font-medium">{r.party}</span>
                  <span className="text-xs text-muted"> · {monthLabel(r.period_month)} · {typeLabel(kind, r.type)} · {departmentLabel(r.department)} · {pageShort(r.page?.name)}{r.song && <> · <span className="font-mono">{r.song.code}</span></>}</span>
                </span>
                <span className="flex items-center gap-2 tabular-nums">
                  <Badge tone={STAGE_TONE[r.stage]}>{statusLabel(r.status)}</Badge>
                  <span className="font-medium">{inr(r.amount_inr)}</span>
                </span>
              </summary>
              <div className="mt-3 space-y-4">
                <p className="text-xs text-muted">
                  {r.currency !== "INR" && <>{r.amount.toLocaleString("en-IN")} {r.currency} at {r.fx_rate} · </>}
                  {r.reference_no && <>Ref {r.reference_no} · </>}
                  {r.date && <>{LEDGER[kind].done} {fmtDate(r.date)} · </>}
                  {r.proof_url && <><a href={r.proof_url} target="_blank" rel="noreferrer" className="text-brand-700 underline">Proof</a> · </>}
                  Entered by {who(r.entered_by)}{r.notes && <> · “{r.notes}”</>}
                </p>
                <EntryForm kind={kind} pages={pages} row={r} />
                {h.length > 0 && (
                  <div>
                    <p className="eyebrow mb-1">History</p>
                    <ul className="space-y-0.5 text-xs text-zinc-600">
                      {h.map((x, i) => <li key={i}>{fmtDate(x.at, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · {who(x.actor_id)} {changes(x)}</li>)}
                    </ul>
                  </div>
                )}
                <ActionForm action={kind === "income" ? deleteRevenue : deleteCost} confirm={`Delete this ${inr(r.amount_inr)} line (${r.party})? A copy stays in the history.`}>
                  <input type="hidden" name="id" value={r.id} />
                  <Submit className="btn-ghost text-red-700">Delete line</Submit>
                </ActionForm>
              </div>
            </details>
          </li>
        );
      })}
    </ul>
  );
}

async function Revenue({ searchParams }: Pick<PageProps<"/revenue">, "searchParams">) {
  const sp = await searchParams;
  const s = await getSession();
  if (!(s.isAdmin || s.isOwner)) {
    return (<><PageTitle title="Revenue" /><Empty>Revenue is visible to admins and owners only.</Empty></>);
  }
  const view = VIEWS.find((v) => v.key === one(sp.view))?.key ?? "income";
  const kind: Kind = view === "costs" ? "cost" : "income";
  const thisYear = Math.max(Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric" }).format(new Date())), Number(REVENUE_START.slice(0, 4)));
  let from = isMonth(one(sp.from)) ? one(sp.from)! : `${thisYear}-01`;
  let to = isMonth(one(sp.to)) ? one(sp.to)! : `${thisYear}-12`;
  if (from > to) [from, to] = [to, from];
  const pageSlug = one(sp.page), department = one(sp.dept), type = one(sp.source), status = one(sp.status), songCode = one(sp.song)?.toUpperCase();
  const page = s.pages.find((p) => p.slug === pageSlug);
  const { data: song } = songCode ? await s.supabase.from("songs").select("id, code, title").eq("code", songCode).maybeSingle() : { data: null };
  const base = { from, to, songId: song?.id, pageId: page?.id, department };

  const [income, costs, { data: people }] = await Promise.all([
    view !== "costs" ? fetchLedger(s.supabase, "income", { ...base, source: view === "income" ? type : undefined, status: view === "income" ? status : undefined }) : Promise.resolve([] as LedgerRow[]),
    view !== "income" ? fetchLedger(s.supabase, "cost", { ...base, source: view === "costs" ? type : undefined, status: view === "costs" ? status : undefined }) : Promise.resolve([] as LedgerRow[]),
    s.supabase.from("profiles").select("id, full_name, nickname, email"),
  ]);
  const rows = kind === "income" ? income : costs;
  const ids = view === "profit" ? [] : rows.slice(0, 200).map((r) => r.id);
  const { data: hist } = ids.length
    ? await s.supabase.from(LEDGER[kind].history).select("entry_id, at, actor_id, action, before, after").in("entry_id", ids).order("at", { ascending: false })
    : { data: [] };
  const who = (id: string | null) => shortName((people ?? []).find((p) => p.id === id));
  const query = (extra: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ view, from, to, page: pageSlug, dept: department, source: type, status, song: songCode, ...extra })) if (v) q.set(k, v);
    return `/revenue?${q}`;
  };
  const tab = (active: boolean) => `rounded-full px-4 py-1.5 text-sm transition ${active ? "bg-[#0d0d10] font-medium text-white" : "text-zinc-600 hover:text-black"}`;
  const L = LEDGER[kind];

  return (
    <>
      <PageTitle title="Revenue" sub="Income and costs from statements, bills and invoices, in rupees. Admins and owners only." />
      <datalist id="income-parties">{COUNTERPARTIES.map((c) => <option key={c} value={c} />)}</datalist>
      <datalist id="cost-parties">{PAYEES.map((c) => <option key={c} value={c} />)}</datalist>

      <div className="well mb-4 inline-flex gap-1 !rounded-full p-1.5">
        {VIEWS.map((v) => <Link key={v.key} href={query({ view: v.key, source: undefined, status: undefined })} className={tab(view === v.key)}>{v.label}</Link>)}
      </div>

      {/* Filters */}
      <form action="/revenue" className="card mb-6 grid grid-cols-2 gap-2 p-4 sm:grid-cols-4 2xl:grid-cols-8">
        <input type="hidden" name="view" value={view} />
        <input type="month" name="from" defaultValue={from} aria-label="From month" className="input" />
        <input type="month" name="to" defaultValue={to} aria-label="To month" className="input" />
        <select name="page" defaultValue={pageSlug ?? ""} aria-label="Page" className="input">
          <option value="">All pages</option>{s.pages.map((p) => <option key={p.id} value={p.slug}>{pageShort(p.name)}</option>)}
        </select>
        <select name="dept" defaultValue={department ?? ""} aria-label="Department" className="input">
          <option value="">All departments</option>{DEPARTMENTS.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
        </select>
        {view !== "profit" ? (
          <>
            <select name="source" defaultValue={type ?? ""} aria-label="Type" className="input">
              <option value="">All types</option>{L.types.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
            </select>
            <select name="status" defaultValue={status ?? ""} aria-label="Status" className="input">
              <option value="">Any status</option>{L.statuses.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
            </select>
          </>
        ) : <span className="hidden 2xl:block" />}
        <input name="song" defaultValue={songCode ?? ""} placeholder="Song code" aria-label="Song code" className="input font-mono uppercase" />
        <div className="flex gap-2"><button className="btn flex-1">Show</button><Link href={`/revenue?view=${view}`} className="btn-ghost">Reset</Link></div>
      </form>

      <p className="mb-4 text-sm text-muted">
        {monthLabel(from)} to {monthLabel(to)}
        {page && <> · {pageShort(page.name)}</>}{department && <> · {departmentLabel(department)}</>}
        {song && <> · <Link href={`/songs/${song.code}`} className="underline">{song.code} {song.title}</Link></>}
        {songCode && !song && <> · <span className="text-red-600">no song {songCode}</span></>}
      </p>

      {view === "profit" ? <ProfitView income={income} costs={costs} query={query} /> : (() => {
        const sum = summarise(rows);
        const [s1, s2, s3] = L.statuses;
        return (
          <>
            <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[
                [s3.label, inr(sum.totals.received), "text-emerald-700"],
                [`${s2.label}, not yet ${kind === "income" ? "paid" : "settled"}`, inr(sum.totals.invoiced), "text-amber-700"],
                [s1.label, inr(sum.totals.expected), "text-zinc-700"],
                [kind === "income" ? "Still to come in" : "Still to pay", inr(sum.totals.expected + sum.totals.invoiced), "text-zinc-900"],
              ].map(([k, v, c]) => (
                <div key={k} className="tile p-4"><p className="eyebrow">{k}</p><p className={`mt-1 text-2xl font-semibold tabular-nums ${c}`}>{v}</p></div>
              ))}
            </div>
            <div className="mb-6 grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-2">
              <BucketTable kind={kind} title={`${s1.label} vs ${s3.label.toLowerCase()}, by month`} rows={sum.byMonth} />
              <BucketTable kind={kind} title={kind === "income" ? "Top 5 sources" : "Top 5 payees"} rows={sum.topSources} />
              <BucketTable kind={kind} title="By department" rows={sum.byDepartment} link={(b) => query({ dept: b.key })} />
              <BucketTable kind={kind} title="By page" rows={sum.byPage} link={(b) => query({ page: s.pages.find((p) => p.id === b.key)?.slug })} />
              <BucketTable kind={kind} title="By type" rows={sum.bySource} link={(b) => query({ source: b.key })} />
              <section className="card min-w-0 p-4 md:p-5">
                <p className="eyebrow mb-3">By song</p>
                {sum.bySong.length === 0 ? <p className="text-sm text-muted">Nothing is linked to a song yet.</p> : (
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
                              <li key={p.key} className="flex justify-between gap-3"><span className="truncate">{p.label}</span><span className="tabular-nums">{inr(p.total)}{p.received !== p.total && <span className="text-muted"> ({inr(p.received)} {s3.label.toLowerCase()})</span>}</span></li>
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

            <details className="card mb-6 p-4 md:p-6" open={rows.length === 0}>
              <summary className="cursor-pointer font-medium">{kind === "income" ? "Add income" : "Add a cost"}</summary>
              <div className="mt-4"><EntryForm kind={kind} pages={s.pages} defaultSong={song?.code} /></div>
            </details>

            <section className="card p-4 md:p-6">
              <p className="eyebrow mb-3">{kind === "income" ? "Income lines" : "Cost lines"} · {rows.length}</p>
              <Lines kind={kind} rows={rows} history={(hist ?? []) as History[]} pages={s.pages} who={who} />
            </section>
          </>
        );
      })()}
    </>
  );
}

function ProfitView({ income, costs, query }: { income: LedgerRow[]; costs: LedgerRow[]; query: (extra: Record<string, string | undefined>) => string }) {
  const t = profitTotal(income, costs);
  const songs = profitBySong(income, costs);
  const unlinkedIncome = income.filter((r) => !r.song).reduce((n, r) => n + r.amount_inr, 0);
  const unlinkedCosts = costs.filter((r) => !r.song).reduce((n, r) => n + r.amount_inr, 0);
  return (
    <>
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Income", inr(t.income), "text-zinc-900"],
          ["Costs", inr(t.costs), "text-zinc-900"],
          ["Profit", inr(t.profit), t.profit < 0 ? "text-red-700" : "text-emerald-700"],
          ["Cash so far", inr(t.cash), t.cash < 0 ? "text-red-700" : "text-zinc-700"],
        ].map(([k, v, c]) => (
          <div key={k} className="tile p-4"><p className="eyebrow">{k}</p><p className={`mt-1 text-2xl font-semibold tabular-nums ${c}`}>{v}</p></div>
        ))}
      </div>
      <p className="mb-4 text-xs text-muted">Profit is all recorded income minus all recorded costs (any status). Cash so far is money received minus money paid out.</p>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <ProfitTable title="Profit per song" rows={songs} link={(p) => query({ song: p.key, view: "profit" })} />
        <ProfitTable title="By month" rows={profitByMonth(income, costs)} />
        {(unlinkedIncome !== 0 || unlinkedCosts !== 0) && (
          <p className="text-xs text-muted">Not linked to a song (brand deals, studio, running costs): income {inr(unlinkedIncome)}, costs {inr(unlinkedCosts)}. They count in the totals above but not in any song.</p>
        )}
      </div>
    </>
  );
}
