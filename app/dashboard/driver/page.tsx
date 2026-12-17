import type { Metadata } from 'next'
import { DriverPortal } from '@/components/dundertrack/driver/driver-portal'

export const metadata: Metadata = {
  title: 'Driver Portal — DunderTrack AI',
}

export default function DriverPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-5">
      <div className="flex flex-col gap-0.5">
        <p className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Route 7 · Scranton Metro</p>
        <h1 className="text-xl font-semibold tracking-tight">Good afternoon, Darryl</h1>
      </div>
      <DriverPortal />
    </main>
  )
}
