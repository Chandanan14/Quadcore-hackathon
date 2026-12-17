import { describe, expect, it } from 'vitest'
import {
  forecastInventoryItem,
  formatDaysUntilStockout,
  rankInventoryForecasts,
  summarizeWarehouses,
  type StockAlertLevel,
} from './inventory-forecast'
import type { InventoryItem, InventoryUsage } from './types'

const TODAY = new Date(2026, 0, 14, 12, 0, 0) // 2026-01-14 local

const ITEM: InventoryItem = {
  id: 'item-1',
  name: 'A4 Copy Paper',
  sku: 'DT-A4-80-SCR',
  quantity: 50,
  unit: 'Reams',
  reorder_level: 20,
  warehouse: 'Scranton Warehouse',
  lead_time_days: 4,
  pack_size: 10,
  supplier_id: null,
  created_by: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
}

function usageDays(quantities: number[], itemId = 'item-1'): InventoryUsage[] {
  const rows: InventoryUsage[] = []
  const n = quantities.length
  for (let i = 0; i < n; i++) {
    const d = new Date(TODAY)
    d.setDate(TODAY.getDate() - (n - 1 - i))
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    rows.push({
      id: i + 1,
      item_id: itemId,
      usage_date: key,
      quantity_used: quantities[i],
      created_by: null,
      created_at: `${key}T12:00:00Z`,
    })
  }
  return rows
}

// 14 days: mean 10, population std dev ~1.6903.
const VARIED = [8, 12, 10, 8, 12, 10, 8, 12, 10, 8, 12, 10, 8, 12]

describe('Checkpoint 2 — forecastInventoryItem', () => {
  it('uses a manual reorder level when there is no usage history', () => {
    const f = forecastInventoryItem({ ...ITEM, quantity: 15 }, [], TODAY)
    expect(f.avgDailyDemand).toBe(0)
    expect(f.daysUntilStockout).toBeNull()
    expect(f.reorderPointSource).toBe('manual')
    expect(f.reorderPoint).toBe(20)
    expect(f.alertLevel).toBe('low')
    expect(f.recommendedRestock).toBe(30) // target 40 - 15 = 25, rounded up to pack of 10
    expect(f.recommendation).toMatch(/Order 30 Reams/)
  })

  it('calculates demand, safety stock, reorder point, target and days to stockout', () => {
    const f = forecastInventoryItem({ ...ITEM, quantity: 50 }, usageDays(VARIED), TODAY)
    expect(f.demandWindowDays).toBe(14)
    expect(f.totalUsage).toBe(140)
    expect(f.avgDailyDemand).toBeCloseTo(10, 5)
    expect(f.demandStdDev).toBeCloseTo(1.6903, 3)
    expect(f.safetyStock).toBe(6) // ceil(1.65 * 1.6903 * sqrt(4))
    expect(f.reorderPoint).toBe(46) // ceil(40 + 6)
    expect(f.reorderPointSource).toBe('formula')
    expect(f.targetStock).toBe(116) // ceil(110 + 6)
    expect(f.daysUntilStockout).toBeCloseTo(5, 5)
    expect(f.alertLevel).toBe('healthy')
    expect(f.recommendedRestock).toBe(0)
  })

  it('raises a low-stock alert at or below the reorder point', () => {
    const f = forecastInventoryItem({ ...ITEM, quantity: 44 }, usageDays(VARIED), TODAY)
    expect(f.alertLevel).toBe('low')
    expect(f.recommendedRestock).toBe(80) // 116 - 44 = 72 -> pack of 10
    expect(f.reason).toMatch(/reorder point \(46 Reams\)/)
  })

  it('raises a critical alert when stockout arrives within the lead time', () => {
    const f = forecastInventoryItem({ ...ITEM, quantity: 40 }, usageDays(VARIED), TODAY)
    expect(f.daysUntilStockout).toBeCloseTo(4, 5)
    expect(f.alertLevel).toBe('critical')
    expect(f.recommendedRestock).toBe(80) // 116 - 40 = 76 -> pack of 10
    expect(f.reason).toMatch(/before the 4-day supplier lead time/)
  })

  it('marks zero stock as critical and out of stock', () => {
    const f = forecastInventoryItem({ ...ITEM, quantity: 0 }, usageDays(VARIED), TODAY)
    expect(f.alertLevel).toBe('critical')
    expect(f.daysUntilStockout).toBe(0)
    expect(formatDaysUntilStockout(f.daysUntilStockout, 0)).toBe('Out of stock')
    expect(f.reason).toMatch(/Out of stock at Scranton Warehouse/)
    expect(f.recommendedRestock).toBe(120)
  })

  it('ignores usage outside the 14-day window and other items', () => {
    const old: InventoryUsage = {
      id: 99,
      item_id: 'item-1',
      usage_date: '2025-12-01',
      quantity_used: 500,
      created_by: null,
      created_at: '2025-12-01T00:00:00Z',
    }
    const other = usageDays([9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9, 9], 'item-2')
    const f = forecastInventoryItem({ ...ITEM, quantity: 50 }, [...usageDays(VARIED), old, ...other], TODAY)
    expect(f.totalUsage).toBe(140)
    expect(f.avgDailyDemand).toBeCloseTo(10, 5)
  })
})

