'use client'

import { Clock, MapPin, Truck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { pointAlong, type Point, type Shipment } from '@/lib/dundertrack-data'

const route: Point[] = [[8, 78], [26, 70], [40, 48], [62, 42], [78, 24], [90, 18]]

export function LiveVehicleCard({ shipment }: { shipment: Shipment }) {
  const start = Math.max(0.05, Math.min(0.95, shipment.progress / 100))
  const [t, setT] = useState(start)
  const moving = shipment.status === 'In Transit' || shipment.status === 'Delayed'

  useEffect(() => {
    if (!moving) return
    const id = setInterval(() => setT((v) => (v >= 0.97 ? start : v + 0.004)), 1000)
    return () => clearInterval(id)
  }, [moving, start])

  const [x, y] = pointAlong(route, shipment.status === 'Delivered' ? 1 : shipment.status === 'Pending' ? 0 : t)
  const end = route[route.length - 1]

  return (
    <section aria-labelledby="live-status" className="flex flex-col overflow-hidden rounded-lg border bg-card">
      <div className="relative aspect-[16/10] bg-blueprint">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden="true">
          <path
            d={route.map((p, i) => `${i ? 'L' : 'M'}${p[0]} ${p[1]}`).join(' ')}
            stroke="var(--primary)"
            strokeWidth="3"
            strokeDasharray="1 6"
            strokeLinecap="round"
            fill="none"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <span
          className="absolute flex -translate-x-1/2 -translate-y-full flex-col items-center"
          style={{ left: `${end[0]}%`, top: `${end[1]}%` }}
        >
          <MapPin className="size-6 fill-destructive text-card" aria-label="Destination" />
        </span>
        <span
          className="absolute flex size-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md ring-4 ring-primary/20 transition-[left,top] duration-1000 ease-linear"
          style={{ left: `${x}%`, top: `${y}%` }}
        >
          <Truck className="size-4" aria-label="Delivery vehicle" />
        </span>
        <span className="absolute top-3 left-3 flex items-center gap-1.5 rounded-md bg-card/95 px-2 py-1 text-xs font-medium shadow-sm">
          <span className="size-1.5 animate-pulse rounded-full bg-primary" aria-hidden="true" />
          Live
        </span>
        <span className="absolute right-3 bottom-3 rounded-sm bg-card/90 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
          {shipment.coords}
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
          </div>
          <span className="text-right text-xs text-muted-foreground">Window {shipment.window}</span>
        </div>
        <dl className="grid grid-cols-2 gap-3 border-t pt-4 text-sm">
          <div className="flex flex-col gap-0.5">
            <dt className="text-xs text-muted-foreground">Driver</dt>
            <dd className="font-medium">{shipment.driver}</dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="text-xs text-muted-foreground">Vehicle code</dt>
            <dd className="font-mono font-medium">{shipment.vehicle}</dd>
          </div>
        </dl>
      </div>
    </section>
  )
}
