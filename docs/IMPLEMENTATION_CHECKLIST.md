# Implementation Checklist

Status legend: [x] done and checked, [~] implemented but not fully verified, [ ] not done

## Integration checks

- [x] GitHub read/write access verified (`git ls-remote`, dry-run push via credential manager)
- [x] Working branch confirmed: `main`
- [x] v0 frontend cloned into workspace with git history (commit `6625515`)
- [x] `.env.local` set with provided Supabase URL + publishable key; ignored by git
- [x] `.env.example` tracked; secrets ignored by `.gitignore`
- [x] Supabase reachable (Auth health 200; PostgREST accepts publishable key)
- [x] `0001_init.sql` applied to the live Supabase project
- [x] `0002_grants.sql` applied to the live Supabase project (fixed missing table privileges)
- [x] First admin bootstrapped with a one-time transaction that re-enables the role trigger
- [ ] `0003_track_public_fields.sql` applied to the live Supabase project (adds driver name + vehicle code to public tracking)

## Milestone 1 — Backend foundation, auth, database schema

- [x] `supabase/migrations/0001_init.sql`: tables, indexes, constraints, triggers
- [x] RLS policies for profiles, shipments, shipment_events, locations, proof_of_delivery, suppliers, inventory_items
- [x] RPCs: assign_shipment, update_shipment_status, record_location, submit_proof_of_delivery, track_shipment, admin_set_role
- [x] Signup trigger (customer/driver only) and role-escalation guard trigger
- [x] Realtime publication for shipments, locations, shipment_events, proof_of_delivery
- [x] Supabase browser/server clients, Next 16 proxy session refresh + route protection
- [x] Auth pages (login, signup), role-based dashboard redirect, real account header
- [x] Auth flows against live Supabase: signup (customer, driver), password login, profile trigger, own-profile read
- [x] Role protection: customer self-promotion blocked by trigger; non-admin `admin_set_role` blocked
- [x] Admin role management: `admin_set_role` promote/demote works; dispatcher cannot call it

## Milestone 2 — Dispatcher console, inventory, suppliers

- [x] Shipments table, filters, search, inspect drawer (real data)
- [x] Create shipment dialog (client, contacts, address, route, waypoints, manifest, customer, promised time)
- [x] Assign/reassign driver, status update, delete, timeline, POD view
- [x] Stats grid from real data
- [x] Activity & exceptions feed driven by the delay-risk rules; actions logged to timeline
- [x] Inventory panel (add, adjust quantity, delete, low-stock flag)
- [x] Suppliers panel (add, delete)
- [x] Live CRUD verified against Supabase: staff insert shipment, timeline events, assign driver, timeline note, dispatcher create/delete shipment, supplier + inventory create/delete
- [x] RLS verified: customer cannot insert shipment or inventory; customer cannot read inventory; driver cannot read suppliers
- [~] Dispatcher console UI was verified through the same API calls and Realtime channel it uses; it was not clicked through in a browser

## Milestone 3 — Live map and GPS tracking

- [x] Leaflet + React-Leaflet + OpenStreetMap map component (no paid key)
- [x] Fleet map with real vehicle markers, selected shipment details, planned route and recorded trails
- [x] Dispatcher realtime subscription (`postgres_changes` on shipments + locations)
- [x] Driver browser Geolocation broadcasting with permission/error handling
- [x] Simulated GPS demo mode
- [x] Driver status actions (picked up, start transit) and ETA display (labelled as estimate)
- [x] Live GPS verified: driver records 3 positions; shipment current position/trail stored in order
- [x] Dispatcher Realtime verified: 3 location INSERT events + shipment UPDATE received with live position/status
- [x] Guards verified: unassigned driver, other driver and customer cannot record location; location rejected after delivery
- [~] Browser click-through of the dispatcher FleetMap was not done; its data path and Realtime channel were verified

## Milestone 4 — Public customer tracking

