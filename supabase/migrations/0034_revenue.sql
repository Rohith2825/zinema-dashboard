-- Revenue module, phase 1 (proposal of 2 Dec 2026; capture starts January 2027).
-- One row per income line, taken from a statement or an invoice: amounts are never estimated.
-- Only admins and owners can see, add or change revenue. Every change is kept in revenue_history.

create or replace function is_admin_or_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and is_org_admin)
      or exists (select 1 from rights_owners where user_id = auth.uid());
$$;
revoke execute on function is_admin_or_owner() from public, anon;
grant execute on function is_admin_or_owner() to authenticated;

create table if not exists revenue_entries (
  id            uuid primary key default gen_random_uuid(),
  received_on   date,                                    -- date the money arrived (set when received)
  period_month  date not null check (period_month = date_trunc('month', period_month)::date),  -- month the income is for
  amount        numeric(14,2) not null check (amount <> 0),   -- in `currency`; negative only for a platform adjustment
  currency      text not null default 'INR' check (currency ~ '^[A-Z]{3}$'),
  fx_rate       numeric(14,6) not null default 1 check (fx_rate > 0),
  amount_inr    numeric(14,2) generated always as (round(amount * fx_rate, 2)) stored,
  source_type   text not null check (source_type in ('streaming','youtube','brand','studio','content','other')),
  department    text not null check (department in ('music','studio','brand_sales','content')),
  page_id       uuid not null references pages(id),
  song_id       uuid references songs(id) on delete set null,
  counterparty  text not null check (length(btrim(counterparty)) between 2 and 120),  -- platform, brand or client
  reference_no  text check (reference_no is null or length(btrim(reference_no)) between 1 and 120),
  status        text not null default 'expected' check (status in ('expected','invoiced','received')),
  proof_url     text check (proof_url is null or proof_url ~ '^https://'),
  notes         text check (notes is null or length(notes) <= 2000),
  entered_by    uuid not null default auth.uid() references profiles(id),
  updated_by    uuid references profiles(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint revenue_inr_rate     check (currency <> 'INR' or fx_rate = 1),
  constraint revenue_has_source   check (reference_no is not null or proof_url is not null),       -- from a statement or invoice
  constraint revenue_invoiced_ref check (status <> 'invoiced' or reference_no is not null),
  constraint revenue_received     check (status <> 'received' or (proof_url is not null and received_on is not null))
);
create index if not exists revenue_period_idx  on revenue_entries(period_month);
create index if not exists revenue_song_idx    on revenue_entries(song_id);
create index if not exists revenue_page_idx    on revenue_entries(page_id);
create index if not exists revenue_entered_idx on revenue_entries(entered_by);
create index if not exists revenue_updated_idx on revenue_entries(updated_by);

alter table revenue_entries enable row level security;
create policy revenue_read   on revenue_entries for select using (is_admin_or_owner());
create policy revenue_insert on revenue_entries for insert with check (is_admin_or_owner() and entered_by = (select auth.uid()));
create policy revenue_update on revenue_entries for update using (is_admin_or_owner()) with check (is_admin_or_owner());
create policy revenue_delete on revenue_entries for delete using (is_admin_or_owner());

-- Full before/after of every change. Written only by the trigger; nobody can edit it.
create table if not exists revenue_history (
  id        bigint generated always as identity primary key,
  entry_id  uuid not null,
  at        timestamptz not null default now(),
  actor_id  uuid references profiles(id),
  action    text not null check (action in ('insert','update','delete')),
  before    jsonb,
  after     jsonb
);
create index if not exists revenue_history_entry_idx on revenue_history(entry_id, at desc);
create index if not exists revenue_history_actor_idx on revenue_history(actor_id);
alter table revenue_history enable row level security;
create policy revenue_history_read on revenue_history for select using (is_admin_or_owner());
revoke insert, update, delete on revenue_history from authenticated, anon;

-- Stamp who changed a row (and keep who first entered it)...
create or replace function stamp_revenue() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  new.entered_by := old.entered_by;
  return new;
end $$;
-- ...then log the final row (after the INR total is computed).
create or replace function log_revenue() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    insert into revenue_history(entry_id, actor_id, action, before, after) values (old.id, auth.uid(), 'update', to_jsonb(old), to_jsonb(new));
    return new;
  elsif tg_op = 'INSERT' then
    insert into revenue_history(entry_id, actor_id, action, after) values (new.id, auth.uid(), 'insert', to_jsonb(new));
    return new;
  else
    insert into revenue_history(entry_id, actor_id, action, before) values (old.id, auth.uid(), 'delete', to_jsonb(old));
    return old;
  end if;
end $$;
create or replace trigger trg_revenue_update before update on revenue_entries for each row execute function stamp_revenue();
create or replace trigger trg_revenue_log after insert or update or delete on revenue_entries for each row execute function log_revenue();
revoke execute on function stamp_revenue(), log_revenue() from public, anon, authenticated;
