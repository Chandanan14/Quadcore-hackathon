import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { DriverPortal } from '@/components/dundertrack/driver/driver-portal'
import { SetupNotice } from '@/components/dundertrack/setup-notice'
import { isSupabaseConfigured } from '@/lib/supabase/env'
import { getServerSupabase } from '@/lib/supabase/server'
import type { Profile } from '@/lib/types'

export const metadata: Metadata = {
  title: 'Driver Portal — DunderTrack AI',
}

export const dynamic = 'force-dynamic'

export default async function DriverPage() {
  if (!isSupabaseConfigured) return <SetupNotice />

  const supabase = await getServerSupabase()
  if (!supabase) return <SetupNotice />

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle()
  const profile = data as Profile | null
  if (profile?.role !== 'driver') redirect('/dashboard')

  const firstName = (profile.full_name || 'Driver').trim().split(/\s+/)[0]

  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 py-5">
      <div className="flex flex-col gap-0.5">
        <p className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
          Driver Portal · {profile.full_name || 'Driver'}
        </p>
        <h1 className="text-xl font-semibold tracking-tight">Welcome, {firstName}</h1>
      </div>
      <DriverPortal />
    </main>
  )
}
