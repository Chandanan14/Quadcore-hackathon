'use client'

import { useEffect } from 'react'
import { CircleMarker, MapContainer, Polyline, Popup, TileLayer, Tooltip, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

export interface LiveMarker {
  id: string
  lat: number
  lng: number
  label: string
  sublabel?: string
  color?: string
  kind?: 'vehicle' | 'origin' | 'destination'
  selected?: boolean
}

export interface LivePolyline {
  id: string
  points: [number, number][]
  color?: string
  dashed?: boolean
  weight?: number
  opacity?: number
}

export interface LiveMapProps {
  markers: LiveMarker[]
  polylines?: LivePolyline[]
  fitKey?: string
  onSelect?: (id: string | null) => void
  defaultCenter?: [number, number]
  defaultZoom?: number
}

function FitBounds({ markers, fitKey }: { markers: LiveMarker[]; fitKey?: string }) {
  const map = useMap()

  useEffect(() => {
    const pts = markers.filter(
      (m) => Number.isFinite(m.lat) && Number.isFinite(m.lng) && Math.abs(m.lat) <= 90 && Math.abs(m.lng) <= 180,
    )
    if (pts.length === 0) return
    if (pts.length === 1) {
      map.setView([pts[0].lat, pts[0].lng], Math.max(map.getZoom(), 12))
      return
    }
    const bounds = L.latLngBounds(pts.map((m) => [m.lat, m.lng] as [number, number]))
    map.fitBounds(bounds, { padding: [48, 48], maxZoom: 14 })
    // Refit only when the caller changes fitKey (e.g. a new shipment is selected),
    // not on every live GPS tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey, map])

  return null
}

export default function LiveMapInner({
  markers,
  polylines = [],
  fitKey,
  onSelect,
  defaultCenter = [41.409, -75.6624],
  defaultZoom = 10,
}: LiveMapProps) {
  return (
    <MapContainer
      center={defaultCenter}
      zoom={defaultZoom}
      scrollWheelZoom
      className="size-full"
      style={{ minHeight: 240 }}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      {polylines.map((line) =>
        line.points.length > 1 ? (
          <Polyline
            key={line.id}
            positions={line.points}
            eventHandlers={onSelect ? { click: () => onSelect(null) } : undefined}
            pathOptions={{
              color: line.color ?? '#1d4ed8',
              weight: line.weight ?? 3,
              dashArray: line.dashed ? '8 8' : undefined,
              opacity: line.opacity ?? 0.85,
            }}
          />
        ) : null,
      )}

      {markers.map((m) => {
        const color =
          m.color ?? (m.kind === 'origin' ? '#0f172a' : m.kind === 'destination' ? '#ef4444' : '#1d4ed8')
        return (
          <CircleMarker
            key={m.id}
            center={[m.lat, m.lng]}
            radius={m.kind === 'vehicle' ? (m.selected ? 11 : 9) : 7}
            pathOptions={{
              color: m.selected ? '#0f172a' : '#ffffff',
              weight: m.selected ? 3 : 2,
              fillColor: color,
              fillOpacity: 1,
            }}
            eventHandlers={
              onSelect
                ? {
                    click: (e) => {
                      L.DomEvent.stopPropagation(e)
                      onSelect(m.kind === 'vehicle' ? m.id.replace(/^vehicle-/, '') : null)
                    },
                  }
                : undefined
            }
          >
            <Tooltip direction="top" offset={[0, -8]}>
              <span className="text-xs font-medium">{m.label}</span>
            </Tooltip>
            <Popup>
              <div className="text-sm">
                <div className="font-semibold">{m.label}</div>
                {m.sublabel && <div className="text-muted-foreground">{m.sublabel}</div>}
              </div>
            </Popup>
          </CircleMarker>
        )
      })}

      <FitBounds markers={markers} fitKey={fitKey} />
    </MapContainer>
  )
}
