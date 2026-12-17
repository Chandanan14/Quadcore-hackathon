-- DunderTrack AI - Checkpoint 2: Inventory Shortage Prediction & Restocking Recommendations
-- Adds warehouse/lead-time/pack-size fields, daily usage history for demand analysis,
-- staff-only RLS, and realistic demo data for two warehouses.
-- Run this file after 0003_track_public_fields.sql in the Supabase SQL Editor.
-- It is idempotent and can be re-run.

-- ============================================================
-- Inventory item fields used by the forecast
-- ============================================================
alter table public.inventory_items
  add column if not exists warehouse text not null default 'Scranton Warehouse';
alter table public.inventory_items
  add column if not exists lead_time_days integer not null default 3;
alter table public.inventory_items
  add column if not exists pack_size integer not null default 1;

do $$ begin
  alter table public.inventory_items
    add constraint inventory_items_lead_time_days_check
    check (lead_time_days between 0 and 60);
exception when duplicate_object then null; end $$;

do $$ begin
  alter table public.inventory_items
    add constraint inventory_items_pack_size_check
    check (pack_size >= 1);
exception when duplicate_object then null; end $$;

create index if not exists inventory_items_warehouse_idx on public.inventory_items (warehouse);

-- ============================================================
-- Daily usage history (demand data)
-- ============================================================
create table if not exists public.inventory_usage (
  id bigint generated always as identity primary key,
  item_id uuid not null references public.inventory_items(id) on delete cascade,
  usage_date date not null default current_date,
  quantity_used integer not null check (quantity_used >= 0),
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (item_id, usage_date)
);

create index if not exists inventory_usage_item_date_idx on public.inventory_usage (item_id, usage_date desc);

alter table public.inventory_usage enable row level security;

drop policy if exists "inventory_usage_staff_all" on public.inventory_usage;
create policy "inventory_usage_staff_all" on public.inventory_usage
  for all to authenticated
  using (public.is_staff())
  with check (public.is_staff());

grant select, insert, update, delete on table public.inventory_usage to authenticated;
grant usage, select on sequence public.inventory_usage_id_seq to authenticated;

-- ============================================================
-- Demo data: two suppliers, two warehouses, ten SKUs and 14 days of usage
-- ============================================================
insert into public.suppliers (name, contact_name, email, phone)
select v.name, v.contact_name, v.email, v.phone
from (values
  ('Paper Supply Co.', 'Jan Levinson', 'orders@papersupply.example', '+15550100100'),
  ('Office Essentials Inc.', 'David Wallace', 'sales@officeessentials.example', '+15550100200')
) as v(name, contact_name, email, phone)
where not exists (select 1 from public.suppliers s where s.name = v.name);

insert into public.inventory_items
  (name, sku, quantity, unit, reorder_level, warehouse, lead_time_days, pack_size, supplier_id)
select v.name, v.sku, v.quantity, v.unit, v.reorder_level, v.warehouse, v.lead_time_days, v.pack_size, s.id
from (values
  ('A4 Copy Paper 80gsm', 'DT-A4-80-SCR', 42, 'Reams', 40, 'Scranton Warehouse', 4, 10, 'Paper Supply Co.'),
  ('A3 Copy Paper 80gsm', 'DT-A3-80-SCR', 150, 'Reams', 50, 'Scranton Warehouse', 5, 5, 'Paper Supply Co.'),
  ('Cardstock 110lb White', 'DT-CARD-WHT-SCR', 35, 'Packs', 30, 'Scranton Warehouse', 4, 5, 'Paper Supply Co.'),
  ('DL Envelopes', 'DT-ENV-DL-SCR', 480, 'Boxes', 150, 'Scranton Warehouse', 3, 50, 'Paper Supply Co.'),
  ('Black Toner Cartridge', 'DT-TONER-BLK-SCR', 6, 'Units', 5, 'Scranton Warehouse', 5, 2, 'Office Essentials Inc.'),
  ('Heavy Duty Stapler', 'DT-STAPLER-HD-SCR', 40, 'Units', 5, 'Scranton Warehouse', 2, 5, 'Office Essentials Inc.'),
  ('A4 Copy Paper 80gsm', 'DT-A4-80-NYC', 18, 'Reams', 30, 'New York Warehouse', 3, 10, 'Paper Supply Co.'),
  ('Cardstock 110lb White', 'DT-CARD-WHT-NYC', 60, 'Packs', 20, 'New York Warehouse', 4, 5, 'Paper Supply Co.'),
  ('DL Envelopes', 'DT-ENV-DL-NYC', 29, 'Boxes', 20, 'New York Warehouse', 3, 25, 'Paper Supply Co.'),
  ('Black Toner Cartridge', 'DT-TONER-BLK-NYC', 20, 'Units', 8, 'New York Warehouse', 5, 2, 'Office Essentials Inc.'),
  ('Sticky Notes 3x3', 'DT-STICKY-3X3-NYC', 0, 'Packs', 10, 'New York Warehouse', 2, 12, 'Office Essentials Inc.')
) as v(name, sku, quantity, unit, reorder_level, warehouse, lead_time_days, pack_size, supplier_name)
left join public.suppliers s on s.name = v.supplier_name
where not exists (select 1 from public.inventory_items i where i.sku = v.sku);

-- Deterministic 14-day usage history with +-20% day-to-day variation.
insert into public.inventory_usage (item_id, usage_date, quantity_used)
select
  i.id,
  d::date,
  greatest(
    0,
    round(v.base_demand * (1 + ((((current_date - d::date)::int * 2 + v.demand_offset) % 5) - 2) * 0.10))
  )::int
from (values
  ('DT-A4-80-SCR', 22, 0),
  ('DT-A3-80-SCR', 12, 1),
  ('DT-CARD-WHT-SCR', 8, 2),
  ('DT-ENV-DL-SCR', 70, 3),
  ('DT-TONER-BLK-SCR', 3, 4),
  ('DT-STAPLER-HD-SCR', 2, 1),
  ('DT-A4-80-NYC', 15, 2),
  ('DT-CARD-WHT-NYC', 7, 3),
  ('DT-ENV-DL-NYC', 9, 4),
  ('DT-TONER-BLK-NYC', 2, 0),
  ('DT-STICKY-3X3-NYC', 4, 1)
) as v(sku, base_demand, demand_offset)
join public.inventory_items i on i.sku = v.sku
cross join generate_series(current_date - 13, current_date, interval '1 day') as d
on conflict (item_id, usage_date) do nothing;
