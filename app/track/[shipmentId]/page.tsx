import type { Metadata } from 'next'
import { SetupNotice } from '@/components/dundertrack/setup-notice'
import { TrackingView } from '@/components/dundertrack/track/tracking-view'
import { isSupabaseConfigured } from '@/lib/supabase/env'

type Props = { params: Promise<{ shipmentId: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { shipmentId } = await params
  return { title: `Tracking #${decodeURIComponent(shipmentId).toUpperCase()} — DunderTrack AI` }
}

export default async function TrackPage({ params }: Props) {
  if (!isSupabaseConfigured) return <SetupNotice />
  const { shipmentId } = await params
  return <TrackingView trackingNumber={decodeURIComponent(shipmentId).trim().toUpperCase()} />
}
