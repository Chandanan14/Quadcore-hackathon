export type UserRole = 'customer' | 'driver' | 'dispatcher' | 'admin'

export type ShipmentStatus =
  | 'created'
  | 'assigned'
  | 'picked_up'
  | 'in_transit'
  | 'delivered'
  | 'cancelled'

export interface ManifestItem {
  name: string
  qty: number
  unit: string
}

export interface Profile {
  id: string
  full_name: string
  phone: string | null
  role: UserRole
  created_at: string
}

export interface Shipment {
  id: string
  tracking_number: string
  customer_id: string | null
  driver_id: string | null
  client_name: string
  contact_name: string | null
  contact_phone: string | null
  delivery_address: string | null
  delivery_window: string | null
  origin_name: string
  origin_lat: number
  origin_lng: number
  destination_name: string
  destination_lat: number
  destination_lng: number
  manifest_items: ManifestItem[]
  vehicle_code: string | null
  status: ShipmentStatus
  current_lat: number | null
  current_lng: number | null
  last_location_at: string | null
  estimated_delivery_at: string | null
  notes: string | null
  route: [number, number][] | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface ShipmentEvent {
  id: number
  shipment_id: string
  status: ShipmentStatus | null
  note: string | null
  lat: number | null
  lng: number | null
  created_by: string | null
  created_at: string
}

export interface LocationPoint {
  id: number
  shipment_id: string
  driver_id: string | null
  lat: number
  lng: number
  accuracy_m: number | null
  speed_kmh: number | null
  heading: number | null
  recorded_at: string
}

export interface ProofOfDelivery {
  id: string
  shipment_id: string
  received_by: string
  signature_text: string | null
  photo_data: string | null
  notes: string | null
  delivered_at: string
  created_by: string | null
}

export interface Supplier {
  id: string
  name: string
  contact_name: string | null
  email: string | null
  phone: string | null
  created_by: string | null
  created_at: string
}

export interface InventoryItem {
  id: string
  name: string
  sku: string
  quantity: number
  unit: string
  reorder_level: number
  warehouse: string
  lead_time_days: number
  pack_size: number
  supplier_id: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface InventoryUsage {
  id: number
  item_id: string
  usage_date: string
  quantity_used: number
  created_by: string | null
  created_at: string
}

export interface TrackedShipment {
  tracking_number: string
  status: ShipmentStatus
  client_name: string
  contact_name: string | null
  delivery_address: string | null
  delivery_window: string | null
  manifest_items: ManifestItem[]
  vehicle_code: string | null
  driver_name: string | null
  origin_name: string
  origin_lat: number
  origin_lng: number
  destination_name: string
  destination_lat: number
  destination_lng: number
  current_lat: number | null
  current_lng: number | null
  last_location_at: string | null
  estimated_delivery_at: string | null
  created_at: string
  updated_at: string
  route: [number, number][] | null
  events: {
    status: ShipmentStatus | null
    note: string | null
    lat: number | null
    lng: number | null
    created_at: string
  }[]
  locations: { lat: number; lng: number; recorded_at: string }[]
  proof_of_delivery: {
    received_by: string
    signature_text: string | null
    photo_data: string | null
    notes: string | null
    delivered_at: string
  } | null
}

export const STATUS_LABELS: Record<ShipmentStatus, string> = {
  created: 'Created',
  assigned: 'Driver assigned',
  picked_up: 'Picked up',
  in_transit: 'In transit',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
}

export const ROLE_LABELS: Record<UserRole, string> = {
  customer: 'Customer',
  driver: 'Driver',
  dispatcher: 'Dispatcher',
  admin: 'Admin',
}
