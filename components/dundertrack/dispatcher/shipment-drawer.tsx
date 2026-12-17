'use client'

import { ExternalLink, MapPin, Package, Phone, Truck } from 'lucide-react'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'
import type { Shipment } from '@/lib/dundertrack-data'
import { StatusBadge } from '../status-badge'

export function ShipmentDrawer({
  shipment,
  onOpenChange,
}: {
  shipment: Shipment | null
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Sheet open={!!shipment} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto sm:max-w-md">
        {shipment && (
          <>
            <SheetHeader className="gap-2 border-b">
              <div className="flex items-center gap-2">
                <StatusBadge status={shipment.status} />
                <span className="font-mono text-[11px] text-muted-foreground">{shipment.coords}</span>
              </div>
              <SheetTitle className="font-mono text-xl font-semibold">#{shipment.id}</SheetTitle>
              <SheetDescription>{shipment.client}</SheetDescription>
            </SheetHeader>

            <div className="flex flex-col gap-6 p-4">
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Route progress</span>
                  <span className="font-mono font-medium">{shipment.progress}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className={cn('h-full', shipment.status === 'Delayed' ? 'bg-destructive' : 'bg-primary')}
                    style={{ width: `${shipment.progress}%` }}
                  />
                </div>
                <div className="flex justify-between font-mono text-[11px] text-muted-foreground">
                  <span>{shipment.origin.toUpperCase()}</span>
                  <span>ETA {shipment.eta.toUpperCase()}</span>
                </div>
              </div>

              <dl className="grid grid-cols-2 gap-x-4 gap-y-4 text-sm">
                <div className="flex flex-col gap-1">
                  <dt className="text-xs text-muted-foreground">Driver</dt>
                  <dd className="flex items-center gap-1.5 font-medium">
                    <Truck className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    {shipment.driver}
                  </dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="text-xs text-muted-foreground">Vehicle</dt>
                  <dd className="font-mono font-medium">{shipment.vehicle}</dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="text-xs text-muted-foreground">Delivery window</dt>
                  <dd className="font-medium">{shipment.window}</dd>
                </div>
                <div className="flex flex-col gap-1">
                  <dt className="text-xs text-muted-foreground">Total reams</dt>
                  <dd className="font-mono font-medium">{shipment.reams.toLocaleString()}</dd>
                </div>
                <div className="col-span-2 flex flex-col gap-1">
                  <dt className="text-xs text-muted-foreground">Delivery address</dt>
                  <dd className="flex items-start gap-1.5 font-medium">
                    <MapPin className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    {shipment.address}
                  </dd>
                </div>
                <div className="col-span-2 flex flex-col gap-1">
                  <dt className="text-xs text-muted-foreground">Receiving contact</dt>
                  <dd className="flex items-center justify-between gap-2 font-medium">
                    {shipment.contact}
                    <a
                      href={`tel:${shipment.phone}`}
                      className="flex items-center gap-1 font-mono text-xs text-primary hover:underline"
                    >
                      <Phone className="size-3" aria-hidden="true" />
                      {shipment.phone}
                    </a>
                  </dd>
                </div>
              </dl>

              <div className="flex flex-col gap-2">
                <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Manifest</h3>
                <ul className="divide-y rounded-md border">
                  {shipment.items.map((item) => (
                    <li key={item.name} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
                      <span className="flex items-center gap-2">
                        <Package className="size-3.5 text-muted-foreground" aria-hidden="true" />
                        {item.name}
                      </span>
                      <span className="font-mono text-xs whitespace-nowrap">
                        {item.qty.toLocaleString()} {item.unit}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                href={`/track/${shipment.id}`}
                target="_blank"
                className={cn(buttonVariants({ variant: 'outline' }), 'w-full')}
              >
                Open customer tracking page
                <ExternalLink className="size-3.5" aria-hidden="true" />
              </Link>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
