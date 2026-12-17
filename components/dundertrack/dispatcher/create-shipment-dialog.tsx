'use client'

import { Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/native-select'
import { createShipment, type NewShipmentInput } from '@/lib/api'
import { isValidCoords } from '@/lib/geo'
import type { ManifestItem, Profile, Shipment } from '@/lib/types'

const SAMPLE = {
  client_name: 'Lackawanna County Annex',
  contact_name: 'Gloria Mendez',
  contact_phone: '+15705550142',
  delivery_address: '200 Adams Ave, Scranton, PA 18503',
  delivery_window: '2:30 PM – 3:15 PM',
  origin_name: 'Scranton Warehouse',
  origin_lat: '41.4090',
  origin_lng: '-75.6624',
  destination_name: 'Lackawanna County Annex, Scranton',
  destination_lat: '41.4090',
  destination_lng: '-75.6624',
  vehicle_code: 'TRK-07',
  manifest: '20lb Copy Paper, Letter | 100 | Reams\nCardstock 110lb, White | 25 | Boxes',
}

function parseManifest(text: string): ManifestItem[] | 'invalid' {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  const items: ManifestItem[] = []
  for (const line of lines) {
    const parts = line.split('|').map((p) => p.trim())
    if (parts.length !== 3 || !parts[0]) return 'invalid'
    const qty = Number(parts[1])
    if (!Number.isFinite(qty) || qty <= 0) return 'invalid'
    items.push({ name: parts[0], qty: Math.round(qty), unit: parts[2] || 'units' })
  }
  return items
}

export function CreateShipmentDialog({
  open,
  onOpenChange,
  customers,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  customers: Profile[]
  onCreated: (shipment: Shipment) => void
}) {
  const [clientName, setClientName] = useState('')
  const [contactName, setContactName] = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [address, setAddress] = useState('')
  const [windowText, setWindowText] = useState('')
  const [originName, setOriginName] = useState('Scranton Warehouse')
  const [originLat, setOriginLat] = useState('41.4090')
  const [originLng, setOriginLng] = useState('-75.6624')
  const [destName, setDestName] = useState('')
  const [destLat, setDestLat] = useState('')
  const [destLng, setDestLng] = useState('')
  const [vehicleCode, setVehicleCode] = useState('')
  const [customerId, setCustomerId] = useState('')
  const [promisedAt, setPromisedAt] = useState('')
  const [manifestText, setManifestText] = useState('')
  const [routeText, setRouteText] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) {
      setError(null)
      setBusy(false)
    }
  }, [open])

  function fillSample() {
    setClientName(SAMPLE.client_name)
    setContactName(SAMPLE.contact_name)
    setContactPhone(SAMPLE.contact_phone)
    setAddress(SAMPLE.delivery_address)
    setWindowText(SAMPLE.delivery_window)
    setOriginName(SAMPLE.origin_name)
    setOriginLat(SAMPLE.origin_lat)
    setOriginLng(SAMPLE.origin_lng)
    setDestName(SAMPLE.destination_name)
    setDestLat(SAMPLE.destination_lat)
    setDestLng(SAMPLE.destination_lng)
    setVehicleCode(SAMPLE.vehicle_code)
    setManifestText(SAMPLE.manifest)
  }

  function parseRoute(text: string): [number, number][] | null | 'invalid' {
    const lines = text
      .split(/\n|;/)
      .map((l) => l.trim())
      .filter(Boolean)
    if (lines.length === 0) return null
    const points: [number, number][] = []
    for (const line of lines) {
      const parts = line.split(',').map((p) => Number(p.trim()))
      if (parts.length !== 2 || !isValidCoords(parts[0], parts[1])) return 'invalid'
      points.push([parts[0], parts[1]])
    }
    return points
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    const oLat = Number(originLat)
    const oLng = Number(originLng)
    const dLat = Number(destLat)
    const dLng = Number(destLng)

    if (clientName.trim().length < 2) {
      setError('Client name is required.')
      return
    }
    if (!originName.trim() || !destName.trim()) {
      setError('Origin and destination names are required.')
      return
    }
    if (!isValidCoords(oLat, oLng)) {
      setError('Origin coordinates are invalid (latitude -90..90, longitude -180..180).')
      return
    }
    if (!isValidCoords(dLat, dLng)) {
      setError('Destination coordinates are invalid. Use the client address coordinates.')
      return
    }
    const items = parseManifest(manifestText)
    if (items === 'invalid') {
      setError('Manifest lines must look like: Item name | 100 | Reams')
      return
    }
    const route = parseRoute(routeText)
    if (route === 'invalid') {
      setError("Route waypoints must be one 'latitude, longitude' pair per line.")
      return
    }

    const input: NewShipmentInput = {
      customer_id: customerId || null,
      client_name: clientName.trim(),
      contact_name: contactName.trim() || null,
      contact_phone: contactPhone.trim() || null,
      delivery_address: address.trim() || null,
      delivery_window: windowText.trim() || null,
      origin_name: originName.trim(),
      origin_lat: oLat,
      origin_lng: oLng,
      destination_name: destName.trim(),
      destination_lat: dLat,
      destination_lng: dLng,
      manifest_items: items,
      vehicle_code: vehicleCode.trim() || null,
      estimated_delivery_at: promisedAt ? new Date(promisedAt).toISOString() : null,
      notes: notes.trim() || null,
      route,
    }

    setBusy(true)
    try {
      const created = await createShipment(input)
      onCreated(created)
      setClientName('')
      setContactName('')
      setContactPhone('')
      setAddress('')
      setWindowText('')
      setDestName('')
      setDestLat('')
      setDestLng('')
      setVehicleCode('')
      setCustomerId('')
      setPromisedAt('')
      setManifestText('')
      setRouteText('')
      setNotes('')
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create shipment')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>New shipment</DialogTitle>
          <DialogDescription>
            Create a shipment. It starts as Pending until a driver is assigned.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Client &amp; delivery</h3>
            <Button type="button" variant="ghost" size="xs" onClick={fillSample}>
              Use sample
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="cs-client">Client</Label>
              <Input id="cs-client" value={clientName} onChange={(e) => setClientName(e.target.value)} required maxLength={120} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="cs-vehicle">Vehicle code (optional)</Label>
              <Input id="cs-vehicle" value={vehicleCode} onChange={(e) => setVehicleCode(e.target.value)} placeholder="TRK-07" maxLength={20} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="cs-contact">Receiving contact</Label>
              <Input id="cs-contact" value={contactName} onChange={(e) => setContactName(e.target.value)} maxLength={80} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="cs-phone">Contact phone</Label>
              <Input id="cs-phone" type="tel" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} maxLength={30} />
            </div>
            <div className="flex flex-col gap-2 sm:col-span-2">
              <Label htmlFor="cs-address">Delivery address</Label>
              <Input id="cs-address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="200 Adams Ave, Scranton, PA 18503" maxLength={200} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="cs-window">Delivery window (optional)</Label>
              <Input id="cs-window" value={windowText} onChange={(e) => setWindowText(e.target.value)} placeholder="2:30 PM – 3:15 PM" maxLength={60} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="cs-promised">Promised delivery time (optional)</Label>
              <Input id="cs-promised" type="datetime-local" value={promisedAt} onChange={(e) => setPromisedAt(e.target.value)} />
            </div>
            <div className="flex flex-col gap-2 sm:col-span-2">
              <Label htmlFor="cs-customer">Customer account (optional)</Label>
              <NativeSelect id="cs-customer" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                <option value="">No linked customer</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name || 'Unnamed customer'}
                    {c.phone ? ` · ${c.phone}` : ''}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </div>

          <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Route</h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="col-span-2 flex flex-col gap-2 sm:col-span-4">
              <Label htmlFor="cs-origin">Origin name</Label>
              <Input id="cs-origin" value={originName} onChange={(e) => setOriginName(e.target.value)} required maxLength={120} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="cs-olat">Origin latitude</Label>
              <Input id="cs-olat" value={originLat} onChange={(e) => setOriginLat(e.target.value)} inputMode="decimal" required />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="cs-olng">Origin longitude</Label>
              <Input id="cs-olng" value={originLng} onChange={(e) => setOriginLng(e.target.value)} inputMode="decimal" required />
            </div>
            <div className="col-span-2 flex flex-col gap-2">
              <Label htmlFor="cs-dest">Destination name</Label>
              <Input id="cs-dest" value={destName} onChange={(e) => setDestName(e.target.value)} required maxLength={160} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="cs-dlat">Destination latitude</Label>
              <Input id="cs-dlat" value={destLat} onChange={(e) => setDestLat(e.target.value)} inputMode="decimal" required />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="cs-dlng">Destination longitude</Label>
              <Input id="cs-dlng" value={destLng} onChange={(e) => setDestLng(e.target.value)} inputMode="decimal" required />
            </div>
            <div className="col-span-2 flex flex-col gap-2 sm:col-span-4">
              <Label htmlFor="cs-route">Route waypoints (optional, one &quot;lat, lng&quot; per line)</Label>
              <textarea
                id="cs-route"
                value={routeText}
                onChange={(e) => setRouteText(e.target.value)}
                rows={2}
                className="w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                placeholder={'41.4090, -75.6624\n41.3459, -75.7341'}
              />
            </div>
          </div>

          <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Manifest</h3>
          <div className="flex flex-col gap-2">
            <Label htmlFor="cs-manifest">Items — one per line: Item name | quantity | unit</Label>
            <textarea
              id="cs-manifest"
              value={manifestText}
              onChange={(e) => setManifestText(e.target.value)}
              rows={3}
              className="w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 font-mono text-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              placeholder={'20lb Copy Paper, Letter | 100 | Reams\nCardstock 110lb, White | 25 | Boxes'}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="cs-notes">Dispatcher notes (optional)</Label>
            <Input id="cs-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Call before arrival" maxLength={200} />
          </div>

          {error && (
            <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              <Plus className="size-4" aria-hidden="true" />
              {busy ? 'Creating…' : 'Create shipment'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
