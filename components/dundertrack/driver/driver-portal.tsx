'use client'

import { CheckCircle2, Clock, MapPin, Navigation, Package, Phone, Radio } from 'lucide-react'
import { useState } from 'react'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { driverWaypoints, getShipment, type Waypoint } from '@/lib/dundertrack-data'
import { ProofOfDeliveryDialog } from './proof-of-delivery-dialog'

const active = getShipment('DM-8842')!

export function DriverPortal() {
  const [broadcasting, setBroadcasting] = useState(true)
  const [delivered, setDelivered] = useState<Record<string, { receiver: string; time: string }>>({})
  const [podTarget, setPodTarget] = useState<Waypoint | null>(null)

  const doneCount = Object.keys(delivered).length
  const nextStopId = driverWaypoints.find((w) => !delivered[w.id])?.id

  return (
    <div className="flex flex-col gap-4">
      <section aria-labelledby="active-delivery" className="overflow-hidden rounded-lg border bg-card">
        <div className="flex items-center justify-between gap-2 border-b bg-foreground px-4 py-2 text-background">
          <span className="font-mono text-[11px] uppercase tracking-widest">Active Delivery</span>
          <span className="font-mono text-[11px] opacity-80">{active.vehicle}</span>
        </div>
        <div className="flex flex-col gap-4 p-4">
          <div className="flex flex-col gap-1">
            <h2 id="active-delivery" className="font-mono text-3xl font-bold tracking-tight">
              #{active.id}
            </h2>
            <p className="text-lg font-medium text-pretty">{active.client}</p>
            <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
              <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {active.address}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1 rounded-md bg-warning/15 p-3">
              <span className="flex items-center gap-1 text-xs font-medium text-warning-foreground">
                <Clock className="size-3.5" aria-hidden="true" />
                Delivery window
              </span>
              <span className="font-mono text-sm font-semibold">{active.window}</span>
            </div>
            <div className="flex flex-col gap-1 rounded-md bg-muted p-3">
              <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
                <Package className="size-3.5" aria-hidden="true" />
                Load
              </span>
              <span className="font-mono text-sm font-semibold">{active.reams} reams + 25 bx</span>
            </div>
          </div>
          <a
            href={`tel:${active.phone}`}
            className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'h-12 w-full text-base')}
          >
            <Phone className="size-4" aria-hidden="true" />
            Call {active.contact}
          </a>
        </div>
      </section>

      <button
        type="button"
        role="switch"
        aria-checked={broadcasting}
        onClick={() => setBroadcasting((b) => !b)}
        className={cn(
          'flex items-center gap-4 rounded-lg border-2 p-4 text-left transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
          broadcasting ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground',
        )}
      >
        <span className="relative flex size-12 shrink-0 items-center justify-center">
          {broadcasting && <span className="absolute inset-0 animate-ping rounded-full bg-primary-foreground/30" />}
          <span
            className={cn(
              'relative flex size-12 items-center justify-center rounded-full',
              broadcasting ? 'bg-primary-foreground/15' : 'bg-muted',
            )}
          >
            <Radio className="size-6" aria-hidden="true" />
          </span>
        </span>
        <span className="flex flex-1 flex-col gap-0.5">
          <span className="text-base font-semibold">
            {broadcasting ? 'Broadcasting Live Location' : 'Location Broadcast Paused'}
          </span>
          <span className={cn('font-mono text-xs', broadcasting ? 'opacity-80' : 'text-muted-foreground')}>
            {broadcasting ? `${active.coords} · ±4m` : 'Tap to resume GPS sharing'}
          </span>
        </span>
        <span
          className={cn(
            'relative h-7 w-12 shrink-0 rounded-full transition-colors',
            broadcasting ? 'bg-primary-foreground/30' : 'bg-input',
          )}
          aria-hidden="true"
        >
          <span
            className={cn(
              'absolute top-1 size-5 rounded-full bg-card shadow transition-all',
              broadcasting ? 'left-6' : 'left-1',
            )}
          />
        </span>
      </button>

      <section aria-labelledby="waypoints-title" className="flex flex-col overflow-hidden rounded-lg border bg-card">
        <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
          <h2 id="waypoints-title" className="text-sm font-semibold">
            Today&apos;s Stops
          </h2>
          <span className="font-mono text-xs text-muted-foreground">
            {doneCount}/{driverWaypoints.length} DONE
          </span>
        </div>
        <div className="h-1 bg-muted">
          <div
            className="h-full bg-primary transition-all"
            style={{ width: `${(doneCount / driverWaypoints.length) * 100}%` }}
          />
        </div>
        <ol className="flex flex-col divide-y">
          {driverWaypoints.map((w, i) => {
            const done = delivered[w.id]
            const isNext = w.id === nextStopId
            return (
              <li key={w.id} className={cn('flex flex-col gap-3 p-4', isNext && 'bg-primary/5')}>
                <div className="flex items-start gap-3">
                  <span
                    className={cn(
                      'flex size-7 shrink-0 items-center justify-center rounded-full font-mono text-xs font-semibold',
                      done
                        ? 'bg-primary text-primary-foreground'
                        : isNext
                          ? 'border-2 border-primary text-primary'
                          : 'border-2 border-border text-muted-foreground',
                    )}
                  >
                    {done ? <CheckCircle2 className="size-4" aria-label="Delivered" /> : i + 1}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <div className="flex items-center gap-2">
                      <span className={cn('font-medium', done && 'text-muted-foreground line-through')}>{w.name}</span>
                      {isNext && (
                        <span className="rounded-sm bg-primary px-1.5 py-0.5 font-mono text-[9px] font-semibold text-primary-foreground">
                          NEXT
                        </span>
                      )}
                    </div>
                    <span className="text-sm text-muted-foreground">{w.address}</span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {w.window} · {w.reams} REAMS
                    </span>
                    {done && (
                      <span className="text-xs font-medium text-primary">
                        Signed by {done.receiver} at {done.time}
                      </span>
                    )}
                  </div>
                </div>
                {!done && (
                  <div className="grid grid-cols-2 gap-2 pl-10">
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${w.lat},${w.lng}&travelmode=driving`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={cn(buttonVariants({ variant: 'outline' }), 'h-11')}
                    >
                      <Navigation className="size-4" aria-hidden="true" />
                      Navigate
                    </a>
                    <Button className="h-11" onClick={() => setPodTarget(w)}>
                      <CheckCircle2 className="size-4" aria-hidden="true" />
                      Mark Delivered
                    </Button>
                  </div>
                )}
              </li>
            )
          })}
        </ol>
      </section>

      <ProofOfDeliveryDialog
        waypoint={podTarget}
        onOpenChange={(open) => !open && setPodTarget(null)}
        onConfirm={(id, receiver) => {
          setDelivered((prev) => ({
            ...prev,
            [id]: { receiver, time: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) },
          }))
          setPodTarget(null)
        }}
      />
    </div>
  )
}
