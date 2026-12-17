import { redirect } from 'next/navigation'
import { SetupNotice } from '@/components/dundertrack/setup-notice'
import { isSupabaseConfigured } from '@/lib/supabase/env'

export default function Home() {
  if (!isSupabaseConfigured) return <SetupNotice />
  redirect('/dashboard')
}
