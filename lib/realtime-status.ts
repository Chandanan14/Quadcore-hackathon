'use client'

/** Broadcast the realtime connection state to the header indicator. */
export function announceRealtime(subscribed: boolean) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent('dundertrack:realtime', { detail: { subscribed } }))
}
