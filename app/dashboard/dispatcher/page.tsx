import type { Metadata } from 'next'
import { DispatcherConsole } from '@/components/dundertrack/dispatcher/dispatcher-console'

export const metadata: Metadata = {
  title: 'Dispatcher Console — DunderTrack AI',
}

export default function DispatcherPage() {
  return (
    <main className="mx-auto flex max-w-screen-2xl flex-col gap-4 px-4 py-5 md:px-6 lg:gap-6 lg:py-6">
      <div className="flex flex-col gap-1 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col gap-1">
          <p className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
            Scranton Branch · Dispatch Operations
          </p>
          <h1 className="text-xl font-semibold tracking-tight text-balance md:text-2xl">Dispatcher Console</h1>
        </div>
        <p className="text-sm text-muted-foreground">
          Fleet telemetry streams live over Supabase Realtime. Exceptions surface automatically.
        </p>
      </div>
      <DispatcherConsole />
    </main>
  )
}
