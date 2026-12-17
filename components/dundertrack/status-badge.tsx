import { AlertTriangle, CheckCircle2, Clock, Truck } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { ShipmentStatus } from '@/lib/dundertrack-data'

const styles: Record<ShipmentStatus, { className: string; Icon: typeof Truck }> = {
  'In Transit': { className: 'bg-primary/10 text-primary border-primary/20', Icon: Truck },
  Delayed: { className: 'bg-destructive/10 text-destructive border-destructive/25', Icon: AlertTriangle },
  Delivered: { className: 'bg-foreground/5 text-foreground border-foreground/15', Icon: CheckCircle2 },
  Pending: { className: 'bg-warning/15 text-warning-foreground border-warning/40', Icon: Clock },
}

export function StatusBadge({ status, className }: { status: ShipmentStatus; className?: string }) {
  const { className: tone, Icon } = styles[status]
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap',
        tone,
        className,
      )}
    >
      <Icon className="size-3" aria-hidden="true" />
      {status}
    </span>
  )
}
