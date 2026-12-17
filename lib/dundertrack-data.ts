export type ShipmentStatus = 'In Transit' | 'Delayed' | 'Delivered' | 'Pending'

export type ManifestItem = { name: string; qty: number; unit: string }

export type Shipment = {
  id: string
  client: string
  contact: string
  phone: string
  address: string
  origin: string
  driver: string
  vehicle: string
  reams: number
  status: ShipmentStatus
  eta: string
  window: string
  progress: number
  coords: string
  items: ManifestItem[]
}

export const STATUSES: ShipmentStatus[] = ['In Transit', 'Delayed', 'Delivered', 'Pending']

export const shipments: Shipment[] = [
  {
    id: 'DM-8842',
    client: 'Lackawanna County Annex',
    contact: 'Gloria Mendez',
    phone: '+15705550142',
    address: '200 Adams Ave, Scranton, PA 18503',
    origin: 'Scranton Warehouse',
    driver: 'Darryl Philbin',
    vehicle: 'TRK-07',
    reams: 100,
    status: 'In Transit',
    eta: '2:45 PM',
    window: '2:30 PM – 3:15 PM',
    progress: 62,
    coords: '41.4090° N, 75.6624° W',
    items: [
      { name: '20lb Copy Paper, Letter', qty: 100, unit: 'Reams' },
      { name: 'Cardstock 110lb, White', qty: 25, unit: 'Boxes' },
    ],
  },
  {
    id: 'DM-9021',
    client: 'Blue Cross of Pennsylvania',
    contact: 'Harold Finch',
    phone: '+15705550198',
    address: '19 Penn Ave, Wilkes-Barre, PA 18701',
    origin: 'Scranton Warehouse',
    driver: 'Roy Anderson',
    vehicle: 'TRK-04',
    reams: 1800,
    status: 'Delayed',
    eta: '3:40 PM',
    window: '2:45 PM – 3:15 PM',
    progress: 48,
    coords: '41.3459° N, 75.7341° W',
    items: [
      { name: '20lb Copy Paper, Letter', qty: 1500, unit: 'Reams' },
      { name: '24lb Bond Paper, Legal', qty: 300, unit: 'Reams' },
    ],
  },
  {
    id: 'DM-9033',
    client: 'Lackawanna Valley Hospital',
    contact: 'Dr. Ann Okafor',
    phone: '+15705550111',
    address: '746 Jefferson Ave, Scranton, PA 18510',
    origin: 'Scranton Warehouse',
    driver: 'Lonny Collins',
    vehicle: 'TRK-02',
    reams: 640,
    status: 'In Transit',
    eta: '1:55 PM',
    window: '1:30 PM – 2:30 PM',
    progress: 81,
    coords: '41.4120° N, 75.6488° W',
    items: [
      { name: 'Medical Chart Paper, Perforated', qty: 400, unit: 'Reams' },
      { name: '20lb Copy Paper, Letter', qty: 240, unit: 'Reams' },
    ],
  },
  {
    id: 'DM-9040',
    client: 'Stamford Branch',
    contact: 'Josh Porter',
    phone: '+12035550170',
    address: '1 Landmark Sq, Stamford, CT 06901',
    origin: 'Nashua Distribution',
    driver: 'Madge Madsen',
    vehicle: 'TRK-11',
    reams: 3200,
    status: 'In Transit',
    eta: 'Tomorrow 9:30 AM',
    window: '9:00 AM – 11:00 AM',
    progress: 34,
    coords: '41.7658° N, 73.6870° W',
    items: [
      { name: '20lb Copy Paper, Letter', qty: 2800, unit: 'Reams' },
      { name: 'Colored Paper Assortment', qty: 400, unit: 'Reams' },
    ],
  },
  {
    id: 'DM-9047',
    client: 'Vance Refrigeration',
    contact: 'Bob Vance',
    phone: '+15705550164',
    address: '1725 Slough Ave, Scranton, PA 18505',
    origin: 'Scranton Warehouse',
    driver: 'Glenn Herzog',
    vehicle: 'TRK-09',
    reams: 120,
    status: 'Delayed',
    eta: '4:20 PM',
    window: '3:00 PM – 4:00 PM',
    progress: 27,
    coords: '41.3982° N, 75.6713° W',
    items: [
      { name: 'Invoice Forms, 3-Part Carbonless', qty: 80, unit: 'Boxes' },
      { name: '20lb Copy Paper, Letter', qty: 120, unit: 'Reams' },
    ],
  },
  {
    id: 'DM-9052',
    client: 'Scranton White Pages',
    contact: 'Pete Miller',
    phone: '+15705550133',
    address: '410 Spruce St, Scranton, PA 18503',
    origin: 'Scranton Warehouse',
    driver: 'Darryl Philbin',
    vehicle: 'TRK-07',
    reams: 950,
    status: 'Delivered',
    eta: 'Delivered 10:12 AM',
    window: '9:30 AM – 10:30 AM',
    progress: 100,
    coords: '41.4085° N, 75.6658° W',
    items: [{ name: 'Newsprint 30lb, Bulk', qty: 950, unit: 'Reams' }],
  },
  {
    id: 'DM-9058',
    client: 'Prince Family Paper (Acquired)',
    contact: 'Jake Prince',
    phone: '+15705550187',
    address: '88 Main St, Taylor, PA 18517',
    origin: 'Scranton Warehouse',
    driver: 'Unassigned',
    vehicle: '—',
    reams: 400,
    status: 'Pending',
    eta: 'Awaiting dispatch',
    window: 'Tomorrow 8:00 AM – 12:00 PM',
    progress: 0,
    coords: '41.3948° N, 75.7091° W',
    items: [{ name: '20lb Copy Paper, Letter', qty: 400, unit: 'Reams' }],
  },
  {
    id: 'DM-9061',
    client: 'Utica Branch',
    contact: 'Karen Filippelli',
    phone: '+13155550145',
    address: '500 Genesee St, Utica, NY 13502',
    origin: 'Scranton Warehouse',
    driver: 'Roy Anderson',
    vehicle: 'TRK-04',
    reams: 2200,
    status: 'Delayed',
    eta: 'Tomorrow 11:10 AM',
    window: 'Tomorrow 9:00 AM – 10:00 AM',
    progress: 12,
    coords: '41.5021° N, 75.6011° W',
    items: [
      { name: '20lb Copy Paper, Letter', qty: 2000, unit: 'Reams' },
      { name: 'Envelopes #10, Security Tint', qty: 200, unit: 'Boxes' },
    ],
  },
  {
    id: 'DM-9066',
    client: 'Michael Scott Paper Co. (Legacy)',
    contact: 'Ryan Howard',
    phone: '+15705550101',
    address: '1725 Slough Ave Ste 100, Scranton, PA 18505',
    origin: 'Scranton Warehouse',
    driver: 'Glenn Herzog',
    vehicle: 'TRK-09',
    reams: 60,
    status: 'Delivered',
    eta: 'Delivered 8:47 AM',
    window: '8:00 AM – 9:00 AM',
    progress: 100,
    coords: '41.3982° N, 75.6713° W',
    items: [{ name: '20lb Copy Paper, Letter', qty: 60, unit: 'Reams' }],
  },
  {
    id: 'DM-9070',
    client: 'Schrute Farms Bed & Breakfast',
    contact: 'Mose Schrute',
    phone: '+15705550177',
    address: 'RR 6, Honesdale, PA 18431',
    origin: 'Scranton Warehouse',
    driver: 'Unassigned',
    vehicle: '—',
    reams: 15,
    status: 'Pending',
    eta: 'Awaiting dispatch',
    window: 'Friday 10:00 AM – 2:00 PM',
    progress: 0,
    coords: '41.5768° N, 75.2588° W',
    items: [
      { name: 'Beet-Pulp Recycled Stationery', qty: 10, unit: 'Reams' },
      { name: 'Guest Register Books', qty: 5, unit: 'Boxes' },
    ],
  },
]

