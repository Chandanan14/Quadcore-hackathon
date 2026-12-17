'use client'

import { Minus, Plus, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/ui/native-select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  createInventoryItem,
  deleteInventoryItem,
  listInventory,
  listSuppliers,
  setInventoryQuantity,
} from '@/lib/api'
import type { InventoryItem, Supplier } from '@/lib/types'
import { cn } from '@/lib/utils'

export function InventoryPanel() {
  const [items, setItems] = useState<InventoryItem[]>([])
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [name, setName] = useState('')
  const [sku, setSku] = useState('')
  const [quantity, setQuantity] = useState('0')
  const [unit, setUnit] = useState('Reams')
  const [reorder, setReorder] = useState('20')
  const [supplierId, setSupplierId] = useState('')

  const load = useCallback(async () => {
    try {
      const [inv, sup] = await Promise.all([listInventory(), listSuppliers()])
      setItems(inv)
      setSuppliers(sup)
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

  async function remove(item: InventoryItem) {
    if (!window.confirm(`Delete inventory item "${item.name}"?`)) return
    setError(null)
    try {
      await deleteInventoryItem(item.id)
      setItems((prev) => prev.filter((i) => i.id !== item.id))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete item')
    }
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    const qty = Number(quantity)
    const rl = Number(reorder)
    if (!name.trim() || !sku.trim()) {
      setError('Name and SKU are required.')
      return
    }
    if (!Number.isInteger(qty) || qty < 0 || !Number.isInteger(rl) || rl < 0) {
      setError('Quantity and reorder level must be whole numbers of 0 or more.')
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
        supplier_id: supplierId || null,
      })
      setItems((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)))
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

  const lowStock = items.filter((i) => i.quantity <= i.reorder_level).length
  const supplierName = (id: string | null) => suppliers.find((s) => s.id === id)?.name ?? '—'

  return (
    <section className="flex flex-col gap-4 rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">Inventory</h2>
          <p className="text-xs text-muted-foreground">
            {items.length} SKUs · {lowStock} at or below reorder level
          </p>
        </div>
      </div>

      <form onSubmit={handleAdd} className="grid grid-cols-2 gap-2 rounded-md border bg-muted/30 p-3 lg:grid-cols-7">
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Item name" required aria-label="Item name" className="col-span-2" />
        <Input value={sku} onChange={(e) => setSku(e.target.value)} placeholder="SKU" required aria-label="SKU" />
        <Input type="number" min={0} value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="Qty" aria-label="Quantity" />
        <Input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="Unit" aria-label="Unit" />
        <Input type="number" min={0} value={reorder} onChange={(e) => setReorder(e.target.value)} placeholder="Reorder at" aria-label="Reorder level" />
        <NativeSelect value={supplierId} onChange={(e) => setSupplierId(e.target.value)} aria-label="Supplier">
          <option value="">No supplier</option>
          {suppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </NativeSelect>
        <Button type="submit" disabled={busy} className="col-span-2 lg:col-span-7">
          <Plus className="size-4" aria-hidden="true" />
          {busy ? 'Adding…' : 'Add item'}
        </Button>
      </form>

      {error && (
        <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      )}

      {loading ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Loading inventory…</p>
      ) : items.length === 0 ? (
        <p className="rounded-md border border-dashed py-8 text-center text-sm text-muted-foreground">
          No inventory items yet. Add the first item above.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50 hover:bg-muted/50">
                <TableHead className="pl-4">Item</TableHead>
                <TableHead>SKU</TableHead>
                <TableHead>Quantity</TableHead>
                <TableHead>Reorder level</TableHead>
                <TableHead>Supplier</TableHead>
                <TableHead className="pr-4" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => {
                const low = item.quantity <= item.reorder_level
                return (
                  <TableRow key={item.id} className={cn(low && 'bg-warning/10')}>
                    <TableCell className="pl-4 font-medium">{item.name}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">{item.sku}</TableCell>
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
                        {low && (
                          <span className="ml-1 rounded-sm bg-warning px-1.5 py-0.5 font-mono text-[9px] font-semibold text-warning-foreground">
                            LOW
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{item.reorder_level}</TableCell>
                    <TableCell className="text-muted-foreground">{supplierName(item.supplier_id)}</TableCell>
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
    </section>
  )
}
