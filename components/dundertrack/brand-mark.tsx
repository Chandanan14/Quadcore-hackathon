import { Package } from 'lucide-react'
import Link from 'next/link'

export function BrandMark({ href = '/dashboard/dispatcher' }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2.5 rounded-md focus-visible:ring-2 focus-visible:ring-ring">
      <span className="flex size-8 items-center justify-center rounded-md bg-foreground text-background">
        <Package className="size-4" aria-hidden="true" />
      </span>
      <span className="flex flex-col leading-none">
        <span className="text-sm font-semibold tracking-tight">
          DunderTrack <span className="text-primary">AI</span>
        </span>
        <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
          Dunder Mifflin Logistics
        </span>
      </span>
    </Link>
  )
}
