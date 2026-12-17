'use client'

import { Filter, Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { UI_STATUSES, type UiShipment, type UiStatus } from '@/lib/shipment-view'
import { cn } from '@/lib/utils'
import { StatusBadge } from '../status-badge'

type FilterValue = 'All' | UiStatus

export function ShipmentsTable({
  shipments,
  onInspect,
  onNew,
}: {
  shipments: UiShipment[]
  onInspect: (shipment: UiShipment) => void
  onNew: () => void
}) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<FilterValue>('All')

  const counts = useMemo(() => {
    const c: Record<string, number> = { All: shipments.length }
    for (const s of shipments) c[s.status] = (c[s.status] ?? 0) + 1
    return c
  }, [shipments])

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return shipments.filter((s) => {
      if (filter !== 'All' && s.status !== filter) return false
      if (!q) return true
      return [s.id, s.client, s.driver, s.vehicle, s.address, s.origin].some((f) =>
        f.toLowerCase().includes(q),
      )
    })
  }, [shipments, query, filter])

  return (
    <section aria-labelledby="shipments-title" className="flex flex-col overflow-hidden rounded-lg border bg-card">
      <div className="flex flex-col gap-3 border-b px-4 py-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col">
          <h2 id="shipments-title" className="text-sm font-semibold">
            Active Shipments
          </h2>
          <span className="text-xs text-muted-foreground">
            Select a row to inspect manifest, driver, and live position.
          </span>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative w-full md:w-64">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search ID, client, driver…"
              aria-label="Search shipments"
              className="pl-8"
            />
          </div>
          <Button size="sm" onClick={onNew} className="shrink-0">
            <Plus className="size-3.5" aria-hidden="true" />
            New shipment
          </Button>
        </div>
      </div>

      <div
        className="flex items-center gap-2 overflow-x-auto border-b px-4 py-2.5"
        role="tablist"
        aria-label="Filter by status"
      >
        <Filter className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        {(['All', ...UI_STATUSES] as FilterValue[]).map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={filter === f}
            onClick={() => setFilter(f)}
            className={cn(
              'flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
              filter === f
                ? 'border-foreground bg-foreground text-background'
                : 'border-border bg-card text-muted-foreground hover:text-foreground',
            )}
          >
            {f}
            <span className="font-mono text-[10px] opacity-70">{counts[f] ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50 hover:bg-muted/50">
              <TableHead className="pl-4">Tracking ID</TableHead>
              <TableHead>Client</TableHead>
              <TableHead className="hidden md:table-cell">Driver / Unit</TableHead>
              <TableHead className="text-right">Reams</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="hidden lg:table-cell">Progress</TableHead>
              <TableHead className="pr-4">ETA</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-sm text-muted-foreground">
                  {shipments.length === 0
                    ? 'No shipments yet. Create the first shipment to get started.'
                    : 'No shipments match the current filters.'}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((s) => (
                <TableRow
                  key={s.dbId}
                  tabIndex={0}
                  onClick={() => onInspect(s)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      onInspect(s)
                    }
                  }}
                  className="cursor-pointer focus-visible:bg-muted focus-visible:outline-none"
                  aria-label={`Inspect shipment ${s.id}`}
                >
                  <TableCell className="pl-4 font-mono text-xs font-semibold text-primary">#{s.id}</TableCell>
                  <TableCell className="max-w-48 truncate font-medium">{s.client}</TableCell>
                  <TableCell className="hidden md:table-cell">
                    <span className="flex flex-col">
                      <span className="text-sm">{s.driver}</span>
                      <span className="font-mono text-[11px] text-muted-foreground">{s.vehicle}</span>
                    </span>
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs">{s.reams.toLocaleString()}</TableCell>
                  <TableCell>
                    <StatusBadge status={s.status} />
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-muted">
                        <div
                          className={cn(
                            'h-full rounded-full',
                            s.status === 'Delayed' ? 'bg-destructive' : 'bg-primary',
                          )}
                          style={{ width: `${s.progress}%` }}
                        />
                      </div>
                      <span className="font-mono text-[11px] text-muted-foreground">{s.progress}%</span>
                    </div>
                  </TableCell>
                  <TableCell className="pr-4 text-xs whitespace-nowrap text-muted-foreground">{s.eta}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </section>
  )
}
