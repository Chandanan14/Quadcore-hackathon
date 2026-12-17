'use client'

import { ExternalLink, MapPin, Package, Phone, Trash2, Truck } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { getShipmentDetail } from '@/lib/api'
import type { UiShipment } from '@/lib/shipment-view'
import {
  STATUS_LABELS,
  type Profile,
  type ProofOfDelivery,
  type ShipmentEvent,
  type ShipmentStatus,
} from '@/lib/types'
import { cn } from '@/lib/utils'
import { StatusBadge } from '../status-badge'

const DB_STATUSES: ShipmentStatus[] = ['created', 'assigned', 'picked_up', 'in_transit', 'delivered', 'cancelled']
const CLOSED: ShipmentStatus[] = ['delivered', 'cancelled']

function formatTime(value: string) {
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

export function ShipmentDrawer({
  shipment,
  drivers,
  detailVersion,
  onOpenChange,
  onAssign,
  onSetStatus,
  onDelete,
  onMessage,
}: {
  shipment: UiShipment | null
  drivers: Profile[]
  detailVersion: number
  onOpenChange: (open: boolean) => void
  onAssign: (shipmentDbId: string, driverId: string) => Promise<void>
  onSetStatus: (shipmentDbId: string, status: ShipmentStatus, note?: string | null) => Promise<void>
  onDelete: (shipmentDbId: string) => Promise<void>
  onMessage: (message: string, tone?: 'success' | 'error') => void
}) {
  const [events, setEvents] = useState<ShipmentEvent[]>([])
  const [pod, setPod] = useState<ProofOfDelivery | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [driverId, setDriverId] = useState('')
  const [status, setStatus] = useState<ShipmentStatus>('created')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const dbId = shipment?.dbId ?? null
  const rawStatus = shipment?.raw.status
  const closed = rawStatus ? CLOSED.includes(rawStatus) : false

  useEffect(() => {
    const id = shipment?.raw.driver_id ?? ''
    setDriverId(id)
    setStatus(shipment?.raw.status ?? 'created')
  }, [shipment?.dbId, shipment?.raw.driver_id, shipment?.raw.status])

  useEffect(() => {
    if (!dbId) return
    let cancelled = false
    setLoadingDetail(true)
    getShipmentDetail(dbId)
      .then((d) => {
        if (cancelled) return
        setEvents(d.events)
        setPod(d.pod)
      })
      .catch(() => {
        // Timeline is secondary; the page-level message covers API errors.
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false)
      })
    return () => {
      cancelled = true
    }
  }, [dbId, rawStatus, shipment?.raw.last_location_at, detailVersion])

  async function run(key: string, fn: () => Promise<void>) {
    setError(null)
    setBusy(key)
    try {
      await fn()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed')
    } finally {
      setBusy(null)
    }
  }

  async function handleAssign() {
    if (!shipment) return
    if (!driverId) {
      setError('Choose a driver first.')
      return
    }
    await run('assign', async () => {
      await onAssign(shipment.dbId, driverId)
      onMessage(`Driver updated for #${shipment.id}.`)
    })
  }

  async function handleStatus() {
    if (!shipment) return
    if (status === 'delivered' && shipment.raw.status !== 'delivered') {
      setError('Delivered status is recorded through proof of delivery in the Driver portal. Create or keep the shipment, assign a driver and let them capture signature and photo.')
      return
    }
    await run('status', async () => {
      await onSetStatus(shipment.dbId, status, note.trim() || null)
      setNote('')
      onMessage(`#${shipment.id} status set to ${STATUS_LABELS[status]}.`)
    })
  }

  async function handleDelete() {
    if (!shipment) return
    if (!window.confirm(`Delete shipment #${shipment.id}? This cannot be undone.`)) return
    await run('delete', async () => {
      await onDelete(shipment.dbId)
      onMessage(`Shipment #${shipment.id} deleted.`)
      onOpenChange(false)
    })
  }

  return (
    <Sheet open={!!shipment} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto sm:max-w-md">
        {shipment && (
          <>
            <SheetHeader className="gap-2 border-b">
              <div className="flex items-center gap-2">
                <StatusBadge status={shipment.status} />
                <span className="font-mono text-[11px] text-muted-foreground">{shipment.coords}</span>
              </div>
              <SheetTitle className="font-mono text-xl font-semibold">#{shipment.id}</SheetTitle>
              <SheetDescription>{shipment.client}</SheetDescription>
            </SheetHeader>

            <div className="flex flex-col gap-6 p-4">
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Route progress</span>
                  <span className="font-mono font-medium">{shipment.progress}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className={cn('h-full', shipment.status === 'Delayed' ? 'bg-destructive' : 'bg-primary')}
                    style={{ width: `${shipment.progress}%` }}
                  />
                </div>
                <div className="flex justify-between font-mono text-[11px] text-muted-foreground">
                  <span>{shipment.origin.toUpperCase()}</span>
                  <span>ETA {shipment.eta.toUpperCase()}</span>
                </div>
              </div>

              <dl className="grid grid-cols-2 gap-x-4 gap-y-4 text-sm">
                <div className="flex flex-col gap-1">
                  <dt className="text-xs text-muted-foreground">Driver</dt>
                  <dd className="flex items-center gap-1.5 font-medium">
                    <Truck className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    {shipment.driver}
                  </dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="text-xs text-muted-foreground">Vehicle</dt>
                  <dd className="font-mono font-medium">{shipment.vehicle}</dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="text-xs text-muted-foreground">Delivery window</dt>
                  <dd className="font-medium">{shipment.window}</dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="text-xs text-muted-foreground">Total reams</dt>
                  <dd className="font-mono font-medium">{shipment.reams.toLocaleString()}</dd>
                </div>
                <div className="col-span-2 flex flex-col gap-1">
                  <dt className="text-xs text-muted-foreground">Delivery address</dt>
                  <dd className="flex items-start gap-1.5 font-medium">
                    <MapPin className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    {shipment.address}
                  </dd>
                </div>
                <div className="col-span-2 flex flex-col gap-1">
                  <dt className="text-xs text-muted-foreground">Receiving contact</dt>
                  <dd className="flex items-center justify-between gap-2 font-medium">
                    {shipment.contact}
                    {shipment.phone && (
                      <a
                        href={`tel:${shipment.phone}`}
                        className="flex items-center gap-1 font-mono text-xs text-primary hover:underline"
                      >
                        <Phone className="size-3" aria-hidden="true" />
                        {shipment.phone}
                      </a>
                    )}
                  </dd>
                </div>
              </dl>

              {/* Driver assignment */}
              <div className="flex flex-col gap-2 rounded-md border p-3">
                <Label htmlFor="drawer-driver">Assign driver</Label>
                <div className="flex gap-2">
                  <NativeSelect
                    id="drawer-driver"
                    value={driverId}
                    onChange={(e) => setDriverId(e.target.value)}
                    disabled={closed || busy !== null}
                    className="flex-1"
                  >
                    <option value="">Select driver…</option>
                    {drivers.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.full_name || 'Unnamed driver'}
                        {d.phone ? ` · ${d.phone}` : ''}
                      </option>
                    ))}
                  </NativeSelect>
                  <Button onClick={handleAssign} disabled={closed || busy !== null}>
                    {busy === 'assign' ? 'Saving…' : shipment.raw.driver_id ? 'Reassign' : 'Assign'}
                  </Button>
                </div>
                {drivers.length === 0 && (
                  <p className="text-xs text-warning-foreground">
                    No driver accounts yet. Ask a driver to sign up with the Driver account type.
                  </p>
                )}
              </div>

              {/* Status update */}
              <div className="flex flex-col gap-2 rounded-md border p-3">
                <Label htmlFor="drawer-status">Update status</Label>
                <div className="flex gap-2">
                  <NativeSelect
                    id="drawer-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ShipmentStatus)}
                    disabled={busy !== null}
                    className="flex-1"
                  >
                    {DB_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {STATUS_LABELS[s]}
                      </option>
                    ))}
                  </NativeSelect>
                  <Button onClick={handleStatus} disabled={busy !== null}>
                    {busy === 'status' ? 'Saving…' : 'Update'}
                  </Button>
                </div>
                <Input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional note for the timeline"
                  maxLength={200}
                />
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Driver progress and delivery (with proof) are recorded from the driver portal.
                </p>
              </div>

              {error && (
                <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  {error}
                </p>
              )}

              {pod && (
                <div className="flex flex-col gap-2 rounded-md border border-primary/25 bg-primary/5 p-3">
                  <h3 className="text-xs font-medium uppercase tracking-wide text-primary">Proof of delivery</h3>
                  <p className="text-sm">
                    Received by <span className="font-medium">{pod.received_by}</span> · {formatTime(pod.delivered_at)}
                  </p>
                  {pod.notes && <p className="text-xs text-muted-foreground">Notes: {pod.notes}</p>}
                  <div className="flex flex-wrap items-start gap-3">
                    {pod.signature_text && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={pod.signature_text} alt="Receiver signature" className="h-20 rounded border bg-card" />
                    )}
                    {pod.photo_data && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={pod.photo_data} alt="Delivery photo" className="h-20 rounded border object-cover" />
                    )}
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-2">
                <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Manifest</h3>
                {shipment.items.length === 0 ? (
                  <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
                    No manifest items recorded for this shipment.
                  </p>
                ) : (
                  <ul className="divide-y rounded-md border">
                    {shipment.items.map((item, i) => (
                      <li key={`${item.name}-${i}`} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
                        <span className="flex items-center gap-2">
                          <Package className="size-3.5 text-muted-foreground" aria-hidden="true" />
                          {item.name}
                        </span>
                        <span className="font-mono text-xs whitespace-nowrap">
                          {item.qty.toLocaleString()} {item.unit}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Timeline</h3>
                {loadingDetail && events.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Loading timeline…</p>
                ) : events.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No events recorded yet.</p>
                ) : (
                  <ol className="flex max-h-52 flex-col gap-2 overflow-y-auto rounded-md border p-3">
                    {events.map((ev) => (
                      <li key={ev.id} className="flex items-start justify-between gap-3 text-xs">
                        <span className="text-foreground">
                          <span className="font-medium">{ev.status ? STATUS_LABELS[ev.status] : 'Update'}</span>
                          {ev.note ? <span className="text-muted-foreground"> — {ev.note}</span> : null}
                        </span>
                        <time className="shrink-0 font-mono text-[10px] text-muted-foreground">
                          {formatTime(ev.created_at)}
                        </time>
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              <Link
                href={`/track/${encodeURIComponent(shipment.id)}`}
                target="_blank"
                className={cn(buttonVariants({ variant: 'outline' }), 'w-full')}
              >
                Open customer tracking page
                <ExternalLink className="size-3.5" aria-hidden="true" />
              </Link>

              <Button
                variant="destructive"
                className="w-full"
                onClick={handleDelete}
                disabled={busy !== null}
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
                {busy === 'delete' ? 'Deleting…' : 'Delete shipment'}
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
