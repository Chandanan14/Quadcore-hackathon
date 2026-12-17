-- DunderTrack AI - full hackathon demo dataset (Checkpoint 1 + Checkpoint 2)
-- Run in the Supabase SQL Editor after migrations 0001-0004.
-- Safe to re-run: every insert checks for existing demo records and creates no duplicates.
--
-- What this script adds:
--   * 1 extra supplier (Keystone Packaging LLC) and 4 extra inventory items with distinct demand patterns
--   * 14 days of usage history for the 3 new items that have demand (the 4th uses the manual reorder fallback)
--   * 12 demo shipments (tracking numbers DT-DE000001 .. DT-DE000012) covering every DB status
--     plus a delayed/exception shipment, with backdated timeline events, GPS points and proof of delivery
--
-- What this script never changes:
--   * existing shipments (including DT-4C89E0B2 and DT-F6994BE0), existing inventory items, existing usage rows
--   * auth users, passwords, profile roles, RLS policies, grants, triggers or functions
--
-- Notes:
--   * The shipment_status enum has no "delayed" or "exception" value. Those states come from the app's
--     delay-risk rules and timeline notes. DT-DE000008 is in_transit with a stale GPS fix and an overdue
--     promised time, so the app shows it as Delayed and in the Activity & Exceptions feed.
--   * Only one real driver test account exists. All driver-assigned demo shipments use that account.
--   * Demo rows are labelled: tracking numbers start with DT-DE, notes and event notes start with [DEMO].
--   * Proof of delivery is created ONLY for shipments whose status is delivered.

-- Resolve the existing Checkpoint 1 test accounts. No auth rows are created or changed.
drop table if exists pg_temp._demo_ids;
create temp table _demo_ids as
select
  (select id from auth.users where email = 'dundertrack.e2e.dispatcher.1797498491828@gmail.com' limit 1) as admin_id,
  (select id from auth.users where email = 'dundertrack.e2e.driver.1797498491828@gmail.com' limit 1) as driver_id,
  (select id from auth.users where email = 'dundertrack.e2e.customer.1797498491828@gmail.com' limit 1) as customer_id,
  (select id from auth.users where email = 'dundertrack.e2e.outsider.1797498491828@gmail.com' limit 1) as customer2_id;

do $$
declare
  v record;
begin
  select * into v from pg_temp._demo_ids;
  if v.admin_id is null or v.driver_id is null or v.customer_id is null or v.customer2_id is null then
    raise exception 'Demo seed stopped: one or more Checkpoint 1 test accounts were not found in auth.users.';
  end if;
end $$;

-- ============================================================
-- Checkpoint 2 extras: one supplier + four SKUs with different demand patterns
-- ============================================================
insert into public.suppliers (name, contact_name, email, phone, created_by)
select 'Keystone Packaging LLC', 'Holly Flax', 'orders@keystonepackaging.example', '+15550100300', d.admin_id
from pg_temp._demo_ids d
where not exists (select 1 from public.suppliers s where s.name = 'Keystone Packaging LLC');

insert into public.inventory_items
  (name, sku, quantity, unit, reorder_level, warehouse, lead_time_days, pack_size, supplier_id, created_by)
select v.name, v.sku, v.quantity, v.unit, v.reorder_level, v.warehouse, v.lead_time_days, v.pack_size, s.id, d.admin_id
from (values
  -- steady, high-volume demand -> healthy, long 7-day lead time
  ('Shipping Labels 2x1', 'DT-LABEL-2X1-SCR', 900, 'Rolls', 150, 'Scranton Warehouse', 7, 25, 'Keystone Packaging LLC'),
  -- spiky demand (high every third day) -> critical before the long 10-day lead time
  ('Blue Ballpoint Pens', 'DT-PEN-BLUE-NYC', 120, 'Boxes', 20, 'New York Warehouse', 10, 12, 'Office Essentials Inc.'),
  -- slowly declining demand -> healthy, short 1-day lead time
  ('1-Inch Ring Binders', 'DT-BINDER-1IN-NYC', 95, 'Units', 25, 'New York Warehouse', 1, 10, 'Paper Supply Co.'),
  -- no usage history -> manual reorder-level fallback
  ('Archive Storage Boxes', 'DT-ARCHBOX-SCR', 30, 'Boxes', 15, 'Scranton Warehouse', 7, 5, 'Keystone Packaging LLC')
) as v(name, sku, quantity, unit, reorder_level, warehouse, lead_time_days, pack_size, supplier_name)
cross join pg_temp._demo_ids d
left join public.suppliers s on s.name = v.supplier_name
where not exists (select 1 from public.inventory_items i where i.sku = v.sku);

