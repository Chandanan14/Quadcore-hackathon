import { AppHeader } from '@/components/dundertrack/app-header'
import { SetupNotice } from '@/components/dundertrack/setup-notice'
import { getServerSupabase } from '@/lib/supabase/server'
import { isSupabaseConfigured } from '@/lib/supabase/env'
import type { Profile } from '@/lib/types'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  if (!isSupabaseConfigured) return <SetupNotice />

  const supabase = await getServerSupabase()
  let profile: Profile | null = null
  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (user) {
      const { data } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle()
      profile = (data as Profile | null) ?? null
    }
  }

  return (
    <div className="min-h-dvh">
      <AppHeader profile={profile} />
      {children}
    </div>
  )
}