- [x] `/track` search page
- [x] `/track/[shipmentId]` public tracking view (map, route, trail, stepper, manifest, ETA, POD, history)
- [x] Realtime broadcast subscription with 15 s polling fallback
- [x] Not-found, loading and error states; realtime connection indicator
- [x] Public RPC verified live: live position, 3-point trail, status history, delivered state, POD
- [x] Public RPC privacy verified: no customer_id, driver_id, contact_phone or created_by
- [x] Realtime broadcast verified: public channel receives `update` events with location payload
- [x] Browser verified: `/track/<tracking-number>` shows live data, stepper, map, POD, signature, photo and history

## Milestone 5 — Proof of delivery

- [x] Receiver name, drawn signature pad (data URL), resized photo upload, notes
- [x] Server RPC marks shipment delivered and broadcasts update
- [x] POD shown on dispatcher drawer, customer tracking and public tracking
- [x] Live submit/retrieve verified: driver submits POD with signature + photo; shipment becomes delivered at destination
- [x] Staff and customer retrieve own POD; outsider cannot read POD; second POD rejected; customer and other driver cannot submit POD

## Milestone 6 — AI delay assistant and admin

- [x] Rule-based delay risk scoring (driver missing, stale GPS, ETA vs promised, overdue, arrival check)
- [x] Risk levels shown in UI ("Delayed" status), exceptions feed, suggested actions
- [x] Admin page for role management (server-enforced admin-only RPC)
- [x] Unit tests for risk rules (6 tests)

## Live end-to-end verification (test accounts, 17 Dec 2026)

Order requested: signup → login → create shipment → assign driver → status updates → live GPS → customer
tracking → proof of delivery → RLS/roles.

1. Signup and login: pass (4 accounts: admin-by-SQL, driver, customer, outsider)
2. Create shipment: pass (tracking number, initial status, initial event)
3. Assign driver: pass (status → assigned, event logged, visibility granted to driver, non-driver rejected)
4. Update status: pass (driver pickup → transit; skip/delivered/public transitions rejected; staff note stored)
5. Live GPS: pass (position + trail stored, dispatcher Realtime channel got location events and shipment update)
6. Customer tracking: pass (RPC, broadcast channel, privacy fields, browser view)
7. Proof of delivery: pass (submit, retrieve as staff/customer, public tracking, duplicate rejected)
8. RLS and roles: pass (70/70 automated checks; customer, driver, other driver, dispatcher, admin, anonymous)

## Checkpoint 2 — Inventory Shortage Prediction & Restocking Recommendations

- [x] Migration `0004_checkpoint2_inventory_prediction.sql`: warehouse, lead time, pack size, `inventory_usage` table, RLS, grants, demo data
- [x] Deterministic forecast library (`lib/inventory-forecast.ts`): avg daily demand, std. dev., safety stock, reorder point, days to stockout, target stock, pack-rounded restock quantity, critical/low/healthy alerts
- [x] Unit tests for forecast rules, status thresholds, no-usage fallback, ranking and warehouse summary (9 tests)
- [x] Inventory Forecast tab UI: Checkpoint 2 label, summary cards, warehouse filter chips, alert list, product/SKU search, status filter, add item with warehouse/lead time/pack size, log daily usage, apply restock, quantity adjust, delete
- [x] Role-based access: inventory_items and inventory_usage are staff-only through RLS (dispatcher/admin)
- [x] README documentation with formula table, demo data and actions
- [x] `0004_checkpoint2_inventory_prediction.sql` applied to the live Supabase project
- [x] Live verification: demo data loaded (2 suppliers, 2 warehouses, 11 SKUs, 154 usage rows), forecast values match the formulas for all 11 SKUs, usage upsert works and recalculates demand, apply restock updates stock and clears the alert, alerts recalculate
- [x] Live RLS verification: customer and driver cannot read or write inventory_items / inventory_usage; dispatcher/admin can
- [x] Browser verification of the Inventory Forecast tab with real data (summary cards, 6 alerts, full forecast table, no console errors)
- [x] Live API verification: 33/33 checks passed

## Quality checks

- [x] `npx tsc --noEmit` passes
- [x] `npx vitest run` — 27 tests pass
- [x] `npm run build` passes (Next.js 16.4.6, Turbopack)
- [x] Dev server smoke check: `/`, `/login`, `/signup`, `/track`, `/track/<id>` return 200/307 as expected; protected routes redirect to login
- [ ] Production deployment (not performed; no platform credentials supplied)
