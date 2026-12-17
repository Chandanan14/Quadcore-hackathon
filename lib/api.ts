'use client'

import { getSupabase } from './supabase/client'
import { NOT_CONFIGURED_MESSAGE } from './supabase/env'
import { localDateKey } from './inventory-forecast'
import type {
  InventoryItem,
  InventoryUsage,
  LocationPoint,
  ManifestItem,
  Profile,
  ProofOfDelivery,
  Shipment,
  ShipmentEvent,
  ShipmentStatus,
  Supplier,
  TrackedShipment,
  UserRole,
} from './types'

function sb() {
  const client = getSupabase()
  if (!client) throw new Error(NOT_CONFIGURED_MESSAGE)
  return client
}

type Err = { message: string } | null

export function throwIfError(error: Err) {
  if (error) throw new Error(error.message)
}

function toFriendlyError(error: unknown): Error {
  const msg = error instanceof Error ? error.message : String(error)
  return new Error(msg)
}

// ---------------------------------------------------------------
// Auth & profile
// ---------------------------------------------------------------
export async function getCurrentUser() {
  const { data, error } = await sb().auth.getUser()
  throwIfError(error)
  return data.user
}

export async function getMyProfile(): Promise<Profile | null> {
  const client = sb()
  const { data: userData, error: userError } = await client.auth.getUser()
  throwIfError(userError)
  if (!userData.user) return null
  const { data, error } = await client
    .from('profiles')
    .select('*')
    .eq('id', userData.user.id)
    .maybeSingle()
  throwIfError(error)
  return (data as Profile | null) ?? null
}

export async function signIn(email: string, password: string) {
  const { data, error } = await sb().auth.signInWithPassword({ email, password })
  if (error) throw new Error(error.message)
  return data
}

export async function signUp(input: {
  email: string
  password: string
  fullName: string
  phone?: string
  role: 'customer' | 'driver'
}) {
  const { data, error } = await sb().auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      data: {
        full_name: input.fullName,
        phone: input.phone ?? null,
        role: input.role,
      },
    },
  })
  if (error) throw new Error(error.message)
  return data
}

export async function signOut() {
  const { error } = await sb().auth.signOut()
  if (error) throw new Error(error.message)
}

export async function updateMyProfile(patch: { full_name?: string; phone?: string | null }) {
  const client = sb()
  const { data: userData, error: userError } = await client.auth.getUser()
  throwIfError(userError)
  if (!userData.user) throw new Error('Not signed in')
  const { data, error } = await client
    .from('profiles')
    .update(patch)
    .eq('id', userData.user.id)
    .select('*')
    .single()
  throwIfError(error)
  return data as Profile
}

// ---------------------------------------------------------------
// Profiles (staff)
// ---------------------------------------------------------------
export async function listProfiles(): Promise<Profile[]> {
  const { data, error } = await sb()
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false })
  throwIfError(error)
  return (data ?? []) as Profile[]
}

export async function adminSetRole(userId: string, role: UserRole): Promise<Profile> {
  const { data, error } = await sb().rpc('admin_set_role', { p_user_id: userId, p_role: role })
  throwIfError(error)
  return data as Profile
}

// ---------------------------------------------------------------
// Shipments
// ---------------------------------------------------------------
export interface NewShipmentInput {
  customer_id: string | null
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
  estimated_delivery_at: string | null
  notes: string | null
  route: [number, number][] | null
}

export async function listShipments(): Promise<Shipment[]> {
  const { data, error } = await sb()
    .from('shipments')
    .select('*')
    .order('created_at', { ascending: false })
  throwIfError(error)
  return (data ?? []) as Shipment[]
}

export async function createShipment(input: NewShipmentInput): Promise<Shipment> {
  try {
    const { data, error } = await sb().from('shipments').insert(input).select('*').single()
    throwIfError(error)
    return data as Shipment
  } catch (e) {
    throw toFriendlyError(e)
  }
}

export async function assignShipment(shipmentId: string, driverId: string): Promise<Shipment> {
  const { data, error } = await sb().rpc('assign_shipment', {
    p_shipment_id: shipmentId,
    p_driver_id: driverId,
  })
  throwIfError(error)
  return data as Shipment
}

export async function updateShipmentStatus(params: {
  shipmentId: string
  status: ShipmentStatus
  note?: string | null
  lat?: number | null
  lng?: number | null
}): Promise<Shipment> {
  const { data, error } = await sb().rpc('update_shipment_status', {
    p_shipment_id: params.shipmentId,
    p_status: params.status,
    p_note: params.note ?? null,
    p_lat: params.lat ?? null,
    p_lng: params.lng ?? null,
  })
  throwIfError(error)
  return data as Shipment
}

export async function deleteShipment(shipmentId: string): Promise<void> {
  const { error } = await sb().from('shipments').delete().eq('id', shipmentId)
  throwIfError(error)
}

