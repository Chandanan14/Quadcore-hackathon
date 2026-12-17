import { describe, expect, it } from 'vitest'
import { assessDelayRisk, rankRiskyShipments } from './risk'
import type { Shipment } from './types'

const NOW = new Date('2026-01-01T12:00:00Z')

function makeShipment(overrides: Partial<Shipment> = {}): Shipment {
  return {
    id: 'db-1',
    tracking_number: 'DT-TEST0001',
    customer_id: null,
    driver_id: 'driver-1',
    client_name: 'Acme',
    contact_name: null,
    contact_phone: null,
    delivery_address: null,
    delivery_window: null,
    origin_name: 'Warehouse',
    origin_lat: 41.409,
    origin_lng: -75.6624,
    destination_name: 'Store',
    destination_lat: 41.2459,
    destination_lng: -75.8813,
    manifest_items: [{ name: 'Paper', qty: 10, unit: 'Reams' }],
    vehicle_code: 'TRK-1',
    status: 'in_transit',
    current_lat: 41.36,
    current_lng: -75.72,
    last_location_at: new Date(NOW.getTime() - 2 * 60000).toISOString(),
    estimated_delivery_at: null,
    notes: null,
    route: null,
    created_by: null,
    created_at: new Date(NOW.getTime() - 3600000).toISOString(),
    updated_at: new Date(NOW.getTime() - 60000).toISOString(),
    ...overrides,
  }
}

describe('assessDelayRisk', () => {
  it('treats delivered and cancelled shipments as no action', () => {
    const delivered = assessDelayRisk(makeShipment({ status: 'delivered' }), NOW)
    expect(delivered.level).toBe('low')
    expect(delivered.score).toBe(0)
    const cancelled = assessDelayRisk(makeShipment({ status: 'cancelled' }), NOW)
    expect(cancelled.score).toBe(0)
  })

  it('flags a shipment with no driver', () => {
    const a = assessDelayRisk(makeShipment({ status: 'created', driver_id: null, current_lat: null, current_lng: null, last_location_at: null }), NOW)
    expect(a.level).toBe('medium')
    expect(a.reasons.join(' ')).toMatch(/No driver/)
    expect(a.recommendation).toMatch(/driver/i)
  })

  it('flags stale GPS while in transit', () => {
    const fresh = assessDelayRisk(makeShipment(), NOW)
    const stale = assessDelayRisk(
      makeShipment({ last_location_at: new Date(NOW.getTime() - 40 * 60000).toISOString() }),
      NOW,
    )
    expect(fresh.score).toBeLessThan(stale.score)
    expect(stale.reasons.join(' ')).toMatch(/Last GPS update/)
  })

  it('flags a missed promised delivery time and late projected ETA', () => {
    const a = assessDelayRisk(
      makeShipment({
        estimated_delivery_at: new Date(NOW.getTime() - 30 * 60000).toISOString(),
        last_location_at: new Date(NOW.getTime() - 25 * 60000).toISOString(),
      }),
      NOW,
    )
    expect(a.level).toBe('high')
    expect(a.reasons.join(' ')).toMatch(/promised time/i)
  })

  it('stays low when on schedule', () => {
    const a = assessDelayRisk(
      makeShipment({
        estimated_delivery_at: new Date(NOW.getTime() + 90 * 60000).toISOString(),
      }),
      NOW,
    )
    expect(a.level).toBe('low')
  })

  it('ranks high risk before medium and low', () => {
    const high = makeShipment({
      id: 'high',
      tracking_number: 'DT-HIGH',
      driver_id: null,
      last_location_at: new Date(NOW.getTime() - 60 * 60000).toISOString(),
      estimated_delivery_at: new Date(NOW.getTime() - 60 * 60000).toISOString(),
    })
    const low = makeShipment({
      id: 'low',
      tracking_number: 'DT-LOW',
      estimated_delivery_at: new Date(NOW.getTime() + 120 * 60000).toISOString(),
    })
    const ranked = rankRiskyShipments([low, high], NOW)
    expect(ranked[0].shipmentId).toBe('high')
    expect(ranked[0].level).toBe('high')
  })
})
