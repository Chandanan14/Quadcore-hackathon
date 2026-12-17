import { computeEta, formatDateTime, haversineKm, timeAgo } from './geo'
import { assessDelayRisk, type DelayAssessment, type RiskLevel } from './risk'
import type { ManifestItem, Shipment, TrackedShipment } from './types'

/** UI status values used by the approved v0 design. */
export type UiStatus = 'Pending' | 'In Transit' | 'Delayed' | 'Delivered' | 'Cancelled'

export const UI_STATUSES: UiStatus[] = ['In Transit', 'Delayed', 'Delivered', 'Pending']

/** View model that matches the approved v0 component props. */
export interface UiShipment {
  id: string
  dbId: string
  client: string
  contact: string
  phone: string
  address: string
  origin: string
  driver: string
  vehicle: string
  reams: number
  status: UiStatus
  eta: string
  window: string
  progress: number
  coords: string
  items: ManifestItem[]
  risk: DelayAssessment
  raw: Shipment
}

export function totalQuantity(items: ManifestItem[] | null | undefined): number {
  if (!Array.isArray(items)) return 0
  return items.reduce((sum, i) => sum + (Number.isFinite(i.qty) ? i.qty : 0), 0)
}

export function uiStatusFor(
  status: Shipment['status'],
  riskLevel?: RiskLevel
): UiStatus {
  if (status === 'delivered') return 'Delivered'
  if (status === 'cancelled') return 'Cancelled'
  if (riskLevel === 'high') return 'Delayed'
  if (status === 'created' || status === 'assigned') return 'Pending'
  return 'In Transit'
}

/** Route progress (0-100) from actual GPS positions relative to origin/destination. */
export function routeProgress(shipment: Shipment): number {
  if (shipment.status === 'delivered') return 100
  if (shipment.status === 'cancelled') return 0
  if (shipment.current_lat === null || shipment.current_lng === null) return 0
  const origin = { lat: shipment.origin_lat, lng: shipment.origin_lng }
  const dest = { lat: shipment.destination_lat, lng: shipment.destination_lng }
  const current = { lat: shipment.current_lat, lng: shipment.current_lng }
  const total = haversineKm(origin, dest)
  if (total < 0.001) return 100
  const remaining = haversineKm(current, dest)
  const pct = Math.round((1 - remaining / total) * 100)
  return Math.max(0, Math.min(99, pct))
}

export function formatEtaShort(value: string | Date | null | undefined, now: Date = new Date()): string {
  if (!value) return '—'
  const d = typeof value === 'string' ? new Date(value) : value
  if (Number.isNaN(d.getTime())) return '—'
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  if (d.toDateString() === now.toDateString()) return time
  const tomorrow = new Date(now)
  tomorrow.setDate(now.getDate() + 1)
  if (d.toDateString() === tomorrow.toDateString()) return `Tomorrow ${time}`
  return `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })} ${time}`
}

export function formatCoords(lat: number | null, lng: number | null): string {
  if (lat === null || lng === null) return 'No GPS fix yet'
  return `${Math.abs(lat).toFixed(4)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lng).toFixed(4)}° ${lng >= 0 ? 'E' : 'W'}`
}

/** Build the v0-style view model from a database shipment. */
export function toUiShipment(
  shipment: Shipment,
  driverName: string | null | undefined,
  now: Date = new Date()
): UiShipment {
  const risk = assessDelayRisk(shipment, now)
  const status = uiStatusFor(shipment.status, risk.level)
  const items = Array.isArray(shipment.manifest_items) ? shipment.manifest_items : []
  return {
    id: shipment.tracking_number,
    dbId: shipment.id,
    client: shipment.client_name || shipment.destination_name,
    contact: shipment.contact_name || shipment.destination_name,
    phone: shipment.contact_phone || '',
    address: shipment.delivery_address || shipment.destination_name,
    origin: shipment.origin_name,
    driver: driverName || 'Unassigned',
    vehicle: shipment.vehicle_code || '—',
    reams: totalQuantity(items),
    status,
    eta: etaLabel(shipment, status),
    window:
      shipment.delivery_window ||
      (shipment.estimated_delivery_at
        ? `Promised ${formatEtaShort(shipment.estimated_delivery_at, now)}`
        : 'Flexible'),
    progress: routeProgress(shipment),
    coords: formatCoords(shipment.current_lat, shipment.current_lng),
    items,
    risk,
    raw: shipment,
  }
}

function etaLabel(shipment: Shipment, status: UiStatus): string {
  if (status === 'Delivered') return `Delivered ${formatEtaShort(shipment.updated_at)}`
  if (status === 'Cancelled') return 'Cancelled'
  if (shipment.current_lat === null || shipment.current_lng === null) {
    return shipment.status === 'created' || shipment.status === 'assigned'
      ? 'Awaiting dispatch'
      : 'Waiting for GPS'
  }
  const eta = computeEta(
    { lat: shipment.current_lat, lng: shipment.current_lng },
    { lat: shipment.destination_lat, lng: shipment.destination_lng }
  )
  return formatEtaShort(eta.etaAt)
}

/** Map tracked shipment (public RPC) to the UiShipment view model. */
export function trackedToUi(tracked: TrackedShipment, now: Date = new Date()): UiShipment {
  const shipment: Shipment = {
    id: tracked.tracking_number,
    tracking_number: tracked.tracking_number,
    customer_id: null,
    driver_id: null,
    client_name: tracked.client_name,
    contact_name: tracked.contact_name,
    contact_phone: null,
    delivery_address: tracked.delivery_address,
    delivery_window: tracked.delivery_window,
    origin_name: tracked.origin_name,
    origin_lat: tracked.origin_lat,
    origin_lng: tracked.origin_lng,
    destination_name: tracked.destination_name,
    destination_lat: tracked.destination_lat,
    destination_lng: tracked.destination_lng,
    manifest_items: tracked.manifest_items ?? [],
    vehicle_code: tracked.vehicle_code ?? null,
    status: tracked.status,
    current_lat: tracked.current_lat,
    current_lng: tracked.current_lng,
    last_location_at: tracked.last_location_at,
    estimated_delivery_at: tracked.estimated_delivery_at,
    notes: null,
    route: tracked.route,
    created_by: null,
    created_at: tracked.created_at,
    updated_at: tracked.updated_at,
  }
  const ui = toUiShipment(shipment, tracked.driver_name ?? null, now)
  return {
    ...ui,
    eta:
      ui.status === 'Delivered'
        ? `Delivered ${formatEtaShort(tracked.proof_of_delivery?.delivered_at ?? tracked.updated_at, now)}`
        : tracked.status === 'delivered'
          ? 'Delivered'
          : ui.eta,
  }
}

export function humanDuration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes))
  if (m < 60) return `${m} min`
  return `${Math.floor(m / 60)} h ${m % 60} min`
}

export { formatDateTime, timeAgo }
