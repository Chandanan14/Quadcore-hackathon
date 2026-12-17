import type { InventoryItem, InventoryUsage } from './types'

/**
 * Checkpoint 2 — Inventory Shortage Prediction & Restocking Recommendations.
 * Deterministic MVP forecast based on the last 14 days of daily usage.
 */
export const DEMAND_WINDOW_DAYS = 14
export const REVIEW_PERIOD_DAYS = 7
export const SAFETY_Z = 1.65 // ~95% service level

export type StockAlertLevel = 'critical' | 'low' | 'healthy'

export interface InventoryForecast {
  item: InventoryItem
  warehouse: string
  avgDailyDemand: number
  demandWindowDays: number
  totalUsage: number
  demandStdDev: number
  safetyStock: number
  reorderPoint: number
  reorderPointSource: 'formula' | 'manual'
  daysUntilStockout: number | null
  targetStock: number
  recommendedRestock: number
  alertLevel: StockAlertLevel
  reason: string
  recommendation: string
}

export function localDateKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function roundUpToPack(quantity: number, packSize: number): number {
  const pack = Math.max(1, Math.round(packSize || 1))
  return Math.ceil(quantity / pack) * pack
}

export function formatDaysUntilStockout(days: number | null, quantity: number): string {
  if (quantity <= 0) return 'Out of stock'
  if (days === null) return 'No demand data'
  if (days < 1) return '<1 day'
  if (days < 10) return `${days.toFixed(1)} days`
  return `${Math.round(days)} days`
}

/** Calculate avg daily demand, safety stock, reorder point, days to stockout and restock quantity. */
export function forecastInventoryItem(
  item: InventoryItem,
  usage: InventoryUsage[],
  today: Date = new Date()
): InventoryForecast {
  const warehouse = item.warehouse || 'Scranton Warehouse'
  const leadTime = Math.max(0, Math.round(item.lead_time_days ?? 3))
  const packSize = Math.max(1, Math.round(item.pack_size ?? 1))
  const quantity = Math.max(0, item.quantity)

  // Daily usage map for this item inside the lookback window.
  const itemUsage = new Map<string, number>()
  for (const row of usage) {
    if (row.item_id !== item.id) continue
    itemUsage.set(row.usage_date, (itemUsage.get(row.usage_date) ?? 0) + Math.max(0, row.quantity_used))
  }

  const dayKeys: string[] = []
  for (let i = DEMAND_WINDOW_DAYS - 1; i >= 0; i--) {
    const d = new Date(today)
    d.setDate(today.getDate() - i)
    dayKeys.push(localDateKey(d))
  }

  let firstWithData = -1
  for (let i = 0; i < dayKeys.length; i++) {
    if (itemUsage.has(dayKeys[i])) {
      firstWithData = i
      break
    }
  }

  if (firstWithData === -1) {
    // No usage history: fall back to the manual reorder level.
    const reorderPoint = Math.max(0, Math.round(item.reorder_level))
    const alertLevel: StockAlertLevel =
      quantity <= 0 ? 'critical' : quantity <= reorderPoint ? 'low' : 'healthy'
    const targetStock = Math.max(reorderPoint * 2, packSize)
    const recommendedRestock =
      alertLevel === 'healthy' ? 0 : roundUpToPack(Math.max(targetStock - quantity, packSize), packSize)
    return {
      item,
      warehouse,
      avgDailyDemand: 0,
      demandWindowDays: 0,
      totalUsage: 0,
      demandStdDev: 0,
      safetyStock: 0,
      reorderPoint,
      reorderPointSource: 'manual',
      daysUntilStockout: null,
      targetStock,
      recommendedRestock,
      alertLevel,
      reason:
        alertLevel === 'healthy'
          ? 'No usage recorded in the last 14 days. Stock is above the manual reorder level.'
          : 'No usage recorded in the last 14 days. Alert uses the manual reorder level.',
      recommendation:
        alertLevel === 'healthy'
          ? `No restock needed. Manual reorder level is ${reorderPoint} ${item.unit}.`
          : `Order ${recommendedRestock} ${item.unit} to restore stock to ${targetStock} ${item.unit}.`,
    }
  }

  const daily = dayKeys.slice(firstWithData).map((key) => itemUsage.get(key) ?? 0)
  const windowDays = daily.length
  const totalUsage = daily.reduce((sum, n) => sum + n, 0)
  const avgDailyDemand = totalUsage / windowDays
  const variance = daily.reduce((sum, n) => sum + (n - avgDailyDemand) ** 2, 0) / windowDays
  const demandStdDev = Math.sqrt(variance)

  const safetyStock = Math.ceil(SAFETY_Z * demandStdDev * Math.sqrt(leadTime))
  const reorderPoint = Math.ceil(avgDailyDemand * leadTime + safetyStock)
  const targetStock = Math.ceil(avgDailyDemand * (leadTime + REVIEW_PERIOD_DAYS) + safetyStock)
  const daysUntilStockout = quantity > 0 && avgDailyDemand > 0 ? quantity / avgDailyDemand : quantity <= 0 ? 0 : null

  let alertLevel: StockAlertLevel = 'healthy'
  if (quantity <= 0 || (daysUntilStockout !== null && daysUntilStockout <= leadTime)) {
    alertLevel = 'critical'
  } else if (quantity <= reorderPoint) {
    alertLevel = 'low'
  }

  const recommendedRestock =
    alertLevel === 'healthy'
      ? 0
      : roundUpToPack(Math.max(targetStock - quantity, packSize), packSize)

  let reason: string
  if (quantity <= 0) {
    reason = `Out of stock at ${warehouse}. Average demand is ${avgDailyDemand.toFixed(1)} ${item.unit} per day.`
  } else if (alertLevel === 'critical') {
    reason = `Stockout expected in ${formatDaysUntilStockout(daysUntilStockout, quantity)} — before the ${leadTime}-day supplier lead time.`
  } else if (alertLevel === 'low') {
    reason = `Stock is at or below the reorder point (${reorderPoint} ${item.unit}).`
  } else {
    reason = `Stock covers ${formatDaysUntilStockout(daysUntilStockout, quantity)} of demand.`
  }

  const recommendation =
    alertLevel === 'healthy'
      ? `No restock needed. Reorder point is ${reorderPoint} ${item.unit}.`
      : `Order ${recommendedRestock} ${item.unit} now (target ${targetStock} ${item.unit}, pack of ${packSize}).`

  return {
    item,
    warehouse,
    avgDailyDemand,
    demandWindowDays: windowDays,
    totalUsage,
    demandStdDev,
    safetyStock,
    reorderPoint,
    reorderPointSource: 'formula',
    daysUntilStockout,
    targetStock,
    recommendedRestock,
    alertLevel,
    reason,
    recommendation,
  }
}