export function getShipment(id: string) {
  return shipments.find((s) => s.id.toLowerCase() === id.toLowerCase())
}

export type Point = [number, number]

export type Vehicle = {
  id: string
  label: string
  driver: string
  shipmentId: string
  status: 'On Route' | 'Deviation' | 'Delayed' | 'Idle'
  speed: number
  route: Point[]
  startT: number
}

export const vehicles: Vehicle[] = [
  {
    id: 'TRK-04',
    label: 'Truck #4',
    driver: 'Roy Anderson',
    shipmentId: 'DM-9021',
    status: 'Deviation',
    speed: 0.0035,
    route: [[12, 30], [28, 34], [40, 52], [58, 58], [74, 76], [88, 82]],
    startT: 0.42,
  },
  {
    id: 'TRK-07',
    label: 'Truck #7',
    driver: 'Darryl Philbin',
    shipmentId: 'DM-8842',
    status: 'On Route',
    speed: 0.005,
    route: [[12, 30], [24, 20], [42, 18], [56, 26], [70, 22], [86, 14]],
    startT: 0.6,
  },
  {
    id: 'TRK-02',
    label: 'Truck #2',
    driver: 'Lonny Collins',
    shipmentId: 'DM-9033',
    status: 'On Route',
    speed: 0.006,
    route: [[12, 30], [18, 48], [30, 64], [44, 78], [60, 86]],
    startT: 0.78,
  },
  {
    id: 'TRK-09',
    label: 'Truck #9',
    driver: 'Glenn Herzog',
    shipmentId: 'DM-9047',
    status: 'Delayed',
    speed: 0.002,
    route: [[12, 30], [32, 40], [50, 40], [66, 44], [82, 50]],
    startT: 0.25,
  },
  {
    id: 'TRK-11',
    label: 'Truck #11',
    driver: 'Madge Madsen',
    shipmentId: 'DM-9040',
    status: 'On Route',
    speed: 0.004,
    route: [[12, 30], [8, 54], [14, 74], [26, 88]],
    startT: 0.34,
  },
]

