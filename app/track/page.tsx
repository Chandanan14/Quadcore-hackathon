'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Search, ShieldCheck } from 'lucide-react'
import { BrandMark } from '@/components/dundertrack/brand-mark'
import { SetupNotice } from '@/components/dundertrack/setup-notice'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { isSupabaseConfigured } from '@/lib/supabase/env'

export default function TrackIndexPage() {
  if (!isSupabaseConfigured) return <SetupNotice />
  return <TrackSearch />
}

function TrackSearch() {
  const router = useRouter()
  const [value, setValue] = useState('')

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const tn = value.trim().toUpperCase()
    if (!tn) return
    router.push(`/track/${encodeURIComponent(tn)}`)
  }

  return (
    <div className="min-h-dvh">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4">
          <BrandMark href="/track" />
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            Secure tracking link
          </span>
        </div>
      </header>
      <main className="mx-auto max-w-xl px-4 py-12">
        <div className="rounded-lg border bg-card p-6">
          <p className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">Customer tracking</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Track a shipment</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Enter the tracking number from your order confirmation. Live status, map and delivery
            estimate update automatically.
          </p>
          <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex flex-1 flex-col gap-2">
              <Label htmlFor="tracking-number">Tracking number</Label>
              <Input
                id="tracking-number"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder="DT-XXXXXXXX"
                className="font-mono"
                autoComplete="off"
              />
            </div>
            <Button type="submit" size="lg">
              <Search className="size-4" aria-hidden="true" />
              Track
            </Button>
          </form>
        </div>
      </main>
    </div>
  )
}
