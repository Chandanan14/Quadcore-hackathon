# DunderTrack AI — Real-Time Shipment Tracking

DunderTrack AI is a real-time paper-supply shipment tracking application for Dunder Mifflin Logistics.
It connects dispatchers, drivers and customers on one live OpenStreetMap map, backed by Supabase
(PostgreSQL, Auth, Row Level Security, Realtime and server-side functions).

It also includes **Checkpoint 2 — Inventory Shortage Prediction & Restocking Recommendations**: a
deterministic demand forecast that monitors stock by product and warehouse, calculates days until
stockout and reorder points, and recommends restock quantities.

The approved v0 frontend is preserved. Its mock data has been replaced by real Supabase data.

## Features

| Area | What works |
| --- | --- |
| Authentication | Email/password sign up and sign in, sign out, session refresh via Supabase Auth. Account types: Customer, Driver. Dispatcher/Admin roles are assigned by an Admin. |
| Role security | Row Level Security on every table. Drivers only see their own shipments. Customers only see their own shipments. Dispatchers/Admins see all. Public tracking uses a limited RPC (no phone numbers or account ids). |
| Dispatcher console | Real KPIs, live fleet map (Leaflet + OpenStreetMap), shipment table with search/filters, create shipment (manifest, route, waypoints, customer), assign/reassign driver, status updates, delete, timeline, proof-of-delivery view, customer tracking link. |
| Live GPS tracking | Driver portal broadcasts browser geolocation (`watchPosition`) through the `record_location` RPC. Positions are stored in `locations` and streamed to the dispatcher map through Supabase Realtime (`postgres_changes`). |
| Simulated GPS | Driver portal has a "Simulated GPS (demo)" mode. It moves the vehicle toward the destination every 2 s (accelerated). Use it when real GPS is unavailable. |
| Public tracking | `/track/<tracking-number>` needs no account. It refreshes through Supabase Realtime broadcast (`tracking:<number>` topic) with a 15 s polling fallback. Shows map, route, recorded GPS trail, status stepper, ETA, manifest, proof of delivery and status history. |
| Proof of delivery | Receiver name, drawn signature, photo (resized in the browser) and optional notes. Recorded by the assigned driver. Marks the shipment delivered. |
| Inventory & suppliers | Dispatcher console tabs: add/edit-quantity/delete inventory items; add/delete suppliers. |
| **Checkpoint 2 — Inventory Shortage Prediction & Restocking Recommendations** | Dispatcher console **Inventory Forecast** tab. Monitors stock by product and warehouse, computes average daily demand from the last 14 days of usage, safety stock, reorder point, days until stockout and a pack-rounded restock quantity. Shows critical and low-stock alerts, filters by warehouse/status, logs daily usage, and applies restock recommendations to real stock. Staff-only RLS. |
| Delay assistant | Rule-based risk scoring for every active shipment (driver assignment, GPS freshness, ETA vs promised time, stale promise, arrival confirmation). High-risk shipments show as "Delayed" and raise exceptions in the Activity feed with suggested actions. No external AI service is called. |
| Admin | `/admin` lists accounts and lets an Admin change roles through the `admin_set_role` RPC (server-enforced). |

## Architecture

- **Framework:** Next.js 16 (App Router, React 19, TypeScript, Tailwind CSS v4, shadcn/base-ui components).
- **Backend:** Supabase (PostgreSQL + Auth + Realtime). No custom API server is needed.
- **Maps:** Leaflet + React-Leaflet with OpenStreetMap tiles (no API key required).
- **Realtime:**
  - Dispatcher map: `postgres_changes` on `shipments` (UPDATE/INSERT/DELETE) and `locations` (INSERT).
  - Driver portal: `postgres_changes` on `shipments` (status/assignment sync from dispatch).
  - Public tracking: `broadcast` messages sent from SQL (`realtime.send`) to the public topic `tracking:<tracking_number>`, plus a 15 s RPC poll as fallback.
