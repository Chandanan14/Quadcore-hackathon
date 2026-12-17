'use client'

import { Activity, AlertTriangle, BellRing, CheckCircle2, Clock, Route } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export type AlertSeverity = 'critical' | 'warning' | 'info'

export type AlertState = {
  id: string
  severity: AlertSeverity
  title: string
  detail: string
  recommendation?: string
  time: string
  shipmentDbId?: string
  shipmentLabel?: string
  actions: ('notify' | 'reroute')[]
  resolution?: string
}

const severityStyles = {
  critical: { Icon: AlertTriangle, bar: 'bg-destructive', icon: 'text-destructive bg-destructive/10' },
  warning: { Icon: Clock, bar: 'bg-warning', icon: 'text-warning-foreground bg-warning/20' },
  info: { Icon: CheckCircle2, bar: 'bg-muted-foreground', icon: 'text-muted-foreground bg-muted' },
}

export function ActivityFeed({
  alerts,
  onAction,
  onFocusShipment,
  busyAlertId,
}: {
  alerts: AlertState[]
  onAction: (alertId: string, action: 'notify' | 'reroute') => void
  onFocusShipment: (shipmentDbId: string) => void
  busyAlertId?: string | null
}) {
  const open = alerts.filter((a) => !a.resolution && a.severity !== 'info').length

  return (
    <section aria-labelledby="feed-title" className="flex min-h-0 flex-col overflow-hidden rounded-lg border bg-card">
      <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
        <div className="flex items-center gap-2">
          <Activity className="size-4 text-primary" aria-hidden="true" />
          <h2 id="feed-title" className="text-sm font-semibold">
            Activity &amp; Exceptions
          </h2>
        </div>
        <span
          className={cn(
            'rounded-md px-2 py-0.5 font-mono text-[11px] font-medium',
            open ? 'bg-destructive/10 text-destructive' : 'bg-muted text-muted-foreground',
          )}
        >
          {open} OPEN
        </span>
      </div>

      <ol className="flex max-h-[28rem] flex-col gap-3 overflow-y-auto p-3 lg:max-h-none lg:flex-1" aria-live="polite">
        {alerts.length === 0 && (
          <li className="rounded-md border bg-muted/40 p-4 text-center text-xs text-muted-foreground">
            No active exceptions. Delay risks appear here automatically.
          </li>
        )}
        {alerts.map((a) => {
          const s = severityStyles[a.severity]
          return (
            <li
              key={a.id}
              className={cn(
                'flex gap-3 rounded-md border p-3',
                !a.resolution && a.severity === 'critical' ? 'border-destructive/30 bg-destructive/5' : 'bg-card',
                a.resolution && 'opacity-75',
              )}
            >
              <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-md', s.icon)}>
                <s.Icon className="size-3.5" aria-hidden="true" />
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm leading-snug font-medium text-pretty">{a.title}</p>
                  <time className="shrink-0 font-mono text-[10px] text-muted-foreground">{a.time}</time>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">{a.detail}</p>
                {a.recommendation && !a.resolution && (
                  <p className="text-xs leading-relaxed">
                    <span className="font-medium">Suggested action:</span> {a.recommendation}
                  </p>
                )}
                {a.shipmentDbId && a.shipmentLabel && (
                  <button
                    type="button"
                    onClick={() => onFocusShipment(a.shipmentDbId!)}
                    className="w-fit font-mono text-[11px] text-primary underline-offset-2 hover:underline"
                  >
                    #{a.shipmentLabel}
                  </button>
                )}
                {a.resolution ? (
                  <p className="flex items-center gap-1.5 text-xs font-medium text-primary">
                    <CheckCircle2 className="size-3.5" aria-hidden="true" />
                    {a.resolution}
                  </p>
                ) : (
                  a.actions.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {a.actions.includes('notify') && (
                        <Button
                          size="xs"
                          variant="outline"
                          disabled={busyAlertId === a.id}
                          onClick={() => onAction(a.id, 'notify')}
                        >
                          <BellRing className="size-3" aria-hidden="true" />
                          Notify Client
                        </Button>
                      )}
                      {a.actions.includes('reroute') && (
                        <Button
                          size="xs"
                          disabled={busyAlertId === a.id}
                          onClick={() => onAction(a.id, 'reroute')}
                        >
                          <Route className="size-3" aria-hidden="true" />
                          Reroute Vehicle
                        </Button>
                      )}
                    </div>
                  )
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
