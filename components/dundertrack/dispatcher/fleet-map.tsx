'use client'

import { Truck, X } from 'lucide-react'
import { useMemo } from 'react'
import { Button } from '@/components/ui/button'
import { LiveMap, type LiveMarker, type LivePolyline } from '@/components/dundertrack/live-map'
import type { UiShipment, UiStatus } from '@/lib/shipment-view'
import { cn } from '@/lib/utils'

const statusDot: Record<UiStatus, string> = {
  'In Transit': 'bg-primary',
  Delayed: 'bg-destructive',
  Delivered: 'bg-foreground',
  Pending: 'bg-warning',
  Cancelled: 'bg-muted-foreground',
}

const statusColor: Record<UiStatus, string> = {
  'In Transit': '#1d4ed8',
  Delayed: '#ef4444',
  Delivered: '#0f172a',
  Pending: '#f59e0b',
  Cancelled: '#94a3b8',
}

const statusPill: Record<UiStatus, string> = {
  'In Transit': 'bg-primary text-primary-foreground',
  Delayed: 'bg-destructive text-destructive-foreground',
  Delivered: 'bg-foreground text-background',
  Pending: 'bg-warning text-warning-foreground',
  Cancelled: 'bg-muted text-muted-foreground',
}

export function FleetMap({
  shipments,
  trails,
  selectedId,
  onSelect,
}: {
  shipments: UiShipment[]
  trails: Record<string, [number, number][]>
  /** Tracking number of the selected vehicle. */
  selectedId: string | null
  onSelect: (trackingNumber: string | null) => void
}) {
  const visible = useMemo(
    () =>
      shipments.filter(
        (s) => (s.status !== 'Delivered' && s.status !== 'Cancelled') || s.id === selectedId,
      ),
    [shipments, selectedId],
  )

  const markers: LiveMarker[] = useMemo(() => {
    const list: LiveMarker[] = []
    for (const s of visible) {
      const raw = s.raw
      list.push({
        id: `vehicle-${s.id}`,
        lat: raw.current_lat ?? raw.origin_lat,
        lng: raw.current_lng ?? raw.origin_lng,
        kind: 'vehicle',
        color: statusColor[s.status],
        selected: s.id === selectedId,
        label: `${s.vehicle !== '—' ? s.vehicle : s.id} · ${s.driver}`,
        sublabel: `#${s.id} · ${s.status}${raw.last_location_at ? ' · GPS ' + s.coords : ' · waiting for GPS'}`,
      })
      if (s.id === selectedId) {
        list.push({
          id: `origin-${s.id}`,
          lat: raw.origin_lat,
          lng: raw.origin_lng,
          kind: 'origin',
          label: `Origin: ${raw.origin_name}`,
        })
        list.push({
          id: `dest-${s.id}`,
          lat: raw.destination_lat,
          lng: raw.destination_lng,
          kind: 'destination',
          label: `Destination: ${raw.destination_name}`,
        })
      }
    }
    return list
  }, [visible, selectedId])

  const polylines: LivePolyline[] = useMemo(() => {
    const lines: LivePolyline[] = []
    for (const s of visible) {
      const trail = trails[s.raw.id]
      if (trail && trail.length > 1) {
        lines.push({
          id: `trail-${s.id}`,
          points: trail,
          color: statusColor[s.status],
          weight: s.id === selectedId ? 4 : 2,
          opacity: selectedId && s.id !== selectedId ? 0.35 : 0.85,
        })
      }
    }
    const selected = shipments.find((s) => s.id === selectedId)
    if (selected) {
      const raw = selected.raw
      const planned: [number, number][] =
        raw.route && raw.route.length > 1
          ? raw.route
          : [
              [raw.origin_lat, raw.origin_lng],
              [raw.destination_lat, raw.destination_lng],
            ]
      lines.push({
        id: `planned-${selected.id}`,
        points: planned,
        color: '#64748b',
        dashed: true,
        weight: 2,
        opacity: 0.8,
      })
    }
    return lines
  }, [visible, trails, shipments, selectedId])

  const selected = shipments.find((s) => s.id === selectedId)

  return (
    <section aria-labelledby="fleet-map-title" className="flex flex-col overflow-hidden rounded-lg border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
        <div className="flex flex-col">
          <h2 id="fleet-map-title" className="text-sm font-semibold">
            Live Telemetry · Fleet Map
          </h2>
          <span className="font-mono text-[11px] text-muted-foreground">
            OPENSTREETMAP · {visible.length} UNITS · SUPABASE REALTIME
          </span>
        </div>
        <ul className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground" aria-label="Legend">
          {(['In Transit', 'Delayed', 'Pending', 'Delivered'] as const).map((s) => (
            <li key={s} className="flex items-center gap-1.5">
              <span className={cn('size-2 rounded-full', statusDot[s])} aria-hidden="true" />
              {s}
            </li>
          ))}
        </ul>
      </div>

      <div className="relative aspect-[4/3] w-full overflow-hidden sm:aspect-[16/9]">
        {visible.length === 0 ? (
          <div className="flex size-full flex-col items-center justify-center gap-2 bg-blueprint text-center">
            <Truck className="size-6 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm font-medium">No active vehicles</p>
            <p className="text-xs text-muted-foreground">
              Create a shipment and assign a driver to see it on the map.
            </p>
          </div>
        ) : (
          <div className="absolute inset-0">
            <LiveMap markers={markers} polylines={polylines} fitKey={selectedId ?? 'fleet'} onSelect={onSelect} />
          </div>
        )}

        <span className="pointer-events-none absolute bottom-3 left-3 z-[500] rounded-sm bg-card/90 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
          {selected ? `${selected.raw.current_lat?.toFixed(4) ?? '—'}° N,{' '}
          {selected.raw.current_lng?.toFixed(4) ?? '—'}° W · GPS LIVE` : 'CLICK A VEHICLE TO INSPECT'}
        </span>

        {selected && (
          <div className="absolute right-3 bottom-3 left-3 z-[500] flex items-start justify-between gap-3 rounded-md border bg-card p-3 shadow-md sm:left-auto sm:w-72">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-semibold">{selected.id}</span>
                <span className={cn('rounded-sm px-1.5 py-0.5 text-[10px] font-medium', statusPill[selected.status])}>
                  {selected.status}
                </span>
              </div>
              <span className="text-sm font-medium">
                {selected.vehicle !== '—' ? `${selected.vehicle} · ` : ''}
                {selected.driver}
              </span>
              <span className="font-mono text-[11px] text-muted-foreground">
                {selected.progress}% ROUTE · {selected.eta.toUpperCase()}
              </span>
            </div>
            <Button variant="ghost" size="icon-sm" onClick={() => onSelect(null)} aria-label="Close vehicle details">
              <X className="size-4" />
            </Button>
          </div>
        )}
      </div>
    </section>
  )
}