- **Security model:**
  - All tables have RLS. Direct writes to `shipments` are staff-only; drivers use `SECURITY DEFINER` RPCs that check assignment and allowed transitions.
  - `update_shipment_status` lets the assigned driver set only `picked_up` / `in_transit`. Delivery is recorded only through `submit_proof_of_delivery`.
  - `track_shipment` is callable by `anon` but returns no personal phone numbers or account ids.
  - Role changes are blocked by a trigger unless the caller is staff, and `admin_set_role` requires the admin role.

### Key files

```
app/
  page.tsx                       -> redirects to /dashboard
  login/, signup/                -> auth pages
  dashboard/layout.tsx           -> dashboard shell + AppHeader (real profile)
  dashboard/page.tsx             -> role-based redirect
  dashboard/dispatcher/page.tsx  -> DispatcherConsole
  dashboard/driver/page.tsx      -> DriverPortal
  admin/page.tsx                 -> Admin role management
  track/page.tsx                 -> tracking number search
  track/[shipmentId]/page.tsx    -> public TrackingView
components/dundertrack/          -> v0 design components, now data-driven
  live-map.tsx / live-map-inner.tsx  -> Leaflet map wrapper (OpenStreetMap)
lib/
  api.ts                         -> typed Supabase data access
  supabase/{env,client,server}.ts
  types.ts                       -> DB row types
  geo.ts                         -> haversine, ETA, simulation helpers
  risk.ts                        -> delay assistant rules
  inventory-forecast.ts          -> Checkpoint 2 deterministic shortage forecast and restock rules
  shipment-view.ts               -> v0 view-model helpers (status mapping, progress)
  image.ts                       -> proof-of-delivery photo resize
supabase/migrations/0001_init.sql -> schema, RLS, RPCs, triggers, realtime publication
supabase/migrations/0002_grants.sql -> table privileges for signed-in users
supabase/migrations/0003_track_public_fields.sql -> driver name + vehicle code in public tracking
supabase/migrations/0004_checkpoint2_inventory_prediction.sql -> warehouse/lead-time fields, usage history, RLS, demo data
proxy.ts                         -> Next 16 session refresh + route protection
```

## Setup

### 1. Prerequisites

- Node.js 20+ (tested on Node 24) and npm.
- A Supabase project (free tier is enough).

### 2. Apply the database migration

Open your Supabase project, go to **SQL Editor → New query**, paste the full contents of
`supabase/migrations/0001_init.sql`, and click **Run**. Then run `supabase/migrations/0002_grants.sql`,
`supabase/migrations/0003_track_public_fields.sql` and
`supabase/migrations/0004_checkpoint2_inventory_prediction.sql` the same way (skip them if
`0001_init.sql` was run after these changes were added). All scripts are idempotent and can be re-run.

Existing databases created before these fixes must run `0002_grants.sql`,
`0003_track_public_fields.sql` and `0004_checkpoint2_inventory_prediction.sql` once.

For a full hackathon demo dataset (12 shipments with GPS trails, timelines and proof of delivery,
plus extra inventory demand patterns), run `supabase/seed/demo_data.sql` in the SQL Editor after
the migrations. It is idempotent and keeps existing data. See `docs/DEMO_DATA.md`.

Alternatively, with the Supabase CLI:

```bash
supabase link --project-ref <your-project-ref>
supabase db push
```

### 3. Environment variables

Copy `.env.example` to `.env.local` and fill in the values from **Project Settings → API**:

```env
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<publishable / anon public key>
```

Only the publishable/anon key belongs in the browser bundle. Never put a `service_role` or secret key
in `NEXT_PUBLIC_*` variables or in the repository. No secret key is needed for the app to work.

`.env`, `.env.*` (except `.env.example`) are ignored by `.gitignore`.

### 4. Install and run

```bash
npm install
npm run dev
```

Open http://127.0.0.1:3000.

### 5. Create the first admin (bootstrap)

1. Sign up in the app. Choose **Customer** or **Driver** (the signup trigger only allows those two).
2. In the Supabase SQL Editor, promote your account inside one transaction. The role-protection
trigger checks `auth.uid()`, which is empty in the SQL Editor, so the trigger must be disabled for this
single statement and enabled again before commit:

