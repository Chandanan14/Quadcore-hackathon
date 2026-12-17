import { AppHeader } from '@/components/dundertrack/app-header'

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh">
      <AppHeader />
      {children}
    </div>
  )
}
