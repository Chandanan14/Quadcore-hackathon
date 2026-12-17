'use client'

import { Camera, CheckCircle2, ImageIcon, X } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { Waypoint } from '@/lib/dundertrack-data'
import { SignaturePad } from './signature-pad'

export function ProofOfDeliveryDialog({
  waypoint,
  onOpenChange,
  onConfirm,
}: {
  waypoint: Waypoint | null
  onOpenChange: (open: boolean) => void
  onConfirm: (waypointId: string, receiver: string) => void
}) {
  const fileId = useId()
  const [receiver, setReceiver] = useState('')
  const [signed, setSigned] = useState(false)
  const [photo, setPhoto] = useState<{ name: string; url: string } | null>(null)

  useEffect(() => {
    if (!waypoint) {
      setReceiver('')
      setSigned(false)
      setPhoto(null)
    }
  }, [waypoint])

  useEffect(() => {
    return () => {
      if (photo) URL.revokeObjectURL(photo.url)
    }
  }, [photo])

  const canSubmit = signed && receiver.trim().length > 1 && !!photo

  return (
    <Dialog open={!!waypoint} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Proof of Delivery</DialogTitle>
          <DialogDescription>
            {waypoint ? `${waypoint.name} · ${waypoint.reams} reams` : 'Capture signature and photo.'}
          </DialogDescription>
        </DialogHeader>

        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (waypoint && canSubmit) onConfirm(waypoint.id, receiver.trim())
          }}
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="receiver-name">Received by</Label>
            <Input
              id="receiver-name"
              value={receiver}
              onChange={(e) => setReceiver(e.target.value)}
              placeholder="Full name of recipient"
              autoComplete="name"
              maxLength={80}
              required
            />
          </div>

          <SignaturePad onChange={setSigned} />

          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">Delivery photo</span>
            {photo ? (
              <div className="relative overflow-hidden rounded-md border">
                <img src={photo.url} alt="Delivery photo preview" className="h-40 w-full object-cover" />
                <div className="flex items-center justify-between gap-2 border-t bg-card px-3 py-2">
                  <span className="flex min-w-0 items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                    <ImageIcon className="size-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{photo.name}</span>
                  </span>
                  <Button type="button" variant="ghost" size="icon-xs" onClick={() => setPhoto(null)} aria-label="Remove photo">
                    <X className="size-3.5" />
                  </Button>
                </div>
              </div>
            ) : (
              <label
                htmlFor={fileId}
                className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-md border-2 border-dashed px-4 py-6 text-center transition-colors hover:border-primary hover:bg-primary/5 focus-within:border-primary"
              >
                <Camera className="size-6 text-primary" aria-hidden="true" />
                <span className="text-sm font-medium">Take or upload photo</span>
                <span className="text-xs text-muted-foreground">JPG or PNG, pallet and dock visible</span>
                <input
                  id={fileId}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file && file.type.startsWith('image/')) {
                      setPhoto({ name: file.name, url: URL.createObjectURL(file) })
                    }
                  }}
                />
              </label>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canSubmit}>
              <CheckCircle2 className="size-4" aria-hidden="true" />
              Confirm Delivery
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