```sql
begin;

-- Only the table owner (postgres) can run ALTER TABLE. The exclusive lock is
-- held until COMMIT, so no other session can write to profiles in between.
alter table public.profiles
  disable trigger profiles_prevent_privilege_change;

update public.profiles
set role = 'admin'
where id = (select id from auth.users where email = 'you@example.com');

alter table public.profiles
  enable trigger profiles_prevent_privilege_change;

commit;
```

If the transaction reports an error, the database rolls it back, including the trigger change. Verify
the trigger is enabled with:

```sql
select tgname, tgenabled
from pg_trigger
where tgrelid = 'public.profiles'::regclass
  and not tgisinternal;
```

`tgenabled` must be `O` (enabled). Do not continue until it is.

3. Sign in again and open `/admin` to give other users the Dispatcher or Admin role. After this first
   admin exists, use `/admin` or the `admin_set_role` RPC; do not disable the trigger again.

If Supabase email confirmation is enabled, confirm the email before signing in. For quick demos you can
disable **Confirm email** in **Authentication → Providers → Email**.

### 6. Demo flow (real-time end to end)

1. Sign up as **Dispatcher** (then promote to dispatcher from `/admin`), a **Driver** and a **Customer**.
2. As dispatcher: **New shipment** → fill client, route coordinates (the "Use sample" button fills a
   Scranton route) and manifest → **Create shipment**.
3. Open the new shipment row → assign the driver.
4. In a second browser (or private window) sign in as the driver → open **Active Delivery** →
   **Mark Picked Up** → **Start Transit** → turn on **Broadcast Live Location** (allow browser
   location), or use **Simulated GPS (demo)**.
5. Watch the dispatcher map: the vehicle marker and trail update without a refresh. Click a vehicle to
   inspect it.
6. Open the tracking link `/track/<tracking-number>` in a third window: map, status, ETA and timeline
   update as the driver moves.
7. Driver: **Mark Delivered** on the stop, capture signature + photo → the dispatcher drawer and the
   public page show proof of delivery and the Delivered status.

## Available scripts

```bash
npm run dev        # start dev server
npm run build      # production build
npm run start      # run production build
npm run typecheck  # tsc --noEmit
npm test           # vitest unit tests (geo, risk, shipment view)
```

## Deployment (Vercel)