export async function getShipmentDetail(shipmentId: string): Promise<{
  events: ShipmentEvent[]
  locations: LocationPoint[]
  pod: ProofOfDelivery | null
}> {
  const client = sb()
  const [eventsRes, locationsRes, podRes] = await Promise.all([
    client
      .from('shipment_events')
      .select('*')
      .eq('shipment_id', shipmentId)
      .order('created_at', { ascending: false })
      .limit(100),
    client
      .from('locations')
      .select('*')
      .eq('shipment_id', shipmentId)
      .order('recorded_at', { ascending: true })
      .limit(500),
    client.from('proof_of_delivery').select('*').eq('shipment_id', shipmentId).maybeSingle(),
  ])
  throwIfError(eventsRes.error)
  throwIfError(locationsRes.error)
  throwIfError(podRes.error)
  return {
    events: (eventsRes.data ?? []) as ShipmentEvent[],
    locations: (locationsRes.data ?? []) as LocationPoint[],
    pod: (podRes.data as ProofOfDelivery | null) ?? null,
  }
}

export async function listRecentLocations(): Promise<LocationPoint[]> {
  const { data, error } = await sb()
    .from('locations')
    .select('*')
    .order('recorded_at', { ascending: false })
    .limit(1000)
  throwIfError(error)
  return ((data ?? []) as LocationPoint[]).reverse()
}

// ---------------------------------------------------------------
// Driver tracking & proof of delivery
// ---------------------------------------------------------------
export async function recordLocation(params: {
  shipmentId: string
  lat: number
  lng: number
  accuracy?: number | null
  speed?: number | null
  heading?: number | null
}): Promise<LocationPoint> {
  const { data, error } = await sb().rpc('record_location', {
    p_shipment_id: params.shipmentId,
    p_lat: params.lat,
    p_lng: params.lng,
    p_accuracy: params.accuracy ?? null,
    p_speed: params.speed ?? null,
    p_heading: params.heading ?? null,
  })
  throwIfError(error)
  return data as LocationPoint
}

export async function submitProofOfDelivery(params: {
  shipmentId: string
  receivedBy: string
  signature?: string | null
  photo?: string | null
  notes?: string | null
}): Promise<ProofOfDelivery> {
  const { data, error } = await sb().rpc('submit_proof_of_delivery', {
    p_shipment_id: params.shipmentId,
    p_received_by: params.receivedBy,
    p_signature: params.signature ?? null,
    p_photo: params.photo ?? null,
    p_notes: params.notes ?? null,
  })
  throwIfError(error)
  return data as ProofOfDelivery
}

// ---------------------------------------------------------------
// Public tracking
// ---------------------------------------------------------------
export async function trackShipment(trackingNumber: string): Promise<TrackedShipment | null> {
  const { data, error } = await sb().rpc('track_shipment', {
    p_tracking_number: trackingNumber,
  })
  throwIfError(error)
  return (data as TrackedShipment | null) ?? null
}

// ---------------------------------------------------------------
// Suppliers
// ---------------------------------------------------------------
export async function listSuppliers(): Promise<Supplier[]> {
  const { data, error } = await sb()
    .from('suppliers')
    .select('*')
    .order('name', { ascending: true })
  throwIfError(error)
  return (data ?? []) as Supplier[]
}

export async function createSupplier(input: {
  name: string
  contact_name: string | null
  email: string | null
  phone: string | null
}): Promise<Supplier> {
  const { data, error } = await sb().from('suppliers').insert(input).select('*').single()
  throwIfError(error)
  return data as Supplier
}

export async function deleteSupplier(id: string): Promise<void> {
  const { error } = await sb().from('suppliers').delete().eq('id', id)
  throwIfError(error)
}

// ---------------------------------------------------------------
// Inventory
// ---------------------------------------------------------------
export async function listInventory(): Promise<InventoryItem[]> {
  const { data, error } = await sb()
    .from('inventory_items')
    .select('*')
    .order('name', { ascending: true })
  throwIfError(error)
  return (data ?? []) as InventoryItem[]
}

export async function createInventoryItem(input: {
  name: string
  sku: string
  quantity: number
  unit: string
  reorder_level: number
  warehouse: string
  lead_time_days: number
  pack_size: number
  supplier_id: string | null
}): Promise<InventoryItem> {
  const { data, error } = await sb().from('inventory_items').insert(input).select('*').single()
  throwIfError(error)
  return data as InventoryItem
}

export async function listInventoryUsage(days = 21): Promise<InventoryUsage[]> {
  const since = new Date()
  since.setDate(since.getDate() - (days - 1))
  const { data, error } = await sb()
    .from('inventory_usage')
    .select('*')
    .gte('usage_date', localDateKey(since))
    .order('usage_date', { ascending: true })
  throwIfError(error)
  return (data ?? []) as InventoryUsage[]
}

export async function logInventoryUsage(input: {
  itemId: string
  usageDate: string
  quantityUsed: number
}): Promise<InventoryUsage> {
  const { data, error } = await sb()
    .from('inventory_usage')
    .upsert(
      {
        item_id: input.itemId,
        usage_date: input.usageDate,
        quantity_used: Math.max(0, Math.round(input.quantityUsed)),
      },
      { onConflict: 'item_id,usage_date' },
    )
    .select('*')
    .single()
  throwIfError(error)
  return data as InventoryUsage
}

export async function setInventoryQuantity(id: string, quantity: number): Promise<InventoryItem> {
  const { data, error } = await sb()
    .from('inventory_items')
    .update({ quantity: Math.max(0, Math.round(quantity)) })
    .eq('id', id)
    .select('*')
    .single()
  throwIfError(error)
  return data as InventoryItem
}

export async function deleteInventoryItem(id: string): Promise<void> {
  const { error } = await sb().from('inventory_items').delete().eq('id', id)
  throwIfError(error)
}
