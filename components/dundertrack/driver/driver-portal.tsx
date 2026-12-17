'use client'

import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  LocateFixed,
  MapPin,
  Navigation,
  Package,
  Phone,
  Radio,
  RefreshCw,
  Satellite,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button, buttonVariants } from '@/components/ui/button'
import { getMyProfile, getShipmentDetail, listShipments, recordLocation, updateShipmentStatus } from '@/lib/api'
import { formatTime, haversineKm, moveToward, timeAgo } from '@/lib/geo'
import { announceRealtime } from '@/lib/realtime-status'
import { toUiShipment, formatCoords, type UiShipment } from '@/lib/shipment-view'
import { getSupabase } from '@/lib/supabase/client'
import type { Profile, Shipment } from '@/lib/types'
import { cn } from '@/lib/utils'
import { ProofOfDeliveryDialog } from './proof-of-delivery-dialog'
import { StatusBadge } from '../status-badge'

type GpsMode = 'off' | 'live' | 'sim'

export function DriverPortal() {
  const router = useRouter()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [shipments, setShipments] = useState<Shipment[]>([])
  const [selectedDbId, setSelectedDbId] = useState<string | null>(null)
  const [trail, setTrail] = useState<[number, number][]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [actionBusy, setActionBusy] = useState(false)

  const [gpsMode, setGpsMode] = useState<GpsMode>('off')
  const [gpsError, setGpsError] = useState<string | null>(null)
  const [lastFix, setLastFix] = useState<{ lat: number; lng: number; accuracy: number | null; at: string } | null>(null)

  const [podTarget, setPodTarget] = useState<UiShipment | null>(null)

  const shipmentsRef = useRef<Shipment[]>([])
  const selectedDbIdRef = useRef<string | null>(null)
  const watchIdRef = useRef<number | null>(null)
  const simTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const lastSentRef = useRef<{ lat: number; lng: number; at: number } | null>(null)

  useEffect(() => {
    shipmentsRef.current = shipments
  }, [shipments])

  useEffect(() => {
    selectedDbIdRef.current = selectedDbId
  }, [selectedDbId])

  const clearTimers = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current)
    }
    watchIdRef.current = null
    if (simTimerRef.current !== null) clearInterval(simTimerRef.current)
    simTimerRef.current = null
  }, [])

  const stopGps = useCallback(() => {
    clearTimers()
    setGpsMode('off')
  }, [clearTimers])

  useEffect(() => () => clearTimers(), [clearTimers])

  const showNotice = useCallback((text: string) => {
    setNotice(text)
    window.setTimeout(() => setNotice((cur) => (cur === text ? null : cur)), 6000)
  }, [])

  const load = useCallback(async () => {
    try {
      const p = await getMyProfile()
      if (!p) {
        router.replace('/login')
        return
      }
      if (p.role !== 'driver') {
        router.replace('/dashboard')
        return
      }
      setProfile(p)
      const list = await listShipments()
      setShipments(list)
      setSelectedDbId((prev) => {
        if (prev && list.some((s) => s.id === prev)) return prev
        const active = list.find((s) => ['assigned', 'picked_up', 'in_transit'].includes(s.status))
        return active?.id ?? list[0]?.id ?? null
      })
      setLoadError(null)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not load your route')
    } finally {
      setLoading(false)
    }
  }, [router])

  useEffect(() => {
    load()
  }, [load])

  // Realtime: status / assignment changes made by dispatch.
  useEffect(() => {
    if (!profile) return
    const supabase = getSupabase()
    if (!supabase) return
    const channel = supabase
      .channel(`driver-${profile.id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'shipments' }, (payload) => {
        const updated = payload.new as Shipment
        setShipments((prev) => prev.map((s) => (s.id === updated.id ? { ...s, ...updated } : s)))
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'shipments' }, (payload) => {
        const created = payload.new as Shipment
        setShipments((prev) => (prev.some((s) => s.id === created.id) ? prev : [created, ...prev]))
        setSelectedDbId((prev) => {
          if (prev) return prev
          selectedDbIdRef.current = created.id
          return created.id
        })
      })
      .subscribe((status) => {
        announceRealtime(status === 'SUBSCRIBED')
      })
    return () => {
      announceRealtime(false)
      supabase.removeChannel(channel)
    }
  }, [profile])

  const selectedRaw = useMemo(
    () => shipments.find((s) => s.id === selectedDbId) ?? null,
    [shipments, selectedDbId],
  )

  // Load the recorded GPS trail for the active shipment.
  useEffect(() => {
    if (!selectedRaw?.id) {
      setTrail([])
      return
    }
    let cancelled = false
    const dbId = selectedRaw.id
    getShipmentDetail(dbId)
      .then((d) => {
        if (!cancelled) setTrail(d.locations.map((l) => [l.lat, l.lng] as [number, number]))
      })
      .catch(() => {
        // Trail is visual only; GPS broadcasts still work.
      })
    return () => {
      cancelled = true
    }
  }, [selectedRaw?.id, selectedRaw?.last_location_at, selectedRaw?.status])

  const now = useMemo(() => new Date(), [shipments]) // eslint-disable-line react-hooks/exhaustive-deps
  const uiShipments: UiShipment[] = useMemo(
    () => shipments.map((s) => toUiShipment(s, profile?.full_name ?? null, now)),
    [shipments, profile, now],
  )
  const selected = uiShipments.find((s) => s.dbId === selectedDbId) ?? null

  function applyFix(dbId: string, loc: { lat: number; lng: number; accuracy: number | null; at: string }) {
    setShipments((prev) =>
      prev.map((s) =>
        s.id === dbId ? { ...s, current_lat: loc.lat, current_lng: loc.lng, last_location_at: loc.at } : s,
      ),
    )
    setLastFix(loc)
  }

  function handleGpsFailure(err: GeolocationPositionError) {
    const messages: Record<number, string> = {
      1: 'Location permission denied. Allow location access in the browser, or use Simulated GPS below.',
      2: 'Location unavailable. Check GPS or network, or use Simulated GPS below.',
      3: 'Location request timed out. Retrying…',
    }
    setGpsError(messages[err.code] ?? err.message)
    if (err.code === 1) stopGps()
  }

  async function sendLivePosition(pos: GeolocationPosition) {
    const dbId = selectedDbIdRef.current
    const ship = shipmentsRef.current.find((s) => s.id === dbId)
    if (!dbId || !ship) return
    if (ship.status === 'delivered' || ship.status === 'cancelled') {
      stopGps()
      setGpsError('Shipment is already closed. Live sharing stopped.')
      return
    }
    const lat = pos.coords.latitude
    const lng = pos.coords.longitude
    const nowMs = Date.now()
    const last = lastSentRef.current
    if (last) {
      const since = nowMs - last.at
      if (since < 1200) return
      if (since < 2500 && haversineKm({ lat, lng }, { lat: last.lat, lng: last.lng }) < 8) return
    }
    lastSentRef.current = { lat, lng, at: nowMs }
    try {
      const loc = await recordLocation({
        shipmentId: dbId,
        lat,
        lng,
        accuracy: Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null,
        speed: pos.coords.speed !== null && Number.isFinite(pos.coords.speed) ? pos.coords.speed * 3.6 : null,
        heading: pos.coords.heading !== null && Number.isFinite(pos.coords.heading) ? pos.coords.heading : null,
      })
      applyFix(dbId, {
        lat: loc.lat,
        lng: loc.lng,
        accuracy: loc.accuracy_m,
        at: loc.recorded_at,
      })
      setGpsError(null)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not send your location'
      setGpsError(msg)
      if (/closed/i.test(msg)) stopGps()
    }
  }

  function startLiveGps() {
    const ship = selectedRaw
    if (!ship) return
    if (ship.status === 'delivered' || ship.status === 'cancelled') {
      setGpsError('Select an active shipment before sharing location.')
      return
    }
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGpsError('This browser does not support geolocation. Use Simulated GPS below.')
      return
    }
    clearTimers()
    lastSentRef.current = null
    setGpsError(null)
    setGpsMode('live')
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        void sendLivePosition(pos)
      },
      handleGpsFailure,
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 10000 },
    )
  }

  function startSimulatedGps() {
    const ship = selectedRaw
    if (!ship) return
    if (ship.status === 'delivered' || ship.status === 'cancelled') {
      setGpsError('Select an active shipment before starting the simulation.')
      return
    }
    clearTimers()
    lastSentRef.current = null
    setGpsError(null)
    setGpsMode('sim')

    let cursor = {
      lat: ship.current_lat ?? ship.origin_lat,
      lng: ship.current_lng ?? ship.origin_lng,
    }
    const destination = { lat: ship.destination_lat, lng: ship.destination_lng }
    const stepKm = 0.25 // roughly 0.125 km/s — accelerated for demos
    const shipDbId = ship.id

    simTimerRef.current = setInterval(() => {
      const current = shipmentsRef.current.find((s) => s.id === shipDbId)
      if (!current || current.status === 'delivered' || current.status === 'cancelled') {
        stopGps()
        return
      }
      if (selectedDbIdRef.current !== shipDbId) {
        stopGps()
        return
      }
      const remaining = haversineKm(cursor, destination)
      const arrived = remaining < 0.05
      cursor = arrived ? { ...destination } : moveToward(cursor, destination, stepKm)
      const target = { ...cursor }
      void (async () => {
        try {
          const loc = await recordLocation({
            shipmentId: shipDbId,
            lat: target.lat,
            lng: target.lng,
            accuracy: 8,
            speed: arrived ? 0 : 45,
            heading: null,
          })
          applyFix(shipDbId, {
            lat: loc.lat,
            lng: loc.lng,
            accuracy: loc.accuracy_m,
            at: loc.recorded_at,
          })
          if (arrived) {
            stopGps()
            setGpsError(null)
            showNotice('Simulated vehicle reached the destination.')
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Simulated GPS failed'
          setGpsError(msg)
          stopGps()
        }
      })()
    }, 2000)
  }

  function selectShipment(dbId: string) {
    if (dbId === selectedDbId) return
    if (gpsMode !== 'off') stopGps()
    setGpsError(null)
    setLastFix(null)
    setSelectedDbId(dbId)
  }

  async function advanceStatus(status: 'picked_up' | 'in_transit') {
    if (!selectedRaw) return
    setActionBusy(true)
    setActionError(null)
    try {
      const updated = await updateShipmentStatus({
        shipmentId: selectedRaw.id,
        status,
        lat: lastFix?.lat ?? null,
        lng: lastFix?.lng ?? null,
      })
      setShipments((prev) => prev.map((s) => (s.id === updated.id ? { ...s, ...updated } : s)))
      showNotice(`#${updated.tracking_number} marked ${status === 'picked_up' ? 'picked up' : 'in transit'}.`)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update status')
    } finally {
      setActionBusy(false)
    }
  }

  function handleDelivered(dbId: string) {
    const ship = shipmentsRef.current.find((s) => s.id === dbId)
    const stamp = new Date().toISOString()
    setShipments((prev) =>
      prev.map((s) =>
        s.id === dbId
          ? {
              ...s,
              status: 'delivered',
              current_lat: s.destination_lat,
              current_lng: s.destination_lng,
              last_location_at: stamp,
              updated_at: stamp,
            }
          : s,
      ),
    )
    if (selectedDbIdRef.current === dbId) stopGps()
    showNotice(`Proof of delivery saved for #${ship?.tracking_number ?? ''}.`)
  }

  if (loading) {
    return <p className="py-16 text-center text-sm text-muted-foreground">Loading your route…</p>
  }

  if (loadError && !profile) {
    return (
      <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
        {loadError}
        <Button variant="outline" size="sm" className="ml-3" onClick={load}>
          Retry
        </Button>
      </div>
    )
  }

  if (shipments.length === 0) {
    return (
      <div className="rounded-lg border bg-card p-6 text-center">
        <Package className="mx-auto size-6 text-muted-foreground" aria-hidden="true" />
        <p className="mt-2 text-sm font-medium">No shipments assigned yet</p>
        <p className="mt-1 text-xs text-muted-foreground">
          A dispatcher must assign a shipment to you. It will appear here automatically.
        </p>
        <Button variant="outline" size="sm" className="mt-4" onClick={load}>
          <RefreshCw className="size-3.5" aria-hidden="true" />
          Refresh
        </Button>
      </div>
    )
  }

  const doneCount = uiShipments.filter((s) => s.status === 'Delivered').length
  const broadcasting = gpsMode === 'live'
  const simulating = gpsMode === 'sim'
  const rawStatus = selectedRaw?.status
  const closed = rawStatus === 'delivered' || rawStatus === 'cancelled'

  return (
    <div className="flex flex-col gap-4">
      {notice && (
        <p role="status" className="rounded-md border border-primary/25 bg-primary/10 px-3 py-2 text-xs text-primary">
          {notice}
        </p>
      )}

      {uiShipments.length > 1 && (
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Choose active stop">
          {uiShipments.map((s) => (
            <button
              key={s.dbId}
              type="button"
              role="tab"
              aria-selected={s.dbId === selectedDbId}
              onClick={() => selectShipment(s.dbId)}
              className={cn(
                'rounded-md border px-2 py-1 font-mono text-[11px] font-medium transition-colors',
                s.dbId === selectedDbId
                  ? 'border-foreground bg-foreground text-background'
                  : 'border-border bg-card text-muted-foreground hover:text-foreground',
              )}
            >
              #{s.id}
            </button>
          ))}
        </div>
      )}

      <section aria-labelledby="active-delivery" className="overflow-hidden rounded-lg border bg-card">
        {selected && (
          <>
            <div className="flex items-center justify-between gap-2 border-b bg-foreground px-4 py-2 text-background">
              <span className="font-mono text-[11px] uppercase tracking-widest">Active Delivery</span>
              <span className="font-mono text-[11px] opacity-80">{selected.vehicle}</span>
            </div>
            <div className="flex flex-col gap-4 p-4">
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 id="active-delivery" className="font-mono text-3xl font-bold tracking-tight">
                    #{selected.id}
                  </h2>
                  <StatusBadge status={selected.status} />
                </div>
                <p className="text-lg font-medium text-pretty">{selected.client}</p>
                <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
                  <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  {selected.address}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1 rounded-md bg-warning/15 p-3">
                  <span className="flex items-center gap-1 text-xs font-medium text-warning-foreground">
                    <Clock className="size-3.5" aria-hidden="true" />
                    Delivery window
                  </span>
                  <span className="font-mono text-sm font-semibold">{selected.window}</span>
                </div>
                <div className="flex flex-col gap-1 rounded-md bg-muted p-3">
                  <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
                    <Package className="size-3.5" aria-hidden="true" />
                    Load
                  </span>
                  <span className="font-mono text-sm font-semibold">{selected.reams.toLocaleString()} reams</span>
                </div>
              </div>

              {selected.items.length > 0 && (
                <ul className="divide-y rounded-md border text-xs">
                  {selected.items.map((item, i) => (
                    <li key={`${item.name}-${i}`} className="flex items-center justify-between gap-2 px-3 py-2">
                      <span className="text-muted-foreground">{item.name}</span>
                      <span className="font-mono whitespace-nowrap">
                        {item.qty.toLocaleString()} {item.unit}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="rounded-md border p-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-medium text-muted-foreground">Estimated arrival</div>
                    <div className="font-mono text-lg font-semibold">{selected.eta}</div>
                  </div>
                  <div className="text-right text-[11px] text-muted-foreground">
                    <div>{selected.progress}% of route</div>
                    <div>Straight-line estimate</div>
                  </div>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  On route: {selected.origin} → {selected.raw.destination_name}
                </p>
              </div>

              {rawStatus === 'assigned' && (
                <Button size="lg" className="h-11 w-full text-base" disabled={actionBusy} onClick={() => advanceStatus('picked_up')}>
                  <Package className="size-4" aria-hidden="true" />
                  {actionBusy ? 'Saving…' : 'Mark Picked Up'}
                </Button>
              )}
              {rawStatus === 'picked_up' && (
                <Button size="lg" className="h-11 w-full text-base" disabled={actionBusy} onClick={() => advanceStatus('in_transit')}>
                  <Navigation className="size-4" aria-hidden="true" />
                  {actionBusy ? 'Saving…' : 'Start Transit'}
                </Button>
              )}
              {rawStatus === 'in_transit' && (
                <p className="rounded-md bg-primary/10 px-3 py-2 text-xs font-medium text-primary">
                  In transit — keep location broadcasting on until delivery is complete.
                </p>
              )}
              {rawStatus === 'delivered' && (
                <p className="flex items-center gap-1.5 rounded-md bg-primary/10 px-3 py-2 text-xs font-medium text-primary">
                  <CheckCircle2 className="size-3.5" aria-hidden="true" />
                  Delivered. Proof of delivery is on file.
                </p>
              )}
              {actionError && (
                <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  {actionError}
                </p>
              )}

              {selected.phone && (
                <a
                  href={`tel:${selected.phone}`}
                  className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'h-12 w-full text-base')}
                >
                  <Phone className="size-4" aria-hidden="true" />
                  Call {selected.contact}
                </a>
              )}
            </div>
          </>
        )}
      </section>

      {/* Live browser GPS broadcast (v0 switch) */}
      <button
        type="button"
        role="switch"
        aria-checked={broadcasting}
        disabled={!selected || closed}
        onClick={() => (broadcasting ? stopGps() : startLiveGps())}
        className={cn(
          'flex items-center gap-4 rounded-lg border-2 p-4 text-left transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-60',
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
            {broadcasting
              ? lastFix
                ? `${formatCoords(lastFix.lat, lastFix.lng)}${lastFix.accuracy ? ` · ±${Math.round(lastFix.accuracy)}m` : ''} · ${timeAgo(lastFix.at)}`
                : 'Waiting for GPS fix…'
              : 'Tap to share browser GPS'}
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

      {/* Simulated GPS for reliable demos */}
      <section
        aria-label="Simulated GPS"
        className={cn(
          'flex items-center justify-between gap-3 rounded-lg border-2 p-3',
          simulating ? 'border-primary/40 bg-primary/5' : 'border-border bg-card',
        )}
      >
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted">
            <Satellite className="size-4" aria-hidden="true" />
          </span>
          <div className="flex flex-col gap-0.5">
            <span className="text-sm font-semibold">Simulated GPS (demo)</span>
            <span className="text-xs text-muted-foreground">
              Moves the vehicle along the route every 2 s. Accelerated for demos when real GPS is not available.
            </span>
            {simulating && (
              <span className="font-mono text-[11px] text-primary">
                {lastFix ? `${formatCoords(lastFix.lat, lastFix.lng)} · updated ${formatTime(lastFix.at)}` : 'Starting simulation…'}
              </span>
            )}
            {!simulating && lastFix && !broadcasting && (
              <span className="font-mono text-[11px] text-muted-foreground">
                Last fix {formatCoords(lastFix.lat, lastFix.lng)} · {timeAgo(lastFix.at)}
              </span>
            )}
          </div>
        </div>
        <Button
          size="sm"
          variant={simulating ? 'destructive' : 'outline'}
          disabled={!selected || closed || broadcasting}
          onClick={() => (simulating ? stopGps() : startSimulatedGps())}
          className="shrink-0"
        >
          {simulating ? 'Stop' : 'Start'}
        </Button>
      </section>

      {gpsError && (
        <p role="alert" className="flex items-start gap-1.5 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          {gpsError}
        </p>
      )}

      {(broadcasting || simulating) && (
        <p className="flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
          <LocateFixed className="size-3.5" aria-hidden="true" />
          {simulating ? 'SIMULATED GPS ON' : 'BROWSER GEOLOCATION ON'} · {shipments.length} STOP{shipments.length === 1 ? '' : 'S'}
        </p>
      )}

      <section aria-labelledby="waypoints-title" className="flex flex-col overflow-hidden rounded-lg border bg-card">
        <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
          <h2 id="waypoints-title" className="text-sm font-semibold">
            Today&apos;s Stops
          </h2>
          <span className="font-mono text-xs text-muted-foreground">
            {doneCount}/{uiShipments.length} DONE
          </span>
        </div>
        <div className="h-1 bg-muted">
          <div
            className="h-full bg-primary transition-all"
            style={{ width: `${(doneCount / Math.max(1, uiShipments.length)) * 100}%` }}
          />
        </div>
        <ol className="flex flex-col divide-y">
          {uiShipments.map((w, i) => {
            const done = w.status === 'Delivered'
            const isActive = w.dbId === selectedDbId
            const disabled = w.status === 'Delivered' || w.status === 'Cancelled'
            return (
              <li key={w.dbId} className={cn('flex flex-col gap-3 p-4', isActive && 'bg-primary/5')}>
                <button
                  type="button"
                  onClick={() => selectShipment(w.dbId)}
                  className="flex items-start gap-3 text-left"
                  aria-label={`Select stop ${w.id}`}
                >
                  <span
                    className={cn(
                      'flex size-7 shrink-0 items-center justify-center rounded-full font-mono text-xs font-semibold',
                      done
                        ? 'bg-primary text-primary-foreground'
                        : isActive
                          ? 'border-2 border-primary text-primary'
                          : 'border-2 border-border text-muted-foreground',
                    )}
                  >
                    {done ? <CheckCircle2 className="size-4" aria-label="Delivered" /> : i + 1}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={cn('font-medium', done && 'text-muted-foreground line-through')}>
                        {w.client}
                      </span>
                      {isActive && (
                        <span className="rounded-sm bg-primary px-1.5 py-0.5 font-mono text-[9px] font-semibold text-primary-foreground">
                          ACTIVE
                        </span>
                      )}
                    </div>
                    <span className="text-sm text-muted-foreground">{w.address}</span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      #{w.id} · {w.window} · {w.reams.toLocaleString()} REAMS
                    </span>
                    <div className="mt-1 flex items-center gap-2">
                      <StatusBadge status={w.status} />
                    </div>
                  </div>
                </button>
                {!done && (
                  <div className="grid grid-cols-2 gap-2 pl-10">
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${w.raw.destination_lat},${w.raw.destination_lng}&travelmode=driving`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={cn(buttonVariants({ variant: 'outline' }), 'h-11')}
                    >
                      <Navigation className="size-4" aria-hidden="true" />
                      Navigate
                    </a>
                    <Button className="h-11" disabled={disabled} onClick={() => setPodTarget(w)}>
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
        target={podTarget}
        onOpenChange={(open) => !open && setPodTarget(null)}
        onDelivered={handleDelivered}
      />
    </div>
  )
}
