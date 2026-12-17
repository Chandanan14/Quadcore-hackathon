import { AlertTriangle, CheckCircle2, Package, Truck } from 'lucide-react'
import { cn } from '@/lib/utils'

type Stat = {
  label: string
  value: string
  delta: string
  Icon: typeof Truck
  tone: 'primary' | 'destructive' | 'neutral'
}

export function StatsGrid({ delayed }: { delayed: number }) {
  const stats: Stat[] = [
    { label: 'Active Shipments', value: '42', delta: '+6 since 8:00 AM', Icon: Truck, tone: 'primary' },
    { label: 'In-Transit Reams', value: '12,500', delta: '≈ 6.25 short tons', Icon: Package, tone: 'neutral' },
    {
      label: 'Delayed Items',
      value: String(delayed),
      delta: delayed > 0 ? 'Needs dispatcher action' : 'All clear',
      Icon: AlertTriangle,
      tone: delayed > 0 ? 'destructive' : 'neutral',
    },
    { label: 'On-Time Delivery Rate', value: '94.2%', delta: '+1.3 pts vs last week', Icon: CheckCircle2, tone: 'neutral' },
  ]

  return (
    <section aria-label="Key metrics" className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
      {stats.map((s) => (
        <div
          key={s.label}
          className={cn(
            'flex flex-col gap-3 rounded-lg border bg-card p-4',
            s.tone === 'destructive' && 'border-destructive/30',
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{s.label}</span>
            <s.Icon
              className={cn(
                'size-4 shrink-0',
                s.tone === 'primary' && 'text-primary',
                s.tone === 'destructive' && 'text-destructive',
                s.tone === 'neutral' && 'text-muted-foreground',
              )}
              aria-hidden="true"
            />
          </div>
          <div className="flex flex-col gap-1">
            <span
              className={cn(
                'font-mono text-2xl font-semibold tracking-tight md:text-3xl',
                s.tone === 'destructive' && 'text-destructive',
              )}
            >
              {s.value}
            </span>
            <span className="text-xs text-muted-foreground">{s.delta}</span>
          </div>
        </div>
      ))}
    </section>
  )
}
