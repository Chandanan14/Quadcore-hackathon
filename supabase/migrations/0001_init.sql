-- DunderTrack AI - initial schema, functions, triggers and Row Level Security
-- Apply in the Supabase SQL Editor or with `supabase db push`.

-- ============================================================
-- Types
-- ============================================================
do $$ begin
  create type public.user_role as enum ('customer', 'driver', 'dispatcher', 'admin');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.shipment_status as enum ('created', 'assigned', 'picked_up', 'in_transit', 'delivered', 'cancelled');
exception when duplicate_object then null; end $$;

-- ============================================================
-- Helper functions (defined before tables/policies that use them)
-- ============================================================
create or replace function public.generate_tracking_number()
returns text
language sql
volatile
as $$
  select 'DT-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
$$;

-- ============================================================
-- Tables
-- ============================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text,
  role public.user_role not null default 'customer',
  created_at timestamptz not null default now()
);

create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contact_name text,
  email text,
  phone text,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sku text not null unique,
  quantity integer not null default 0 check (quantity >= 0),
  unit text not null default 'units',
  reorder_level integer not null default 0 check (reorder_level >= 0),
  supplier_id uuid references public.suppliers(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.shipments (
  id uuid primary key default gen_random_uuid(),
  tracking_number text not null unique default public.generate_tracking_number(),
  customer_id uuid references public.profiles(id) on delete set null,
  driver_id uuid references public.profiles(id) on delete set null,
  -- Recipient / delivery details (shown on dispatcher and customer views)
  client_name text not null default '',
  contact_name text,
  contact_phone text,
  delivery_address text,
  delivery_window text,
  -- Route
  origin_name text not null,
  origin_lat double precision not null check (origin_lat between -90 and 90),
  origin_lng double precision not null check (origin_lng between -180 and 180),
  destination_name text not null,
  destination_lat double precision not null check (destination_lat between -90 and 90),
  destination_lng double precision not null check (destination_lng between -180 and 180),
  -- Cargo manifest: [{"name": "...", "qty": 100, "unit": "Reams"}]
  manifest_items jsonb not null default '[]'::jsonb check (jsonb_typeof(manifest_items) = 'array'),
  vehicle_code text,
  status public.shipment_status not null default 'created',
  current_lat double precision check (current_lat between -90 and 90),
  current_lng double precision check (current_lng between -180 and 180),
  last_location_at timestamptz,
  estimated_delivery_at timestamptz,
  notes text,
  route jsonb, -- optional list of [lat, lng] waypoints
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists shipments_status_idx on public.shipments (status);
create index if not exists shipments_driver_idx on public.shipments (driver_id);
create index if not exists shipments_customer_idx on public.shipments (customer_id);

create table if not exists public.shipment_events (
  id bigint generated always as identity primary key,
  shipment_id uuid not null references public.shipments(id) on delete cascade,
  status public.shipment_status,
  note text,
  lat double precision,
  lng double precision,
  created_by uuid references public.profiles(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

create index if not exists shipment_events_shipment_idx on public.shipment_events (shipment_id, created_at desc);

create table if not exists public.locations (
  id bigint generated always as identity primary key,
  shipment_id uuid not null references public.shipments(id) on delete cascade,
  driver_id uuid references public.profiles(id) on delete set null,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  accuracy_m double precision,
  speed_kmh double precision,
  heading double precision,
  recorded_at timestamptz not null default now()
);

create index if not exists locations_shipment_time_idx on public.locations (shipment_id, recorded_at desc);

create table if not exists public.proof_of_delivery (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null unique references public.shipments(id) on delete cascade,
  received_by text not null,
  signature_text text,
  photo_data text check (photo_data is null or length(photo_data) < 600000),
  notes text,
  delivered_at timestamptz not null default now(),
  created_by uuid references public.profiles(id) on delete set null default auth.uid()
);

-- ============================================================
-- Role helpers (SECURITY DEFINER to avoid RLS recursion)
-- ============================================================
create or replace function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select role in ('dispatcher', 'admin') from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select role = 'admin' from public.profiles where id = auth.uid()), false);
$$;

-- ============================================================
-- Triggers / trigger functions
-- ============================================================
-- New auth user -> profile. Signup metadata may only pick customer or driver.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role;
begin
  if new.raw_user_meta_data->>'role' = 'driver' then
    v_role := 'driver';
  else
    v_role := 'customer';
  end if;

  insert into public.profiles (id, full_name, phone, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    new.raw_user_meta_data->>'phone',
    v_role
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Block non-staff from changing their own role or profile id.
create or replace function public.prevent_profile_privilege_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.id <> old.id then
    raise exception 'Profile id cannot be changed';
  end if;
  if new.role <> old.role and not public.is_staff() then
    raise exception 'Only dispatchers or admins can change roles';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_prevent_privilege_change on public.profiles;
create trigger profiles_prevent_privilege_change
  before update on public.profiles
  for each row execute function public.prevent_profile_privilege_change();

-- updated_at helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists shipments_set_updated_at on public.shipments;
create trigger shipments_set_updated_at
  before update on public.shipments
  for each row execute function public.set_updated_at();

drop trigger if exists inventory_items_set_updated_at on public.inventory_items;
create trigger inventory_items_set_updated_at
  before update on public.inventory_items
  for each row execute function public.set_updated_at();

-- Log the creation of a shipment.
create or replace function public.log_shipment_created()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.shipment_events (shipment_id, status, note, created_by)
  values (new.id, new.status, 'Shipment created', auth.uid());
  return new;
end;
$$;

drop trigger if exists shipments_log_created on public.shipments;
create trigger shipments_log_created
  after insert on public.shipments
  for each row execute function public.log_shipment_created();

-- ============================================================
-- Row Level Security
-- ============================================================
alter table public.profiles enable row level security;
alter table public.suppliers enable row level security;
alter table public.inventory_items enable row level security;
alter table public.shipments enable row level security;
alter table public.shipment_events enable row level security;
alter table public.locations enable row level security;
alter table public.proof_of_delivery enable row level security;

-- profiles
drop policy if exists "profiles_select_own_or_staff" on public.profiles;
create policy "profiles_select_own_or_staff" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_staff());

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- suppliers
drop policy if exists "suppliers_staff_all" on public.suppliers;
create policy "suppliers_staff_all" on public.suppliers
  for all to authenticated
  using (public.is_staff())
  with check (public.is_staff());

-- inventory_items
drop policy if exists "inventory_staff_all" on public.inventory_items;
create policy "inventory_staff_all" on public.inventory_items
  for all to authenticated
  using (public.is_staff())
  with check (public.is_staff());

-- shipments
drop policy if exists "shipments_select_visible" on public.shipments;
create policy "shipments_select_visible" on public.shipments
  for select to authenticated
  using (public.is_staff() or driver_id = auth.uid() or customer_id = auth.uid());

drop policy if exists "shipments_staff_insert" on public.shipments;
create policy "shipments_staff_insert" on public.shipments
  for insert to authenticated
  with check (public.is_staff());

drop policy if exists "shipments_staff_update" on public.shipments;
create policy "shipments_staff_update" on public.shipments
  for update to authenticated
  using (public.is_staff())
  with check (public.is_staff());

drop policy if exists "shipments_staff_delete" on public.shipments;
create policy "shipments_staff_delete" on public.shipments
  for delete to authenticated
  using (public.is_staff());

-- shipment_events (inserts happen through SECURITY DEFINER functions/triggers)
drop policy if exists "shipment_events_select_visible" on public.shipment_events;
create policy "shipment_events_select_visible" on public.shipment_events
  for select to authenticated
  using (
    public.is_staff()
    or exists (
      select 1 from public.shipments s
      where s.id = shipment_id and (s.driver_id = auth.uid() or s.customer_id = auth.uid())
    )
  );

-- locations (inserts happen through SECURITY DEFINER functions)
drop policy if exists "locations_select_visible" on public.locations;
create policy "locations_select_visible" on public.locations
  for select to authenticated
  using (
    public.is_staff()
    or exists (
      select 1 from public.shipments s
      where s.id = shipment_id and (s.driver_id = auth.uid() or s.customer_id = auth.uid())
    )
  );

-- proof_of_delivery (inserts happen through SECURITY DEFINER functions)
drop policy if exists "proof_select_visible" on public.proof_of_delivery;
create policy "proof_select_visible" on public.proof_of_delivery
  for select to authenticated
  using (
    public.is_staff()
    or exists (
      select 1 from public.shipments s
      where s.id = shipment_id and (s.driver_id = auth.uid() or s.customer_id = auth.uid())
    )
  );

-- ============================================================
-- Business logic RPCs
-- ============================================================

-- Dispatcher/admin assigns a driver.
create or replace function public.assign_shipment(p_shipment_id uuid, p_driver_id uuid)
returns public.shipments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ship public.shipments%rowtype;
begin
  if not public.is_staff() then
    raise exception 'Only dispatchers or admins can assign shipments';
  end if;

  if not exists (select 1 from public.profiles where id = p_driver_id and role = 'driver') then
    raise exception 'Selected user is not a driver';
  end if;

  select * into v_ship from public.shipments where id = p_shipment_id for update;
  if not found then
    raise exception 'Shipment not found';
  end if;
  if v_ship.status in ('delivered', 'cancelled') then
    raise exception 'Shipment is already closed';
  end if;

  update public.shipments
     set driver_id = p_driver_id,
         status = case when status = 'created' then 'assigned'::public.shipment_status else status end
   where id = p_shipment_id
   returning * into v_ship;

  insert into public.shipment_events (shipment_id, status, note, created_by)
  values (p_shipment_id, v_ship.status, 'Driver assigned', auth.uid());

  begin
    perform realtime.send(
      jsonb_build_object('type', 'status', 'tracking_number', v_ship.tracking_number, 'status', v_ship.status),
      'update', 'tracking:' || v_ship.tracking_number, false
    );
  exception when others then null;
  end;

  return v_ship;
end;
$$;

-- Status update. Staff can set any status; the assigned driver can only
-- move to picked_up / in_transit (delivered goes through proof of delivery).
create or replace function public.update_shipment_status(
  p_shipment_id uuid,
  p_status public.shipment_status,
  p_note text default null,
  p_lat double precision default null,
  p_lng double precision default null
)
returns public.shipments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ship public.shipments%rowtype;
  v_staff boolean := public.is_staff();
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select * into v_ship from public.shipments where id = p_shipment_id for update;
  if not found then
    raise exception 'Shipment not found';
  end if;

  if not v_staff then
    if v_ship.driver_id is distinct from auth.uid() then
      raise exception 'You are not assigned to this shipment';
    end if;
    if v_ship.status in ('delivered', 'cancelled') then
      raise exception 'Shipment is already closed';
    end if;
    if p_status not in ('picked_up', 'in_transit') then
      raise exception 'Drivers can only mark picked up or in transit. Use proof of delivery to finish.';
    end if;
    if p_status = 'picked_up' and v_ship.status <> 'assigned' then
      raise exception 'Shipment must be assigned before pickup';
    end if;
    if p_status = 'in_transit' and v_ship.status not in ('picked_up', 'in_transit') then
      raise exception 'Mark the shipment as picked up first';
    end if;
  end if;

  if p_lat is not null and p_lng is not null and (p_lat not between -90 and 90 or p_lng not between -180 and 180) then
    raise exception 'Invalid coordinates';
  end if;

  update public.shipments
     set status = p_status,
         current_lat = coalesce(p_lat, current_lat),
         current_lng = coalesce(p_lng, current_lng),
         last_location_at = case when p_lat is not null and p_lng is not null then now() else last_location_at end
   where id = p_shipment_id
   returning * into v_ship;

  insert into public.shipment_events (shipment_id, status, note, lat, lng, created_by)
  values (p_shipment_id, p_status, nullif(btrim(coalesce(p_note, '')), ''), p_lat, p_lng, auth.uid());

  begin
    perform realtime.send(
      jsonb_build_object('type', 'status', 'tracking_number', v_ship.tracking_number, 'status', v_ship.status),
      'update', 'tracking:' || v_ship.tracking_number, false
    );
  exception when others then null;
  end;

  return v_ship;
end;
$$;

-- Driver (or staff) records a position for a shipment.
create or replace function public.record_location(
  p_shipment_id uuid,
  p_lat double precision,
  p_lng double precision,
  p_accuracy double precision default null,
  p_speed double precision default null,
  p_heading double precision default null
)
returns public.locations
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ship public.shipments%rowtype;
  v_loc public.locations%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'Invalid coordinates';
  end if;

  select * into v_ship from public.shipments where id = p_shipment_id for update;
  if not found then
    raise exception 'Shipment not found';
  end if;
  if not public.is_staff() and v_ship.driver_id is distinct from auth.uid() then
    raise exception 'You are not assigned to this shipment';
  end if;
  if v_ship.status in ('delivered', 'cancelled') then
    raise exception 'Shipment is already closed';
  end if;

  insert into public.locations (shipment_id, driver_id, lat, lng, accuracy_m, speed_kmh, heading)
  values (p_shipment_id, auth.uid(), p_lat, p_lng, p_accuracy, p_speed, p_heading)
  returning * into v_loc;

  update public.shipments
     set current_lat = p_lat,
         current_lng = p_lng,
         last_location_at = now()
   where id = p_shipment_id;

  begin
    perform realtime.send(
      jsonb_build_object(
        'type', 'location',
        'tracking_number', v_ship.tracking_number,
        'shipment_id', p_shipment_id,
        'lat', p_lat,
        'lng', p_lng,
        'accuracy_m', p_accuracy,
        'speed_kmh', p_speed,
        'heading', p_heading,
        'recorded_at', v_loc.recorded_at,
        'status', v_ship.status
      ),
      'update', 'tracking:' || v_ship.tracking_number, false
    );
  exception when others then null;
  end;

  return v_loc;
end;
$$;

-- Proof of delivery. Marks the shipment as delivered.
create or replace function public.submit_proof_of_delivery(
  p_shipment_id uuid,
  p_received_by text,
  p_signature text default null,
  p_photo text default null,
  p_notes text default null
)
returns public.proof_of_delivery
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ship public.shipments%rowtype;
  v_pod public.proof_of_delivery%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if p_received_by is null or length(btrim(p_received_by)) = 0 then
    raise exception 'Receiver name is required';
  end if;
  if p_photo is not null and length(p_photo) >= 600000 then
    raise exception 'Photo is too large';
  end if;

  select * into v_ship from public.shipments where id = p_shipment_id for update;
  if not found then
    raise exception 'Shipment not found';
  end if;
  if not public.is_staff() and v_ship.driver_id is distinct from auth.uid() then
    raise exception 'You are not assigned to this shipment';
  end if;
  if v_ship.status = 'delivered' then
    raise exception 'Shipment is already delivered';
  end if;
  if v_ship.status = 'cancelled' then
    raise exception 'Shipment is cancelled';
  end if;

  insert into public.proof_of_delivery (shipment_id, received_by, signature_text, photo_data, notes, created_by)
  values (p_shipment_id, btrim(p_received_by), p_signature, p_photo, nullif(btrim(coalesce(p_notes, '')), ''), auth.uid())
  on conflict (shipment_id) do update
    set received_by = excluded.received_by,
        signature_text = excluded.signature_text,
        photo_data = excluded.photo_data,
        notes = excluded.notes,
        delivered_at = now(),
        created_by = excluded.created_by
  returning * into v_pod;

  update public.shipments
     set status = 'delivered',
         current_lat = destination_lat,
         current_lng = destination_lng,
         last_location_at = now()
   where id = p_shipment_id;

  insert into public.shipment_events (shipment_id, status, note, lat, lng, created_by)
  values (p_shipment_id, 'delivered', 'Delivered to ' || btrim(p_received_by), v_ship.destination_lat, v_ship.destination_lng, auth.uid());

  begin
    perform realtime.send(
      jsonb_build_object('type', 'status', 'tracking_number', v_ship.tracking_number, 'status', 'delivered'),
      'update', 'tracking:' || v_ship.tracking_number, false
    );
  exception when others then null;
  end;

  return v_pod;
end;
$$;

-- Public tracking: anonymous users can look up a shipment by tracking number
-- and receive only delivery information (no phone numbers or account ids).
create or replace function public.track_shipment(p_tracking_number text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_ship public.shipments%rowtype;
  v_result jsonb;
begin
  select * into v_ship
    from public.shipments
   where tracking_number = upper(btrim(coalesce(p_tracking_number, '')))
   limit 1;

  if not found then
    return null;
  end if;

  select jsonb_build_object(
    'tracking_number', v_ship.tracking_number,
    'status', v_ship.status,
    'client_name', v_ship.client_name,
    'contact_name', v_ship.contact_name,
    'delivery_address', v_ship.delivery_address,
    'delivery_window', v_ship.delivery_window,
    'manifest_items', v_ship.manifest_items,
    'vehicle_code', v_ship.vehicle_code,
    'driver_name', (
      select p.full_name from public.profiles p where p.id = v_ship.driver_id
    ),
    'origin_name', v_ship.origin_name,
    'origin_lat', v_ship.origin_lat,
    'origin_lng', v_ship.origin_lng,
    'destination_name', v_ship.destination_name,
    'destination_lat', v_ship.destination_lat,
    'destination_lng', v_ship.destination_lng,
    'current_lat', v_ship.current_lat,
    'current_lng', v_ship.current_lng,
    'last_location_at', v_ship.last_location_at,
    'estimated_delivery_at', v_ship.estimated_delivery_at,
    'created_at', v_ship.created_at,
    'updated_at', v_ship.updated_at,
    'route', v_ship.route,
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'status', e.status, 'note', e.note, 'lat', e.lat, 'lng', e.lng, 'created_at', e.created_at
      ) order by e.created_at desc)
      from public.shipment_events e where e.shipment_id = v_ship.id
    ), '[]'::jsonb),
    'locations', coalesce((
      select jsonb_agg(jsonb_build_object('lat', l.lat, 'lng', l.lng, 'recorded_at', l.recorded_at) order by l.recorded_at asc)
      from (
        select lat, lng, recorded_at from public.locations
        where shipment_id = v_ship.id
        order by recorded_at desc limit 300
      ) l
    ), '[]'::jsonb),
    'proof_of_delivery', (
      select jsonb_build_object(
        'received_by', p.received_by, 'signature_text', p.signature_text,
        'photo_data', p.photo_data, 'notes', p.notes, 'delivered_at', p.delivered_at
      )
      from public.proof_of_delivery p where p.shipment_id = v_ship.id limit 1
    )
  ) into v_result;

  return v_result;
