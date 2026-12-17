'use client'

import { Boxes, Building2, LayoutDashboard, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import {
  assignShipment,
  deleteShipment,
  getMyProfile,
  listProfiles,
  listRecentLocations,
  listShipments,
  updateShipmentStatus,
} from '@/lib/api'
import { timeAgo } from '@/lib/geo'
import { announceRealtime } from '@/lib/realtime-status'
import { toUiShipment, type UiShipment } from '@/lib/shipment-view'
import { getSupabase } from '@/lib/supabase/client'
import { NOT_CONFIGURED_MESSAGE } from '@/lib/supabase/env'
import type { LocationPoint, Profile, Shipment, ShipmentStatus } from '@/lib/types'
import { cn } from '@/lib/utils'
import { ActivityFeed, type AlertState } from './activity-feed'
import { CreateShipmentDialog } from './create-shipment-dialog'
import { FleetMap } from './fleet-map'
import { InventoryPanel } from './inventory-panel'
import { ShipmentDrawer } from './shipment-drawer'
import { ShipmentsTable } from './shipments-table'
import { StatsGrid } from './stats-grid'
import { SuppliersPanel } from './suppliers-panel'

type Tab = 'console' | 'inventory' | 'suppliers'

const TABS: { id: Tab; label: string; Icon: typeof LayoutDashboard }[] = [
  { id: 'console', label: 'Console', Icon: LayoutDashboard },
  { id: 'inventory', label: 'Inventory Forecast', Icon: Boxes },
  { id: 'suppliers', label: 'Suppliers', Icon: Building2 },
]

export function DispatcherConsole() {
  const router = useRouter()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [shipments, setShipments] = useState<Shipment[]>([])
  const [people, setPeople] = useState<Profile[]>([])
  const [trails, setTrails] = useState<Record<string, [number, number][]>>({})
  const [now, setNow] = useState(() => new Date())
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(null)

  const [tab, setTab] = useState<Tab>('console')
  const [selectedVehicle, setSelectedVehicle] = useState<string | null>(null)
  const [inspectedDbId, setInspectedDbId] = useState<string | null>(null)
  const [detailVersion, setDetailVersion] = useState(0)
  const [createOpen, setCreateOpen] = useState(false)
  const [resolutions, setResolutions] = useState<Record<string, string>>({})
  const [busyAlertId, setBusyAlertId] = useState<string | null>(null)

  const inspectedRef = useRef<string | null>(null)
  useEffect(() => {
    inspectedRef.current = inspectedDbId
  }, [inspectedDbId])

  const showNotice = useCallback((text: string, tone: 'success' | 'error' = 'success') => {
    setNotice({ text, tone })
    window.setTimeout(() => {
      setNotice((cur) => (cur?.text === text ? null : cur))
    }, 6000)
  }, [])

  const load = useCallback(async () => {
    try {
      const p = await getMyProfile()
      if (!p) {
        router.replace('/login')
        return
      }
      if (p.role !== 'dispatcher' && p.role !== 'admin') {
        router.replace('/dashboard')
        return
      }
      setProfile(p)
      const [list, allPeople, locs] = await Promise.all([
        listShipments(),
        listProfiles(),
        listRecentLocations(),
      ])
      setShipments(list)
      setPeople(allPeople)
      const trailMap: Record<string, [number, number][]> = {}
      for (const loc of locs) {
        ;(trailMap[loc.shipment_id] ??= []).push([loc.lat, loc.lng])
      }
      setTrails(trailMap)
      setLoadError(null)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : NOT_CONFIGURED_MESSAGE)
    } finally {
      setLoading(false)
    }
  }, [router])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000)
    return () => clearInterval(timer)
  }, [])

  // Realtime: shipment changes + incoming GPS positions.
  useEffect(() => {
    if (!profile) return
    const supabase = getSupabase()
    if (!supabase) return

    const channel = supabase
      .channel('dispatcher-fleet')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'shipments' }, (payload) => {
        const updated = payload.new as Shipment
        setShipments((prev) => prev.map((s) => (s.id === updated.id ? { ...s, ...updated } : s)))
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'shipments' }, (payload) => {
        const created = payload.new as Shipment
        setShipments((prev) => (prev.some((s) => s.id === created.id) ? prev : [created, ...prev]))
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'shipments' }, (payload) => {
        const removed = payload.old as Partial<Shipment>
        if (removed.id) setShipments((prev) => prev.filter((s) => s.id !== removed.id))
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'locations' }, (payload) => {
        const loc = payload.new as LocationPoint
        setTrails((prev) => ({
          ...prev,
          [loc.shipment_id]: [...(prev[loc.shipment_id] ?? []), [loc.lat, loc.lng]],
        }))
      })
      .subscribe((status) => {
        announceRealtime(status === 'SUBSCRIBED')
      })

    return () => {
      announceRealtime(false)
      supabase.removeChannel(channel)
    }
  }, [profile])

  const drivers = useMemo(() => people.filter((p) => p.role === 'driver'), [people])
  const customers = useMemo(() => people.filter((p) => p.role === 'customer'), [people])
  const driverNames = useMemo(() => {
    const map: Record<string, string> = {}
    for (const p of drivers) map[p.id] = p.full_name || 'Unnamed driver'
    return map
  }, [drivers])

  const uiShipments: UiShipment[] = useMemo(
    () =>
      shipments
        .map((s) => toUiShipment(s, s.driver_id ? driverNames[s.driver_id] : null, now))
        .sort((a, b) => {
          const order = { Delayed: 0, 'In Transit': 1, Pending: 2, Delivered: 3, Cancelled: 4 }
          return order[a.status] - order[b.status] || b.raw.created_at.localeCompare(a.raw.created_at)
        }),
    [shipments, driverNames, now],
  )

  const inspected = useMemo(
    () => uiShipments.find((s) => s.dbId === inspectedDbId) ?? null,
    [uiShipments, inspectedDbId],
  )

  const stats = useMemo(() => {
    const active = uiShipments.filter((s) => s.status !== 'Delivered' && s.status !== 'Cancelled')
    const moving = uiShipments.filter((s) => s.status === 'In Transit' || s.status === 'Delayed')
    const delayed = uiShipments.filter((s) => s.status === 'Delayed').length
    const delivered = uiShipments.filter((s) => s.status === 'Delivered').length
    const denominator = delivered + delayed
    return {
      activeShipments: active.length,
      inTransitReams: moving.reduce((sum, s) => sum + s.reams, 0),
      delayed,
      onTimeRate: denominator > 0 ? (delivered / denominator) * 100 : null,
    }
  }, [uiShipments])

  const alerts: AlertState[] = useMemo(() => {
    const out: AlertState[] = []
    for (const ui of uiShipments) {
      if (ui.status === 'Delivered' || ui.status === 'Cancelled') continue
      const r = ui.risk
      if (r.level === 'low') continue
      const id = `risk-${ui.dbId}`
      out.push({
        id,
        severity: r.level === 'high' ? 'critical' : 'warning',
        title: `#${ui.id} — ${r.level === 'high' ? 'High delay risk' : 'Delay watch'}`,
        detail: `${ui.client} · ${r.reasons.join(' ')}`,
        recommendation: r.recommendation,
        time: ui.raw.last_location_at ? timeAgo(ui.raw.last_location_at, now) : 'no GPS yet',
        shipmentDbId: ui.dbId,
        shipmentLabel: ui.id,
        actions: r.level === 'high' ? ['notify', 'reroute'] : ['notify'],
        resolution: resolutions[id],
      })
    }
    for (const ui of uiShipments) {
      if (ui.status !== 'Delivered') continue
      const ageHours = (now.getTime() - new Date(ui.raw.updated_at).getTime()) / 3600000
      if (ageHours > 24) continue
      out.push({
        id: `delivered-${ui.dbId}`,
        severity: 'info',
        title: `#${ui.id} — Delivered`,
        detail: `${ui.client} · ${ui.address}`,
        time: timeAgo(ui.raw.updated_at, now),
        shipmentDbId: ui.dbId,
        shipmentLabel: ui.id,
        actions: [],
      })
    }
    const rank = { critical: 0, warning: 1, info: 2 }
    return out.sort((a, b) => rank[a.severity] - rank[b.severity]).slice(0, 15)
  }, [uiShipments, resolutions, now])

  function updateShipment(updated: Shipment) {
    setShipments((prev) => prev.map((s) => (s.id === updated.id ? { ...s, ...updated } : s)))
    setDetailVersion((v) => v + 1)
  }

  function handleCreated(created: Shipment) {
    setShipments((prev) => (prev.some((s) => s.id === created.id) ? prev : [created, ...prev]))
    setSelectedVehicle(created.tracking_number)
    setInspectedDbId(created.id)
    showNotice(`Shipment #${created.tracking_number} created.`)
  }

  async function handleAssign(shipmentDbId: string, driverId: string) {
    const updated = await assignShipment(shipmentDbId, driverId)
    updateShipment(updated)
  }

  async function handleSetStatus(shipmentDbId: string, status: ShipmentStatus, note?: string | null) {
    const updated = await updateShipmentStatus({ shipmentId: shipmentDbId, status, note })
    updateShipment(updated)
  }

  async function handleDelete(shipmentDbId: string) {
    await deleteShipment(shipmentDbId)
    setShipments((prev) => prev.filter((s) => s.id !== shipmentDbId))
    setInspectedDbId((cur) => (cur === shipmentDbId ? null : cur))
    const target = shipments.find((s) => s.id === shipmentDbId)
    if (target) {
      setSelectedVehicle((cur) => (cur === target.tracking_number ? null : cur))
    }
  }

  function focusShipment(dbId: string) {
    const ui = uiShipments.find((s) => s.dbId === dbId)
    if (!ui) return
    setInspectedDbId(dbId)
    setSelectedVehicle(ui.id)
  }

  async function handleAlertAction(alertId: string, action: 'notify' | 'reroute') {
    const alert = alerts.find((a) => a.id === alertId)
    if (!alert?.shipmentDbId) return
    const shipment = shipments.find((s) => s.id === alert.shipmentDbId)
    if (!shipment) return
    setBusyAlertId(alertId)
    try {
      const note =
        action === 'notify'
          ? 'Dispatcher marked client as notified'
          : 'Dispatcher requested a reroute'
      const updated = await updateShipmentStatus({
        shipmentId: shipment.id,
        status: shipment.status,
        note,
      })
      updateShipment(updated)
      const stamp = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
      setResolutions((prev) => ({
        ...prev,
        [alertId]: `${action === 'notify' ? 'Client notified' : 'Reroute requested'} · logged to timeline · ${stamp}`,
      }))
      if (action === 'reroute') setSelectedVehicle(shipment.tracking_number)
      showNotice(
        action === 'notify'
          ? 'Client notification logged on the shipment timeline.'
          : 'Reroute request logged on the shipment timeline.',
      )
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Action failed', 'error')
    } finally {
      setBusyAlertId(null)
    }
  }

  if (loading) {
    return <p className="py-16 text-center text-sm text-muted-foreground">Loading dispatch console…</p>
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

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Dispatcher sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              'flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
              tab === t.id
                ? 'border-foreground bg-foreground text-background'
                : 'border-border bg-card text-muted-foreground hover:text-foreground',
            )}
          >
            <t.Icon className="size-3.5" aria-hidden="true" />
            {t.label}
          </button>
        ))}
      </div>

      {notice && (
        <div
          role={notice.tone === 'error' ? 'alert' : 'status'}
          className={cn(
            'flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-xs',
            notice.tone === 'error'
              ? 'border-destructive/30 bg-destructive/10 text-destructive'
              : 'border-primary/25 bg-primary/10 text-primary',
          )}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss message">
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {tab === 'console' && (
        <>
          <StatsGrid
            activeShipments={stats.activeShipments}
            inTransitReams={stats.inTransitReams}
            delayed={stats.delayed}
            onTimeRate={stats.onTimeRate}
          />

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-6">
            <div className="lg:col-span-2">
              <FleetMap
                shipments={uiShipments}
                trails={Object.fromEntries(
                  uiShipments.map((s) => [s.id, trails[s.raw.id] ?? []]),
                )}
                selectedId={selectedVehicle}
                onSelect={(tracking) => {
                  setSelectedVehicle(tracking)
                  if (tracking) {
                    const ui = uiShipments.find((s) => s.id === tracking)
                    if (ui) setInspectedDbId(ui.dbId)
                  }
                }}
              />
            </div>
            <div className="flex lg:col-span-1">
              <div className="flex w-full flex-col lg:relative">
                <div className="flex flex-col lg:absolute lg:inset-0">
                  <ActivityFeed
                    alerts={alerts}
                    busyAlertId={busyAlertId}
                    onAction={handleAlertAction}
                    onFocusShipment={focusShipment}
                  />
                </div>
              </div>
            </div>
          </div>

          <ShipmentsTable
            shipments={uiShipments}
            onInspect={(s) => {
              setInspectedDbId(s.dbId)
              setSelectedVehicle(s.id)
            }}
            onNew={() => setCreateOpen(true)}
          />

          <ShipmentDrawer
            shipment={inspected}
            drivers={drivers}
            detailVersion={detailVersion}
            onOpenChange={(open) => {
              if (!open) {
                setInspectedDbId(null)
                setSelectedVehicle(null)
              }
            }}
            onAssign={handleAssign}
            onSetStatus={handleSetStatus}
            onDelete={handleDelete}
            onMessage={(text, tone) => showNotice(text, tone ?? 'success')}
          />

          <CreateShipmentDialog
            open={createOpen}
            onOpenChange={setCreateOpen}
            customers={customers}
            onCreated={handleCreated}
          />
        </>
      )}

      {tab === 'inventory' && <InventoryPanel />}
      {tab === 'suppliers' && <SuppliersPanel />}
    </div>
  )
}
