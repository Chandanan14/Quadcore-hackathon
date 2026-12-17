-- DunderTrack AI - table privileges for the authenticated API role.
-- Row Level Security policies do not grant table access by themselves.
-- Run this file after 0001_init.sql in the Supabase SQL Editor.

grant usage on schema public to authenticated;

-- Profiles: users can read their own row (or all rows for staff) and update their own row.
-- Row creation happens in the auth trigger; role changes happen through RPCs.
grant select, update on table public.profiles to authenticated;

-- Staff-managed tables. RLS policies restrict writes to dispatchers and admins.
grant select, insert, update, delete on table public.suppliers to authenticated;
grant select, insert, update, delete on table public.inventory_items to authenticated;
grant select, insert, update, delete on table public.shipments to authenticated;

-- Read-only for clients. Writes happen through SECURITY DEFINER functions.
grant select on table public.shipment_events to authenticated;
grant select on table public.locations to authenticated;
grant select on table public.proof_of_delivery to authenticated;