export const DEPOT: Point = [12, 30]

export function pointAlong(route: Point[], t: number): Point {
  const segments = route.slice(1).map((p, i) => {
    const a = route[i]
    return { a, b: p, len: Math.hypot(p[0] - a[0], p[1] - a[1]) }
  })
  const total = segments.reduce((sum, s) => sum + s.len, 0)
  let remaining = Math.min(Math.max(t, 0), 1) * total
  for (const s of segments) {
    if (remaining <= s.len) {
      const r = s.len === 0 ? 0 : remaining / s.len
      return [s.a[0] + (s.b[0] - s.a[0]) * r, s.a[1] + (s.b[1] - s.a[1]) * r]
    }
    remaining -= s.len
  }
  return route[route.length - 1]
}

export type AlertSeverity = 'critical' | 'warning' | 'info'

export type FeedAlert = {
  id: string
  severity: AlertSeverity
  title: string
  detail: string
  time: string
  shipmentId?: string
  actions: ('notify' | 'reroute')[]
}

export const initialAlerts: FeedAlert[] = [
  {
    id: 'a1',
    severity: 'critical',
    title: 'Truck #4 (Roy) — Route Deviation',
    detail: 'Route deviation detected near Scranton Bypass. 1.8 mi off planned corridor.',
    time: '2 min ago',
    shipmentId: 'DM-9021',
    actions: ['notify', 'reroute'],
  },
  {
    id: 'a2',
    severity: 'warning',
    title: 'Shipment #DM-9021 — Delayed by 25 mins',
    detail: 'I-81 S congestion at Exit 182. Revised ETA 3:40 PM.',
    time: '6 min ago',
    shipmentId: 'DM-9021',
    actions: ['notify', 'reroute'],
  },
  {
    id: 'a3',
    severity: 'warning',
    title: 'Shipment #DM-9047 — Loading dock hold',
    detail: 'Vance Refrigeration dock occupied. Driver waiting on site.',
    time: '14 min ago',
    shipmentId: 'DM-9047',
    actions: ['notify'],
  },
  {
    id: 'a4',
    severity: 'info',
    title: 'Shipment #DM-9052 — Delivered',
    detail: 'Signed by P. Miller at Scranton White Pages. POD photo attached.',
    time: '38 min ago',
    shipmentId: 'DM-9052',
    actions: [],
  },
]

export type Waypoint = {
  id: string
  name: string
  address: string
  window: string
  lat: number
  lng: number
  reams: number
}

export const driverWaypoints: Waypoint[] = [
  {
    id: 'w1',
    name: 'Lackawanna County Annex',
    address: '200 Adams Ave, Scranton, PA',
    window: '2:30 – 3:15 PM',
    lat: 41.409,
    lng: -75.6624,
    reams: 100,
  },
  {
    id: 'w2',
    name: 'Scranton Public Library',
    address: '500 Vine St, Scranton, PA',
    window: '3:30 – 4:00 PM',
    lat: 41.4106,
    lng: -75.6604,
    reams: 45,
  },
  {
    id: 'w3',
    name: 'Marywood University Print Shop',
    address: '2300 Adams Ave, Scranton, PA',
    window: '4:15 – 4:45 PM',
    lat: 41.4359,
    lng: -75.6331,
    reams: 220,
  },
  {
    id: 'w4',
    name: 'Dickson City Office Park',
    address: '1101 Main St, Dickson City, PA',
    window: '5:00 – 5:30 PM',
    lat: 41.4706,
    lng: -75.6077,
    reams: 80,
  },
]
