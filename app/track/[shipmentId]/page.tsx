import { LifeBuoy, MapPin, Package, ShieldCheck } from 'lucide-react'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { buttonVariants } from '@/components/ui/button'
import { BrandMark } from '@/components/dundertrack/brand-mark'
import { StatusBadge } from '@/components/dundertrack/status-badge'
import { LiveVehicleCard } from '@/components/dundertrack/track/live-vehicle-card'
import { ProgressStepper } from '@/components/dundertrack/track/progress-stepper'
import { getShipment, type ShipmentStatus } from '@/lib/dundertrack-data'
import { cn } from '@/lib/utils'

type Props = { params: Promise<{ shipmentId: string }> }

const stepFor: Record<ShipmentStatus, number> = {
  Pending: 1,
  'In Transit': 3,
  Delayed: 2,
  Delivered: 5,
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { shipmentId } = await params
  return { title: `Tracking #${shipmentId.toUpperCase()} — DunderTrack AI` }
}

export default async function TrackPage({ params }: Props) {
  const { shipmentId } = await params
  const shipment = getShipment(shipmentId)
  if (!shipment) notFound()

  return (
    <div className="min-h-dvh">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4">
          <BrandMark href={`/track/${shipment.id}`} />
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            Secure tracking link
          </span>
        </div>
      </header>

      <main className="mx-auto flex max-w-4xl flex-col gap-6 px-4 py-6 md:py-10">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-semibold text-primary">#{shipment.id}</span>
            <StatusBadge status={shipment.status} />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-balance md:text-3xl">
            {shipment.status === 'Delivered' ? 'Your paper has arrived.' : 'Your paper is on its way.'}
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Shipping to {shipment.client} from {shipment.origin}.
          </p>
        </div>

        <section aria-label="Delivery progress" className="rounded-lg border bg-card p-5 md:p-6">
          <ProgressStepper current={stepFor[shipment.status]} />
        </section>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-5">
          <div className="md:col-span-3">
            <LiveVehicleCard shipment={shipment} />
          </div>

          <section aria-labelledby="manifest-title" className="flex flex-col gap-5 rounded-lg border bg-card p-5 md:col-span-2">
            <div className="flex flex-col gap-3">
              <h2 id="manifest-title" className="text-sm font-semibold">
                Shipment Manifest
              </h2>
              <ul className="flex flex-col divide-y rounded-md border">
                {shipment.items.map((item) => (
                  <li key={item.name} className="flex items-start gap-3 p-3">
                    <Package className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="flex flex-col">
                      <span className="text-sm font-medium">
                        {item.qty.toLocaleString()} {item.unit}
                      </span>
                      <span className="text-xs text-muted-foreground">{item.name}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-col gap-1.5">
              <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Delivery address</h3>
              <p className="flex items-start gap-2 text-sm">
                <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span>
                  {shipment.contact}
                  <br />
                  {shipment.address}
                </span>
              </p>
            </div>

            <a
              href={`mailto:support@dundermifflin.com?subject=${encodeURIComponent(`Shipment #${shipment.id}`)}`}
              className={cn(buttonVariants({ size: 'lg' }), 'mt-auto w-full')}
            >
              <LifeBuoy className="size-4" aria-hidden="true" />
              Contact Support
            </a>
            <p className="text-center text-xs text-muted-foreground">
              Or call <a href="tel:+15705550100" className="font-mono text-primary hover:underline">(570) 555-0100</a>
            </p>
          </section>
        </div>
      </main>
    </div>
  )
}
