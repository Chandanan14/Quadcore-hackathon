-- DunderTrack AI - include vehicle code and assigned driver name in public tracking.
-- The public tracking view shows "Driver" and "Vehicle code", but the original
-- track_shipment payload did not contain them. Only the display name is added;
-- phone numbers, emails and account ids stay private.
-- Run this file after 0002_grants.sql in the Supabase SQL Editor.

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

grant execute on function public.track_shipment(text) to anon, authenticated;
