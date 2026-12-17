# Demo Data Population — DunderTrack AI

Seed file: `supabase/seed/demo_data.sql`

Run order: apply migrations `0001` to `0004`, then run `supabase/seed/demo_data.sql` in the
Supabase SQL Editor. The seed is idempotent. Re-running it does not create duplicates.

## Why the SQL Editor is needed

The browser app and the publishable key cannot run raw SQL. This workspace has no database
password and no service-role key. The seed must run in the Supabase SQL Editor (or with
`supabase db push` / `psql` if you have the database connection string). No auth users are
inserted. The script looks up the four existing Checkpoint 1 test accounts by email.

## What the seed adds

| Table | Before | After | Notes |
| --- | --- | --- | --- |
| profiles | 4 | 4 | Unchanged (no auth or role changes) |
| suppliers | 2 | 3 | Adds Keystone Packaging LLC |
| inventory_items | 11 | 15 | Adds 4 SKUs with new demand patterns |
| inventory_usage | 154 | 196 | Adds 14 days of usage for 3 new SKUs; the 4th tests the no-usage fallback |
| shipments | 2 | 14 | Adds 12 demo shipments, keeps both Checkpoint 1 test shipments |
| shipment_events | 11 | 42 | Backdated timelines; one event per timeline step per demo shipment |
| locations | 5 | 36 | Multi-point GPS trails, newest points are recent |
| proof_of_delivery | 1 | 3 | Only for delivered demo shipments |

Counts assume the Checkpoint 2 demo data from migration `0004` is present.

### Demo shipments (`DT-DE000001` to `DT-DE000012`)

| Tracking number | DB status | Scenario | Driver | GPS points | POD |
| --- | --- | --- | --- | --- | --- |
| DT-DE000001 | created | New order, unassigned | none | 0 | no |
| DT-DE000002 | created | New order, second customer | none | 0 | no |
| DT-DE000003 | assigned | Driver assigned, pickup pending | assigned | 0 | no |
| DT-DE000004 | assigned | Driver assigned, second customer | assigned | 0 | no |
| DT-DE000005 | picked_up | Picked up at Scranton Warehouse | assigned | 2 | no |
| DT-DE000006 | in_transit | Healthy transit, Scranton to New York | assigned | 6 | no |
| DT-DE000007 | in_transit | Healthy transit, Scranton to Philadelphia | assigned | 5 | no |
| DT-DE000008 | in_transit | Delayed / exception: stalled GPS + overdue promise | assigned | 5 | no |
| DT-DE000009 | delivered | Delivered to New York, recent | assigned | 6 | yes |
| DT-DE000010 | delivered | Delivered to Philadelphia, recent | assigned | 6 | yes |
| DT-DE000011 | delivered | Delivered from New York Warehouse to Boston | assigned | 6 | yes |
| DT-DE000012 | cancelled | Cancelled before pickup | assigned | 0 | no |

### Extra inventory SKUs

| SKU | Warehouse | Lead time | Pack size | Supplier | Usage pattern | Expected alert |
| --- | --- | --- | --- | --- | --- | --- |
| DT-LABEL-2X1-SCR | Scranton Warehouse | 7 days | 25 | Keystone Packaging LLC | Steady high demand | Healthy |
| DT-PEN-BLUE-NYC | New York Warehouse | 10 days | 12 | Office Essentials Inc. | Spiky every third day | Critical |
| DT-BINDER-1IN-NYC | New York Warehouse | 1 day | 10 | Paper Supply Co. | Slowly declining | Healthy |
| DT-ARCHBOX-SCR | Scranton Warehouse | 7 days | 5 | Keystone Packaging LLC | No usage rows | Healthy (manual reorder fallback) |

Existing Checkpoint 2 demo SKUs keep their stock and usage. They still cover critical,
low, healthy and out-of-stock states.

## Safe limits and schema facts

- **No `delayed` or `exception` status exists in the database.** The `shipment_status` enum
  has `created`, `assigned`, `picked_up`, `in_transit`, `delivered`, `cancelled`.
  The app shows "Delayed" and "Exceptions" from the delay-risk rules. DT-DE000008 is
  `in_transit` with a GPS fix 75 minutes old and a promised time 90 minutes in the past.
  The delay-risk rules give it a high score, so the app shows it as Delayed and in the
  Activity & Exceptions feed.
- **No `warehouses` table exists.** A warehouse is a text field on `inventory_items`.
  The seed uses the existing `Scranton Warehouse` and `New York Warehouse` values.
- **Only one driver account exists.** All driver-assigned demo shipments use that account.
  The seed does not create auth users. Create another driver through signup if you need
  a second driver.
- **Proof of delivery is only inserted for delivered shipments.**
- **Demo records are labelled.** Tracking numbers start with `DT-DE`; notes, event notes
  and POD notes start with `[DEMO]`. Public tracking exposes only demo contact names
  and fake `555` phone numbers, with no account IDs or emails.

## What the seed does not change

- Existing shipments, including `DT-4C89E0B2` and `DT-F6994BE0`
- Existing inventory items, stock levels and usage
- Auth users, passwords or profile roles
- RLS policies, grants, triggers or functions

## Verification

After the seed runs, verify with the existing test accounts:

1. Counts per table (the seed prints these at the end).
2. All six shipment statuses exist; `DT-DE000008` shows as Delayed / high risk.
3. GPS trails and POD exist as listed above; no POD on non-delivered shipments.
4. Inventory Forecast shows critical, low and healthy items, both warehouses, three suppliers.
5. Access checks: admin and dispatcher see all shipments and inventory; driver sees only
   assigned shipments; customer sees only own shipments; anonymous can use `track_shipment`
   with demo tracking numbers but cannot read tables.

Note: migration `0003_track_public_fields.sql` must also be applied for public tracking
to show driver name and vehicle code. That migration is separate from this seed.