-- 14 days of daily usage for the three demand-pattern items.
-- Insert only when the item has no usage rows, so reruns never change the series.
insert into public.inventory_usage (item_id, usage_date, quantity_used, created_by)
select
  i.id,
  g.day::date,
  case v.pattern
    when 'steady' then greatest(0, round(v.base * (1 + ((((current_date - g.day::date)::int * 2 + v.demand_offset) % 5) - 2) * 0.10)))::int
    when 'spiky' then case when mod((current_date - g.day::date)::int, 3) = 0 then v.base else v.demand_offset end
    when 'declining' then greatest(0, v.base - (current_date - g.day::date)::int)
  end,
  ids.admin_id
from (values
  ('DT-LABEL-2X1-SCR', 'steady', 60, 0),
  ('DT-PEN-BLUE-NYC', 'spiky', 30, 4),
  ('DT-BINDER-1IN-NYC', 'declining', 24, 0)
) as v(sku, pattern, base, demand_offset)
join public.inventory_items i on i.sku = v.sku
cross join lateral generate_series(current_date - 13, current_date, interval '1 day') as g(day)
cross join pg_temp._demo_ids ids
where not exists (select 1 from public.inventory_usage u where u.item_id = i.id);

-- ============================================================
-- Checkpoint 1 demo shipments
-- ============================================================
insert into public.shipments (
  tracking_number, customer_id, driver_id, client_name, contact_name, contact_phone,
  delivery_address, delivery_window,
  origin_name, origin_lat, origin_lng, destination_name, destination_lat, destination_lng,
  manifest_items, vehicle_code, status, current_lat, current_lng, last_location_at,
  estimated_delivery_at, notes, route, created_by, created_at, updated_at
)
select
  v.tracking_number, v.customer_id, v.driver_id, v.client_name, v.contact_name, v.contact_phone,
  v.delivery_address, v.delivery_window,
  v.origin_name, v.origin_lat, v.origin_lng, v.destination_name, v.destination_lat, v.destination_lng,
  v.manifest_items::jsonb, v.vehicle_code, v.status::public.shipment_status,
  v.current_lat, v.current_lng, v.last_location_at,
  v.estimated_delivery_at, v.notes, v.route::jsonb, d.admin_id, v.created_at, v.updated_at
