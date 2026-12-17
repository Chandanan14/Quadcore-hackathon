# Implementation Checklist

Status legend: [x] done and checked, [~] implemented but live verification blocked, [ ] not done

## Integration checks

- [x] GitHub read/write access verified (`git ls-remote`, dry-run push via credential manager)
- [x] Working branch confirmed: `main`
- [x] v0 frontend cloned into workspace with git history (commit `6625515`)
- [x] `.env.local` set with provided Supabase URL + publishable key; ignored by git
- [x] `.env.example` tracked; secrets ignored by `.gitignore`
- [x] Supabase reachable (Auth health 200; PostgREST accepts publishable key)
- [ ] Database migration applied to the live Supabase project (blocked: needs SQL Editor run or DB credentials)

## Milestone 1 — Backend foundation, auth, database schema

- [x] `supabase/migrations/0001_init.sql`: tables, indexes, constraints, triggers
- [x] RLS policies for profiles, shipments, shipment_events, locations, proof_of_delivery, suppliers, inventory_items
- [x] RPCs: assign_shipment, update_shipment_status, record_location, submit_proof_of_delivery, track_shipment, admin_set_role
- [x] Signup trigger (customer/driver only) and role-escalation guard trigger
- [x] Realtime publication for shipments, locations, shipment_events, proof_of_delivery
- [x] Supabase browser/server clients, Next 16 proxy session refresh + route protection
- [x] Auth pages (login, signup), role-based dashboard redirect, real account header
- [~] Auth flows against live Supabase (needs migration applied; schema/trigger not yet present)

## Milestone 2 — Dispatcher console, inventory, suppliers

- [x] Shipments table, filters, search, inspect drawer (real data)
- [x] Create shipment dialog (client, contacts, address, route, waypoints, manifest, customer, promised time)
- [x] Assign/reassign driver, status update, delete, timeline, POD view
- [x] Stats grid from real data
- [x] Activity & exceptions feed driven by the delay-risk rules; actions logged to timeline
- [x] Inventory panel (add, adjust quantity, delete, low-stock flag)
- [x] Suppliers panel (add, delete)
- [~] Live CRUD verification (blocked until migration is applied)

## Milestone 3 — Live map and GPS tracking

- [x] Leaflet + React-Leaflet + OpenStreetMap map component (no paid key)
- [x] Fleet map with real vehicle markers, selected shipment details, planned route and recorded trails
- [x] Dispatcher realtime subscription (`postgres_changes` on shipments + locations)
- [x] Driver browser Geolocation broadcasting with permission/error handling
- [x] Simulated GPS demo mode
- [x] Driver status actions (picked up, start transit) and ETA display (labelled as estimate)
- [~] End-to-end GPS → Supabase → dispatcher map verification (blocked until migration is applied)

## Milestone 4 — Public customer tracking

- [x] `/track` search page
- [x] `/track/[shipmentId]` public tracking view (map, route, trail, stepper, manifest, ETA, POD, history)
- [x] Realtime broadcast subscription with 15 s polling fallback
- [x] Not-found, loading and error states; realtime connection indicator
- [~] Live updates verification (blocked until migration is applied)

## Milestone 5 — Proof of delivery

- [x] Receiver name, drawn signature pad (data URL), resized photo upload, notes
- [x] Server RPC marks shipment delivered and broadcasts update
- [x] POD shown on dispatcher drawer, customer tracking and public tracking
- [~] Live submission verification (blocked until migration is applied)

## Milestone 6 — AI delay assistant and admin

- [x] Rule-based delay risk scoring (driver missing, stale GPS, ETA vs promised, overdue, arrival check)
- [x] Risk levels shown in UI ("Delayed" status), exceptions feed, suggested actions
- [x] Admin page for role management (server-enforced admin-only RPC)
- [x] Unit tests for risk rules (6 tests)

## Quality checks

- [x] `npx tsc --noEmit` passes
- [x] `npx vitest run` — 25 tests pass
- [x] `npm run build` passes (Next.js 16.4.6, Turbopack)
- [x] Dev server smoke check: `/`, `/login`, `/signup`, `/track`, `/track/<id>` return 200/307 as expected; protected routes redirect to login
- [ ] Visual/browser interaction review of the live data views (blocked until migration is applied)
- [ ] Production deployment (not performed; no platform credentials supplied)
