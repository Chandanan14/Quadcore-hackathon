'use client'

import { useMemo, useState } from 'react'
import {
  initialAlerts,
  shipments as seedShipments,
  vehicles as seedVehicles,
  type Shipment,
  type Vehicle,
} from '@/lib/dundertrack-data'
import { ActivityFeed, type AlertState } from './activity-feed'
import { FleetMap } from './fleet-map'
import { ShipmentDrawer } from './shipment-drawer'
import { ShipmentsTable } from './shipments-table'
import { StatsGrid } from './stats-grid'

export function DispatcherConsole() {
  const [vehicles, setVehicles] = useState<Vehicle[]>(seedVehicles)
  const [alerts, setAlerts] = useState<AlertState[]>(initialAlerts)
  const [selectedVehicle, setSelectedVehicle] = useState<string | null>(null)
  const [inspected, setInspected] = useState<Shipment | null>(null)

  const delayed = useMemo(() => seedShipments.filter((s) => s.status === 'Delayed').length, [])

  function handleAction(alertId: string, action: 'notify' | 'reroute') {
    const alert = alerts.find((a) => a.id === alertId)
    if (!alert) return
    const stamp = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

    if (action === 'reroute') {
      const shipment = seedShipments.find((s) => s.id === alert.shipmentId)
      if (shipment) {
        setVehicles((prev) =>
          prev.map((v) => (v.id === shipment.vehicle ? { ...v, status: 'On Route', speed: v.speed * 1.4 } : v)),
        )
        setSelectedVehicle(shipment.vehicle)
      }
    }

    setAlerts((prev) =>
      prev.map((a) => {
        if (a.id === alertId) {
          return {
            ...a,
            resolution:
              action === 'notify'
                ? `Client notified via SMS + email · ${stamp}`
                : `Reroute pushed to driver via I-476 · ${stamp}`,
          }
        }
        if (action === 'reroute' && a.shipmentId === alert.shipmentId && !a.resolution && a.actions.includes('reroute')) {
          return { ...a, resolution: `Resolved by reroute · ${stamp}` }
        }
        return a
      }),
    )
  }

  function focusShipment(id: string) {
    const shipment = seedShipments.find((s) => s.id === id)
    if (shipment) setInspected(shipment)
  }

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      <StatsGrid delayed={delayed} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-6">
        <div className="lg:col-span-2">
          <FleetMap vehicles={vehicles} selectedId={selectedVehicle} onSelect={setSelectedVehicle} />
        </div>
        <div className="flex lg:col-span-1">
          <div className="flex w-full flex-col lg:relative">
            <div className="flex flex-col lg:absolute lg:inset-0">
              <ActivityFeed alerts={alerts} onAction={handleAction} onFocusShipment={focusShipment} />
            </div>
          </div>
        </div>
      </div>

      <ShipmentsTable shipments={seedShipments} onInspect={setInspected} />

      <ShipmentDrawer shipment={inspected} onOpenChange={(open) => !open && setInspected(null)} />
    </div>
  )
}