from (values
  -- 1. Newly created, unassigned
  ('DT-DE000001', (select customer_id from pg_temp._demo_ids), null::uuid,
   'Dunder Mifflin Scranton Branch', 'Michael Scott', '+15550101001',
   '1725 Slough Ave, Scranton, PA 18503', '9:00 AM - 1:00 PM',
   'Scranton Warehouse', 41.4080, -75.6624, 'New York, NY', 40.7128, -74.0060,
   '[{"name":"A4 Copy Paper 80gsm","qty":40,"unit":"Reams"},{"name":"Cardstock 110lb White","qty":10,"unit":"Packs"}]',
   null, 'created', null, null, null,
   now() + interval '1 day', '[DEMO] New order waiting for dispatch.', '[[41.408,-75.6624],[40.7128,-74.006]]',
   now() - interval '45 minutes', now() - interval '45 minutes'),

  -- 2. Newly created, unassigned, second customer and destination
  ('DT-DE000002', (select customer2_id from pg_temp._demo_ids), null::uuid,
   'Vance Refrigeration', 'Bob Vance', '+15550101002',
   '4100 Liberty Ave, Philadelphia, PA 19104', '1:00 PM - 5:00 PM',
   'Scranton Warehouse', 41.4080, -75.6624, 'Philadelphia, PA', 39.9526, -75.1652,
   '[{"name":"DL Envelopes","qty":20,"unit":"Boxes"},{"name":"Shipping Labels 2x1","qty":25,"unit":"Rolls"}]',
   null, 'created', null, null, null,
   now() + interval '2 days', '[DEMO] New order waiting for dispatch.', '[[41.408,-75.6624],[40.75,-75.45],[39.9526,-75.1652]]',
   now() - interval '20 minutes', now() - interval '20 minutes'),

  -- 3. Assigned, no GPS yet
  ('DT-DE000003', (select customer_id from pg_temp._demo_ids), (select driver_id from pg_temp._demo_ids),
   'Dunder Mifflin Scranton Branch', 'Dwight Schrute', '+15550101003',
   '1 Riverfront Plaza, Newark, NJ 07102', '10:00 AM - 2:00 PM',
   'Scranton Warehouse', 41.4080, -75.6624, 'Newark, NJ', 40.7357, -74.1724,
   '[{"name":"Black Toner Cartridge","qty":6,"unit":"Units"},{"name":"A4 Copy Paper 80gsm","qty":30,"unit":"Reams"}]',
   'DT-VAN-02', 'assigned', null, null, null,
   now() + interval '5 hours', '[DEMO] Driver assigned, pickup not started.', '[[41.408,-75.6624],[40.7357,-74.1724]]',
   now() - interval '120 minutes', now() - interval '100 minutes'),

  -- 4. Assigned, no GPS yet, second customer
  ('DT-DE000004', (select customer2_id from pg_temp._demo_ids), (select driver_id from pg_temp._demo_ids),
   'Vance Refrigeration', 'Phyllis Vance', '+15550101004',
   '100 State St, Albany, NY 12207', '2:00 PM - 6:00 PM',
   'Scranton Warehouse', 41.4080, -75.6624, 'Albany, NY', 42.6526, -73.7562,
   '[{"name":"1-Inch Ring Binders","qty":40,"unit":"Units"},{"name":"DL Envelopes","qty":15,"unit":"Boxes"}]',
   'DT-VAN-03', 'assigned', null, null, null,
   now() + interval '1 day', '[DEMO] Driver assigned, pickup scheduled for tomorrow morning.', '[[41.408,-75.6624],[42.6526,-73.7562]]',
   now() - interval '180 minutes', now() - interval '150 minutes'),

  -- 5. Picked up, recent GPS near origin
  ('DT-DE000005', (select customer_id from pg_temp._demo_ids), (select driver_id from pg_temp._demo_ids),
   'Dunder Mifflin Scranton Branch', 'Jim Halpert', '+15550101005',
   '350 5th Ave, New York, NY 10118', '11:00 AM - 3:00 PM',
   'Scranton Warehouse', 41.4080, -75.6624, 'New York, NY', 40.7128, -74.0060,
   '[{"name":"A3 Copy Paper 80gsm","qty":25,"unit":"Reams"},{"name":"Archive Storage Boxes","qty":4,"unit":"Boxes"}]',
   'DT-VAN-01', 'picked_up', 41.4105, -75.6580, now() - interval '3 minutes',
   now() + interval '6 hours', '[DEMO] Picked up from Scranton Warehouse. Departing shortly.', '[[41.408,-75.6624],[40.7128,-74.006]]',
   now() - interval '300 minutes', now() - interval '3 minutes'),

  -- 6. In transit, healthy, recent GPS, multiple points
  ('DT-DE000006', (select customer_id from pg_temp._demo_ids), (select driver_id from pg_temp._demo_ids),
   'Dunder Mifflin Scranton Branch', 'Pam Beesly', '+15550101006',
   '250 Park Ave, New York, NY 10177', '12:00 PM - 4:00 PM',
   'Scranton Warehouse', 41.4080, -75.6624, 'New York, NY', 40.7128, -74.0060,
   '[{"name":"A4 Copy Paper 80gsm","qty":50,"unit":"Reams"},{"name":"Cardstock 110lb White","qty":15,"unit":"Packs"},{"name":"DL Envelopes","qty":10,"unit":"Boxes"}]',
   'DT-VAN-01', 'in_transit', 40.735, -74.06, now() - interval '4 minutes',
   now() + interval '2 hours', '[DEMO] In transit to New York, on schedule.', '[[41.408,-75.6624],[41.18,-74.95],[40.735,-74.06],[40.7128,-74.006]]',
   now() - interval '300 minutes', now() - interval '4 minutes'),

  -- 7. In transit, healthy, different route and customer
  ('DT-DE000007', (select customer2_id from pg_temp._demo_ids), (select driver_id from pg_temp._demo_ids),
   'Vance Refrigeration', 'Stanley Hudson', '+15550101007',
   '1601 Market St, Philadelphia, PA 19103', '3:00 PM - 7:00 PM',
   'Scranton Warehouse', 41.4080, -75.6624, 'Philadelphia, PA', 39.9526, -75.1652,
   '[{"name":"A4 Copy Paper 80gsm","qty":35,"unit":"Reams"},{"name":"Black Toner Cartridge","qty":4,"unit":"Units"}]',
   'DT-VAN-04', 'in_transit', 40.10, -75.22, now() - interval '5 minutes',
   now() + interval '2 hours 30 minutes', '[DEMO] In transit to Philadelphia, on schedule.', '[[41.408,-75.6624],[40.75,-75.45],[40.10,-75.22],[39.9526,-75.1652]]',
   now() - interval '360 minutes', now() - interval '5 minutes'),

  -- 8. Delayed / exception scenario: in_transit with stale GPS and overdue promised time
  ('DT-DE000008', (select customer_id from pg_temp._demo_ids), (select driver_id from pg_temp._demo_ids),
   'Dunder Mifflin Scranton Branch', 'Andy Bernard', '+15550101008',
   '200 Berkeley St, Boston, MA 02116', '4:00 PM - 8:00 PM',
   'Scranton Warehouse', 41.4080, -75.6624, 'Boston, MA', 42.3601, -71.0589,
   '[{"name":"Black Toner Cartridge","qty":8,"unit":"Units"},{"name":"A4 Copy Paper 80gsm","qty":20,"unit":"Reams"}]',
   'DT-TRK-07', 'in_transit', 41.85, -73.95, now() - interval '75 minutes',
   now() - interval '90 minutes', '[DEMO] Exception: vehicle stopped in traffic near Danbury, CT. Customer notified of delay.', '[[41.408,-75.6624],[41.55,-75.30],[41.85,-73.95],[42.3601,-71.0589]]',
   now() - interval '480 minutes', now() - interval '60 minutes'),

  -- 9. Delivered with proof of delivery, GPS trail, recent delivery
  ('DT-DE000009', (select customer_id from pg_temp._demo_ids), (select driver_id from pg_temp._demo_ids),
   'Dunder Mifflin Scranton Branch', 'Michael Scott', '+15550101009',
   '350 5th Ave, New York, NY 10118', '9:00 AM - 1:00 PM',
   'Scranton Warehouse', 41.4080, -75.6624, 'New York, NY', 40.7128, -74.0060,
   '[{"name":"A4 Copy Paper 80gsm","qty":60,"unit":"Reams"},{"name":"DL Envelopes","qty":20,"unit":"Boxes"}]',
   'DT-VAN-01', 'delivered', 40.7128, -74.0060, now() - interval '240 minutes',
   now() - interval '270 minutes', '[DEMO] Delivered on time. Proof of delivery collected.', '[[41.408,-75.6624],[41.30,-75.35],[41.05,-74.75],[40.76,-74.15],[40.7128,-74.006]]',
   now() - interval '720 minutes', now() - interval '240 minutes'),

  -- 10. Delivered with proof of delivery, second customer and destination
  ('DT-DE000010', (select customer2_id from pg_temp._demo_ids), (select driver_id from pg_temp._demo_ids),
   'Vance Refrigeration', 'Pam Beesly', '+15550101010',
   '1601 Market St, Philadelphia, PA 19103', '1:00 PM - 5:00 PM',
   'Scranton Warehouse', 41.4080, -75.6624, 'Philadelphia, PA', 39.9526, -75.1652,
   '[{"name":"Cardstock 110lb White","qty":12,"unit":"Packs"},{"name":"1-Inch Ring Binders","qty":30,"unit":"Units"}]',
   'DT-VAN-04', 'delivered', 39.9526, -75.1652, now() - interval '330 minutes',
   now() - interval '360 minutes', '[DEMO] Delivered on time. Proof of delivery collected.', '[[41.408,-75.6624],[40.75,-75.45],[40.15,-75.24],[39.9526,-75.1652]]',
   now() - interval '900 minutes', now() - interval '330 minutes'),

  -- 11. Older delivered shipment from the New York warehouse to Boston
  ('DT-DE000011', (select customer_id from pg_temp._demo_ids), (select driver_id from pg_temp._demo_ids),
   'Dunder Mifflin Scranton Branch', 'Jim Halpert', '+15550101011',
   '200 Berkeley St, Boston, MA 02116', '10:00 AM - 2:00 PM',
   'New York Warehouse', 40.7505, -73.9934, 'Boston, MA', 42.3601, -71.0589,
   '[{"name":"Black Toner Cartridge","qty":10,"unit":"Units"},{"name":"Shipping Labels 2x1","qty":15,"unit":"Rolls"}]',
   'DT-TRK-05', 'delivered', 42.3601, -71.0589, now() - interval '2880 minutes',
   now() - interval '2940 minutes', '[DEMO] Delivered on time from New York Warehouse. Proof of delivery collected.', '[[40.7505,-73.9934],[41.5,-72.8],[42.3601,-71.0589]]',
   now() - interval '3000 minutes', now() - interval '2880 minutes'),

  -- 12. Cancelled before pickup (no proof of delivery)
  ('DT-DE000012', (select customer2_id from pg_temp._demo_ids), (select driver_id from pg_temp._demo_ids),
   'Vance Refrigeration', 'Kevin Malone', '+15550101012',
   '100 State St, Albany, NY 12207', '2:00 PM - 6:00 PM',
   'Scranton Warehouse', 41.4080, -75.6624, 'Albany, NY', 42.6526, -73.7562,
   '[{"name":"DL Envelopes","qty":10,"unit":"Boxes"}]',
   null, 'cancelled', null, null, null,
   null, '[DEMO] Cancelled at customer request before pickup.', '[[41.408,-75.6624],[42.6526,-73.7562]]',
   now() - interval '4320 minutes', now() - interval '4200 minutes')
) as v(
  tracking_number, customer_id, driver_id, client_name, contact_name, contact_phone,
  delivery_address, delivery_window,
  origin_name, origin_lat, origin_lng, destination_name, destination_lat, destination_lng,
  manifest_items, vehicle_code, status, current_lat, current_lng, last_location_at,
  estimated_delivery_at, notes, route, created_at, updated_at
)
cross join pg_temp._demo_ids d
on conflict (tracking_number) do nothing;