end;
$$;

-- Admin only: change a user's role.
create or replace function public.admin_set_role(p_user_id uuid, p_role public.user_role)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Only admins can change roles';
  end if;

  update public.profiles set role = p_role where id = p_user_id returning * into v_profile;
  if not found then
    raise exception 'User not found';
  end if;
  return v_profile;
end;
$$;

-- ============================================================
-- Grants
-- ============================================================
grant execute on function public.generate_tracking_number() to authenticated;
grant execute on function public.current_user_role() to authenticated;
grant execute on function public.is_staff() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.assign_shipment(uuid, uuid) to authenticated;
grant execute on function public.update_shipment_status(uuid, public.shipment_status, text, double precision, double precision) to authenticated;
grant execute on function public.record_location(uuid, double precision, double precision, double precision, double precision, double precision) to authenticated;
grant execute on function public.submit_proof_of_delivery(uuid, text, text, text, text) to authenticated;
grant execute on function public.track_shipment(text) to anon, authenticated;
grant execute on function public.admin_set_role(uuid, public.user_role) to authenticated;

-- Table privileges. RLS policies filter rows but do not grant table access.
grant usage on schema public to authenticated;
grant select, update on table public.profiles to authenticated;
grant select, insert, update, delete on table public.suppliers to authenticated;
grant select, insert, update, delete on table public.inventory_items to authenticated;
grant select, insert, update, delete on table public.shipments to authenticated;
grant select on table public.shipment_events to authenticated;
grant select on table public.locations to authenticated;
grant select on table public.proof_of_delivery to authenticated;

-- ============================================================
-- Realtime
-- ============================================================
alter table public.shipments replica identity full;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.shipments; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.locations; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.shipment_events; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.proof_of_delivery; exception when duplicate_object then null; end;
  end if;
end $$;
