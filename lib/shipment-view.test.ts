import { describe, expect, it } from 'vitest'
import { formatCoords, routeProgress, toUiShipment, totalQuantity, uiStatusFor } from './shipment-view'
import type { Shipment } from './types'

const BASE: Shipment = {
  id: 'uuid-1',
  tracking_number: 'DT-ABC12345',
  customer_id: null,
  driver_id: null,
  client_name: 'Lackawanna County Annex',
  contact_name: 'Gloria Mendez',
  contact_phone: '+15705550142',
  delivery_address: '200 Adams Ave, Scranton, PA',
  delivery_window: '2:30 PM – 3:15 PM',
  origin_name: 'Scranton Warehouse',
  origin_lat: 41.409,
  origin_lng: -75.6624,
  destination_name: 'Lackawanna County Annex',
  destination_lat: 41.2459,
  destination_lng: -75.8813,
  manifest_items: [
    { name: 'Copy Paper', qty: 100, unit: 'Reams' },
    { name: 'Cardstock', qty: 25, unit: 'Boxes' },
  ],
  vehicle_code: 'TRK-07',
  status: 'assigned',
  current_lat: null,
  current_lng: null,
  last_location_at: null,
  estimated_delivery_at: null,
  notes: null,
  route: null,
  created_by: null,
  created_at: '2026-01-01T10:00:00Z',
  updated_at: '2026-01-01T10:00:00Z',
}

describe('uiStatusFor', () => {
  it('maps database statuses to the v0 UI statuses', () => {
    expect(uiStatusFor('created')).toBe('Pending')
    expect(uiStatusFor('assigned')).toBe('Pending')
    expect(uiStatusFor('picked_up')).toBe('In Transit')
    expect(uiStatusFor('in_transit')).toBe('In Transit')
    expect(uiStatusFor('delivered')).toBe('Delivered')
    expect(uiStatusFor('cancelled')).toBe('Cancelled')
  })

  it('shows Delayed when risk is high', () => {
    expect(uiStatusFor('in_transit', 'high')).toBe('Delayed')
    expect(uiStatusFor('assigned', 'high')).toBe('Delayed')
    expect(uiStatusFor('in_transit', 'medium')).toBe('In Transit')
    expect(uiStatusFor('delivered', 'high')).toBe('Delivered')
  })
})

describe('routeProgress', () => {
  it('is 0 without a GPS fix and 100 when delivered', () => {
    expect(routeProgress(BASE)).toBe(0)
    expect(routeProgress({ ...BASE, status: 'delivered' })).toBe(100)
  })

  it('is about 50% at the midpoint', () => {
    const mid = {
      ...BASE,
      status: 'in_transit' as const,
      current_lat: (BASE.origin_lat + BASE.destination_lat) / 2,
      current_lng: (BASE.origin_lng + BASE.destination_lng) / 2,
    }
    const p = routeProgress(mid)
    expect(p).toBeGreaterThan(45)
    expect(p).toBeLessThan(55)
  })
})

describe('toUiShipment', () => {
  it('builds the v0 view model from a database shipment', () => {
    const ui = toUiShipment(BASE, 'Darryl Philbin')
    expect(ui.id).toBe('DT-ABC12345')
    expect(ui.dbId).toBe('uuid-1')
    expect(ui.client).toBe('Lackawanna County Annex')
    expect(ui.driver).toBe('Darryl Philbin')
    expect(ui.vehicle).toBe('TRK-07')
    expect(ui.reams).toBe(125)
    expect(ui.status).toBe('Pending')
    expect(ui.eta).toBe('Awaiting dispatch')
    expect(ui.progress).toBe(0)
    expect(ui.items).toHaveLength(2)
  })

  it('uses Unassigned when no driver is present', () => {
    const ui = toUiShipment(BASE, null)
    expect(ui.driver).toBe('Unassigned')
    expect(ui.risk.reasons.join(' ')).toMatch(/No driver/)
  })
})

describe('helpers', () => {
  it('totals manifest quantities and tolerates empty input', () => {
    expect(totalQuantity(BASE.manifest_items)).toBe(125)
    expect(totalQuantity([])).toBe(0)
  })

  it('formats coordinates', () => {
    expect(formatCoords(null, null)).toBe('No GPS fix yet')
    expect(formatCoords(41.409, -75.6624)).toBe('41.4090° N, 75.6624° W')
  })
})