-- ============================================================
-- Timeline events (backdated). The insert trigger logs a "Shipment created"
-- event at run time; remove it for new demo shipments only, then add the
-- full historical timeline.
-- ============================================================
delete from public.shipment_events e
using public.shipments s
where e.shipment_id = s.id
  and s.tracking_number like 'DT-DE%'
  and e.note = 'Shipment created'
  and not exists (
    select 1 from public.shipment_events x
    where x.shipment_id = s.id and x.note like '[DEMO]%'
  );

insert into public.shipment_events (shipment_id, status, note, lat, lng, created_by, created_at)
select
  s.id,
  v.status::public.shipment_status,
  v.note,
  v.lat,
  v.lng,
  case v.actor when 'admin' then d.admin_id when 'driver' then d.driver_id else null end,
  now() - make_interval(mins => v.mins_ago)
from (values
  -- DT-DE000001: created only
  ('DT-DE000001', 'created', '[DEMO] Shipment created - demo order awaiting dispatch', null::double precision, null::double precision, 45, 'admin'),
  -- DT-DE000002: created only
  ('DT-DE000002', 'created', '[DEMO] Shipment created - demo order awaiting dispatch', null::double precision, null::double precision, 20, 'admin'),
  -- DT-DE000003: created -> assigned
  ('DT-DE000003', 'created', '[DEMO] Shipment created', null::double precision, null::double precision, 120, 'admin'),
  ('DT-DE000003', 'assigned', '[DEMO] Driver assigned - pickup scheduled', null::double precision, null::double precision, 100, 'admin'),
  -- DT-DE000004: created -> assigned
  ('DT-DE000004', 'created', '[DEMO] Shipment created', null::double precision, null::double precision, 180, 'admin'),
  ('DT-DE000004', 'assigned', '[DEMO] Driver assigned - pickup scheduled for tomorrow morning', null::double precision, null::double precision, 150, 'admin'),
  -- DT-DE000005: created -> assigned -> picked_up
  ('DT-DE000005', 'created', '[DEMO] Shipment created', null::double precision, null::double precision, 300, 'admin'),
  ('DT-DE000005', 'assigned', '[DEMO] Driver assigned', null::double precision, null::double precision, 285, 'admin'),
  ('DT-DE000005', 'picked_up', '[DEMO] Picked up at Scranton Warehouse', 41.4083, -75.6628, 18, 'driver'),
  -- DT-DE000006: created -> assigned -> picked_up -> in_transit
  ('DT-DE000006', 'created', '[DEMO] Shipment created', null::double precision, null::double precision, 300, 'admin'),
  ('DT-DE000006', 'assigned', '[DEMO] Driver assigned', null::double precision, null::double precision, 290, 'admin'),
  ('DT-DE000006', 'picked_up', '[DEMO] Picked up at Scranton Warehouse', 41.4080, -75.6624, 270, 'driver'),
  ('DT-DE000006', 'in_transit', '[DEMO] In transit - departed Scranton Warehouse', 41.4080, -75.6624, 255, 'driver'),
  -- DT-DE000007: created -> assigned -> picked_up -> in_transit
  ('DT-DE000007', 'created', '[DEMO] Shipment created', null::double precision, null::double precision, 360, 'admin'),
  ('DT-DE000007', 'assigned', '[DEMO] Driver assigned', null::double precision, null::double precision, 350, 'admin'),
  ('DT-DE000007', 'picked_up', '[DEMO] Picked up at Scranton Warehouse', 41.4080, -75.6624, 330, 'driver'),
  ('DT-DE000007', 'in_transit', '[DEMO] In transit - departed Scranton Warehouse', 41.4080, -75.6624, 315, 'driver'),
  -- DT-DE000008: in transit with exception note
  ('DT-DE000008', 'created', '[DEMO] Shipment created', null::double precision, null::double precision, 480, 'admin'),
  ('DT-DE000008', 'assigned', '[DEMO] Driver assigned', null::double precision, null::double precision, 470, 'admin'),
  ('DT-DE000008', 'picked_up', '[DEMO] Picked up at Scranton Warehouse', 41.4080, -75.6624, 450, 'driver'),
  ('DT-DE000008', 'in_transit', '[DEMO] In transit - departed Scranton Warehouse', 41.4080, -75.6624, 435, 'driver'),
  ('DT-DE000008', 'in_transit', '[DEMO] Exception reported: vehicle stopped in traffic near Danbury, CT. Customer notified of delay.', 41.85, -73.95, 60, 'driver'),
  -- DT-DE000009: delivered
  ('DT-DE000009', 'created', '[DEMO] Shipment created', null::double precision, null::double precision, 720, 'admin'),
  ('DT-DE000009', 'assigned', '[DEMO] Driver assigned', null::double precision, null::double precision, 710, 'admin'),
  ('DT-DE000009', 'picked_up', '[DEMO] Picked up at Scranton Warehouse', 41.4080, -75.6624, 690, 'driver'),
  ('DT-DE000009', 'in_transit', '[DEMO] In transit - departed Scranton Warehouse', 41.4080, -75.6624, 675, 'driver'),
  ('DT-DE000009', 'delivered', '[DEMO] Delivered to Michael Scott - signature collected', 40.7128, -74.0060, 240, 'driver'),
  -- DT-DE000010: delivered
  ('DT-DE000010', 'created', '[DEMO] Shipment created', null::double precision, null::double precision, 900, 'admin'),
  ('DT-DE000010', 'assigned', '[DEMO] Driver assigned', null::double precision, null::double precision, 890, 'admin'),
  ('DT-DE000010', 'picked_up', '[DEMO] Picked up at Scranton Warehouse', 41.4080, -75.6624, 870, 'driver'),
  ('DT-DE000010', 'in_transit', '[DEMO] In transit - departed Scranton Warehouse', 41.4080, -75.6624, 855, 'driver'),
  ('DT-DE000010', 'delivered', '[DEMO] Delivered to Pam Beesly - signature collected', 39.9526, -75.1652, 330, 'driver'),
  -- DT-DE000011: delivered from New York Warehouse
  ('DT-DE000011', 'created', '[DEMO] Shipment created', null::double precision, null::double precision, 3000, 'admin'),
  ('DT-DE000011', 'assigned', '[DEMO] Driver assigned', null::double precision, null::double precision, 2990, 'admin'),
  ('DT-DE000011', 'picked_up', '[DEMO] Picked up at New York Warehouse', 40.7505, -73.9934, 2970, 'driver'),
  ('DT-DE000011', 'in_transit', '[DEMO] In transit - departed New York Warehouse', 40.7505, -73.9934, 2955, 'driver'),
  ('DT-DE000011', 'delivered', '[DEMO] Delivered to Jim Halpert - signature collected', 42.3601, -71.0589, 2880, 'driver'),
  -- DT-DE000012: cancelled
  ('DT-DE000012', 'created', '[DEMO] Shipment created', null::double precision, null::double precision, 4320, 'admin'),
  ('DT-DE000012', 'assigned', '[DEMO] Driver assigned', null::double precision, null::double precision, 4300, 'admin'),
  ('DT-DE000012', 'cancelled', '[DEMO] Cancelled at customer request before pickup', null::double precision, null::double precision, 4200, 'admin')
) as v(tracking_number, status, note, lat, lng, mins_ago, actor)
join public.shipments s on s.tracking_number = v.tracking_number
cross join pg_temp._demo_ids d
where not exists (
  select 1 from public.shipment_events e where e.shipment_id = s.id and e.note = v.note
);

