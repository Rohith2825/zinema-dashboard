-- Costs per song (revenue phase 2), so profit per song can be shown; and song versions.

-- 1) Costs: same rules as revenue. Admins and owners only, from a bill or invoice, every change kept.
create table if not exists cost_entries (
  id            uuid primary key default gen_random_uuid(),
  paid_on       date,                                    -- date the money went out (set when paid)
  period_month  date not null check (period_month = date_trunc('month', period_month)::date),
  amount        numeric(14,2) not null check (amount <> 0),   -- negative only for a refund or credit note
  currency      text not null default 'INR' check (currency ~ '^[A-Z]{3}$'),
  fx_rate       numeric(14,6) not null default 1 check (fx_rate > 0),
  amount_inr    numeric(14,2) generated always as (round(amount * fx_rate, 2)) stored,
  category      text not null check (category in ('recording','mix','master','music_production','artist_fee','video','ads','influencer','design','distribution','studio','other')),
  department    text not null check (department in ('music','studio','brand_sales','content')),
  page_id       uuid not null references pages(id),
  song_id       uuid references songs(id) on delete set null,
  payee         text not null check (length(btrim(payee)) between 2 and 120),
  reference_no  text check (reference_no is null or length(btrim(reference_no)) between 1 and 120),
  status        text not null default 'committed' check (status in ('committed','invoiced','paid')),
  proof_url     text check (proof_url is null or proof_url ~ '^https://'),
  notes         text check (notes is null or length(notes) <= 2000),
  entered_by    uuid not null default auth.uid() references profiles(id),
  updated_by    uuid references profiles(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint cost_inr_rate     check (currency <> 'INR' or fx_rate = 1),
  constraint cost_has_source   check (reference_no is not null or proof_url is not null),
  constraint cost_invoiced_ref check (status <> 'invoiced' or reference_no is not null),
  constraint cost_paid         check (status <> 'paid' or (proof_url is not null and paid_on is not null))
);
create index if not exists cost_period_idx  on cost_entries(period_month);
create index if not exists cost_song_idx    on cost_entries(song_id);
create index if not exists cost_page_idx    on cost_entries(page_id);
create index if not exists cost_entered_idx on cost_entries(entered_by);
create index if not exists cost_updated_idx on cost_entries(updated_by);
alter table cost_entries enable row level security;
create policy cost_read   on cost_entries for select using (is_admin_or_owner());
create policy cost_insert on cost_entries for insert with check (is_admin_or_owner() and entered_by = (select auth.uid()));
create policy cost_update on cost_entries for update using (is_admin_or_owner()) with check (is_admin_or_owner());
create policy cost_delete on cost_entries for delete using (is_admin_or_owner());

create table if not exists cost_history (
  id        bigint generated always as identity primary key,
  entry_id  uuid not null,
  at        timestamptz not null default now(),
  actor_id  uuid references profiles(id),
  action    text not null check (action in ('insert','update','delete')),
  before    jsonb,
  after     jsonb
);
create index if not exists cost_history_entry_idx on cost_history(entry_id, at desc);
create index if not exists cost_history_actor_idx on cost_history(actor_id);
alter table cost_history enable row level security;
create policy cost_history_read on cost_history for select using (is_admin_or_owner());
revoke insert, update, delete on cost_history from authenticated, anon;

create or replace function log_cost() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    insert into cost_history(entry_id, actor_id, action, before, after) values (old.id, auth.uid(), 'update', to_jsonb(old), to_jsonb(new));
    return new;
  elsif tg_op = 'INSERT' then
    insert into cost_history(entry_id, actor_id, action, after) values (new.id, auth.uid(), 'insert', to_jsonb(new));
    return new;
  else
    insert into cost_history(entry_id, actor_id, action, before) values (old.id, auth.uid(), 'delete', to_jsonb(old));
    return old;
  end if;
end $$;
create or replace trigger trg_cost_update before update on cost_entries for each row execute function stamp_revenue();
create or replace trigger trg_cost_log after insert or update or delete on cost_entries for each row execute function log_cost();
revoke execute on function log_cost() from public, anon, authenticated;

-- 2) Versions: a song can be marked as a version of another (a remix, lofi, another language...).
--    Every version points at the first song of the group, so a group never forms a chain or a loop.
alter table songs add column if not exists version_of uuid references songs(id) on delete set null;
create index if not exists songs_version_of_idx on songs(version_of);

create or replace function tidy_song_version() returns trigger language plpgsql security definer set search_path = public as $$
declare v_root uuid;
begin
  if new.version_of is null then return new; end if;
  if new.version_of = new.id then raise exception 'A song can''t be a version of itself'; end if;
  select coalesce(version_of, id) into v_root from songs where id = new.version_of;
  if v_root is null then raise exception 'That song doesn''t exist'; end if;
  if v_root = new.id then raise exception 'That song is already a version of this one'; end if;
  new.version_of := v_root;
  return new;
end $$;
create or replace trigger trg_tidy_song_version before insert or update of version_of on songs for each row execute function tidy_song_version();

-- When the first song of a group is itself linked to another group, bring its versions along.
create or replace function move_song_versions() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.version_of is not null and new.version_of is distinct from old.version_of then
    update songs set version_of = new.version_of where version_of = new.id;
  end if;
  return new;
end $$;
create or replace trigger trg_move_song_versions after update of version_of on songs for each row execute function move_song_versions();
revoke execute on function tidy_song_version(), move_song_versions() from public, anon, authenticated;
