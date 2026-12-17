'use client'

import { Clock, MapPin, Truck } from 'lucide-react'
import { useMemo } from 'react'
import { LiveMap, type LiveMarker, type LivePolyline } from '@/components/dundertrack/live-map'
import { formatCoords, type UiShipment } from '@/lib/shipment-view'
import type { TrackedShipment } from '@/lib/types'

export function LiveVehicleCard({
  shipment,
  tracked,
}: {
  shipment: UiShipment
  tracked?: TrackedShipment | null
}) {
  const raw = shipment.raw
  const hasFix = tracked ? tracked.current_lat !== null && tracked.current_lng !== null : raw.current_lat !== null
  const lat = tracked ? tracked.current_lat : raw.current_lat
  const lng = tracked ? tracked.current_lng : raw.current_lng

  const markers: LiveMarker[] = useMemo(() => {
    const list: LiveMarker[] = [
      {
        id: 'origin',
        lat: raw.origin_lat,
        lng: raw.origin_lng,
        kind: 'origin',
        label: `Origin: ${raw.origin_name}`,
      },
      {
        id: 'destination',
        lat: raw.destination_lat,
        lng: raw.destination_lng,
        kind: 'destination',
        label: `Destination: ${raw.destination_name}`,
      },
    ]
    if (lat !== null && lng !== null) {
      list.push({
        id: 'vehicle',
        lat,
        lng,
        kind: 'vehicle',
        label: shipment.status === 'Delivered' ? 'Delivered here' : 'Delivery vehicle',
        sublabel: raw.last_location_at
          ? `Last GPS update ${new Date(raw.last_location_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
          : undefined,
      })
    }
    return list
  }, [raw, lat, lng, shipment.status])

  const polylines: LivePolyline[] = useMemo(() => {
    const lines: LivePolyline[] = []
    const planned: [number, number][] =
      tracked?.route && tracked.route.length > 1
        ? tracked.route
        : raw.route && raw.route.length > 1
          ? raw.route
          : [
              [raw.origin_lat, raw.origin_lng],
              [raw.destination_lat, raw.destination_lng],
            ]
    lines.push({ id: 'planned', points: planned, color: '#64748b', dashed: true, weight: 2, opacity: 0.8 })
    const trail: [number, number][] = tracked
      ? tracked.locations.map((l) => [l.lat, l.lng])
      : []
    if (trail.length > 1) {
      lines.push({ id: 'traveled', points: trail, color: '#1d4ed8', weight: 4 })
    }
    return lines
  }, [raw, tracked])

  return (
    <section aria-labelledby="live-status" className="flex flex-col overflow-hidden rounded-lg border bg-card">
      <div className="relative aspect-[16/10] bg-blueprint">
        <div className="absolute inset-0">
          <LiveMap markers={markers} polylines={polylines} fitKey={shipment.id} />
        </div>
        <span className="pointer-events-none absolute top-3 left-3 z-[500] flex items-center gap-1.5 rounded-md bg-card/95 px-2 py-1 text-xs font-medium shadow-sm">
          <span className="size-1.5 animate-pulse rounded-full bg-primary" aria-hidden="true" />
          Live map
        </span>
        <span className="pointer-events-none absolute right-3 bottom-3 z-[500] rounded-sm bg-card/90 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
          {formatCoords(lat, lng)}
        </span>
      </div>

      <div className="flex flex-col gap-4 p-4">
        <div className="flex items-end justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <span id="live-status" className="flex items-center gap-1 text-xs text-muted-foreground">
              <Clock className="size-3.5" aria-hidden="true" />
              Estimated arrival
            </span>
            <span className="text-3xl font-semibold tracking-tight">{shipment.eta}</span>
            {shipment.status !== 'Delivered' && shipment.status !== 'Cancelled' && hasFix && (
              <span className="text-[11px] text-muted-foreground">
                Estimate from straight-line distance (35 km/h average)
              </span>
            )}
          </div>
          <span className="text-right text-xs text-muted-foreground">Window {shipment.window}</span>
        </div>
        <dl className="grid grid-cols-2 gap-3 border-t pt-4 text-sm">
          <div className="flex flex-col gap-0.5">
            <dt className="text-xs text-muted-foreground">Driver</dt>
            <dd className="flex items-center gap-1.5 font-medium">
              <Truck className="size-3.5 text-muted-foreground" aria-hidden="true" />
              {shipment.driver}
            </dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="text-xs text-muted-foreground">Vehicle code</dt>
            <dd className="flex items-center gap-1.5 font-mono font-medium">
              <MapPin className="size-3.5 text-muted-foreground" aria-hidden="true" />
              {shipment.vehicle}
            </dd>
          </div>
        </dl>
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Green marker: origin. Red marker: destination. Blue marker: latest GPS position. Dashed
          line: planned route. Solid line: recorded GPS path. Map data © OpenStreetMap contributors.
        </p>
      </div>
    </section>
  )
}
