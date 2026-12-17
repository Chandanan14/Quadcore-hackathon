import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

export type StepperStep = { label: string; time: string }

const DEFAULT_STEPS: StepperStep[] = [
  { label: 'Order Placed', time: '' },
  { label: 'Driver Assigned', time: '' },
  { label: 'Picked Up', time: '' },
  { label: 'In Transit', time: '' },
  { label: 'Delivered', time: '' },
]

export function ProgressStepper({
  current,
  steps = DEFAULT_STEPS,
}: {
  /** Index (0-based) of the step the shipment has reached. */
  current: number
  steps?: StepperStep[]
}) {
  return (
    <ol className="flex flex-col gap-0 md:flex-row md:items-start" aria-label="Shipment progress">
      {steps.map((step, i) => {
        const done = i < current
        const isCurrent = i === current
        return (
          <li
            key={step.label}
            aria-current={isCurrent ? 'step' : undefined}
            className="relative flex gap-3 pb-6 last:pb-0 md:flex-1 md:flex-col md:items-center md:gap-2 md:pb-0 md:text-center"
          >
            {i < steps.length - 1 && (
              <span
                aria-hidden="true"
                className={cn(
                  'absolute top-8 left-3.5 h-[calc(100%-2rem)] w-0.5 md:top-3.5 md:left-[calc(50%+1rem)] md:h-0.5 md:w-[calc(100%-2rem)]',
                  done ? 'bg-primary' : 'bg-border',
                )}
              />
            )}
            <span
              className={cn(
                'relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-semibold',
                done && 'border-primary bg-primary text-primary-foreground',
                isCurrent && 'border-primary bg-card text-primary',
                !done && !isCurrent && 'border-border bg-card text-muted-foreground',
              )}
            >
              {done ? <Check className="size-3.5" aria-hidden="true" /> : i + 1}
              {isCurrent && <span className="absolute inset-0 animate-ping rounded-full border-2 border-primary/50" />}
            </span>
            <span className="flex flex-col gap-0.5 pt-0.5 md:pt-0">
              <span className={cn('text-sm font-medium', !done && !isCurrent && 'text-muted-foreground')}>
                {step.label}
              </span>
              <span className="font-mono text-[11px] text-muted-foreground">
                {i <= current ? step.time || '—' : '—'}
              </span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}
