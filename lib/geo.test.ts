import { describe, expect, it } from 'vitest'
import { computeEta, formatDuration, formatKm, haversineKm, interpolate, isValidCoords, moveToward } from './geo'

describe('haversineKm', () => {
  it('returns 0 for the same point', () => {
    expect(haversineKm({ lat: 41.409, lng: -75.6624 }, { lat: 41.409, lng: -75.6624 })).toBe(0)
  })

  it('computes a known distance (Scranton -> Wilkes-Barre, ~28 km)', () => {
    const km = haversineKm({ lat: 41.409, lng: -75.6624 }, { lat: 41.2459, lng: -75.8813 })
    expect(km).toBeGreaterThan(25)
    expect(km).toBeLessThan(33)
  })

  it('is symmetric', () => {
    const a = { lat: 6.9271, lng: 79.8612 }
    const b = { lat: 7.2906, lng: 80.6337 }
    expect(haversineKm(a, b)).toBeCloseTo(haversineKm(b, a), 9)
  })
})

describe('interpolate & moveToward', () => {
  it('interpolates the midpoint', () => {
    const mid = interpolate({ lat: 0, lng: 0 }, { lat: 10, lng: 20 }, 0.5)
    expect(mid.lat).toBeCloseTo(5, 9)
    expect(mid.lng).toBeCloseTo(10, 9)
  })

  it('clamps fractions outside 0..1', () => {
    expect(interpolate({ lat: 0, lng: 0 }, { lat: 10, lng: 10 }, 2)).toEqual({ lat: 10, lng: 10 })
    expect(interpolate({ lat: 0, lng: 0 }, { lat: 10, lng: 10 }, -1)).toEqual({ lat: 0, lng: 0 })
  })

  it('moves toward the destination by the step distance', () => {
    const from = { lat: 41.409, lng: -75.6624 }
    const to = { lat: 41.2459, lng: -75.8813 }
    const total = haversineKm(from, to)
    const next = moveToward(from, to, 5)
    const remaining = haversineKm(next, to)
    expect(total - remaining).toBeCloseTo(5, 1)
  })

  it('never overshoots the destination', () => {
    const from = { lat: 41.409, lng: -75.6624 }
    const to = { lat: 41.4095, lng: -75.6624 }
    expect(moveToward(from, to, 100)).toEqual(to)
  })
})

describe('computeEta', () => {
  it('uses straight-line distance and the given speed', () => {
    const now = new Date('2026-01-01T10:00:00Z')
    const eta = computeEta({ lat: 0, lng: 0 }, { lat: 0, lng: 0.35 }, now, 35)
    expect(eta.estimated).toBe(true)
    expect(eta.distanceKm).toBeGreaterThan(38)
    expect(eta.distanceKm).toBeLessThan(40)
    expect(eta.etaMinutes).toBeGreaterThan(60)
    expect(eta.etaMinutes).toBeLessThan(72)
    expect(eta.etaAt.getTime()).toBeGreaterThan(now.getTime())
  })

  it('handles zero distance', () => {
    const now = new Date('2026-01-01T10:00:00Z')
    const eta = computeEta({ lat: 1, lng: 1 }, { lat: 1, lng: 1 }, now)
    expect(eta.distanceKm).toBe(0)
    expect(eta.etaMinutes).toBe(0)
    expect(eta.etaAt.getTime()).toBe(now.getTime())
  })
})

describe('validators and formatters', () => {
  it('validates coordinates', () => {
    expect(isValidCoords(41.4, -75.6)).toBe(true)
    expect(isValidCoords(91, 0)).toBe(false)
    expect(isValidCoords(0, 181)).toBe(false)
    expect(isValidCoords(Number.NaN, 0)).toBe(false)
    expect(isValidCoords('41' as unknown, 0)).toBe(false)
  })

  it('formats distance and duration', () => {
    expect(formatKm(0.4)).toBe('400 m')
    expect(formatKm(12.34)).toBe('12.3 km')
    expect(formatDuration(45)).toBe('45 min')
    expect(formatDuration(125)).toBe('2 h 5 min')
  })
})
