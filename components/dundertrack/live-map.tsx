'use client'

import dynamic from 'next/dynamic'
import type { LiveMapProps } from './live-map-inner'

export type { LiveMarker, LivePolyline, LiveMapProps } from './live-map-inner'

const LiveMapInner = dynamic(() => import('./live-map-inner'), {
  ssr: false,
  loading: () => (
    <div className="flex size-full items-center justify-center bg-muted font-mono text-[11px] text-muted-foreground">
      Loading map…
    </div>
  ),
})

export function LiveMap(props: LiveMapProps) {
  return (
    <div className="size-full">
      <LiveMapInner {...props} />
    </div>
  )
}
