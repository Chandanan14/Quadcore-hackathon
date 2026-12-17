'use client'

import { Crosshair, Minus, Plus, Truck, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { DEPOT, pointAlong, type Vehicle } from '@/lib/dundertrack-data'

const statusTone: Record<Vehicle['status'], string> = {
  'On Route': 'bg-primary text-primary-foreground',
  Deviation: 'bg-destructive text-destructive-foreground',
  Delayed: 'bg-warning text-warning-foreground',
  Idle: 'bg-muted-foreground text-background',
}

const strokeVar: Record<Vehicle['status'], string> = {
  'On Route': 'var(--primary)',
  Deviation: 'var(--destructive)',
  Delayed: 'var(--warning)',
  Idle: 'var(--muted-foreground)',
}

const landmarks = [
  { label: 'Scranton Bypass', x: 36, y: 46 },
  { label: 'I-81 S', x: 66, y: 66 },
  { label: 'Wilkes-Barre', x: 84, y: 88 },
  { label: 'Dickson City', x: 86, y: 8 },
  { label: 'Nashua / Stamford ↓', x: 26, y: 94 },
]

const toPath = (pts: [number, number][]) => pts.map((p, i) => `${i ? 'L' : 'M'}${p[0]} ${p[1]}`).join(' ')

export function FleetMap({
  vehicles,
  selectedId,
  onSelect,
}: {
  vehicles: Vehicle[]
  selectedId: string | null
  onSelect: (id: string | null) => void
}) {
  const [zoom, setZoom] = useState(1)
  const [progress, setProgress] = useState<Record<string, number>>(() =>
    Object.fromEntries(vehicles.map((v) => [v.id, v.startT])),
  )

  useEffect(() => {
    const timer = setInterval(() => {
      setProgress((prev) => {
        const next: Record<string, number> = {}
        for (const v of vehicles) {
          const t = (prev[v.id] ?? v.startT) + v.speed * (v.status === 'Delayed' ? 0.3 : 1)
          next[v.id] = t > 0.98 ? 0.05 : t
        }
        return next
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [vehicles])

  const selected = vehicles.find((v) => v.id === selectedId)

  return (
    <section aria-labelledby="fleet-map-title" className="flex flex-col overflow-hidden rounded-lg border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
        <div className="flex flex-col">
          <h2 id="fleet-map-title" className="text-sm font-semibold">
            Live Telemetry · Fleet Map
          </h2>
          <span className="font-mono text-[11px] text-muted-foreground">
            NE-PA CORRIDOR · {vehicles.length} UNITS · 1s TICK
          </span>
        </div>
        <ul className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground" aria-label="Legend">
          {(['On Route', 'Delayed', 'Deviation'] as const).map((s) => (
            <li key={s} className="flex items-center gap-1.5">
              <span className={cn('size-2 rounded-full', statusTone[s].split(' ')[0])} aria-hidden="true" />
              {s}
            </li>
          ))}
        </ul>
      </div>

      <div className="relative aspect-[4/3] w-full overflow-hidden bg-blueprint sm:aspect-[16/9]">
        <div
          className="absolute inset-0 transition-transform duration-300 ease-out"
          style={{ transform: `scale(${zoom})`, transformOrigin: '40% 45%' }}
        >
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full"
            aria-hidden="true"
          >
            <path d="M0 62 C 30 58, 55 70, 100 84" stroke="var(--input)" strokeWidth="6" fill="none" vectorEffect="non-scaling-stroke" />
            <path d="M20 0 C 26 30, 18 70, 30 100" stroke="var(--input)" strokeWidth="5" fill="none" vectorEffect="non-scaling-stroke" />
            <path d="M0 22 C 40 16, 70 24, 100 10" stroke="var(--input)" strokeWidth="4" fill="none" vectorEffect="non-scaling-stroke" />
            {vehicles.map((v) => (
              <path
                key={v.id}
                d={toPath(v.route)}
                stroke={strokeVar[v.status]}
                strokeOpacity={selectedId && selectedId !== v.id ? 0.25 : 0.85}
                strokeWidth={selectedId === v.id ? 3 : 2}
                strokeDasharray={v.status === 'Delayed' ? '6 4' : undefined}
                fill="none"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {vehicles
              .filter((v) => v.status === 'Deviation')
              .map((v) => {
                const [x, y] = pointAlong(v.route, progress[v.id] ?? v.startT)
                return (
                  <path
                    key={`${v.id}-dev`}
                    d={`M${x - 6} ${y - 10} L${x} ${y}`}
                    stroke="var(--destructive)"
                    strokeWidth="2"
                    strokeDasharray="3 3"
                    fill="none"
                    vectorEffect="non-scaling-stroke"
                  />
                )
              })}
          </svg>

          {landmarks.map((l) => (
            <span
              key={l.label}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground"
              style={{ left: `${l.x}%`, top: `${l.y}%` }}
            >
              {l.label}
            </span>
          ))}

          <div
            className="absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5"
            style={{ left: `${DEPOT[0]}%`, top: `${DEPOT[1]}%`, transform: `translate(-50%, -50%) scale(${1 / zoom})` }}
          >
            <span className="flex size-6 items-center justify-center rounded-sm bg-foreground font-mono text-[9px] font-semibold text-background">
              WH
            </span>
            <span className="rounded-sm bg-card/90 px-1 font-mono text-[10px] font-medium">SCRANTON WH</span>
          </div>

          {vehicles.map((v) => {
            const [x, y] = pointAlong(v.route, progress[v.id] ?? v.startT)
            const isSelected = selectedId === v.id
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => onSelect(isSelected ? null : v.id)}
                aria-pressed={isSelected}
                aria-label={`${v.label}, ${v.driver}, ${v.status}`}
                className="absolute flex items-center gap-1 transition-[left,top] duration-1000 ease-linear focus-visible:outline-none"
                style={{
                  left: `${x}%`,
                  top: `${y}%`,
                  transform: `translate(-50%, -50%) scale(${1 / zoom})`,
                }}
              >
                <span
                  className={cn(
                    'relative flex size-7 items-center justify-center rounded-full shadow-sm ring-2 ring-card',
                    statusTone[v.status],
                    isSelected && 'ring-foreground',
                  )}
                >
                  {v.status === 'Deviation' && (
                    <span className="absolute inset-0 animate-ping rounded-full bg-destructive/50" />
                  )}
                  <Truck className="relative size-3.5" aria-hidden="true" />
                </span>
                <span className="rounded-sm border bg-card px-1 font-mono text-[10px] font-semibold">{v.id}</span>
              </button>
            )
          })}
        </div>

        <div className="absolute top-3 right-3 flex flex-col overflow-hidden rounded-md border bg-card shadow-sm">
          <Button
            variant="ghost"
            size="icon"
            className="rounded-none"
            onClick={() => setZoom((z) => Math.min(2.2, +(z + 0.3).toFixed(1)))}
            aria-label="Zoom in"
          >
            <Plus className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="rounded-none border-t"
            onClick={() => setZoom((z) => Math.max(1, +(z - 0.3).toFixed(1)))}
            aria-label="Zoom out"
          >
            <Minus className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="rounded-none border-t"
            onClick={() => {
              setZoom(1)
              onSelect(null)
            }}
            aria-label="Reset view"
          >
            <Crosshair className="size-4" />
          </Button>
        </div>

        <span className="absolute bottom-3 left-3 rounded-sm bg-card/90 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
          41.4090° N, 75.6624° W · ZOOM {zoom.toFixed(1)}x
        </span>

        {selected && (
          <div className="absolute right-3 bottom-3 left-3 flex items-start justify-between gap-3 rounded-md border bg-card p-3 shadow-md sm:left-auto sm:w-72">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-semibold">{selected.id}</span>
                <span className={cn('rounded-sm px-1.5 py-0.5 text-[10px] font-medium', statusTone[selected.status])}>
                  {selected.status}
                </span>
              </div>
              <span className="text-sm font-medium">
                {selected.label} · {selected.driver}
              </span>
              <span className="font-mono text-[11px] text-muted-foreground">
                SHIPMENT #{selected.shipmentId} · {Math.round((progress[selected.id] ?? 0) * 100)}% ROUTE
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
