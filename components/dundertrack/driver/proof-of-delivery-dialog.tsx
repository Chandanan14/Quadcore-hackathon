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
import { submitProofOfDelivery } from '@/lib/api'
import { fileToResizedDataUrl } from '@/lib/image'
import type { UiShipment } from '@/lib/shipment-view'
import { SignaturePad } from './signature-pad'

export function ProofOfDeliveryDialog({
  target,
  onOpenChange,
  onDelivered,
}: {
  target: UiShipment | null
  onOpenChange: (open: boolean) => void
  onDelivered: (shipmentDbId: string) => void
}) {
  const fileId = useId()
  const [receiver, setReceiver] = useState('')
  const [signature, setSignature] = useState<string | null>(null)
  const [photo, setPhoto] = useState<{ name: string; dataUrl: string } | null>(null)
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!target) {
      setReceiver('')
      setSignature(null)
      setPhoto(null)
      setNotes('')
      setError(null)
      setBusy(false)
    } else {
      setReceiver('')
      setSignature(null)
      setPhoto(null)
      setNotes('')
      setError(null)
    }
  }, [target])

  async function handleFile(file: File | undefined) {
    if (!file) return
    setError(null)
    try {
      const dataUrl = await fileToResizedDataUrl(file)
      setPhoto({ name: file.name, dataUrl })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read the photo')
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!target || !signature || !photo) return
    setError(null)
    setBusy(true)
    try {
      await submitProofOfDelivery({
        shipmentId: target.dbId,
        receivedBy: receiver.trim(),
        signature,
        photo: photo.dataUrl,
        notes: notes.trim() || null,
      })
      const id = target.dbId
      onDelivered(id)
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not record delivery')
      setBusy(false)
    }
  }

  const canSubmit = !!signature && receiver.trim().length > 1 && !!photo && !busy

  return (
    <Dialog open={!!target} onOpenChange={(open) => !busy && onOpenChange(open)}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Proof of Delivery</DialogTitle>
          <DialogDescription>
            {target ? `${target.client} · ${target.reams.toLocaleString()} reams` : 'Capture signature and photo.'}
          </DialogDescription>
        </DialogHeader>

        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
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

          <SignaturePad onChange={setSignature} />

          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">Delivery photo</span>
            {photo ? (
              <div className="relative overflow-hidden rounded-md border">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo.dataUrl} alt="Delivery photo preview" className="h-40 w-full object-cover" />
                <div className="flex items-center justify-between gap-2 border-t bg-card px-3 py-2">
                  <span className="flex min-w-0 items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                    <ImageIcon className="size-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{photo.name}</span>
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => setPhoto(null)}
                    aria-label="Remove photo"
                  >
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
                    void handleFile(e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
              </label>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="pod-notes">
              Delivery notes <span className="font-normal text-muted-foreground">(optional)</span>
            </Label>
            <Input
              id="pod-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Left at reception, pallet intact"
              maxLength={200}
            />
          </div>

          {error && (
            <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canSubmit}>
              <CheckCircle2 className="size-4" aria-hidden="true" />
              {busy ? 'Saving…' : 'Confirm Delivery'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
