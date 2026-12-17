import { redirect } from 'next/navigation'
import { SetupNotice } from '@/components/dundertrack/setup-notice'
import { isSupabaseConfigured } from '@/lib/supabase/env'
import { getServerSupabase } from '@/lib/supabase/server'
import type { Profile } from '@/lib/types'

export const dynamic = 'force-dynamic'

export default async function DashboardIndex() {
  if (!isSupabaseConfigured) return <SetupNotice />

  const supabase = await getServerSupabase()
  if (!supabase) return <SetupNotice />

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle()

  const role = (profile as Profile | null)?.role

  if (role === 'dispatcher' || role === 'admin') redirect('/dashboard/dispatcher')
  if (role === 'driver') redirect('/dashboard/driver')
  redirect('/track')
}
