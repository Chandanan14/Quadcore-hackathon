'use client'

import { CheckCircle2, Clock, LifeBuoy, MapPin, Package, RefreshCw, ShieldCheck, Wifi, WifiOff } from 'lucide-react'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BrandMark } from '@/components/dundertrack/brand-mark'
import { StatusBadge } from '@/components/dundertrack/status-badge'
import { buttonVariants } from '@/components/ui/button'
import { trackShipment } from '@/lib/api'
import { formatDateTime, formatTime, timeAgo } from '@/lib/geo'
import { trackedToUi } from '@/lib/shipment-view'
import { getSupabase } from '@/lib/supabase/client'
import { STATUS_LABELS, type ShipmentStatus, type TrackedShipment } from '@/lib/types'
import { cn } from '@/lib/utils'
import { LiveVehicleCard } from './live-vehicle-card'
import { ProgressStepper, type StepperStep } from './progress-stepper'

const STEP_INDEX: Record<ShipmentStatus, number> = {
  created: 0,
  assigned: 1,
  picked_up: 2,
  in_transit: 3,
  delivered: 4,
  cancelled: 0,
}

export function TrackingView({ trackingNumber }: { trackingNumber: string }) {
  const [tracked, setTracked] = useState<TrackedShipment | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [live, setLive] = useState(false)
  const [lastSync, setLastSync] = useState<Date | null>(null)
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const load = useCallback(async () => {
    try {
      const data = await trackShipment(trackingNumber)
      if (!data) {
        setNotFound(true)
        setTracked(null)
      } else {
        setNotFound(false)
        setTracked(data)
        setError(null)
      }
      setLastSync(new Date())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load tracking data')
    } finally {
      setLoading(false)
    }
  }, [trackingNumber])

  useEffect(() => {
    load()
    const poll = setInterval(load, 15000)

    const supabase = getSupabase()
    let channel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null
    if (supabase) {
      channel = supabase
        .channel(`public-tracking-${trackingNumber}`)
        .on('broadcast', { event: 'update' }, () => {
          // Coalesce bursts of location broadcasts into one refresh.
          if (refreshTimer.current) return
          refreshTimer.current = setTimeout(() => {
            refreshTimer.current = null
            load()
          }, 700)
        })
        .subscribe((status) => {
          setLive(status === 'SUBSCRIBED')
        })
    }

    return () => {
      clearInterval(poll)
      if (refreshTimer.current) clearTimeout(refreshTimer.current)
      if (supabase && channel) supabase.removeChannel(channel)
    }
  }, [load, trackingNumber])

  const ui = useMemo(() => (tracked ? trackedToUi(tracked) : null), [tracked])

  const steps: StepperStep[] = useMemo(() => {
    if (!tracked) return []
    const timeFor = (status: ShipmentStatus, fallback: string) => {
      const ev = [...tracked.events].reverse().find((e) => e.status === status)
      if (status === 'created') return formatDateTime(tracked.created_at)
      if (status === 'delivered') {
        const podTime = tracked.proof_of_delivery?.delivered_at
        return formatDateTime(podTime ?? ev?.created_at ?? fallback)
      }
      return ev ? formatDateTime(ev.created_at) : '—'
    }
    return [
      { label: 'Order Placed', time: timeFor('created', tracked.created_at) },
      { label: 'Driver Assigned', time: timeFor('assigned', tracked.created_at) },
      { label: 'Picked Up', time: timeFor('picked_up', tracked.created_at) },
      { label: 'In Transit', time: timeFor('in_transit', tracked.created_at) },
      { label: 'Delivered', time: timeFor('delivered', tracked.updated_at) },
    ]
  }, [tracked])

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-sm text-muted-foreground">
        Loading shipment #${trackingNumber}…
      </div>
    )
  }

  if (notFound) {
    return (
      <div className="min-h-dvh">
        <PublicHeader trackingNumber={trackingNumber} />
        <main className="mx-auto max-w-xl px-4 py-16">
          <div className="rounded-lg border bg-card p-6 text-center">
            <h1 className="text-xl font-semibold tracking-tight">Shipment not found</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              No shipment matches <span className="font-mono font-medium">#{trackingNumber}</span>. Check the
              tracking number and try again.
            </p>
            <Link href="/track" className={cn(buttonVariants({ variant: 'outline' }), 'mt-5')}>
              Try another tracking number
            </Link>
          </div>
        </main>
      </div>
    )
  }

  if (error && !tracked) {
    return (
      <div className="min-h-dvh">
        <PublicHeader trackingNumber={trackingNumber} />
        <main className="mx-auto max-w-xl px-4 py-16">
          <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
            {error}
            <button type="button" onClick={load} className="ml-3 font-medium underline">
              Retry
            </button>
          </div>
        </main>
      </div>
    )
  }

  if (!tracked || !ui) return null

  const currentIndex = STEP_INDEX[tracked.status]
  const delivered = tracked.status === 'delivered'
  const cancelled = tracked.status === 'cancelled'

  return (
    <div className="min-h-dvh">
      <PublicHeader trackingNumber={trackingNumber} live={live} lastSync={lastSync} />

      <main className="mx-auto flex max-w-4xl flex-col gap-6 px-4 py-6 md:py-10">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-semibold text-primary">#{tracked.tracking_number}</span>
            <StatusBadge status={ui.status} />
            {live ? (
              <span className="ml-auto flex items-center gap-1 font-mono text-[11px] text-primary">
                <Wifi className="size-3" aria-hidden="true" /> LIVE · {lastSync ? formatTime(lastSync) : ''}
              </span>
            ) : (
              <span className="ml-auto flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
                {lastSync ? <RefreshCw className="size-3" aria-hidden="true" /> : <WifiOff className="size-3" aria-hidden="true" />}
                AUTO-REFRESH 15s · {lastSync ? formatTime(lastSync) : ''}
              </span>
            )}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-balance md:text-3xl">
            {delivered ? 'Your paper has arrived.' : cancelled ? 'This shipment was cancelled.' : 'Your paper is on its way.'}
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Shipping to {tracked.client_name || tracked.destination_name} from {tracked.origin_name}.
          </p>
        </div>

        {error && (
          <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            Live update failed: {error}. Retrying automatically.
          </p>
        )}

        {!cancelled && (
          <section aria-label="Delivery progress" className="rounded-lg border bg-card p-5 md:p-6">
            <ProgressStepper current={currentIndex} steps={steps} />
          </section>
        )}

        <div className="grid grid-cols-1 gap-6 md:grid-cols-5">
          <div className="md:col-span-3">
            <LiveVehicleCard shipment={ui} tracked={tracked} />
          </div>

          <section aria-labelledby="manifest-title" className="flex flex-col gap-5 rounded-lg border bg-card p-5 md:col-span-2">
            <div className="flex flex-col gap-3">
              <h2 id="manifest-title" className="text-sm font-semibold">
                Shipment Manifest
              </h2>
              {tracked.manifest_items.length === 0 ? (
                <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
                  No manifest items were listed for this shipment.
                </p>
              ) : (
                <ul className="flex flex-col divide-y rounded-md border">
                  {tracked.manifest_items.map((item, i) => (
                    <li key={`${item.name}-${i}`} className="flex items-start gap-3 p-3">
                      <Package className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span className="flex flex-col">
                        <span className="text-sm font-medium">
                          {item.qty.toLocaleString()} {item.unit}
                        </span>
                        <span className="text-xs text-muted-foreground">{item.name}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Delivery address</h3>
              <p className="flex items-start gap-2 text-sm">
                <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span>
                  {tracked.contact_name || tracked.client_name || tracked.destination_name}
                  <br />
                  {tracked.delivery_address || tracked.destination_name}
                </span>
              </p>
            </div>

            {tracked.delivery_window && (
              <div className="flex flex-col gap-1.5">
                <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Delivery window</h3>
                <p className="flex items-center gap-2 font-mono text-sm">
                  <Clock className="size-4 text-muted-foreground" aria-hidden="true" />
                  {tracked.delivery_window}
                </p>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Last GPS update</h3>
              <p className="text-sm">
                {tracked.last_location_at
                  ? `${timeAgo(tracked.last_location_at)} (${formatTime(tracked.last_location_at)})`
                  : 'No GPS position received yet'}
              </p>
            </div>

            <a
              href={`mailto:support@dundermifflin.com?subject=${encodeURIComponent(`Shipment #${tracked.tracking_number}`)}`}
              className={cn(buttonVariants({ size: 'lg' }), 'mt-auto w-full')}
            >
              <LifeBuoy className="size-4" aria-hidden="true" />
              Contact Support
            </a>
            <p className="text-center text-xs text-muted-foreground">
              Or call{' '}
              <a href="tel:+15705550100" className="font-mono text-primary hover:underline">
                (570) 555-0100
              </a>
            </p>
          </section>
        </div>

        {tracked.proof_of_delivery && (
          <section aria-labelledby="pod-title" className="rounded-lg border bg-card p-5 md:p-6">
            <h2 id="pod-title" className="flex items-center gap-2 text-sm font-semibold">
              <CheckCircle2 className="size-4 text-primary" aria-hidden="true" />
              Proof of Delivery
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4">
              <div className="flex flex-col gap-0.5">
                <span className="text-xs text-muted-foreground">Received by</span>
                <span className="text-sm font-medium">{tracked.proof_of_delivery.received_by}</span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-xs text-muted-foreground">Delivered at</span>
                <span className="text-sm font-medium">
                  {formatDateTime(tracked.proof_of_delivery.delivered_at)}
                </span>
              </div>
              {tracked.proof_of_delivery.notes && (
                <div className="flex flex-col gap-0.5 sm:col-span-2">
                  <span className="text-xs text-muted-foreground">Notes</span>
                  <span className="text-sm">{tracked.proof_of_delivery.notes}</span>
                </div>
              )}
              {tracked.proof_of_delivery.signature_text && (
                <div className="flex flex-col gap-1 sm:col-span-2">
                  <span className="text-xs text-muted-foreground">Receiver signature</span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={tracked.proof_of_delivery.signature_text}
                    alt="Receiver signature"
                    className="h-24 w-fit rounded-md border bg-white object-contain"
                  />
                </div>
              )}
              {tracked.proof_of_delivery.photo_data && (
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground">Delivery photo</span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={tracked.proof_of_delivery.photo_data}
                    alt="Delivery photo"
                    className="max-h-36 w-fit rounded-md border object-cover"
                  />
                </div>
              )}
            </div>
          </section>
        )}

        <section aria-labelledby="history-title" className="rounded-lg border bg-card p-5 md:p-6">
          <h2 id="history-title" className="text-sm font-semibold">
            Status History
          </h2>
          {tracked.events.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">No events recorded yet.</p>
          ) : (
            <ol className="mt-4 flex flex-col gap-3">
              {tracked.events.map((ev, i) => (
                <li key={`${ev.created_at}-${i}`} className="flex gap-3">
                  <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-medium">
                        {ev.status ? STATUS_LABELS[ev.status] : 'Update'}
                      </span>
                      <time className="font-mono text-[11px] text-muted-foreground">
                        {formatDateTime(ev.created_at)}
                      </time>
                    </div>
                    {ev.note && <p className="text-xs text-muted-foreground">{ev.note}</p>}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </main>
    </div>
  )
}

function PublicHeader({
  trackingNumber,
  live,
  lastSync,
}: {
  trackingNumber: string
  live?: boolean
  lastSync?: Date | null
}) {
  return (
    <header className="border-b bg-card">
      <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4">
        <BrandMark href={`/track/${encodeURIComponent(trackingNumber)}`} />
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          {live ? (
            <>
              <Wifi className="size-3.5 text-primary" aria-hidden="true" />
              Live tracking
            </>
          ) : (
            <>
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              Secure tracking link{lastSync ? ` · ${formatTime(lastSync)}` : ''}
            </>
          )}
        </span>
      </div>
    </header>
  )
}