describe('Checkpoint 2 — ranking and warehouse summary', () => {
  it('sorts critical first, then low, then healthy', () => {
    const items: InventoryItem[] = [
      { ...ITEM, id: 'healthy', sku: 'H', quantity: 500, warehouse: 'New York Warehouse' },
      { ...ITEM, id: 'low', sku: 'L', quantity: 44, warehouse: 'New York Warehouse' },
      { ...ITEM, id: 'critical', sku: 'C', quantity: 10, warehouse: 'Scranton Warehouse' },
    ]
    const usage = (id: string) => usageDays(VARIED, id)
    const ranked = rankInventoryForecasts(items, [...usage('healthy'), ...usage('low'), ...usage('critical')], TODAY)
    expect(ranked.map((f) => f.item.id)).toEqual(['critical', 'low', 'healthy'])
    const levels: StockAlertLevel[] = ranked.map((f) => f.alertLevel)
    expect(levels).toEqual(['critical', 'low', 'healthy'])
  })

  it('summarizes alerts per warehouse', () => {
    const items: InventoryItem[] = [
      { ...ITEM, id: 'a', sku: 'A', quantity: 10, warehouse: 'Scranton Warehouse' },
      { ...ITEM, id: 'b', sku: 'B', quantity: 500, warehouse: 'Scranton Warehouse' },
      { ...ITEM, id: 'c', sku: 'C', quantity: 44, warehouse: 'New York Warehouse' },
    ]
    const usage = (id: string) => usageDays(VARIED, id)
    const forecasts = rankInventoryForecasts(items, [...usage('a'), ...usage('b'), ...usage('c')], TODAY)
    const summary = summarizeWarehouses(forecasts)
    expect(summary).toEqual([
      { warehouse: 'New York Warehouse', total: 1, critical: 0, low: 1, healthy: 0 },
      { warehouse: 'Scranton Warehouse', total: 2, critical: 1, low: 0, healthy: 1 },
    ])
  })
})

describe('formatDaysUntilStockout', () => {
  it('formats days for display', () => {
    expect(formatDaysUntilStockout(null, 10)).toBe('No demand data')
    expect(formatDaysUntilStockout(0, 0)).toBe('Out of stock')
    expect(formatDaysUntilStockout(0.4, 4)).toBe('<1 day')
    expect(formatDaysUntilStockout(1.234, 20)).toBe('1.2 days')
    expect(formatDaysUntilStockout(12.6, 200)).toBe('13 days')
  })
})