-- ============================================================
-- GPS telemetry points. Insert only for demo shipments that have no rows yet.
-- ============================================================
insert into public.locations (shipment_id, driver_id, lat, lng, accuracy_m, speed_kmh, heading, recorded_at)
select
  s.id, d.driver_id, v.lat, v.lng, v.accuracy_m, v.speed_kmh, v.heading,
  now() - make_interval(mins => v.mins_ago)
from (values
  -- DT-DE000005: picked up, near Scranton
  ('DT-DE000005', 18, 41.4083, -75.6628, 8, 0, 45),
  ('DT-DE000005', 3, 41.4105, -75.6580, 7, 12, 40),
  -- DT-DE000006: Scranton -> New York, healthy in transit
  ('DT-DE000006', 270, 41.4080, -75.6624, 10, 0, 0),
  ('DT-DE000006', 230, 41.35, -75.45, 12, 62, 120),
  ('DT-DE000006', 175, 41.18, -74.95, 15, 58, 115),
  ('DT-DE000006', 110, 40.95, -74.55, 14, 65, 125),
  ('DT-DE000006', 45, 40.80, -74.25, 10, 60, 120),
  ('DT-DE000006', 4, 40.735, -74.06, 8, 32, 110),
  -- DT-DE000007: Scranton -> Philadelphia, healthy in transit
  ('DT-DE000007', 330, 41.4080, -75.6624, 9, 0, 0),
  ('DT-DE000007', 260, 41.15, -75.55, 12, 55, 160),
  ('DT-DE000007', 190, 40.75, -75.45, 14, 60, 150),
  ('DT-DE000007', 120, 40.35, -75.32, 11, 62, 155),
  ('DT-DE000007', 5, 40.10, -75.22, 8, 38, 150),
  -- DT-DE000008: Scranton -> Boston, stalled (last fix 75 minutes ago)
  ('DT-DE000008', 450, 41.4080, -75.6624, 9, 0, 0),
  ('DT-DE000008', 350, 41.55, -75.30, 12, 48, 55),
  ('DT-DE000008', 240, 41.72, -74.75, 15, 52, 60),
  ('DT-DE000008', 150, 41.80, -74.30, 13, 50, 65),
  ('DT-DE000008', 75, 41.85, -73.95, 9, 0, 70),
  -- DT-DE000009: delivered to New York
  ('DT-DE000009', 690, 41.4080, -75.6624, 9, 0, 0),
  ('DT-DE000009', 600, 41.30, -75.35, 12, 58, 120),
  ('DT-DE000009', 520, 41.05, -74.75, 14, 62, 118),
  ('DT-DE000009', 430, 40.86, -74.40, 11, 60, 125),
  ('DT-DE000009', 330, 40.76, -74.15, 9, 45, 115),
  ('DT-DE000009', 240, 40.7128, -74.0060, 6, 0, 0),
  -- DT-DE000010: delivered to Philadelphia
  ('DT-DE000010', 870, 41.4080, -75.6624, 9, 0, 0),
  ('DT-DE000010', 760, 41.20, -75.58, 12, 56, 160),
  ('DT-DE000010', 640, 40.85, -75.48, 14, 58, 155),
  ('DT-DE000010', 520, 40.45, -75.35, 12, 60, 150),
  ('DT-DE000010', 420, 40.15, -75.24, 10, 42, 148),
  ('DT-DE000010', 330, 39.9526, -75.1652, 6, 0, 0),
  -- DT-DE000011: delivered from New York Warehouse to Boston
  ('DT-DE000011', 2970, 40.7505, -73.9934, 8, 0, 0),
  ('DT-DE000011', 2950, 41.10, -73.40, 12, 68, 45),
  ('DT-DE000011', 2935, 41.50, -72.80, 14, 70, 50),
  ('DT-DE000011', 2918, 41.90, -72.20, 12, 72, 55),
  ('DT-DE000011', 2898, 42.15, -71.65, 10, 65, 60),
  ('DT-DE000011', 2880, 42.3601, -71.0589, 6, 0, 0)
) as v(tracking_number, mins_ago, lat, lng, accuracy_m, speed_kmh, heading)
join public.shipments s on s.tracking_number = v.tracking_number
cross join pg_temp._demo_ids d
where not exists (select 1 from public.locations l where l.shipment_id = s.id);

