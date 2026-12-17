'use client'

import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Minus,
  PackageSearch,
  Plus,
  RefreshCw,
  Trash2,
  TrendingDown,
  Warehouse,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  createInventoryItem,
  deleteInventoryItem,
  listInventory,
  listInventoryUsage,
  listSuppliers,
  logInventoryUsage,
  setInventoryQuantity,
} from '@/lib/api'
import {
  formatDaysUntilStockout,
  localDateKey,
  rankInventoryForecasts,
  summarizeWarehouses,
  type InventoryForecast,
  type StockAlertLevel,
} from '@/lib/inventory-forecast'
import type { InventoryItem, InventoryUsage, Supplier } from '@/lib/types'
import { cn } from '@/lib/utils'

const WAREHOUSES = ['Scranton Warehouse', 'New York Warehouse']
const LEAD_TIMES = ['1', '2', '3', '4', '5', '7', '10']

const ALERT_LABELS: Record<StockAlertLevel, string> = {
  critical: 'CRITICAL',
  low: 'LOW',
  healthy: 'HEALTHY',
}

export function InventoryPanel() {
  const [items, setItems] = useState<InventoryItem[]>([])
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [usage, setUsage] = useState<InventoryUsage[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [warehouseFilter, setWarehouseFilter] = useState('all')
  const [alertFilter, setAlertFilter] = useState('all')
  const [query, setQuery] = useState('')

  // Add item form
  const [name, setName] = useState('')
  const [sku, setSku] = useState('')
  const [quantity, setQuantity] = useState('0')
  const [unit, setUnit] = useState('Reams')
  const [reorder, setReorder] = useState('20')
  const [warehouse, setWarehouse] = useState(WAREHOUSES[0])
  const [leadTime, setLeadTime] = useState('3')
  const [packSize, setPackSize] = useState('1')
  const [supplierId, setSupplierId] = useState('')

  // Daily usage form
  const [usageItemId, setUsageItemId] = useState('')
  const [usageDate, setUsageDate] = useState(() => localDateKey(new Date()))
  const [usageQty, setUsageQty] = useState('0')
  const [usageBusy, setUsageBusy] = useState(false)

  const [restockingId, setRestockingId] = useState<string | null>(null)

  const showNotice = useCallback((text: string) => {
    setNotice(text)
    window.setTimeout(() => setNotice((cur) => (cur === text ? null : cur)), 6000)
  }, [])

  const load = useCallback(async () => {
    try {
      const [inv, sup, use] = await Promise.all([
        listInventory(),
        listSuppliers(),
        listInventoryUsage(),
      ])
      setItems(inv)
      setSuppliers(sup)
      setUsage(use)
      setUsageItemId((prev) => prev || inv[0]?.id || '')
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load inventory')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const forecasts = useMemo(() => rankInventoryForecasts(items, usage), [items, usage])
  const summaries = useMemo(() => summarizeWarehouses(forecasts), [forecasts])

  const warehouseOptions = useMemo(() => {
    const all = new Set(WAREHOUSES)
    for (const item of items) all.add(item.warehouse || 'Scranton Warehouse')
    return [...all].sort()
  }, [items])

  const counts = useMemo(
    () => ({
      critical: forecasts.filter((f) => f.alertLevel === 'critical').length,
      low: forecasts.filter((f) => f.alertLevel === 'low').length,
      healthy: forecasts.filter((f) => f.alertLevel === 'healthy').length,
    }),
    [forecasts],
  )

  const alerts = useMemo(
    () => forecasts.filter((f) => f.alertLevel !== 'healthy'),
    [forecasts],
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return forecasts.filter((f) => {
      if (warehouseFilter !== 'all' && f.warehouse !== warehouseFilter) return false
      if (alertFilter !== 'all' && f.alertLevel !== alertFilter) return false
      if (q && !`${f.item.name} ${f.item.sku}`.toLowerCase().includes(q)) return false
      return true
    })
  }, [forecasts, warehouseFilter, alertFilter, query])

  const supplierName = (id: string | null) => suppliers.find((s) => s.id === id)?.name ?? '—'

  async function adjust(item: InventoryItem, delta: number) {
    const next = Math.max(0, item.quantity + delta)
    setError(null)
    setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, quantity: next } : i)))
    try {
      const updated = await setInventoryQuantity(item.id, next)
      setItems((prev) => prev.map((i) => (i.id === item.id ? updated : i)))
    } catch (err) {
      setItems((prev) => prev.map((i) => (i.id === item.id ? item : i)))
      setError(err instanceof Error ? err.message : 'Could not update quantity')
    }
  }

  async function restock(forecast: InventoryForecast) {
    if (forecast.recommendedRestock <= 0) return
    setError(null)
    setRestockingId(forecast.item.id)
    try {
      const updated = await setInventoryQuantity(
        forecast.item.id,
        forecast.item.quantity + forecast.recommendedRestock,
      )
      setItems((prev) => prev.map((i) => (i.id === forecast.item.id ? updated : i)))
      showNotice(
        `Restocked ${forecast.item.name} at ${forecast.warehouse}: +${forecast.recommendedRestock} ${forecast.item.unit}.`,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not apply restock')
    } finally {
      setRestockingId(null)
    }
  }

  async function remove(item: InventoryItem) {
    if (!window.confirm(`Delete inventory item "${item.name}" at ${item.warehouse}?`)) return
    setError(null)
    try {
      await deleteInventoryItem(item.id)
      setItems((prev) => prev.filter((i) => i.id !== item.id))
      setUsage((prev) => prev.filter((u) => u.item_id !== item.id))
      if (usageItemId === item.id) setUsageItemId('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete item')
    }
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    const qty = Number(quantity)
    const rl = Number(reorder)
    const lt = Number(leadTime)
    const pack = Number(packSize)
    if (!name.trim() || !sku.trim()) {
      setError('Name and SKU are required.')
      return
    }
    if (!Number.isInteger(qty) || qty < 0 || !Number.isInteger(rl) || rl < 0) {
      setError('Quantity and reorder level must be whole numbers of 0 or more.')
      return
    }
    if (!Number.isInteger(lt) || lt < 0 || lt > 60) {
      setError('Lead time must be a whole number from 0 to 60 days.')
      return
    }
    if (!Number.isInteger(pack) || pack < 1) {
      setError('Pack size must be a whole number of 1 or more.')
      return
    }
    setBusy(true)
    try {
      const created = await createInventoryItem({
        name: name.trim(),
        sku: sku.trim().toUpperCase(),
        quantity: qty,
        unit: unit.trim() || 'units',
        reorder_level: rl,
        warehouse: warehouse.trim() || WAREHOUSES[0],
        lead_time_days: lt,
        pack_size: pack,
        supplier_id: supplierId || null,
      })
      setItems((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)))
      setUsageItemId((prev) => prev || created.id)
      setName('')
      setSku('')
      setQuantity('0')
      setSupplierId('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add item')
    } finally {
      setBusy(false)
    }
  }

  async function handleLogUsage(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    const qty = Number(usageQty)
    if (!usageItemId) {
      setError('Choose an item to log usage.')
      return
    }
    if (!usageDate) {
      setError('Choose a usage date.')
      return
    }
    if (!Number.isInteger(qty) || qty < 0) {
      setError('Usage must be a whole number of 0 or more.')
      return
    }
    setUsageBusy(true)
    try {
      const saved = await logInventoryUsage({
        itemId: usageItemId,
        usageDate,
        quantityUsed: qty,
      })
      setUsage((prev) => [
        ...prev.filter((u) => !(u.item_id === saved.item_id && u.usage_date === saved.usage_date)),
        saved,
      ])
      setUsageQty('0')
      const item = items.find((i) => i.id === saved.item_id)
      showNotice(`Usage saved for ${item?.name ?? 'item'} on ${saved.usage_date}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save usage')
    } finally {
      setUsageBusy(false)
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1.5">
          <span className="w-fit rounded-sm bg-primary px-2 py-0.5 font-mono text-[10px] font-semibold tracking-widest text-primary-foreground uppercase">
            Checkpoint 2
          </span>
          <h2 className="text-base font-semibold tracking-tight">
            Inventory Shortage Prediction &amp; Restocking Recommendations
          </h2>
          <p className="max-w-3xl text-xs leading-relaxed text-muted-foreground">
            Deterministic forecast from the last 14 days of daily usage. It computes average daily
            demand, safety stock, reorder point, days until stockout and a pack-rounded restock
            quantity for each product and warehouse.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load}>
          <RefreshCw className="size-3.5" aria-hidden="true" />
          Refresh
        </Button>
      </div>

      {notice && (
        <p role="status" className="rounded-md border border-primary/25 bg-primary/10 px-3 py-2 text-xs text-primary">
          {notice}
        </p>
      )}

      {error && (
        <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      )}

      {loading ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          Loading inventory forecasts…
        </p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <SummaryCard
              icon={<AlertTriangle className="size-4" aria-hidden="true" />}
              label="Critical stock alerts"
              value={counts.critical}
              tone="critical"
              hint="Stockout before supplier lead time"
            />
            <SummaryCard
              icon={<TrendingDown className="size-4" aria-hidden="true" />}
              label="Low stock alerts"
              value={counts.low}
              tone="warning"
              hint="At or below reorder point"
            />
            <SummaryCard
              icon={<PackageSearch className="size-4" aria-hidden="true" />}
              label="Products monitored"
              value={forecasts.length}
              tone="neutral"
              hint={`${counts.healthy} healthy`}
            />
            <SummaryCard
              icon={<Warehouse className="size-4" aria-hidden="true" />}
              label="Warehouses"
              value={summaries.length}
              tone="neutral"
              hint="Scranton and New York"
            />
          </div>

          {summaries.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {summaries.map((s) => (
                <button
                  key={s.warehouse}
                  type="button"
                  onClick={() =>
                    setWarehouseFilter((cur) => (cur === s.warehouse ? 'all' : s.warehouse))
                  }
                  className={cn(
                    'rounded-md border px-2.5 py-1.5 text-left text-[11px] transition-colors',
                    warehouseFilter === s.warehouse
                      ? 'border-foreground bg-foreground text-background'
                      : 'border-border bg-muted/30 hover:border-foreground/40',
                  )}
                >
                  <span className="font-medium">{s.warehouse}</span>
                  <span className="ml-2 font-mono">
                    {s.total} SKUs · {s.critical} critical · {s.low} low
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-col gap-2 rounded-md border border-destructive/25 bg-destructive/5 p-3">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold">
              <AlertTriangle className="size-3.5 text-destructive" aria-hidden="true" />
              Stock alerts ({alerts.length})
            </h3>
            {alerts.length === 0 ? (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <CheckCircle2 className="size-3.5 text-primary" aria-hidden="true" />
                No shortages predicted. All products are above their reorder points.
              </p>
            ) : (
              <ul className="grid grid-cols-1 gap-2 lg:grid-cols-2">
                {alerts.map((f) => (
                  <li
                    key={f.item.id}
                    className={cn(
                      'flex items-start justify-between gap-3 rounded-md border bg-card p-2.5',
                      f.alertLevel === 'critical' ? 'border-destructive/40' : 'border-warning/50',
                    )}
                  >
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <AlertChip level={f.alertLevel} />
                        <span className="text-xs font-medium">{f.item.name}</span>
                        <span className="font-mono text-[10px] text-muted-foreground">
                          {f.warehouse} · {f.item.sku}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground">{f.reason}</p>
                      <p className="text-[11px] font-medium">{f.recommendation}</p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="shrink-0"
                      disabled={restockingId === f.item.id}
                      onClick={() => restock(f)}
                    >
                      {restockingId === f.item.id
                        ? 'Saving…'
                        : `Restock +${f.recommendedRestock}`}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Filters */}
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex min-w-40 flex-1 flex-col gap-1">
              <label htmlFor="inventory-search" className="text-[11px] font-medium text-muted-foreground">
                Search product or SKU
              </label>
              <Input
                id="inventory-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="e.g. Copy Paper or DT-A4"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="warehouse-filter" className="text-[11px] font-medium text-muted-foreground">
                Warehouse
              </label>
              <NativeSelect
                id="warehouse-filter"
                value={warehouseFilter}
                onChange={(e) => setWarehouseFilter(e.target.value)}
              >
                <option value="all">All warehouses</option>
                {warehouseOptions.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="alert-filter" className="text-[11px] font-medium text-muted-foreground">
                Stock status
              </label>
              <NativeSelect
                id="alert-filter"
                value={alertFilter}
                onChange={(e) => setAlertFilter(e.target.value)}
              >
                <option value="all">All statuses</option>
                <option value="critical">Critical</option>
                <option value="low">Low</option>
                <option value="healthy">Healthy</option>
              </NativeSelect>
            </div>
          </div>

          {/* Add item */}
          <form
            onSubmit={handleAdd}
            className="grid grid-cols-2 gap-2 rounded-md border bg-muted/30 p-3 lg:grid-cols-8"
          >
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Item name"
              required
              aria-label="Item name"
              className="col-span-2"
            />
            <Input
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              placeholder="SKU"
              required
              aria-label="SKU"
            />
            <Input
              type="number"
              min={0}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder="Qty"
              aria-label="Quantity"
            />
            <Input
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="Unit"
              aria-label="Unit"
            />
            <Input
              type="number"
              min={0}
              value={reorder}
              onChange={(e) => setReorder(e.target.value)}
              placeholder="Manual reorder"
              aria-label="Manual reorder level"
            />
            <NativeSelect
              value={warehouse}
              onChange={(e) => setWarehouse(e.target.value)}
              aria-label="Warehouse"
            >
              {warehouseOptions.map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </NativeSelect>
            <NativeSelect
              value={leadTime}
              onChange={(e) => setLeadTime(e.target.value)}
              aria-label="Lead time in days"
            >
              {LEAD_TIMES.map((d) => (
                <option key={d} value={d}>
                  Lead {d}d
                </option>
              ))}
            </NativeSelect>
            <Input
              type="number"
              min={1}
              value={packSize}
              onChange={(e) => setPackSize(e.target.value)}
              placeholder="Pack size"
              aria-label="Pack size"
            />
            <NativeSelect
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              aria-label="Supplier"
              className="col-span-2"
            >
              <option value="">No supplier</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </NativeSelect>
            <Button type="submit" disabled={busy} className="col-span-2 lg:col-span-5">
              <Plus className="size-4" aria-hidden="true" />
              {busy ? 'Adding…' : 'Add item'}
            </Button>
          </form>

          {/* Usage logging */}
          <form
            onSubmit={handleLogUsage}
            className="grid grid-cols-2 gap-2 rounded-md border bg-muted/30 p-3 lg:grid-cols-6"
          >
            <div className="col-span-2 flex items-center gap-1.5 text-xs font-semibold lg:col-span-6">
              <ClipboardList className="size-3.5 text-muted-foreground" aria-hidden="true" />
              Log daily usage (feeds the demand forecast)
            </div>
            <NativeSelect
              value={usageItemId}
              onChange={(e) => setUsageItemId(e.target.value)}
              aria-label="Usage item"
              className="col-span-2"
            >
              <option value="">Choose item…</option>
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} · {i.warehouse}
                </option>
              ))}
            </NativeSelect>
            <Input
              type="date"
              value={usageDate}
              onChange={(e) => setUsageDate(e.target.value)}
              aria-label="Usage date"
            />
            <Input
              type="number"
              min={0}
              value={usageQty}
              onChange={(e) => setUsageQty(e.target.value)}
              placeholder="Used"
              aria-label="Quantity used"
            />
            <Button type="submit" disabled={usageBusy || items.length === 0} className="col-span-2">
              {usageBusy ? 'Saving…' : 'Save usage'}
            </Button>
          </form>

          {filtered.length === 0 ? (
            <p className="rounded-md border border-dashed py-8 text-center text-sm text-muted-foreground">
              {items.length === 0
                ? 'No inventory items yet. Add the first item above.'
                : 'No products match these filters.'}
            </p>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50 hover:bg-muted/50">
                    <TableHead className="pl-4">Product</TableHead>
                    <TableHead>Warehouse</TableHead>
                    <TableHead>Stock</TableHead>
                    <TableHead>Avg daily demand</TableHead>
                    <TableHead>Days to stockout</TableHead>
                    <TableHead>Reorder point</TableHead>
                    <TableHead>Restock recommendation</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Supplier</TableHead>
                    <TableHead className="pr-4" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((f) => {
                    const item = f.item
                    return (
                      <TableRow
                        key={item.id}
                        className={cn(
                          f.alertLevel === 'critical' && 'bg-destructive/5',
                          f.alertLevel === 'low' && 'bg-warning/10',
                        )}
                      >
                        <TableCell className="pl-4">
                          <div className="flex flex-col gap-0.5">
                            <span className="font-medium">{item.name}</span>
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {item.sku}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">{f.warehouse}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <Button
                              variant="outline"
                              size="icon-xs"
                              onClick={() => adjust(item, -1)}
                              disabled={item.quantity <= 0}
                              aria-label={`Decrease ${item.name} quantity`}
                            >
                              <Minus className="size-3" />
                            </Button>
                            <span className="min-w-16 text-center font-mono text-xs font-medium">
                              {item.quantity} {item.unit}
                            </span>
                            <Button
                              variant="outline"
                              size="icon-xs"
                              onClick={() => adjust(item, 1)}
                              aria-label={`Increase ${item.name} quantity`}
                            >
                              <Plus className="size-3" />
                            </Button>
                          </div>
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {f.avgDailyDemand > 0 ? (
                            <>
                              {f.avgDailyDemand.toFixed(1)}{' '}
                              <span className="text-[10px] text-muted-foreground">
                                {item.unit}/day
                              </span>
                            </>
                          ) : (
                            <span className="text-muted-foreground">No usage data</span>
                          )}
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          <span
                            className={cn(
                              f.alertLevel === 'critical' && 'font-semibold text-destructive',
                              f.alertLevel === 'low' && 'font-semibold text-warning-foreground',
                            )}
                          >
                            {formatDaysUntilStockout(f.daysUntilStockout, item.quantity)}
                          </span>
                          <div className="text-[10px] text-muted-foreground">
                            Lead time {item.lead_time_days}d
                          </div>
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {f.reorderPoint} {item.unit}
                          <div className="text-[10px] text-muted-foreground">
                            {f.reorderPointSource === 'formula'
                              ? `formula · safety stock ${f.safetyStock}`
                              : 'manual reorder level'}
                          </div>
                        </TableCell>
                        <TableCell>
                          {f.recommendedRestock > 0 ? (
                            <div className="flex flex-col gap-1">
                              <span className="font-mono text-xs font-semibold">
                                Order {f.recommendedRestock} {item.unit}
                              </span>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 w-fit px-2 text-[11px]"
                                disabled={restockingId === item.id}
                                onClick={() => restock(f)}
                              >
                                {restockingId === item.id
                                  ? 'Saving…'
                                  : `Apply +${f.recommendedRestock}`}
                              </Button>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">No order needed</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <AlertChip level={f.alertLevel} />
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {supplierName(item.supplier_id)}
                        </TableCell>
                        <TableCell className="pr-4 text-right">
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => remove(item)}
                            aria-label={`Delete ${item.name}`}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </>
      )}
    </section>
  )
}

function AlertChip({ level }: { level: StockAlertLevel }) {
  return (
    <span
      className={cn(
        'w-fit rounded-sm px-1.5 py-0.5 font-mono text-[9px] font-semibold',
        level === 'critical' && 'bg-destructive text-white',
        level === 'low' && 'bg-warning text-warning-foreground',
        level === 'healthy' && 'bg-primary/15 text-primary',
      )}
    >
      {ALERT_LABELS[level]}
    </span>
  )
}

function SummaryCard({
  icon,
  label,
  value,
  hint,
  tone,
}: {
  icon: React.ReactNode
  label: string
  value: number
  hint: string
  tone: 'critical' | 'warning' | 'neutral'
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-1 rounded-md border p-3',
        tone === 'critical' && 'border-destructive/30 bg-destructive/5',
        tone === 'warning' && 'border-warning/40 bg-warning/10',
        tone === 'neutral' && 'bg-muted/30',
      )}
    >
      <span className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
        {icon}
        {label}
      </span>
      <span
        className={cn(
          'font-mono text-2xl font-semibold tracking-tight',
          tone === 'critical' && 'text-destructive',
        )}
      >
        {value}
      </span>
      <span className="text-[10px] text-muted-foreground">{hint}</span>
    </div>
  )
}