1. Import the repository in Vercel. Framework preset: Next.js (auto-detected).
2. Add environment variables in the Vercel project settings:
   `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
3. Apply `supabase/migrations/0001_init.sql`, `0002_grants.sql`, `0003_track_public_fields.sql` and
   `0004_checkpoint2_inventory_prediction.sql` to the production Supabase project (see step 2).
4. In Supabase **Authentication → URL Configuration**, add your production URL to Site URL and
   Redirect URLs.
5. Deploy. Build command `npm run build`, output is handled by Next.js.

Deployment has not been performed from this environment. No paid services are required.

## Checkpoint 2 — Inventory Shortage Prediction & Restocking Recommendations

Open the dispatcher console and choose the **Inventory Forecast** tab. Access is limited to
dispatchers and admins by Row Level Security (`inventory_items` and `inventory_usage` are staff-only).

**What it shows**

- Stock per product and warehouse (Scranton Warehouse and New York Warehouse in the demo data).
- Average daily demand from the last 14 days of logged usage.
- Estimated days until stockout and the supplier lead time.
- Calculated reorder point, safety stock and target stock.
- Recommended restock quantity, rounded up to the item pack size.
- Critical alerts (out of stock, or stockout expected within the supplier lead time) and low-stock
alerts (stock at or below the reorder point).
- Filters for warehouse, stock status and product/SKU search.

**Deterministic forecast rules** (`lib/inventory-forecast.ts`)

| Value | Rule |
| --- | --- |
| Average daily demand | Total usage in the last 14 days ÷ number of days with usage history (max 14). Days without usage count as 0. |
| Demand std. dev. | Population standard deviation of the same daily usage values. |
| Safety stock | `ceil(1.65 × std. dev. × sqrt(lead_time_days))` (about 95% service level). |
| Reorder point | `ceil(avg_daily_demand × lead_time_days + safety_stock)`. If a product has no usage rows, the manual reorder level is used. |
| Target stock | `ceil(avg_daily_demand × (lead_time_days + 7) + safety_stock)` (7-day review period). |
| Days until stockout | `current_quantity ÷ avg_daily_demand`. |
| Recommended restock | `max(0, target_stock − current_quantity)`, rounded up to the item pack size. 0 when healthy. |
| Critical alert | Quantity is 0, or days until stockout ≤ lead time. |
| Low alert | Not critical and quantity ≤ reorder point. |

**Actions**

- **Apply restock** adds the recommended quantity to the product's stock in Supabase.
- **Log daily usage** saves (upserts) usage for an item and date in `inventory_usage`; the forecast
recalculates immediately.
- **Add item** accepts warehouse, lead time and pack size in addition to the existing fields.

**Demo data** (`0004_checkpoint2_inventory_prediction.sql`)

Two suppliers, two warehouses and 11 SKUs with 14 days of deterministic usage history. The set covers
critical, low and healthy products, including an out-of-stock item, so every alert state is visible.
The seed is idempotent and keyed by SKU.

## Testing status

- `npm run typecheck`: passes.
- `npm test`: 36 unit tests pass (distance/ETA math, delay-risk rules, status mapping/progress, public tracking fields, Checkpoint 2 forecast rules).
- `npm run build`: passes.
- Verified manually on the dev server: `/`, `/login`, `/signup`, `/track`, `/track/<id>` render; protected
  routes (`/dashboard*`, `/admin`) redirect to `/login?next=…` when signed out.
- Verified against the live Supabase project with test accounts (70 API checks): signup and login,
  shipment creation, driver assignment, status transitions and guards, live GPS inserts, Realtime
  `postgres_changes` to the dispatcher channel, Realtime broadcast to the public tracking channel,
  public tracking RPC, proof of delivery submit/retrieve, and RLS/role boundaries (customer, driver,
  other driver, dispatcher, admin, anonymous).
- Verified in the browser: `/track/<tracking-number>` renders live tracking data, proof of delivery,
  signature, photo, progress stepper and status history.
- The dispatcher console and driver portal were verified through the same API calls and Realtime
  channels they use; they were not clicked through in a browser.
- **Checkpoint 2 — Inventory Shortage Prediction & Restocking Recommendations:** 33 live API checks pass
  against Supabase: demo data (2 suppliers, 2 warehouses, 11 SKUs, 154 usage rows), forecast math verified
  independently for all 11 SKUs, usage logging/upsert recalculates demand, restock updates stock and clears
  the alert, critical/low alert ranking, and RLS (customer and driver blocked; dispatcher/admin allowed).
  Verified in the browser: Inventory Forecast tab shows summary cards, 6 alerts and the full forecast table.

## Known limitations and assumptions

- **No approved blueprint document was supplied**, so the feature set follows the DunderTrack AI
  mandatory tracking requirements and the existing v0 frontend. Assumptions are documented here.
- **"Notify Client" / "Reroute Vehicle"** in the dispatcher Activity feed record an event on the
  shipment timeline (visible to staff, customer account and public tracking). They do not send SMS or
  email because no messaging provider is configured.
- **ETA** is an estimate: great-circle (straight-line) distance divided by an assumed 35 km/h average.
  It is labelled as an estimate everywhere it appears.
- **Public tracking** shows recipient name/organisation and delivery address to anyone with the
  tracking number (as the v0 design did), but never phone numbers or account ids.
- **Simulated GPS** is accelerated for demos (about 0.25 km every 2 s) and reports 45 km/h speed.
- **Inventory and suppliers** are available in the dispatcher console tabs; creating a shipment does
  not automatically deduct inventory.
- **Email confirmation** depends on your Supabase Auth settings.
- Old mock data (`lib/dundertrack-data.ts`) has been removed.