-- ============================================================
-- Proof of delivery: delivered demo shipments only
-- ============================================================
insert into public.proof_of_delivery
  (shipment_id, received_by, signature_text, photo_data, notes, delivered_at, created_by)
select
  s.id, v.received_by, v.signature_text, null, v.notes,
  now() - make_interval(mins => v.mins_ago), d.driver_id
from (values
  ('DT-DE000009', 'Michael Scott', 'M. Scott', '[DEMO] Signed at reception. Cartons inspected and accepted.', 240),
  ('DT-DE000010', 'Pam Beesly', 'P. Beesly', '[DEMO] Signed at front desk. Delivery complete.', 330),
  ('DT-DE000011', 'Jim Halpert', 'J. Halpert', '[DEMO] Signed at loading dock. Delivery complete.', 2880)
) as v(tracking_number, received_by, signature_text, notes, mins_ago)
join public.shipments s on s.tracking_number = v.tracking_number and s.status = 'delivered'
cross join pg_temp._demo_ids d
on conflict (shipment_id) do nothing;

drop table if exists pg_temp._demo_ids;

-- Summary of live counts after the seed.
select 'profiles' as table_name, count(*) as row_count from public.profiles
union all select 'suppliers', count(*) from public.suppliers
union all select 'inventory_items', count(*) from public.inventory_items
union all select 'inventory_usage', count(*) from public.inventory_usage
union all select 'shipments', count(*) from public.shipments
union all select 'shipment_events', count(*) from public.shipment_events
union all select 'locations', count(*) from public.locations
union all select 'proof_of_delivery', count(*) from public.proof_of_delivery
order by table_name;