const ALERT_ORDER: Record<StockAlertLevel, number> = { critical: 0, low: 1, healthy: 2 }

/** Forecast every item and sort the most urgent first. */
export function rankInventoryForecasts(
  items: InventoryItem[],
  usage: InventoryUsage[],
  today: Date = new Date()
): InventoryForecast[] {
  return items
    .map((item) => forecastInventoryItem(item, usage, today))
    .sort((a, b) => {
      const order = ALERT_ORDER[a.alertLevel] - ALERT_ORDER[b.alertLevel]
      if (order !== 0) return order
      const aDays = a.daysUntilStockout ?? Number.POSITIVE_INFINITY
      const bDays = b.daysUntilStockout ?? Number.POSITIVE_INFINITY
      if (aDays !== bDays) return aDays - bDays
      return a.item.name.localeCompare(b.item.name) || a.warehouse.localeCompare(b.warehouse)
    })
}

export interface WarehouseSummary {
  warehouse: string
  total: number
  critical: number
  low: number
  healthy: number
}

export function summarizeWarehouses(forecasts: InventoryForecast[]): WarehouseSummary[] {
  const map = new Map<string, WarehouseSummary>()
  for (const f of forecasts) {
    const row =
      map.get(f.warehouse) ??
      { warehouse: f.warehouse, total: 0, critical: 0, low: 0, healthy: 0 }
    row.total += 1
    row[f.alertLevel] += 1
    map.set(f.warehouse, row)
  }
  return [...map.values()].sort((a, b) => a.warehouse.localeCompare(b.warehouse))
}
